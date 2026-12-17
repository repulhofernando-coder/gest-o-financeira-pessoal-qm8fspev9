import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Loader2, Coins, Eye, EyeOff } from 'lucide-react'

import { useAuth } from '@/hooks/use-auth'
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

const loginSchema = z.object({
  email: z.string().email('Informe um e-mail válido'),
  password: z.string().min(1, 'Informe sua senha'),
})

type LoginFormValues = z.infer<typeof loginSchema>

export default function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    document.title = 'Entrar | FinPessoal'
  }, [])

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    defaultValues: {
      email: 'projetos@mundoopen.com.br',
      password: '',
    },
  })

  const { isSubmitting } = form.formState

  async function onSubmit(values: LoginFormValues) {
    const { error } = await signIn(values.email.trim(), values.password)
    if (error) {
      toast.error('E-mail ou senha incorretos. Tente novamente.')
      return
    }
    toast.success('Bem-vindo de volta!')
    navigate('/')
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
            Gestão Financeira Pessoal com Análise Inteligente
          </p>
        </div>

        <Card className="rounded-2xl border shadow-sm bg-card">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl">Acessar sua conta</CardTitle>
            <CardDescription>
              Entre com suas credenciais para gerenciar suas finanças.
            </CardDescription>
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
                            autoComplete="current-password"
                            placeholder="Sua senha secreta"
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
                  {isSubmitting ? 'Entrando…' : 'Entrar na Conta'}
                </Button>
              </form>
            </Form>
          </CardContent>

          <CardFooter className="flex flex-col gap-2 text-center text-xs text-muted-foreground border-t pt-4">
            <p>
              Não tem uma conta?{' '}
              <Link to="/registro" className="font-semibold text-emerald-600 hover:underline">
                Cadastre-se gratuitamente
              </Link>
            </p>
            <p className="text-[11px] text-muted-foreground/80 mt-1">
              Usuário de teste inicial:{' '}
              <span className="font-mono text-foreground">projetos@mundoopen.com.br</span> /{' '}
              <span className="font-mono text-foreground">Skip@Pass</span>
            </p>
          </CardFooter>
        </Card>
      </div>
    </div>
  )
}
