// Tipos e cálculos de janela temporal para os seletores de período do
// Dashboard e da aba Análise & Economia.
export type TipoPeriodo = 'mensal' | 'semestral' | 'anual' | 'tudo'

export const OPCOES_PERIODO: Array<{ valor: TipoPeriodo; rotulo: string }> = [
  { valor: 'mensal', rotulo: 'Este Mês' },
  { valor: 'semestral', rotulo: 'Últimos 6 Meses' },
  { valor: 'anual', rotulo: 'Este Ano / 12 Meses' },
  { valor: 'tudo', rotulo: 'Todo o Período' },
]

export interface JanelaPeriodo {
  tipo: TipoPeriodo
  dataInicio: string | null // YYYY-MM-DD (null = todo o histórico)
  dataFim: string
  rotuloCurto: string
  // Nº de meses no período — usado para médias mensais.
  meses: number
}

function paraIso(d: Date): string {
  const a = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${a}-${m}-${dia}`
}

export function calcularJanela(tipo: TipoPeriodo, ano: number): JanelaPeriodo {
  const hoje = new Date()
  const dataFim = paraIso(hoje)

  if (tipo === 'tudo') {
    return {
      tipo,
      dataInicio: null,
      dataFim,
      rotuloCurto: 'Todo o Período',
      meses: 0, // calculado a partir dos dados reais
    }
  }

  if (tipo === 'mensal') {
    const mes = hoje.getMonth() + 1
    const ultimoDia = new Date(hoje.getFullYear(), mes, 0).getDate()
    const mesStr = String(mes).padStart(2, '0')
    return {
      tipo,
      dataInicio: `${hoje.getFullYear()}-${mesStr}-01`,
      dataFim: `${hoje.getFullYear()}-${mesStr}-${String(ultimoDia).padStart(2, '0')}`,
      rotuloCurto: `${MESES_ABREV[mes - 1]}/${String(hoje.getFullYear()).slice(2)}`,
      meses: 1,
    }
  }

  if (tipo === 'semestral') {
    const inicio = new Date(hoje.getFullYear(), hoje.getMonth() - 5, 1)
    const meses = 6
    return {
      tipo,
      dataInicio: paraIso(inicio),
      dataFim,
      rotuloCurto: 'Últimos 6 meses',
      meses,
    }
  }

  // anual: do 1º de janeiro do ano selecionado até hoje; se o ano corrente
  // ainda tem menos de 12 meses corridos, cobre os últimos 12 meses.
  const inicioAno = new Date(ano, 0, 1)
  const mesesDesdeInicio =
    (hoje.getFullYear() - inicioAno.getFullYear()) * 12 +
    (hoje.getMonth() - inicioAno.getMonth()) +
    1
  const usarUltimos12 = mesesDesdeInicio < 12
  const inicio = usarUltimos12 ? new Date(hoje.getFullYear(), hoje.getMonth() - 11, 1) : inicioAno
  const meses = usarUltimos12 ? 12 : mesesDesdeInicio
  return {
    tipo: 'anual',
    dataInicio: paraIso(inicio),
    dataFim,
    rotuloCurto: usarUltimos12 ? 'Últimos 12 meses' : `Ano ${ano}`,
    meses,
  }
}

const MESES_ABREV = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
]

export function nomeMesAbrev(ano: number, mes: number): string {
  return `${MESES_ABREV[mes - 1] ?? ''}/${String(ano).slice(2)}`
}

export interface AgregadoPeriodo {
  receitas: number
  despesas: number
  saldo: number
  // Médias mensais: total dividido pelos meses efetivos com dados (mínimo 1).
  receitasMedia: number
  despesasMedia: number
  saldoMedia: number
  acumulado: boolean // true quando período > 1 mês
}

export function agregarTransacoes(
  transacoes: TransacaoLike[],
  mesesPeriodo: number,
): AgregadoPeriodo {
  let receitas = 0
  let despesas = 0
  for (const t of transacoes) {
    if (t.tipo === 'receita') receitas += Number(t.valor)
    else despesas += Number(t.valor)
  }
  // "Todo o Período": nº de meses calculado a partir dos dados reais
  const meses = mesesPeriodo && mesesPeriodo > 0 ? mesesPeriodo : contarMesesComDados(transacoes)
  return construirAgregado(receitas, despesas, meses)
}

// Nº de meses distintos (chave YYYY-MM) presentes nas transações.
export function contarMesesComDados(transacoes: TransacaoLike[]): number {
  const meses = new Set<string>()
  for (const t of transacoes) {
    const chave = String((t as any).data ?? '').slice(0, 7)
    if (chave) meses.add(chave)
  }
  return Math.max(1, meses.size)
}

export function construirAgregado(
  receitas: number,
  despesas: number,
  mesesPeriodo: number,
): AgregadoPeriodo {
  const meses = Math.max(1, mesesPeriodo)
  const saldo = receitas - despesas
  return {
    receitas,
    despesas,
    saldo,
    receitasMedia: receitas / meses,
    despesasMedia: despesas / meses,
    saldoMedia: saldo / meses,
    acumulado: mesesPeriodo > 1,
  }
}

export interface TransacaoLike {
  tipo: string
  valor: number | string
  categoria?: string
  descricao?: string
}

export interface LinhaCategoria {
  categoria: string
  total: number
  mediaMensal: number
  projecaoSemestral: number
  projecaoAnual: number
  recorrente: boolean
  ocorrencias: number
  mesesPresentes: number
}

// Agrega despesas por categoria dentro da janela e calcula média mensal e
// projeções (6 e 12 meses). "recorrente" = a mesma descrição aparece em mais
// de um mês distinto (assinatura/gasto fixo) ou pertence à categoria Assinaturas.
export function linhasPorCategoria(
  transacoes: TransacaoLike[],
  mesesPeriodo: number,
  categoriasRecorrentes?: Set<string>,
): LinhaCategoria[] {
  const meses = Math.max(1, mesesPeriodo)
  interface AcumCat {
    total: number
    ocorrencias: number
    mesesSet: Set<string>
    descsPorMes: Map<string, Set<string>>
  }
  const mapa: Record<string, AcumCat> = {}

  for (const t of transacoes) {
    if (t.tipo !== 'despesa') continue
    const cat = t.categoria || 'Outros'
    if (!mapa[cat]) {
      mapa[cat] = { total: 0, ocorrencias: 0, mesesSet: new Set(), descsPorMes: new Map() }
    }
    const acc = mapa[cat]
    acc.total += Number(t.valor)
    acc.ocorrencias += 1
    const mesChave = (t as any).data ? String((t as any).data).slice(0, 7) : ''
    if (mesChave) acc.mesesSet.add(mesChave)
    if (t.descricao) {
      if (!acc.descsPorMes.has(mesChave)) acc.descsPorMes.set(mesChave, new Set())
      acc.descsPorMes.get(mesChave)!.add(t.descricao.trim().toLowerCase())
    }
  }

  const linhas: LinhaCategoria[] = Object.entries(mapa).map(([categoria, acc]) => {
    // Detecção de recorrência: alguma descrição aparece em 2+ meses distintos
    // (assinatura/gasto fixo) — ou a categoria já veio marcada de fora.
    let recorrente = categoriasRecorrentes?.has(categoria) ?? false
    if (!recorrente) {
      const mesesPorDesc: Record<string, Set<string>> = {}
      for (const [mesChave, descs] of acc.descsPorMes.entries()) {
        for (const d of descs) {
          if (!mesesPorDesc[d]) mesesPorDesc[d] = new Set()
          mesesPorDesc[d].add(mesChave)
        }
      }
      recorrente = Object.values(mesesPorDesc).some((set) => set.size >= 2)
    }

    return {
      categoria,
      total: acc.total,
      mediaMensal: acc.total / meses,
      projecaoSemestral: (acc.total / meses) * 6,
      projecaoAnual: (acc.total / meses) * 12,
      recorrente,
      ocorrencias: acc.ocorrencias,
      mesesPresentes: acc.mesesSet.size,
    }
  })

  linhas.sort((a, b) => b.total - a.total)
  return linhas
}

// Rótulo longo do período para títulos/subtítulos.
export function rotuloPeriodo(tipo: TipoPeriodo): string {
  switch (tipo) {
    case 'mensal':
      return 'Este Mês'
    case 'semestral':
      return 'Últimos 6 Meses'
    case 'anual':
      return 'Este Ano / Últimos 12 Meses'
    default:
      return 'Todo o Período'
  }
}

// Períodos com mais de 1 mês exibem acumulado + média mensal nos cards.
export function tipoExibeMedias(tipo: TipoPeriodo): boolean {
  return tipo !== 'mensal'
}

// Somatório de despesas por mês (chave YYYY-MM) dentro das transações.
export function despesasPorMes(transacoes: TransacaoLike[]): Map<string, number> {
  const mapa = new Map<string, number>()
  for (const t of transacoes) {
    if (t.tipo !== 'despesa') continue
    const chave = String((t as any).data ?? '').slice(0, 7)
    if (!chave) continue
    mapa.set(chave, (mapa.get(chave) ?? 0) + Number(t.valor))
  }
  return mapa
}
