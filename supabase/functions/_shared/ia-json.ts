// Parsing robusto da resposta de IA (Gemini/OpenAI) para JSON.
// Motivação: o modelo Gemini (gemini-3.5-flash-lite) pode devolver partes extras
// em candidates[0].content.parts (partes de "thought"/raciocínio antes do texto
// final), texto com cercas de markdown (```json ... ```) ou texto antes/depois
// do JSON. Este helper concatena as partes de texto, remove cercas e extrai o
// primeiro objeto/array JSON BALANCEADO (não depende de regex gulosa nem de trim).

export interface RespostaGemini {
  candidates?: Array<{
    finishReason?: string
    content?: { parts?: Array<{ text?: string; thought?: boolean }> }
  }>
}

export interface ExtracaoJson {
  ok: boolean
  valor?: unknown
  erro?: string
  /** Trecho bruto (até 300 chars) para diagnóstico no banner de erro */
  trechoBruto?: string
}

/** Junta as partes de texto do Gemini, IGNORANDO partes de raciocínio (thought: true). */
export function extrairTextoGemini(data: RespostaGemini | unknown): string {
  const parts = (data as RespostaGemini)?.candidates?.[0]?.content?.parts
  if (!Array.isArray(parts)) return ''
  const textos = parts
    .filter(
      (p) => p && typeof p.text === 'string' && p.text.trim() !== '' && p.thought !== true, // descarta raciocínio interno do modelo
    )
    .map((p) => p.text as string)
  if (textos.length > 0) return textos.join('\n')
  // Fallback: se só houver partes thought (não deveria), usa a última disponível
  const pensamentos = parts
    .filter((p) => p && typeof p.text === 'string' && p.text.trim() !== '')
    .map((p) => p.text as string)
  return pensamentos.length ? pensamentos[pensamentos.length - 1] : ''
}

export interface ExtracaoTextoGemini {
  texto: string
  /** 'normal' = partes sem thought; 'thought' = só havia partes de raciocínio; 'vazio' = nada utilizável */
  fonte: 'normal' | 'thought' | 'vazio'
}

/** Separa as partes de texto de um candidate em texto normal e texto de raciocínio. */
function textosDeParts(parts: Array<{ text?: string; thought?: boolean }> | undefined): {
  normal: string
  thought: string
} {
  if (!Array.isArray(parts)) return { normal: '', thought: '' }
  const normais: string[] = []
  const pensamentos: string[] = []
  for (const p of parts) {
    if (!p || typeof p.text !== 'string' || p.text.trim() === '') continue
    if (p.thought) pensamentos.push(p.text)
    else normais.push(p.text)
  }
  return { normal: normais.join('\n'), thought: pensamentos.join('\n') }
}

/**
 * Extração ROBUSTA do texto do Gemini:
 * 1) primeiro candidate com partes de texto "normais" (sem thought);
 * 2) senão, VARRE TODOS os candidates procurando partes normais;
 * 3) senão, fallback: usa o texto das partes marcadas como thought
 *    (o JSON pode ter sido devolvido inteiro como raciocínio);
 * 4) senão, vazio (o chamador monta o erro com trecho bruto).
 */
export function extrairTextoGeminiRobusto(data: RespostaGemini | unknown): ExtracaoTextoGemini {
  const candidates = (data as RespostaGemini)?.candidates
  if (Array.isArray(candidates)) {
    // 1) e 2): primeiro candidate com texto normal (inclui o candidates[0])
    for (const cand of candidates) {
      const t = textosDeParts(cand?.content?.parts)
      if (t.normal.trim()) return { texto: t.normal, fonte: 'normal' }
    }
    // 3): fallback — partes thought podem conter o JSON útil
    for (const cand of candidates) {
      const t = textosDeParts(cand?.content?.parts)
      if (t.thought.trim()) return { texto: t.thought, fonte: 'thought' }
    }
  }
  return { texto: '', fonte: 'vazio' }
}

/**
 * Trecho bruto (até ~300 chars) da resposta recebida, para diagnóstico no erro.
 * MEMÓRIA: NÃO serializa a resposta inteira (JSON.stringify da resposta completa
 * do Gemini duplica o payload em memória só para truncar 300 chars). Serializa
 * apenas campos pequenos/relevantes (finishReason, partes de texto truncadas).
 */
export function trechoBrutoResposta(data: unknown, max = 300): string {
  try {
    const resposta = data as RespostaGemini & {
      promptFeedback?: { blockReason?: string }
    }
    if (!resposta || typeof resposta !== 'object') return '[resposta não serializável]'

    const pedacos: string[] = []
    const candidates = Array.isArray(resposta.candidates) ? resposta.candidates : []
    candidates.slice(0, 2).forEach((cand, i) => {
      const partes = Array.isArray(cand?.content?.parts) ? cand.content.parts : []
      const textos = partes
        .map((p) => (p && typeof p.text === 'string' ? p.text : ''))
        .filter((t) => t.trim() !== '')
        .map((t) => (t.length > 120 ? `${t.slice(0, 120)}…` : t))
      pedacos.push(
        `candidate[${i}]{finishReason:${cand?.finishReason ?? '—'},parts:[${textos.join(' | ')}]}`,
      )
    })
    if (resposta.promptFeedback?.blockReason) {
      pedacos.push(`blockReason:${resposta.promptFeedback.blockReason}`)
    }
    const trecho = pedacos.join(' ; ')
    return trecho.slice(0, max)
  } catch {
    return '[resposta não serializável]'
  }
}

/** Remove cercas de markdown (```json ... ```) e espaços das bordas. */
function removerCercasMarkdown(texto: string): string {
  return texto
    .replace(/```[a-zA-Z0-9_-]*\s*/g, '')
    .replace(/```/g, '')
    .trim()
}

/**
 * Extrai candidatos JSON balanceados (objetos/arrays completos) de um texto.
 * Retorna cada candidato com chaves/colchetes balanceados, na ordem em que abre.
 */
function candidatosBalanceados(texto: string): string[] {
  const aberturas: Array<{ ch: string; fecha: string; i: number }> = []
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i]
    if (ch === '{' || ch === '[') {
      aberturas.push({ ch, fecha: ch === '{' ? '}' : ']', i })
    }
  }
  const encontrados: string[] = []
  let ultimoFim = -1
  for (const a of aberturas) {
    if (a.i <= ultimoFim) continue // já coberto por um candidato anterior
    let nivel = 0
    let dentroString = false
    let escapado = false
    for (let j = a.i; j < texto.length; j++) {
      const c = texto[j]
      if (dentroString) {
        if (escapado) escapado = false
        else if (c === '\\') escapado = true
        else if (c === '"') dentroString = false
        continue
      }
      if (c === '"') dentroString = true
      else if (c === a.ch) nivel++
      else if (c === a.fecha) {
        nivel--
        if (nivel === 0) {
          encontrados.push(texto.slice(a.i, j + 1))
          ultimoFim = j
          break
        }
      }
    }
  }
  return encontrados
}

export { candidatosBalanceados }

// Aliases usados pelas edge functions (analisar-extrato, consultor-ia):
// nomes curtos para extrairTextoGemini / extrairJsonIa.
export const extrairTextoIA = extrairTextoGemini

export function parseJsonIA(textoBruto: string): ExtracaoJson {
  return extrairJsonIa(textoBruto)
}

/**
 * Interpreta a saída bruta da IA como JSON de forma tolerante:
 * 1) parse direto; 2) remove cercas de markdown; 3) extrai o primeiro
 * objeto/array JSON balanceado (pulando texto antes/depois).
 */
export function extrairJsonIa(textoBruto: string): ExtracaoJson {
  const bruto = String(textoBruto ?? '')
  const trechoBruto = bruto.slice(0, 300)

  if (bruto.trim() === '') {
    return {
      ok: false,
      trechoBruto,
      erro: 'A IA retornou uma resposta vazia.',
    }
  }

  const direto = tryParse(bruto.trim())
  if (direto !== undefined) return { ok: true, valor: direto, trechoBruto }

  const semCercas = removerCercasMarkdown(bruto)
  const parseSemCercas = tryParse(semCercas)
  if (parseSemCercas !== undefined) {
    return { ok: true, valor: parseSemCercas, trechoBruto }
  }

  for (const candidato of candidatosBalanceados(semCercas)) {
    const valor = tryParse(candidato)
    if (valor !== undefined) return { ok: true, valor, trechoBruto }
  }

  return {
    ok: false,
    trechoBruto,
    erro:
      'A IA retornou uma resposta em formato inesperado (não foi possível extrair o JSON).' +
      ` Resposta recebida (início): "${trechoBruto}"`,
  }
}

function tryParse(texto: string): unknown | undefined {
  try {
    return JSON.parse(texto)
  } catch {
    return undefined
  }
}

/**
 * Mensagem de erro pt-BR quando o JSON da IA não pôde ser interpretado,
 * incluindo o motivo (ex.: MAX_TOKENS corta o JSON) e o trecho bruto recebido.
 */
export function mensagemJsonInvalido(
  base: string,
  extraido: ExtracaoJson,
  finishReason?: string,
): string {
  const partes: string[] = [base]
  if (finishReason && finishReason !== 'STOP') {
    if (finishReason === 'MAX_TOKENS') {
      partes.push(
        'A resposta da IA foi cortada por limite de tokens (JSON incompleto). Tente novamente; se persistir, use um extrato menor ou troque de provedor em Configurações.',
      )
    } else {
      partes.push(`Motivo do encerramento da resposta: ${finishReason}.`)
    }
  } else if (extraido.erro) {
    partes.push(extraido.erro)
  }
  if (extraido.trechoBruto) {
    partes.push(`Resposta recebida (início): "${extraido.trechoBruto}"`)
  }
  return partes.join(' ')
}
