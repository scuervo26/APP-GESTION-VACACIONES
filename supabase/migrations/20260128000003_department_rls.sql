-- =================================================================================================
-- DEPARTMENT RLS POLICIES MIGRATION: 20260128000003_department_rls.sql
-- Description: Row Level Security policies for department hierarchy.
-- =================================================================================================

-- 1. ENSURE RLS IS ENABLED
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments FORCE ROW LEVEL SECURITY;

-- 2. DROP EXISTING POLICIES (if any)
DROP POLICY IF EXISTS "departments_select_policy" ON public.departments;
DROP POLICY IF EXISTS "departments_insert_policy" ON public.departments;
DROP POLICY IF EXISTS "departments_update_policy" ON public.departments;
DROP POLICY IF EXISTS "departments_delete_policy" ON public.departments;
DROP POLICY IF EXISTS "Authenticated users can view departments" ON public.departments;

-- 3. SELECT: All authenticated users in the organization can view departments
CREATE POLICY "departments_select_policy"
ON public.departments FOR SELECT
TO authenticated
USING (organization_id = public.jwt_org_id());

-- 4. INSERT: Only owner and admin can create departments
CREATE POLICY "departments_insert_policy"
ON public.departments FOR INSERT
TO authenticated
WITH CHECK (
    organization_id = public.jwt_org_id()
    AND public.jwt_is_admin()
);

-- 5. UPDATE: Only owner and admin can update departments
CREATE POLICY "departments_update_policy"
ON public.departments FOR UPDATE
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND public.jwt_is_admin()
)
WITH CHECK (
    organization_id = public.jwt_org_id()
    AND public.jwt_is_admin()
);

-- 6. DELETE: Only owner and admin can delete departments
CREATE POLICY "departments_delete_policy"
ON public.departments FOR DELETE
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND public.jwt_is_admin()
);
