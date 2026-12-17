import { useState, useEffect, useMemo, useCallback } from 'react'
import { Plus, Upload, Search, Trash2, X, AlertCircle, Tags } from 'lucide-react'
import { toast } from 'sonner'

import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { transacoesService, contasService, categoriasService, regrasService } from '@/services/api'
import { Transacao, Conta, Categoria, CATEGORIAS_LISTA } from '@/types/models'
import { formatMoeda, MESES_PT_BR } from '@/lib/format'
import { ModalTransacao } from '@/components/ModalTransacao'
import { ModalImportarExtrato } from '@/components/ModalImportarExtrato'
import { TabelaTransacoes } from '@/components/transacoes/TabelaTransacoes'

export default function Transacoes() {
  // O filtro global (topbar do Layout) não é usado nesta tela: ela tem
  // filtros de período próprios — incluindo "Todos os Meses", que não existe
  // no seletor global.
  const { contaId, setContaId } = useFiltro()

  const [transacoes, setTransacoes] = useState<Transacao[]>([])
  const [contas, setContas] = useState<Conta[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [loading, setLoading] = useState(true)

  // Filtro de período: 'todos' = histórico completo (Todos os Meses);
  // caso contrário, o filtro local de mês/ano da tela (começa no mês atual).
  const [mesFiltro, setMesFiltro] = useState<number | 'todos'>(new Date().getMonth() + 1)
  const [anoFiltro, setAnoFiltro] = useState<number>(new Date().getFullYear())

  // Filtros locais adicionais
  const [tipoFiltro, setTipoFiltro] = useState<string>('todos')
  const [categoriaFiltro, setCategoriaFiltro] = useState<string>('todas')
  const [statusFiltro, setStatusFiltro] = useState<string>('todos')
  const [buscaTexto, setBuscaTexto] = useState<string>('')

  // Modais e exclusão
  const [modalManualOpen, setModalManualOpen] = useState(false)
  const [modalImportarOpen, setModalImportarOpen] = useState(false)
  const [transacaoEditando, setTransacaoEditando] = useState<Transacao | null>(null)
  const [transacaoExcluir, setTransacaoExcluir] = useState<Transacao | null>(null)

  // Exclusão em massa
  const [idsSelecionados, setIdsSelecionados] = useState<Set<string>>(new Set())
  const [confirmacaoMassaOpen, setConfirmacaoMassaOpen] = useState(false)
  const [excluindoMassa, setExcluindoMassa] = useState(false)

  // Reclassificação em lote
  const [categoriaLote, setCategoriaLote] = useState<string>('')
  const [aplicandoLote, setAplicandoLote] = useState(false)

  // Paginação: 12 itens por página
  const [paginaAtual, setPaginaAtual] = useState(1)
  const ITENS_POR_PAGINA = 12

  useEffect(() => {
    document.title = 'Transações | FinPessoal'
  }, [])

  // Catálogo de categorias da tela /categorias — alimenta o filtro e a
  // reclassificação em lote.
  useEffect(() => {
    categoriasService
      .listar()
      .then((lista) => {
        setCategorias(lista)
        if (lista.length > 0) setCategoriaLote(lista[0].nome)
      })
      .catch((err) => console.error('Erro ao carregar categorias:', err))
  }, [])

  // Recarrega o catálogo quando o modal de transação abre: categorias criadas
  // na tela /categorias aparecem aqui (filtro e troca em lote) sem depender de
  // F5. O ModalTransacao também busca por conta própria ao abrir (é usado no
  // Layout também).
  useEffect(() => {
    if (modalManualOpen) {
      categoriasService
        .listar()
        .then((lista) => setCategorias(lista))
        .catch((err) => console.error('Erro ao recarregar categorias:', err))
    }
  }, [modalManualOpen])

  const carregarDados = async () => {
    try {
      setLoading(true)
      const [transData, contasData] = await Promise.all([
        transacoesService.listar({
          // 'todos' não filtra por mês no service — traz o histórico completo
          mes: mesFiltro === 'todos' ? undefined : mesFiltro,
          ano: mesFiltro === 'todos' ? undefined : anoFiltro,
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
      // A recarga troca o conjunto visível de lançamentos: a seleção é
      // limpa para não sobrar id "fantasma" marcado numa lista que mudou.
      setIdsSelecionados(new Set())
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
  }, [mesFiltro, anoFiltro, contaId, tipoFiltro, categoriaFiltro, statusFiltro])

  const transacoesFiltradas = useMemo(() => {
    if (!buscaTexto.trim()) return transacoes
    const term = buscaTexto.toLowerCase()
    return transacoes.filter(
      (t) => t.descricao.toLowerCase().includes(term) || t.categoria.toLowerCase().includes(term),
    )
  }, [transacoes, buscaTexto])

  // Anos exibidos no filtro: do ano do lançamento mais antigo até o atual.
  const anosDisponiveis = useMemo(() => {
    const anos = new Set<number>([new Date().getFullYear()])
    transacoes.forEach((t) => {
      const anoTx = Number((t.data || '').slice(0, 4))
      if (!Number.isNaN(anoTx) && anoTx > 2000) anos.add(anoTx)
    })
    return Array.from(anos).sort((a, b) => b - a)
  }, [transacoes])

  const totalPaginas = Math.max(1, Math.ceil(transacoesFiltradas.length / ITENS_POR_PAGINA))
  const itensPaginados = useMemo(() => {
    const inicio = (paginaAtual - 1) * ITENS_POR_PAGINA
    return transacoesFiltradas.slice(inicio, inicio + ITENS_POR_PAGINA)
  }, [transacoesFiltradas, paginaAtual])

  const selecionadas = useMemo(
    () => transacoesFiltradas.filter((t) => idsSelecionados.has(t.id)),
    [transacoesFiltradas, idsSelecionados],
  )
  const valorTotalSelecionado = useMemo(
    () => selecionadas.reduce((acc, t) => acc + Number(t.valor), 0),
    [selecionadas],
  )

  const handleLimparFiltros = () => {
    setTipoFiltro('todos')
    setCategoriaFiltro('todas')
    setStatusFiltro('todos')
    setContaId('todas')
    setBuscaTexto('')
    setIdsSelecionados(new Set())
    setMesFiltro('todos')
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

  const toggleSelecao = useCallback((id: string) => {
    setIdsSelecionados((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const todasVisiveisSelecionadas =
    itensPaginados.length > 0 && itensPaginados.every((t) => idsSelecionados.has(t.id))
  const algumaVisivelSelecionada = itensPaginados.some((t) => idsSelecionados.has(t.id))

  const handleToggleTodas = () => {
    setIdsSelecionados((prev) => {
      const next = new Set(prev)
      if (todasVisiveisSelecionadas) {
        itensPaginados.forEach((t) => next.delete(t.id))
      } else {
        itensPaginados.forEach((t) => next.add(t.id))
      }
      return next
    })
  }

  // Reclassificação em lote: atualiza o texto `categoria` de todas as
  // transações selecionadas e grava regra de aprendizado (descrição →
  // categoria) quando TODAS as selecionadas compartilham a mesma descrição —
  // mesmo comportamento da importação por extrato (regrasService.salvarRegra).
  const handleAlterarCategoriaLote = async () => {
    if (!categoriaLote.trim()) {
      toast.error('Selecione a categoria de destino')
      return
    }
    const ids = Array.from(idsSelecionados)
    if (!ids.length) return

    setAplicandoLote(true)
    try {
      const atualizadas = await transacoesService.alterarCategoriaEmLote(ids, categoriaLote)

      // Regra de aprendizado: só faz sentido quando a descrição é a mesma em
      // todas as selecionadas (caso típico: ajustar a importação de um mesmo
      // lançamento recorrente). Descrições distintas não geram regra.
      const descricoes = new Set(selecionadas.map((t) => (t.descricao || '').trim().toLowerCase()))
      if (descricoes.size === 1) {
        const descricao = descricoes.values().next().value as string
        if (descricao) await regrasService.salvarRegra(descricao, categoriaLote)
      }

      toast.success(
        atualizadas === 1
          ? `1 transação reclassificada como "${categoriaLote}".`
          : `${atualizadas} transações reclassificadas como "${categoriaLote}".`,
      )
      setIdsSelecionados(new Set())
      setCategoriaLote('')
      carregarDados()
    } catch (err: any) {
      console.error(err)
      toast.error(err?.message || 'Erro ao alterar a categoria das transações selecionadas')
    } finally {
      setAplicandoLote(false)
    }
  }

  const handleConfirmarExclusaoMassa = async () => {
    const ids = Array.from(idsSelecionados)
    if (!ids.length) return
    setExcluindoMassa(true)
    try {
      const apagadas = await transacoesService.excluirEmLote(ids)
      toast.success(
        apagadas === 1
          ? '1 transação excluída com sucesso!'
          : `${apagadas} transações excluídas com sucesso!`,
      )
      setIdsSelecionados(new Set())
      setConfirmacaoMassaOpen(false)
      carregarDados()
    } catch (err: any) {
      console.error(err)
      toast.error('Erro ao excluir as transações selecionadas')
    } finally {
      setExcluindoMassa(false)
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {/* Filtro de Período: Todos os Meses ou mês+ano específicos */}
          <div className="lg:col-span-2 grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="filtro-mes" className="sr-only">
                Mês
              </Label>
              <Select
                value={mesFiltro === 'todos' ? 'todos' : String(mesFiltro)}
                onValueChange={(val) => setMesFiltro(val === 'todos' ? 'todos' : Number(val))}
              >
                <SelectTrigger id="filtro-mes" className="h-9 text-xs rounded-xl" aria-label="Mês">
                  <SelectValue placeholder="Mês" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os Meses</SelectItem>
                  {MESES_PT_BR.map((m) => (
                    <SelectItem key={m.valor} value={String(m.valor)}>
                      {m.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="filtro-ano" className="sr-only">
                Ano
              </Label>
              <Select
                value={String(anoFiltro)}
                onValueChange={(val) => setAnoFiltro(Number(val))}
                disabled={mesFiltro === 'todos'}
              >
                <SelectTrigger
                  id="filtro-ano"
                  className="h-9 text-xs rounded-xl data-[disabled]:opacity-50"
                  aria-label="Ano"
                >
                  <SelectValue placeholder="Ano" />
                </SelectTrigger>
                <SelectContent>
                  {anosDisponiveis.map((a) => (
                    <SelectItem key={a} value={String(a)}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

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

          {/* Filtro Categoria (catálogo do usuário, tela /categorias) */}
          <div>
            <Select value={categoriaFiltro} onValueChange={setCategoriaFiltro}>
              <SelectTrigger className="h-9 text-xs rounded-xl">
                <SelectValue placeholder="Categoria" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas Categorias</SelectItem>
                {categorias.length > 0
                  ? categorias.map((c) => (
                      <SelectItem key={c.id} value={c.nome}>
                        {c.nome}
                      </SelectItem>
                    ))
                  : CATEGORIAS_LISTA.map((c) => (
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

      {/* Barra de ações em massa — visível só com linhas marcadas */}
      {idsSelecionados.size > 0 && (
        <div
          role="region"
          aria-label="Ações para as transações selecionadas"
          className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-sm font-bold text-foreground">
              {idsSelecionados.size === 1
                ? '1 transação selecionada'
                : `${idsSelecionados.size} transações selecionadas`}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              Valor total: <strong>{formatMoeda(valorTotalSelecionado)}</strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Reclassificação em lote */}
            <div className="flex items-center gap-1.5">
              <Label htmlFor="categoria-lote" className="sr-only">
                Nova categoria para as transações selecionadas
              </Label>
              <Select
                value={categoriaLote}
                onValueChange={setCategoriaLote}
                disabled={aplicandoLote || excluindoMassa}
              >
                <SelectTrigger
                  id="categoria-lote"
                  className="h-9 w-[180px] text-xs rounded-xl bg-card"
                >
                  <SelectValue placeholder="Nova categoria…" />
                </SelectTrigger>
                <SelectContent>
                  {categorias.length > 0
                    ? categorias.map((c) => (
                        <SelectItem key={c.id} value={c.nome}>
                          {c.nome}
                        </SelectItem>
                      ))
                    : CATEGORIAS_LISTA.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="sm"
                onClick={handleAlterarCategoriaLote}
                disabled={aplicandoLote || excluindoMassa || !categoriaLote.trim()}
                className="rounded-xl gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
              >
                <Tags className="size-3.5" />
                {aplicandoLote ? 'Aplicando…' : 'Alterar categoria'}
              </Button>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setIdsSelecionados(new Set())}
              disabled={excluindoMassa}
              className="rounded-xl gap-1.5"
            >
              <X className="size-3.5" />
              Limpar seleção
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setConfirmacaoMassaOpen(true)}
              disabled={excluindoMassa}
              className="rounded-xl gap-1.5"
            >
              <Trash2 className="size-3.5" />
              Excluir selecionadas
            </Button>
          </div>
        </div>
      )}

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
          <TabelaTransacoes
            itensPaginados={itensPaginados}
            idsSelecionados={idsSelecionados}
            onToggleSelecao={toggleSelecao}
            onToggleTodas={handleToggleTodas}
            todasVisiveisSelecionadas={todasVisiveisSelecionadas}
            algumaVisivelSelecionada={algumaVisivelSelecionada}
            onEditar={(t) => {
              setTransacaoEditando(t)
              setModalManualOpen(true)
            }}
            onExcluir={setTransacaoExcluir}
            paginaAtual={paginaAtual}
            totalPaginas={totalPaginas}
            totalFiltradas={transacoesFiltradas.length}
            itensPorPagina={ITENS_POR_PAGINA}
            onPaginaAnterior={() => setPaginaAtual((p) => Math.max(1, p - 1))}
            onProximaPagina={() => setPaginaAtual((p) => Math.min(totalPaginas, p + 1))}
          />
        )}
      </Card>

      {/* Indicador do período ativo (feedback do filtro "Todos os Meses") */}
      {!loading && transacoesFiltradas.length > 0 && mesFiltro === 'todos' && (
        <p className="text-xs text-muted-foreground text-center">
          Exibindo o histórico completo: {transacoesFiltradas.length} lançamentos de todos os
          períodos.
        </p>
      )}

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

      {/* Diálogo de Confirmação de Exclusão Individual */}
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

      {/* Diálogo de Confirmação de Exclusão em Massa */}
      <AlertDialog open={confirmacaoMassaOpen} onOpenChange={setConfirmacaoMassaOpen}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Transações Selecionadas</AlertDialogTitle>
            <AlertDialogDescription>
              Deseja realmente remover{' '}
              <strong>
                {idsSelecionados.size} {idsSelecionados.size === 1 ? 'transação' : 'transações'}
              </strong>{' '}
              no valor total de <strong>{formatMoeda(valorTotalSelecionado)}</strong>? Esta ação não
              pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={excluindoMassa}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                // preventDefault: o AlertDialogAction fecharia o diálogo antes
                // da exclusão terminar; o fechamento passa a ser manual após o
                // sucesso.
                e.preventDefault()
                handleConfirmarExclusaoMassa()
              }}
              disabled={excluindoMassa}
              className="bg-destructive hover:bg-destructive/90 text-white"
            >
              {excluindoMassa ? 'Excluindo…' : 'Sim, Excluir Todas'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
