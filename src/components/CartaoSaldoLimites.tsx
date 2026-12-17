import { useState, useEffect } from 'react'
import { Landmark, CreditCard, Loader2 } from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { contasService, limitesService } from '@/services/api'
import { Conta, LimiteCredito, ProdutoLimite } from '@/types/models'
import { formatMoeda } from '@/lib/format'

const NOMES_PRODUTOS: Record<ProdutoLimite, string> = {
  cheque_especial: 'Cheque Especial',
  cartao_credito: 'Cartão de Crédito',
}

interface CartaoSaldoLimitesProps {
  /** Muda quando o Dashboard recarrega os dados (ex.: após importação) */
  versaoDados?: number
}

/**
 * Card "Saldo Real no Banco" (contas.saldo_real, alimentado pela importação do extrato)
 * + indicador de uso de crédito (tabela limites_credito) por produto.
 */
export function CartaoSaldoLimites({ versaoDados = 0 }: CartaoSaldoLimitesProps) {
  const [loading, setLoading] = useState(true)
  const [saldoReal, setSaldoReal] = useState<number | null>(null)
  const [limites, setLimites] = useState<LimiteCredito[]>([])

  useEffect(() => {
    let ativo = true
    const carregar = async () => {
      try {
        setLoading(true)
        const [contas, lmts] = await Promise.all([contasService.listar(), limitesService.listar()])
        if (!ativo) return
        setLimites(lmts || [])
        // Saldo real preferencialmente da conta corrente do Itaú; senão, qualquer conta com saldo_real
        const cc =
          contas.find((c) => c.instituicao === 'Itaú' && c.tipo === 'conta_corrente') ||
          contas.find((c) => c.tipo === 'conta_corrente') ||
          contas.find((c) => c.saldo_real != null)
        setSaldoReal(cc?.saldo_real ?? null)
      } catch (err) {
        console.error('Erro ao carregar saldo real / limites:', err)
      } finally {
        if (ativo) setLoading(false)
      }
    }
    carregar()
    const handleAtualizar = () => carregar()
    window.addEventListener('transacao-atualizada', handleAtualizar)
    return () => {
      ativo = false
      window.removeEventListener('transacao-atualizada', handleAtualizar)
    }
  }, [versaoDados])

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
      {/* Saldo Real no Banco */}
      <Card className="rounded-2xl shadow-sm border bg-card relative overflow-hidden lg:col-span-4">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Saldo Real no Banco
          </CardTitle>
          <div className="size-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Landmark className="size-5" aria-hidden="true" />
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-8 w-3/4" />
          ) : saldoReal == null ? (
            <p className="text-xs text-muted-foreground mt-1">
              Importe um extrato do Itaú para capturar o saldo disponível em conta corrente.
            </p>
          ) : (
            <div className="flex flex-col">
              <span
                className={`text-2xl font-extrabold tabular-nums tracking-tight ${
                  saldoReal >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                }`}
              >
                {formatMoeda(saldoReal)}
              </span>
              <p className="text-[11px] text-muted-foreground mt-1">
                Saldo disponível em conta corrente (extraído do extrato)
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Indicador de Uso de Crédito */}
      <Card className="rounded-2xl shadow-sm border bg-card relative overflow-hidden lg:col-span-8">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Uso de Crédito
          </CardTitle>
          <div className="size-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <CreditCard className="size-5" aria-hidden="true" />
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <Skeleton className="h-16 w-full" />
          ) : limites.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Nenhum limite capturado ainda. Importe um extrato do Itaú para detectar os limites de
              Cheque Especial e Cartão de Crédito.
            </p>
          ) : (
            limites.map((l) => {
              const usoPct =
                Number(l.limite_total) > 0
                  ? Math.min(
                      100,
                      Math.round((Number(l.limite_utilizado) / Number(l.limite_total)) * 100),
                    )
                  : 0
              const risco = usoPct >= 80
              const alerta = usoPct >= 50 && !risco
              return (
                <div key={l.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-foreground">
                      {NOMES_PRODUTOS[l.produto] || l.produto}
                    </span>
                    <div className="flex items-center gap-2">
                      {risco && (
                        <Badge
                          variant="outline"
                          className="text-[10px] font-bold border-rose-300 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                        >
                          Atenção: risco de uso de cheque especial
                        </Badge>
                      )}
                      <span className="tabular-nums text-muted-foreground">
                        {formatMoeda(Number(l.limite_utilizado))} de{' '}
                        {formatMoeda(Number(l.limite_total))}
                      </span>
                      <span
                        className={`font-bold tabular-nums ${
                          risco
                            ? 'text-rose-600 dark:text-rose-400'
                            : alerta
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {usoPct}%
                      </span>
                    </div>
                  </div>
                  <Progress
                    value={usoPct}
                    className="h-2"
                    aria-label={`Uso de ${NOMES_PRODUTOS[l.produto] || l.produto}: ${usoPct}%`}
                  />
                </div>
              )
            })
          )}
        </CardContent>
      </Card>
    </div>
  )
}
