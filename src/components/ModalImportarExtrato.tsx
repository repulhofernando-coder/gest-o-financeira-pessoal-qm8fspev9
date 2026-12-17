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
  X,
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
import {
  ehExcel,
  ehPdf,
  arquivoParaBase64,
  extrairTextoPdf,
  lerExcelParaTexto,
} from '@/lib/leitura-extrato'
import ModalResumoSaldosLimites, {
  encontrarInvestimentoCorrespondente,
} from './ModalResumoSaldosLimites'

// PDF acima deste tamanho (em bytes) não pode ser analisado: o Base64 estoura o
// limite de memória do runtime de Edge Functions do Supabase (256 MB).
const TAMANHO_MAXIMO_PDF_BYTES = 4 * 1024 * 1024
const formatarTamanhoMB = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1).replace('.', ',')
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
  // Mensagem detalhada de erro (leitura do arquivo ou resposta da IA), exibida em banner vermelho
  const [erroDetalhado, setErroDetalhado] = useState<string | null>(null)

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
      setErroDetalhado(null)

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
          } else {
            // Correção raiz (contas duplicadas / saldo gravado na conta errada):
            // REUSAR a conta existente do par (instituição, tipo) e, só quando
            // não existir, criar a conta certa. Nunca cair na primeira conta da
            // lista — podia ser de outro banco, e era assim que lançamentos e
            // saldo_real do extrato iam parar em uma conta sem transações.
            const nomeConta =
              tipoDocumento === 'cartao_credito' ? `${banco} Cartão` : `${banco} Conta`
            contasService
              .buscarOuCriar({ nome: nomeConta, instituicao: banco, tipo: tipoDocumento })
              .then((conta) => {
                setContas((prev) => (prev.some((c) => c.id === conta.id) ? prev : [...prev, conta]))
                setContaDestinoId(conta.id)
              })
              .catch(console.error)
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

  const handleIniciarAnalise = async () => {
    if (!arquivo) {
      toast.error('Selecione um arquivo PDF, CSV ou Excel para continuar.')
      return
    }

    try {
      setErroDetalhado(null)
      setEtapa('analisando')

      // Limite de tamanho: PDF grande demais derruba a edge function por memória.
      // Bloqueia ANTES de ler/ converter o arquivo, com aviso claro no banner.
      if (ehPdf(arquivo) && arquivo.size > TAMANHO_MAXIMO_PDF_BYTES) {
        throw new Error(
          `Este PDF tem ${formatarTamanhoMB(arquivo.size)} MB e excede o limite de ` +
            `${formatarTamanhoMB(TAMANHO_MAXIMO_PDF_BYTES)} MB para análise inteligente. ` +
            'Gere um extrato menor (menos meses ou páginas) ou envie os dados em CSV ou Excel.',
        )
      }

      let textoExtrato = ''
      let pdfBase64: string | undefined
      try {
        if (ehPdf(arquivo)) {
          // PDF vai em Base64 (inlineData no Gemini); o texto extraído serve de apoio ao provedor OpenAI
          pdfBase64 = await arquivoParaBase64(arquivo)
          textoExtrato = await extrairTextoPdf(arquivo)
        } else if (ehExcel(arquivo)) {
          // Excel: todas as abas, somente linhas preenchidas, em texto tabular
          textoExtrato = await lerExcelParaTexto(arquivo)
          if (textoExtrato.trim().length === 0) {
            throw new Error('A planilha não contém linhas preenchidas em nenhuma aba.')
          }
        } else {
          textoExtrato = await arquivo.text()
        }
      } catch (errLeitura: any) {
        throw new Error(
          `Falha ao ler o arquivo "${arquivo.name}": ${errLeitura?.message || 'erro desconhecido'}`,
        )
      }

      if (!pdfBase64 && textoExtrato.trim().length === 0) {
        throw new Error('Não foi possível ler o conteúdo do arquivo.')
      }

      // Envia à edge function analisar-extrato
      const res = await aiService.analisarExtrato({
        texto: textoExtrato,
        banco,
        tipo_documento: tipoDocumento,
        pdf_base64: pdfBase64,
      })

      const lancamentosIA: any[] = res.lancamentos || []

      // Defesa contra "leitura vazia": a IA só pode concluir com sucesso se houver
      // conteúdo identificado (lançamentos OU saldos/limites). Resposta vazia ou
      // ilegível mostra banner vermelho em vez de pré-visualização vazia.
      const posicaoIA = res.posicao_consolidada || null
      const limitesIA = Array.isArray(res.limites) ? res.limites : []
      const leuConteudo =
        lancamentosIA.length > 0 ||
        (posicaoIA &&
          posicaoIA.saldo_conta_corrente !== null &&
          posicaoIA.saldo_conta_corrente !== undefined) ||
        (posicaoIA?.aplicacoes?.length ?? 0) > 0 ||
        limitesIA.length > 0

      if (!leuConteudo) {
        const base = pdfBase64
          ? 'Não foi possível ler o conteúdo do PDF: nenhuma transação, saldo ou limite foi identificado. ' +
            'Verifique se o arquivo é um extrato válido e legível, ou envie os dados em CSV ou Excel.'
          : 'Não foi possível ler o conteúdo do arquivo: nenhuma transação, saldo ou limite foi identificado. ' +
            'Verifique se a planilha/CSV contém o extrato (lançamentos com data, descrição e valor).'
        // Diagnóstico da edge function (por que a IA devolveu seções vazias —
        // ex.: resposta truncada, com trecho bruto) entra junto no banner.
        throw new Error(
          res.diagnostico_ia ? `${base} Diagnóstico da IA: ${res.diagnostico_ia}` : base,
        )
      }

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
      setSaldosLimites({ posicao_consolidada: posicaoIA, limites: limitesIA })

      // Sugestão de atualização de Valor Atual em Investimentos (confirmação explícita por item)
      const aplicarInicial: Record<number, boolean> = {}
      posicaoIA?.aplicacoes?.forEach((_, i) => {
        aplicarInicial[i] = true
      })
      setAplicarAplicacoes(aplicarInicial)

      setEtapa('preview')
      const nExtras = (posicaoIA ? 1 : 0) + limitesIA.length
      toast.success(
        `${itensProntos.length} lançamentos encontrados pela IA!` +
          (nExtras > 0 ? ` (${nExtras} dados de posição/limite detectados separadamente)` : ''),
      )
    } catch (err: any) {
      console.error(err)
      const mensagem = err?.message || 'Erro ao analisar extrato com IA'
      toast.error(mensagem)
      setErroDetalhado(mensagem)
      setEtapa('upload')
    }
  }

  const haDadosSaldosLimites =
    !!saldosLimites.posicao_consolidada || saldosLimites.limites.length > 0

  const handleToggleAplicarAplicacao = (index: number, checked: boolean) => {
    setAplicarAplicacoes((prev) => ({ ...prev, [index]: checked }))
  }

  // Re-resolve a conta destino quando o usuário troca banco/tipo: reusa a conta
  // existente do par (instituição, tipo) e só cria quando não existe — nunca
  // aponta lançamentos/saldo para a conta de outro banco.
  const trocarContaDestino = (novoBanco: string, novoTipo: string) => {
    const contaMatch = contas.find((c) => c.instituicao === novoBanco && c.tipo === novoTipo)
    if (contaMatch) {
      setContaDestinoId(contaMatch.id)
      return
    }
    const nomeConta = novoTipo === 'cartao_credito' ? `${novoBanco} Cartão` : `${novoBanco} Conta`
    contasService
      .buscarOuCriar({ nome: nomeConta, instituicao: novoBanco, tipo: novoTipo })
      .then((conta) => {
        setContas((prev) => (prev.some((c) => c.id === conta.id) ? prev : [...prev, conta]))
        setContaDestinoId(conta.id)
      })
      .catch((e) => console.error('Erro ao reusar/criar conta destino:', e))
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
            Envie extratos em PDF, CSV ou Excel (.xls, .xlsx) de Itaú ou Nubank. A IA estruturará
            cada lançamento, limpará descrições e identificará categorias automaticamente.
          </DialogDescription>
        </DialogHeader>

        {etapa === 'upload' && (
          <div className="space-y-5 py-2">
            {erroDetalhado && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300"
              >
                <AlertTriangle className="size-5 shrink-0 mt-0.5" />
                <p className="flex-1 whitespace-pre-wrap break-words font-medium">
                  {erroDetalhado}
                </p>
                <button
                  type="button"
                  onClick={() => setErroDetalhado(null)}
                  aria-label="Fechar mensagem de erro"
                  className="shrink-0 rounded-md p-1 hover:bg-red-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  <X className="size-4" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="banco-select">Instituição Financeira</Label>
                <Select
                  value={banco}
                  onValueChange={(val: any) => {
                    setBanco(val)
                    trocarContaDestino(val, tipoDocumento)
                  }}
                >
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
                <Select
                  value={tipoDocumento}
                  onValueChange={(val: any) => {
                    setTipoDocumento(val)
                    trocarContaDestino(banco, val)
                  }}
                >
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
              aria-label="Selecionar arquivo de extrato em PDF, CSV ou Excel"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.csv,.xls,.xlsx"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    setArquivo(e.target.files[0])
                    setErroDetalhado(null)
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
                    Clique para selecionar o arquivo PDF, CSV ou Excel (.xls, .xlsx)
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Suporta extratos oficiais, planilhas Excel e faturas de cartão do Itaú e Nubank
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
