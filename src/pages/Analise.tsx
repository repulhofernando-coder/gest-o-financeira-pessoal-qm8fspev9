import { useState, useEffect, useMemo } from 'react'
import {
  TrendingUp,
  Repeat,
  CalendarDays,
  Sparkles,
  Loader2,
  ShieldCheck,
  LineChart as LineChartIcon,
} from 'lucide-react'
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts'
import { toast } from 'sonner'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

import { useFiltro } from '@/hooks/use-filtro'
import { transacoesService, aiService, limitesService, contasService } from '@/services/api'
import {
  Transacao,
  PlanoConsultorIA,
  LimiteCredito,
  Conta,
  CATEGORIAS_CORES,
  CategoriaTransacao,
} from '@/types/models'
import { formatMoeda, MESES_PT_BR } from '@/lib/format'
import { calcularJanela, agregarTransacoes, tipoExibeMedias, rotuloPeriodo } from '@/lib/periodo'
import { projetarFluxoFuturo, ItemCategoriaProjecao } from '@/lib/projecao-fluxo'
import { montarSituacaoFinanceira } from '@/lib/situacao-financeira'

export default function Analise() {
  const { mes, ano, periodo } = useFiltro()
  const [loading, setLoading] = useState(true)
  const [transacoesPeriodo, setTransacoesPeriodo] = useState<Transacao[]>([])
  const [todasTransacoes, setTodasTransacoes] = useState<Transacao[]>([])

  // Estado do Consultor de IA
  const [analisandoIA, setAnalisandoIA] = useState(false)
  const [planoIA, setPlanoIA] = useState<PlanoConsultorIA | null>(null)
  const [limites, setLimites] = useState<LimiteCredito[]>([])
  const [contas, setContas] = useState<Conta[]>([])

  useEffect(() => {
    document.title = 'Análise & Consultor de IA | FinPessoal'
  }, [])

  // Janela do período selecionado (mensal usa mes/ano; demais usam hoje)
  const janela = useMemo(() => calcularJanela(periodo, ano), [periodo, ano])

  const carregarDados = async () => {
    try {
      setLoading(true)
      const [periodoData, todasData, limitesData, contasData] = await Promise.all([
        transacoesService.listar({
          dataInicio: janela.dataInicio,
          dataFim: janela.dataFim,
        }),
        transacoesService.listar(),
        limitesService.listar(),
        contasService.listar(),
      ])
      setTransacoesPeriodo(periodoData)
      setTodasTransacoes(todasData)
      setLimites(limitesData || [])
      setContas(contasData || [])
    } catch (err: any) {
      console.error(err)
      toast.error('Erro ao carregar dados de análise')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    carregarDados()
  }, [mes, ano, periodo])

  // Recarrega em tempo real após exclusão (individual ou em massa) ou limpeza
  // total dos dados — sem precisar de F5. O plano da IA é descartado porque
  // foi gerado a partir de transações que podem não existir mais.
  useEffect(() => {
    const handleAtualizar = () => {
      setPlanoIA(null)
      carregarDados()
    }
    window.addEventListener('transacao-atualizada', handleAtualizar)
    return () => window.removeEventListener('transacao-atualizada', handleAtualizar)
  }, [])

  // Cálculos do período selecionado
  const totalDespesasPeriodo = useMemo(() => {
    return transacoesPeriodo
      .filter((t) => t.tipo === 'despesa')
      .reduce((acc, t) => acc + Number(t.valor), 0)
  }, [transacoesPeriodo])

  const totalReceitasPeriodo = useMemo(() => {
    return transacoesPeriodo
      .filter((t) => t.tipo === 'receita')
      .reduce((acc, t) => acc + Number(t.valor), 0)
  }, [transacoesPeriodo])

  const agregado = useMemo(
    () => agregarTransacoes(transacoesPeriodo, janela.meses || 1),
    [transacoesPeriodo, janela],
  )
  const exibeMedias = tipoExibeMedias(periodo)
  const rotulo = rotuloPeriodo(periodo)

  const top5Categorias = useMemo(() => {
    const mapa: Record<string, number> = {}
    transacoesPeriodo
      .filter((t) => t.tipo === 'despesa')
      .forEach((t) => {
        mapa[t.categoria] = (mapa[t.categoria] || 0) + Number(t.valor)
      })

    const lista = Object.entries(mapa).map(([cat, val]) => ({
      categoria: cat,
      valor: val,
      percentual: totalDespesasPeriodo > 0 ? (val / totalDespesasPeriodo) * 100 : 0,
    }))

    lista.sort((a, b) => b.valor - a.valor)
    return lista.slice(0, 5)
  }, [transacoesPeriodo, totalDespesasPeriodo])

  const maiorValorCat = top5Categorias[0]?.valor || 1

  // Cálculos de Top 5 Estabelecimentos / Descrições
  const top5Estabelecimentos = useMemo(() => {
    const mapa: Record<string, { total: number; count: number }> = {}
    transacoesPeriodo
      .filter((t) => t.tipo === 'despesa')
      .forEach((t) => {
        const key = t.descricao.trim()
        if (!mapa[key]) mapa[key] = { total: 0, count: 0 }
        mapa[key].total += Number(t.valor)
        mapa[key].count += 1
      })

    const lista = Object.entries(mapa).map(([desc, item]) => ({
      descricao: desc,
      total: item.total,
      ocorrencias: item.count,
      percentual: totalDespesasPeriodo > 0 ? (item.total / totalDespesasPeriodo) * 100 : 0,
    }))

    lista.sort((a, b) => b.total - a.total)
    return lista.slice(0, 5)
  }, [transacoesPeriodo, totalDespesasPeriodo])

  // Raio-X de Recorrências (descrições repetidas no histórico completo)
  const recorrencias = useMemo(() => {
    const mapa: Record<string, number[]> = {}
    todasTransacoes
      .filter((t) => t.tipo === 'despesa')
      .forEach((t) => {
        const desc = t.descricao.trim()
        if (!mapa[desc]) mapa[desc] = []
        mapa[desc].push(Number(t.valor))
      })

    return Object.entries(mapa)
      .filter(([_, valores]) => valores.length >= 2)
      .map(([desc, valores]) => ({
        descricao: desc,
        ocorrencias: valores.length,
        mediaMensal: valores.reduce((a, b) => a + b, 0) / valores.length,
      }))
      .sort((a, b) => b.mediaMensal - a.mediaMensal)
      .slice(0, 6)
  }, [todasTransacoes])

  // Raio-X de Parcelas Futuras Comprometidas
  const parcelasComprometidas = useMemo(() => {
    const comParcelas = todasTransacoes.filter(
      (t) => t.tipo === 'despesa' && t.parcela_total && t.parcela_total > 1,
    )

    let totalFuturoComprometido = 0
    const mapaParcelas: Record<string, { valorParcela: number; restantes: number; total: number }> =
      {}

    comParcelas.forEach((t) => {
      const atual = t.parcela_atual || 1
      const total = t.parcela_total || 1
      const restantes = Math.max(0, total - atual)
      const valorParcela = Number(t.valor)

      if (restantes > 0) {
        totalFuturoComprometido += valorParcela * restantes
        mapaParcelas[t.descricao] = {
          valorParcela,
          restantes,
          total,
        }
      }
    })

    return {
      totalComprometido: totalFuturoComprometido,
      itens: Object.entries(mapaParcelas).map(([desc, data]) => ({
        descricao: desc,
        ...data,
      })),
    }
  }, [todasTransacoes])

  // Projeção de fluxo dos próximos 12 meses (variáveis + recorrentes + parcelas)
  // e tabela comparativa por categoria: média mensal + projeções 6 e 12 meses
  const { serie: projecaoMensal, porCategoria: projecaoCategorias } = useMemo(
    () =>
      projetarFluxoFuturo({
        transacoes: transacoesPeriodo,
        todasTransacoes,
        mesesHistorico: janela.meses || 1,
        mesesProjecao: 12,
      }),
    [transacoesPeriodo, todasTransacoes, janela],
  )

  // Ação: Analisar Meus Gastos com IA
  const handleConsultarIA = async () => {
    if (transacoesPeriodo.length === 0) {
      toast.error('Não há transações no período selecionado para analisar.')
      return
    }

    try {
      setAnalisandoIA(true)

      const mesNome = MESES_PT_BR.find((m) => m.valor === mes)?.nome || String(mes)

      // Resumo estritamente agregado sem dados sensíveis
      const resumoAgregado = {
        periodo: rotulo,
        mes_ano: `${mesNome}/${ano}`,
        total_receitas: totalReceitasPeriodo,
        total_despesas: totalDespesasPeriodo,
        saldo: totalReceitasPeriodo - totalDespesasPeriodo,
        categorias: top5Categorias.map((c) => ({
          categoria: c.categoria,
          total: c.valor,
          percentual: c.percentual,
        })),
        top_estabelecimentos: top5Estabelecimentos.map((e) => ({
          descricao: e.descricao,
          total: e.total,
          ocorrencias: e.ocorrencias,
        })),
        recorrencias: recorrencias.map((r) => ({
          descricao: r.descricao,
          media_mensal: r.mediaMensal,
        })),
        parcelas_futuras_total: parcelasComprometidas.totalComprometido,
        // Situação real: saldo_real das contas (pode ser negativo = dívida/cheque
        // especial) e resultado acumulado de todo o histórico. O plano deve partir
        // deles, não só do resultado do período acima.
        situacao_financeira: montarSituacaoFinanceira(contas, todasTransacoes),
        // Dados de limite capturados na importação do extrato (para alertar risco de cheque especial)
        limites_credito: limites.map((l) => ({
          produto: l.produto,
          limite_total: Number(l.limite_total),
          limite_utilizado: Number(l.limite_utilizado),
          percentual_uso:
            Number(l.limite_total) > 0
              ? Math.round((Number(l.limite_utilizado) / Number(l.limite_total)) * 100)
              : 0,
        })),
      }

      const res = await aiService.consultarIA(resumoAgregado)
      setPlanoIA(res.plano)
      toast.success('Plano de economia gerado com sucesso pela IA!')
    } catch (err: any) {
      console.error(err)
      toast.error(err.message || 'Erro ao gerar análise com o Consultor de IA')
    } finally {
      setAnalisandoIA(false)
    }
  }

  return (
    <div className="space-y-6 motion-safe:animate-fade-in">
      {/* Topo com Título e Botão Consultor IA */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Análise Financeira & Inteligência Artificial
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Rankings de gastos, detecção de recorrências e plano estratégico de economia
          </p>
        </div>

        <Button
          onClick={handleConsultarIA}
          disabled={analisandoIA || loading}
          className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl gap-2 font-semibold shadow-sm shadow-emerald-600/20"
        >
          {analisandoIA ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Sparkles className="size-4" />
          )}
          {analisandoIA ? 'Analisando seus gastos…' : 'Analisar Meus Gastos com IA'}
        </Button>
      </div>

      {/* Cards: Acumulado + Média mensal do período selecionado */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="rounded-2xl shadow-sm border bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Saldo — {rotulo}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-7 w-2/3" />
            ) : (
              <div>
                <span
                  className={`text-xl font-extrabold tabular-nums ${
                    agregado.saldo >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                  }`}
                >
                  {formatMoeda(agregado.saldo)}
                </span>
                {exibeMedias && (
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Média mensal: {formatMoeda(agregado.saldoMedia)}
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm border bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Receitas — {rotulo}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-7 w-2/3" />
            ) : (
              <div>
                <span className="text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatMoeda(agregado.receitas)}
                </span>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {exibeMedias
                    ? `Acumulado — média mensal: ${formatMoeda(agregado.receitasMedia)}`
                    : 'Entradas no período'}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm border bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Despesas — {rotulo}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-7 w-2/3" />
            ) : (
              <div>
                <span className="text-xl font-extrabold tabular-nums text-rose-500">
                  {formatMoeda(agregado.despesas)}
                </span>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {exibeMedias
                    ? `Acumulado — média mensal: ${formatMoeda(agregado.despesasMedia)}`
                    : 'Saídas no período'}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Painel do Consultor de IA (Se gerado) */}
      {planoIA && (
        <Card className="rounded-2xl border-2 border-emerald-500/30 bg-gradient-to-b from-emerald-500/5 to-transparent shadow-md overflow-hidden">
          <CardHeader className="pb-3 border-b bg-emerald-500/10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="size-8 rounded-lg bg-emerald-500 text-white flex items-center justify-center">
                  <Sparkles className="size-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-foreground">
                    Plano Personalizado de Economia — Consultor FinPessoal IA
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Estratégia prática gerada sob medida com base nos seus gastos reais
                  </p>
                </div>
              </div>
              <Badge
                variant="outline"
                className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold"
              >
                Plano Ativo
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-5 sm:p-6 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Bloco 1: Onde está o maior ralo financeiro */}
              <div className="rounded-xl border bg-card p-4 space-y-2.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-500 uppercase tracking-wider">
                    Bloco 1
                  </span>
                  <Badge variant="destructive" className="text-[10px]">
                    Maior Ralo
                  </Badge>
                </div>
                <h3 className="text-sm font-bold text-foreground">
                  {planoIA.bloco_1_maior_ralo.titulo}
                </h3>
                <div className="p-2.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold text-xs flex items-center justify-between">
                  <span>{planoIA.bloco_1_maior_ralo.categoria_ou_alvo}</span>
                  <span className="tabular-nums">
                    {planoIA.bloco_1_maior_ralo.valor_comprometido}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {planoIA.bloco_1_maior_ralo.analise}
                </p>
              </div>

              {/* Bloco 2: Gastos evitáveis ou supérfluos identificados */}
              <div className="rounded-xl border bg-card p-4 space-y-2.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-500 uppercase tracking-wider">
                    Bloco 2
                  </span>
                  <Badge
                    variant="outline"
                    className="text-[10px] text-amber-600 border-amber-300 bg-amber-50 dark:bg-amber-950/40"
                  >
                    Oportunidades
                  </Badge>
                </div>
                <h3 className="text-sm font-bold text-foreground">
                  {planoIA.bloco_2_gastos_evitaveis.titulo}
                </h3>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {planoIA.bloco_2_gastos_evitaveis.itens?.map((item, idx) => (
                    <div key={idx} className="p-2 rounded-lg bg-muted/40 text-xs space-y-1">
                      <div className="flex items-center justify-between font-semibold text-foreground">
                        <span>{item.descricao}</span>
                        <span className="text-amber-600">{item.impacto_estimado}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        💡 {item.acao_recomendada}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bloco 3: Meta prática de economia em R$ */}
              <div className="rounded-xl border bg-card p-4 space-y-2.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">
                    Bloco 3
                  </span>
                  <Badge className="bg-emerald-600 text-white text-[10px]">
                    Meta do Próximo Mês
                  </Badge>
                </div>
                <h3 className="text-sm font-bold text-foreground">
                  {planoIA.bloco_3_meta_economia.titulo}
                </h3>
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-center space-y-1">
                  <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {planoIA.bloco_3_meta_economia.meta_valor}
                  </p>
                  <p className="text-[11px] text-muted-foreground font-medium">
                    Redução sugerida de ~{planoIA.bloco_3_meta_economia.percentual_sugerido}
                  </p>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {planoIA.bloco_3_meta_economia.justificativa}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Projeção de Fluxo Futuro — Próximos 12 Meses */}
      <Card className="rounded-2xl border shadow-sm bg-card">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <LineChartIcon className="size-4 text-sky-500" aria-hidden="true" />
                Projeção de Fluxo Futuro — Próximos 12 Meses
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-1">
                Média histórica de gastos variáveis + assinaturas recorrentes + parcelas futuras já
                identificadas (com base em todo o histórico importado)
              </p>
            </div>
            <Badge variant="secondary" className="text-[10px] font-semibold shrink-0">
              Projeção estimada
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-72 w-full rounded-xl" />
          ) : (
            <>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={projecaoMensal}
                    margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="hsl(var(--border))"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="rotulo"
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={11}
                      tickLine={false}
                    />
                    <YAxis
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={11}
                      tickLine={false}
                      tickFormatter={(val) =>
                        `R$${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`
                      }
                    />
                    <Tooltip
                      formatter={(val: any) => formatMoeda(Number(val))}
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        borderColor: 'hsl(var(--border))',
                        borderRadius: '0.75rem',
                        fontSize: '12px',
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '11px' }}
                      formatter={(value) => <span className="text-muted-foreground">{value}</span>}
                    />
                    <Bar
                      dataKey="parcelas"
                      name="Parcelas futuras"
                      stackId="gastos"
                      fill="#38BDF8"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar
                      dataKey="recorrentes"
                      name="Assinaturas recorrentes"
                      stackId="gastos"
                      fill="#A78BFA"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar
                      dataKey="variaveis"
                      name="Gastos variáveis"
                      stackId="gastos"
                      fill="#F43F5E"
                      radius={[4, 4, 0, 0]}
                    />
                    <Line
                      type="monotone"
                      dataKey="total"
                      name="Total projetado"
                      stroke="#10B981"
                      strokeWidth={2}
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              {projecaoMensal.every((p) => p.total === 0) && (
                <p className="text-xs text-muted-foreground text-center mt-2">
                  Sem histórico suficiente para projetar: importe extratos ou registre lançamentos
                  para gerar a projeção.
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Tabela comparativa por categoria: média + projeções */}
      <Card className="rounded-2xl border shadow-sm bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold">Evolução por Categoria</CardTitle>
          <p className="text-xs text-muted-foreground">
            Média mensal do período selecionado e projeção do impacto acumulado em 6 e 12 meses —
            recorrentes destacados
          </p>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-9 w-full rounded-xl" />
              ))}
            </div>
          ) : projecaoCategorias.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              Nenhum gasto registrado no período selecionado.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="text-xs font-bold">Categoria</TableHead>
                    <TableHead className="text-xs font-bold text-right">Média Mensal</TableHead>
                    <TableHead className="text-xs font-bold text-right">
                      Projeção Semestral (6m)
                    </TableHead>
                    <TableHead className="text-xs font-bold text-right">
                      Projeção Anual (12m)
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {projecaoCategorias.map((c) => {
                    const cor = CATEGORIAS_CORES[c.categoria as CategoriaTransacao] || '#10B981'
                    return (
                      <TableRow
                        key={c.categoria}
                        className={c.recorrente ? 'bg-emerald-500/5' : undefined}
                      >
                        <TableCell className="text-xs font-semibold">
                          <div className="flex items-center gap-2">
                            <span
                              className="size-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: cor }}
                              aria-hidden="true"
                            />
                            <span className="truncate max-w-[180px]">{c.categoria}</span>
                            {c.recorrente && (
                              <Badge
                                variant="outline"
                                className="text-[9px] px-1.5 py-0 gap-0.5 border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                              >
                                <Repeat className="size-2.5" aria-hidden="true" />
                                Recorrente
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-right tabular-nums font-semibold">
                          {formatMoeda(c.mediaMensal)}
                        </TableCell>
                        <TableCell className="text-xs text-right tabular-nums text-amber-600 dark:text-amber-400">
                          {formatMoeda(c.projecaoSemestral)}
                        </TableCell>
                        <TableCell className="text-xs text-right tabular-nums text-rose-600 dark:text-rose-400 font-bold">
                          {formatMoeda(c.projecaoAnual)}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Rankings: Top 5 Categorias & Top 5 Estabelecimentos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Painel A: Top 5 Categorias */}
        <Card className="rounded-2xl border shadow-sm bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-bold">Top 5 Categorias ({rotulo})</CardTitle>
            <p className="text-xs text-muted-foreground">
              Onde seu dinheiro mais foi alocado no período selecionado
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-xl" />
                ))}
              </div>
            ) : top5Categorias.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                Nenhum gasto registrado no período.
              </p>
            ) : (
              top5Categorias.map((item, idx) => {
                const cor = CATEGORIAS_CORES[item.categoria as CategoriaTransacao] || '#10B981'
                const proporcaoMaior = Math.round((item.valor / maiorValorCat) * 100)

                return (
                  <div key={item.categoria} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground flex items-center gap-2">
                        <span className="text-muted-foreground">{idx + 1}.</span>
                        <span className="size-2 rounded-full" style={{ backgroundColor: cor }} />
                        {item.categoria}
                      </span>
                      <div className="text-right">
                        <span className="font-bold text-foreground">{formatMoeda(item.valor)}</span>
                        <span className="text-muted-foreground ml-1">
                          ({item.percentual.toFixed(1)}%)
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${proporcaoMaior}%`,
                          backgroundColor: cor,
                        }}
                      />
                    </div>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        {/* Painel B: Top 5 Estabelecimentos / Descrições */}
        <Card className="rounded-2xl border shadow-sm bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-bold">Top 5 Estabelecimentos</CardTitle>
            <p className="text-xs text-muted-foreground">
              Lançamentos repetidos agrupados por maior volume financeiro
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-xl" />
                ))}
              </div>
            ) : top5Estabelecimentos.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                Nenhum lançamento no período.
              </p>
            ) : (
              top5Estabelecimentos.map((item, idx) => (
                <div
                  key={item.descricao}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-muted/30 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <p className="font-bold text-foreground truncate">
                      {idx + 1}. {item.descricao}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {item.ocorrencias} {item.ocorrencias === 1 ? 'compra' : 'compras'} (
                      {item.percentual.toFixed(1)}% do total)
                    </p>
                  </div>
                  <span className="font-bold text-sm text-foreground shrink-0 tabular-nums">
                    {formatMoeda(item.total)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Raio-X de Recorrências e Parcelas Comprometidas */}
      <Card className="rounded-2xl border shadow-sm bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold">Raio-X de Recorrências e Parcelas</CardTitle>
          <p className="text-xs text-muted-foreground">
            Mapeamento de despesas fixas contínuas e compromissos futuros do seu cartão
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-1">
            {/* Seção A: Assinaturas recorrentes */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-foreground uppercase tracking-wider">
                <Repeat className="size-4 text-emerald-500" />
                <span>Assinaturas e Gastos Frequentes</span>
              </div>

              {recorrencias.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4">
                  Ainda não identificamos padrões de assinaturas repetidas nos seus lançamentos.
                </p>
              ) : (
                <div className="space-y-2">
                  {recorrencias.map((rec) => (
                    <div
                      key={rec.descricao}
                      className="flex items-center justify-between p-2.5 rounded-xl border bg-muted/20 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-foreground">{rec.descricao}</p>
                        <p className="text-[11px] text-muted-foreground">
                          Presente em {rec.ocorrencias} lançamentos analisados
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-foreground tabular-nums">
                          {formatMoeda(rec.mediaMensal)}
                        </span>
                        <p className="text-[10px] text-muted-foreground">média/lançamento</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Seção B: Parcelas comprometidas */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-foreground uppercase tracking-wider">
                <CalendarDays className="size-4 text-sky-500" />
                <span>Parcelas Futuras Comprometidas</span>
              </div>

              <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">
                    Total já comprometido
                  </p>
                  <p className="text-lg font-black text-sky-600 dark:text-sky-400 tabular-nums">
                    {formatMoeda(parcelasComprometidas.totalComprometido)}
                  </p>
                </div>
                <Badge variant="secondary" className="font-medium text-xs">
                  {parcelasComprometidas.itens.length} compras parceladas
                </Badge>
              </div>

              {parcelasComprometidas.itens.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2">
                  Nenhuma parcela ativa futura pendente no momento.
                </p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {parcelasComprometidas.itens.map((p) => (
                    <div
                      key={p.descricao}
                      className="flex items-center justify-between p-2.5 rounded-xl border text-xs"
                    >
                      <div>
                        <p className="font-semibold text-foreground">{p.descricao}</p>
                        <p className="text-[11px] text-muted-foreground">
                          Restam {p.restantes} parcelas de {formatMoeda(p.valorParcela)}
                        </p>
                      </div>
                      <span className="font-bold text-foreground tabular-nums">
                        {formatMoeda(p.restantes * p.valorParcela)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
