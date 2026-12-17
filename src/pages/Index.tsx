import { useEffect, useState, useMemo } from 'react'
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  PieChart as PieIcon,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  Layers,
  Sparkles,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useFiltro } from '@/hooks/use-filtro'
import { transacoesService, investimentosService } from '@/services/api'
import { Transacao, Investimento, CATEGORIAS_CORES, CategoriaTransacao } from '@/types/models'
import { formatMoeda, MESES_PT_BR } from '@/lib/format'
import { Link } from 'react-router-dom'
import { CartaoSaldoLimites } from '@/components/CartaoSaldoLimites'

export default function Index() {
  const { mes, ano, contaId } = useFiltro()
  const [loading, setLoading] = useState(true)
  const [transacoesMes, setTransacoesMes] = useState<Transacao[]>([])
  const [historico6Meses, setHistorico6Meses] = useState<
    Array<{ mesNome: string; receitas: number; despesas: number }>
  >([])
  const [investimentos, setInvestimentos] = useState<Investimento[]>([])

  useEffect(() => {
    document.title = 'Dashboard | FinPessoal'
  }, [])

  const carregarDados = async () => {
    try {
      setLoading(true)

      // 1. Transações do mês selecionado
      const transacoes = await transacoesService.listar({
        mes,
        ano,
        contaId,
      })
      setTransacoesMes(transacoes)

      // 2. Total de investimentos do usuário
      const invs = await investimentosService.listar()
      setInvestimentos(invs)

      // 3. Histórico dos últimos 6 meses
      const mesesHist: Array<{ mesNome: string; receitas: number; despesas: number }> = []
      for (let i = 5; i >= 0; i--) {
        const d = new Date(ano, mes - 1 - i, 1)
        const m = d.getMonth() + 1
        const a = d.getFullYear()
        const mObj = MESES_PT_BR.find((item) => item.valor === m)
        const nomeMes = mObj ? `${mObj.abrev}/${String(a).slice(2)}` : `${m}/${a}`

        const dadosMes = await transacoesService.listar({
          mes: m,
          ano: a,
          contaId,
        })

        const rec = dadosMes
          .filter((t) => t.tipo === 'receita')
          .reduce((sum, t) => sum + Number(t.valor), 0)
        const desp = dadosMes
          .filter((t) => t.tipo === 'despesa')
          .reduce((sum, t) => sum + Number(t.valor), 0)

        mesesHist.push({ mesNome: nomeMes, receitas: rec, despesas: desp })
      }
      setHistorico6Meses(mesesHist)
    } catch (err) {
      console.error('Erro ao carregar dados do dashboard:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    carregarDados()
    const handleAtualizar = () => carregarDados()
    window.addEventListener('transacao-atualizada', handleAtualizar)
    return () => window.removeEventListener('transacao-atualizada', handleAtualizar)
  }, [mes, ano, contaId])

  // Cálculos dos Cards
  const receitasMes = useMemo(() => {
    return transacoesMes
      .filter((t) => t.tipo === 'receita')
      .reduce((acc, t) => acc + Number(t.valor), 0)
  }, [transacoesMes])

  const despesasMes = useMemo(() => {
    return transacoesMes
      .filter((t) => t.tipo === 'despesa')
      .reduce((acc, t) => acc + Number(t.valor), 0)
  }, [transacoesMes])

  const saldoMes = receitasMes - despesasMes

  const totalInvestido = useMemo(() => {
    return investimentos.reduce((acc, inv) => acc + Number(inv.valor_atual), 0)
  }, [investimentos])

  // Dados para o Gráfico de Rosca de Categorias
  const dadosCategorias = useMemo(() => {
    const mapa: Record<string, number> = {}
    transacoesMes
      .filter((t) => t.tipo === 'despesa')
      .forEach((t) => {
        mapa[t.categoria] = (mapa[t.categoria] || 0) + Number(t.valor)
      })

    const items = Object.entries(mapa).map(([cat, val]) => ({
      name: cat,
      value: Math.round(val * 100) / 100,
      color:
        CATEGORIAS_CORES[cat as CategoriaTransacao] ||
        `hsl(${Math.floor(Math.random() * 360)}, 70%, 50%)`,
    }))

    items.sort((a, b) => b.value - a.value)
    return items
  }, [transacoesMes])

  return (
    <div className="space-y-6 motion-safe:animate-fade-in">
      {/* 4 Cards Principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {/* Card 1: Saldo Total */}
        <Card className="rounded-2xl shadow-sm border bg-card relative overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Saldo do Mês
            </CardTitle>
            <div className="size-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Wallet className="size-5" aria-hidden="true" />
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-3/4" />
            ) : (
              <div className="flex flex-col">
                <span
                  className={`text-2xl font-extrabold tabular-nums tracking-tight ${
                    saldoMes >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                  }`}
                >
                  {formatMoeda(saldoMes)}
                </span>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Receitas subtraídas das despesas
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Card 2: Receitas do Mês */}
        <Card className="rounded-2xl shadow-sm border bg-card relative overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Receitas do Mês
            </CardTitle>
            <div className="size-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ArrowUpRight className="size-5" aria-hidden="true" />
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-3/4" />
            ) : (
              <div className="flex flex-col">
                <span className="text-2xl font-extrabold tabular-nums tracking-tight text-emerald-600 dark:text-emerald-400">
                  {formatMoeda(receitasMes)}
                </span>
                <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                  <span className="text-emerald-600 font-semibold">Entradas</span> no período
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Card 3: Despesas do Mês */}
        <Card className="rounded-2xl shadow-sm border bg-card relative overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Despesas do Mês
            </CardTitle>
            <div className="size-9 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
              <ArrowDownRight className="size-5" aria-hidden="true" />
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-3/4" />
            ) : (
              <div className="flex flex-col">
                <span className="text-2xl font-extrabold tabular-nums tracking-tight text-rose-500">
                  {formatMoeda(despesasMes)}
                </span>
                <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                  <span className="text-rose-500 font-semibold">Saídas</span> registradas
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Card 4: Total Investido */}
        <Card className="rounded-2xl shadow-sm border bg-card relative overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Total Investido
            </CardTitle>
            <div className="size-9 rounded-xl bg-sky-500/10 text-sky-500 flex items-center justify-center">
              <PieIcon className="size-5" aria-hidden="true" />
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-3/4" />
            ) : (
              <div className="flex flex-col">
                <span className="text-2xl font-extrabold tabular-nums tracking-tight text-sky-600 dark:text-sky-400">
                  {formatMoeda(totalInvestido)}
                </span>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {investimentos.length} ativo{investimentos.length !== 1 ? 's' : ''} na carteira
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Saldo Real no Banco + Uso de Crédito (da importação do extrato) */}
      <CartaoSaldoLimites />

      {/* Gráficos em Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Gráfico 1: Receitas x Despesas dos últimos 6 meses (7 colunas) */}
        <Card className="rounded-2xl shadow-sm border bg-card lg:col-span-7">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold">
                  Receitas x Despesas (Últimos 6 meses)
                </CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Comparativo mensal de entradas e saídas
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs font-medium">
                <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <span className="size-2.5 rounded-full bg-emerald-500" /> Receitas
                </span>
                <span className="flex items-center gap-1.5 text-rose-500">
                  <span className="size-2.5 rounded-full bg-rose-500" /> Despesas
                </span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {loading ? (
              <Skeleton className="h-72 w-full rounded-xl" />
            ) : historico6Meses.every((h) => h.receitas === 0 && h.despesas === 0) ? (
              <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-muted-foreground border border-dashed rounded-xl">
                <Calendar className="size-10 text-muted-foreground/50 mb-2" />
                <p className="font-semibold text-sm text-foreground">
                  Sem dados nos últimos 6 meses
                </p>
                <p className="text-xs mt-1 max-w-sm">
                  Importe um extrato bancário ou adicione lançamentos para visualizar a evolução do
                  seu fluxo.
                </p>
                <Button asChild size="sm" variant="outline" className="mt-4 rounded-xl">
                  <Link to="/transacoes">Importar Extrato</Link>
                </Button>
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={historico6Meses}
                    margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="mesNome"
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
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
                    <Bar dataKey="receitas" name="Receitas" fill="#10B981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="despesas" name="Despesas" fill="#F43F5E" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Gráfico 2: Rosca de Gastos por Categoria (5 colunas) */}
        <Card className="rounded-2xl shadow-sm border bg-card lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">Gastos por Categoria</CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">
              Distribuição percentual das despesas no mês
            </p>
          </CardHeader>
          <CardContent className="pt-2">
            {loading ? (
              <Skeleton className="h-72 w-full rounded-xl" />
            ) : dadosCategorias.length === 0 ? (
              <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-muted-foreground border border-dashed rounded-xl">
                <Layers className="size-10 text-muted-foreground/50 mb-2" />
                <p className="font-semibold text-sm text-foreground">Nenhuma despesa no período</p>
                <p className="text-xs mt-1 max-w-xs">
                  Não há gastos registrados para o mês e conta selecionados.
                </p>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="h-64 w-full sm:w-1/2 relative flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={dadosCategorias}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={80}
                        paddingAngle={3}
                      >
                        {dadosCategorias.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: any) => formatMoeda(Number(val))}
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          borderColor: 'hsl(var(--border))',
                          borderRadius: '0.75rem',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  {/* Total no centro */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
                      Total
                    </span>
                    <span className="text-xs font-bold text-foreground">
                      {formatMoeda(despesasMes)}
                    </span>
                  </div>
                </div>

                {/* Legenda Lateral com valores e percentuais */}
                <div className="w-full sm:w-1/2 max-h-64 overflow-y-auto space-y-2 pr-1 text-xs">
                  {dadosCategorias.map((cat) => {
                    const pct = despesasMes > 0 ? ((cat.value / despesasMes) * 100).toFixed(1) : '0'
                    return (
                      <div key={cat.name} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="size-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="truncate font-medium text-foreground">{cat.name}</span>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-semibold text-foreground">
                            {formatMoeda(cat.value)}
                          </span>
                          <span className="text-[10px] text-muted-foreground ml-1">({pct}%)</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Destaque / Atalho para Análise IA */}
      <Card className="rounded-2xl border bg-gradient-to-r from-emerald-500/10 via-sky-500/10 to-transparent p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="size-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-500/20">
              <Sparkles className="size-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">
                Descubra onde economizar com o Consultor de IA
              </h2>
              <p className="text-xs text-muted-foreground max-w-xl mt-0.5">
                Obtenha um raio-x das suas assinaturas recorrentes, parcelas futuras e uma meta
                prática de economia em R$ calculada sob medida pela inteligência artificial.
              </p>
            </div>
          </div>
          <Button
            asChild
            className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shrink-0"
          >
            <Link to="/analise">Ver Análise Completa</Link>
          </Button>
        </div>
      </Card>
    </div>
  )
}
