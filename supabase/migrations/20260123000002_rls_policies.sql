-- RLS POLICIES

-- Enable RLS
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vacation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approvals ENABLE ROW LEVEL SECURITY;

-- 1. PROFILES
-- Reading:
-- - Users can read their own profile.
-- - Managers can read profiles in their department.
-- - Admins can read all profiles.
CREATE POLICY "Employees are viewable by self, manager, or admin" ON public.employees FOR SELECT
USING (
  auth.uid() = user_id OR
  (EXISTS (
      SELECT 1 FROM public.employees me
      WHERE me.user_id = auth.uid()
      AND me.role = 'manager'
      AND me.department_id = public.employees.department_id
  )) OR
  (EXISTS (
      SELECT 1 FROM public.employees me
      WHERE me.user_id = auth.uid()
      AND me.role = 'admin'
  ))
);

-- Updating:
-- - Admins can update anyone.
-- - Managers can update profiles in their department (excluding themselves, to prevent changing their own role/balance?).
-- - Let's allow managers to update their department members.
CREATE POLICY "Employees updateable by manager or admin" ON public.employees FOR UPDATE
USING (
  (EXISTS (
      SELECT 1 FROM public.employees me
      WHERE me.user_id = auth.uid()
      AND me.role = 'manager'
      AND me.department_id = public.employees.department_id
  )) OR
  (EXISTS (
      SELECT 1 FROM public.employees me
      WHERE me.user_id = auth.uid()
      AND me.role = 'admin'
  ))
);

-- 2. VACATION REQUESTS
-- Reading:
-- - Own requests.
-- - Manager of department.
-- - Admin.
CREATE POLICY "Requests viewable by owner, manager, or admin" ON public.vacation_requests FOR SELECT
USING (
  (EXISTS (
      SELECT 1 FROM public.employees me
      WHERE me.user_id = auth.uid()
      AND me.id = public.vacation_requests.employee_id
  )) OR
  (EXISTS (
      SELECT 1 FROM public.employees me
      JOIN public.employees target ON target.id = public.vacation_requests.employee_id
      WHERE me.user_id = auth.uid()
      AND me.role = 'manager'
      AND me.department_id = target.department_id
  )) OR
  (EXISTS (
      SELECT 1 FROM public.employees me
      WHERE me.user_id = auth.uid()
      AND me.role = 'admin'
  ))
);

-- Creating:
-- - Only for self.
CREATE POLICY "Users can create their own requests" ON public.vacation_requests FOR INSERT
WITH CHECK (
  EXISTS (
      SELECT 1 FROM public.employees me
      WHERE me.user_id = auth.uid()
      AND me.id = employee_id
  )
);

-- Updating (e.g. Cancel):
-- - Users can update their own status to 'cancelled' if it was 'pending'.
-- - Managers/Admins update status via approval/rejection (this might need a separate function if we want to be strict, but RLS works too).
CREATE POLICY "Users can cancel own pending requests" ON public.vacation_requests FOR UPDATE
USING (
  EXISTS (
      SELECT 1 FROM public.employees me
      WHERE me.user_id = auth.uid()
      AND me.id = employee_id
  ) AND status = 'pending'
)
WITH CHECK (
  status = 'cancelled'
);

-- Approval Updates (Manager/Admin):
-- Managers can update requests from their department.
CREATE POLICY "Managers can update requests in their department" ON public.vacation_requests FOR UPDATE
USING (
  (EXISTS (
      SELECT 1 FROM public.employees me
      JOIN public.employees target ON target.id = public.vacation_requests.employee_id
      WHERE me.user_id = auth.uid()
      AND me.role = 'manager'
      AND me.department_id = target.department_id
  )) OR
  (EXISTS (
      SELECT 1 FROM public.employees me
      WHERE me.user_id = auth.uid()
      AND me.role = 'admin'
  ))
);

-- 3. VACATION APPROVALS
-- Managers/Admins can insert audit logs.
CREATE POLICY "Managers/Admins can insert approvals" ON public.approvals FOR INSERT
WITH CHECK (
  (EXISTS (
      SELECT 1 FROM public.employees me
      WHERE me.user_id = auth.uid()
      AND me.role IN ('manager', 'admin')
      AND me.id = manager_id
  ))
);

-- Read access for approvals (Audit log visibility)
CREATE POLICY "Approvals viewable by relevant parties" ON public.approvals FOR SELECT
USING (
   (EXISTS (
       SELECT 1 FROM public.vacation_requests r
       JOIN public.employees e ON e.id = r.employee_id
       WHERE r.id = request_id
       AND e.user_id = auth.uid()
   )) OR -- My request's logs
   (EXISTS (
       SELECT 1 FROM public.employees me
       WHERE me.user_id = auth.uid()
       AND me.role IN ('manager', 'admin')
   ))
);
