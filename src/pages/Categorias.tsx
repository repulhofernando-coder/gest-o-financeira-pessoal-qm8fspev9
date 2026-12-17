import { useState, useEffect, useMemo, useCallback } from 'react'
import { toast } from 'sonner'
import { Tags, Plus, Pencil, Trash2, Loader2, Search, Receipt } from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import { categoriasService } from '@/services/api'
import { Categoria } from '@/types/models'
import { formatMoeda } from '@/lib/format'

// Paleta para novas categorias (as cores padrão do app)
const PALETA_CORES = [
  '#10B981',
  '#3B82F6',
  '#0EA5E9',
  '#8B5CF6',
  '#F59E0B',
  '#F97316',
  '#EC4899',
  '#EF4444',
  '#06B6D4',
  '#84CC16',
  '#6366F1',
  '#A855F7',
]

interface ContadoresCategoria {
  qtd: number
  totalMes: number
}

export default function Categorias() {
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [contadores, setContadores] = useState<Record<string, ContadoresCategoria>>({})
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')

  // Modal criar/editar
  const [modalOpen, setModalOpen] = useState(false)
  const [editando, setEditando] = useState<Categoria | null>(null)
  const [nome, setNome] = useState('')
  const [cor, setCor] = useState(PALETA_CORES[0])
  const [descricao, setDescricao] = useState('')
  const [salvando, setSalvando] = useState(false)

  // Exclusão com remapeamento
  const [paraExcluir, setParaExcluir] = useState<Categoria | null>(null)
  const [categoriaDestino, setCategoriaDestino] = useState<string>('')
  const [mapeando, setMapeando] = useState(false)

  const carregar = useCallback(async () => {
    try {
      const [lista, cont] = await Promise.all([
        categoriasService.listar(),
        categoriasService.contadores(),
      ])
      setCategorias(lista)
      setContadores(cont)
    } catch (e: any) {
      console.error(e)
      toast.error('Erro ao carregar as categorias. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    if (!termo) return categorias
    return categorias.filter(
      (c) =>
        c.nome.toLowerCase().includes(termo) || (c.descricao || '').toLowerCase().includes(termo),
    )
  }, [categorias, busca])

  const abrirNovo = () => {
    setEditando(null)
    setNome('')
    setCor(PALETA_CORES[Math.floor(Math.random() * PALETA_CORES.length)])
    setDescricao('')
    setModalOpen(true)
  }

  const abrirEdicao = (c: Categoria) => {
    setEditando(c)
    setNome(c.nome)
    setCor(c.cor)
    setDescricao(c.descricao || '')
    setModalOpen(true)
  }

  const salvar = async () => {
    if (!nome.trim()) {
      toast.error('Informe um nome para a categoria.')
      return
    }
    setSalvando(true)
    try {
      if (editando) {
        await categoriasService.atualizar(editando.id, { nome, cor, descricao }, editando.nome)
        toast.success(`Categoria "${nome.trim()}" atualizada com sucesso!`)
      } else {
        await categoriasService.criar({ nome, cor, descricao })
        toast.success(`Categoria "${nome.trim()}" criada com sucesso!`)
      }
      setModalOpen(false)
      await carregar()
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao salvar a categoria')
    } finally {
      setSalvando(false)
    }
  }

  const confirmarExclusao = async () => {
    if (!paraExcluir) return
    const temTransacoes = (contadores[paraExcluir.nome]?.qtd || 0) > 0

    setMapeando(true)
    try {
      if (temTransacoes && categoriaDestino) {
        const qtd = await categoriasService.mapearTransacoes(paraExcluir.nome, categoriaDestino)
        toast.success(`${qtd} lançamento(s) foram remapeados para "${categoriaDestino}".`)
      }
      await categoriasService.excluir(paraExcluir.id)
      toast.success(`Categoria "${paraExcluir.nome}" excluída.`)
      setParaExcluir(null)
      setCategoriaDestino('')
      await carregar()
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao excluir a categoria')
    } finally {
      setMapeando(false)
    }
  }

  const nomeDestino = categorias.find((c) => c.id === categoriaDestino)?.nome

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Tags className="size-6 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            Minhas Categorias
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Organize os grupos usados nas transações, orçamentos e na importação por IA.
          </p>
        </div>
        <Button
          onClick={abrirNovo}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl gap-2 shadow-sm shadow-emerald-600/20 w-fit"
        >
          <Plus className="size-4" aria-hidden="true" />
          Nova Categoria
        </Button>
      </div>

      {/* Busca */}
      <div className="relative">
        <Search
          className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar categoria por nome ou descrição…"
          className="pl-9 rounded-xl"
          aria-label="Buscar categorias"
        />
      </div>

      {/* Lista */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center justify-between">
            <span>Categorias do usuário</span>
            <Badge variant="secondary">{categorias.length} no total</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3" role="status" aria-label="Carregando categorias">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : filtradas.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground">
              {busca ? (
                <p>Nenhuma categoria encontrada para "{busca}".</p>
              ) : (
                <p>Nenhuma categoria cadastrada ainda. Clique em "Nova Categoria" para começar.</p>
              )}
            </div>
          ) : (
            <ul className="divide-y">
              {filtradas.map((c) => {
                const cont = contadores[c.nome] || { qtd: 0, totalMes: 0 }
                return (
                  <li
                    key={c.id}
                    className="flex flex-col sm:flex-row sm:items-center gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    {/* Nome + cor + descrição */}
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <span
                        className="size-4 rounded-full shrink-0 ring-2 ring-offset-2 ring-offset-card"
                        style={{ backgroundColor: c.cor, boxShadow: `0 0 0 1px ${c.cor}40` }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">{c.nome}</p>
                        {c.descricao && (
                          <p className="text-xs text-muted-foreground truncate">{c.descricao}</p>
                        )}
                      </div>
                    </div>

                    {/* Contadores */}
                    <div className="flex items-center gap-4 sm:gap-6 shrink-0">
                      <div className="text-right">
                        <p className="text-xs text-muted-foreground flex items-center gap-1 justify-end">
                          <Receipt className="size-3" aria-hidden="true" />
                          Transações
                        </p>
                        <p className="text-sm font-semibold">{cont.qtd}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-muted-foreground">Gasto no mês</p>
                        <p className="text-sm font-semibold">{formatMoeda(cont.totalMes)}</p>
                      </div>

                      {/* Ações */}
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => abrirEdicao(c)}
                          aria-label={`Editar categoria ${c.nome}`}
                          title="Editar"
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setParaExcluir(c)
                            setCategoriaDestino('')
                          }}
                          aria-label={`Excluir categoria ${c.nome}`}
                          title="Excluir"
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Modal criar/editar */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>{editando ? 'Editar Categoria' : 'Nova Categoria'}</DialogTitle>
            <DialogDescription>
              {editando
                ? 'Alterar o nome propaga para as transações, orçamentos e regras existentes.'
                : 'Crie um grupo para classificar suas transações.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="cat-nome">Nome</Label>
              <Input
                id="cat-nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Mercado, Combustível…"
                maxLength={60}
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <Label>Cor</Label>
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="Escolher cor da categoria"
              >
                {PALETA_CORES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCor(c)}
                    aria-label={`Selecionar cor ${c}`}
                    aria-pressed={cor === c}
                    className={`size-8 rounded-full transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                      cor === c
                        ? 'ring-2 ring-foreground ring-offset-2 ring-offset-background scale-110'
                        : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cat-descricao">Descrição (opcional)</Label>
              <Textarea
                id="cat-descricao"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Para que serve essa categoria…"
                rows={2}
                maxLength={200}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={salvando}>
              Cancelar
            </Button>
            <Button
              onClick={salvar}
              disabled={salvando || !nome.trim()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {salvando && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {editando ? 'Salvar Alterações' : 'Criar Categoria'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação de exclusão (com remapeamento) */}
      <AlertDialog
        open={!!paraExcluir}
        onOpenChange={(open) => {
          if (!open) {
            setParaExcluir(null)
            setCategoriaDestino('')
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir categoria "{paraExcluir?.nome}"?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                {paraExcluir && (contadores[paraExcluir.nome]?.qtd || 0) > 0 ? (
                  <>
                    <p>
                      Esta categoria tem{' '}
                      <strong>{contadores[paraExcluir.nome].qtd} transação(ões)</strong> no mês
                      atual vinculadas por nome. Para não deixar lançamentos órfãos, escolha para
                      qual categoria existente eles devem ir:
                    </p>
                    <Select value={categoriaDestino} onValueChange={setCategoriaDestino}>
                      <SelectTrigger aria-label="Categoria de destino">
                        <SelectValue placeholder="Selecione a categoria de destino" />
                      </SelectTrigger>
                      <SelectContent>
                        {categorias
                          .filter((c) => c.id !== paraExcluir.id)
                          .map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.nome}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </>
                ) : (
                  <p>
                    Esta ação não pode ser desfeita. A categoria será removida da sua lista
                    permanentemente.
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mapeando}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                if (
                  paraExcluir &&
                  (contadores[paraExcluir.nome]?.qtd || 0) > 0 &&
                  !categoriaDestino
                ) {
                  toast.error('Selecione a categoria de destino para remapear as transações.')
                  return
                }
                confirmarExclusao()
              }}
              disabled={mapeando}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {mapeando && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {paraExcluir && (contadores[paraExcluir.nome]?.qtd || 0) > 0
                ? `Excluir e remapear para "${nomeDestino || '…'}"`
                : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
