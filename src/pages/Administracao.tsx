import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Loader2, ShieldCheck } from 'lucide-react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/hooks/use-auth'
import { configuracoesGlobaisService, perfisService } from '@/services/admin'
import { PerfilUsuario } from '@/types/models'
import { NovoUsuarioForm } from '@/components/admin/NovoUsuarioForm'
import { UsuariosTable } from '@/components/admin/UsuariosTable'

export default function Administracao() {
  const { user } = useAuth()
  const [cadastroAtivo, setCadastroAtivo] = useState(false)
  const [salvandoCadastro, setSalvandoCadastro] = useState(false)
  const [carregandoConfig, setCarregandoConfig] = useState(true)
  const [usuarios, setUsuarios] = useState<PerfilUsuario[]>([])
  const [carregandoUsuarios, setCarregandoUsuarios] = useState(true)
  const [pendenteId, setPendenteId] = useState<string | null>(null)

  const carregarUsuarios = useCallback(async () => {
    try {
      setUsuarios(await perfisService.listar())
    } catch (error) {
      console.error(error)
      toast.error('Não foi possível carregar a lista de usuários.')
    } finally {
      setCarregandoUsuarios(false)
    }
  }, [])

  useEffect(() => {
    document.title = 'Administração | FinPessoal'
    configuracoesGlobaisService
      .cadastroPublicoAtivo()
      .then(setCadastroAtivo)
      .catch((error) => {
        console.error(error)
        toast.error('Não foi possível ler a configuração de cadastro.')
      })
      .finally(() => setCarregandoConfig(false))
    carregarUsuarios()
  }, [carregarUsuarios])

  async function alternarCadastro(ativo: boolean) {
    if (!user) return
    const anterior = cadastroAtivo
    setCadastroAtivo(ativo)
    setSalvandoCadastro(true)
    try {
      await configuracoesGlobaisService.definirCadastroPublico(ativo, user.id)
      toast.success(ativo ? 'Cadastro público ativado.' : 'Cadastro público desativado.')
    } catch (error) {
      console.error(error)
      setCadastroAtivo(anterior)
      toast.error('Não foi possível alterar o cadastro público.')
    } finally {
      setSalvandoCadastro(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card className="rounded-2xl border shadow-sm bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="size-5 text-emerald-600" aria-hidden="true" />
            Cadastro público
          </CardTitle>
          <CardDescription>
            Quando ativo, o link “Cadastre-se gratuitamente” aparece na tela de login.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {carregandoConfig ? (
            <Skeleton className="h-6 w-56" />
          ) : (
            <div className="flex items-center gap-3">
              <Switch
                id="cadastro-publico"
                checked={cadastroAtivo}
                disabled={salvandoCadastro}
                onCheckedChange={alternarCadastro}
              />
              <Label htmlFor="cadastro-publico">
                {cadastroAtivo ? 'Cadastro público ativado' : 'Cadastro público desativado'}
              </Label>
              {salvandoCadastro && (
                <Loader2
                  className="size-4 animate-spin text-muted-foreground"
                  aria-label="Salvando"
                />
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl border shadow-sm bg-card">
        <CardHeader>
          <CardTitle className="text-lg">Criar novo usuário</CardTitle>
          <CardDescription>
            O usuário entra com a senha temporária informada. Sua sessão de administrador não é
            alterada.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <NovoUsuarioForm onCriado={carregarUsuarios} />
        </CardContent>
      </Card>

      <Card className="rounded-2xl border shadow-sm bg-card">
        <CardHeader>
          <CardTitle className="text-lg">Usuários cadastrados</CardTitle>
          <CardDescription>
            Bloqueie o acesso de um usuário ou altere o plano. Você não pode bloquear a própria
            conta.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {carregandoUsuarios ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            <UsuariosTable
              usuarios={usuarios}
              meuId={user?.id ?? ''}
              pendenteId={pendenteId}
              onPendente={setPendenteId}
              onAtualizado={carregarUsuarios}
            />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
