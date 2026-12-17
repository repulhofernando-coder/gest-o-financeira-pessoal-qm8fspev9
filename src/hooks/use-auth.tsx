import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { User, Session, AuthError } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase/client'
import { PerfilUsuario } from '@/types/models'

export interface SignInResult {
  error: AuthError | null
  bloqueado: boolean
}

interface AuthContextType {
  user: User | null
  session: Session | null
  perfil: PerfilUsuario | null
  carregandoPerfil: boolean
  signUp: (email: string, password: string, nome?: string) => Promise<{ error: AuthError | null }>
  signIn: (email: string, password: string) => Promise<SignInResult>
  signOut: () => Promise<{ error: AuthError | null }>
  loading: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}

async function buscarPerfil(userId: string): Promise<PerfilUsuario | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, nome, email, created_at, role, ativo, plano')
    .eq('id', userId)
    .maybeSingle()
  if (error) {
    console.error(error)
    return null
  }
  return (data as PerfilUsuario | null) ?? null
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [perfilState, setPerfilState] = useState<{
    userId: string
    perfil: PerfilUsuario | null
  } | null>(null)

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      // FORBIDDEN: no async/await inside this callback — sync only
      setSession(session)
      setUser(session?.user ?? null)
      setLoading(false)
    })

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setUser(session?.user ?? null)
      setLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  const userId = user?.id ?? null

  // Perfil (role, ativo, plano) do usuário logado
  useEffect(() => {
    if (!userId) return
    let cancelado = false
    buscarPerfil(userId).then((perfil) => {
      if (!cancelado) setPerfilState({ userId, perfil })
    })
    return () => {
      cancelado = true
    }
  }, [userId])

  const perfil = userId && perfilState?.userId === userId ? perfilState.perfil : null
  const carregandoPerfil = !!userId && perfilState?.userId !== userId
  const bloqueado = perfil?.ativo === false

  // Conta bloqueada durante a sessão: encerra a sessão
  useEffect(() => {
    if (bloqueado) void supabase.auth.signOut()
  }, [bloqueado])

  const signUp = async (email: string, password: string, nome?: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { name: nome || '' },
        emailRedirectTo: `${window.location.origin}/`,
      },
    })
    return { error }
  }

  const signIn = async (email: string, password: string): Promise<SignInResult> => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return { error, bloqueado: false }
    const perfilLogin = data.user ? await buscarPerfil(data.user.id) : null
    if (perfilLogin?.ativo === false) {
      await supabase.auth.signOut()
      return { error: null, bloqueado: true }
    }
    return { error: null, bloqueado: false }
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    return { error }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        perfil,
        carregandoPerfil,
        signUp,
        signIn,
        signOut,
        loading,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
