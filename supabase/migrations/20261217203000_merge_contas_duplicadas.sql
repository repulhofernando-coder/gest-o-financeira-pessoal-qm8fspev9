-- =====================================================================
-- MERGE de contas duplicadas + correção do saldo_real gravado na conta errada
--
-- Diagnóstico: o usuário relatou "a conta está negativa e o sistema deixou
-- de contabilizar algo". A importação de extrato gravava saldo_real e (em
-- execuções anteriores à constraint uq_contas_user_nome) criava contas
-- duplicadas por (user_id, nome). Cenários corrigidos aqui:
--
-- 1) Duplicatas de conta por (user_id, nome): mantém UMA conta (a que tem
--    mais transações; empate = mais antiga), re-aponta transacoes.conta_id,
--    consolida o saldo_real não-nulo nela e exclui as linhas vazias.
-- 2) Saldo_real copiado para uma conta corrente SEM lançamentos quando outra
--    conta corrente do mesmo usuário TEM lançamentos e o MESMO valor
--    (cópia do extrato de outra conta): zera o saldo da conta vazia.
--
-- Idempotente: pode rodar quantas vezes forem necessárias sem efeito extra.
-- NÃO altera transações (valores, categorias, tipo) — apenas o vínculo conta_id.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Merge das duplicatas de contas por (user_id, nome)
-- ---------------------------------------------------------------------
DO $$
DECLARE
  dup record;
  keeper_id uuid;
BEGIN
  FOR dup IN
    SELECT user_id, nome
    FROM public.contas
    GROUP BY user_id, nome
    HAVING count(*) > 1
  LOOP
    -- Conta a manter: a com mais transações; empate: a mais antiga
    SELECT c.id INTO keeper_id
    FROM public.contas c
    LEFT JOIN public.transacoes t ON t.conta_id = c.id
    WHERE c.user_id = dup.user_id
      AND c.nome = dup.nome
    GROUP BY c.id, c.created_at
    ORDER BY count(t.id) DESC, c.created_at ASC, c.id ASC
    LIMIT 1;

    -- Re-aponta todas as transações das duplicatas para a conta mantida
    UPDATE public.transacoes t
    SET conta_id = keeper_id
    WHERE t.conta_id IN (
      SELECT c.id
      FROM public.contas c
      WHERE c.user_id = dup.user_id
        AND c.nome = dup.nome
        AND c.id <> keeper_id
    );

    -- Consolida o saldo_real: se a conta mantida está sem saldo, adota o
    -- valor não-nulo mais recente entre as duplicatas
    UPDATE public.contas k
    SET saldo_real = (
      SELECT d.saldo_real
      FROM public.contas d
      WHERE d.user_id = dup.user_id
        AND d.nome = dup.nome
        AND d.id <> keeper_id
        AND d.saldo_real IS NOT NULL
      ORDER BY d.created_at DESC, d.id DESC
      LIMIT 1
    )
    WHERE k.id = keeper_id
      AND k.saldo_real IS NULL;

    -- Exclui as linhas duplicadas (já sem transações vinculadas)
    DELETE FROM public.contas c
    WHERE c.user_id = dup.user_id
      AND c.nome = dup.nome
      AND c.id <> keeper_id;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------
-- 2) Zera saldo_real de conta corrente vazia que recebeu (por engano, na
--    importação) o mesmo saldo da conta corrente que tem os lançamentos
-- ---------------------------------------------------------------------
UPDATE public.contas vazia
SET saldo_real = NULL
FROM public.contas ativa
WHERE vazia.user_id = ativa.user_id
  AND vazia.id <> ativa.id
  AND vazia.tipo = 'conta_corrente'
  AND ativa.tipo = 'conta_corrente'
  AND vazia.saldo_real IS NOT NULL
  AND vazia.saldo_real = ativa.saldo_real
  AND NOT EXISTS (SELECT 1 FROM public.transacoes t WHERE t.conta_id = vazia.id)
  AND EXISTS (SELECT 1 FROM public.transacoes t WHERE t.conta_id = ativa.id);
