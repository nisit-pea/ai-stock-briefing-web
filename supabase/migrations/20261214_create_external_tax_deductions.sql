-- Create table for synced external tax deductions (e.g. from My Ledger)
CREATE TABLE IF NOT EXISTS public.external_tax_deductions (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    source       TEXT NOT NULL DEFAULT 'my-ledger',
    tax_year     INTEGER NOT NULL,
    tax_category TEXT NOT NULL CHECK (
        tax_category IN (
            'easy_e_receipt',
            'donation',
            'insurance',
            'investment_fund',
            'other'
        )
    ),
    net_amount   NUMERIC(12, 2) NOT NULL DEFAULT 0,
    item_count   INTEGER NOT NULL DEFAULT 0,
    is_enabled   BOOLEAN NOT NULL DEFAULT true,
    synced_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT external_tax_deductions_unique_key
        UNIQUE (user_id, source, tax_year, tax_category)
);

-- Index for fast per-user, per-year queries
CREATE INDEX IF NOT EXISTS idx_external_tax_deductions_user_year
    ON public.external_tax_deductions (user_id, tax_year);

-- Enable Row-Level Security (owner-only access via auth.uid() = user_id)
ALTER TABLE public.external_tax_deductions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "external_tax_deductions_select_own" ON public.external_tax_deductions;
CREATE POLICY "external_tax_deductions_select_own"
    ON public.external_tax_deductions
    FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "external_tax_deductions_insert_own" ON public.external_tax_deductions;
CREATE POLICY "external_tax_deductions_insert_own"
    ON public.external_tax_deductions
    FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "external_tax_deductions_update_own" ON public.external_tax_deductions;
CREATE POLICY "external_tax_deductions_update_own"
    ON public.external_tax_deductions
    FOR UPDATE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "external_tax_deductions_delete_own" ON public.external_tax_deductions;
CREATE POLICY "external_tax_deductions_delete_own"
    ON public.external_tax_deductions
    FOR DELETE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE
    ON public.external_tax_deductions
    TO authenticated, service_role;
