-- =====================================================================
-- Perfis com papel (role), status (ativo) e plano; configuração global
-- de cadastro público; endurecimento de RLS para isolamento por usuário.
-- =====================================================================

-- 1. PROFILES: novos campos
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS plano TEXT NOT NULL DEFAULT 'gratuito';

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK (role IN ('admin', 'user'));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_plano_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_plano_check CHECK (plano IN ('gratuito', 'pro'));

-- Administrador principal do sistema
UPDATE public.profiles
SET role = 'admin'
WHERE id IN (SELECT id FROM auth.users WHERE email = 'projetos@mundoopen.com.br');

-- Função auxiliar: o usuário logado é administrador?
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin' AND p.ativo = true
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;

-- Administradores enxergam e alteram todos os perfis (painel administrativo)
DROP POLICY IF EXISTS "profiles_select_admin" ON public.profiles;
CREATE POLICY "profiles_select_admin" ON public.profiles
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "profiles_update_admin" ON public.profiles;
CREATE POLICY "profiles_update_admin" ON public.profiles
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Guarda: somente administradores alteram role, ativo ou plano.
-- Também impede que um usuário se crie como admin via INSERT direto.
CREATE OR REPLACE FUNCTION public.proteger_campos_privilegiados_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.role := 'user';
      NEW.ativo := true;
      NEW.plano := 'gratuito';
    ELSIF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.ativo IS DISTINCT FROM OLD.ativo
       OR NEW.plano IS DISTINCT FROM OLD.plano THEN
      RAISE EXCEPTION 'Somente administradores podem alterar perfil, plano ou status.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_campos_profile ON public.profiles;
CREATE TRIGGER trg_proteger_campos_profile
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.proteger_campos_privilegiados_profile();

-- Trigger de criação de conta: perfil com role='user', ativo=true, plano='gratuito'
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, nome, email, role, ativo, plano)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', NEW.raw_user_meta_data->>'nome', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.email, ''),
    'user',
    true,
    'gratuito'
  )
  ON CONFLICT (id) DO UPDATE SET
    nome = EXCLUDED.nome,
    email = EXCLUDED.email;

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

-- 2. CONFIGURACOES GLOBAIS (chave/valor, somente administradores escrevem)
CREATE TABLE IF NOT EXISTS public.configuracoes_globais (
  chave TEXT PRIMARY KEY,
  valor JSONB NOT NULL DEFAULT 'false'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.configuracoes_globais ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "configuracoes_globais_select_publico" ON public.configuracoes_globais;
CREATE POLICY "configuracoes_globais_select_publico" ON public.configuracoes_globais
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "configuracoes_globais_insert_admin" ON public.configuracoes_globais;
CREATE POLICY "configuracoes_globais_insert_admin" ON public.configuracoes_globais
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "configuracoes_globais_update_admin" ON public.configuracoes_globais;
CREATE POLICY "configuracoes_globais_update_admin" ON public.configuracoes_globais
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

INSERT INTO public.configuracoes_globais (chave, valor)
VALUES ('permitir_cadastro_publico', 'false'::jsonb)
ON CONFLICT (chave) DO NOTHING;

-- 3. ISOLAMENTO: transações só podem apontar para contas do próprio usuário
DROP POLICY IF EXISTS "transacoes_insert_own" ON public.transacoes;
CREATE POLICY "transacoes_insert_own" ON public.transacoes
  FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid()
    AND (conta_id IS NULL OR EXISTS (
      SELECT 1 FROM public.contas c WHERE c.id = conta_id AND c.user_id = auth.uid()
    ))
  );

DROP POLICY IF EXISTS "transacoes_update_own" ON public.transacoes;
CREATE POLICY "transacoes_update_own" ON public.transacoes
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND (conta_id IS NULL OR EXISTS (
      SELECT 1 FROM public.contas c WHERE c.id = conta_id AND c.user_id = auth.uid()
    ))
  );

-- 4. ISOLAMENTO: a chave de API só é lida pelo próprio dono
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
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;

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

REVOKE EXECUTE ON FUNCTION public.obter_configuracao_ia(UUID, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.salvar_configuracao_ia(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
