import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { fetchComRetry, mensagemErroGemini, mensagemErroOpenai } from '../_shared/ia-retry.ts'
import { extrairTextoGeminiRobusto, parseJsonIA, trechoBrutoResposta } from '../_shared/ia-json.ts'

// Limite de memória: 4 MB de PDF ≈ 5,46M chars em Base64 (margem até 6M).
// O runtime de Edge Functions do Supabase tem teto de 256 MB; payloads maiores
// derrubam a function com "not enough compute resources" (WORKER_RESOURCE_LIMIT).
const MAX_PDF_BASE64_CHARS = 6_000_000
// JSON do corpo = Base64 (até ~5,5M chars) + texto do extrato + prompt: margem p/ 8 MB
const MAX_CORPO_BYTES = 8 * 1024 * 1024

// Limite do texto de planilha (CSV/Excel) enviado ao Gemini. Extratos grandes do
// Itaú com muitos meses ultrapassavam o teto antigo de 45.000 chars e perdiam
// lançamentos silenciosamente; 400.000 chars ≈ 100k tokens de entrada, bem
// dentro do contexto do gemini-3.5-flash-lite (1M tokens).
const MAX_TEXTO_PLANILHA_CHARS = 400_000

interface ExtratoRequest {
  texto: string
  banco: 'Itaú' | 'Nubank' | string
  tipo_documento: 'conta_corrente' | 'cartao_credito' | string
  // PDF em Base64 (sem prefixo data:). Enviado inline ao Gemini (mimeType application/pdf)
  pdf_base64?: string
}

// Resposta padronizada de falha de negócio/provedor: sempre 200 + JSON {erro}
// para o frontend exibir mensagem amigável (status não-2xx fica só p/ auth).
function jsonErro(mensagem: string, extras: Record<string, unknown> = {}): Response {
  return new Response(JSON.stringify({ erro: mensagem, error: mensagem, ...extras }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Não autorizado. Faça login novamente.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const encryptionSecret =
      Deno.env.get('API_KEY_ENCRYPTION_SECRET') ?? 'finpessoal_secret_encryption_key_2025_safe'

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Sessão inválida. Faça login novamente.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // MEMÓRIA: verifica o tamanho do corpo ANTES de req.json() materializar
    // ~27 MB de Base64 + texto em memória — o estouro acontece na leitura.
    const tamanhoCorpo = Number(req.headers.get('content-length') ?? '0')
    if (tamanhoCorpo > MAX_CORPO_BYTES) {
      return jsonErro(
        'O arquivo enviado é muito grande para análise (limite de 4 MB). Gere um extrato menor (menos meses/páginas) ou envie os dados em CSV ou Excel.',
      )
    }

    const body: ExtratoRequest = await req.json()
    const { texto, banco, tipo_documento, pdf_base64 } = body
    const temTexto = typeof texto === 'string' && texto.trim().length > 0

    if (!temTexto && !pdf_base64) {
      return jsonErro('Nenhum texto de extrato foi fornecido para análise.')
    }

    // Defesa extra (além do limite aplicado no frontend): PDF em Base64 grande
    // demais não cabe na memória do runtime junto do payload do Gemini.
    if (pdf_base64 && pdf_base64.length > MAX_PDF_BASE64_CHARS) {
      return jsonErro(
        'O arquivo PDF é muito grande para análise (limite de 4 MB). Gere um extrato menor (menos meses/páginas) ou envie os dados em CSV ou Excel.',
      )
    }

    // Truncamento do texto de planilha: agora com teto maior e AVISO explícito
    // (antes cortava em silêncio em 45.000 chars e o usuário perdia lançamentos).
    let textoPlanilha = temTexto ? texto : ''
    let avisoTruncamento = ''
    if (textoPlanilha.length > MAX_TEXTO_PLANILHA_CHARS) {
      const totalOriginal = textoPlanilha.length
      textoPlanilha = textoPlanilha.slice(0, MAX_TEXTO_PLANILHA_CHARS)
      avisoTruncamento =
        `O texto do extrato excedeu ${MAX_TEXTO_PLANILHA_CHARS} caracteres e foi truncado ` +
        `(${totalOriginal} no total): lançamentos após esse ponto podem não ter sido analisados. ` +
        'Prefira um extrato com menos meses ou envie em partes.'
      console.warn('Texto do extrato truncado:', totalOriginal, '->', MAX_TEXTO_PLANILHA_CHARS)
    }

    const anoCorrente = new Date().getFullYear()

    // Retrieve decrypted API configuration via RPC
    const { data: configData, error: configError } = await supabase.rpc('obter_configuracao_ia', {
      p_user_id: user.id,
      p_encryption_secret: encryptionSecret,
    })

    if (configError) {
      console.error('Erro ao ler configuracao:', configError)
      const msg = configError?.message?.includes('Acesso negado')
        ? 'Sessão inválida. Faça login novamente para analisar extratos.'
        : 'Erro ao verificar configuração de IA do usuário. Tente novamente em instantes.'
      return jsonErro(msg, { needsConfig: false })
    }

    const userConfig = Array.isArray(configData) ? configData[0] : configData
    const provedor = userConfig?.provedor_ia || 'gemini'
    const apiKey = userConfig?.api_key

    if (!apiKey || apiKey.trim() === '') {
      return jsonErro(
        'Configure sua API Key em Configurações para analisar extratos com Inteligência Artificial.',
        { needsConfig: true },
      )
    }

    // Prompt definition with the 11 strict categories + 3 sections
    const systemPrompt = `Você é um especialista em análise e estruturação de extratos bancários brasileiros (Itaú e Nubank).
Seu objetivo é ler o texto bruto do extrato e retornar APENAS um objeto JSON com TRÊS seções distintas:
"transacoes" (gastos e receitas), "posicao_consolidada" (saldos) e "limites" (limites de crédito).
Saldos e limites NUNCA entram em "transacoes" — eles são informação de posição, não lançamentos.

As únicas 11 categorias permitidas são:
1. Moradia
2. Alimentação
3. Delivery/Restaurantes
4. Transporte
5. Assinaturas
6. Lazer
7. Saúde
8. Empréstimos/Acordos
9. Salário
10. Investimentos
11. Outros

Regras da seção "transacoes" (extraia SOMENTE da seção/aba "Lançamentos" do extrato):
- Cada item tem: "data", "descricao", "valor", "tipo", "categoria", "parcela_atual", "parcela_total".
- "data": formato YYYY-MM-DD. Se o extrato só tiver dia e mês (DD/MM), use o ano corrente (${anoCorrente}) a menos que o documento indique outro ano.
- "descricao": nome limpo e legível do estabelecimento, removendo prefixos bancários desnecessários como "PIX TRANSF", "PG *", "COMPRA COM CARTAO", "PAGTO ELETRON", "TED ", "DOC ". Mantenha identificação de parcelas se houver, ex: "Magazine Luiza 02/10".
- "valor": número positivo decimal (float com 2 casas, ex: 149.90). NUNCA negativo.
- "tipo": "receita" para entradas de dinheiro ou estornos; "despesa" para saídas, compras e pagamentos.
- "categoria": exatamente uma das 11 categorias listadas acima.
- "parcela_atual": número inteiro da parcela ou null.
- "parcela_total": número inteiro total de parcelas ou null.
- NUNCA inclua aqui: "SALDO ANTERIOR", "SALDO FINAL", "SDO CTA/APL", "REND PAGO APLIC AUT", linhas de saldo, linhas de limite, chegue especial, LCR ou posição consolidada.
- Transferências entre contas da mesma titularidade e pagamento de fatura podem entrar (o app as desmarca por padrão), mas saldos NUNCA.

Regras da seção "posicao_consolidada" (extraia da aba "Posição Consolidada" do Itaú):
- "saldo_conta_corrente": número decimal com o "Saldo Disponível em Conta Corrente" (pode ser negativo). null se a aba não existir.
- "aplicacoes": array de { "nome": string, "valor": number } para saldos em Aplicações, CDB, Poupança, LCI, LCA, Fundos etc. (valor positivo). Array vazio [] se não houver.
- NÃO inclua limites de crédito aqui.

Regras da seção "limites" (extraia da aba "Limites" do Itaú):
- Um item por produto: Cheque Especial (ou "Cheque Especial + LCR") e Cartão de Crédito.
- Cada item tem: "produto" ("cheque_especial" ou "cartao_credito"), "limite_total" e "limite_utilizado" (números positivos).
- "limite_utilizado" é o valor já consumido do limite (ex: saldo devedor do cheque especial ou fatura aberta do cartão).
- Array vazio [] se a aba não existir.

Se uma aba/seção não existir no documento, retorne a seção correspondente vazia ou null — NUNCA invente dados.
Retorne EXATAMENTE e APENAS um objeto JSON neste formato:
{
  "transacoes": [
    {
      "data": "YYYY-MM-DD",
      "descricao": "Nome Limpo",
      "valor": 99.90,
      "tipo": "despesa",
      "categoria": "Alimentação",
      "parcela_atual": null,
      "parcela_total": null
    }
  ],
  "posicao_consolidada": {
    "saldo_conta_corrente": 3250.00,
    "aplicacoes": [
      { "nome": "CDB Itaú", "valor": 15000.00 }
    ]
  },
  "limites": [
    { "produto": "cheque_especial", "limite_total": 5000.00, "limite_utilizado": 0.00 },
    { "produto": "cartao_credito", "limite_total": 12000.00, "limite_utilizado": 2340.50 }
  ]
}`

    // PDF vai como inlineData (Gemini). OpenAI não recebe PDF: precisa do texto extraído.
    if (provedor === 'openai' && !temTexto) {
      return jsonErro(
        'Não foi possível extrair texto deste PDF para o provedor OpenAI. Troque para o Google Gemini em Configurações (ele lê o PDF diretamente) ou envie o extrato em CSV ou Excel.',
      )
    }
    const usarPdf = !!pdf_base64 && provedor !== 'openai'
    const trechoExtrato = usarPdf
      ? 'O extrato está anexado como arquivo PDF. Leia o documento inteiro.'
      : `Texto bruto do extrato:\n"""\n${textoPlanilha}\n"""`
    const userPrompt = `Banco: ${banco}\nTipo de Documento: ${tipo_documento}\n\n${trechoExtrato}`

    let rawOutput = ''
    // Diagnóstico do provedor (trecho bruto + finishReason), preenchido nos dois
    // caminhos — usado quando a análise vem vazia para o usuário ver O QUE a IA
    // respondeu no banner, em vez de apenas "nada foi identificado".
    let trechoProvedor = ''
    let finishReasonProvedor = ''

    if (provedor === 'openai') {
      const resultado = await fetchComRetry(
        'https://api.openai.com/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
            response_format: { type: 'json_object' },
            temperature: 0.1,
          }),
        },
        'OpenAI',
      )

      if (!resultado.ok || !resultado.data) {
        console.error('OpenAI error:', resultado.errText)
        return jsonErro(mensagemErroOpenai(resultado))
      }

      const openAiData = resultado.data as {
        choices?: Array<{ finish_reason?: string; message?: { content?: string } }>
      }
      finishReasonProvedor = openAiData.choices?.[0]?.finish_reason ?? ''
      trechoProvedor = (openAiData.choices?.[0]?.message?.content ?? '').slice(0, 300)
      rawOutput = openAiData.choices?.[0]?.message?.content ?? ''
      if (!rawOutput.trim()) {
        console.error('OpenAI: resposta sem conteúdo (status', resultado.status, ')')
        return jsonErro(
          'A IA (OpenAI) não devolveu conteúdo. Tente analisar o extrato novamente; se persistir, troque de provedor em Configurações.',
        )
      }
    } else {
      // Google Gemini (v1beta). gemini-2.5-flash está deprecado e roteia para gemini-3.5-flash-lite
      // (ativo e com entrada de PDF). Partes: PDF inline (quando houver) + prompt.
      //
      // MEMÓRIA: o Base64 do PDF é grande (até ~5,5 MB). Antes, ele era duplicado
      // várias vezes (objeto em memória + JSON.stringify do corpo + nova
      // serialização a cada tentativa de retry), estourando o limite de 256 MB
      // do runtime ("Function failed due to not having enough compute resources").
      // Agora: o corpo é montado por concatenação de UMA string — o Base64 entra
      // uma única vez, sem escape necessário (Base64 usa [A-Za-z0-9+/=]) — e já
      // é convertido para bytes (Uint8Array) ANTES do retry: o mesmo buffer é
      // reutilizado em todas as tentativas, sem novas cópias do payload.
      const textoJson = JSON.stringify(`${systemPrompt}\n\n${userPrompt}`)
      // generationConfig para leitura de PDF/inlineData sem resposta vazia:
      // thinkingLevel "MINIMAL" é o substituto documentado de thinkingBudget 0
      // na família Gemini 3.x (thinkingBudget é deprecado e causa 400
      // "Request contains an invalid argument" — sobretudo com entrada
      // multimodal/PDF). MINIMAL usa o mínimo de raciocínio interno e é o
      // default do gemini-3.5-flash-lite para extração de documentos; teto de
      // 65.536 tokens de saída (o teto antigo de 8192 truncava o JSON em
      // extratos grandes) e JSON puro.
      // "generationConfig" é a continuação do objeto raiz (sem "{" próprio): o
      // "}" final fecha o objeto raiz. Com um "{" extra o JSON ficava malformado.
      const geracao =
        '"generationConfig":{"responseMimeType":"application/json","temperature":0.1,"thinkingConfig":{"thinkingLevel":"MINIMAL"},"maxOutputTokens":65536}}'
      const corpoPdf =
        '{"contents":[{"role":"user","parts":[{"inlineData":{"mimeType":"application/pdf","data":"' +
        pdf_base64 +
        '"}},{"text":' +
        textoJson +
        '}]}],' +
        geracao
      const corpoTexto =
        '{"contents":[{"role":"user","parts":[{"text":' + textoJson + '}]}],' + geracao
      const corpoGemini = usarPdf && pdf_base64 ? corpoPdf : corpoTexto
      const corpoBytes = new TextEncoder().encode(corpoGemini)

      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`
      const resultado = await fetchComRetry(
        geminiUrl,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corpoBytes },
        'Gemini',
      )

      if (!resultado.ok || !resultado.data) {
        console.error('Gemini error:', resultado.errText)
        return jsonErro(mensagemErroGemini(resultado))
      }

      const geminiData = resultado.data as {
        candidates?: Array<{
          finishReason?: string
          content?: { parts?: Array<{ text?: string; thought?: boolean }> }
        }>
      }
      const geminiRes = geminiData.candidates?.[0]
      // Extração robusta: partes normais primeiro (candidates[0] e depois os
      // demais candidates); se só houver partes thought/raciocínio, usa-as como
      // fallback — o JSON pode ter sido devolvido inteiro como raciocínio.
      const extracao = extrairTextoGeminiRobusto(geminiData)
      rawOutput = extracao.texto
      finishReasonProvedor = geminiRes?.finishReason ?? ''
      trechoProvedor = trechoBrutoResposta(resultado.data)
      if (!rawOutput.trim()) {
        const motivo = geminiRes?.finishReason || 'sem conteúdo'
        const trecho = trechoBrutoResposta(resultado.data)
        console.error(
          'Gemini: resposta sem texto utilizável. finishReason:',
          motivo,
          '| fonte:',
          extracao.fonte,
          '| corpo (trecho):',
          trecho,
        )
        return jsonErro(
          `A IA (Gemini) não devolveu texto utilizável (motivo: ${motivo}). ` +
            `Tente analisar o extrato novamente; se persistir, troque de provedor em Configurações. ` +
            `Resposta recebida (início): "${trecho}"`,
        )
      }
    }

    // Parse robusto do JSON da IA (tolera fences de markdown/texto ao redor,
    // extrai o objeto balanceado e diagnostica falha com trecho bruto)
    const parseIA = parseJsonIA(rawOutput)
    if (!parseIA.ok) {
      console.error(
        'Falha ao interpretar JSON da IA:',
        parseIA.erro,
        '| bruto (trecho):',
        rawOutput.slice(0, 300),
      )
      return jsonErro(parseIA.erro!)
    }
    const parsed: {
      transacoes?: any[]
      lancamentos?: any[] // compat com resposta antiga da IA
      posicao_consolidada?: any
      limites?: any[]
    } = parseIA.valor

    // Diagnóstico de análise vazia: o JSON parseou mas NENHUMA seção esperada
    // veio — o modelo respondeu algo (não vazio), porém sem transações, saldos
    // ou limites. Exemplo real: resposta cortada em MAX_TOKENS, em que o parser
    // recupera um objeto interno balanceado sem as chaves esperadas. Nesse caso
    // devolvemos ERRO com o trecho bruto (em vez de "sucesso" com 0 lançamentos,
    // que o frontend transformava no banner genérico "nada foi identificado").
    const temTransacoes = Array.isArray(parsed.transacoes) || Array.isArray(parsed.lancamentos)
    const temPosicao =
      parsed.posicao_consolidada !== null && parsed.posicao_consolidada !== undefined
    const temLimites = Array.isArray(parsed.limites)
    if (!temTransacoes && !temPosicao && !temLimites) {
      const motivo =
        finishReasonProvedor && finishReasonProvedor !== 'STOP' ? finishReasonProvedor : ''
      console.error(
        'IA respondeu JSON sem as seções esperadas. finishReason:',
        motivo || 'STOP',
        '| bruto (trecho):',
        rawOutput.slice(0, 300),
      )
      const partes: string[] = [
        'A IA respondeu, mas o conteúdo retornado não contém transações, saldos ou limites.',
      ]
      if (motivo === 'MAX_TOKENS') {
        partes.push(
          'A resposta foi cortada por limite de tokens — tente um extrato com menos meses/páginas.',
        )
      }
      partes.push(
        `Verifique se o arquivo é um extrato válido e legível, ou envie os dados em CSV ou Excel. Resposta recebida (início): "${rawOutput.slice(0, 300)}"`,
      )
      return jsonErro(partes.join(' '))
    }

    // Normalização: transações (aceita "lancamentos" legado)
    const lancamentos = Array.isArray(parsed.transacoes)
      ? parsed.transacoes
      : Array.isArray(parsed.lancamentos)
        ? parsed.lancamentos
        : []

    // Normalização: posição consolidada (saldos — NUNCA viram lançamentos)
    const pc = parsed.posicao_consolidada
    const posicaoConsolidada = pc
      ? {
          saldo_conta_corrente:
            pc.saldo_conta_corrente === null || pc.saldo_conta_corrente === undefined
              ? null
              : Number(pc.saldo_conta_corrente),
          aplicacoes: Array.isArray(pc.aplicacoes)
            ? pc.aplicacoes
                .filter((a: any) => a && a.nome && a.valor !== null && a.valor !== undefined)
                .map((a: any) => ({ nome: String(a.nome), valor: Number(a.valor) || 0 }))
            : [],
        }
      : null

    // Normalização: limites (cheque especial / cartão)
    const limites = Array.isArray(parsed.limites)
      ? parsed.limites
          .filter(
            (l: any) =>
              l &&
              (l.produto === 'cheque_especial' || l.produto === 'cartao_credito') &&
              l.limite_total !== null &&
              l.limite_total !== undefined,
          )
          .map((l: any) => ({
            produto: l.produto as 'cheque_especial' | 'cartao_credito',
            limite_total: Number(l.limite_total) || 0,
            limite_utilizado: Number(l.limite_utilizado) || 0,
          }))
      : []

    // Diagnóstico para o banner do frontend: quando TODAS as seções vêm vazias
    // (JSON correto, mas a IA não identificou nada) OU quando o texto da
    // planilha foi truncado, a resposta de sucesso carrega `diagnostico_ia` —
    // o frontend exibe no banner vermelho o motivo/trecho bruto em vez da
    // mensagem genérica "nada foi identificado".
    const conteudoVazio =
      (!Array.isArray(lancamentos) || lancamentos.length === 0) &&
      (!posicaoConsolidada ||
        (posicaoConsolidada.saldo_conta_corrente === null &&
          posicaoConsolidada.saldo_conta_corrente !== 0 &&
          (!Array.isArray(posicaoConsolidada.aplicacoes) ||
            posicaoConsolidada.aplicacoes.length === 0))) &&
      (!Array.isArray(limites) || limites.length === 0)

    const payload: Record<string, unknown> = {
      lancamentos,
      posicao_consolidada: posicaoConsolidada,
      limites,
    }
    if (avisoTruncamento) {
      payload.diagnostico_ia = avisoTruncamento
    }
    if (conteudoVazio) {
      const motivo =
        finishReasonProvedor && finishReasonProvedor !== 'STOP'
          ? ` (motivo: ${finishReasonProvedor})`
          : ''
      payload.diagnostico_ia =
        `A IA não identificou transações, saldos ou limites no arquivo${motivo}. ` +
        `Resposta recebida (início): "${trechoProvedor || rawOutput.slice(0, 300)}"`
    }

    return new Response(JSON.stringify(payload), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error: any) {
    console.error('Erro na edge function analisar-extrato:', error)
    return jsonErro(error?.message || 'Erro interno ao processar extrato.')
  }
})
