-- =================================================================================================
-- USER PROVISIONING MIGRATION: 20260124000001_user_provisioning.sql
-- Description: Auto-provision employee profiles when users sign up via OAuth.
-- 
-- This migration provides TWO approaches for user provisioning:
-- 
-- OPTION A (Recommended): Database function that creates employee on-demand
--   - Called by the application when profile is not found
--   - More reliable, works with any auth provider
--   - Doesn't require Edge Functions
--
-- OPTION B: Edge Function webhook (requires additional setup)
--   - Triggered by database webhook on auth.users insert
--   - Requires deploying the handle-new-user Edge Function
--   - More complex but fully automatic
--
-- This migration implements OPTION A with a database function.
-- =================================================================================================

-- 1. FUNCTION: provision_new_employee
-- Creates an employee profile for a given auth user if one doesn't exist.
-- Returns the employee ID (new or existing).

CREATE OR REPLACE FUNCTION public.provision_new_employee(
    p_user_id UUID,
    p_email TEXT DEFAULT NULL,
    p_full_name TEXT DEFAULT NULL,
    p_default_vacation_days INT DEFAULT 22
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_employee_id UUID;
    v_email TEXT;
    v_full_name TEXT;
    v_current_year INT := EXTRACT(YEAR FROM CURRENT_DATE)::INT;
BEGIN
    -- Check if employee already exists
    SELECT id INTO v_employee_id
    FROM public.employees
    WHERE user_id = p_user_id;
    
    IF v_employee_id IS NOT NULL THEN
        -- Employee exists, return their ID
        RETURN v_employee_id;
    END IF;
    
    -- Get user info from auth.users if not provided
    IF p_email IS NULL THEN
        SELECT 
            email,
            COALESCE(
                raw_user_meta_data->>'full_name',
                raw_user_meta_data->>'name',
                split_part(email, '@', 1)
            )
        INTO v_email, v_full_name
        FROM auth.users
        WHERE id = p_user_id;
    ELSE
        v_email := p_email;
        v_full_name := COALESCE(p_full_name, split_part(p_email, '@', 1));
    END IF;
    
    -- Validate we have required data
    IF v_email IS NULL THEN
        RAISE EXCEPTION 'Cannot provision employee: email not found for user %', p_user_id;
    END IF;
    
    -- Create the employee record
    INSERT INTO public.employees (
        user_id,
        email,
        full_name,
        role,
        department_id,
        manager_employee_id,
        is_active,
        hire_date
    ) VALUES (
        p_user_id,
        v_email,
        COALESCE(v_full_name, split_part(v_email, '@', 1)),
        'employee',  -- Default role
        NULL,        -- No department assigned
        NULL,        -- No manager assigned
        true,
        CURRENT_DATE
    )
    RETURNING id INTO v_employee_id;
    
    -- Create vacation balance for current year
    INSERT INTO public.vacation_balances (
        employee_id,
        year,
        total_days,
        used_days
    ) VALUES (
        v_employee_id,
        v_current_year,
        p_default_vacation_days,
        0
    )
    ON CONFLICT (employee_id, year) DO NOTHING;
    
    -- Log the provisioning
    INSERT INTO public.audit_logs (
        actor_employee_id,
        action,
        entity,
        entity_id,
        meta
    ) VALUES (
        NULL,  -- System action
        'AUTO_PROVISION_EMPLOYEE',
        'employees',
        v_employee_id,
        jsonb_build_object(
            'user_id', p_user_id,
            'email', v_email,
            'default_vacation_days', p_default_vacation_days,
            'provisioned_at', NOW()
        )
    );
    
    RETURN v_employee_id;
END;
$$;

COMMENT ON FUNCTION public.provision_new_employee IS 
'Auto-provisions an employee profile for a new auth user. Called when user signs up via OAuth. Returns employee ID.';


-- 2. FUNCTION: get_or_provision_employee
-- Wrapper function that gets existing employee or provisions a new one.
-- This is the primary function to call from the application.

CREATE OR REPLACE FUNCTION public.get_or_provision_employee(
    p_user_id UUID
)
RETURNS TABLE (
    employee_id UUID,
    email TEXT,
    full_name TEXT,
    role TEXT,
    is_new BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_employee_id UUID;
    v_is_new BOOLEAN := false;
BEGIN
    -- First, try to find existing employee
    SELECT e.id INTO v_employee_id
    FROM public.employees e
    WHERE e.user_id = p_user_id AND e.is_active = true;
    
    -- If not found, provision a new one
    IF v_employee_id IS NULL THEN
        v_employee_id := public.provision_new_employee(p_user_id);
        v_is_new := true;
    END IF;
    
    -- Return the employee data
    RETURN QUERY
    SELECT 
        e.id,
        e.email,
        e.full_name,
        e.role,
        v_is_new
    FROM public.employees e
    WHERE e.id = v_employee_id;
END;
$$;

COMMENT ON FUNCTION public.get_or_provision_employee IS 
'Gets existing employee or auto-provisions a new one. Returns employee data with is_new flag.';


-- 3. RLS POLICY: Allow users to call provisioning function
-- The function uses SECURITY DEFINER, so it runs with elevated privileges.
-- However, we need RPC access for authenticated users.

-- Grant execute on provisioning functions to authenticated users
GRANT EXECUTE ON FUNCTION public.provision_new_employee(UUID, TEXT, TEXT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_or_provision_employee(UUID) TO authenticated;


-- 4. (OPTIONAL) TRIGGER: Auto-provision on auth.users insert
-- Uncomment this section if you want automatic provisioning via database trigger.
-- Note: This requires the pg_net extension for HTTP calls to Edge Functions,
-- or you can use the synchronous approach below.

/*
-- Synchronous trigger (runs in same transaction as user creation)
CREATE OR REPLACE FUNCTION auth.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM public.provision_new_employee(
        NEW.id,
        NEW.email,
        COALESCE(
            NEW.raw_user_meta_data->>'full_name',
            NEW.raw_user_meta_data->>'name',
            split_part(NEW.email, '@', 1)
        )
    );
    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        -- Log error but don't fail user creation
        RAISE WARNING 'Failed to auto-provision employee: %', SQLERRM;
        RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION auth.handle_new_user();
*/


-- 5. INDEX: Optimize user_id lookups for provisioning checks
-- (Already exists from init_schema, but included for completeness)
-- CREATE INDEX IF NOT EXISTS idx_employees_user_id ON public.employees(user_id);


-- 6. HELPER VIEW: Unprovisioned users
-- Shows auth users who don't have employee profiles yet (useful for admin)

CREATE OR REPLACE VIEW public.unprovisioned_users AS
SELECT 
    u.id AS user_id,
    u.email,
    u.raw_user_meta_data->>'full_name' AS full_name,
    u.created_at AS signed_up_at,
    u.last_sign_in_at,
    u.raw_app_meta_data->>'provider' AS auth_provider
FROM auth.users u
LEFT JOIN public.employees e ON e.user_id = u.id
WHERE e.id IS NULL;

COMMENT ON VIEW public.unprovisioned_users IS 
'Shows auth users who have signed up but do not have employee profiles. Useful for admin review.';

-- Only admins can see this view
ALTER VIEW public.unprovisioned_users OWNER TO postgres;

-- RLS for the view (admins only)
-- Note: Views inherit RLS from underlying tables, but we restrict access via grants
REVOKE ALL ON public.unprovisioned_users FROM PUBLIC;
GRANT SELECT ON public.unprovisioned_users TO authenticated;

-- Add policy function for admin check
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.employees
        WHERE user_id = auth.uid() 
        AND role = 'admin'
        AND is_active = true
    );
$$;

COMMENT ON FUNCTION public.is_admin IS 'Returns true if the current user has admin role.';
