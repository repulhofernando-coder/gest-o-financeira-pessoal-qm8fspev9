import { Transacao } from '@/types/models'
import { despesasPorMes, linhasPorCategoria } from '@/lib/periodo'
import { MESES_PT_BR } from '@/lib/format'

// Projeção de fluxo futuro (próximos 12 meses) a partir de TODO o histórico:
// (a) média histórica de gastos variáveis,
// (b) assinaturas recorrentes identificadas (mesma descrição em 2+ meses),
// (c) parcelas futuras já identificadas (parcela_atual/parcela_total,
//     incluindo o formato "02/10" preservado na descrição pela importação).
export interface MesProjecao {
  chave: string // YYYY-MM
  rotulo: string
  variaveis: number
  recorrentes: number
  parcelas: number
  total: number
}

export interface ResultadoProjecao {
  meses: MesProjecao[]
  totalProjetado: number
  mediaVariaveis: number
  totalRecorrentes: number // soma mensal das recorrências
  parcelasDetalhe: Array<{ descricao: string; valorParcela: number; restantes: number }>
  mesesComDados: number
}

export interface ItemRecorrencia {
  descricao: string
  mediaMensal: number
  ocorrencias: number
}

export function calcularRecorrencias(transacoes: Transacao[]): ItemRecorrencia[] {
  const mesesPorDesc: Record<string, Map<string, number>> = {}
  for (const t of transacoes) {
    if (t.tipo !== 'despesa') continue
    const chaveMes = t.data.slice(0, 7)
    const desc = t.descricao.trim()
    if (!mesesPorDesc[desc]) mesesPorDesc[desc] = new Map()
    const m = mesesPorDesc[desc]
    m.set(chaveMes, (m.get(chaveMes) ?? 0) + Number(t.valor))
  }

  return Object.entries(mesesPorDesc)
    .filter(([, porMes]) => porMes.size >= 2)
    .map(([descricao, porMes]) => {
      const total = [...porMes.values()].reduce((a, b) => a + b, 0)
      return { descricao, mediaMensal: total / porMes.size, ocorrencias: porMes.size }
    })
    .sort((a, b) => b.mediaMensal - a.mediaMensal)
}

export function calcularProjecaoFluxo(
  transacoes: Transacao[],
  numeroMesesHistorico: number,
): ResultadoProjecao {
  const hoje = new Date()

  // ---------- (b) Assinaturas recorrentes: mesma descrição em 2+ meses ----------
  const recorrencias = calcularRecorrencias(transacoes)
  const descRecorrentes = new Set(recorrencias.map((r) => r.descricao))

  // ---------- (a) Gastos variáveis (exclui recorrentes e parcelas) ----------
  const porMes = despesasPorMes(
    transacoes.filter(
      (t) =>
        t.tipo === 'despesa' &&
        !(t.parcela_total && t.parcela_total > 1) &&
        !descRecorrentes.has(t.descricao.trim()),
    ),
  )

  const mesesComDados = Math.max(1, numeroMesesHistorico || porMes.size || 1)
  const somaVariaveis = [...porMes.values()].reduce((a, b) => a + b, 0)
  const mediaVariaveis = somaVariaveis / mesesComDados

  // ---------- (c) Parcelas futuras ----------
  const parcelasDetalhe: Array<{ descricao: string; valorParcela: number; restantes: number }> = []
  const parcelasPorMes = new Array(12).fill(0) as number[]

  for (const t of transacoes) {
    if (t.tipo !== 'despesa') continue
    const atual = t.parcela_atual ?? null
    const total = t.parcela_total ?? null
    let restantes = 0
    if (total && total > 1) {
      restantes = Math.max(0, total - (atual ?? 1))
    } else {
      // Compat: parcelas identificadas só pelo formato "xx/yy" na descrição
      const m = t.descricao.match(/(\d{1,2})\/(\d{1,2})\b/)
      if (m) {
        const atualDesc = parseInt(m[1], 10)
        const totalDesc = parseInt(m[2], 10)
        if (totalDesc > 1 && atualDesc >= 1 && atualDesc < totalDesc) {
          restantes = totalDesc - atualDesc
        }
      }
    }
    if (restantes > 0) {
      const valorParcela = Number(t.valor)
      parcelasDetalhe.push({ descricao: t.descricao, valorParcela, restantes })
      const limite = Math.min(restantes, 12)
      for (let i = 0; i < limite; i++) parcelasPorMes[i] += valorParcela
    }
  }

  // Total mensal das recorrências identificadas
  const totalRecorrentes = recorrencias.reduce((a, r) => a + r.mediaMensal, 0)

  // ---------- Monta os 12 meses futuros ----------
  const meses: MesProjecao[] = []
  let totalProjetado = 0
  for (let i = 1; i <= 12; i++) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1)
    const a = d.getFullYear()
    const m = d.getMonth() + 1
    const chave = `${a}-${String(m).padStart(2, '0')}`
    const parcelas = parcelasPorMes[i - 1]
    const recorrentes = totalRecorrentes
    const variaveis = mediaVariaveis
    const total = variaveis + recorrentes + parcelas
    totalProjetado += total
    const nome = MESES_PT_BR.find((x) => x.valor === m)?.nome ?? String(m)
    meses.push({
      chave,
      rotulo: `${nome.slice(0, 3)}/${String(a).slice(2)}`,
      variaveis: arred(variaveis),
      recorrentes: arred(recorrentes),
      parcelas: arred(parcelas),
      total: arred(total),
    })
  }

  return {
    meses,
    totalProjetado: arred(totalProjetado),
    mediaVariaveis: arred(mediaVariaveis),
    totalRecorrentes: arred(totalRecorrentes),
    parcelasDetalhe,
    mesesComDados,
  }
}

function arred(v: number): number {
  return Math.round(v * 100) / 100
}

export interface ItemCategoriaProjecao {
  categoria: string
  total: number
  mediaMensal: number
  projecaoSemestral: number
  projecaoAnual: number
  recorrente: boolean
  ocorrencias: number
  mesesPresentes: number
}

// Fachada usada pela aba Análise: monta a série de 12 meses futuros e a
// tabela de categorias (média mensal + projeções 6/12 m) em uma chamada.
export function projetarFluxoFuturo(params: {
  transacoes: Transacao[]
  todasTransacoes: Transacao[]
  mesesHistorico: number
  mesesProjecao: number
}): { serie: MesProjecao[]; porCategoria: ItemCategoriaProjecao[] } {
  const historico =
    params.todasTransacoes && params.todasTransacoes.length > 0
      ? params.todasTransacoes
      : params.transacoes
  const resultado = calcularProjecaoFluxo(historico, params.mesesHistorico)
  const serie = resultado.meses.slice(0, Math.max(1, params.mesesProjecao))

  const despesasHistorico = historico.filter((t) => t.tipo === 'despesa')
  const descRecorrentes = new Set(calcularRecorrencias(despesasHistorico).map((r) => r.descricao))
  const recorrentesSet = new Set(descRecorrentes)
  const porCategoria = linhasPorCategoria(
    despesasHistorico,
    params.mesesHistorico || 0,
    new Set(['Assinaturas']),
  ).map((l) => ({ ...l, recorrente: l.recorrente || recorrentesSet.has(l.categoria) }))

  return { serie, porCategoria }
}
