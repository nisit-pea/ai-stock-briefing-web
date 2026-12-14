-- Create table for synced external gross income & withholding tax (e.g. from My Ledger)
CREATE TABLE IF NOT EXISTS public.external_withholding_tax (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    source       TEXT NOT NULL DEFAULT 'my-ledger',
    tax_year     INTEGER NOT NULL,
    gross_income NUMERIC(12, 2) NOT NULL DEFAULT 0,
    wht_amount   NUMERIC(12, 2) NOT NULL DEFAULT 0,
    item_count   INTEGER NOT NULL DEFAULT 0,
    is_enabled   BOOLEAN NOT NULL DEFAULT true,
    synced_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT external_withholding_tax_unique_key
        UNIQUE (user_id, source, tax_year)
);

-- Index for fast per-user, per-year queries
CREATE INDEX IF NOT EXISTS idx_external_withholding_tax_user_year
    ON public.external_withholding_tax (user_id, tax_year);

-- Enable Row-Level Security (owner-only access via auth.uid() = user_id)
ALTER TABLE public.external_withholding_tax ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "external_withholding_tax_select_own" ON public.external_withholding_tax;
CREATE POLICY "external_withholding_tax_select_own"
    ON public.external_withholding_tax
    FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "external_withholding_tax_insert_own" ON public.external_withholding_tax;
CREATE POLICY "external_withholding_tax_insert_own"
    ON public.external_withholding_tax
    FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "external_withholding_tax_update_own" ON public.external_withholding_tax;
CREATE POLICY "external_withholding_tax_update_own"
    ON public.external_withholding_tax
    FOR UPDATE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "external_withholding_tax_delete_own" ON public.external_withholding_tax;
CREATE POLICY "external_withholding_tax_delete_own"
    ON public.external_withholding_tax
    FOR DELETE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE
    ON public.external_withholding_tax
    TO authenticated, service_role;
