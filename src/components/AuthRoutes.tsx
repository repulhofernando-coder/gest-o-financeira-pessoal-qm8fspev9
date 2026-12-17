import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { Loader2 } from 'lucide-react'

function TelaCarregando() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <Loader2 className="size-8 animate-spin text-emerald-600" aria-hidden="true" />
        <p className="text-sm font-medium">Carregando FinPessoal…</p>
      </div>
    </div>
  )
}

export function ProtectedRoute() {
  const { user, loading, perfil, carregandoPerfil } = useAuth()

  if (loading || carregandoPerfil) return <TelaCarregando />

  if (!user || perfil?.ativo === false) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}

export function PublicOnlyRoute() {
  const { user, loading, perfil, carregandoPerfil } = useAuth()

  if (loading || carregandoPerfil) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Loader2 className="size-8 animate-spin text-emerald-600" aria-hidden="true" />
      </div>
    )
  }

  if (user && perfil?.ativo !== false) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}

// Somente administradores (role = 'admin') acessam; os demais voltam ao início
export function AdminRoute() {
  const { perfil, loading, carregandoPerfil } = useAuth()

  if (loading || carregandoPerfil) return <TelaCarregando />

  if (perfil?.role !== 'admin' || perfil.ativo === false) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
