import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

interface NovoUsuarioRequest {
  nome: string
  email: string
  senha: string
  role: 'admin' | 'user'
}

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método não permitido.' }, 405)
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return jsonResponse({ error: 'Não autorizado. Faça login novamente.' }, 401)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

    // Cliente com a sessão do chamador: identifica quem pede a criação
    const caller = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user: chamador },
      error: authError,
    } = await caller.auth.getUser()
    if (authError || !chamador) {
      return jsonResponse({ error: 'Sessão inválida. Faça login novamente.' }, 401)
    }

    // Cliente service role: só usado depois de validar que o chamador é admin ativo
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { data: perfilChamador, error: perfilError } = await admin
      .from('profiles')
      .select('role, ativo')
      .eq('id', chamador.id)
      .maybeSingle()
    if (perfilError) {
      console.error('Erro ao ler perfil do chamador:', perfilError)
      return jsonResponse({ error: 'Não foi possível verificar suas permissões.' }, 500)
    }
    if (perfilChamador?.role !== 'admin' || perfilChamador.ativo !== true) {
      return jsonResponse({ error: 'Apenas administradores podem criar usuários.' }, 403)
    }

    const body = (await req.json()) as Partial<NovoUsuarioRequest>
    const nome = (body.nome ?? '').trim()
    const email = (body.email ?? '').trim().toLowerCase()
    const senha = body.senha ?? ''
    const role = body.role

    if (nome.length < 2) {
      return jsonResponse({ error: 'Informe o nome do usuário.' }, 400)
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: 'Informe um e-mail válido.' }, 400)
    }
    if (senha.length < 6) {
      return jsonResponse({ error: 'A senha temporária deve ter pelo menos 6 caracteres.' }, 400)
    }
    if (role !== 'admin' && role !== 'user') {
      return jsonResponse({ error: 'Perfil inválido. Use administrador ou usuário.' }, 400)
    }

    const { data: criado, error: createError } = await admin.auth.admin.createUser({
      email,
      password: senha,
      email_confirm: true,
      user_metadata: { name: nome },
    })
    if (createError || !criado.user) {
      console.error('Erro ao criar usuário:', createError)
      const jaExiste = /already|registered|exists/i.test(createError?.message ?? '')
      return jsonResponse(
        {
          error: jaExiste
            ? 'Já existe um usuário com este e-mail.'
            : 'Não foi possível criar o usuário. Verifique os dados e tente novamente.',
        },
        400,
      )
    }

    // Garante o perfil com o papel escolhido (o trigger pode já ter criado a linha)
    const { error: profileError } = await admin.from('profiles').upsert(
      {
        id: criado.user.id,
        nome,
        email,
        role,
        ativo: true,
        plano: 'gratuito',
      },
      { onConflict: 'id' },
    )
    if (profileError) {
      console.error('Erro ao gravar perfil do novo usuário:', profileError)
      return jsonResponse(
        { error: 'Usuário criado, mas não foi possível definir o perfil. Ajuste na tabela.' },
        500,
      )
    }

    return jsonResponse({ id: criado.user.id, email }, 201)
  } catch (error: any) {
    console.error('Erro na edge function admin-criar-usuario:', error)
    return jsonResponse({ error: 'Erro interno ao criar o usuário.' }, 500)
  }
})
