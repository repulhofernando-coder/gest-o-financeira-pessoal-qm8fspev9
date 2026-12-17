-- Enable pgcrypto extension for encryption/decryption
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT TO authenticated USING (id = auth.uid());

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- 2. CONTAS
CREATE TABLE IF NOT EXISTS public.contas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  instituicao TEXT NOT NULL CHECK (instituicao IN ('Itaú', 'Nubank', 'Outra')),
  tipo TEXT NOT NULL CHECK (tipo IN ('conta_corrente', 'cartao_credito')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.contas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "contas_select_own" ON public.contas;
CREATE POLICY "contas_select_own" ON public.contas
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "contas_insert_own" ON public.contas;
CREATE POLICY "contas_insert_own" ON public.contas
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "contas_update_own" ON public.contas;
CREATE POLICY "contas_update_own" ON public.contas
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "contas_delete_own" ON public.contas;
CREATE POLICY "contas_delete_own" ON public.contas
  FOR DELETE TO authenticated USING (user_id = auth.uid());

-- 3. TRANSACOES
CREATE TABLE IF NOT EXISTS public.transacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conta_id UUID REFERENCES public.contas(id) ON DELETE SET NULL,
  data DATE NOT NULL DEFAULT CURRENT_DATE,
  descricao TEXT NOT NULL,
  valor NUMERIC(12,2) NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('receita', 'despesa')),
  categoria TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pago' CHECK (status IN ('pago', 'pendente')),
  origem TEXT NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual', 'importacao')),
  parcela_atual INTEGER NULL,
  parcela_total INTEGER NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.transacoes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "transacoes_select_own" ON public.transacoes;
CREATE POLICY "transacoes_select_own" ON public.transacoes
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "transacoes_insert_own" ON public.transacoes;
CREATE POLICY "transacoes_insert_own" ON public.transacoes
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "transacoes_update_own" ON public.transacoes;
CREATE POLICY "transacoes_update_own" ON public.transacoes
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "transacoes_delete_own" ON public.transacoes;
CREATE POLICY "transacoes_delete_own" ON public.transacoes
  FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_transacoes_user_data ON public.transacoes(user_id, data DESC);
CREATE INDEX IF NOT EXISTS idx_transacoes_user_conta ON public.transacoes(user_id, conta_id);

-- 4. REGRAS_CATEGORIZACAO
CREATE TABLE IF NOT EXISTS public.regras_categorizacao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  descricao TEXT NOT NULL,
  categoria TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_regras_user_descricao UNIQUE (user_id, descricao)
);

ALTER TABLE public.regras_categorizacao ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "regras_select_own" ON public.regras_categorizacao;
CREATE POLICY "regras_select_own" ON public.regras_categorizacao
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "regras_insert_own" ON public.regras_categorizacao;
CREATE POLICY "regras_insert_own" ON public.regras_categorizacao
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "regras_update_own" ON public.regras_categorizacao;
CREATE POLICY "regras_update_own" ON public.regras_categorizacao
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "regras_delete_own" ON public.regras_categorizacao;
CREATE POLICY "regras_delete_own" ON public.regras_categorizacao
  FOR DELETE TO authenticated USING (user_id = auth.uid());

-- 5. INVESTIMENTOS
CREATE TABLE IF NOT EXISTS public.investimentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  instituicao TEXT NOT NULL,
  tipo_produto TEXT NOT NULL,
  objetivo TEXT NOT NULL,
  indexador TEXT NOT NULL,
  valor_aplicado NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  valor_atual NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  data_aplicacao DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.investimentos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "investimentos_select_own" ON public.investimentos;
CREATE POLICY "investimentos_select_own" ON public.investimentos
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "investimentos_insert_own" ON public.investimentos;
CREATE POLICY "investimentos_insert_own" ON public.investimentos
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "investimentos_update_own" ON public.investimentos;
CREATE POLICY "investimentos_update_own" ON public.investimentos
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "investimentos_delete_own" ON public.investimentos;
CREATE POLICY "investimentos_delete_own" ON public.investimentos
  FOR DELETE TO authenticated USING (user_id = auth.uid());

-- 6. ORCAMENTOS
CREATE TABLE IF NOT EXISTS public.orcamentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  categoria TEXT NOT NULL,
  mes INTEGER NOT NULL CHECK (mes >= 1 AND mes <= 12),
  ano INTEGER NOT NULL,
  limite NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_orcamentos_user_cat_mes_ano UNIQUE (user_id, categoria, mes, ano)
);

ALTER TABLE public.orcamentos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "orcamentos_select_own" ON public.orcamentos;
CREATE POLICY "orcamentos_select_own" ON public.orcamentos
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "orcamentos_insert_own" ON public.orcamentos;
CREATE POLICY "orcamentos_insert_own" ON public.orcamentos
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "orcamentos_update_own" ON public.orcamentos;
CREATE POLICY "orcamentos_update_own" ON public.orcamentos
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "orcamentos_delete_own" ON public.orcamentos;
CREATE POLICY "orcamentos_delete_own" ON public.orcamentos
  FOR DELETE TO authenticated USING (user_id = auth.uid());

-- 7. CONFIGURACOES
CREATE TABLE IF NOT EXISTS public.configuracoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  provedor_ia TEXT NULL CHECK (provedor_ia IN ('openai', 'gemini')),
  api_key TEXT NULL, -- encrypted in storage
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.configuracoes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "configuracoes_select_own" ON public.configuracoes;
CREATE POLICY "configuracoes_select_own" ON public.configuracoes
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "configuracoes_insert_own" ON public.configuracoes;
CREATE POLICY "configuracoes_insert_own" ON public.configuracoes
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "configuracoes_update_own" ON public.configuracoes;
CREATE POLICY "configuracoes_update_own" ON public.configuracoes
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Trigger to create default profile and 4 default accounts on new auth.user
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- Insert profile
  INSERT INTO public.profiles (id, nome, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', NEW.raw_user_meta_data->>'nome', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.email, '')
  )
  ON CONFLICT (id) DO UPDATE SET
    nome = EXCLUDED.nome,
    email = EXCLUDED.email;

  -- Insert default accounts
  INSERT INTO public.contas (user_id, nome, instituicao, tipo)
  VALUES
    (NEW.id, 'Itaú Conta', 'Itaú', 'conta_corrente'),
    (NEW.id, 'Itaú Cartão', 'Itaú', 'cartao_credito'),
    (NEW.id, 'Nubank Conta', 'Nubank', 'conta_corrente'),
    (NEW.id, 'Nubank Cartão', 'Nubank', 'cartao_credito')
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- RPC helpers for saving encrypted API key and reading decrypted API key safely
CREATE OR REPLACE FUNCTION public.salvar_configuracao_ia(
  p_provedor TEXT,
  p_api_key TEXT,
  p_encryption_secret TEXT
)
RETURNS VOID AS $$
DECLARE
  v_encrypted_key TEXT := NULL;
BEGIN
  IF p_api_key IS NOT NULL AND btrim(p_api_key) <> '' THEN
    v_encrypted_key := encode(extensions.pgp_sym_encrypt(p_api_key, p_encryption_secret), 'base64');
  END IF;

  INSERT INTO public.configuracoes (user_id, provedor_ia, api_key, updated_at)
  VALUES (auth.uid(), p_provedor, v_encrypted_key, NOW())
  ON CONFLICT (user_id) DO UPDATE SET
    provedor_ia = EXCLUDED.provedor_ia,
    api_key = CASE 
      WHEN v_encrypted_key IS NOT NULL THEN v_encrypted_key 
      ELSE public.configuracoes.api_key 
    END,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.obter_configuracao_ia(
  p_user_id UUID,
  p_encryption_secret TEXT
)
RETURNS TABLE (
  provedor_ia TEXT,
  api_key TEXT,
  has_key BOOLEAN
) AS $$
DECLARE
  v_provedor TEXT;
  v_encrypted_key TEXT;
  v_decrypted_key TEXT := NULL;
BEGIN
  SELECT c.provedor_ia, c.api_key INTO v_provedor, v_encrypted_key
  FROM public.configuracoes c
  WHERE c.user_id = p_user_id;

  IF v_encrypted_key IS NOT NULL AND btrim(v_encrypted_key) <> '' THEN
    BEGIN
      v_decrypted_key := extensions.pgp_sym_decrypt(decode(v_encrypted_key, 'base64'), p_encryption_secret);
    EXCEPTION WHEN OTHERS THEN
      v_decrypted_key := NULL;
    END;
  END IF;

  RETURN QUERY SELECT 
    v_provedor, 
    v_decrypted_key, 
    (v_decrypted_key IS NOT NULL AND btrim(v_decrypted_key) <> '');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Seed default user: projetos@mundoopen.com.br / Skip@Pass
DO $$
DECLARE
  v_seed_user_id UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'projetos@mundoopen.com.br') THEN
    v_seed_user_id := gen_random_uuid();
    INSERT INTO auth.users (
      id, instance_id, email, encrypted_password, email_confirmed_at,
      created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
      is_super_admin, role, aud,
      confirmation_token, recovery_token, email_change_token_new,
      email_change, email_change_token_current,
      phone, phone_change, phone_change_token, reauthentication_token
    ) VALUES (
      v_seed_user_id,
      '00000000-0000-0000-0000-000000000000',
      'projetos@mundoopen.com.br',
      crypt('Skip@Pass', gen_salt('bf')),
      NOW(), NOW(), NOW(),
      '{"provider": "email", "providers": ["email"]}',
      '{"name": "Gestor Financeiro"}',
      false, 'authenticated', 'authenticated',
      '',    -- confirmation_token: MUST be ''
      '',    -- recovery_token: MUST be ''
      '',    -- email_change_token_new: MUST be ''
      '',    -- email_change: MUST be ''
      '',    -- email_change_token_current: MUST be ''
      NULL,  -- phone: MUST be NULL
      '',    -- phone_change: MUST be ''
      '',    -- phone_change_token: MUST be ''
      ''     -- reauthentication_token: MUST be ''
    );

    -- Ensure profile exists with the EXACT same user_id
    INSERT INTO public.profiles (id, nome, email)
    VALUES (v_seed_user_id, 'Gestor Financeiro', 'projetos@mundoopen.com.br')
    ON CONFLICT (id) DO UPDATE SET
      nome = EXCLUDED.nome,
      email = EXCLUDED.email;

    -- Ensure 4 default accounts exist for this user
    INSERT INTO public.contas (user_id, nome, instituicao, tipo)
    VALUES
      (v_seed_user_id, 'Itaú Conta', 'Itaú', 'conta_corrente'),
      (v_seed_user_id, 'Itaú Cartão', 'Itaú', 'cartao_credito'),
      (v_seed_user_id, 'Nubank Conta', 'Nubank', 'conta_corrente'),
      (v_seed_user_id, 'Nubank Cartão', 'Nubank', 'cartao_credito')
    ON CONFLICT DO NOTHING;
  ELSE
    -- If user already exists, retrieve ID and ensure profile and accounts are present
    SELECT id INTO v_seed_user_id FROM auth.users WHERE email = 'projetos@mundoopen.com.br' LIMIT 1;
    
    INSERT INTO public.profiles (id, nome, email)
    VALUES (v_seed_user_id, 'Gestor Financeiro', 'projetos@mundoopen.com.br')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.contas (user_id, nome, instituicao, tipo)
    VALUES
      (v_seed_user_id, 'Itaú Conta', 'Itaú', 'conta_corrente'),
      (v_seed_user_id, 'Itaú Cartão', 'Itaú', 'cartao_credito'),
      (v_seed_user_id, 'Nubank Conta', 'Nubank', 'conta_corrente'),
      (v_seed_user_id, 'Nubank Cartão', 'Nubank', 'cartao_credito')
    ON CONFLICT DO NOTHING;
  END IF;
END $$;
