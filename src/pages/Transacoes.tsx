import { useState, useEffect, useMemo } from 'react'
import {
  Plus,
  Upload,
  Filter,
  Search,
  Trash2,
  Edit2,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { toast } from 'sonner'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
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
import { transacoesService, contasService } from '@/services/api'
import {
  Transacao,
  Conta,
  CATEGORIAS_LISTA,
  CATEGORIAS_CORES,
  CategoriaTransacao,
} from '@/types/models'
import { formatMoeda, formatDataBR, MESES_PT_BR } from '@/lib/format'
import { ModalTransacao } from '@/components/ModalTransacao'
import { ModalImportarExtrato } from '@/components/ModalImportarExtrato'

export default function Transacoes() {
  const { mes, ano, contaId, setMes, setAno, setContaId } = useFiltro()

  const [transacoes, setTransacoes] = useState<Transacao[]>([])
  const [contas, setContas] = useState<Conta[]>([])
  const [loading, setLoading] = useState(true)

  // Filtros locais adicionais
  const [tipoFiltro, setTipoFiltro] = useState<string>('todos')
  const [categoriaFiltro, setCategoriaFiltro] = useState<string>('todas')
  const [statusFiltro, setStatusFiltro] = useState<string>('todos')
  const [buscaTexto, setBuscaTexto] = useState<string>('')

  // Modais e Exclusão
  const [modalManualOpen, setModalManualOpen] = useState(false)
  const [modalImportarOpen, setModalImportarOpen] = useState(false)
  const [transacaoEditando, setTransacaoEditando] = useState<Transacao | null>(null)
  const [transacaoExcluir, setTransacaoExcluir] = useState<Transacao | null>(null)

  // Paginação: 12 itens por página
  const [paginaAtual, setPaginaAtual] = useState(1)
  const ITENS_POR_PAGINA = 12

  useEffect(() => {
    document.title = 'Transações | FinPessoal'
  }, [])

  const carregarDados = async () => {
    try {
      setLoading(true)
      const [transData, contasData] = await Promise.all([
        transacoesService.listar({
          mes,
          ano,
          contaId,
          tipo: tipoFiltro,
          categoria: categoriaFiltro,
          status: statusFiltro,
        }),
        contasService.listar(),
      ])
      setTransacoes(transData)
      setContas(contasData)
      setPaginaAtual(1)
    } catch (err: any) {
      console.error(err)
      toast.error('Erro ao carregar transações')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    carregarDados()
    const handleAtualizar = () => carregarDados()
    window.addEventListener('transacao-atualizada', handleAtualizar)
    return () => window.removeEventListener('transacao-atualizada', handleAtualizar)
  }, [mes, ano, contaId, tipoFiltro, categoriaFiltro, statusFiltro])

  const transacoesFiltradas = useMemo(() => {
    if (!buscaTexto.trim()) return transacoes
    const term = buscaTexto.toLowerCase()
    return transacoes.filter(
      (t) => t.descricao.toLowerCase().includes(term) || t.categoria.toLowerCase().includes(term),
    )
  }, [transacoes, buscaTexto])

  const totalPaginas = Math.max(1, Math.ceil(transacoesFiltradas.length / ITENS_POR_PAGINA))
  const itensPaginados = useMemo(() => {
    const inicio = (paginaAtual - 1) * ITENS_POR_PAGINA
    return transacoesFiltradas.slice(inicio, inicio + ITENS_POR_PAGINA)
  }, [transacoesFiltradas, paginaAtual])

  const handleLimparFiltros = () => {
    setTipoFiltro('todos')
    setCategoriaFiltro('todas')
    setStatusFiltro('todos')
    setContaId('todas')
    setBuscaTexto('')
  }

  const handleConfirmarExclusao = async () => {
    if (!transacaoExcluir) return
    try {
      await transacoesService.excluir(transacaoExcluir.id)
      toast.success('Transação excluída com sucesso!')
      setTransacaoExcluir(null)
      carregarDados()
    } catch (err: any) {
      console.error(err)
      toast.error('Erro ao excluir transação')
    }
  }

  return (
    <div className="space-y-6 motion-safe:animate-fade-in">
      {/* Topo com Ações Principais */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Lançamentos Financeiros
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Gerencie despesas, receitas e faturas importadas
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <Button
            onClick={() => setModalImportarOpen(true)}
            variant="outline"
            className="flex-1 sm:flex-none rounded-xl gap-2 font-semibold"
          >
            <Upload className="size-4 text-emerald-600" />
            Importar Extrato (PDF/CSV)
          </Button>

          <Button
            onClick={() => {
              setTransacaoEditando(null)
              setModalManualOpen(true)
            }}
            className="flex-1 sm:flex-none bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl gap-2 font-semibold"
          >
            <Plus className="size-4" />
            Nova Transação
          </Button>
        </div>
      </div>

      {/* Barra de Filtros */}
      <Card className="rounded-2xl border shadow-sm bg-card p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {/* Busca por texto */}
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por descrição ou categoria…"
              value={buscaTexto}
              onChange={(e) => {
                setBuscaTexto(e.target.value)
                setPaginaAtual(1)
              }}
              className="pl-9 h-9 text-xs rounded-xl"
            />
          </div>

          {/* Filtro Tipo */}
          <div>
            <Select value={tipoFiltro} onValueChange={setTipoFiltro}>
              <SelectTrigger className="h-9 text-xs rounded-xl">
                <SelectValue placeholder="Tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os Tipos</SelectItem>
                <SelectItem value="despesa">Despesas (-)</SelectItem>
                <SelectItem value="receita">Receitas (+)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Filtro Categoria */}
          <div>
            <Select value={categoriaFiltro} onValueChange={setCategoriaFiltro}>
              <SelectTrigger className="h-9 text-xs rounded-xl">
                <SelectValue placeholder="Categoria" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas Categorias</SelectItem>
                {CATEGORIAS_LISTA.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Filtro Status */}
          <div>
            <Select value={statusFiltro} onValueChange={setStatusFiltro}>
              <SelectTrigger className="h-9 text-xs rounded-xl">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos Status</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
                <SelectItem value="pendente">Pendente</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Botão Limpar */}
          <div>
            <Button
              variant="ghost"
              onClick={handleLimparFiltros}
              className="w-full h-9 text-xs rounded-xl text-muted-foreground hover:text-foreground"
            >
              Limpar Filtros
            </Button>
          </div>
        </div>
      </Card>

      {/* Visualização de Tabela no Desktop e Cartões no Mobile */}
      <Card className="rounded-2xl border shadow-sm bg-card overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-12 w-full rounded-xl" />
            ))}
          </div>
        ) : transacoesFiltradas.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center justify-center space-y-3">
            <div className="size-12 rounded-full bg-muted/50 flex items-center justify-center text-muted-foreground">
              <AlertCircle className="size-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">Nenhuma transação encontrada</h3>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                Não há lançamentos para os filtros aplicados. Tente ajustar os filtros ou importar
                um extrato.
              </p>
            </div>
            <Button
              onClick={() => setModalImportarOpen(true)}
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl gap-2 mt-2"
            >
              <Upload className="size-4" />
              Importar Extrato Agora
            </Button>
          </div>
        ) : (
          <div>
            {/* Tabela Desktop */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/40 border-b text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Data</th>
                    <th className="py-3 px-4">Descrição</th>
                    <th className="py-3 px-4">Conta / Origem</th>
                    <th className="py-3 px-4">Categoria</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Valor</th>
                    <th className="py-3 px-4 text-center w-24">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {itensPaginados.map((t) => {
                    const isReceita = t.tipo === 'receita'
                    const corCat = CATEGORIAS_CORES[t.categoria as CategoriaTransacao] || '#64748B'

                    return (
                      <tr key={t.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3.5 px-4 text-xs font-medium text-muted-foreground whitespace-nowrap">
                          {formatDataBR(t.data)}
                        </td>

                        <td className="py-3.5 px-4 font-semibold text-foreground">
                          <div className="flex items-center gap-2">
                            <span>{t.descricao}</span>
                            {t.parcela_total && t.parcela_total > 1 && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                {t.parcela_atual || 1}/{t.parcela_total}
                              </Badge>
                            )}
                            {t.origem === 'importacao' && (
                              <span
                                title="Importado via extrato"
                                className="text-[10px] bg-sky-500/10 text-sky-600 dark:text-sky-400 font-medium px-1.5 py-0.5 rounded"
                              >
                                Extrato
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-xs">
                          <Badge variant="secondary" className="font-medium">
                            {t.contas?.nome || 'Conta Principal'}
                          </Badge>
                        </td>

                        <td className="py-3.5 px-4 text-xs">
                          <span
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold"
                            style={{
                              backgroundColor: `${corCat}15`,
                              color: corCat,
                            }}
                          >
                            <span
                              className="size-1.5 rounded-full"
                              style={{ backgroundColor: corCat }}
                            />
                            {t.categoria}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-xs">
                          {t.status === 'pago' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                              <CheckCircle2 className="size-3.5" /> Pago
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-500 font-medium">
                              <Clock className="size-3.5" /> Pendente
                            </span>
                          )}
                        </td>

                        <td
                          className={`py-3.5 px-4 text-right font-bold tabular-nums text-sm ${
                            isReceita ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                          }`}
                        >
                          {isReceita ? '+' : '-'} {formatMoeda(t.valor)}
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8 text-muted-foreground hover:text-foreground"
                              onClick={() => {
                                setTransacaoEditando(t)
                                setModalManualOpen(true)
                              }}
                              aria-label={`Editar ${t.descricao}`}
                            >
                              <Edit2 className="size-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8 text-muted-foreground hover:text-destructive"
                              onClick={() => setTransacaoExcluir(t)}
                              aria-label={`Excluir ${t.descricao}`}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Visualização Mobile em Cartões Empilhados */}
            <div className="md:hidden divide-y divide-border/60">
              {itensPaginados.map((t) => {
                const isReceita = t.tipo === 'receita'
                const corCat = CATEGORIAS_CORES[t.categoria as CategoriaTransacao] || '#64748B'

                return (
                  <div key={t.id} className="p-4 space-y-2.5 hover:bg-muted/20">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm text-foreground">{t.descricao}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDataBR(t.data)} • {t.contas?.nome || 'Conta'}
                        </p>
                      </div>
                      <span
                        className={`font-extrabold text-sm tabular-nums ${
                          isReceita ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                        }`}
                      >
                        {isReceita ? '+' : '-'} {formatMoeda(t.valor)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                          style={{
                            backgroundColor: `${corCat}15`,
                            color: corCat,
                          }}
                        >
                          {t.categoria}
                        </span>
                        {t.status === 'pago' ? (
                          <span className="text-[11px] text-emerald-600 font-medium">Pago</span>
                        ) : (
                          <span className="text-[11px] text-amber-500 font-medium">Pendente</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          onClick={() => {
                            setTransacaoEditando(t)
                            setModalManualOpen(true)
                          }}
                          aria-label={`Editar ${t.descricao}`}
                        >
                          <Edit2 className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-destructive"
                          onClick={() => setTransacaoExcluir(t)}
                          aria-label={`Excluir ${t.descricao}`}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Paginação */}
            <div className="p-4 border-t flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Mostrando{' '}
                <strong>
                  {Math.min((paginaAtual - 1) * ITENS_POR_PAGINA + 1, transacoesFiltradas.length)}
                </strong>{' '}
                a{' '}
                <strong>
                  {Math.min(paginaAtual * ITENS_POR_PAGINA, transacoesFiltradas.length)}
                </strong>{' '}
                de <strong>{transacoesFiltradas.length}</strong> transações
              </span>

              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-8 rounded-lg"
                  disabled={paginaAtual <= 1}
                  onClick={() => setPaginaAtual((p) => Math.max(1, p - 1))}
                  aria-label="Página anterior"
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <span className="px-2 font-medium">
                  {paginaAtual} / {totalPaginas}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-8 rounded-lg"
                  disabled={paginaAtual >= totalPaginas}
                  onClick={() => setPaginaAtual((p) => Math.min(totalPaginas, p + 1))}
                  aria-label="Próxima página"
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Modal Manual */}
      <ModalTransacao
        open={modalManualOpen}
        onOpenChange={setModalManualOpen}
        transacaoParaEditar={transacaoEditando}
        onSucesso={carregarDados}
      />

      {/* Modal Importar Extrato */}
      <ModalImportarExtrato
        open={modalImportarOpen}
        onOpenChange={setModalImportarOpen}
        onSucesso={carregarDados}
      />

      {/* Diálogo de Confirmação de Exclusão */}
      <AlertDialog
        open={Boolean(transacaoExcluir)}
        onOpenChange={(open) => !open && setTransacaoExcluir(null)}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Transação</AlertDialogTitle>
            <AlertDialogDescription>
              Deseja realmente remover o lançamento <strong>"{transacaoExcluir?.descricao}"</strong>{' '}
              no valor de <strong>{formatMoeda(transacaoExcluir?.valor)}</strong>? Esta ação não
              pode ser desfeita.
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
