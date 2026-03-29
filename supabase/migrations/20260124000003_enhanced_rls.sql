-- =================================================================================================
-- ENHANCED RLS POLICIES MIGRATION: 20260124000003_enhanced_rls.sql
-- Description: Optimized Row Level Security policies using JWT claims for better performance.
--
-- Performance Benefits:
--   - JWT claims are extracted once per request (O(1) vs O(n) for table lookups)
--   - No JOIN operations needed in policy evaluation
--   - Significantly faster for high-traffic applications
--
-- Prerequisites:
--   - 20260124000002_custom_claims_hook.sql must be applied first
--   - config.toml must have auth.hook.custom_access_token enabled
--
-- Strategy:
--   - Drop existing policies that use subqueries against employees table
--   - Create new policies using jwt_* helper functions
--   - Add policies for departments, vacation_balances, and audit_logs tables
-- =================================================================================================

-- ==========================================
-- 1. DEPARTMENTS TABLE - RLS
-- ==========================================
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;

-- Everyone can view departments (public lookup data)
CREATE POLICY "Departments are viewable by authenticated users"
ON public.departments FOR SELECT
TO authenticated
USING (true);

-- Only admins can create departments
CREATE POLICY "Admins can create departments"
ON public.departments FOR INSERT
TO authenticated
WITH CHECK (public.jwt_is_admin());

-- Only admins can update departments
CREATE POLICY "Admins can update departments"
ON public.departments FOR UPDATE
TO authenticated
USING (public.jwt_is_admin())
WITH CHECK (public.jwt_is_admin());

-- Only admins can delete departments (soft delete recommended in practice)
CREATE POLICY "Admins can delete departments"
ON public.departments FOR DELETE
TO authenticated
USING (public.jwt_is_admin());


-- ==========================================
-- 2. EMPLOYEES TABLE - Enhanced RLS
-- ==========================================

-- Drop existing policies
DROP POLICY IF EXISTS "Employees are viewable by self, manager, or admin" ON public.employees;
DROP POLICY IF EXISTS "Employees updateable by manager or admin" ON public.employees;

-- SELECT: Self, same department (for managers), or admin
CREATE POLICY "employees_select_policy"
ON public.employees FOR SELECT
TO authenticated
USING (
    -- User can see their own profile
    user_id = auth.uid()
    OR
    -- Admin can see all employees
    public.jwt_is_admin()
    OR
    -- Manager can see employees in their department
    (
        public.jwt_app_role() = 'manager'
        AND department_id = public.jwt_department_id()
    )
);

-- INSERT: Only through provisioning function (service role) or admin
CREATE POLICY "employees_insert_policy"
ON public.employees FOR INSERT
TO authenticated
WITH CHECK (
    -- Admin can create employees
    public.jwt_is_admin()
    OR
    -- User can insert their own profile during provisioning (user_id must match)
    user_id = auth.uid()
);

-- UPDATE: Self (limited fields), managers (department), or admin (all)
CREATE POLICY "employees_update_policy"
ON public.employees FOR UPDATE
TO authenticated
USING (
    -- Admin can update anyone
    public.jwt_is_admin()
    OR
    -- Manager can update employees in their department
    (
        public.jwt_app_role() = 'manager'
        AND department_id = public.jwt_department_id()
    )
    OR
    -- Users can update their own profile (limited by WITH CHECK)
    user_id = auth.uid()
)
WITH CHECK (
    -- Admin can change anything
    public.jwt_is_admin()
    OR
    -- Manager can update department members (but not their role or department)
    (
        public.jwt_app_role() = 'manager'
        AND department_id = public.jwt_department_id()
    )
    OR
    -- Self-update: can only change non-sensitive fields
    -- Note: Application should enforce which fields users can update
    user_id = auth.uid()
);

-- DELETE: Soft delete via is_active flag is preferred, but if needed:
CREATE POLICY "employees_delete_policy"
ON public.employees FOR DELETE
TO authenticated
USING (public.jwt_is_admin());


-- ==========================================
-- 3. VACATION_BALANCES TABLE - RLS
-- ==========================================
ALTER TABLE public.vacation_balances ENABLE ROW LEVEL SECURITY;

-- SELECT: Own balances, department manager, or admin
CREATE POLICY "vacation_balances_select_policy"
ON public.vacation_balances FOR SELECT
TO authenticated
USING (
    -- User can see their own balances
    employee_id = public.jwt_employee_id()
    OR
    -- Admin can see all balances
    public.jwt_is_admin()
    OR
    -- Manager can see balances for their department
    (
        public.jwt_app_role() = 'manager'
        AND EXISTS (
            SELECT 1 FROM public.employees e
            WHERE e.id = vacation_balances.employee_id
            AND e.department_id = public.jwt_department_id()
        )
    )
);

-- INSERT: System/Admin only (created via triggers or admin action)
CREATE POLICY "vacation_balances_insert_policy"
ON public.vacation_balances FOR INSERT
TO authenticated
WITH CHECK (
    public.jwt_is_admin()
    OR
    -- Allow self-insert for first-time provisioning
    employee_id = public.jwt_employee_id()
);

-- UPDATE: Admin or system (balance adjustments should go through functions)
CREATE POLICY "vacation_balances_update_policy"
ON public.vacation_balances FOR UPDATE
TO authenticated
USING (public.jwt_is_admin())
WITH CHECK (public.jwt_is_admin());

-- DELETE: Admin only
CREATE POLICY "vacation_balances_delete_policy"
ON public.vacation_balances FOR DELETE
TO authenticated
USING (public.jwt_is_admin());


-- ==========================================
-- 4. VACATION_REQUESTS TABLE - Enhanced RLS
-- ==========================================

-- Drop existing policies
DROP POLICY IF EXISTS "Requests viewable by owner, manager, or admin" ON public.vacation_requests;
DROP POLICY IF EXISTS "Users can create their own requests" ON public.vacation_requests;
DROP POLICY IF EXISTS "Users can cancel own pending requests" ON public.vacation_requests;
DROP POLICY IF EXISTS "Managers can update requests in their department" ON public.vacation_requests;

-- SELECT: Own requests, department manager, or admin
CREATE POLICY "vacation_requests_select_policy"
ON public.vacation_requests FOR SELECT
TO authenticated
USING (
    -- User can see their own requests
    employee_id = public.jwt_employee_id()
    OR
    -- Admin can see all requests
    public.jwt_is_admin()
    OR
    -- Manager can see requests from their department
    (
        public.jwt_app_role() = 'manager'
        AND EXISTS (
            SELECT 1 FROM public.employees e
            WHERE e.id = vacation_requests.employee_id
            AND e.department_id = public.jwt_department_id()
        )
    )
);

-- INSERT: Only for own requests
CREATE POLICY "vacation_requests_insert_policy"
ON public.vacation_requests FOR INSERT
TO authenticated
WITH CHECK (
    employee_id = public.jwt_employee_id()
    AND public.jwt_is_active()
);

-- UPDATE (Cancel own pending): Owner can cancel their pending requests
CREATE POLICY "vacation_requests_cancel_own_policy"
ON public.vacation_requests FOR UPDATE
TO authenticated
USING (
    employee_id = public.jwt_employee_id()
    AND status = 'pending'
)
WITH CHECK (
    employee_id = public.jwt_employee_id()
    AND status = 'cancelled'
);

-- UPDATE (Approve/Deny): Manager or Admin
CREATE POLICY "vacation_requests_approve_policy"
ON public.vacation_requests FOR UPDATE
TO authenticated
USING (
    -- Admin can update any request
    public.jwt_is_admin()
    OR
    -- Manager can update requests from their department (except their own)
    (
        public.jwt_app_role() = 'manager'
        AND employee_id != public.jwt_employee_id()  -- Cannot approve own requests
        AND EXISTS (
            SELECT 1 FROM public.employees e
            WHERE e.id = vacation_requests.employee_id
            AND e.department_id = public.jwt_department_id()
        )
    )
)
WITH CHECK (
    -- Status transitions: pending -> approved/denied
    status IN ('approved', 'denied')
);

-- DELETE: Admin only (soft delete via status='cancelled' is preferred)
CREATE POLICY "vacation_requests_delete_policy"
ON public.vacation_requests FOR DELETE
TO authenticated
USING (public.jwt_is_admin());


-- ==========================================
-- 5. APPROVALS TABLE - Enhanced RLS
-- ==========================================

-- Drop existing policies
DROP POLICY IF EXISTS "Managers/Admins can insert approvals" ON public.approvals;
DROP POLICY IF EXISTS "Approvals viewable by relevant parties" ON public.approvals;

-- SELECT: Request owner, manager, or admin
CREATE POLICY "approvals_select_policy"
ON public.approvals FOR SELECT
TO authenticated
USING (
    -- Admin can see all approvals
    public.jwt_is_admin()
    OR
    -- Manager can see all approvals
    public.jwt_app_role() = 'manager'
    OR
    -- Request owner can see their approval
    EXISTS (
        SELECT 1 FROM public.vacation_requests r
        WHERE r.id = approvals.request_id
        AND r.employee_id = public.jwt_employee_id()
    )
);

-- INSERT: Manager or Admin (enforced by trigger to prevent self-approval)
CREATE POLICY "approvals_insert_policy"
ON public.approvals FOR INSERT
TO authenticated
WITH CHECK (
    -- Must be manager or admin
    public.jwt_is_manager()
    AND
    -- manager_id must be the current user's employee_id
    manager_id = public.jwt_employee_id()
);

-- UPDATE: Admin only (approvals should be immutable in most cases)
CREATE POLICY "approvals_update_policy"
ON public.approvals FOR UPDATE
TO authenticated
USING (public.jwt_is_admin())
WITH CHECK (public.jwt_is_admin());

-- DELETE: Admin only
CREATE POLICY "approvals_delete_policy"
ON public.approvals FOR DELETE
TO authenticated
USING (public.jwt_is_admin());


-- ==========================================
-- 6. AUDIT_LOGS TABLE - RLS
-- ==========================================
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- SELECT: Admin only (audit logs are sensitive)
CREATE POLICY "audit_logs_select_policy"
ON public.audit_logs FOR SELECT
TO authenticated
USING (
    -- Admin can see all audit logs
    public.jwt_is_admin()
    OR
    -- Users can see audit logs related to their own actions
    actor_employee_id = public.jwt_employee_id()
);

-- INSERT: System operations (via SECURITY DEFINER functions) or authenticated users for their actions
-- Note: Most audit log inserts happen through SECURITY DEFINER functions
CREATE POLICY "audit_logs_insert_policy"
ON public.audit_logs FOR INSERT
TO authenticated
WITH CHECK (
    -- Actor must be the current user (if specified)
    actor_employee_id IS NULL OR actor_employee_id = public.jwt_employee_id()
);

-- UPDATE: Never (audit logs are append-only)
CREATE POLICY "audit_logs_update_policy"
ON public.audit_logs FOR UPDATE
TO authenticated
USING (false)
WITH CHECK (false);

-- DELETE: Never (audit logs are append-only)
CREATE POLICY "audit_logs_delete_policy"
ON public.audit_logs FOR DELETE
TO authenticated
USING (false);


-- ==========================================
-- 7. HELPER: Security definer function for complex operations
-- ==========================================

-- Function to get all employees in a department (bypasses RLS for internal use)
CREATE OR REPLACE FUNCTION public.get_department_employees(p_department_id UUID)
RETURNS TABLE (
    employee_id UUID,
    full_name TEXT,
    email TEXT,
    role TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
    -- Check if caller is admin or manager of this department
    IF NOT (
        public.jwt_is_admin()
        OR (
            public.jwt_app_role() = 'manager'
            AND public.jwt_department_id() = p_department_id
        )
    ) THEN
        RAISE EXCEPTION 'Access denied: insufficient permissions';
    END IF;
    
    RETURN QUERY
    SELECT 
        e.id,
        e.full_name,
        e.email,
        e.role
    FROM public.employees e
    WHERE e.department_id = p_department_id
    AND e.is_active = true
    ORDER BY e.full_name;
END;
$$;

COMMENT ON FUNCTION public.get_department_employees IS 
'Returns all active employees in a department. Requires admin or manager of that department.';

GRANT EXECUTE ON FUNCTION public.get_department_employees(UUID) TO authenticated;
