import { useState, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import {
  Upload,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Loader2,
  RefreshCw,
} from 'lucide-react'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import {
  CATEGORIAS_LISTA,
  Conta,
  RegraCategorizacao,
  Transacao,
  Investimento,
} from '@/types/models'
import {
  contasService,
  regrasService,
  transacoesService,
  aiService,
  limitesService,
  investimentosService,
} from '@/services/api'
import { formatMoeda } from '@/lib/format'
import ModalResumoSaldosLimites, {
  encontrarInvestimentoCorrespondente,
} from './ModalResumoSaldosLimites'
import type { SaldosLimitesExtrato } from '@/types/models'

interface ItemPrevisao {
  idTemp: string
  data: string
  descricao: string
  valor: number
  tipo: 'receita' | 'despesa'
  categoria: string
  selecionado: boolean
  duplicidadeProvavel: boolean
  motivoAlerta?: string
  categoriaOriginal: string
}

interface ModalImportarExtratoProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSucesso: () => void
}

export function ModalImportarExtrato({ open, onOpenChange, onSucesso }: ModalImportarExtratoProps) {
  const [banco, setBanco] = useState<'Itaú' | 'Nubank'>('Nubank')
  const [tipoDocumento, setTipoDocumento] = useState<'conta_corrente' | 'cartao_credito'>(
    'conta_corrente',
  )
  const [contaDestinoId, setContaDestinoId] = useState<string>('')
  const [contas, setContas] = useState<Conta[]>([])
  const [regras, setRegras] = useState<RegraCategorizacao[]>([])
  const [transacoesExistentes, setTransacoesExistentes] = useState<Transacao[]>([])

  const [arquivo, setArquivo] = useState<File | null>(null)
  const [etapa, setEtapa] = useState<'upload' | 'analisando' | 'preview'>('upload')
  const [itensPreview, setItensPreview] = useState<ItemPrevisao[]>([])
  const [importando, setImportando] = useState(false)

  // Posição consolidada e limites detectados (NUNCA viram lançamentos)
  const [saldosLimites, setSaldosLimites] = useState<SaldosLimitesExtrato>({
    posicao_consolidada: null,
    limites: [],
  })
  const [salvarSaldosLimites, setSalvarSaldosLimites] = useState(true)
  const [aplicarAplicacoes, setAplicarAplicacoes] = useState<Record<number, boolean>>({})
  const [investimentos, setInvestimentos] = useState<Investimento[]>([])

  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setEtapa('upload')
      setArquivo(null)
      setItensPreview([])
      setSaldosLimites({ posicao_consolidada: null, limites: [] })
      setSalvarSaldosLimites(true)
      setAplicarAplicacoes({})

      Promise.all([
        contasService.listar(),
        regrasService.listar(),
        transacoesService.listar(),
        investimentosService.listar(),
      ])
        .then(([contasData, regrasData, transData, invData]) => {
          setContas(contasData)
          setRegras(regrasData)
          setTransacoesExistentes(transData)
          setInvestimentos(invData)

          // Tentar associar conta destino por banco e tipo
          const contaMatch = contasData.find(
            (c) => c.instituicao === banco && c.tipo === tipoDocumento,
          )
          if (contaMatch) {
            setContaDestinoId(contaMatch.id)
          } else if (contasData.length > 0) {
            setContaDestinoId(contasData[0].id)
          }
        })
        .catch(console.error)
    }
  }, [open, banco, tipoDocumento])

  // Regras estritas de limpeza automática da PRD:
  // 1. Ignorar/remover: "SALDO ANTERIOR", "SALDO FINAL", "SDO CTA/APL", "REND PAGO APLIC AUT"
  // 2. Desmarcar por padrão: "PAGAMENTO DE FATURA", "PAGAMENTO RECEBIDO", "MESMA TITULARIDADE"
  const ehLinhaIgnorada = (desc: string) => {
    const up = desc.toUpperCase()
    return (
      up.includes('SALDO ANTERIOR') ||
      up.includes('SALDO FINAL') ||
      up.includes('SDO CTA/APL') ||
      up.includes('REND PAGO APLIC AUT')
    )
  }

  const ehLinhaDesmarcadaPadrao = (desc: string) => {
    const up = desc.toUpperCase()
    return (
      up.includes('PAGAMENTO DE FATURA') ||
      up.includes('PAGAMENTO RECEBIDO') ||
      up.includes('MESMA TITULARIDADE')
    )
  }

  const extrairTextoPdf = async (file: File): Promise<string> => {
    const arrayBuffer = await file.arrayBuffer()

    // Se pdfjsLib estiver disponível no objeto window
    try {
      const pdfjsLib = (window as any).pdfjsLib
      if (pdfjsLib?.getDocument) {
        const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer })
        const pdf = await loadingTask.promise
        let textoCompleto = ''

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
          const page = await pdf.getPage(pageNum)
          const content = await page.getTextContent()
          const strings = content.items.map((item: any) => item.str)
          textoCompleto += strings.join(' ') + '\n'
        }
        return textoCompleto
      }
    } catch (e) {
      console.warn('Fallback para leitura de texto bruto do PDF:', e)
    }

    // Fallback robusto: decodificação de fluxos e strings legíveis do PDF
    const decoder = new TextDecoder('latin1')
    const raw = decoder.decode(arrayBuffer)
    const textMatches = raw.match(/\(([^()]{2,})\)/g) || []
    if (textMatches.length > 0) {
      const cleanTexts = textMatches.map((m) => m.slice(1, -1).trim()).filter(Boolean)
      return cleanTexts.join(' ')
    }

    const matches = raw.match(/[a-zA-Z0-9À-ÿ\s.,/\-:+*]{4,}/g) || []
    return matches.join(' ')
  }

  const extrairTextoCsv = async (file: File): Promise<string> => {
    return await file.text()
  }

  const handleIniciarAnalise = async () => {
    if (!arquivo) {
      toast.error('Selecione um arquivo PDF ou CSV para continuar.')
      return
    }

    try {
      setEtapa('analisando')

      let textoExtrato = ''
      if (arquivo.name.toLowerCase().endsWith('.pdf')) {
        textoExtrato = await extrairTextoPdf(arquivo)
      } else {
        textoExtrato = await extrairTextoCsv(arquivo)
      }

      if (!textoExtrato || textoExtrato.trim().length === 0) {
        throw new Error('Não foi possível ler o conteúdo do arquivo.')
      }

      // Envia à edge function analisar-extrato
      const res = await aiService.analisarExtrato({
        texto: textoExtrato,
        banco,
        tipo_documento: tipoDocumento,
      })

      const lancamentosIA: any[] = res.lancamentos || []

      // Processa com regras de limpeza, aprendizado de categorização e duplicidade
      const itensProntos: ItemPrevisao[] = []

      lancamentosIA.forEach((item, index) => {
        const descOriginal = String(item.descricao || '').trim()
        if (ehLinhaIgnorada(descOriginal)) {
          return // ignora completamente
        }

        // Aplica regras pré-salvas se houver correspondência exata ou parcial
        const regraEncontrada = regras.find((r) =>
          descOriginal.toLowerCase().includes(r.descricao.toLowerCase()),
        )

        const categoriaFinal = regraEncontrada
          ? regraEncontrada.categoria
          : item.categoria || 'Outros'

        // Checar duplicidade (mesma data + mesmo valor)
        const valorNum = Math.abs(Number(item.valor || 0))
        const dataIso = String(item.data || '').trim()

        const ehDuplicado = transacoesExistentes.some(
          (t) => t.data === dataIso && Math.abs(Number(t.valor)) === valorNum,
        )

        const desmarcadoPadrao = ehLinhaDesmarcadaPadrao(descOriginal)

        itensProntos.push({
          idTemp: `temp_${index}_${Date.now()}`,
          data: dataIso || new Date().toISOString().split('T')[0],
          descricao: descOriginal,
          valor: valorNum,
          tipo: item.tipo === 'receita' ? 'receita' : 'despesa',
          categoria: categoriaFinal,
          categoriaOriginal: categoriaFinal,
          selecionado: !desmarcadoPadrao && !ehDuplicado,
          duplicidadeProvavel: ehDuplicado,
          motivoAlerta: ehDuplicado
            ? 'Possível duplicidade: já existe lançamento com mesma data e valor no sistema'
            : desmarcadoPadrao
              ? 'Transferência própria / pagamento de fatura: desmarcado por padrão para evitar duplicidade'
              : undefined,
        })
      })

      setItensPreview(itensProntos)

      // Saldo consolidado e limites vêm em seções separadas — NUNCA viram lançamentos
      const posicao = res.posicao_consolidada || null
      const limitesDetectados = Array.isArray(res.limites) ? res.limites : []
      setSaldosLimites({ posicao_consolidada: posicao, limites: limitesDetectados })

      // Sugestão de atualização de Valor Atual em Investimentos (confirmação explícita por item)
      const aplicarInicial: Record<number, boolean> = {}
      posicao?.aplicacoes?.forEach((_, i) => {
        aplicarInicial[i] = true
      })
      setAplicarAplicacoes(aplicarInicial)

      setEtapa('preview')
      const nExtras = (posicao ? 1 : 0) + limitesDetectados.length
      toast.success(
        `${itensProntos.length} lançamentos encontrados pela IA!` +
          (nExtras > 0 ? ` (${nExtras} dados de posição/limite detectados separadamente)` : ''),
      )
    } catch (err: any) {
      console.error(err)
      toast.error(err.message || 'Erro ao analisar extrato com IA')
      setEtapa('upload')
    }
  }

  const haDadosSaldosLimites =
    !!saldosLimites.posicao_consolidada || saldosLimites.limites.length > 0

  const handleToggleAplicarAplicacao = (index: number, checked: boolean) => {
    setAplicarAplicacoes((prev) => ({ ...prev, [index]: checked }))
  }

  const handleToggleItem = (idTemp: string) => {
    setItensPreview((prev) =>
      prev.map((item) =>
        item.idTemp === idTemp ? { ...item, selecionado: !item.selecionado } : item,
      ),
    )
  }

  const handleUpdateItemField = (idTemp: string, field: keyof ItemPrevisao, value: any) => {
    setItensPreview((prev) =>
      prev.map((item) => (item.idTemp === idTemp ? { ...item, [field]: value } : item)),
    )
  }

  const handleConfirmarImportacao = async () => {
    const selecionados = itensPreview.filter((item) => item.selecionado)

    const haAplicacoesConfirmadas =
      saldosLimites.posicao_consolidada?.aplicacoes?.some((_, i) => aplicarAplicacoes[i]) ?? false

    if (
      selecionados.length === 0 &&
      !(
        salvarSaldosLimites &&
        (saldosLimites.posicao_consolidada ||
          saldosLimites.limites.length > 0 ||
          haAplicacoesConfirmadas)
      )
    ) {
      toast.error('Selecione pelo menos um lançamento ou confirme saldos/limites para importar.')
      return
    }

    try {
      setImportando(true)

      // 1. Salvar aprendizado de categorização se usuário corrigiu
      for (const item of selecionados) {
        if (item.categoria !== item.categoriaOriginal && item.descricao.trim()) {
          await regrasService.salvarRegra(item.descricao.trim(), item.categoria)
        }
      }

      // 2. Inserir transações no Supabase
      const payload = selecionados.map((item) => ({
        conta_id: contaDestinoId || null,
        data: item.data,
        descricao: item.descricao,
        valor: item.valor,
        tipo: item.tipo,
        categoria: item.categoria,
        status: 'pago' as const,
        origem: 'importacao' as const,
        parcela_atual: null,
        parcela_total: null,
      }))

      const totalGravado = selecionados.length > 0 ? await transacoesService.criarLote(payload) : 0

      // 2. Saldo Real no Banco → contas.saldo_real (alimenta o Dashboard)
      let nSaldos = 0
      if (salvarSaldosLimites && saldosLimites.posicao_consolidada && contaDestinoId) {
        try {
          await contasService.atualizarSaldoReal(
            contaDestinoId,
            saldosLimites.posicao_consolidada.saldo_conta_corrente,
          )
          nSaldos = 1
        } catch (e) {
          console.error('Erro ao salvar saldo real da conta:', e)
        }
      }

      // 3. Limites de crédito → tabela limites_credito (upsert por user_id + produto)
      let nLimites = 0
      if (salvarSaldosLimites && saldosLimites.limites.length > 0) {
        try {
          nLimites = await limitesService.salvarLimites(saldosLimites.limites)
        } catch (e) {
          console.error('Erro ao salvar limites de crédito:', e)
        }
      }

      // 4. Aplicações → Valor Atual em Investimentos (somente as confirmadas pelo usuário)
      let nAplicacoes = 0
      if (salvarSaldosLimites && saldosLimites.posicao_consolidada?.aplicacoes?.length) {
        const updates = saldosLimites.posicao_consolidada.aplicacoes
          .map((a, i) => ({ a, i }))
          .filter(({ i }) => aplicarAplicacoes[i])
          .map(({ a }) => {
            const inv = encontrarInvestimentoCorrespondente(a.nome, investimentos)
            return inv ? investimentosService.atualizar(inv.id, { valor_atual: a.valor }) : null
          })
          .filter(Boolean) as Promise<Investimento>[]

        nAplicacoes = (await Promise.allSettled(updates)).filter(
          (r) => r.status === 'fulfilled',
        ).length
      }

      const partes: string[] = []
      if (totalGravado > 0) partes.push(`${totalGravado} lançamentos`)
      if (nSaldos) partes.push('saldo real no banco')
      if (nLimites) partes.push(`${nLimites} limites de crédito`)
      if (nAplicacoes) partes.push(`${nAplicacoes} investimentos atualizados`)
      toast.success(
        partes.length > 0
          ? `Importação concluída: ${partes.join(', ')}.`
          : 'Nada a gravar — verifique as seleções.',
      )
      onSucesso()
      onOpenChange(false)
    } catch (err: any) {
      console.error(err)
      toast.error(err.message || 'Erro ao salvar lançamentos importados')
    } finally {
      setImportando(false)
    }
  }

  const totalSelecionado = itensPreview
    .filter((i) => i.selecionado)
    .reduce((acc, i) => acc + (i.tipo === 'receita' ? i.valor : -i.valor), 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-5 text-emerald-500" />
            Importar Extrato Bancário Inteligente
          </DialogTitle>
          <DialogDescription>
            Envie extratos em PDF ou CSV de Itaú ou Nubank. A IA estruturará cada lançamento,
            limpará descrições e identificará categorias automaticamente.
          </DialogDescription>
        </DialogHeader>

        {etapa === 'upload' && (
          <div className="space-y-5 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="banco-select">Instituição Financeira</Label>
                <Select value={banco} onValueChange={(val: any) => setBanco(val)}>
                  <SelectTrigger id="banco-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Nubank">Nubank</SelectItem>
                    <SelectItem value="Itaú">Itaú</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tipo-doc">Tipo de Documento</Label>
                <Select value={tipoDocumento} onValueChange={(val: any) => setTipoDocumento(val)}>
                  <SelectTrigger id="tipo-doc">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="conta_corrente">Conta Corrente</SelectItem>
                    <SelectItem value="cartao_credito">Fatura / Cartão de Crédito</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="conta-dest">Vincular à Conta</Label>
                <Select value={contaDestinoId} onValueChange={setContaDestinoId}>
                  <SelectTrigger id="conta-dest">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {contas.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Dropzone de Arquivo */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full border-2 border-dashed border-border hover:border-emerald-500 rounded-2xl p-8 text-center cursor-pointer bg-muted/20 hover:bg-emerald-500/5 transition-all flex flex-col items-center justify-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              aria-label="Selecionar arquivo de extrato em PDF ou CSV"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.csv"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    setArquivo(e.target.files[0])
                  }
                }}
              />
              <div className="size-14 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                <Upload className="size-7" />
              </div>
              {arquivo ? (
                <div className="flex items-center gap-2 text-foreground font-semibold">
                  <FileText className="size-5 text-emerald-500" />
                  <span>{arquivo.name}</span>
                  <Badge variant="outline" className="text-xs">
                    {(arquivo.size / 1024).toFixed(0)} KB
                  </Badge>
                </div>
              ) : (
                <div>
                  <p className="font-semibold text-foreground text-sm">
                    Clique para selecionar o arquivo PDF ou CSV
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Suporta extratos oficiais e faturas de cartão do Itaú e Nubank
                  </p>
                </div>
              )}
            </button>

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button
                onClick={handleIniciarAnalise}
                disabled={!arquivo}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 font-semibold"
              >
                <Sparkles className="size-4" />
                Analisar com IA
              </Button>
            </DialogFooter>
          </div>
        )}

        {etapa === 'analisando' && (
          <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
            <Loader2 className="size-12 animate-spin text-emerald-500" />
            <div className="space-y-1">
              <p className="font-bold text-lg text-foreground">
                Analisando extrato com Inteligência Artificial…
              </p>
              <p className="text-xs text-muted-foreground max-w-sm">
                Limpando prefixos bancários, identificando parcelas e categorizando lançamentos
                segundo o padrão FinPessoal.
              </p>
            </div>
          </div>
        )}

        {etapa === 'preview' && (
          <div className="space-y-4">
            {/* Card resumo: Saldo Consolidado e Limites detectados (antes de gravar) */}
            <ModalResumoSaldosLimites
              dados={saldosLimites}
              salvarSaldosLimites={salvarSaldosLimites}
              onToggleSalvar={setSalvarSaldosLimites}
              investimentos={investimentos}
              aplicarAplicacoes={aplicarAplicacoes}
              onToggleAplicar={handleToggleAplicarAplicacao}
            />

            {/* Barra de Resumo */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 rounded-xl bg-muted/40 text-xs">
              <div className="flex items-center gap-4">
                <span>
                  Lançamentos encontrados: <strong>{itensPreview.length}</strong>
                </span>
                <span>
                  Selecionados: <strong>{itensPreview.filter((i) => i.selecionado).length}</strong>
                </span>
              </div>
              <div>
                Impacto líquido estimado:{' '}
                <strong className={totalSelecionado >= 0 ? 'text-emerald-600' : 'text-rose-500'}>
                  {formatMoeda(totalSelecionado)}
                </strong>
              </div>
            </div>

            {/* Tabela de Lançamentos Extraídos */}
            <div className="border rounded-xl overflow-x-auto max-h-[50vh]">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/60 sticky top-0 z-10 text-muted-foreground font-semibold uppercase tracking-wider border-b">
                  <tr>
                    <th className="p-2.5 w-10 text-center">
                      <Checkbox
                        checked={
                          itensPreview.length > 0 && itensPreview.every((i) => i.selecionado)
                        }
                        onCheckedChange={(checked) => {
                          setItensPreview((prev) =>
                            prev.map((i) => ({ ...i, selecionado: !!checked })),
                          )
                        }}
                        aria-label="Selecionar todos"
                      />
                    </th>
                    <th className="p-2.5 w-28">Data</th>
                    <th className="p-2.5">Descrição Limpa</th>
                    <th className="p-2.5 w-36">Categoria</th>
                    <th className="p-2.5 w-24">Tipo</th>
                    <th className="p-2.5 w-28 text-right">Valor (R$)</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {itensPreview.map((item) => (
                    <tr
                      key={item.idTemp}
                      className={`transition-colors ${
                        item.duplicidadeProvavel
                          ? 'bg-amber-500/10 dark:bg-amber-500/20'
                          : !item.selecionado
                            ? 'opacity-60 bg-muted/20'
                            : 'hover:bg-muted/30'
                      }`}
                    >
                      <td className="p-2.5 text-center">
                        <Checkbox
                          checked={item.selecionado}
                          onCheckedChange={() => handleToggleItem(item.idTemp)}
                          aria-label={`Selecionar ${item.descricao}`}
                        />
                      </td>

                      <td className="p-2">
                        <Input
                          type="date"
                          value={item.data}
                          onChange={(e) =>
                            handleUpdateItemField(item.idTemp, 'data', e.target.value)
                          }
                          className="h-8 text-xs px-2"
                        />
                      </td>

                      <td className="p-2">
                        <div className="space-y-1">
                          <Input
                            type="text"
                            value={item.descricao}
                            onChange={(e) =>
                              handleUpdateItemField(item.idTemp, 'descricao', e.target.value)
                            }
                            className="h-8 text-xs px-2 font-medium"
                          />
                          {item.motivoAlerta && (
                            <div className="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                              <AlertTriangle className="size-3 shrink-0" />
                              <span>{item.motivoAlerta}</span>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="p-2">
                        <Select
                          value={item.categoria}
                          onValueChange={(val) =>
                            handleUpdateItemField(item.idTemp, 'categoria', val)
                          }
                        >
                          <SelectTrigger
                            className="h-8 text-xs"
                            aria-label={`Categoria de ${item.descricao}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {CATEGORIAS_LISTA.map((c) => (
                              <SelectItem key={c} value={c}>
                                {c}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>

                      <td className="p-2">
                        <Select
                          value={item.tipo}
                          onValueChange={(val: any) =>
                            handleUpdateItemField(item.idTemp, 'tipo', val)
                          }
                        >
                          <SelectTrigger
                            className="h-8 text-xs"
                            aria-label={`Tipo de ${item.descricao}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="despesa">Despesa</SelectItem>
                            <SelectItem value="receita">Receita</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>

                      <td className="p-2 text-right">
                        <Input
                          type="number"
                          step="0.01"
                          value={item.valor}
                          onChange={(e) =>
                            handleUpdateItemField(
                              item.idTemp,
                              'valor',
                              parseFloat(e.target.value) || 0,
                            )
                          }
                          className="h-8 text-xs text-right font-semibold"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <DialogFooter className="flex items-center justify-between gap-2 pt-2">
              <Button variant="outline" onClick={() => setEtapa('upload')} disabled={importando}>
                Voltar
              </Button>
              <Button
                onClick={handleConfirmarImportacao}
                disabled={
                  importando ||
                  (itensPreview.filter((i) => i.selecionado).length === 0 && !haDadosSaldosLimites)
                }
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-2"
              >
                {importando && <Loader2 className="size-4 animate-spin" />}
                Confirmar Importação ({itensPreview.filter((i) => i.selecionado).length})
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
