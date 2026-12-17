import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Loader2, Coins, Eye, EyeOff } from 'lucide-react'

import { useAuth } from '@/hooks/use-auth'
import { useCadastroPublico } from '@/hooks/use-cadastro-publico'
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
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { ThemeToggle } from '@/components/ThemeToggle'

const registroSchema = z.object({
  nome: z.string().min(2, 'Informe seu nome completo'),
  email: z.string().email('Informe um e-mail válido'),
  password: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres'),
})

type RegistroFormValues = z.infer<typeof registroSchema>

export default function Registro() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [showPassword, setShowPassword] = useState(false)
  const { ativo: cadastroAtivo, carregando: carregandoCadastro } = useCadastroPublico()

  useEffect(() => {
    document.title = 'Criar Conta | FinPessoal'
  }, [])

  const form = useForm<RegistroFormValues>({
    resolver: zodResolver(registroSchema),
    mode: 'onTouched',
    defaultValues: {
      nome: '',
      email: '',
      password: '',
    },
  })

  const { isSubmitting } = form.formState

  async function onSubmit(values: RegistroFormValues) {
    const { error } = await signUp(values.email.trim(), values.password, values.nome.trim())
    if (error) {
      toast.error(error.message || 'Erro ao criar conta. Tente outro e-mail.')
      return
    }
    toast.success('Conta criada com sucesso! Você já pode acessar o sistema.')
    navigate('/')
  }

  if (carregandoCadastro) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-muted/20">
        <Loader2 className="size-8 animate-spin text-emerald-600" aria-label="Carregando" />
      </div>
    )
  }

  if (!cadastroAtivo) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center p-4 bg-muted/20 relative">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <Card className="w-full max-w-md rounded-2xl border shadow-sm bg-card">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl">Cadastro indisponível</CardTitle>
            <CardDescription>
              O cadastro de novas contas é feito pelo administrador do sistema.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex justify-center text-xs text-muted-foreground border-t pt-4">
            <p>
              Já tem uma conta?{' '}
              <Link to="/login" className="font-semibold text-emerald-600 hover:underline">
                Faça login aqui
              </Link>
            </p>
          </CardFooter>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center p-4 bg-muted/20 relative">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="size-12 rounded-2xl bg-emerald-500 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20">
            <Coins className="size-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">FinPessoal</h1>
          <p className="text-sm text-muted-foreground">
            Crie sua conta para assumir o controle total das suas finanças
          </p>
        </div>

        <Card className="rounded-2xl border shadow-sm bg-card">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl">Criar nova conta</CardTitle>
            <CardDescription>Preencha os campos abaixo para iniciar.</CardDescription>
          </CardHeader>

          <CardContent>
            <Form {...form}>
              <form
                noValidate
                onSubmit={(e) =>
                  isSubmitting ? e.preventDefault() : form.handleSubmit(onSubmit)(e)
                }
                className="space-y-4"
              >
                <FormField
                  control={form.control}
                  name="nome"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nome Completo</FormLabel>
                      <FormControl>
                        <Input
                          type="text"
                          autoComplete="name"
                          placeholder="Ex: João da Silva"
                          required
                          {...field}
                        />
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
                        <Input
                          type="email"
                          autoComplete="username"
                          placeholder="seu@email.com"
                          required
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Senha</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            placeholder="Mínimo 6 caracteres"
                            required
                            className="pr-10"
                            {...field}
                          />
                        </FormControl>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent text-muted-foreground"
                          aria-label={showPassword ? 'Ocultar senha' : 'Exibir senha'}
                          aria-pressed={showPassword}
                          onClick={() => setShowPassword((prev) => !prev)}
                        >
                          {showPassword ? (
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
                  aria-disabled={isSubmitting}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl"
                >
                  {isSubmitting && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  {isSubmitting ? 'Criando Conta…' : 'Finalizar Cadastro'}
                </Button>
              </form>
            </Form>
          </CardContent>

          <CardFooter className="flex justify-center text-xs text-muted-foreground border-t pt-4">
            <p>
              Já tem uma conta?{' '}
              <Link to="/login" className="font-semibold text-emerald-600 hover:underline">
                Faça login aqui
              </Link>
            </p>
          </CardFooter>
        </Card>
      </div>
    </div>
  )
}
