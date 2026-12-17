-- =============================================================
-- Tela Categorias: cria a tabela de categorias por usuário,
-- faz o backfill das categorias já usadas (texto livre) em
-- transacoes / orcamentos / regras_categorizacao e semeia as
-- categorias padrão do produto para usuários sem nenhuma.
--
-- Abordagem menos invasiva: transacoes.categoria, orcamentos.categoria
-- e regras_categorizacao.categoria CONTINUAM sendo texto — nada muda
-- para Transações, Dashboard, Análise e Orçamentos. A nova tabela
-- espelha/centraliza o catálogo do usuário; renomear e remapear na
-- tela atualizam o texto nas tabelas consumidoras em cascata.
-- =============================================================

CREATE TABLE IF NOT EXISTS public.categorias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  cor TEXT NOT NULL DEFAULT '#10B981',
  descricao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Nome único por usuário (case-insensitive para a regra de negócio;
-- o índice usa lower(nome))
CREATE UNIQUE INDEX IF NOT EXISTS uq_categorias_user_nome_lower
  ON public.categorias (user_id, lower(nome));

CREATE INDEX IF NOT EXISTS idx_categorias_user
  ON public.categorias (user_id);

ALTER TABLE public.categorias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "categorias_select_own" ON public.categorias;
CREATE POLICY "categorias_select_own" ON public.categorias
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "categorias_insert_own" ON public.categorias;
CREATE POLICY "categorias_insert_own" ON public.categorias
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "categorias_update_own" ON public.categorias;
CREATE POLICY "categorias_update_own" ON public.categorias
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "categorias_delete_own" ON public.categorias;
CREATE POLICY "categorias_delete_own" ON public.categorias
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- =============================================================
-- Backfill 1: categorias distintas já usadas pelo usuário
-- =============================================================
DO $$
DECLARE
  u UUID;
  c TEXT;
BEGIN
  FOR u IN SELECT DISTINCT user_id FROM public.transacoes
          UNION
          SELECT DISTINCT user_id FROM public.orcamentos
          UNION
          SELECT DISTINCT user_id FROM public.regras_categorizacao
  LOOP
    FOR c IN
      SELECT t.categoria FROM (
        SELECT categoria FROM public.transacoes WHERE user_id = u
        UNION
        SELECT categoria FROM public.orcamentos WHERE user_id = u
        UNION
        SELECT categoria FROM public.regras_categorizacao WHERE user_id = u
      ) t
      WHERE t.categoria IS NOT NULL AND btrim(t.categoria) <> ''
      GROUP BY t.categoria
    LOOP
      INSERT INTO public.categorias (user_id, nome, cor)
      VALUES (u, c, '#6366F1')
      ON CONFLICT DO NOTHING;
    END LOOP;
  END LOOP;
END $$;

-- =============================================================
-- Backfill 2: garante as categorias padrão do produto para todo
-- usuário que tem dados mas ficou sem nenhuma delas (cores do
-- padrão original do app)
-- =============================================================
DO $$
DECLARE
  u UUID;
  cat RECORD;
BEGIN
  FOR u IN SELECT DISTINCT user_id FROM public.transacoes
          UNION
          SELECT DISTINCT user_id FROM public.orcamentos
          UNION
          SELECT DISTINCT user_id FROM public.regras_categorizacao
  LOOP
    FOR cat IN
    SELECT * FROM (VALUES
      ('Moradia', '#10B981'),
      ('Alimentação', '#3B82F6'),
      ('Delivery/Restaurantes', '#0EA5E9'),
      ('Transporte', '#8B5CF6'),
      ('Assinaturas', '#F59E0B'),
      ('Lazer', '#F97316'),
      ('Saúde', '#EC4899'),
      ('Empréstimos/Acordos', '#EF4444'),
      ('Salário', '#06B6D4'),
      ('Investimentos', '#84CC16'),
      ('Pagamento de Fatura', '#A855F7'),
      ('Outros', '#6366F1')
    ) AS padrao(nome, cor)
  LOOP
    -- Recolora a categoria padrão (mesmo nome) que o backfill 1 criou
    -- com cor neutra, usando a cor oficial do padrão do app
    UPDATE public.categorias
    SET cor = cat.cor
    WHERE user_id = u AND lower(nome) = lower(cat.nome) AND cor = '#6366F1';

    -- Só insere quando o usuário não tem essa categoria (qualquer caixa)
    IF NOT EXISTS (
      SELECT 1 FROM public.categorias
      WHERE user_id = u AND lower(nome) = lower(cat.nome)
    ) THEN
      INSERT INTO public.categorias (user_id, nome, cor)
      VALUES (u, cat.nome, cat.cor);
    END IF;
  END LOOP;
END LOOP;
END $$;
