import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import {
  Sparkles,
  CreditCard,
  Plus,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  Trash2,
  Loader2,
  ShieldCheck,
} from 'lucide-react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'

import { configuracoesService, contasService } from '@/services/api'
import { Conta } from '@/types/models'
import { ZonaPerigo } from '@/components/Configuracoes/ZonaPerigo'

const configIaSchema = z.object({
  provedor_ia: z.enum(['gemini', 'openai']),
  api_key: z.string().optional(),
})

type ConfigIaFormValues = z.infer<typeof configIaSchema>

const novaContaSchema = z.object({
  nome: z.string().min(2, 'Informe o nome da conta'),
  instituicao: z.enum(['Itaú', 'Nubank', 'Outra']),
  tipo: z.enum(['conta_corrente', 'cartao_credito']),
})

type NovaContaFormValues = z.infer<typeof novaContaSchema>

export default function Configuracoes() {
  const [loadingConfig, setLoadingConfig] = useState(true)
  const [hasExistingKey, setHasExistingKey] = useState(false)
  const [showApiKey, setShowApiKey] = useState(false)

  // Contas
  const [contas, setContas] = useState<Conta[]>([])
  const [loadingContas, setLoadingContas] = useState(true)
  const [modalContaOpen, setModalContaOpen] = useState(false)

  useEffect(() => {
    document.title = 'Configurações | FinPessoal'
    carregarTudo()
  }, [])

  const formIa = useForm<ConfigIaFormValues>({
    resolver: zodResolver(configIaSchema),
    mode: 'onTouched',
    defaultValues: {
      provedor_ia: 'gemini',
      api_key: '',
    },
  })

  const formConta = useForm<NovaContaFormValues>({
    resolver: zodResolver(novaContaSchema),
    mode: 'onTouched',
    defaultValues: {
      nome: '',
      instituicao: 'Nubank',
      tipo: 'conta_corrente',
    },
  })

  const carregarTudo = async () => {
    try {
      setLoadingConfig(true)
      setLoadingContas(true)

      const [configData, contasData] = await Promise.all([
        configuracoesService.carregar(),
        contasService.listar(),
      ])

      formIa.reset({
        provedor_ia: configData.provedor_ia,
        api_key: '',
      })
      setHasExistingKey(configData.has_key)
      setContas(contasData)
    } catch (err: any) {
      console.error(err)
      toast.error('Erro ao carregar configurações')
    } finally {
      setLoadingConfig(false)
      setLoadingContas(false)
    }
  }

  async function onSubmitIa(values: ConfigIaFormValues) {
    try {
      await configuracoesService.salvar(values.provedor_ia, values.api_key)
      toast.success('Configurações de Inteligência Artificial salvas com sucesso!')
      setHasExistingKey(
        Boolean(values.api_key && values.api_key.trim().length > 0) || hasExistingKey,
      )
      formIa.setValue('api_key', '')
    } catch (err: any) {
      console.error(err)
      toast.error(err.message || 'Erro ao salvar chave de API')
    }
  }

  async function onSubmitNovaConta(values: NovaContaFormValues) {
    try {
      await contasService.criar(values)
      toast.success(`Conta "${values.nome}" adicionada com sucesso!`)
      setModalContaOpen(false)
      formConta.reset()
      const novasContas = await contasService.listar()
      setContas(novasContas)
    } catch (err: any) {
      console.error(err)
      toast.error(err.message || 'Erro ao adicionar conta')
    }
  }

  async function handleExcluirConta(id: string, nome: string) {
    try {
      await contasService.excluir(id)
      toast.success(`Conta "${nome}" excluída!`)
      setContas((prev) => prev.filter((c) => c.id !== id))
    } catch (err: any) {
      console.error(err)
      toast.error('Não é possível excluir conta com transações associadas.')
    }
  }

  return (
    <div className="space-y-8 max-w-4xl motion-safe:animate-fade-in">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          Configurações do Sistema
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Gerencie a integração com Inteligência Artificial e suas contas bancárias
        </p>
      </div>

      {/* Seção 1: Inteligência Artificial */}
      <Card className="rounded-2xl border shadow-sm bg-card">
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Sparkles className="size-5" />
            </div>
            <div>
              <CardTitle className="text-base font-bold">
                Provedor de Inteligência Artificial
              </CardTitle>
              <CardDescription className="text-xs">
                Configure a chave da OpenAI ou Google Gemini para leitura de extratos e análise
                financeira
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loadingConfig ? (
            <div className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <Form {...formIa}>
              <form
                noValidate
                onSubmit={(e) =>
                  formIa.formState.isSubmitting
                    ? e.preventDefault()
                    : formIa.handleSubmit(onSubmitIa)(e)
                }
                className="space-y-5"
              >
                {/* Provedor IA: Segmented / Select */}
                <FormField
                  control={formIa.control}
                  name="provedor_ia"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Provedor Selecionado *</FormLabel>
                      <div className="grid grid-cols-2 gap-3 max-w-md">
                        <button
                          type="button"
                          onClick={() => field.onChange('gemini')}
                          className={`p-3 text-xs font-bold rounded-xl border text-center transition-all ${
                            field.value === 'gemini'
                              ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-2 ring-emerald-500/20'
                              : 'border-border text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          Google Gemini (1.5 Flash)
                        </button>
                        <button
                          type="button"
                          onClick={() => field.onChange('openai')}
                          className={`p-3 text-xs font-bold rounded-xl border text-center transition-all ${
                            field.value === 'openai'
                              ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-2 ring-emerald-500/20'
                              : 'border-border text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          OpenAI (GPT-4o mini)
                        </button>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* API Key segura com pgcrypto */}
                <FormField
                  control={formIa.control}
                  name="api_key"
                  render={({ field }) => (
                    <FormItem className="max-w-md">
                      <FormLabel className="flex items-center justify-between">
                        <span>API Key {hasExistingKey && '(Já configurada)'}</span>
                        {hasExistingKey && (
                          <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                            <ShieldCheck className="size-3" /> Criptografada em repouso
                          </span>
                        )}
                      </FormLabel>
                      <FormDescription className="text-[11px]">
                        Sua chave é armazenada com criptografia forte (pgcrypto) e nunca é exibida
                        publicamente.
                      </FormDescription>
                      <div className="relative">
                        <FormControl>
                          <Input
                            type={showApiKey ? 'text' : 'password'}
                            placeholder={
                              hasExistingKey
                                ? '••••••••••••••••••••••••••••••••'
                                : 'Cole sua API Key aqui (ex: AIzaSy... ou sk-...)'
                            }
                            className="pr-10 text-xs font-mono"
                            {...field}
                          />
                        </FormControl>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent text-muted-foreground"
                          aria-label={showApiKey ? 'Ocultar chave' : 'Exibir chave'}
                          aria-pressed={showApiKey}
                          onClick={() => setShowApiKey((p) => !p)}
                        >
                          {showApiKey ? (
                            <EyeOff className="size-4" aria-hidden="true" />
                          ) : (
                            <Eye className="size-4" aria-hidden="true" />
                          )}
                        </Button>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button
                  type="submit"
                  aria-disabled={formIa.formState.isSubmitting}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
                >
                  {formIa.formState.isSubmitting && (
                    <Loader2 className="size-4 animate-spin mr-2" />
                  )}
                  Salvar Configurações de IA
                </Button>
              </form>
            </Form>
          )}
        </CardContent>
      </Card>

      {/* Seção 2: Contas Bancárias Cadastradas */}
      <Card className="rounded-2xl border shadow-sm bg-card">
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <CreditCard className="size-5" />
            </div>
            <div>
              <CardTitle className="text-base font-bold">Contas & Cartões</CardTitle>
              <CardDescription className="text-xs">
                Suas origens financeiras para lançamentos e conciliação bancária
              </CardDescription>
            </div>
          </div>

          <Button
            onClick={() => setModalContaOpen(true)}
            size="sm"
            variant="outline"
            className="rounded-xl gap-1.5 text-xs font-semibold"
          >
            <Plus className="size-3.5" />
            Adicionar Conta
          </Button>
        </CardHeader>

        <CardContent>
          {loadingContas ? (
            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="divide-y rounded-xl border overflow-hidden">
              {contas.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 flex items-center justify-between text-xs bg-card hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="size-8 rounded-lg bg-muted flex items-center justify-center font-bold text-[11px] text-foreground">
                      {c.instituicao.slice(0, 3)}
                    </div>
                    <div>
                      <p className="font-bold text-sm text-foreground">{c.nome}</p>
                      <p className="text-muted-foreground text-[11px]">
                        {c.instituicao} •{' '}
                        {c.tipo === 'cartao_credito' ? 'Cartão de Crédito' : 'Conta Corrente'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="text-[10px]">
                      {c.tipo === 'cartao_credito' ? 'Cartão' : 'Conta Corrente'}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleExcluirConta(c.id, c.nome)}
                      aria-label={`Excluir conta ${c.nome}`}
                      className="size-7 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Adicionar Nova Conta */}
      <Dialog open={modalContaOpen} onOpenChange={setModalContaOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Adicionar Nova Conta / Cartão</DialogTitle>
            <DialogDescription>
              Cadastre outra conta bancária ou cartão para registrar transações.
            </DialogDescription>
          </DialogHeader>

          <Form {...formConta}>
            <form
              noValidate
              onSubmit={(e) =>
                formConta.formState.isSubmitting
                  ? e.preventDefault()
                  : formConta.handleSubmit(onSubmitNovaConta)(e)
              }
              className="space-y-4"
            >
              <FormField
                control={formConta.control}
                name="nome"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nome da Conta *</FormLabel>
                    <FormControl>
                      <Input placeholder="Ex: Inter Conta Corrente, C6 Cartão" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={formConta.control}
                  name="instituicao"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Instituição *</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger ref={field.ref}>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Nubank">Nubank</SelectItem>
                          <SelectItem value="Itaú">Itaú</SelectItem>
                          <SelectItem value="Outra">Outra</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={formConta.control}
                  name="tipo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo *</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger ref={field.ref}>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="conta_corrente">Conta Corrente</SelectItem>
                          <SelectItem value="cartao_credito">Cartão de Crédito</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={() => setModalContaOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  aria-disabled={formConta.formState.isSubmitting}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {formConta.formState.isSubmitting && (
                    <Loader2 className="size-4 animate-spin mr-2" />
                  )}
                  Salvar Conta
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Seção 3: Zona de Perigo — limpeza total dos dados */}
      <ZonaPerigo />
    </div>
  )
}
