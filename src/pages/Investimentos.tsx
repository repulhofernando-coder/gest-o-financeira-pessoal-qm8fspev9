import { useState, useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import {
  Plus,
  TrendingUp,
  TrendingDown,
  PieChart as PieIcon,
  Trash2,
  Edit2,
  Loader2,
  Briefcase,
  Target,
  Building2,
} from 'lucide-react'
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Skeleton } from '@/components/ui/skeleton'

import { investimentosService } from '@/services/api'
import { Investimento } from '@/types/models'
import { formatMoeda, formatDataBR } from '@/lib/format'

const investimentoSchema = z.object({
  nome: z.string().min(2, 'Informe o nome ou ativo'),
  instituicao: z.string().min(1, 'Selecione a instituição'),
  tipo_produto: z.string().min(1, 'Selecione o tipo de produto'),
  objetivo: z.string().min(1, 'Selecione o objetivo'),
  indexador: z.string().min(1, 'Informe a rentabilidade/indexador (ex: 100% CDI)'),
  valor_aplicado: z.string().refine((val) => {
    const num = parseFloat(val.replace(',', '.'))
    return !isNaN(num) && num >= 0
  }, 'Informe um valor aplicado válido'),
  valor_atual: z.string().refine((val) => {
    const num = parseFloat(val.replace(',', '.'))
    return !isNaN(num) && num >= 0
  }, 'Informe o valor atual válido'),
  data_aplicacao: z.string().min(10, 'Informe a data'),
})

type InvestimentoFormValues = z.infer<typeof investimentoSchema>

const CORES_GRAFICOS = ['#10B981', '#0EA5E9', '#8B5CF6', '#F59E0B', '#EC4899', '#3B82F6']

export default function Investimentos() {
  const [investimentos, setInvestimentos] = useState<Investimento[]>([])
  const [loading, setLoading] = useState(true)

  // Modais
  const [modalOpen, setModalOpen] = useState(false)
  const [investimentoEditando, setInvestimentoEditando] = useState<Investimento | null>(null)
  const [investimentoExcluir, setInvestimentoExcluir] = useState<Investimento | null>(null)

  const form = useForm<InvestimentoFormValues>({
    resolver: zodResolver(investimentoSchema),
    mode: 'onTouched',
    defaultValues: {
      nome: '',
      instituicao: 'Nubank',
      tipo_produto: 'Caixinha Nubank',
      objetivo: 'Reserva de Emergência',
      indexador: '100% CDI',
      valor_aplicado: '',
      valor_atual: '',
      data_aplicacao: new Date().toISOString().split('T')[0],
    },
  })

  const { isSubmitting } = form.formState

  useEffect(() => {
    document.title = 'Investimentos | FinPessoal'
    carregarInvestimentos()
  }, [])

  const carregarInvestimentos = async () => {
    try {
      setLoading(true)
      const data = await investimentosService.listar()
      setInvestimentos(data)
    } catch (err: any) {
      console.error(err)
      toast.error('Erro ao carregar carteira de investimentos')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (investimentoEditando) {
      form.reset({
        nome: investimentoEditando.nome,
        instituicao: investimentoEditando.instituicao,
        tipo_produto: investimentoEditando.tipo_produto,
        objetivo: investimentoEditando.objetivo,
        indexador: investimentoEditando.indexador,
        valor_aplicado: String(investimentoEditando.valor_aplicado),
        valor_atual: String(investimentoEditando.valor_atual),
        data_aplicacao: investimentoEditando.data_aplicacao,
      })
    } else {
      form.reset({
        nome: '',
        instituicao: 'Nubank',
        tipo_produto: 'Caixinha Nubank',
        objetivo: 'Reserva de Emergência',
        indexador: '100% CDI',
        valor_aplicado: '',
        valor_atual: '',
        data_aplicacao: new Date().toISOString().split('T')[0],
      })
    }
  }, [investimentoEditando, modalOpen])

  async function onSubmit(values: InvestimentoFormValues) {
    try {
      const aplicadoNum = parseFloat(values.valor_aplicado.replace(',', '.'))
      const atualNum = parseFloat(values.valor_atual.replace(',', '.'))

      if (investimentoEditando) {
        await investimentosService.atualizar(investimentoEditando.id, {
          nome: values.nome.trim(),
          instituicao: values.instituicao,
          tipo_produto: values.tipo_produto,
          objetivo: values.objetivo,
          indexador: values.indexador.trim(),
          valor_aplicado: aplicadoNum,
          valor_atual: atualNum,
          data_aplicacao: values.data_aplicacao,
        })
        toast.success('Investimento atualizado!')
      } else {
        await investimentosService.criar({
          nome: values.nome.trim(),
          instituicao: values.instituicao,
          tipo_produto: values.tipo_produto,
          objetivo: values.objetivo,
          indexador: values.indexador.trim(),
          valor_aplicado: aplicadoNum,
          valor_atual: atualNum,
          data_aplicacao: values.data_aplicacao,
        })
        toast.success('Ativo adicionado à carteira com sucesso!')
      }

      setModalOpen(false)
      carregarInvestimentos()
    } catch (err: any) {
      console.error(err)
      toast.error('Erro ao salvar investimento')
    }
  }

  const handleConfirmarExclusao = async () => {
    if (!investimentoExcluir) return
    try {
      await investimentosService.excluir(investimentoExcluir.id)
      toast.success('Investimento excluído com sucesso!')
      setInvestimentoExcluir(null)
      carregarInvestimentos()
    } catch (err: any) {
      console.error(err)
      toast.error('Erro ao excluir investimento')
    }
  }

  // Totais e Rendimento Geral
  const totalAplicado = useMemo(() => {
    return investimentos.reduce((acc, i) => acc + Number(i.valor_aplicado), 0)
  }, [investimentos])

  const totalAtual = useMemo(() => {
    return investimentos.reduce((acc, i) => acc + Number(i.valor_atual), 0)
  }, [investimentos])

  const rendimentoAbsoluto = totalAtual - totalAplicado
  const rendimentoPercentual = totalAplicado > 0 ? (rendimentoAbsoluto / totalAplicado) * 100 : 0

  // Alocação por Instituição
  const dadosPorInstituicao = useMemo(() => {
    const mapa: Record<string, number> = {}
    investimentos.forEach((i) => {
      mapa[i.instituicao] = (mapa[i.instituicao] || 0) + Number(i.valor_atual)
    })
    return Object.entries(mapa).map(([nome, valor], index) => ({
      name: nome,
      value: Math.round(valor * 100) / 100,
      color: CORES_GRAFICOS[index % CORES_GRAFICOS.length],
    }))
  }, [investimentos])

  // Alocação por Objetivo
  const dadosPorObjetivo = useMemo(() => {
    const mapa: Record<string, number> = {}
    investimentos.forEach((i) => {
      mapa[i.objetivo] = (mapa[i.objetivo] || 0) + Number(i.valor_atual)
    })
    return Object.entries(mapa).map(([nome, valor], index) => ({
      name: nome,
      value: Math.round(valor * 100) / 100,
      color: CORES_GRAFICOS[(index + 2) % CORES_GRAFICOS.length],
    }))
  }, [investimentos])

  return (
    <div className="space-y-6 motion-safe:animate-fade-in">
      {/* Topo e CTA */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Carteira de Investimentos
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Acompanhe o rendimento e a alocação dos seus ativos
          </p>
        </div>

        <Button
          onClick={() => {
            setInvestimentoEditando(null)
            setModalOpen(true)
          }}
          className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl gap-2 font-semibold"
        >
          <Plus className="size-4" />
          Novo Investimento
        </Button>
      </div>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Total Aplicado */}
        <Card className="rounded-2xl border shadow-sm bg-card p-5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Total Aplicado
          </p>
          <p className="text-2xl font-black text-foreground mt-1 tabular-nums">
            {formatMoeda(totalAplicado)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">Capital aportado inicialmente</p>
        </Card>

        {/* Total Atual */}
        <Card className="rounded-2xl border shadow-sm bg-card p-5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Patrimônio Atual
          </p>
          <p className="text-2xl font-black text-sky-600 dark:text-sky-400 mt-1 tabular-nums">
            {formatMoeda(totalAtual)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">Posição consolidada da carteira</p>
        </Card>

        {/* Rendimento Total */}
        <Card className="rounded-2xl border shadow-sm bg-card p-5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Rendimento Total
          </p>
          <div className="flex items-baseline gap-2 mt-1">
            <span
              className={`text-2xl font-black tabular-nums ${
                rendimentoAbsoluto >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
              }`}
            >
              {rendimentoAbsoluto >= 0 ? '+' : ''}
              {formatMoeda(rendimentoAbsoluto)}
            </span>
            <span
              className={`text-xs font-bold ${
                rendimentoPercentual >= 0 ? 'text-emerald-600' : 'text-rose-500'
              }`}
            >
              ({rendimentoPercentual >= 0 ? '+' : ''}
              {rendimentoPercentual.toFixed(2)}%)
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Ganho de capital acumulado</p>
        </Card>
      </div>

      {/* Gráficos de Alocação (Lado a lado) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gráfico 1: Por Instituição */}
        <Card className="rounded-2xl border shadow-sm bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Building2 className="size-4 text-emerald-500" />
              Alocação por Instituição
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            {investimentos.length === 0 ? (
              <p className="text-xs text-muted-foreground py-10 text-center">
                Cadastre seus ativos para visualizar a distribuição por banco/corretora.
              </p>
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="h-48 w-full sm:w-1/2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={dadosPorInstituicao}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={70}
                        paddingAngle={4}
                      >
                        {dadosPorInstituicao.map((e, idx) => (
                          <Cell key={idx} fill={e.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: any) => formatMoeda(Number(val))}
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          borderRadius: '0.75rem',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-full sm:w-1/2 space-y-2 text-xs">
                  {dadosPorInstituicao.map((item) => {
                    const pct = totalAtual > 0 ? ((item.value / totalAtual) * 100).toFixed(1) : '0'
                    return (
                      <div key={item.name} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="font-medium text-foreground">{item.name}</span>
                        </div>
                        <span className="font-semibold text-foreground">
                          {formatMoeda(item.value)} ({pct}%)
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Gráfico 2: Por Objetivo / Foco */}
        <Card className="rounded-2xl border shadow-sm bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Target className="size-4 text-sky-500" />
              Alocação por Objetivo / Foco
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            {investimentos.length === 0 ? (
              <p className="text-xs text-muted-foreground py-10 text-center">
                Cadastre seus ativos para visualizar a distribuição por objetivo financeiro.
              </p>
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="h-48 w-full sm:w-1/2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={dadosPorObjetivo}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={70}
                        paddingAngle={4}
                      >
                        {dadosPorObjetivo.map((e, idx) => (
                          <Cell key={idx} fill={e.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: any) => formatMoeda(Number(val))}
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          borderRadius: '0.75rem',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-full sm:w-1/2 space-y-2 text-xs">
                  {dadosPorObjetivo.map((item) => {
                    const pct = totalAtual > 0 ? ((item.value / totalAtual) * 100).toFixed(1) : '0'
                    return (
                      <div key={item.name} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="font-medium text-foreground">{item.name}</span>
                        </div>
                        <span className="font-semibold text-foreground">
                          {formatMoeda(item.value)} ({pct}%)
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Lista de Ativos em Cards */}
      <div className="space-y-4">
        <h3 className="text-base font-bold text-foreground">Seus Ativos Cadastrados</h3>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-48 rounded-2xl" />
            ))}
          </div>
        ) : investimentos.length === 0 ? (
          <Card className="p-12 text-center rounded-2xl border border-dashed">
            <p className="text-base font-bold text-foreground">Nenhum investimento cadastrado</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              Adicione suas caixinhas, CDBs, ações ou tesouro direto para acompanhar sua evolução
              patrimonial.
            </p>
            <Button
              onClick={() => {
                setInvestimentoEditando(null)
                setModalOpen(true)
              }}
              size="sm"
              className="mt-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
            >
              Adicionar Primeiro Ativo
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {investimentos.map((inv) => {
              const ganhoR$ = Number(inv.valor_atual) - Number(inv.valor_aplicado)
              const ganhoPct =
                Number(inv.valor_aplicado) > 0 ? (ganhoR$ / Number(inv.valor_aplicado)) * 100 : 0

              return (
                <Card
                  key={inv.id}
                  className="rounded-2xl border shadow-sm bg-card p-5 space-y-4 relative"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-sm text-foreground">{inv.nome}</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {inv.indexador} • {formatDataBR(inv.data_aplicacao)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        onClick={() => {
                          setInvestimentoEditando(inv)
                          setModalOpen(true)
                        }}
                        aria-label={`Editar ${inv.nome}`}
                      >
                        <Edit2 className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 text-destructive"
                        onClick={() => setInvestimentoExcluir(inv)}
                        aria-label={`Excluir ${inv.nome}`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="secondary" className="text-[10px]">
                      {inv.instituicao}
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      {inv.tipo_produto}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="text-[10px] border-emerald-500/30 text-emerald-600"
                    >
                      {inv.objetivo}
                    </Badge>
                  </div>

                  <div className="pt-2 border-t flex items-end justify-between text-xs">
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Aplicado: {formatMoeda(inv.valor_aplicado)}
                      </p>
                      <p className="text-sm font-extrabold text-foreground tabular-nums">
                        {formatMoeda(inv.valor_atual)}
                      </p>
                    </div>

                    <div className="text-right">
                      <span
                        className={`inline-flex items-center gap-0.5 font-bold text-xs ${
                          ganhoR$ >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                        }`}
                      >
                        {ganhoR$ >= 0 ? (
                          <TrendingUp className="size-3" />
                        ) : (
                          <TrendingDown className="size-3" />
                        )}
                        {ganhoR$ >= 0 ? '+' : ''}
                        {formatMoeda(ganhoR$)} ({ganhoPct.toFixed(1)}%)
                      </span>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      {/* Modal Criar / Editar Investimento */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {investimentoEditando ? 'Editar Investimento' : 'Novo Investimento'}
            </DialogTitle>
            <DialogDescription>Cadastre e acompanhe suas aplicações financeiras.</DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form
              noValidate
              onSubmit={(e) => (isSubmitting ? e.preventDefault() : form.handleSubmit(onSubmit)(e))}
              className="space-y-4"
            >
              <FormField
                control={form.control}
                name="nome"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nome do Ativo *</FormLabel>
                    <FormControl>
                      <Input placeholder="Ex: Caixinha Reserva Nubank" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="instituicao"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Instituição *</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger ref={field.ref}>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Nubank">Nubank</SelectItem>
                          <SelectItem value="Itaú">Itaú</SelectItem>
                          <SelectItem value="Outra">Outra</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="tipo_produto"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo de Produto *</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger ref={field.ref}>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Caixinha Nubank">Caixinha Nubank</SelectItem>
                          <SelectItem value="CDB Itaú">CDB Itaú</SelectItem>
                          <SelectItem value="Tesouro Direto">Tesouro Direto</SelectItem>
                          <SelectItem value="Ações">Ações</SelectItem>
                          <SelectItem value="FIIs">FIIs</SelectItem>
                          <SelectItem value="Fundos">Fundos</SelectItem>
                          <SelectItem value="Cripto">Cripto</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="objetivo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Objetivo / Foco *</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger ref={field.ref}>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Reserva de Emergência">
                            Reserva de Emergência
                          </SelectItem>
                          <SelectItem value="Longo Prazo">Longo Prazo</SelectItem>
                          <SelectItem value="Objetivo Específico">Objetivo Específico</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="indexador"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Rentabilidade / Indexador *</FormLabel>
                      <FormControl>
                        <Input placeholder="Ex: 100% CDI, IPCA+ 6%" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <FormField
                  control={form.control}
                  name="valor_aplicado"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Valor Aplicado (R$) *</FormLabel>
                      <FormControl>
                        <Input inputMode="decimal" placeholder="0,00" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="valor_atual"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Valor Atual (R$) *</FormLabel>
                      <FormControl>
                        <Input inputMode="decimal" placeholder="0,00" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="data_aplicacao"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data *</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <DialogFooter className="pt-3">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  aria-disabled={isSubmitting}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {isSubmitting && <Loader2 className="size-4 animate-spin mr-2" />}
                  {isSubmitting ? 'Salvando…' : 'Salvar Ativo'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Diálogo de Exclusão */}
      <AlertDialog
        open={Boolean(investimentoExcluir)}
        onOpenChange={(open) => !open && setInvestimentoExcluir(null)}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Investimento</AlertDialogTitle>
            <AlertDialogDescription>
              Deseja realmente remover o ativo "{investimentoExcluir?.nome}" da sua carteira?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusao}
              className="bg-destructive hover:bg-destructive/90 text-white"
            >
              Sim, Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
