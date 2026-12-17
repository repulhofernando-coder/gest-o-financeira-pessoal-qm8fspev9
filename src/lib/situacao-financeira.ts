import { Conta, Transacao } from '@/types/models'

// Situação financeira real do usuário (saldos bancários + resultado acumulado
// de todo o histórico). Enviada ao Consultor de IA para que a meta de economia
// parta do saldo real — e não só do resultado do período filtrado.
export interface ContaSituacao {
  nome: string
  instituicao: string
  tipo: string
  saldo_real: number | null
}

export interface SituacaoFinanceira {
  conta_corrente_principal: ContaSituacao | null
  contas: ContaSituacao[]
  total_receitas_historico: number
  total_despesas_historico: number
  resultado_acumulado_historico: number
}

export function montarSituacaoFinanceira(
  contas: Conta[],
  todasTransacoes: Transacao[],
): SituacaoFinanceira {
  const contasSituacao: ContaSituacao[] = contas.map((c) => ({
    nome: c.nome,
    instituicao: c.instituicao,
    tipo: c.tipo,
    saldo_real: c.saldo_real === null || c.saldo_real === undefined ? null : Number(c.saldo_real),
  }))

  const principal =
    contasSituacao.find((c) => c.tipo === 'conta_corrente' && c.saldo_real !== null) ?? null

  let totalReceitas = 0
  let totalDespesas = 0
  for (const t of todasTransacoes) {
    if (t.tipo === 'receita') totalReceitas += Number(t.valor)
    else if (t.tipo === 'despesa') totalDespesas += Number(t.valor)
  }

  return {
    conta_corrente_principal: principal,
    contas: contasSituacao,
    total_receitas_historico: totalReceitas,
    total_despesas_historico: totalDespesas,
    resultado_acumulado_historico: totalReceitas - totalDespesas,
  }
}
