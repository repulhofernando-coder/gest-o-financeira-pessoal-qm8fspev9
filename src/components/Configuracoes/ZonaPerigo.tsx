import { useId, useState } from 'react'
import { toast } from 'sonner'
import { TriangleAlert, Loader2, Trash2 } from 'lucide-react'

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'

import { limpezaService } from '@/services/api'

// Zona de perigo: limpeza TOTAL dos dados financeiros do usuário logado.
// Apaga transações, investimentos, orçamentos e saldos/limites salvos na
// importação (limites_credito). Preserva de propósito: contas, regras de
// categorização aprendidas pela IA e a configuração de provedor/API Key —
// para que a importação possa recomeçar do zero com o aprendizado intacto.
export function ZonaPerigo() {
  const idEntendi = useId()
  const [confirmarAberto, setConfirmarAberto] = useState(false)
  const [entendi, setEntendi] = useState(false)
  const [limpando, setLimpando] = useState(false)

  const handleLimpar = async () => {
    setLimpando(true)
    try {
      const r = await limpezaService.limparTudo()
      // Ações da mesma sessão (Dashboard, Análise, Transações) recarregam ao
      // ouvir este evento — sem precisar de F5.
      window.dispatchEvent(new CustomEvent('transacao-atualizada'))
      toast.success(
        `Todos os dados financeiros foram apagados (${r.transacoes} transações, ` +
          `${r.investimentos} investimentos, ${r.orcamentos} orçamentos e ` +
          `${r.limites} registros de limites). Você já pode importar um extrato do zero.`,
      )
      setConfirmarAberto(false)
      setEntendi(false)
    } catch (err: any) {
      console.error(err)
      toast.error(err?.message || 'Erro ao limpar os dados. Tente novamente.')
    } finally {
      setLimpando(false)
    }
  }

  return (
    <Card className="rounded-2xl border-destructive/40 shadow-sm bg-card">
      <CardHeader>
        <div className="flex items-center gap-2.5">
          <div className="size-9 rounded-xl bg-destructive/10 text-destructive flex items-center justify-center">
            <TriangleAlert className="size-5" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className="text-base font-bold text-destructive">Zona de Perigo</CardTitle>
            <CardDescription className="text-xs">
              Ações destrutivas e irreversíveis sobre os seus dados financeiros
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-foreground">Limpar todos os dados</p>
            <p className="text-xs text-muted-foreground">
              Apaga <strong>transações</strong>, <strong>investimentos</strong>,{' '}
              <strong>orçamentos</strong> e <strong>saldos/limites</strong> salvos na importação.
              Preserva suas contas, as regras de categorização aprendidas pela IA e a API Key. Esta
              ação não pode ser desfeita.
            </p>
          </div>
          <Button
            variant="destructive"
            className="rounded-xl gap-2 shrink-0"
            onClick={() => {
              setEntendi(false)
              setConfirmarAberto(true)
            }}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Limpar todos os dados
          </Button>
        </div>
      </CardContent>

      <AlertDialog
        open={confirmarAberto}
        onOpenChange={(open) => {
          if (!open && !limpando) {
            setConfirmarAberto(false)
            setEntendi(false)
          }
        }}
      >
        <AlertDialogContent className="rounded-2xl max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar todos os dados financeiros?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm">
                <p>
                  Esta ação apaga <strong>permanentemente</strong>, da sua conta:
                </p>
                <ul className="list-disc list-inside space-y-1 text-xs">
                  <li>Todas as transações (inclusive as importadas de extratos)</li>
                  <li>Todos os investimentos registrados</li>
                  <li>Todos os orçamentos mensais</li>
                  <li>Saldos e limites de cartão/cheque especial salvos na importação</li>
                </ul>
                <p className="text-xs">
                  <strong>Não serão apagados:</strong> suas contas cadastradas, as regras de
                  categorização aprendidas pela IA e a configuração de provedor/API Key.
                </p>
                <p className="text-xs font-semibold text-destructive">
                  Não há como desfazer. Depois disso, o Dashboard e a Análise ficarão zerados até
                  você importar um extrato novamente.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="flex items-start gap-2.5">
            <Checkbox
              id={idEntendi}
              checked={entendi}
              onCheckedChange={(v) => setEntendi(v === true)}
              disabled={limpando}
            />
            <Label htmlFor={idEntendi} className="text-xs font-normal leading-snug cursor-pointer">
              Entendi que todos os dados financeiros listados serão apagados permanentemente e que
              esta ação não pode ser desfeita.
            </Label>
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={limpando}>Cancelar</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={handleLimpar}
              disabled={!entendi || limpando}
              aria-disabled={!entendi || limpando}
            >
              {limpando && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {limpando ? 'Apagando…' : 'Apagar tudo agora'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
