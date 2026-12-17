-- Cleanup duplicate contas for initial seed if any
WITH duplicates AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id, nome ORDER BY created_at ASC) as rnum
  FROM public.contas
)
DELETE FROM public.contas
WHERE id IN (SELECT id FROM duplicates WHERE rnum > 1);

-- Add unique constraint on contas (user_id, nome)
ALTER TABLE public.contas DROP CONSTRAINT IF EXISTS uq_contas_user_nome;
ALTER TABLE public.contas ADD CONSTRAINT uq_contas_user_nome UNIQUE (user_id, nome);
