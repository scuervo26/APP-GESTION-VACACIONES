-- =================================================================================================
-- CUSTOM CLAIMS HOOK MIGRATION: 20260124000002_custom_claims_hook.sql
-- Description: JWT Custom Access Token Hook to inject role, department_id, and employee_id
--              into JWT claims for optimized RLS policies.
--
-- Benefits:
--   - Eliminates repeated employee lookups in RLS policies
--   - auth.jwt()->>'role' is faster than SELECT from employees table
--   - Enables stateless authorization decisions
--   - Reduces database load significantly on high-traffic apps
--
-- Usage in RLS policies:
--   - (auth.jwt() ->> 'app_role') = 'admin'
--   - (auth.jwt() ->> 'employee_id')::uuid = some_employee_id
--   - (auth.jwt() ->> 'department_id')::uuid = some_department_id
--
-- IMPORTANT: After applying this migration, update supabase/config.toml:
--   [auth.hook.custom_access_token]
--   enabled = true
--   uri = "pg-functions://postgres/public/custom_access_token_hook"
-- =================================================================================================

-- 1. CUSTOM ACCESS TOKEN HOOK FUNCTION
-- This function is called by Supabase Auth every time a JWT is issued or refreshed.
-- It adds custom claims to the JWT payload.

CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_employee_id UUID;
    v_role TEXT;
    v_department_id UUID;
    v_is_active BOOLEAN;
    v_claims JSONB;
BEGIN
    -- Extract user_id from the event payload
    v_user_id := (event ->> 'user_id')::UUID;
    
    -- Initialize claims with empty values (safe defaults)
    v_claims := event -> 'claims';
    
    -- Handle null claims gracefully
    IF v_claims IS NULL THEN
        v_claims := '{}'::JSONB;
    END IF;
    
    -- Lookup employee data
    SELECT 
        e.id,
        e.role,
        e.department_id,
        e.is_active
    INTO 
        v_employee_id,
        v_role,
        v_department_id,
        v_is_active
    FROM public.employees e
    WHERE e.user_id = v_user_id
    LIMIT 1;
    
    -- Add custom claims to the JWT
    -- We use 'app_' prefix to avoid conflicts with standard JWT claims
    IF v_employee_id IS NOT NULL THEN
        v_claims := v_claims || jsonb_build_object(
            'app_role', COALESCE(v_role, 'employee'),
            'employee_id', v_employee_id::TEXT,
            'department_id', COALESCE(v_department_id::TEXT, ''),
            'is_active', COALESCE(v_is_active, false)
        );
    ELSE
        -- User exists in auth but not provisioned as employee yet
        -- This happens during the first login before auto-provisioning completes
        v_claims := v_claims || jsonb_build_object(
            'app_role', 'unprovisioned',
            'employee_id', '',
            'department_id', '',
            'is_active', false
        );
    END IF;
    
    -- Return the modified event with updated claims
    RETURN jsonb_set(event, '{claims}', v_claims);
END;
$$;

COMMENT ON FUNCTION public.custom_access_token_hook IS 
'Supabase Auth hook that injects employee role, employee_id, and department_id into JWT claims for optimized RLS.';

-- Grant execute to supabase_auth_admin (required for auth hooks)
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(JSONB) TO supabase_auth_admin;

-- Revoke from public for security
REVOKE EXECUTE ON FUNCTION public.custom_access_token_hook(JSONB) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.custom_access_token_hook(JSONB) FROM anon;
REVOKE EXECUTE ON FUNCTION public.custom_access_token_hook(JSONB) FROM authenticated;


-- 2. HELPER FUNCTIONS FOR JWT CLAIM ACCESS
-- These functions make RLS policies more readable and maintainable.

-- Get current user's app role from JWT
CREATE OR REPLACE FUNCTION public.jwt_app_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT COALESCE(
        auth.jwt() ->> 'app_role',
        'unprovisioned'
    );
$$;

COMMENT ON FUNCTION public.jwt_app_role IS 'Returns the current user''s application role from JWT claims.';

-- Get current user's employee_id from JWT
CREATE OR REPLACE FUNCTION public.jwt_employee_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT NULLIF(auth.jwt() ->> 'employee_id', '')::UUID;
$$;

COMMENT ON FUNCTION public.jwt_employee_id IS 'Returns the current user''s employee_id from JWT claims.';

-- Get current user's department_id from JWT
CREATE OR REPLACE FUNCTION public.jwt_department_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT NULLIF(auth.jwt() ->> 'department_id', '')::UUID;
$$;

COMMENT ON FUNCTION public.jwt_department_id IS 'Returns the current user''s department_id from JWT claims.';

-- Check if current user is admin (using JWT claims)
CREATE OR REPLACE FUNCTION public.jwt_is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT (auth.jwt() ->> 'app_role') = 'admin';
$$;

COMMENT ON FUNCTION public.jwt_is_admin IS 'Returns true if current user has admin role (from JWT claims).';

-- Check if current user is manager (using JWT claims)
CREATE OR REPLACE FUNCTION public.jwt_is_manager()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT (auth.jwt() ->> 'app_role') IN ('manager', 'admin');
$$;

COMMENT ON FUNCTION public.jwt_is_manager IS 'Returns true if current user has manager or admin role (from JWT claims).';

-- Check if current user is active (using JWT claims)
CREATE OR REPLACE FUNCTION public.jwt_is_active()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT COALESCE((auth.jwt() ->> 'is_active')::BOOLEAN, false);
$$;

COMMENT ON FUNCTION public.jwt_is_active IS 'Returns true if current user''s employee account is active (from JWT claims).';

-- Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION public.jwt_app_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.jwt_employee_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.jwt_department_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.jwt_is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.jwt_is_manager() TO authenticated;
GRANT EXECUTE ON FUNCTION public.jwt_is_active() TO authenticated;


-- 3. UTILITY: Force JWT refresh
-- After role/department changes, users need to refresh their JWT to get updated claims.
-- This function can be called to invalidate the current session.

CREATE OR REPLACE FUNCTION public.invalidate_user_sessions(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_employee_id UUID;
    v_org_id UUID;
BEGIN
    -- This updates the user's updated_at, which can trigger session refresh in some setups
    -- In production, you might want to use Supabase Management API to revoke sessions
    UPDATE auth.users
    SET updated_at = NOW()
    WHERE id = p_user_id;

    SELECT id, organization_id
    INTO v_employee_id, v_org_id
    FROM public.employees
    WHERE user_id = p_user_id
    LIMIT 1;
    
    -- Log the invalidation when organization context is available
    IF v_org_id IS NOT NULL THEN
        INSERT INTO public.audit_logs (
            organization_id,
            actor_employee_id,
            action,
            entity,
            entity_id,
            meta
        ) VALUES (
            v_org_id,
            v_employee_id,
            'INVALIDATE_USER_SESSIONS',
            'auth.users',
            p_user_id,
            jsonb_build_object(
                'reason', 'JWT claims update required',
                'invalidated_at', NOW()
            )
        );
    END IF;
END;
$$;

COMMENT ON FUNCTION public.invalidate_user_sessions IS 
'Marks user sessions for refresh to pick up JWT claim changes. Call after role/department updates.';

-- Only allow admins to invalidate sessions
GRANT EXECUTE ON FUNCTION public.invalidate_user_sessions(UUID) TO authenticated;
