import { useState, useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import {
  Target,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Edit2,
  Loader2,
  TrendingDown,
  Layers,
} from 'lucide-react'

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

import { useFiltro } from '@/hooks/use-filtro'
import { orcamentosService, transacoesService } from '@/services/api'
import {
  Orcamento,
  Transacao,
  CATEGORIAS_LISTA,
  CATEGORIAS_CORES,
  CategoriaTransacao,
} from '@/types/models'
import { formatMoeda, MESES_PT_BR } from '@/lib/format'

const orcamentoSchema = z.object({
  categoria: z.string().min(1, 'Selecione uma categoria'),
  limite: z.string().refine((val) => {
    const num = parseFloat(val.replace(',', '.'))
    return !isNaN(num) && num > 0
  }, 'Informe um teto orçamentário positivo válido'),
})

type OrcamentoFormValues = z.infer<typeof orcamentoSchema>

export default function Orcamentos() {
  const { mes, ano } = useFiltro()
  const [orcamentos, setOrcamentos] = useState<Orcamento[]>([])
  const [transacoesMes, setTransacoesMes] = useState<Transacao[]>([])
  const [loading, setLoading] = useState(true)

  // Modais
  const [modalOpen, setModalOpen] = useState(false)
  const [orcamentoEditando, setOrcamentoEditando] = useState<Orcamento | null>(null)
  const [orcamentoExcluir, setOrcamentoExcluir] = useState<Orcamento | null>(null)

  const form = useForm<OrcamentoFormValues>({
    resolver: zodResolver(orcamentoSchema),
    mode: 'onTouched',
    defaultValues: {
      categoria: 'Alimentação',
      limite: '',
    },
  })

  const { isSubmitting } = form.formState

  useEffect(() => {
    document.title = 'Orçamentos | FinPessoal'
  }, [])

  const carregarDados = async () => {
    try {
      setLoading(true)
      const [orcData, transData] = await Promise.all([
        orcamentosService.listar(mes, ano),
        transacoesService.listar({ mes, ano }),
      ])
      setOrcamentos(orcData)
      setTransacoesMes(transData)
    } catch (err: any) {
      console.error(err)
      toast.error('Erro ao carregar orçamentos')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    carregarDados()
  }, [mes, ano])

  useEffect(() => {
    if (orcamentoEditando) {
      form.reset({
        categoria: orcamentoEditando.categoria,
        limite: String(orcamentoEditando.limite),
      })
    } else {
      form.reset({
        categoria: 'Alimentação',
        limite: '',
      })
    }
  }, [orcamentoEditando, modalOpen])

  async function onSubmit(values: OrcamentoFormValues) {
    try {
      const limiteNum = parseFloat(values.limite.replace(',', '.'))
      await orcamentosService.upsert(values.categoria, mes, ano, limiteNum)
      toast.success(`Teto de ${values.categoria} salvo com sucesso!`)
      setModalOpen(false)
      carregarDados()
    } catch (err: any) {
      console.error(err)
      toast.error('Erro ao salvar orçamento')
    }
  }

  const handleConfirmarExclusao = async () => {
    if (!orcamentoExcluir) return
    try {
      await orcamentosService.excluir(orcamentoExcluir.id)
      toast.success('Orçamento excluído!')
      setOrcamentoExcluir(null)
      carregarDados()
    } catch (err: any) {
      console.error(err)
      toast.error('Erro ao excluir orçamento')
    }
  }

  // Mapeamento de gasto real por categoria
  const gastosPorCategoria = useMemo(() => {
    const mapa: Record<string, number> = {}
    transacoesMes
      .filter((t) => t.tipo === 'despesa')
      .forEach((t) => {
        mapa[t.categoria] = (mapa[t.categoria] || 0) + Number(t.valor)
      })
    return mapa
  }, [transacoesMes])

  const totalOrcado = useMemo(() => {
    return orcamentos.reduce((acc, o) => acc + Number(o.limite), 0)
  }, [orcamentos])

  const totalGastoCategoriasOrcadas = useMemo(() => {
    return orcamentos.reduce((acc, o) => acc + (gastosPorCategoria[o.categoria] || 0), 0)
  }, [orcamentos, gastosPorCategoria])

  return (
    <div className="space-y-6 motion-safe:animate-fade-in">
      {/* Topo */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Orçamentos & Metas por Categoria
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Defina tetos mensais e receba alertas automáticos em 80% e 100% de uso
          </p>
        </div>

        <Button
          onClick={() => {
            setOrcamentoEditando(null)
            setModalOpen(true)
          }}
          className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl gap-2 font-semibold"
        >
          <Plus className="size-4" />
          Definir Orçamento
        </Button>
      </div>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Card className="rounded-2xl border shadow-sm bg-card p-5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Total Orçado no Mês
          </p>
          <p className="text-2xl font-black text-foreground mt-1 tabular-nums">
            {formatMoeda(totalOrcado)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Soma dos tetos de {orcamentos.length} categorias definidas
          </p>
        </Card>

        <Card className="rounded-2xl border shadow-sm bg-card p-5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Total Gasto nas Categorias
          </p>
          <p className="text-2xl font-black text-rose-500 mt-1 tabular-nums">
            {formatMoeda(totalGastoCategoriasOrcadas)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {totalOrcado > 0
              ? `${((totalGastoCategoriasOrcadas / totalOrcado) * 100).toFixed(1)}% do total orçado`
              : 'Nenhum teto configurado'}
          </p>
        </Card>

        <Card className="rounded-2xl border shadow-sm bg-card p-5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Saldo Restante Disponível
          </p>
          <p
            className={`text-2xl font-black mt-1 tabular-nums ${
              totalOrcado - totalGastoCategoriasOrcadas >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-500'
            }`}
          >
            {formatMoeda(totalOrcado - totalGastoCategoriasOrcadas)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Margem disponível até o fim do mês
          </p>
        </Card>
      </div>

      {/* Lista de Orçamentos */}
      <div className="space-y-4">
        <h3 className="text-base font-bold text-foreground">Acompanhamento das Categorias</h3>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-36 rounded-2xl" />
            ))}
          </div>
        ) : orcamentos.length === 0 ? (
          <Card className="p-12 text-center rounded-2xl border border-dashed">
            <Layers className="size-10 text-muted-foreground/50 mx-auto mb-2" />
            <p className="text-base font-bold text-foreground">
              Nenhum teto de gastos definido para este mês
            </p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              Defina um limite de gastos para suas categorias frequentes (ex: Alimentação, Delivery,
              Lazer) para manter suas contas sob controle.
            </p>
            <Button
              onClick={() => {
                setOrcamentoEditando(null)
                setModalOpen(true)
              }}
              size="sm"
              className="mt-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
            >
              Definir Primeiro Orçamento
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {orcamentos.map((orc) => {
              const gasto = gastosPorCategoria[orc.categoria] || 0
              const limite = Number(orc.limite) || 1
              const percentual = Math.round((gasto / limite) * 100)

              // Regra da PRD:
              // - Âmbar (#F59E0B) a 80%
              // - Vermelha (#EF4444) a 100% ou mais (limite excedido)
              const atingiu80 = percentual >= 80 && percentual < 100
              const excedeu100 = percentual >= 100

              let corBarra = '#10B981' // normal (verde)
              let statusTexto = 'Dentro do limite'

              if (excedeu100) {
                corBarra = '#EF4444' // vermelho
                statusTexto = 'Limite excedido!'
              } else if (atingiu80) {
                corBarra = '#F59E0B' // âmbar
                statusTexto = `Atenção: Você usou ${percentual}% do orçamento`
              }

              return (
                <Card
                  key={orc.id}
                  className={`rounded-2xl border shadow-sm bg-card p-5 space-y-3.5 transition-all ${
                    excedeu100
                      ? 'border-rose-500/40 bg-rose-500/5'
                      : atingiu80
                        ? 'border-amber-500/40 bg-amber-500/5'
                        : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-base text-foreground">{orc.categoria}</span>
                        {excedeu100 ? (
                          <Badge variant="destructive" className="text-[10px] gap-1">
                            <AlertTriangle className="size-3" /> Excedido
                          </Badge>
                        ) : atingiu80 ? (
                          <Badge
                            variant="outline"
                            className="text-[10px] gap-1 text-amber-600 border-amber-400 bg-amber-100 dark:bg-amber-950/40"
                          >
                            <AlertTriangle className="size-3" /> 80% Atingido
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="text-[10px] text-emerald-600 border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40"
                          >
                            Sob Controle
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">{statusTexto}</p>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        onClick={() => {
                          setOrcamentoEditando(orc)
                          setModalOpen(true)
                        }}
                        aria-label={`Editar ${orc.categoria}`}
                      >
                        <Edit2 className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 text-destructive"
                        onClick={() => setOrcamentoExcluir(orc)}
                        aria-label={`Excluir ${orc.categoria}`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Barra de Progresso Animada */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-foreground">
                        Gasto: <strong className="text-sm">{formatMoeda(gasto)}</strong>
                      </span>
                      <span className="text-muted-foreground">
                        Teto: <strong>{formatMoeda(orc.limite)}</strong> ({percentual}%)
                      </span>
                    </div>

                    <div className="w-full h-3 rounded-full bg-muted overflow-hidden relative">
                      <div
                        className="h-full rounded-full transition-all duration-700 ease-out"
                        style={{
                          width: `${Math.min(percentual, 100)}%`,
                          backgroundColor: corBarra,
                        }}
                      />
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      {/* Modal Definir Orçamento */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {orcamentoEditando ? 'Editar Orçamento' : 'Definir Teto de Orçamento'}
            </DialogTitle>
            <DialogDescription>
              Acompanhe seu limite de gastos para o mês selecionado.
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form
              noValidate
              onSubmit={(e) => (isSubmitting ? e.preventDefault() : form.handleSubmit(onSubmit)(e))}
              className="space-y-4"
            >
              <FormField
                control={form.control}
                name="categoria"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoria *</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger ref={field.ref}>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CATEGORIAS_LISTA.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {cat}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="limite"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Limite Mensal Máximo (R$) *</FormLabel>
                    <FormControl>
                      <Input type="text" inputMode="decimal" placeholder="Ex: 1500,00" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  aria-disabled={isSubmitting}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {isSubmitting && <Loader2 className="size-4 animate-spin mr-2" />}
                  {isSubmitting ? 'Salvando…' : 'Salvar Teto'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Confirmação de Exclusão */}
      <AlertDialog
        open={Boolean(orcamentoExcluir)}
        onOpenChange={(open) => !open && setOrcamentoExcluir(null)}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Orçamento</AlertDialogTitle>
            <AlertDialogDescription>
              Deseja realmente remover o teto orçamentário da categoria{' '}
              <strong>"{orcamentoExcluir?.categoria}"</strong>?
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
