// Retry automático para erros TRANSITÓRIOS do provedor de IA (Gemini):
// 503 (alta demanda), 429 (rate limit) e 500 (erro interno temporário).
// Estratégia: até 3 tentativas totais com espera crescente entre elas (2s, 5s, 10s).
// Erros definitivos (400/403/404 — chave inválida, modelo inexistente) NÃO são retentados.

export interface ResultadoChamadaIA {
  ok: boolean
  status: number
  /** Corpo bruto do erro (quando !ok) */
  errText?: string
  /** JSON de resposta (quando ok) */
  data?: unknown
}

const STATUS_TRANSITORIOS = new Set([500, 503, 429])
const ESPERAS_MS = [2000, 5000, 10000]

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Executa fetch com retry automático para 503/429/500.
 * Retorna SEMPRE um resultado estruturado (nunca lança), para o chamador
 * montar a mensagem amigável adequada ao status final.
 */
export async function fetchComRetry(
  url: string,
  init: RequestInit,
  logLabel = 'IA',
  tentativasTotais = 3,
): Promise<ResultadoChamadaIA> {
  let ultimo: ResultadoChamadaIA = { ok: false, status: 0, errText: '' }

  for (let tentativa = 1; tentativa <= tentativasTotais; tentativa++) {
    if (tentativa > 1) {
      const espera = ESPERAS_MS[Math.min(tentativa - 2, ESPERAS_MS.length - 1)]
      console.warn(
        `${logLabel}: nova tentativa (${tentativa}/${tentativasTotais}) após ${espera}ms`,
      )
      await esperar(espera)
    }
    try {
      const response = await fetch(url, init)
      if (response.ok) {
        const data = await response.json()
        return { ok: true, status: response.status, data }
      }
      const errText = await response.text()
      console.error(
        `${logLabel}: tentativa ${tentativa}/${tentativasTotais} falhou com status ${response.status}:`,
        errText.slice(0, 500),
      )
      ultimo = { ok: false, status: response.status, errText }
      // Erro definitivo (chave inválida, modelo inexistente etc.): não adianta repetir.
      if (!STATUS_TRANSITORIOS.has(response.status)) return ultimo
    } catch (e) {
      // Erro de rede (DNS, timeout, conexão): trata como transitório e repete.
      ultimo = { ok: false, status: 0, errText: String(e) }
      console.error(`${logLabel}: falha de rede na tentativa ${tentativa}/${tentativasTotais}:`, e)
    }
  }

  return ultimo
}

/**
 * Mensagem amigável em pt-BR a partir do resultado da chamada ao Gemini.
 * 503/429 (e falha de rede persistente) => alta demanda temporária; NÃO sugere chave inválida.
 * Demais status (400/403/404...) => mantém a mensagem que pede verificação da API Key.
 */
export function mensagemErroGemini(res: ResultadoChamadaIA): string {
  const detalhe = res.errText ? resumirErroProvedor(res.errText) : 'sem detalhes do provedor'
  if (res.status === 503 || res.status === 429 || res.status === 0) {
    return `O Google Gemini está com alta demanda neste momento (erro temporário${
      res.status ? ` código ${res.status}` : ''
    }). Tentamos 3 vezes; aguarde alguns instantes e tente novamente. Detalhe: ${detalhe}`
  }
  return `Erro na chamada do Google Gemini (código ${res.status}). Verifique se a API Key do Gemini é válida ou troque de provedor em Configurações. Detalhe: ${detalhe}`
}

/**
 * Mensagem amigável em pt-BR a partir do resultado da chamada à OpenAI.
 * 503/429 (e falha de rede persistente) => indisponibilidade temporária; NÃO sugere chave inválida.
 */
export function mensagemErroOpenai(res: ResultadoChamadaIA): string {
  const detalhe = res.errText ? resumirErroProvedor(res.errText) : 'sem detalhes do provedor'
  if (res.status === 503 || res.status === 429 || res.status === 0) {
    return `O provedor OpenAI está temporariamente indisponível ou com limite atingido (erro temporário${
      res.status ? ` código ${res.status}` : ''
    }). Tentamos 3 vezes; aguarde alguns instantes e tente novamente. Detalhe: ${detalhe}`
  }
  return `Erro na chamada da OpenAI (código ${res.status}). Verifique se a API Key da OpenAI é válida ou troque de provedor em Configurações. Detalhe: ${detalhe}`
}

// Extrai a mensagem legível do corpo de erro do provedor (OpenAI/Gemini)
function resumirErroProvedor(errText: string): string {
  try {
    const parsed = JSON.parse(errText)
    const msg = parsed?.error?.message || parsed?.message || parsed?.error?.status
    if (msg) return String(msg)
  } catch {
    /* corpo não-JSON: usa trecho bruto */
  }
  return errText.slice(0, 200)
}
