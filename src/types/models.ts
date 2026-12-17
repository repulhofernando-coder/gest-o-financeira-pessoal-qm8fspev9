export type CategoriaTransacao =
  | 'Moradia'
  | 'Alimentação'
  | 'Delivery/Restaurantes'
  | 'Transporte'
  | 'Assinaturas'
  | 'Lazer'
  | 'Saúde'
  | 'Empréstimos/Acordos'
  | 'Salário'
  | 'Investimentos'
  | 'Outros'

export const CATEGORIAS_LISTA: CategoriaTransacao[] = [
  'Moradia',
  'Alimentação',
  'Delivery/Restaurantes',
  'Transporte',
  'Assinaturas',
  'Lazer',
  'Saúde',
  'Empréstimos/Acordos',
  'Salário',
  'Investimentos',
  'Outros',
]

export const CATEGORIAS_CORES: Record<CategoriaTransacao, string> = {
  Moradia: '#10B981', // Esmeralda
  Alimentação: '#3B82F6', // Azul
  'Delivery/Restaurantes': '#0EA5E9', // Céu
  Transporte: '#8B5CF6', // Violeta
  Assinaturas: '#F59E0B', // Âmbar
  Lazer: '#F97316', // Laranja
  Saúde: '#EC4899', // Rosa
  'Empréstimos/Acordos': '#EF4444', // Vermelho
  Salário: '#06B6D4', // Ciano
  Investimentos: '#84CC16', // Lime
  Outros: '#6366F1', // Índigo
}

// Categoria centralizada na tela Categorias. As tabelas consumidoras
// (transacoes, orcamentos, regras_categorizacao) continuam guardando a
// categoria como TEXTO — a tabela categorias é o catálogo do usuário.
export interface Categoria {
  id: string
  user_id: string
  nome: string
  cor: string
  descricao: string | null
  created_at: string
}

export interface Profile {
  id: string
  nome: string
  email: string
  created_at: string
}

export interface PerfilUsuario extends Profile {
  role: 'admin' | 'user'
  ativo: boolean
  plano: 'gratuito' | 'pro'
}

export interface Conta {
  id: string
  user_id: string
  nome: string
  instituicao: 'Itaú' | 'Nubank' | 'Outra'
  tipo: 'conta_corrente' | 'cartao_credito'
  saldo_real: number | null
  created_at: string
}

export type ProdutoLimite = 'cheque_especial' | 'cartao_credito'

export interface LimiteCredito {
  id: string
  user_id: string
  produto: ProdutoLimite
  limite_total: number
  limite_utilizado: number
  atualizado_em: string
  created_at: string
}

// Seções extraídas do extrato (Itaú) que NÃO viram lançamentos:
// posição consolidada (saldos) e limites de crédito.
export interface SaldoAplicacao {
  nome: string
  valor: number
}

export interface PosicaoConsolidada {
  saldo_conta_corrente: number | null
  aplicacoes: SaldoAplicacao[]
}

export interface LimiteDetectado {
  produto: ProdutoLimite
  limite_total: number
  limite_utilizado: number
}

export interface SaldosLimitesExtrato {
  posicao_consolidada: PosicaoConsolidada | null
  limites: LimiteDetectado[]
}

export interface Transacao {
  id: string
  user_id: string
  conta_id: string | null
  data: string // YYYY-MM-DD
  descricao: string
  valor: number
  tipo: 'receita' | 'despesa'
  categoria: CategoriaTransacao | string
  status: 'pago' | 'pendente'
  origem: 'manual' | 'importacao'
  parcela_atual: number | null
  parcela_total: number | null
  created_at: string
  contas?: Conta | null
}

export interface RegraCategorizacao {
  id: string
  user_id: string
  descricao: string
  categoria: string
  created_at: string
}

export interface Investimento {
  id: string
  user_id: string
  nome: string
  instituicao: 'Itaú' | 'Nubank' | 'Outra' | string
  tipo_produto:
    | 'Caixinha Nubank'
    | 'CDB Itaú'
    | 'Tesouro Direto'
    | 'Ações'
    | 'FIIs'
    | 'Fundos'
    | 'Cripto'
    | string
  objetivo: 'Reserva de Emergência' | 'Longo Prazo' | 'Objetivo Específico' | string
  indexador: string
  valor_aplicado: number
  valor_atual: number
  data_aplicacao: string
  created_at: string
}

export interface Orcamento {
  id: string
  user_id: string
  categoria: string
  mes: number
  ano: number
  limite: number
  created_at: string
}

export interface ConfiguracaoIA {
  id: string
  user_id: string
  provedor_ia: 'openai' | 'gemini' | null
  has_key?: boolean
  created_at: string
  updated_at: string
}

export interface PlanoConsultorIA {
  bloco_1_maior_ralo: {
    titulo: string
    categoria_ou_alvo: string
    valor_comprometido: string
    analise: string
  }
  bloco_2_gastos_evitaveis: {
    titulo: string
    itens: Array<{
      descricao: string
      impacto_estimado: string
      acao_recomendada: string
    }>
  }
  bloco_3_meta_economia: {
    titulo: string
    meta_valor: string
    percentual_sugerido: string
    justificativa: string
  }
}
