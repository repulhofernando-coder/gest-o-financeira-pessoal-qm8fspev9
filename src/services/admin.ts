import { supabase } from '@/lib/supabase/client'
import { PerfilUsuario } from '@/types/models'

export type PlanoUsuario = 'gratuito' | 'pro'
export type PapelUsuario = 'admin' | 'user'

export interface NovoUsuarioInput {
  nome: string
  email: string
  senha: string
  role: PapelUsuario
}

export const configuracoesGlobaisService = {
  async cadastroPublicoAtivo(): Promise<boolean> {
    const { data, error } = await supabase
      .from('configuracoes_globais')
      .select('valor')
      .eq('chave', 'permitir_cadastro_publico')
      .maybeSingle()
    if (error) throw error
    return data?.valor === true
  },

  async definirCadastroPublico(ativo: boolean, userId: string): Promise<void> {
    const { data, error } = await supabase
      .from('configuracoes_globais')
      .update({ valor: ativo, updated_at: new Date().toISOString(), updated_by: userId })
      .eq('chave', 'permitir_cadastro_publico')
      .select('chave')
    if (error) throw error
    if (!data || data.length === 0) throw new Error('Configuração não encontrada.')
  },
}

export const perfisService = {
  async listar(): Promise<PerfilUsuario[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, nome, email, created_at, role, ativo, plano')
      .order('created_at', { ascending: true })
    if (error) throw error
    return (data ?? []) as PerfilUsuario[]
  },

  async atualizar(id: string, campos: { ativo?: boolean; plano?: PlanoUsuario }): Promise<void> {
    const { data, error } = await supabase.from('profiles').update(campos).eq('id', id).select('id')
    if (error) throw error
    if (!data || data.length === 0) throw new Error('Usuário não encontrado.')
  },
}

async function mensagemDeErro(error: unknown): Promise<string> {
  const contexto = (error as { context?: Response })?.context
  if (contexto && typeof contexto.json === 'function') {
    try {
      const corpo = (await contexto.json()) as { error?: string }
      if (corpo?.error) return corpo.error
    } catch {
      // resposta sem JSON: usa a mensagem padrão
    }
  }
  return 'Não foi possível concluir a operação. Tente novamente.'
}

// Cria o usuário pela edge function (service role); a sessão do admin não muda.
export async function criarUsuario(input: NovoUsuarioInput): Promise<void> {
  const { error } = await supabase.functions.invoke('admin-criar-usuario', { body: input })
  if (error) throw new Error(await mensagemDeErro(error))
}
