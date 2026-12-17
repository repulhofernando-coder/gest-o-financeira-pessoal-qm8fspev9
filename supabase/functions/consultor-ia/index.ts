import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

interface ConsultorRequest {
  resumo: {
    mes_ano: string
    total_receitas: number
    total_despesas: number
    saldo: number
    categorias: Array<{ categoria: string; total: number; percentual: number }>
    top_estabelecimentos: Array<{ descricao: string; total: number; ocorrencias: number }>
    recorrencias?: Array<{ descricao: string; media_mensal: number }>
    parcelas_futuras_total?: number
  }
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

    const body: ConsultorRequest = await req.json()
    const { resumo } = body

    if (!resumo) {
      return new Response(JSON.stringify({ error: 'Nenhum resumo financeiro foi fornecido.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Retrieve decrypted API configuration via RPC
    const { data: configData, error: configError } = await supabase.rpc('obter_configuracao_ia', {
      p_user_id: user.id,
      p_encryption_secret: encryptionSecret,
    })

    if (configError) {
      console.error('Erro ao ler configuracao:', configError)
      return new Response(
        JSON.stringify({ error: 'Erro ao verificar configuração de IA do usuário.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const userConfig = Array.isArray(configData) ? configData[0] : configData
    const provedor = userConfig?.provedor_ia || 'gemini'
    const apiKey = userConfig?.api_key

    if (!apiKey || apiKey.trim() === '') {
      return new Response(
        JSON.stringify({
          error:
            'Configure sua API Key em Configurações para obter o plano personalizado do Consultor de IA.',
          needsConfig: true,
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const systemPrompt = `Você é um consultor financeiro pessoal experiente e empático do sistema FinPessoal.
Seu objetivo é analisar o resumo agregado de receitas e despesas do usuário e gerar um plano prático, conciso e realista em exatamente 3 blocos bem estruturados.

Você DEVE responder ESTRITAMENTE em formato JSON com a chave "plano" contendo os 3 blocos:
{
  "plano": {
    "bloco_1_maior_ralo": {
      "titulo": "1. Onde está o maior ralo financeiro",
      "categoria_ou_alvo": "Nome da categoria ou grupo de maior peso",
      "valor_comprometido": "R$ X.XXX,XX",
      "analise": "Explicação objetiva do impacto desse gasto e por que ele se destaca no orçamento."
    },
    "bloco_2_gastos_evitaveis": {
      "titulo": "2. Gastos evitáveis ou supérfluos identificados",
      "itens": [
        {
          "descricao": "Item ou hábito (ex: Delivery frequente, assinaturas não essenciais)",
          "impacto_estimado": "R$ XXX,XX",
          "acao_recomendada": "Sugestão prática de redução ou corte imediato."
        }
      ]
    },
    "bloco_3_meta_economia": {
      "titulo": "3. Meta prática de economia para o próximo mês",
      "meta_valor": "R$ XXX,XX",
      "percentual_sugerido": "X%",
      "justificativa": "Justificativa curta, motivadora e alcançável de como o usuário atinge esse valor."
    }
  }
}
Não inclua nenhum texto antes ou depois do JSON.

IMPORTANTE — Risco de crédito: o resumo pode incluir a chave "limites_credito" com o uso
de Cheque Especial e Cartão de Crédito (limite_total, limite_utilizado, percentual_uso),
capturado na importação do extrato bancário. Se o uso do cheque especial estiver acima de
50%, ou se o saldo estiver apertado e o uso de qualquer limite acima de 80%, você DEVE
destacar isso em bloco_1 (analise) e bloco_2 (ação_recomendada): alerte explicitamente
sobre o risco de recorrer ao cheque especial / juros rotativos e recomende um passo
concreto para reduzi-lo (ex.: priorizar pagamento da fatura, cortar gastos da maior
categoria, evitar novas parcelas). Se "limites_credito" estiver ausente ou vazio, ignore
esta instrução.`

    const userPrompt = `Resumo agregado das finanças do usuário:
${JSON.stringify(resumo, null, 2)}`

    let rawOutput = ''

    if (provedor === 'openai') {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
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
          temperature: 0.2,
        }),
      })

      if (!response.ok) {
        const errText = await response.text()
        console.error('OpenAI error:', errText)
        return new Response(
          JSON.stringify({ error: `Erro na chamada da OpenAI: ${response.statusText}` }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }

      const openAiData = await response.json()
      rawOutput = openAiData.choices?.[0]?.message?.content ?? '{}'
    } else {
      // Google Gemini
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`
      const response = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
          },
        }),
      })

      if (!response.ok) {
        const errText = await response.text()
        console.error('Gemini error:', errText)
        return new Response(
          JSON.stringify({ error: `Erro na chamada do Google Gemini: ${response.statusText}` }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }

      const geminiData = await response.json()
      rawOutput = geminiData.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}'
    }

    let parsed: { plano?: any } = {}
    try {
      parsed = JSON.parse(rawOutput)
    } catch {
      const match = rawOutput.match(/\{[\s\S]*\}/)
      if (match) {
        parsed = JSON.parse(match[0])
      } else {
        throw new Error('Formato de resposta inválido da IA')
      }
    }

    return new Response(JSON.stringify({ plano: parsed.plano }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error: any) {
    console.error('Erro na edge function consultor-ia:', error)
    return new Response(
      JSON.stringify({
        error: error?.message || 'Erro interno ao consultar inteligência artificial.',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
