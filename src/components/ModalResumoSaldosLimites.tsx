import { Wallet, CreditCard, TrendingUp, AlertTriangle, RefreshCw } from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { formatMoeda } from '@/lib/format'
import { Investimento, SaldosLimitesExtrato } from '@/types/models'

// Match por nome/instituição (case/acento-insensitive) entre o saldo detectado e um investimento
export function encontrarInvestimentoCorrespondente(
  nomeAplicacao: string,
  investimentos: Investimento[],
): Investimento | undefined {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '')

  const alvo = norm(nomeAplicacao)
  if (!alvo) return undefined

  return investimentos.find((inv) => {
    const nInv = norm(String(inv.nome || ''))
    const nInst = norm(String(inv.instituicao || ''))
    return (
      nInv === alvo ||
      nInv.includes(alvo) ||
      alvo.includes(nInv) ||
      (nInst && (nInst === alvo || alvo.includes(nInst)))
    )
  })
}

interface ModalResumoSaldosLimitesProps {
  dados: SaldosLimitesExtrato
  salvarSaldosLimites: boolean
  onToggleSalvar: (checked: boolean) => void
  investimentos: Investimento[]
  aplicarAplicacoes: Record<number, boolean>
  onToggleAplicar: (index: number, checked: boolean) => void
}

const NOMES_PRODUTOS: Record<string, string> = {
  cheque_especial: 'Cheque Especial',
  cartao_credito: 'Cartão de Crédito',
}

export default function ModalResumoSaldosLimites({
  dados,
  salvarSaldosLimites,
  onToggleSalvar,
  investimentos,
  aplicarAplicacoes,
  onToggleAplicar,
}: ModalResumoSaldosLimitesProps) {
  const { posicao_consolidada, limites } = dados

  const totalAplicacoes = (posicao_consolidada?.aplicacoes || []).reduce(
    (acc, a) => acc + Number(a.valor || 0),
    0,
  )

  const saldoConsolidado = (posicao_consolidada?.saldo_conta_corrente ?? 0) + totalAplicacoes

  const temDados = !!posicao_consolidada || limites.length > 0

  if (!temDados) return null

  return (
    <Card className="rounded-2xl border-2 border-emerald-500/30 bg-gradient-to-b from-emerald-500/5 to-transparent shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="size-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Wallet className="size-4" />
            </div>
            <div>
              <CardTitle className="text-base font-bold text-foreground">
                Resumo da Posição Consolidada & Limites
              </CardTitle>
              <CardDescription className="text-xs">
                Detectado no extrato — saldos e limites NÃO viram lançamentos na tabela de
                transações
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-center">
            <Checkbox
              id="salvar-saldos-limites"
              checked={salvarSaldosLimites}
              onCheckedChange={(v) => onToggleSalvar(v === true)}
            />
            <Label
              htmlFor="salvar-saldos-limites"
              className="text-xs font-medium text-foreground cursor-pointer"
            >
              Salvar saldos e limites
            </Label>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Saldo Real no Banco */}
          <div className="rounded-xl border bg-card p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              <Wallet className="size-3.5 text-emerald-500" />
              Saldo Real no Banco
            </div>
            <p
              className={`text-lg font-black tabular-nums ${
                (posicao_consolidada?.saldo_conta_corrente ?? 0) < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {formatMoeda(posicao_consolidada?.saldo_conta_corrente ?? 0)}
            </p>
            <p className="text-[10px] text-muted-foreground">Conta Corrente (Itaú)</p>
          </div>

          {/* Aplicações / CDB / Poupança */}
          <div className="rounded-xl border bg-card p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              <TrendingUp className="size-3.5 text-lime-500" />
              Aplicações Detectadas
            </div>
            {posicao_consolidada?.aplicacoes?.length ? (
              <div className="space-y-2 pt-0.5">
                {posicao_consolidada.aplicacoes.map((a, i) => {
                  const inv = encontrarInvestimentoCorrespondente(a.nome, investimentos)
                  return (
                    <div key={i} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground truncate pr-2">
                          {a.nome}
                        </span>
                        <span className="font-bold text-foreground tabular-nums shrink-0">
                          {formatMoeda(a.valor)}
                        </span>
                      </div>
                      {inv ? (
                        <div className="flex items-center gap-2 rounded-lg bg-muted/60 px-2 py-1.5">
                          <Checkbox
                            id={`aplicar-apl-${i}`}
                            checked={aplicarAplicacoes[i] ?? false}
                            onCheckedChange={(v) => onToggleAplicar(i, v === true)}
                          />
                          <Label
                            htmlFor={`aplicar-apl-${i}`}
                            className="text-[11px] text-muted-foreground cursor-pointer leading-tight"
                          >
                            Atualizar{' '}
                            <span className="font-semibold text-foreground">{inv.nome}</span> (Valor
                            Atual → {formatMoeda(a.valor)})
                          </Label>
                        </div>
                      ) : (
                        <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                          <RefreshCw className="size-3 shrink-0" />
                          Nenhum investimento correspondente em Investimentos
                        </p>
                      )}
                    </div>
                  )
                })}
                <p className="text-[10px] text-muted-foreground pt-1">
                  Sugestão de atualização do Valor Atual em Investimentos — gravado só com
                  confirmação
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-1">Nenhuma aplicação detectada</p>
            )}
          </div>

          {/* Limites de crédito */}
          <div className="rounded-xl border bg-card p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              <CreditCard className="size-3.5 text-amber-500" />
              Limites Detectados
            </div>
            {limites.length === 0 ? (
              <p className="text-xs text-muted-foreground py-1">Nenhum limite detectado</p>
            ) : (
              limites.map((l) => {
                const usoPct =
                  l.limite_total > 0 ? Math.round((l.limite_utilizado / l.limite_total) * 100) : 0
                return (
                  <div key={l.produto} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground">
                        {NOMES_PRODUTOS[l.produto] || l.produto}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-bold ${
                          usoPct >= 80
                            ? 'border-rose-300 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                            : usoPct >= 50
                              ? 'border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                              : 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                        }`}
                      >
                        {usoPct}% usado
                      </Badge>
                    </div>
                    <Progress value={usoPct} className="h-1.5" />
                    <p className="text-[10px] text-muted-foreground tabular-nums">
                      {formatMoeda(l.limite_utilizado)} de {formatMoeda(l.limite_total)}
                    </p>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Saldo consolidado total */}
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {saldoConsolidado < 0 ? (
              <AlertTriangle className="size-4 text-rose-500" />
            ) : (
              <Wallet className="size-4 text-emerald-600" />
            )}
            <span className="text-xs font-bold text-foreground">Saldo Consolidado Total</span>
          </div>
          <span
            className={`text-base font-black tabular-nums ${
              saldoConsolidado < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatMoeda(saldoConsolidado)}
          </span>
        </div>
      </CardContent>
    </Card>
  )
}
