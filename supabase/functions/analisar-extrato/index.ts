import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

interface ExtratoRequest {
  texto: string
  banco: 'Itaú' | 'Nubank' | string
  tipo_documento: 'conta_corrente' | 'cartao_credito' | string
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

    const body: ExtratoRequest = await req.json()
    const { texto, banco, tipo_documento } = body

    if (!texto || texto.trim().length === 0) {
      return new Response(
        JSON.stringify({ error: 'Nenhum texto de extrato foi fornecido para análise.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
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
            'Configure sua API Key em Configurações para analisar extratos com Inteligência Artificial.',
          needsConfig: true,
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // Prompt definition with the 11 strict categories
    const systemPrompt = `Você é um especialista em análise e estruturação de extratos bancários brasileiros (Itaú e Nubank).
Seu objetivo é ler o texto bruto do extrato e retornar APENAS um array JSON de lançamentos estruturados.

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

Regras estritas:
- "data": formato YYYY-MM-DD. Se o extrato só tiver dia e mês (DD/MM), use o ano atual (2025/2026 conforme o contexto do documento).
- "descricao": nome limpo e legível do estabelecimento, removendo prefixos bancários desnecessários como "PIX TRANSF", "PG *", "COMPRA COM CARTAO", "PAGTO ELETRON", "TED ", "DOC ". Mantenha identificação de parcelas se houver, ex: "Magazine Luiza 02/10".
- "valor": número positivo decimal (float com 2 casas, ex: 149.90). NUNCA negativo.
- "tipo": "receita" para entradas de dinheiro ou estornos; "despesa" para saídas, compras e pagamentos.
- "categoria": exatamente uma das 11 categorias listadas acima.
- "parcela_atual": número inteiro da parcela ou null.
- "parcela_total": número inteiro total de parcelas ou null.

Retorne EXATAMENTE e APENAS um objeto JSON com a chave "lancamentos":
{
  "lancamentos": [
    {
      "data": "YYYY-MM-DD",
      "descricao": "Nome Limpo",
      "valor": 99.90,
      "tipo": "despesa",
      "categoria": "Alimentação",
      "parcela_atual": null,
      "parcela_total": null
    }
  ]
}`

    const userPrompt = `Banco: ${banco}\nTipo de Documento: ${tipo_documento}\n\nTexto bruto do extrato:\n"""\n${texto.slice(0, 45000)}\n"""`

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
          temperature: 0.1,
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
      // Google Gemini (v1beta)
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
            temperature: 0.1,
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

    // Parse output safely
    let parsed: { lancamentos?: any[] } = {}
    try {
      parsed = JSON.parse(rawOutput)
    } catch {
      // attempt regex extraction if json markdown wrap exists
      const match = rawOutput.match(/\{[\s\S]*\}/)
      if (match) {
        parsed = JSON.parse(match[0])
      } else {
        throw new Error('Formato de resposta inválido da IA')
      }
    }

    const lancamentos = Array.isArray(parsed.lancamentos) ? parsed.lancamentos : []

    return new Response(JSON.stringify({ lancamentos }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error: any) {
    console.error('Erro na edge function analisar-extrato:', error)
    return new Response(
      JSON.stringify({ error: error?.message || 'Erro interno ao processar extrato.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
