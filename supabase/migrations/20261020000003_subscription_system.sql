-- ==============================================================================
-- TradeJournal Subscription & TRX Payment Schema
-- Version: 20261020000003
-- ==============================================================================

-- 1. Ensure role column exists on profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';

-- Set admin role for project owner
UPDATE public.profiles
SET role = 'admin'
WHERE id IN (
    SELECT id FROM auth.users WHERE email = 'aduranamaka@gmail.com'
);

-- 2. PAYMENT SETTINGS TABLE (Stores configurable Tron TRX receiving wallet)
CREATE TABLE IF NOT EXISTS public.payment_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key TEXT UNIQUE NOT NULL,
    value TEXT NOT NULL,
    description TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.payment_settings (key, value, description)
VALUES 
    ('default_trx_wallet', 'TV7dotD2SuDbYGSzyUQnZGwzx4LLK948iq', 'TRON (TRC20) Receiving Wallet Address for Subscriptions')
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value, updated_at = NOW();

ALTER TABLE public.payment_settings ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'payment_settings' AND policyname = 'Anyone authenticated can view payment settings'
    ) THEN
        CREATE POLICY "Anyone authenticated can view payment settings"
            ON public.payment_settings FOR SELECT
            TO authenticated
            USING (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'payment_settings' AND policyname = 'Admins can manage payment settings'
    ) THEN
        CREATE POLICY "Admins can manage payment settings"
            ON public.payment_settings FOR ALL
            TO authenticated
            USING (
                EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
                OR (auth.jwt() ->> 'email') = 'aduranamaka@gmail.com'
            );
    END IF;
END $$;

-- 3. SUBSCRIPTION PLANS TABLE (Authoritative server-side plan definitions & pricing)
CREATE TABLE IF NOT EXISTS public.subscription_plans (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    duration_months INT NOT NULL,
    price_trx NUMERIC(10,2) NOT NULL,
    equivalent_monthly_trx NUMERIC(10,2) NOT NULL,
    savings_percent INT NOT NULL DEFAULT 0,
    is_best_value BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.subscription_plans (id, name, duration_months, price_trx, equivalent_monthly_trx, savings_percent, is_best_value, is_active)
VALUES 
    ('1_month', 'پلن ۱ ماهه', 1, 39.00, 39.00, 0, FALSE, TRUE),
    ('3_months', 'پلن ۳ ماهه', 3, 109.00, 36.33, 7, FALSE, TRUE),
    ('1_year', 'پلن ۱ ساله', 12, 350.00, 29.17, 25, TRUE, TRUE)
ON CONFLICT (id) DO UPDATE
SET 
    price_trx = EXCLUDED.price_trx,
    equivalent_monthly_trx = EXCLUDED.equivalent_monthly_trx,
    savings_percent = EXCLUDED.savings_percent,
    is_best_value = EXCLUDED.is_best_value,
    is_active = EXCLUDED.is_active;

ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'subscription_plans' AND policyname = 'Anyone can view active subscription plans'
    ) THEN
        CREATE POLICY "Anyone can view active subscription plans"
            ON public.subscription_plans FOR SELECT
            USING (is_active = true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'subscription_plans' AND policyname = 'Admins can manage subscription plans'
    ) THEN
        CREATE POLICY "Admins can manage subscription plans"
            ON public.subscription_plans FOR ALL
            TO authenticated
            USING (
                EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
                OR (auth.jwt() ->> 'email') = 'aduranamaka@gmail.com'
            );
    END IF;
END $$;

-- 4. SUBSCRIPTION ORDERS TABLE
CREATE TABLE IF NOT EXISTS public.subscription_orders (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    user_email TEXT,
    plan_id TEXT NOT NULL REFERENCES public.subscription_plans(id),
    plan_name TEXT NOT NULL,
    duration_months INT NOT NULL,
    price_trx NUMERIC(10,2) NOT NULL,
    wallet_address TEXT NOT NULL,
    txid TEXT,
    status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment', 'pending_review', 'approved', 'rejected')),
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    txid_submitted_at TIMESTAMPTZ,
    reviewed_at TIMESTAMPTZ,
    reviewed_by UUID,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Unique constraint preventing duplicate TXID submission
CREATE UNIQUE INDEX IF NOT EXISTS uq_subscription_orders_txid
    ON public.subscription_orders (txid)
    WHERE txid IS NOT NULL AND txid <> '';

CREATE INDEX IF NOT EXISTS idx_subscription_orders_user_id ON public.subscription_orders (user_id);
CREATE INDEX IF NOT EXISTS idx_subscription_orders_status ON public.subscription_orders (status);
CREATE INDEX IF NOT EXISTS idx_subscription_orders_created_at ON public.subscription_orders (created_at DESC);

ALTER TABLE public.subscription_orders ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    -- Users can view their own orders; Admins can view all orders
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'subscription_orders' AND policyname = 'Users and Admins can view orders'
    ) THEN
        CREATE POLICY "Users and Admins can view orders"
            ON public.subscription_orders FOR SELECT
            TO authenticated
            USING (
                auth.uid() = user_id
                OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
                OR (auth.jwt() ->> 'email') = 'aduranamaka@gmail.com'
            );
    END IF;

    -- Users can create their own order with pending_payment status
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'subscription_orders' AND policyname = 'Users can insert own orders'
    ) THEN
        CREATE POLICY "Users can insert own orders"
            ON public.subscription_orders FOR INSERT
            TO authenticated
            WITH CHECK (
                auth.uid() = user_id
                AND status = 'pending_payment'
            );
    END IF;

    -- Users can update TXID and transition status from pending_payment to pending_review
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'subscription_orders' AND policyname = 'Users can submit TXID on own pending orders'
    ) THEN
        CREATE POLICY "Users can submit TXID on own pending orders"
            ON public.subscription_orders FOR UPDATE
            TO authenticated
            USING (
                auth.uid() = user_id
                AND status = 'pending_payment'
            )
            WITH CHECK (
                auth.uid() = user_id
                AND status IN ('pending_payment', 'pending_review')
            );
    END IF;

    -- Admins can update any order (to approve or reject)
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'subscription_orders' AND policyname = 'Admins can update orders'
    ) THEN
        CREATE POLICY "Admins can update orders"
            ON public.subscription_orders FOR UPDATE
            TO authenticated
            USING (
                EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
                OR (auth.jwt() ->> 'email') = 'aduranamaka@gmail.com'
            );
    END IF;
END $$;
