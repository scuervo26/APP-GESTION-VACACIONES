-- =================================================================================================
-- HOLIDAYS TABLE MIGRATION: 20260124000005_holidays_table.sql
-- Description: Company holidays table for accurate vacation day calculations.
--
-- Features:
--   - Store company-wide holidays
--   - Support for recurring annual holidays
--   - Holiday type classification
--   - Used by vacation day calculation logic to exclude holidays
--
-- Usage:
--   - Call calculate_business_days() to get accurate vacation day counts
--   - Holidays are excluded from vacation duration calculations
-- =================================================================================================

-- 1. HOLIDAYS TABLE
CREATE TABLE public.holidays (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    date DATE NOT NULL,
    -- Holiday type for categorization
    type TEXT NOT NULL DEFAULT 'national' CHECK (type IN (
        'national',      -- National/public holidays
        'regional',      -- Regional/state holidays
        'company',       -- Company-specific holidays
        'observance'     -- Optional observance (may not be day off)
    )),
    -- For annual recurring holidays like Christmas, New Year, etc.
    is_recurring BOOLEAN NOT NULL DEFAULT false,
    -- Description or additional info
    description TEXT,
    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Unique constraint: one holiday per date (or per date+type for flexibility)
    CONSTRAINT holidays_date_unique UNIQUE (date)
);

-- Comments
COMMENT ON TABLE public.holidays IS 'Company holidays excluded from vacation day calculations.';
COMMENT ON COLUMN public.holidays.is_recurring IS 'If true, this holiday occurs every year on the same date.';
COMMENT ON COLUMN public.holidays.type IS 'Classification of the holiday for reporting purposes.';

-- Indexes
CREATE INDEX idx_holidays_date ON public.holidays(date);
CREATE INDEX idx_holidays_year ON public.holidays(EXTRACT(YEAR FROM date));
CREATE INDEX idx_holidays_recurring ON public.holidays(is_recurring) WHERE is_recurring = true;

-- Updated_at trigger
CREATE TRIGGER set_holidays_updated_at
    BEFORE UPDATE ON public.holidays
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();


-- 2. RLS POLICIES
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;

-- SELECT: All authenticated users can view holidays
CREATE POLICY "holidays_select_policy"
ON public.holidays FOR SELECT
TO authenticated
USING (true);

-- INSERT: Admin only
CREATE POLICY "holidays_insert_policy"
ON public.holidays FOR INSERT
TO authenticated
WITH CHECK (public.jwt_is_admin());

-- UPDATE: Admin only
CREATE POLICY "holidays_update_policy"
ON public.holidays FOR UPDATE
TO authenticated
USING (public.jwt_is_admin())
WITH CHECK (public.jwt_is_admin());

-- DELETE: Admin only
CREATE POLICY "holidays_delete_policy"
ON public.holidays FOR DELETE
TO authenticated
USING (public.jwt_is_admin());


-- 3. HELPER FUNCTIONS

-- Check if a specific date is a holiday
CREATE OR REPLACE FUNCTION public.is_holiday(p_date DATE)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.holidays
        WHERE date = p_date
        AND type != 'observance'  -- Observances don't count as days off
    );
$$;

COMMENT ON FUNCTION public.is_holiday IS 'Returns true if the given date is a company holiday.';
GRANT EXECUTE ON FUNCTION public.is_holiday(DATE) TO authenticated;


-- Check if a specific date is a weekend (Saturday or Sunday)
CREATE OR REPLACE FUNCTION public.is_weekend(p_date DATE)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT EXTRACT(DOW FROM p_date) IN (0, 6);  -- 0 = Sunday, 6 = Saturday
$$;

COMMENT ON FUNCTION public.is_weekend IS 'Returns true if the given date is a weekend (Saturday or Sunday).';
GRANT EXECUTE ON FUNCTION public.is_weekend(DATE) TO authenticated;


-- Calculate business days between two dates (excluding weekends and holidays)
CREATE OR REPLACE FUNCTION public.calculate_business_days(
    p_start_date DATE,
    p_end_date DATE
)
RETURNS INT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INT := 0;
    v_current_date DATE := p_start_date;
BEGIN
    -- Validate input
    IF p_start_date > p_end_date THEN
        RAISE EXCEPTION 'Start date must be before or equal to end date';
    END IF;
    
    -- Loop through each day in the range
    WHILE v_current_date <= p_end_date LOOP
        -- Count day if it's not a weekend and not a holiday
        IF NOT public.is_weekend(v_current_date) AND NOT public.is_holiday(v_current_date) THEN
            v_count := v_count + 1;
        END IF;
        v_current_date := v_current_date + 1;
    END LOOP;
    
    RETURN v_count;
END;
$$;

COMMENT ON FUNCTION public.calculate_business_days IS 
'Calculates the number of business days between two dates, excluding weekends and company holidays.';
GRANT EXECUTE ON FUNCTION public.calculate_business_days(DATE, DATE) TO authenticated;


-- Get all holidays for a specific year
CREATE OR REPLACE FUNCTION public.get_holidays_for_year(p_year INT)
RETURNS TABLE (
    id UUID,
    name TEXT,
    date DATE,
    type TEXT,
    is_recurring BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT 
        h.id,
        h.name,
        h.date,
        h.type,
        h.is_recurring
    FROM public.holidays h
    WHERE EXTRACT(YEAR FROM h.date) = p_year
    ORDER BY h.date;
$$;

COMMENT ON FUNCTION public.get_holidays_for_year IS 'Returns all holidays for a specific year.';
GRANT EXECUTE ON FUNCTION public.get_holidays_for_year(INT) TO authenticated;


-- Generate recurring holidays for a new year
CREATE OR REPLACE FUNCTION public.generate_recurring_holidays(p_year INT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INT := 0;
    v_holiday RECORD;
BEGIN
    -- Check if caller is admin
    IF NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Only admins can generate recurring holidays';
    END IF;
    
    -- Get all recurring holidays and create entries for the new year
    FOR v_holiday IN 
        SELECT DISTINCT name, type, EXTRACT(MONTH FROM date)::INT AS month, EXTRACT(DAY FROM date)::INT AS day
        FROM public.holidays
        WHERE is_recurring = true
    LOOP
        BEGIN
            INSERT INTO public.holidays (name, date, type, is_recurring, description)
            VALUES (
                v_holiday.name,
                make_date(p_year, v_holiday.month, v_holiday.day),
                v_holiday.type,
                true,
                'Auto-generated from recurring holiday'
            );
            v_count := v_count + 1;
        EXCEPTION
            WHEN unique_violation THEN
                -- Holiday already exists for this date, skip
                NULL;
            WHEN datetime_field_overflow THEN
                -- Invalid date (e.g., Feb 30), skip
                NULL;
        END;
    END LOOP;
    
    -- Log the generation
    INSERT INTO public.audit_logs (
        actor_employee_id,
        action,
        entity,
        entity_id,
        meta
    ) VALUES (
        public.jwt_employee_id(),
        'GENERATE_RECURRING_HOLIDAYS',
        'holidays',
        gen_random_uuid(),
        jsonb_build_object(
            'year', p_year,
            'holidays_created', v_count,
            'generated_at', NOW()
        )
    );
    
    RETURN v_count;
END;
$$;

COMMENT ON FUNCTION public.generate_recurring_holidays IS 
'Generates holiday entries for a new year based on recurring holidays. Admin only.';
GRANT EXECUTE ON FUNCTION public.generate_recurring_holidays(INT) TO authenticated;


-- 4. SEED DATA: Common Spanish holidays (example)
-- These are inserted as recurring holidays for demonstration

INSERT INTO public.holidays (name, date, type, is_recurring, description) VALUES
    ('Ano Nuevo', '2026-01-01', 'national', true, 'New Year''s Day'),
    ('Dia de Reyes', '2026-01-06', 'national', true, 'Epiphany / Three Kings Day'),
    ('Viernes Santo', '2026-04-03', 'national', false, 'Good Friday (date varies by year)'),
    ('Dia del Trabajo', '2026-05-01', 'national', true, 'Labour Day'),
    ('Asuncion de la Virgen', '2026-08-15', 'national', true, 'Assumption of Mary'),
    ('Fiesta Nacional de Espana', '2026-10-12', 'national', true, 'National Day of Spain'),
    ('Todos los Santos', '2026-11-01', 'national', true, 'All Saints'' Day'),
    ('Dia de la Constitucion', '2026-12-06', 'national', true, 'Constitution Day'),
    ('Inmaculada Concepcion', '2026-12-08', 'national', true, 'Immaculate Conception'),
    ('Navidad', '2026-12-25', 'national', true, 'Christmas Day')
ON CONFLICT (date) DO NOTHING;


-- 5. ENABLE REALTIME (optional)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.holidays';
    END IF;
EXCEPTION
    WHEN duplicate_object THEN
        NULL;
END;
$$;
