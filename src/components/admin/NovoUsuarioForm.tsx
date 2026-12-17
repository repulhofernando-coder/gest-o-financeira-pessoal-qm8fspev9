import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Loader2, UserPlus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { criarUsuario } from '@/services/admin'

const novoUsuarioSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome do usuário'),
  email: z.string().trim().email('Informe um e-mail válido'),
  senha: z.string().min(6, 'A senha temporária deve ter pelo menos 6 caracteres'),
  role: z.enum(['admin', 'user']),
})

type NovoUsuarioValues = z.infer<typeof novoUsuarioSchema>

interface NovoUsuarioFormProps {
  onCriado: () => void
}

export function NovoUsuarioForm({ onCriado }: NovoUsuarioFormProps) {
  const form = useForm<NovoUsuarioValues>({
    resolver: zodResolver(novoUsuarioSchema),
    mode: 'onTouched',
    defaultValues: { nome: '', email: '', senha: '', role: 'user' },
  })

  const { isSubmitting } = form.formState

  async function onSubmit(values: NovoUsuarioValues) {
    try {
      await criarUsuario(values)
      toast.success(`Usuário ${values.email} criado com sucesso.`)
      form.reset({ nome: '', email: '', senha: '', role: 'user' })
      onCriado()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível criar o usuário.')
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
        <FormField
          control={form.control}
          name="nome"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nome</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>E-mail</FormLabel>
              <FormControl>
                <Input type="email" inputMode="email" autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="senha"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Senha temporária</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="new-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="role"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Perfil</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o perfil" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="user">Usuário</SelectItem>
                  <SelectItem value="admin">Administrador</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="sm:col-span-2 flex justify-end">
          <Button
            type="submit"
            disabled={isSubmitting}
            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
          >
            {isSubmitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <UserPlus className="size-4" aria-hidden="true" />
            )}
            Criar usuário
          </Button>
        </div>
      </form>
    </Form>
  )
}
