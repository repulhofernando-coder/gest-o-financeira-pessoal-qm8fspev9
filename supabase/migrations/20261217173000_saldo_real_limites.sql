-- Saldo Real no Banco (Posição Consolidada) e Limites de Crédito (Cheque Especial / Cartão)
-- Extraídos da importação de extratos (Itaú) — nunca viram lançamentos.

-- 1. Saldo real na conta corrente (alimenta o card "Saldo Real no Banco" do Dashboard)
ALTER TABLE public.contas
  ADD COLUMN IF NOT EXISTS saldo_real numeric;

-- 2. Limites de crédito por produto, isolados por user_id
CREATE TABLE IF NOT EXISTS public.limites_credito (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  produto text NOT NULL CHECK (produto IN ('cheque_especial', 'cartao_credito')),
  limite_total numeric NOT NULL DEFAULT 0,
  limite_utilizado numeric NOT NULL DEFAULT 0,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_limites_credito_user ON public.limites_credito (user_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_limites_credito_user_produto'
  ) THEN
    ALTER TABLE public.limites_credito
      ADD CONSTRAINT uq_limites_credito_user_produto UNIQUE (user_id, produto);
  END IF;
END $$;

ALTER TABLE public.limites_credito ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "limites_select_own" ON public.limites_credito;
CREATE POLICY "limites_select_own" ON public.limites_credito
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "limites_insert_own" ON public.limites_credito;
CREATE POLICY "limites_insert_own" ON public.limites_credito
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "limites_update_own" ON public.limites_credito;
CREATE POLICY "limites_update_own" ON public.limites_credito
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "limites_delete_own" ON public.limites_credito;
CREATE POLICY "limites_delete_own" ON public.limites_credito
  FOR DELETE TO authenticated USING (auth.uid() = user_id);
