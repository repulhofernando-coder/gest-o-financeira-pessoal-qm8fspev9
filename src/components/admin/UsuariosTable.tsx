import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { perfisService, PlanoUsuario } from '@/services/admin'
import { PerfilUsuario } from '@/types/models'

interface UsuariosTableProps {
  usuarios: PerfilUsuario[]
  meuId: string
  pendenteId: string | null
  onPendente: (id: string | null) => void
  onAtualizado: () => void
}

export function UsuariosTable({
  usuarios,
  meuId,
  pendenteId,
  onPendente,
  onAtualizado,
}: UsuariosTableProps) {
  async function alterarAtivo(usuario: PerfilUsuario) {
    onPendente(usuario.id)
    try {
      await perfisService.atualizar(usuario.id, { ativo: !usuario.ativo })
      toast.success(usuario.ativo ? 'Acesso bloqueado.' : 'Acesso reativado.')
      onAtualizado()
    } catch (error) {
      console.error(error)
      toast.error('Não foi possível atualizar o acesso deste usuário.')
    } finally {
      onPendente(null)
    }
  }

  async function alterarPlano(usuario: PerfilUsuario, plano: PlanoUsuario) {
    if (plano === usuario.plano) return
    onPendente(usuario.id)
    try {
      await perfisService.atualizar(usuario.id, { plano })
      toast.success(`Plano alterado para ${plano === 'pro' ? 'Pro' : 'Gratuito'}.`)
      onAtualizado()
    } catch (error) {
      console.error(error)
      toast.error('Não foi possível alterar o plano deste usuário.')
    } finally {
      onPendente(null)
    }
  }

  if (usuarios.length === 0) {
    return <p className="text-sm text-muted-foreground">Nenhum usuário cadastrado.</p>
  }

  return (
    <div className="overflow-x-auto rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nome</TableHead>
            <TableHead>E-mail</TableHead>
            <TableHead>Perfil</TableHead>
            <TableHead>Plano</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {usuarios.map((u) => {
            const euMesmo = u.id === meuId
            const ocupado = pendenteId === u.id
            return (
              <TableRow key={u.id}>
                <TableCell className="font-medium">{u.nome || '—'}</TableCell>
                <TableCell className="max-w-[220px] truncate">{u.email}</TableCell>
                <TableCell>{u.role === 'admin' ? 'Administrador' : 'Usuário'}</TableCell>
                <TableCell>
                  <Select
                    value={u.plano}
                    onValueChange={(valor) => alterarPlano(u, valor as PlanoUsuario)}
                    disabled={ocupado}
                  >
                    <SelectTrigger className="w-[130px] h-8" aria-label={`Plano de ${u.email}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="gratuito">Gratuito</SelectItem>
                      <SelectItem value="pro">Pro</SelectItem>
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <Badge variant={u.ativo ? 'secondary' : 'destructive'}>
                    {u.ativo ? 'Ativo' : 'Bloqueado'}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  {euMesmo ? (
                    <span className="text-xs text-muted-foreground">Sua conta</span>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={ocupado}
                      onClick={() => alterarAtivo(u)}
                      aria-label={`${u.ativo ? 'Bloquear' : 'Ativar'} acesso de ${u.email}`}
                    >
                      {u.ativo ? 'Bloquear' : 'Ativar'}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
