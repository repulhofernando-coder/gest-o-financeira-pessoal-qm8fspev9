import { supabase } from '@/lib/supabase/client'
import {
  Categoria,
  Conta,
  Transacao,
  Investimento,
  Orcamento,
  RegraCategorizacao,
  PlanoConsultorIA,
  LimiteCredito,
  ProdutoLimite,
  SaldosLimitesExtrato,
  LimiteDetectado,
} from '@/types/models'

// Cast helper to bypass strict empty Database generic without modifying types.ts
const db = supabase as any

export const contasService = {
  async listar(): Promise<Conta[]> {
    const { data, error } = await db.from('contas').select('*').order('nome', { ascending: true })
    if (error) throw error
    return (data as Conta[]) || []
  },

  async criar(conta: { nome: string; instituicao: string; tipo: string }): Promise<Conta> {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) throw new Error('Usuário não autenticado')

    const { data, error } = await db
      .from('contas')
      .insert({
        user_id: user.id,
        nome: conta.nome,
        instituicao: conta.instituicao,
        tipo: conta.tipo,
      })
      .select()
      .single()

    if (error) throw error
    return data as Conta
  },

  async excluir(id: string): Promise<void> {
    const { error } = await db.from('contas').delete().eq('id', id)
    if (error) throw error
  },

  // REUSO (correção raiz das contas duplicadas): ao importar um extrato,
  // procura a conta existente do usuário pelo par (nome, instituicao) e só
  // cria uma nova quando não existe. Com RLS, o SELECT já filtra pelo dono.
  async buscarOuCriar(params: { nome: string; instituicao: string; tipo: string }): Promise<Conta> {
    const nomeLimpo = params.nome.trim()
    const instLimpo = params.instituicao.trim()
    if (!nomeLimpo || !instLimpo) throw new Error('Nome e instituição da conta são obrigatórios')

    const { data: existente, error: errBusca } = await db
      .from('contas')
      .select('*')
      .eq('nome', nomeLimpo)
      .eq('instituicao', instLimpo)
      .maybeSingle()

    if (errBusca) throw errBusca
    if (existente) return existente as Conta

    try {
      return await this.criar({ nome: nomeLimpo, instituicao: instLimpo, tipo: params.tipo })
    } catch (e: any) {
      // Corrida benigna: outro caminho criou a conta entre o SELECT e o INSERT
      // (o índice único uq_contas_user_nome derruba o segundo INSERT). Busca de novo.
      if (e?.code === '23505') {
        const { data: recemCriada, error: err2 } = await db
          .from('contas')
          .select('*')
          .eq('nome', nomeLimpo)
          .eq('instituicao', instLimpo)
          .maybeSingle()
        if (err2) throw err2
        if (recemCriada) return recemCriada as Conta
      }
      throw e
    }
  },

  async atualizarSaldoReal(id: string, saldoReal: number | null): Promise<Conta> {
    const { data, error } = await db
      .from('contas')
      .update({ saldo_real: saldoReal })
      .eq('id', id)
      .select()
      .single()

    if (error) throw error
    return data as Conta
  },
}

export const limitesService = {
  async listar(): Promise<LimiteCredito[]> {
    const { data, error } = await db
      .from('limites_credito')
      .select('*')
      .order('produto', { ascending: true })
    if (error) throw error
    return (data as LimiteCredito[]) || []
  },

  // Salva (upsert) os limites detectados na importação do extrato.
  // Só é chamado quando o usuário confirma a gravação na pré-visualização.
  async salvarLimites(limites: LimiteDetectado[]): Promise<number> {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) throw new Error('Usuário não autenticado')
    if (!limites.length) return 0

    const payload = limites
      .filter((l) => l.produto === 'cheque_especial' || l.produto === 'cartao_credito')
      .map((l) => ({
        user_id: user.id,
        produto: l.produto as ProdutoLimite,
        limite_total: Number(l.limite_total) || 0,
        limite_utilizado: Number(l.limite_utilizado) || 0,
        atualizado_em: new Date().toISOString(),
      }))

    if (!payload.length) return 0

    const { data, error } = await db
      .from('limites_credito')
      .upsert(payload, { onConflict: 'user_id,produto' })
      .select('id')

    if (error) throw error
    return data?.length || 0
  },
}

export const transacoesService = {
  async listar(filtros?: {
    mes?: number
    ano?: number
    contaId?: string
    tipo?: string
    categoria?: string
    status?: string
    dataInicio?: string | null // YYYY-MM-DD — janela explícita (uso pelo seletor de período)
    dataFim?: string | null
  }): Promise<Transacao[]> {
    let query = db
      .from('transacoes')
      .select('*, contas (*)')
      .order('data', { ascending: false })
      .order('created_at', { ascending: false })

    if (filtros?.dataInicio !== undefined || filtros?.dataFim !== undefined) {
      // Janela explícita (seletor de período). dataInicio null = todo o histórico.
      if (filtros?.dataInicio) query = query.gte('data', filtros.dataInicio)
      if (filtros?.dataFim) query = query.lte('data', filtros.dataFim)
    } else if (filtros?.mes && filtros?.ano) {
      const mesStr = String(filtros.mes).padStart(2, '0')
      const inicio = `${filtros.ano}-${mesStr}-01`
      const ultimoDia = new Date(filtros.ano, filtros.mes, 0).getDate()
      const fim = `${filtros.ano}-${mesStr}-${String(ultimoDia).padStart(2, '0')}`
      query = query.gte('data', inicio).lte('data', fim)
    }

    if (filtros?.contaId && filtros.contaId !== 'todas') {
      query = query.eq('conta_id', filtros.contaId)
    }

    if (filtros?.tipo && filtros.tipo !== 'todos') {
      query = query.eq('tipo', filtros.tipo)
    }

    if (filtros?.categoria && filtros.categoria !== 'todas') {
      query = query.eq('categoria', filtros.categoria)
    }

    if (filtros?.status && filtros.status !== 'todos') {
      query = query.eq('status', filtros.status)
    }

    const { data, error } = await query
    if (error) throw error
    return (data as Transacao[]) || []
  },

  async criar(
    transacao: Omit<Transacao, 'id' | 'user_id' | 'created_at' | 'contas'>,
  ): Promise<Transacao> {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) throw new Error('Usuário não autenticado')

    const { data, error } = await db
      .from('transacoes')
      .insert({
        user_id: user.id,
        ...transacao,
      })
      .select('*, contas (*)')
      .single()

    if (error) throw error
    return data as Transacao
  },

  async criarLote(
    transacoes: Array<Omit<Transacao, 'id' | 'user_id' | 'created_at' | 'contas'>>,
  ): Promise<number> {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) throw new Error('Usuário não autenticado')

    const payload = transacoes.map((t) => ({
      user_id: user.id,
      ...t,
    }))

    const { data, error } = await db.from('transacoes').insert(payload).select('id')

    if (error) throw error
    return data?.length || 0
  },

  async atualizar(id: string, transacao: Partial<Transacao>): Promise<Transacao> {
    const { contas, ...updateData } = transacao
    const { data, error } = await db
      .from('transacoes')
      .update(updateData)
      .eq('id', id)
      .select('*, contas (*)')
      .single()

    if (error) throw error
    return data as Transacao
  },

  async excluir(id: string): Promise<void> {
    const { error } = await db.from('transacoes').delete().eq('id', id)
    if (error) throw error
  },

  // Exclusão em lote: apaga todas as transações cujos ids foram passados.
  // O isolamento por usuário continua garantido pela policy RLS
  // transacoes_delete_own (user_id = auth.uid()), que filtra o DELETE.
  async excluirEmLote(ids: string[]): Promise<number> {
    if (!ids.length) return 0
    const { data, error } = await db.from('transacoes').delete().in('id', ids).select('id')
    if (error) throw error
    return data?.length || 0
  },

  // Reclassificação em lote: troca o TEXTO da categoria de todas as
  // transações cujos ids foram passados (a coluna categoria não é FK —
  // o texto vem do catálogo da tela Categorias). O isolamento por usuário
  // continua garantido pela policy RLS transacoes_update_own, que filtra
  // o UPDATE por auth.uid().
  async alterarCategoriaEmLote(ids: string[], categoria: string): Promise<number> {
    if (!ids.length) return 0
    const nomeLimpo = categoria.trim()
    if (!nomeLimpo) throw new Error('Informe a categoria de destino')

    const { data, error } = await db
      .from('transacoes')
      .update({ categoria: nomeLimpo })
      .in('id', ids)
      .select('id')

    if (error) throw error
    return data?.length || 0
  },
}

export const categoriasService = {
  async listar(): Promise<Categoria[]> {
    const { data, error } = await db
      .from('categorias')
      .select('*')
      .order('nome', { ascending: true })
    if (error) throw error
    return (data as Categoria[]) || []
  },

  async criar(dados: { nome: string; cor: string; descricao?: string | null }): Promise<Categoria> {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) throw new Error('Usuário não autenticado')

    const nomeLimpo = dados.nome.trim()
    if (!nomeLimpo) throw new Error('O nome da categoria é obrigatório')

    // Validação de duplicado case-insensitive (também garantida pelo índice
    // único uq_categorias_user_nome_lower no banco)
    const { data: existente } = await db
      .from('categorias')
      .select('id')
      .ilike('nome', nomeLimpo)
      .maybeSingle()
    if (existente) {
      throw new Error(`Já existe uma categoria com o nome "${nomeLimpo}".`)
    }

    const { data, error } = await db
      .from('categorias')
      .insert({
        user_id: user.id,
        nome: nomeLimpo,
        cor: dados.cor,
        descricao: dados.descricao?.trim() || null,
      })
      .select()
      .single()

    if (error) {
      // 23505 = violação do índice único (corrida benigna)
      if (error.code === '23505') {
        throw new Error(`Já existe uma categoria com o nome "${nomeLimpo}".`)
      }
      throw error
    }
    return data as Categoria
  },

  async atualizar(
    id: string,
    dados: { nome: string; cor: string; descricao?: string | null },
    nomeAnterior: string,
  ): Promise<Categoria> {
    const nomeLimpo = dados.nome.trim()
    if (!nomeLimpo) throw new Error('O nome da categoria é obrigatório')

    const { data: existente } = await db
      .from('categorias')
      .select('id')
      .ilike('nome', nomeLimpo)
      .neq('id', id)
      .maybeSingle()
    if (existente) {
      throw new Error(`Já existe uma categoria com o nome "${nomeLimpo}".`)
    }

    const { data, error } = await db
      .from('categorias')
      .update({
        nome: nomeLimpo,
        cor: dados.cor,
        descricao: dados.descricao?.trim() || null,
      })
      .eq('id', id)
      .select()
      .single()

    if (error) {
      if (error.code === '23505') {
        throw new Error(`Já existe uma categoria com o nome "${nomeLimpo}".`)
      }
      throw error
    }

    // O catálogo centraliza as categorias, mas as tabelas consumidoras guardam
    // o TEXTO — renomear propaga para transações, orçamentos e regras, senão
    // as transações existentes continuariam apontando para o nome antigo.
    if (nomeAnterior && nomeLimpo !== nomeAnterior) {
      const [t, o, r] = await Promise.all([
        db
          .from('transacoes')
          .update({ categoria: nomeLimpo })
          .eq('categoria', nomeAnterior)
          .select('id'),
        db
          .from('orcamentos')
          .update({ categoria: nomeLimpo })
          .eq('categoria', nomeAnterior)
          .select('id'),
        db
          .from('regras_categorizacao')
          .update({ categoria: nomeLimpo })
          .eq('categoria', nomeAnterior)
          .select('id'),
      ])
      for (const res of [t, o, r]) {
        if (res.error) throw res.error
      }
    }

    return data as Categoria
  },

  async excluir(id: string): Promise<void> {
    const { error } = await db.from('categorias').delete().eq('id', id)
    if (error) throw error
  },

  // Remapeamento: transfere o texto das transações/orçamentos/regras de uma
  // categoria para outra antes da exclusão (RLS filtra pelo dono).
  async mapearTransacoes(nomeDe: string, nomePara: string): Promise<number> {
    if (!nomeDe || !nomePara || nomeDe === nomePara) return 0

    const [t, o, r] = await Promise.all([
      db.from('transacoes').update({ categoria: nomePara }).eq('categoria', nomeDe).select('id'),
      db.from('orcamentos').update({ categoria: nomePara }).eq('categoria', nomeDe).select('id'),
      db
        .from('regras_categorizacao')
        .update({ categoria: nomePara })
        .eq('categoria', nomeDe)
        .select('id'),
    ])
    for (const res of [t, o, r]) {
      if (res.error) throw res.error
    }
    return (t.data?.length || 0) + (o.data?.length || 0) + (r.data?.length || 0)
  },

  // Contadores da tela: nº de transações por categoria (texto) e total gasto
  // (soma dos VALORES POSITIVOS de despesa) no mês atual.
  async contadores(): Promise<Record<string, { qtd: number; totalMes: number }>> {
    const agora = new Date()
    const mesStr = String(agora.getMonth() + 1).padStart(2, '0')
    const inicio = `${agora.getFullYear()}-${mesStr}-01`
    const ultimoDia = new Date(agora.getFullYear(), agora.getMonth() + 1, 0).getDate()
    const fim = `${agora.getFullYear()}-${mesStr}-${String(ultimoDia).padStart(2, '0')}`

    const { data, error } = await db
      .from('transacoes')
      .select('categoria, valor, tipo, data')
      .eq('tipo', 'despesa')
      .gte('data', inicio)
      .lte('data', fim)

    if (error) throw error

    const mapa: Record<string, { qtd: number; totalMes: number }> = {}
    for (const t of (data as any[]) || []) {
      const nome = (t.categoria || '').trim()
      if (!nome) continue
      if (!mapa[nome]) mapa[nome] = { qtd: 0, totalMes: 0 }
      mapa[nome].qtd += 1
      mapa[nome].totalMes += Number(t.valor) || 0
    }
    return mapa
  },
}

// Limpeza total: apaga TODAS as informações financeiras do usuário logado
// (transações, investimentos, orçamentos e saldos/limites salvos na
// importação). O isolamento por usuário é garantido pelas policies RLS
// *_delete_own de cada tabela, que filtram o DELETE por auth.uid().
// Preserva de propósito: contas, regras_categorizacao (aprendizado da IA) e
// a configuração de provedor/API Key — a importação pode recomeçar do zero
// com o aprendizado intacto.
export const limpezaService = {
  async limparTudo(): Promise<{
    transacoes: number
    investimentos: number
    orcamentos: number
    limites: number
  }> {
    const [transacoes, investimentos, orcamentos, limites] = await Promise.all([
      db.from('transacoes').delete().neq('id', '00000000-0000-0000-0000-000000000000').select('id'),
      db
        .from('investimentos')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000')
        .select('id'),
      db.from('orcamentos').delete().neq('id', '00000000-0000-0000-0000-000000000000').select('id'),
      db
        .from('limites_credito')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000')
        .select('id'),
    ])

    // Com RLS ativa, um DELETE sem correspondência não é erro — mas erros
    // reais (rede, permissão) precisam vir à tona em vez de um "sucesso" falso.
    for (const r of [transacoes, investimentos, orcamentos, limites]) {
      if (r.error) throw r.error
    }

    return {
      transacoes: transacoes.data?.length || 0,
      investimentos: investimentos.data?.length || 0,
      orcamentos: orcamentos.data?.length || 0,
      limites: limites.data?.length || 0,
    }
  },
}

export const regrasService = {
  async listar(): Promise<RegraCategorizacao[]> {
    const { data, error } = await db
      .from('regras_categorizacao')
      .select('*')
      .order('descricao', { ascending: true })
    if (error) throw error
    return (data as RegraCategorizacao[]) || []
  },

  async salvarRegra(descricao: string, categoria: string): Promise<void> {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return

    const descLimpa = descricao.trim()
    if (!descLimpa || !categoria) return

    await db.from('regras_categorizacao').upsert(
      {
        user_id: user.id,
        descricao: descLimpa,
        categoria: categoria.trim(),
      },
      { onConflict: 'user_id,descricao' },
    )
  },
}

export const investimentosService = {
  async listar(): Promise<Investimento[]> {
    const { data, error } = await db
      .from('investimentos')
      .select('*')
      .order('data_aplicacao', { ascending: false })
    if (error) throw error
    return (data as Investimento[]) || []
  },

  async criar(
    investimento: Omit<Investimento, 'id' | 'user_id' | 'created_at'>,
  ): Promise<Investimento> {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) throw new Error('Usuário não autenticado')

    const { data, error } = await db
      .from('investimentos')
      .insert({
        user_id: user.id,
        ...investimento,
      })
      .select()
      .single()

    if (error) throw error
    return data as Investimento
  },

  async atualizar(id: string, investimento: Partial<Investimento>): Promise<Investimento> {
    const { data, error } = await db
      .from('investimentos')
      .update(investimento)
      .eq('id', id)
      .select()
      .single()

    if (error) throw error
    return data as Investimento
  },

  async excluir(id: string): Promise<void> {
    const { error } = await db.from('investimentos').delete().eq('id', id)
    if (error) throw error
  },
}

export const orcamentosService = {
  async listar(mes: number, ano: number): Promise<Orcamento[]> {
    const { data, error } = await db
      .from('orcamentos')
      .select('*')
      .eq('mes', mes)
      .eq('ano', ano)
      .order('categoria', { ascending: true })
    if (error) throw error
    return (data as Orcamento[]) || []
  },

  async upsert(categoria: string, mes: number, ano: number, limite: number): Promise<Orcamento> {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) throw new Error('Usuário não autenticado')

    const { data, error } = await db
      .from('orcamentos')
      .upsert(
        {
          user_id: user.id,
          categoria,
          mes,
          ano,
          limite,
        },
        { onConflict: 'user_id,categoria,mes,ano' },
      )
      .select()
      .single()

    if (error) throw error
    return data as Orcamento
  },

  async excluir(id: string): Promise<void> {
    const { error } = await db.from('orcamentos').delete().eq('id', id)
    if (error) throw error
  },
}

export const configuracoesService = {
  async carregar(): Promise<{ provedor_ia: 'openai' | 'gemini'; has_key: boolean }> {
    const { data, error } = await db
      .from('configuracoes')
      .select('provedor_ia, api_key')
      .maybeSingle()

    if (error) throw error
    const config = data as any
    return {
      provedor_ia: (config?.provedor_ia as 'openai' | 'gemini') || 'gemini',
      has_key: Boolean(config?.api_key && config.api_key.trim().length > 0),
    }
  },

  async salvar(provedor: 'openai' | 'gemini', apiKey?: string): Promise<void> {
    const secret = 'finpessoal_secret_encryption_key_2025_safe'
    const { error } = await db.rpc('salvar_configuracao_ia', {
      p_provedor: provedor,
      p_api_key: apiKey || '',
      p_encryption_secret: secret,
    })
    if (error) throw error
  },
}

// Reconhece falha de rede no nível do fetch do navegador (TypeError: Failed to
// fetch, Load failed etc.) — a exceção NÃO vem como `error` do invoke, e sim
// lançada. Retorna mensagem amigável em pt-BR; null quando não é falha de rede.
function mensagemFalhaRede(e: unknown): string | null {
  const msg = e instanceof Error ? e.message : String(e ?? '')
  if (/failed to fetch|load failed|networkerror|network request failed|fetch failed/i.test(msg)) {
    return 'Falha de comunicação com o servidor de análise. Verifique sua conexão e tente novamente.'
  }
  return null
}

export const aiService = {
  async analisarExtrato(params: {
    texto: string
    banco: string
    tipo_documento: string
    pdf_base64?: string
  }): Promise<{ lancamentos: any[]; diagnostico_ia?: string } & SaldosLimitesExtrato> {
    let data, error
    try {
      const resp = await db.functions.invoke('analisar-extrato', { body: params })
      data = resp.data
      error = resp.error
    } catch (e) {
      // Falha de rede (Failed to fetch etc.): loga o erro real e devolve
      // mensagem amigável — nunca o texto cru do navegador ao usuário.
      console.error('Falha de rede ao invocar analisar-extrato:', e)
      throw new Error(
        mensagemFalhaRede(e) ||
          'Erro ao comunicar com a IA para analisar extrato. Tente novamente ou troque de provedor em Configurações.',
      )
    }

    if (error) {
      // Erro não-2xx da edge function: o corpo traz a mensagem amigável
      // em português (campo `erro`/`error`) — extraí-la em vez de mostrar
      // a falha genérica "Edge Function returned a non-2xx status code".
      const ctx = (error as any)?.context
      let msgCorpo: string | undefined
      if (ctx && typeof ctx.json === 'function') {
        try {
          const corpo = await ctx.json()
          msgCorpo = corpo?.erro || corpo?.error || corpo?.message
        } catch {
          /* corpo indisponível */
        }
      } else if (typeof ctx === 'object' && ctx !== null) {
        msgCorpo = ctx.erro || ctx.error || ctx.message
      }
      const msg =
        msgCorpo ||
        (typeof error.message === 'string' &&
        !error.message.includes('non-2xx') &&
        error.message !== 'An error occurred in a ServerFunctionsModule'
          ? error.message
          : undefined) ||
        'Erro ao comunicar com a IA para analisar extrato. Tente novamente ou troque de provedor em Configurações.'
      throw new Error(msg)
    }
    if (data?.erro || data?.error) {
      throw new Error(data.erro || data.error)
    }
    // BOOT_ERROR: a edge function falhou ao CARREGAR no runtime (módulo quebrado)
    // e o gateway responde HTTP 200 com { code: 'BOOT_ERROR', message } — sem
    // `erro`/`error`. Sem este check, o modal concluía "com sucesso" uma análise
    // vazia (0 lançamentos) em vez de avisar que o conteúdo não foi lido.
    if ((data as any)?.code === 'BOOT_ERROR') {
      throw new Error(
        'O servidor de análise não está disponível neste momento. Aguarde alguns instantes e tente novamente.',
      )
    }
    return data
  },

  async consultarIA(resumo: any): Promise<{ plano: PlanoConsultorIA }> {
    let data, error
    try {
      const resp = await db.functions.invoke('consultor-ia', { body: { resumo } })
      data = resp.data
      error = resp.error
    } catch (e) {
      console.error('Falha de rede ao invocar consultor-ia:', e)
      throw new Error(
        mensagemFalhaRede(e) || 'Erro ao comunicar com o Consultor de IA. Tente novamente.',
      )
    }

    if (error) {
      throw new Error(error.message || 'Erro ao comunicar com o Consultor de IA')
    }
    if (data?.error) {
      throw new Error(data.error)
    }
    return data
  },
}
