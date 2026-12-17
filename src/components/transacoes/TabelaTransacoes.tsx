import { useMemo } from 'react'
import { Trash2, Edit2, Clock, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { CATEGORIAS_CORES, CategoriaTransacao, Transacao } from '@/types/models'
import { formatMoeda, formatDataBR } from '@/lib/format'

interface TabelaTransacoesProps {
  itensPaginados: Transacao[]
  idsSelecionados: Set<string>
  onToggleSelecao: (id: string) => void
  onToggleTodas: () => void
  todasVisiveisSelecionadas: boolean
  algumaVisivelSelecionada: boolean
  onEditar: (t: Transacao) => void
  onExcluir: (t: Transacao) => void
  paginaAtual: number
  totalPaginas: number
  totalFiltradas: number
  itensPorPagina: number
  onPaginaAnterior: () => void
  onProximaPagina: () => void
}

export function TabelaTransacoes({
  itensPaginados,
  idsSelecionados,
  onToggleSelecao,
  onToggleTodas,
  todasVisiveisSelecionadas,
  algumaVisivelSelecionada,
  onEditar,
  onExcluir,
  paginaAtual,
  totalPaginas,
  totalFiltradas,
  itensPorPagina,
  onPaginaAnterior,
  onProximaPagina,
}: TabelaTransacoesProps) {
  const valorTotalSelecionado = useMemo(
    () =>
      itensPaginados
        .filter((t) => idsSelecionados.has(t.id))
        .reduce((acc, t) => acc + Number(t.valor), 0),
    [itensPaginados, idsSelecionados],
  )

  return (
    <div>
      {/* Tabela Desktop */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">
            Lista de transações com seleção para exclusão em massa
          </caption>
          <thead className="bg-muted/40 border-b text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            <tr>
              <th className="py-3 px-4 w-10">
                <Checkbox
                  checked={
                    todasVisiveisSelecionadas
                      ? true
                      : algumaVisivelSelecionada
                        ? 'indeterminate'
                        : false
                  }
                  onCheckedChange={onToggleTodas}
                  aria-label={
                    todasVisiveisSelecionadas
                      ? 'Desmarcar todas as transações da página'
                      : 'Marcar todas as transações da página'
                  }
                />
              </th>
              <th className="py-3 px-4" scope="col">
                Data
              </th>
              <th className="py-3 px-4" scope="col">
                Descrição
              </th>
              <th className="py-3 px-4" scope="col">
                Conta / Origem
              </th>
              <th className="py-3 px-4" scope="col">
                Categoria
              </th>
              <th className="py-3 px-4" scope="col">
                Status
              </th>
              <th className="py-3 px-4 text-right" scope="col">
                Valor
              </th>
              <th className="py-3 px-4 text-center w-24" scope="col">
                Ações
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {itensPaginados.map((t) => {
              const isReceita = t.tipo === 'receita'
              const corCat = CATEGORIAS_CORES[t.categoria as CategoriaTransacao] || '#64748B'
              const selecionada = idsSelecionados.has(t.id)

              return (
                <tr
                  key={t.id}
                  className={`hover:bg-muted/30 transition-colors ${
                    selecionada ? 'bg-emerald-500/5' : ''
                  }`}
                >
                  <td className="py-3.5 px-4">
                    <Checkbox
                      checked={selecionada}
                      onCheckedChange={() => onToggleSelecao(t.id)}
                      aria-label={`Selecionar transação ${t.descricao} de ${formatDataBR(t.data)}`}
                    />
                  </td>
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
                      style={{ backgroundColor: `${corCat}15`, color: corCat }}
                    >
                      <span className="size-1.5 rounded-full" style={{ backgroundColor: corCat }} />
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
                        onClick={() => onEditar(t)}
                        aria-label={`Editar ${t.descricao}`}
                      >
                        <Edit2 className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-muted-foreground hover:text-destructive"
                        onClick={() => onExcluir(t)}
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
          const selecionada = idsSelecionados.has(t.id)

          return (
            <div key={t.id} className="p-4 space-y-2.5 hover:bg-muted/20">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                  <Checkbox
                    checked={selecionada}
                    onCheckedChange={() => onToggleSelecao(t.id)}
                    className="mt-0.5 shrink-0"
                    aria-label={`Selecionar transação ${t.descricao} de ${formatDataBR(t.data)}`}
                  />
                  <div>
                    <p className="font-bold text-sm text-foreground">{t.descricao}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDataBR(t.data)} • {t.contas?.nome || 'Conta'}
                    </p>
                  </div>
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
                    style={{ backgroundColor: `${corCat}15`, color: corCat }}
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
                    onClick={() => onEditar(t)}
                    aria-label={`Editar ${t.descricao}`}
                  >
                    <Edit2 className="size-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 text-destructive"
                    onClick={() => onExcluir(t)}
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
          <strong>{Math.min((paginaAtual - 1) * itensPorPagina + 1, totalFiltradas)}</strong> a{' '}
          <strong>{Math.min(paginaAtual * itensPorPagina, totalFiltradas)}</strong> de{' '}
          <strong>{totalFiltradas}</strong> transações
        </span>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-8 rounded-lg"
            disabled={paginaAtual <= 1}
            onClick={onPaginaAnterior}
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
            onClick={onProximaPagina}
            aria-label="Próxima página"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
