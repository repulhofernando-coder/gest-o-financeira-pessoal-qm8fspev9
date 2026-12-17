import { useState, useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CATEGORIAS_LISTA, Categoria, Conta, Transacao } from '@/types/models'
import { transacoesService, contasService, categoriasService } from '@/services/api'

const transacaoSchema = z.object({
  descricao: z.string().min(2, 'Informe a descrição do lançamento'),
  valor: z.string().refine((val) => {
    const num = parseFloat(val.replace(',', '.'))
    return !isNaN(num) && num > 0
  }, 'Informe um valor positivo válido'),
  tipo: z.enum(['receita', 'despesa']),
  data: z.string().min(10, 'Informe uma data válida'),
  categoria: z.string().min(1, 'Selecione uma categoria'),
  conta_id: z.string().min(1, 'Selecione uma conta'),
  status: z.enum(['pago', 'pendente']),
  parcela_atual: z.string().optional(),
  parcela_total: z.string().optional(),
})

type TransacaoFormValues = z.infer<typeof transacaoSchema>

interface ModalTransacaoProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  transacaoParaEditar?: Transacao | null
  onSucesso?: () => void
}

export function ModalTransacao({
  open,
  onOpenChange,
  transacaoParaEditar,
  onSucesso,
}: ModalTransacaoProps) {
  const [contas, setContas] = useState<Conta[]>([])
  const [loadingContas, setLoadingContas] = useState(false)
  const [categorias, setCategorias] = useState<Categoria[]>([])

  const form = useForm<TransacaoFormValues>({
    resolver: zodResolver(transacaoSchema),
    mode: 'onTouched',
    defaultValues: {
      descricao: '',
      valor: '',
      tipo: 'despesa',
      data: new Date().toISOString().split('T')[0],
      categoria: 'Alimentação',
      conta_id: '',
      status: 'pago',
      parcela_atual: '',
      parcela_total: '',
    },
  })

  const { isSubmitting } = form.formState

  useEffect(() => {
    if (open) {
      setLoadingContas(true)
      contasService
        .listar()
        .then((res) => {
          setContas(res)
          if (!transacaoParaEditar && res.length > 0 && !form.getValues('conta_id')) {
            form.setValue('conta_id', res[0].id)
          }
        })
        .catch((err) => console.error(err))
        .finally(() => setLoadingContas(false))
    }
  }, [open, transacaoParaEditar, form])

  // Categorias do catálogo do usuário (tela /categorias): recarregadas a cada
  // abertura do modal para pegar categorias criadas em outra tela sem F5.
  // Sem catálogo, o dropdown cai na lista fixa CATEGORIAS_LISTA (fallback).
  useEffect(() => {
    if (open) {
      categoriasService
        .listar()
        .then((lista) => {
          setCategorias(lista)
          // Nova transação: se o valor padrão fixo não existe no catálogo do
          // usuário, assume a primeira categoria cadastrada.
          if (!transacaoParaEditar && lista.length > 0) {
            const atual = form.getValues('categoria')
            const existe = lista.some((c) => c.nome.toLowerCase() === (atual || '').toLowerCase())
            if (!existe) form.setValue('categoria', lista[0].nome)
          }
        })
        .catch((err) => console.error('Erro ao carregar categorias:', err))
    }
  }, [open, transacaoParaEditar, form])

  // Opções do dropdown: catálogo do usuário (ou lista fixa como fallback) e,
  // ao editar, a categoria atual da transação mesmo que não esteja no
  // catálogo (texto legado anterior à tela /categorias).
  const opcoesCategoria = useMemo(() => {
    const nomes = categorias.length > 0 ? categorias.map((c) => c.nome) : CATEGORIAS_LISTA
    const atual = transacaoParaEditar?.categoria
    if (atual && !nomes.some((n) => n.toLowerCase() === atual.toLowerCase())) {
      return [atual, ...nomes]
    }
    return nomes
  }, [categorias, transacaoParaEditar])

  useEffect(() => {
    if (transacaoParaEditar) {
      form.reset({
        descricao: transacaoParaEditar.descricao,
        valor: String(transacaoParaEditar.valor),
        tipo: transacaoParaEditar.tipo,
        data: transacaoParaEditar.data,
        categoria: transacaoParaEditar.categoria,
        conta_id: transacaoParaEditar.conta_id || '',
        status: transacaoParaEditar.status,
        parcela_atual: transacaoParaEditar.parcela_atual
          ? String(transacaoParaEditar.parcela_atual)
          : '',
        parcela_total: transacaoParaEditar.parcela_total
          ? String(transacaoParaEditar.parcela_total)
          : '',
      })
    } else {
      form.reset({
        descricao: '',
        valor: '',
        tipo: 'despesa',
        data: new Date().toISOString().split('T')[0],
        categoria: 'Alimentação',
        conta_id: contas[0]?.id || '',
        status: 'pago',
        parcela_atual: '',
        parcela_total: '',
      })
    }
  }, [transacaoParaEditar, open])

  async function onSubmit(values: TransacaoFormValues) {
    try {
      const valorNum = Math.abs(parseFloat(values.valor.replace(',', '.')))
      const parcelaAtualNum = values.parcela_atual ? parseInt(values.parcela_atual, 10) : null
      const parcelaTotalNum = values.parcela_total ? parseInt(values.parcela_total, 10) : null

      if (transacaoParaEditar) {
        await transacoesService.atualizar(transacaoParaEditar.id, {
          descricao: values.descricao.trim(),
          valor: valorNum,
          tipo: values.tipo,
          data: values.data,
          categoria: values.categoria,
          conta_id: values.conta_id || null,
          status: values.status,
          parcela_atual: isNaN(parcelaAtualNum as any) ? null : parcelaAtualNum,
          parcela_total: isNaN(parcelaTotalNum as any) ? null : parcelaTotalNum,
        })
        toast.success('Transação atualizada com sucesso!')
      } else {
        await transacoesService.criar({
          descricao: values.descricao.trim(),
          valor: valorNum,
          tipo: values.tipo,
          data: values.data,
          categoria: values.categoria,
          conta_id: values.conta_id || null,
          status: values.status,
          origem: 'manual',
          parcela_atual: isNaN(parcelaAtualNum as any) ? null : parcelaAtualNum,
          parcela_total: isNaN(parcelaTotalNum as any) ? null : parcelaTotalNum,
        })
        toast.success('Transação cadastrada com sucesso!')
      }

      onOpenChange(false)
      onSucesso?.()
    } catch (error: any) {
      console.error(error)
      toast.error(error?.message || 'Erro ao salvar transação')
    }
  }

  const tipoAtual = form.watch('tipo')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-2xl sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{transacaoParaEditar ? 'Editar Transação' : 'Nova Transação'}</DialogTitle>
          <DialogDescription>Preencha os dados do lançamento financeiro.</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            noValidate
            onSubmit={(e) => (isSubmitting ? e.preventDefault() : form.handleSubmit(onSubmit)(e))}
            className="space-y-4"
          >
            {/* Toggle Tipo: Receita x Despesa */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-muted/60 rounded-xl">
              <button
                type="button"
                onClick={() => form.setValue('tipo', 'despesa')}
                className={`py-2 text-sm font-semibold rounded-lg transition-all ${
                  tipoAtual === 'despesa'
                    ? 'bg-destructive text-destructive-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Despesa (-)
              </button>
              <button
                type="button"
                onClick={() => form.setValue('tipo', 'receita')}
                className={`py-2 text-sm font-semibold rounded-lg transition-all ${
                  tipoAtual === 'receita'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Receita (+)
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="descricao"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Descrição *</FormLabel>
                    <FormControl>
                      <Input placeholder="Ex: Supermercado Pão de Açúcar" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="valor"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Valor (R$) *</FormLabel>
                    <FormControl>
                      <Input type="text" inputMode="decimal" placeholder="0,00" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="data"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data *</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="categoria"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoria *</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger ref={field.ref}>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {opcoesCategoria.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {cat}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="conta_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Conta / Cartão *</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={loadingContas}
                    >
                      <FormControl>
                        <SelectTrigger ref={field.ref}>
                          <SelectValue placeholder="Selecione a conta" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {contas.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.nome} ({c.instituicao})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status *</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger ref={field.ref}>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="pago">Pago / Concluído</SelectItem>
                        <SelectItem value="pendente">Pendente / Agendado</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-2">
                <FormField
                  control={form.control}
                  name="parcela_atual"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Parcela</FormLabel>
                      <FormControl>
                        <Input type="text" inputMode="numeric" placeholder="Ex: 2" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="parcela_total"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Total</FormLabel>
                      <FormControl>
                        <Input type="text" inputMode="numeric" placeholder="Ex: 10" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                aria-disabled={isSubmitting}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {isSubmitting && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {isSubmitting
                  ? 'Salvando…'
                  : transacaoParaEditar
                    ? 'Atualizar'
                    : 'Salvar Transação'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
