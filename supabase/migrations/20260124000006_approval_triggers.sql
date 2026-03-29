-- =================================================================================================
-- APPROVAL TRIGGERS MIGRATION: 20260124000006_approval_triggers.sql
-- Description: Triggers and functions to handle the approval workflow atomically.
--
-- This migration adds critical missing pieces:
--   1. When an approval is inserted, update the vacation_request status
--   2. When a request is approved, update the vacation_balance (deduct used_days)
--   3. When a request is cancelled (after approval), restore the vacation_balance
--   4. Create notifications for all status changes
--
-- These operations are atomic and happen within the same transaction.
-- =================================================================================================

-- ==========================================
-- 1. TRIGGER: Sync approval decision to vacation_request status
-- ==========================================

CREATE OR REPLACE FUNCTION public.sync_approval_to_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_request RECORD;
    v_employee RECORD;
    v_manager RECORD;
    v_business_days INT;
BEGIN
    -- Get the vacation request details
    SELECT * INTO v_request
    FROM public.vacation_requests
    WHERE id = NEW.request_id;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Vacation request not found: %', NEW.request_id;
    END IF;
    
    -- Get employee details for notification
    SELECT * INTO v_employee
    FROM public.employees
    WHERE id = v_request.employee_id;
    
    -- Get manager details for notification
    SELECT * INTO v_manager
    FROM public.employees
    WHERE id = NEW.manager_id;
    
    -- Update the vacation request status based on approval decision
    UPDATE public.vacation_requests
    SET status = NEW.decision,
        updated_at = NOW()
    WHERE id = NEW.request_id;
    
    -- Calculate business days for the request
    v_business_days := public.calculate_business_days(v_request.start_date, v_request.end_date);
    
    -- If approved, update vacation balance
    IF NEW.decision = 'approved' AND v_request.type = 'paid' THEN
        UPDATE public.vacation_balances
        SET used_days = used_days + v_business_days,
            updated_at = NOW()
        WHERE employee_id = v_request.employee_id
        AND year = EXTRACT(YEAR FROM v_request.start_date)::INT;
        
        -- If no balance record exists for the year, log a warning
        IF NOT FOUND THEN
            RAISE WARNING 'No vacation balance found for employee % in year %', 
                v_request.employee_id, EXTRACT(YEAR FROM v_request.start_date);
        END IF;
    END IF;
    
    -- Create notification for the employee
    PERFORM public.create_notification(
        v_request.employee_id,
        CASE NEW.decision
            WHEN 'approved' THEN 'request_approved'
            WHEN 'denied' THEN 'request_denied'
        END,
        CASE NEW.decision
            WHEN 'approved' THEN 'Solicitud de vacaciones aprobada'
            WHEN 'denied' THEN 'Solicitud de vacaciones denegada'
        END,
        CASE NEW.decision
            WHEN 'approved' THEN format(
                'Tu solicitud del %s al %s ha sido aprobada por %s.%s',
                to_char(v_request.start_date, 'DD/MM/YYYY'),
                to_char(v_request.end_date, 'DD/MM/YYYY'),
                v_manager.full_name,
                CASE WHEN NEW.comment IS NOT NULL THEN ' Comentario: ' || NEW.comment ELSE '' END
            )
            WHEN 'denied' THEN format(
                'Tu solicitud del %s al %s ha sido denegada por %s.%s',
                to_char(v_request.start_date, 'DD/MM/YYYY'),
                to_char(v_request.end_date, 'DD/MM/YYYY'),
                v_manager.full_name,
                CASE WHEN NEW.comment IS NOT NULL THEN ' Motivo: ' || NEW.comment ELSE '' END
            )
        END,
        'vacation_request',
        NEW.request_id
    );
    
    -- Log to audit
    INSERT INTO public.audit_logs (
        actor_employee_id,
        action,
        entity,
        entity_id,
        meta
    ) VALUES (
        NEW.manager_id,
        CASE NEW.decision
            WHEN 'approved' THEN 'APPROVE_REQUEST'
            WHEN 'denied' THEN 'DENY_REQUEST'
        END,
        'vacation_requests',
        NEW.request_id,
        jsonb_build_object(
            'decision', NEW.decision,
            'comment', NEW.comment,
            'employee_id', v_request.employee_id,
            'start_date', v_request.start_date,
            'end_date', v_request.end_date,
            'business_days', v_business_days,
            'approved_at', NOW()
        )
    );
    
    RETURN NEW;
END;
$$;

-- Create the trigger
DROP TRIGGER IF EXISTS on_approval_insert ON public.approvals;
CREATE TRIGGER on_approval_insert
    AFTER INSERT ON public.approvals
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_approval_to_request();

COMMENT ON FUNCTION public.sync_approval_to_request IS 
'Syncs approval decision to vacation_request status and updates vacation_balance if approved.';


-- ==========================================
-- 2. TRIGGER: Handle vacation request cancellation
-- ==========================================

CREATE OR REPLACE FUNCTION public.handle_request_cancellation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_employee RECORD;
    v_business_days INT;
BEGIN
    -- Only act when status changes to 'cancelled'
    IF OLD.status != 'cancelled' AND NEW.status = 'cancelled' THEN
        -- Get employee details
        SELECT * INTO v_employee
        FROM public.employees
        WHERE id = NEW.employee_id;
        
        -- Calculate business days
        v_business_days := public.calculate_business_days(NEW.start_date, NEW.end_date);
        
        -- If the request was previously approved, restore the vacation balance
        IF OLD.status = 'approved' AND NEW.type = 'paid' THEN
            UPDATE public.vacation_balances
            SET used_days = GREATEST(0, used_days - v_business_days),
                updated_at = NOW()
            WHERE employee_id = NEW.employee_id
            AND year = EXTRACT(YEAR FROM NEW.start_date)::INT;
            
            -- Create notification about balance restoration
            PERFORM public.create_notification(
                NEW.employee_id,
                'balance_updated',
                'Saldo de vacaciones actualizado',
                format(
                    'Se han restaurado %s dias a tu saldo tras cancelar la solicitud del %s al %s.',
                    v_business_days,
                    to_char(NEW.start_date, 'DD/MM/YYYY'),
                    to_char(NEW.end_date, 'DD/MM/YYYY')
                ),
                'vacation_balance',
                NULL
            );
        END IF;
        
        -- Log the cancellation
        INSERT INTO public.audit_logs (
            actor_employee_id,
            action,
            entity,
            entity_id,
            meta
        ) VALUES (
            NEW.employee_id,
            'CANCEL_REQUEST',
            'vacation_requests',
            NEW.id,
            jsonb_build_object(
                'previous_status', OLD.status,
                'start_date', NEW.start_date,
                'end_date', NEW.end_date,
                'business_days_restored', CASE WHEN OLD.status = 'approved' THEN v_business_days ELSE 0 END,
                'cancelled_at', NOW()
            )
        );
    END IF;
    
    RETURN NEW;
END;
$$;

-- Create the trigger
DROP TRIGGER IF EXISTS on_request_cancellation ON public.vacation_requests;
CREATE TRIGGER on_request_cancellation
    AFTER UPDATE ON public.vacation_requests
    FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION public.handle_request_cancellation();

COMMENT ON FUNCTION public.handle_request_cancellation IS 
'Handles vacation request cancellation: restores balance if was approved, logs action.';


-- ==========================================
-- 3. TRIGGER: Notify manager on new request
-- ==========================================

CREATE OR REPLACE FUNCTION public.notify_manager_new_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_employee RECORD;
    v_manager_id UUID;
    v_managers RECORD;
    v_business_days INT;
BEGIN
    -- Get employee details
    SELECT * INTO v_employee
    FROM public.employees
    WHERE id = NEW.employee_id;
    
    -- Calculate business days
    v_business_days := public.calculate_business_days(NEW.start_date, NEW.end_date);
    
    -- Find manager(s) to notify:
    -- 1. Direct manager if assigned
    -- 2. Department managers
    -- 3. All admins
    
    -- Notify direct manager
    IF v_employee.manager_employee_id IS NOT NULL THEN
        PERFORM public.create_notification(
            v_employee.manager_employee_id,
            'new_request',
            'Nueva solicitud de vacaciones',
            format(
                '%s ha solicitado vacaciones del %s al %s (%s dias laborables).',
                v_employee.full_name,
                to_char(NEW.start_date, 'DD/MM/YYYY'),
                to_char(NEW.end_date, 'DD/MM/YYYY'),
                v_business_days
            ),
            'vacation_request',
            NEW.id
        );
    END IF;
    
    -- Notify department managers (excluding direct manager to avoid duplicates)
    FOR v_managers IN
        SELECT id FROM public.employees
        WHERE department_id = v_employee.department_id
        AND role = 'manager'
        AND is_active = true
        AND id != NEW.employee_id
        AND (v_employee.manager_employee_id IS NULL OR id != v_employee.manager_employee_id)
    LOOP
        PERFORM public.create_notification(
            v_managers.id,
            'new_request',
            'Nueva solicitud de vacaciones',
            format(
                '%s ha solicitado vacaciones del %s al %s (%s dias laborables).',
                v_employee.full_name,
                to_char(NEW.start_date, 'DD/MM/YYYY'),
                to_char(NEW.end_date, 'DD/MM/YYYY'),
                v_business_days
            ),
            'vacation_request',
            NEW.id
        );
    END LOOP;
    
    -- Log the request creation
    INSERT INTO public.audit_logs (
        actor_employee_id,
        action,
        entity,
        entity_id,
        meta
    ) VALUES (
        NEW.employee_id,
        'CREATE_REQUEST',
        'vacation_requests',
        NEW.id,
        jsonb_build_object(
            'start_date', NEW.start_date,
            'end_date', NEW.end_date,
            'type', NEW.type,
            'reason', NEW.reason,
            'business_days', v_business_days,
            'created_at', NOW()
        )
    );
    
    RETURN NEW;
END;
$$;

-- Create the trigger
DROP TRIGGER IF EXISTS on_request_created ON public.vacation_requests;
CREATE TRIGGER on_request_created
    AFTER INSERT ON public.vacation_requests
    FOR EACH ROW
    EXECUTE FUNCTION public.notify_manager_new_request();

COMMENT ON FUNCTION public.notify_manager_new_request IS 
'Notifies managers when a new vacation request is submitted.';


-- ==========================================
-- 4. HELPER: Approve request function (atomic operation)
-- ==========================================

CREATE OR REPLACE FUNCTION public.approve_vacation_request(
    p_request_id UUID,
    p_decision TEXT,
    p_comment TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_request RECORD;
    v_approval_id UUID;
    v_manager_id UUID;
BEGIN
    -- Validate decision
    IF p_decision NOT IN ('approved', 'denied') THEN
        RAISE EXCEPTION 'Invalid decision. Must be "approved" or "denied"';
    END IF;
    
    -- Get current user's employee_id
    v_manager_id := public.jwt_employee_id();
    
    IF v_manager_id IS NULL THEN
        RAISE EXCEPTION 'User not provisioned as employee';
    END IF;
    
    -- Check if user is manager or admin
    IF NOT public.jwt_is_manager() THEN
        RAISE EXCEPTION 'Only managers and admins can approve requests';
    END IF;
    
    -- Get the request
    SELECT * INTO v_request
    FROM public.vacation_requests
    WHERE id = p_request_id
    FOR UPDATE;  -- Lock the row
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Vacation request not found';
    END IF;
    
    -- Validate request status
    IF v_request.status != 'pending' THEN
        RAISE EXCEPTION 'Can only approve/deny pending requests. Current status: %', v_request.status;
    END IF;
    
    -- Check self-approval
    IF v_request.employee_id = v_manager_id THEN
        RAISE EXCEPTION 'Cannot approve your own vacation request';
    END IF;
    
    -- Check department permission (managers can only approve their department)
    IF public.jwt_app_role() = 'manager' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.employees e
            WHERE e.id = v_request.employee_id
            AND e.department_id = public.jwt_department_id()
        ) THEN
            RAISE EXCEPTION 'Cannot approve requests from other departments';
        END IF;
    END IF;
    
    -- Create the approval (triggers will handle the rest)
    INSERT INTO public.approvals (
        request_id,
        manager_id,
        decision,
        comment
    ) VALUES (
        p_request_id,
        v_manager_id,
        p_decision,
        p_comment
    )
    RETURNING id INTO v_approval_id;
    
    -- Return success response
    RETURN jsonb_build_object(
        'success', true,
        'approval_id', v_approval_id,
        'request_id', p_request_id,
        'decision', p_decision,
        'message', CASE p_decision
            WHEN 'approved' THEN 'Request approved successfully'
            WHEN 'denied' THEN 'Request denied'
        END
    );
EXCEPTION
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', SQLERRM
        );
END;
$$;

COMMENT ON FUNCTION public.approve_vacation_request IS 
'Approves or denies a vacation request atomically. Handles all side effects via triggers.';
GRANT EXECUTE ON FUNCTION public.approve_vacation_request(UUID, TEXT, TEXT) TO authenticated;


-- ==========================================
-- 5. HELPER: Cancel request function (atomic operation)
-- ==========================================

CREATE OR REPLACE FUNCTION public.cancel_vacation_request(
    p_request_id UUID,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_request RECORD;
    v_employee_id UUID;
BEGIN
    -- Get current user's employee_id
    v_employee_id := public.jwt_employee_id();
    
    IF v_employee_id IS NULL THEN
        RAISE EXCEPTION 'User not provisioned as employee';
    END IF;
    
    -- Get the request
    SELECT * INTO v_request
    FROM public.vacation_requests
    WHERE id = p_request_id
    FOR UPDATE;  -- Lock the row
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Vacation request not found';
    END IF;
    
    -- Check ownership (only owner or admin can cancel)
    IF v_request.employee_id != v_employee_id AND NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Can only cancel your own requests';
    END IF;
    
    -- Validate status (can cancel pending or approved requests)
    IF v_request.status NOT IN ('pending', 'approved') THEN
        RAISE EXCEPTION 'Cannot cancel request with status: %', v_request.status;
    END IF;
    
    -- Additional check: cannot cancel approved requests that have already started
    IF v_request.status = 'approved' AND v_request.start_date <= CURRENT_DATE THEN
        -- Admin can still cancel
        IF NOT public.jwt_is_admin() THEN
            RAISE EXCEPTION 'Cannot cancel approved request that has already started';
        END IF;
    END IF;
    
    -- Update the request (trigger will handle balance restoration if needed)
    UPDATE public.vacation_requests
    SET status = 'cancelled',
        reason = COALESCE(p_reason, reason),
        updated_at = NOW()
    WHERE id = p_request_id;
    
    -- Return success response
    RETURN jsonb_build_object(
        'success', true,
        'request_id', p_request_id,
        'previous_status', v_request.status,
        'message', 'Request cancelled successfully'
    );
EXCEPTION
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', SQLERRM
        );
END;
$$;

COMMENT ON FUNCTION public.cancel_vacation_request IS 
'Cancels a vacation request. Restores vacation balance if request was approved.';
GRANT EXECUTE ON FUNCTION public.cancel_vacation_request(UUID, TEXT) TO authenticated;


-- ==========================================
-- 6. VIEW: Pending requests for manager
-- ==========================================

CREATE OR REPLACE VIEW public.pending_requests_for_manager AS
SELECT 
    vr.id,
    vr.employee_id,
    e.full_name AS employee_name,
    e.email AS employee_email,
    d.name AS department_name,
    vr.start_date,
    vr.end_date,
    vr.days_count,
    public.calculate_business_days(vr.start_date, vr.end_date) AS business_days,
    vr.type,
    vr.reason,
    vr.status,
    vr.created_at,
    vb.remaining_days AS employee_remaining_days
FROM public.vacation_requests vr
JOIN public.employees e ON e.id = vr.employee_id
LEFT JOIN public.departments d ON d.id = e.department_id
LEFT JOIN public.vacation_balances vb ON vb.employee_id = e.id 
    AND vb.year = EXTRACT(YEAR FROM vr.start_date)
WHERE vr.status = 'pending'
ORDER BY vr.created_at ASC;

COMMENT ON VIEW public.pending_requests_for_manager IS 
'Shows pending vacation requests with employee details for manager review.';

-- RLS on views is inherited from underlying tables
GRANT SELECT ON public.pending_requests_for_manager TO authenticated;


-- =================================================================================================
-- ORGANIZATION + INVITATION LAYER (20260125000001)
-- =================================================================================================

-- ==========================================
-- 1. ORGANIZATIONS
-- ==========================================
CREATE TABLE public.organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    created_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.organizations IS 'Tenant organizations for multi-tenant isolation.';
COMMENT ON COLUMN public.organizations.created_by_user_id IS 'Auth user who created the organization.';

CREATE TRIGGER set_organizations_updated_at
    BEFORE UPDATE ON public.organizations
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();


-- ==========================================
-- 2. ADD ORGANIZATION CONTEXT TO EXISTING TABLES
-- ==========================================
ALTER TABLE public.departments ADD COLUMN organization_id UUID;
ALTER TABLE public.employees ADD COLUMN organization_id UUID;
ALTER TABLE public.employees ADD COLUMN can_invite BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.vacation_balances ADD COLUMN organization_id UUID;
ALTER TABLE public.vacation_requests ADD COLUMN organization_id UUID;
ALTER TABLE public.approvals ADD COLUMN organization_id UUID;
ALTER TABLE public.audit_logs ADD COLUMN organization_id UUID;
ALTER TABLE public.notifications ADD COLUMN organization_id UUID;
ALTER TABLE public.holidays ADD COLUMN organization_id UUID;

ALTER TABLE public.departments DROP CONSTRAINT IF EXISTS departments_name_key;
ALTER TABLE public.holidays DROP CONSTRAINT IF EXISTS holidays_date_unique;

ALTER TABLE public.employees DROP CONSTRAINT IF EXISTS employees_role_check;
ALTER TABLE public.employees ADD CONSTRAINT employees_role_check
    CHECK (role IN ('employee', 'manager', 'admin', 'owner'));

DO $$
DECLARE
    v_org_id UUID;
    v_owner_id UUID;
    v_needs_seed BOOLEAN;
BEGIN
    v_needs_seed :=
        EXISTS (SELECT 1 FROM public.employees) OR
        EXISTS (SELECT 1 FROM public.departments) OR
        EXISTS (SELECT 1 FROM public.vacation_balances) OR
        EXISTS (SELECT 1 FROM public.vacation_requests) OR
        EXISTS (SELECT 1 FROM public.approvals) OR
        EXISTS (SELECT 1 FROM public.audit_logs) OR
        EXISTS (SELECT 1 FROM public.notifications) OR
        EXISTS (SELECT 1 FROM public.holidays);

    IF v_needs_seed THEN
        INSERT INTO public.organizations (name, created_by_user_id)
        VALUES ('Default Organization', NULL)
        RETURNING id INTO v_org_id;

        UPDATE public.departments SET organization_id = v_org_id WHERE organization_id IS NULL;
        UPDATE public.employees SET organization_id = v_org_id WHERE organization_id IS NULL;
        UPDATE public.vacation_balances SET organization_id = v_org_id WHERE organization_id IS NULL;
        UPDATE public.vacation_requests SET organization_id = v_org_id WHERE organization_id IS NULL;
        UPDATE public.approvals SET organization_id = v_org_id WHERE organization_id IS NULL;
        UPDATE public.audit_logs SET organization_id = v_org_id WHERE organization_id IS NULL;
        UPDATE public.notifications SET organization_id = v_org_id WHERE organization_id IS NULL;
        UPDATE public.holidays SET organization_id = v_org_id WHERE organization_id IS NULL;

        SELECT id INTO v_owner_id
        FROM public.employees
        WHERE role = 'admin'
        ORDER BY created_at ASC
        LIMIT 1;

        IF v_owner_id IS NULL THEN
            SELECT id INTO v_owner_id
            FROM public.employees
            ORDER BY created_at ASC
            LIMIT 1;
        END IF;

        IF v_owner_id IS NOT NULL THEN
            UPDATE public.employees
            SET role = 'owner', can_invite = true
            WHERE id = v_owner_id;
        END IF;

        UPDATE public.employees
        SET can_invite = true
        WHERE role IN ('owner', 'admin');
    END IF;
END;
$$;

ALTER TABLE public.departments ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.employees ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.vacation_balances ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.vacation_requests ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.approvals ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.audit_logs ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.notifications ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE public.holidays ALTER COLUMN organization_id SET NOT NULL;

ALTER TABLE public.departments
    ADD CONSTRAINT departments_org_fkey
    FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
ALTER TABLE public.departments
    ADD CONSTRAINT departments_org_name_key UNIQUE (organization_id, name);

ALTER TABLE public.employees
    ADD CONSTRAINT employees_org_fkey
    FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.vacation_balances
    ADD CONSTRAINT vacation_balances_org_fkey
    FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.vacation_requests
    ADD CONSTRAINT vacation_requests_org_fkey
    FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.approvals
    ADD CONSTRAINT approvals_org_fkey
    FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.audit_logs
    ADD CONSTRAINT audit_logs_org_fkey
    FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.notifications
    ADD CONSTRAINT notifications_org_fkey
    FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.holidays
    ADD CONSTRAINT holidays_org_fkey
    FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
ALTER TABLE public.holidays
    ADD CONSTRAINT holidays_org_date_unique UNIQUE (organization_id, date);

CREATE INDEX idx_departments_org_id ON public.departments(organization_id);
CREATE INDEX idx_employees_org_id ON public.employees(organization_id);
CREATE INDEX idx_vacation_balances_org_id ON public.vacation_balances(organization_id);
CREATE INDEX idx_vacation_requests_org_id ON public.vacation_requests(organization_id);
CREATE INDEX idx_approvals_org_id ON public.approvals(organization_id);
CREATE INDEX idx_audit_logs_org_id ON public.audit_logs(organization_id);
CREATE INDEX idx_notifications_org_id ON public.notifications(organization_id);
CREATE INDEX idx_holidays_org_id ON public.holidays(organization_id);
CREATE INDEX idx_holidays_org_date ON public.holidays(organization_id, date);


-- ==========================================
-- 3. INVITATIONS
-- ==========================================
CREATE TABLE public.invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    invited_by_employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    email TEXT,
    role TEXT NOT NULL DEFAULT 'employee' CHECK (role IN ('employee', 'manager', 'admin')),
    department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
    can_invite BOOLEAN NOT NULL DEFAULT false,
    token_hash TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
    expires_at TIMESTAMPTZ NOT NULL,
    accepted_at TIMESTAMPTZ,
    accepted_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.invitations IS 'Organization invitation links for onboarding.';

CREATE INDEX idx_invitations_org_status ON public.invitations(organization_id, status);
CREATE INDEX idx_invitations_invited_by ON public.invitations(invited_by_employee_id);

CREATE TRIGGER set_invitations_updated_at
    BEFORE UPDATE ON public.invitations
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();


-- ==========================================
-- 4. JWT CLAIM HELPERS
-- ==========================================
CREATE OR REPLACE FUNCTION public.jwt_org_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT NULLIF(auth.jwt() ->> 'organization_id', '')::UUID;
$$;

COMMENT ON FUNCTION public.jwt_org_id IS 'Returns current user''s organization_id from JWT claims.';

CREATE OR REPLACE FUNCTION public.jwt_is_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT (auth.jwt() ->> 'app_role') = 'owner';
$$;

COMMENT ON FUNCTION public.jwt_is_owner IS 'Returns true if current user has owner role (from JWT claims).';

CREATE OR REPLACE FUNCTION public.jwt_is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT (auth.jwt() ->> 'app_role') IN ('admin', 'owner');
$$;

CREATE OR REPLACE FUNCTION public.jwt_is_manager()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT (auth.jwt() ->> 'app_role') IN ('manager', 'admin', 'owner');
$$;

CREATE OR REPLACE FUNCTION public.jwt_can_invite()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT (auth.jwt() ->> 'app_role') IN ('owner', 'admin')
        OR COALESCE((auth.jwt() ->> 'can_invite')::BOOLEAN, false);
$$;

COMMENT ON FUNCTION public.jwt_can_invite IS 'Returns true if current user can invite (owner/admin or manager with permission).';

GRANT EXECUTE ON FUNCTION public.jwt_org_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.jwt_is_owner() TO authenticated;
GRANT EXECUTE ON FUNCTION public.jwt_is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.jwt_is_manager() TO authenticated;
GRANT EXECUTE ON FUNCTION public.jwt_can_invite() TO authenticated;


-- ==========================================
-- 5. UPDATE CUSTOM ACCESS TOKEN HOOK
-- ==========================================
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
    v_org_id UUID;
    v_is_active BOOLEAN;
    v_can_invite BOOLEAN;
    v_claims JSONB;
BEGIN
    v_user_id := (event ->> 'user_id')::UUID;
    v_claims := event -> 'claims';

    IF v_claims IS NULL THEN
        v_claims := '{}'::JSONB;
    END IF;

    SELECT
        e.id,
        e.role,
        e.department_id,
        e.organization_id,
        e.is_active,
        e.can_invite
    INTO
        v_employee_id,
        v_role,
        v_department_id,
        v_org_id,
        v_is_active,
        v_can_invite
    FROM public.employees e
    WHERE e.user_id = v_user_id
    LIMIT 1;

    IF v_employee_id IS NOT NULL THEN
        v_claims := v_claims || jsonb_build_object(
            'app_role', COALESCE(v_role, 'employee'),
            'employee_id', v_employee_id::TEXT,
            'department_id', COALESCE(v_department_id::TEXT, ''),
            'organization_id', COALESCE(v_org_id::TEXT, ''),
            'is_active', COALESCE(v_is_active, false),
            'can_invite', COALESCE(v_can_invite, false)
        );
    ELSE
        v_claims := v_claims || jsonb_build_object(
            'app_role', 'unprovisioned',
            'employee_id', '',
            'department_id', '',
            'organization_id', '',
            'is_active', false,
            'can_invite', false
        );
    END IF;

    RETURN jsonb_set(event, '{claims}', v_claims);
END;
$$;


-- ==========================================
-- 6. HOLIDAY FUNCTIONS (ORG-AWARE)
-- ==========================================
CREATE OR REPLACE FUNCTION public.is_holiday_for_org(p_org_id UUID, p_date DATE)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.holidays
        WHERE organization_id = p_org_id
        AND date = p_date
        AND type != 'observance'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_holiday(p_date DATE)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT public.is_holiday_for_org(public.jwt_org_id(), p_date);
$$;

CREATE OR REPLACE FUNCTION public.calculate_business_days_for_org(
    p_org_id UUID,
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
    IF p_start_date > p_end_date THEN
        RAISE EXCEPTION 'Start date must be before or equal to end date';
    END IF;

    WHILE v_current_date <= p_end_date LOOP
        IF NOT public.is_weekend(v_current_date)
           AND NOT public.is_holiday_for_org(p_org_id, v_current_date) THEN
            v_count := v_count + 1;
        END IF;
        v_current_date := v_current_date + 1;
    END LOOP;

    RETURN v_count;
END;
$$;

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
BEGIN
    RETURN public.calculate_business_days_for_org(public.jwt_org_id(), p_start_date, p_end_date);
END;
$$;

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
    SELECT h.id, h.name, h.date, h.type, h.is_recurring
    FROM public.holidays h
    WHERE h.organization_id = public.jwt_org_id()
      AND EXTRACT(YEAR FROM h.date) = p_year
    ORDER BY h.date;
$$;

CREATE OR REPLACE FUNCTION public.generate_recurring_holidays(p_year INT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INT := 0;
    v_holiday RECORD;
    v_org_id UUID := public.jwt_org_id();
BEGIN
    IF NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Only admins can generate recurring holidays';
    END IF;

    IF v_org_id IS NULL THEN
        RAISE EXCEPTION 'Organization not found for current user';
    END IF;

    FOR v_holiday IN
        SELECT DISTINCT name, type, EXTRACT(MONTH FROM date)::INT AS month, EXTRACT(DAY FROM date)::INT AS day
        FROM public.holidays
        WHERE organization_id = v_org_id
          AND is_recurring = true
    LOOP
        BEGIN
            INSERT INTO public.holidays (organization_id, name, date, type, is_recurring, description)
            VALUES (
                v_org_id,
                v_holiday.name,
                make_date(p_year, v_holiday.month, v_holiday.day),
                v_holiday.type,
                true,
                'Auto-generated from recurring holiday'
            );
            v_count := v_count + 1;
        EXCEPTION
            WHEN unique_violation THEN
                NULL;
            WHEN datetime_field_overflow THEN
                NULL;
        END;
    END LOOP;

    INSERT INTO public.audit_logs (
        organization_id,
        actor_employee_id,
        action,
        entity,
        entity_id,
        meta
    ) VALUES (
        v_org_id,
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


-- ==========================================
-- 7. NOTIFICATIONS + APPROVAL TRIGGERS (ORG-AWARE)
-- ==========================================
CREATE OR REPLACE FUNCTION public.create_notification(
    p_employee_id UUID,
    p_type TEXT,
    p_title TEXT,
    p_body TEXT DEFAULT NULL,
    p_related_entity_type TEXT DEFAULT NULL,
    p_related_entity_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_notification_id UUID;
    v_org_id UUID;
BEGIN
    SELECT organization_id INTO v_org_id
    FROM public.employees
    WHERE id = p_employee_id;

    INSERT INTO public.notifications (
        organization_id,
        employee_id,
        type,
        title,
        body,
        related_entity_type,
        related_entity_id
    ) VALUES (
        v_org_id,
        p_employee_id,
        p_type,
        p_title,
        p_body,
        p_related_entity_type,
        p_related_entity_id
    )
    RETURNING id INTO v_notification_id;

    RETURN v_notification_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_approval_to_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_request RECORD;
    v_employee RECORD;
    v_manager RECORD;
    v_business_days INT;
BEGIN
    SELECT * INTO v_request
    FROM public.vacation_requests
    WHERE id = NEW.request_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Vacation request not found: %', NEW.request_id;
    END IF;

    SELECT * INTO v_employee
    FROM public.employees
    WHERE id = v_request.employee_id;

    SELECT * INTO v_manager
    FROM public.employees
    WHERE id = NEW.manager_id;

    UPDATE public.vacation_requests
    SET status = NEW.decision,
        updated_at = NOW()
    WHERE id = NEW.request_id;

    v_business_days := public.calculate_business_days_for_org(
        v_request.organization_id,
        v_request.start_date,
        v_request.end_date
    );

    IF NEW.decision = 'approved' AND v_request.type = 'paid' THEN
        UPDATE public.vacation_balances
        SET used_days = used_days + v_business_days,
            updated_at = NOW()
        WHERE employee_id = v_request.employee_id
          AND year = EXTRACT(YEAR FROM v_request.start_date)::INT;

        IF NOT FOUND THEN
            RAISE WARNING 'No vacation balance found for employee % in year %',
                v_request.employee_id, EXTRACT(YEAR FROM v_request.start_date);
        END IF;
    END IF;

    PERFORM public.create_notification(
        v_request.employee_id,
        CASE NEW.decision
            WHEN 'approved' THEN 'request_approved'
            WHEN 'denied' THEN 'request_denied'
        END,
        CASE NEW.decision
            WHEN 'approved' THEN 'Solicitud de vacaciones aprobada'
            WHEN 'denied' THEN 'Solicitud de vacaciones denegada'
        END,
        CASE NEW.decision
            WHEN 'approved' THEN format(
                'Tu solicitud del %s al %s ha sido aprobada por %s.%s',
                to_char(v_request.start_date, 'DD/MM/YYYY'),
                to_char(v_request.end_date, 'DD/MM/YYYY'),
                v_manager.full_name,
                CASE WHEN NEW.comment IS NOT NULL THEN ' Comentario: ' || NEW.comment ELSE '' END
            )
            WHEN 'denied' THEN format(
                'Tu solicitud del %s al %s ha sido denegada por %s.%s',
                to_char(v_request.start_date, 'DD/MM/YYYY'),
                to_char(v_request.end_date, 'DD/MM/YYYY'),
                v_manager.full_name,
                CASE WHEN NEW.comment IS NOT NULL THEN ' Motivo: ' || NEW.comment ELSE '' END
            )
        END,
        'vacation_request',
        NEW.request_id
    );

    INSERT INTO public.audit_logs (
        organization_id,
        actor_employee_id,
        action,
        entity,
        entity_id,
        meta
    ) VALUES (
        v_request.organization_id,
        NEW.manager_id,
        CASE NEW.decision
            WHEN 'approved' THEN 'APPROVE_REQUEST'
            WHEN 'denied' THEN 'DENY_REQUEST'
        END,
        'vacation_requests',
        NEW.request_id,
        jsonb_build_object(
            'decision', NEW.decision,
            'comment', NEW.comment,
            'employee_id', v_request.employee_id,
            'start_date', v_request.start_date,
            'end_date', v_request.end_date,
            'business_days', v_business_days,
            'approved_at', NOW()
        )
    );

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_request_cancellation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_employee RECORD;
    v_business_days INT;
BEGIN
    IF OLD.status != 'cancelled' AND NEW.status = 'cancelled' THEN
        SELECT * INTO v_employee
        FROM public.employees
        WHERE id = NEW.employee_id;

        v_business_days := public.calculate_business_days_for_org(
            NEW.organization_id,
            NEW.start_date,
            NEW.end_date
        );

        IF OLD.status = 'approved' AND NEW.type = 'paid' THEN
            UPDATE public.vacation_balances
            SET used_days = GREATEST(0, used_days - v_business_days),
                updated_at = NOW()
            WHERE employee_id = NEW.employee_id
              AND year = EXTRACT(YEAR FROM NEW.start_date)::INT;

            PERFORM public.create_notification(
                NEW.employee_id,
                'balance_updated',
                'Saldo de vacaciones actualizado',
                format(
                    'Se han restaurado %s dias a tu saldo tras cancelar la solicitud del %s al %s.',
                    v_business_days,
                    to_char(NEW.start_date, 'DD/MM/YYYY'),
                    to_char(NEW.end_date, 'DD/MM/YYYY')
                ),
                'vacation_balance',
                NULL
            );
        END IF;

        INSERT INTO public.audit_logs (
            organization_id,
            actor_employee_id,
            action,
            entity,
            entity_id,
            meta
        ) VALUES (
            NEW.organization_id,
            NEW.employee_id,
            'CANCEL_REQUEST',
            'vacation_requests',
            NEW.id,
            jsonb_build_object(
                'previous_status', OLD.status,
                'start_date', NEW.start_date,
                'end_date', NEW.end_date,
                'business_days_restored', CASE WHEN OLD.status = 'approved' THEN v_business_days ELSE 0 END,
                'cancelled_at', NOW()
            )
        );
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_manager_new_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_employee RECORD;
    v_business_days INT;
    v_managers RECORD;
BEGIN
    SELECT * INTO v_employee
    FROM public.employees
    WHERE id = NEW.employee_id;

    v_business_days := public.calculate_business_days_for_org(
        NEW.organization_id,
        NEW.start_date,
        NEW.end_date
    );

    IF v_employee.manager_employee_id IS NOT NULL THEN
        PERFORM public.create_notification(
            v_employee.manager_employee_id,
            'new_request',
            'Nueva solicitud de vacaciones',
            format(
                '%s ha solicitado vacaciones del %s al %s (%s dias laborables).',
                v_employee.full_name,
                to_char(NEW.start_date, 'DD/MM/YYYY'),
                to_char(NEW.end_date, 'DD/MM/YYYY'),
                v_business_days
            ),
            'vacation_request',
            NEW.id
        );
    END IF;

    FOR v_managers IN
        SELECT id FROM public.employees
        WHERE organization_id = NEW.organization_id
          AND department_id = v_employee.department_id
          AND role = 'manager'
          AND is_active = true
          AND id != NEW.employee_id
          AND (v_employee.manager_employee_id IS NULL OR id != v_employee.manager_employee_id)
    LOOP
        PERFORM public.create_notification(
            v_managers.id,
            'new_request',
            'Nueva solicitud de vacaciones',
            format(
                '%s ha solicitado vacaciones del %s al %s (%s dias laborables).',
                v_employee.full_name,
                to_char(NEW.start_date, 'DD/MM/YYYY'),
                to_char(NEW.end_date, 'DD/MM/YYYY'),
                v_business_days
            ),
            'vacation_request',
            NEW.id
        );
    END LOOP;

    INSERT INTO public.audit_logs (
        organization_id,
        actor_employee_id,
        action,
        entity,
        entity_id,
        meta
    ) VALUES (
        NEW.organization_id,
        NEW.employee_id,
        'CREATE_REQUEST',
        'vacation_requests',
        NEW.id,
        jsonb_build_object(
            'start_date', NEW.start_date,
            'end_date', NEW.end_date,
            'type', NEW.type,
            'reason', NEW.reason,
            'business_days', v_business_days,
            'created_at', NOW()
        )
    );

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_vacation_request(
    p_request_id UUID,
    p_decision TEXT,
    p_comment TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_request RECORD;
    v_approval_id UUID;
    v_manager_id UUID;
BEGIN
    IF p_decision NOT IN ('approved', 'denied') THEN
        RAISE EXCEPTION 'Invalid decision. Must be "approved" or "denied"';
    END IF;

    v_manager_id := public.jwt_employee_id();
    IF v_manager_id IS NULL THEN
        RAISE EXCEPTION 'User not provisioned as employee';
    END IF;

    IF NOT public.jwt_is_manager() THEN
        RAISE EXCEPTION 'Only managers and admins can approve requests';
    END IF;

    SELECT * INTO v_request
    FROM public.vacation_requests
    WHERE id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Vacation request not found';
    END IF;

    IF v_request.organization_id != public.jwt_org_id() THEN
        RAISE EXCEPTION 'Cannot approve requests from another organization';
    END IF;

    IF v_request.status != 'pending' THEN
        RAISE EXCEPTION 'Can only approve/deny pending requests. Current status: %', v_request.status;
    END IF;

    IF v_request.employee_id = v_manager_id THEN
        RAISE EXCEPTION 'Cannot approve your own vacation request';
    END IF;

    IF public.jwt_app_role() = 'manager' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.employees e
            WHERE e.id = v_request.employee_id
              AND e.department_id = public.jwt_department_id()
              AND e.organization_id = public.jwt_org_id()
        ) THEN
            RAISE EXCEPTION 'Cannot approve requests from other departments';
        END IF;
    END IF;

    INSERT INTO public.approvals (
        organization_id,
        request_id,
        manager_id,
        decision,
        comment
    ) VALUES (
        v_request.organization_id,
        p_request_id,
        v_manager_id,
        p_decision,
        p_comment
    )
    RETURNING id INTO v_approval_id;

    RETURN jsonb_build_object(
        'success', true,
        'approval_id', v_approval_id,
        'request_id', p_request_id,
        'decision', p_decision,
        'message', CASE p_decision
            WHEN 'approved' THEN 'Request approved successfully'
            WHEN 'denied' THEN 'Request denied'
        END
    );
EXCEPTION
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', SQLERRM
        );
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_vacation_request(
    p_request_id UUID,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_request RECORD;
    v_employee_id UUID;
BEGIN
    v_employee_id := public.jwt_employee_id();
    IF v_employee_id IS NULL THEN
        RAISE EXCEPTION 'User not provisioned as employee';
    END IF;

    SELECT * INTO v_request
    FROM public.vacation_requests
    WHERE id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Vacation request not found';
    END IF;

    IF v_request.organization_id != public.jwt_org_id() THEN
        RAISE EXCEPTION 'Cannot cancel requests from another organization';
    END IF;

    IF v_request.employee_id != v_employee_id AND NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Can only cancel your own requests';
    END IF;

    IF v_request.status NOT IN ('pending', 'approved') THEN
        RAISE EXCEPTION 'Cannot cancel request with status: %', v_request.status;
    END IF;

    IF v_request.status = 'approved' AND v_request.start_date <= CURRENT_DATE THEN
        IF NOT public.jwt_is_admin() THEN
            RAISE EXCEPTION 'Cannot cancel approved request that has already started';
        END IF;
    END IF;

    UPDATE public.vacation_requests
    SET status = 'cancelled',
        reason = COALESCE(p_reason, reason),
        updated_at = NOW()
    WHERE id = p_request_id;

    RETURN jsonb_build_object(
        'success', true,
        'request_id', p_request_id,
        'previous_status', v_request.status,
        'message', 'Request cancelled successfully'
    );
EXCEPTION
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', SQLERRM
        );
END;
$$;

CREATE OR REPLACE VIEW public.pending_requests_for_manager AS
SELECT
    vr.id,
    vr.employee_id,
    e.full_name AS employee_name,
    e.email AS employee_email,
    d.name AS department_name,
    vr.start_date,
    vr.end_date,
    vr.days_count,
    public.calculate_business_days_for_org(vr.organization_id, vr.start_date, vr.end_date) AS business_days,
    vr.type,
    vr.reason,
    vr.status,
    vr.created_at,
    vb.remaining_days AS employee_remaining_days
FROM public.vacation_requests vr
JOIN public.employees e ON e.id = vr.employee_id
LEFT JOIN public.departments d ON d.id = e.department_id
LEFT JOIN public.vacation_balances vb ON vb.employee_id = e.id
    AND vb.year = EXTRACT(YEAR FROM vr.start_date)
WHERE vr.status = 'pending'
ORDER BY vr.created_at ASC;


-- ==========================================
-- 8. ORGANIZATION ONBOARDING + INVITATIONS
-- ==========================================
CREATE OR REPLACE FUNCTION public.create_employee_for_org(
    p_user_id UUID,
    p_org_id UUID,
    p_role TEXT DEFAULT 'employee',
    p_department_id UUID DEFAULT NULL,
    p_can_invite BOOLEAN DEFAULT false,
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
    SELECT id INTO v_employee_id
    FROM public.employees
    WHERE user_id = p_user_id;

    IF v_employee_id IS NOT NULL THEN
        RAISE EXCEPTION 'User already belongs to an organization';
    END IF;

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

    IF v_email IS NULL THEN
        RAISE EXCEPTION 'Cannot provision employee: email not found for user %', p_user_id;
    END IF;

    INSERT INTO public.employees (
        user_id,
        email,
        full_name,
        role,
        department_id,
        manager_employee_id,
        is_active,
        hire_date,
        organization_id,
        can_invite
    ) VALUES (
        p_user_id,
        v_email,
        COALESCE(v_full_name, split_part(v_email, '@', 1)),
        p_role,
        p_department_id,
        NULL,
        true,
        CURRENT_DATE,
        p_org_id,
        p_can_invite
    )
    RETURNING id INTO v_employee_id;

    INSERT INTO public.vacation_balances (
        organization_id,
        employee_id,
        year,
        total_days,
        used_days
    ) VALUES (
        p_org_id,
        v_employee_id,
        v_current_year,
        p_default_vacation_days,
        0
    )
    ON CONFLICT (employee_id, year) DO NOTHING;

    RETURN v_employee_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_employee_for_org(UUID, UUID, TEXT, UUID, BOOLEAN, INT) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.create_organization(
    p_name TEXT,
    p_default_vacation_days INT DEFAULT 22
)
RETURNS TABLE (
    organization_id UUID,
    employee_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_org_id UUID;
    v_employee_id UUID;
    v_department_id UUID;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    IF EXISTS (SELECT 1 FROM public.employees WHERE user_id = v_user_id) THEN
        RAISE EXCEPTION 'User already belongs to an organization';
    END IF;

    INSERT INTO public.organizations (name, created_by_user_id)
    VALUES (p_name, v_user_id)
    RETURNING id INTO v_org_id;

    INSERT INTO public.departments (organization_id, name, description)
    VALUES (v_org_id, 'General', 'Default department')
    RETURNING id INTO v_department_id;

    v_employee_id := public.create_employee_for_org(
        v_user_id,
        v_org_id,
        'owner',
        v_department_id,
        true,
        p_default_vacation_days
    );

    PERFORM public.invalidate_user_sessions(v_user_id);

    RETURN QUERY SELECT v_org_id, v_employee_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_invitation(
    p_role TEXT DEFAULT 'employee',
    p_department_id UUID DEFAULT NULL,
    p_email TEXT DEFAULT NULL,
    p_can_invite BOOLEAN DEFAULT false,
    p_expires_in_days INT DEFAULT 7
)
RETURNS TABLE (
    invitation_id UUID,
    invite_token TEXT,
    expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_inviter_id UUID := public.jwt_employee_id();
    v_token TEXT;
    v_token_hash TEXT;
    v_expires_at TIMESTAMPTZ;
BEGIN
    IF v_org_id IS NULL OR v_inviter_id IS NULL THEN
        RAISE EXCEPTION 'User not provisioned or organization missing';
    END IF;

    IF NOT public.jwt_can_invite() THEN
        RAISE EXCEPTION 'Insufficient permissions to invite users';
    END IF;

    IF p_role NOT IN ('employee', 'manager', 'admin') THEN
        RAISE EXCEPTION 'Invalid role for invitation';
    END IF;

    IF p_department_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.departments
            WHERE id = p_department_id
              AND organization_id = v_org_id
        ) THEN
            RAISE EXCEPTION 'Department does not belong to your organization';
        END IF;
    END IF;

    IF p_role = 'employee' THEN
        p_can_invite := false;
    END IF;

    v_token := encode(gen_random_bytes(32), 'hex');
    v_token_hash := encode(digest(v_token, 'sha256'), 'hex');
    v_expires_at := NOW() + make_interval(days => GREATEST(p_expires_in_days, 1));

    INSERT INTO public.invitations (
        organization_id,
        invited_by_employee_id,
        email,
        role,
        department_id,
        can_invite,
        token_hash,
        status,
        expires_at
    ) VALUES (
        v_org_id,
        v_inviter_id,
        p_email,
        p_role,
        p_department_id,
        p_can_invite,
        v_token_hash,
        'pending',
        v_expires_at
    )
    RETURNING id INTO invitation_id;

    invite_token := v_token;
    expires_at := v_expires_at;

    RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_invitation(p_token TEXT)
RETURNS TABLE (
    organization_id UUID,
    employee_id UUID,
    role TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_email TEXT;
    v_invitation RECORD;
    v_token_hash TEXT;
    v_employee_id UUID;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    SELECT email INTO v_email
    FROM auth.users
    WHERE id = v_user_id;

    v_token_hash := encode(digest(p_token, 'sha256'), 'hex');

    SELECT * INTO v_invitation
    FROM public.invitations
    WHERE token_hash = v_token_hash
      AND status = 'pending'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invitation not found or already used';
    END IF;

    IF v_invitation.expires_at < NOW() THEN
        UPDATE public.invitations
        SET status = 'expired', updated_at = NOW()
        WHERE id = v_invitation.id;
        RAISE EXCEPTION 'Invitation expired';
    END IF;

    IF v_invitation.email IS NOT NULL AND v_invitation.email != v_email THEN
        RAISE EXCEPTION 'This invitation is tied to another email address';
    END IF;

    IF EXISTS (SELECT 1 FROM public.employees WHERE user_id = v_user_id) THEN
        RAISE EXCEPTION 'User already belongs to an organization';
    END IF;

    v_employee_id := public.create_employee_for_org(
        v_user_id,
        v_invitation.organization_id,
        v_invitation.role,
        v_invitation.department_id,
        v_invitation.can_invite,
        22
    );

    UPDATE public.invitations
    SET status = 'accepted',
        accepted_at = NOW(),
        accepted_by_user_id = v_user_id
    WHERE id = v_invitation.id;

    PERFORM public.invalidate_user_sessions(v_user_id);

    RETURN QUERY SELECT v_invitation.organization_id, v_employee_id, v_invitation.role;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_invitation(p_invitation_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
BEGIN
    IF v_org_id IS NULL OR NOT public.jwt_can_invite() THEN
        RAISE EXCEPTION 'Insufficient permissions';
    END IF;

    UPDATE public.invitations
    SET status = 'revoked', updated_at = NOW()
    WHERE id = p_invitation_id
      AND organization_id = v_org_id
      AND status = 'pending';

    RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.transfer_organization_ownership(p_new_owner_employee_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_current_owner_id UUID := public.jwt_employee_id();
BEGIN
    IF v_org_id IS NULL OR v_current_owner_id IS NULL THEN
        RAISE EXCEPTION 'User not provisioned or organization missing';
    END IF;

    IF NOT public.jwt_is_owner() THEN
        RAISE EXCEPTION 'Only owners can transfer ownership';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.employees
        WHERE id = p_new_owner_employee_id
          AND organization_id = v_org_id
          AND is_active = true
    ) THEN
        RAISE EXCEPTION 'New owner must be an active member of your organization';
    END IF;

    UPDATE public.employees
    SET role = 'admin'
    WHERE id = v_current_owner_id;

    UPDATE public.employees
    SET role = 'owner', can_invite = true
    WHERE id = p_new_owner_employee_id;

    PERFORM public.invalidate_user_sessions((SELECT user_id FROM public.employees WHERE id = v_current_owner_id));
    PERFORM public.invalidate_user_sessions((SELECT user_id FROM public.employees WHERE id = p_new_owner_employee_id));

    RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_organization(TEXT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_invitation(TEXT, UUID, TEXT, BOOLEAN, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_invitation(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_invitation(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_organization_ownership(UUID) TO authenticated;


-- ==========================================
-- 9. OWNER PRESENCE GUARANTEE
-- ==========================================
CREATE OR REPLACE FUNCTION public.enforce_org_owner_presence()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID;
BEGIN
    v_org_id := COALESCE(NEW.organization_id, OLD.organization_id);

    IF v_org_id IS NULL THEN
        RETURN NEW;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.employees
        WHERE organization_id = v_org_id
          AND role = 'owner'
          AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Organization must have at least one active owner';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ensure_org_owner_on_employee_change ON public.employees;
CREATE CONSTRAINT TRIGGER ensure_org_owner_on_employee_change
AFTER UPDATE OF role, is_active, organization_id OR DELETE ON public.employees
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION public.enforce_org_owner_presence();


-- ==========================================
-- 10. SESSION INVALIDATION ON PERMISSION CHANGES
-- ==========================================
CREATE OR REPLACE FUNCTION public.handle_employee_permission_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF (
        NEW.role IS DISTINCT FROM OLD.role OR
        NEW.department_id IS DISTINCT FROM OLD.department_id OR
        NEW.organization_id IS DISTINCT FROM OLD.organization_id OR
        NEW.is_active IS DISTINCT FROM OLD.is_active OR
        NEW.can_invite IS DISTINCT FROM OLD.can_invite
    ) THEN
        PERFORM public.invalidate_user_sessions(NEW.user_id);
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_employee_permission_change ON public.employees;
CREATE TRIGGER on_employee_permission_change
    AFTER UPDATE ON public.employees
    FOR EACH ROW EXECUTE FUNCTION public.handle_employee_permission_change();


-- ==========================================
-- 11. UPDATE is_admin() FUNCTION
-- ==========================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.employees
        WHERE user_id = auth.uid()
          AND role IN ('admin', 'owner')
          AND is_active = true
    );
$$;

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
    IF NOT (
        public.jwt_is_admin()
        OR (
            public.jwt_app_role() = 'manager'
            AND public.jwt_department_id() = p_department_id
        )
    ) THEN
        RAISE EXCEPTION 'Access denied: insufficient permissions';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.departments d
        WHERE d.id = p_department_id
          AND d.organization_id = public.jwt_org_id()
    ) THEN
        RAISE EXCEPTION 'Department not found in your organization';
    END IF;

    RETURN QUERY
    SELECT
        e.id,
        e.full_name,
        e.email,
        e.role
    FROM public.employees e
    WHERE e.department_id = p_department_id
      AND e.organization_id = public.jwt_org_id()
      AND e.is_active = true
    ORDER BY e.full_name;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_department_employees(UUID) TO authenticated;


-- ==========================================
-- 12. RLS POLICIES (ORG-AWARE)
-- ==========================================
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "organizations_select_policy" ON public.organizations;
DROP POLICY IF EXISTS "organizations_update_policy" ON public.organizations;
DROP POLICY IF EXISTS "organizations_delete_policy" ON public.organizations;

CREATE POLICY "organizations_select_policy"
ON public.organizations FOR SELECT
TO authenticated
USING (id = public.jwt_org_id());

CREATE POLICY "organizations_update_policy"
ON public.organizations FOR UPDATE
TO authenticated
USING (public.jwt_is_owner())
WITH CHECK (public.jwt_is_owner());

CREATE POLICY "organizations_delete_policy"
ON public.organizations FOR DELETE
TO authenticated
USING (public.jwt_is_owner());

DROP POLICY IF EXISTS "invitations_select_policy" ON public.invitations;
DROP POLICY IF EXISTS "invitations_insert_policy" ON public.invitations;
DROP POLICY IF EXISTS "invitations_update_policy" ON public.invitations;
DROP POLICY IF EXISTS "invitations_delete_policy" ON public.invitations;

CREATE POLICY "invitations_select_policy"
ON public.invitations FOR SELECT
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND public.jwt_can_invite()
);

CREATE POLICY "invitations_insert_policy"
ON public.invitations FOR INSERT
TO authenticated
WITH CHECK (
    organization_id = public.jwt_org_id()
    AND public.jwt_can_invite()
);

CREATE POLICY "invitations_update_policy"
ON public.invitations FOR UPDATE
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND public.jwt_can_invite()
)
WITH CHECK (
    organization_id = public.jwt_org_id()
    AND public.jwt_can_invite()
);

CREATE POLICY "invitations_delete_policy"
ON public.invitations FOR DELETE
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND public.jwt_is_admin()
);

DROP POLICY IF EXISTS "Departments are viewable by authenticated users" ON public.departments;
DROP POLICY IF EXISTS "Admins can create departments" ON public.departments;
DROP POLICY IF EXISTS "Admins can update departments" ON public.departments;
DROP POLICY IF EXISTS "Admins can delete departments" ON public.departments;

CREATE POLICY "departments_select_policy"
ON public.departments FOR SELECT
TO authenticated
USING (organization_id = public.jwt_org_id());

CREATE POLICY "departments_insert_policy"
ON public.departments FOR INSERT
TO authenticated
WITH CHECK (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

CREATE POLICY "departments_update_policy"
ON public.departments FOR UPDATE
TO authenticated
USING (organization_id = public.jwt_org_id() AND public.jwt_is_admin())
WITH CHECK (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

CREATE POLICY "departments_delete_policy"
ON public.departments FOR DELETE
TO authenticated
USING (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

DROP POLICY IF EXISTS "employees_select_policy" ON public.employees;
DROP POLICY IF EXISTS "employees_insert_policy" ON public.employees;
DROP POLICY IF EXISTS "employees_update_policy" ON public.employees;
DROP POLICY IF EXISTS "employees_delete_policy" ON public.employees;

CREATE POLICY "employees_select_policy"
ON public.employees FOR SELECT
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND (
        user_id = auth.uid()
        OR public.jwt_is_admin()
        OR (
            public.jwt_app_role() = 'manager'
            AND department_id = public.jwt_department_id()
        )
    )
);

CREATE POLICY "employees_insert_policy"
ON public.employees FOR INSERT
TO authenticated
WITH CHECK (
    organization_id = public.jwt_org_id()
    AND public.jwt_is_admin()
);

CREATE POLICY "employees_update_policy"
ON public.employees FOR UPDATE
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND (
        public.jwt_is_admin()
        OR (
            public.jwt_app_role() = 'manager'
            AND department_id = public.jwt_department_id()
        )
        OR user_id = auth.uid()
    )
)
WITH CHECK (
    organization_id = public.jwt_org_id()
    AND (
        public.jwt_is_admin()
        OR (
            public.jwt_app_role() = 'manager'
            AND department_id = public.jwt_department_id()
        )
        OR user_id = auth.uid()
    )
);

CREATE POLICY "employees_delete_policy"
ON public.employees FOR DELETE
TO authenticated
USING (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

DROP POLICY IF EXISTS "vacation_balances_select_policy" ON public.vacation_balances;
DROP POLICY IF EXISTS "vacation_balances_insert_policy" ON public.vacation_balances;
DROP POLICY IF EXISTS "vacation_balances_update_policy" ON public.vacation_balances;
DROP POLICY IF EXISTS "vacation_balances_delete_policy" ON public.vacation_balances;

CREATE POLICY "vacation_balances_select_policy"
ON public.vacation_balances FOR SELECT
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND (
        employee_id = public.jwt_employee_id()
        OR public.jwt_is_admin()
        OR (
            public.jwt_app_role() = 'manager'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = vacation_balances.employee_id
                  AND e.department_id = public.jwt_department_id()
                  AND e.organization_id = public.jwt_org_id()
            )
        )
    )
);

CREATE POLICY "vacation_balances_insert_policy"
ON public.vacation_balances FOR INSERT
TO authenticated
WITH CHECK (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

CREATE POLICY "vacation_balances_update_policy"
ON public.vacation_balances FOR UPDATE
TO authenticated
USING (organization_id = public.jwt_org_id() AND public.jwt_is_admin())
WITH CHECK (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

CREATE POLICY "vacation_balances_delete_policy"
ON public.vacation_balances FOR DELETE
TO authenticated
USING (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

DROP POLICY IF EXISTS "vacation_requests_select_policy" ON public.vacation_requests;
DROP POLICY IF EXISTS "vacation_requests_insert_policy" ON public.vacation_requests;
DROP POLICY IF EXISTS "vacation_requests_cancel_own_policy" ON public.vacation_requests;
DROP POLICY IF EXISTS "vacation_requests_approve_policy" ON public.vacation_requests;
DROP POLICY IF EXISTS "vacation_requests_delete_policy" ON public.vacation_requests;

CREATE POLICY "vacation_requests_select_policy"
ON public.vacation_requests FOR SELECT
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND (
        employee_id = public.jwt_employee_id()
        OR public.jwt_is_admin()
        OR (
            public.jwt_app_role() = 'manager'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = vacation_requests.employee_id
                  AND e.department_id = public.jwt_department_id()
                  AND e.organization_id = public.jwt_org_id()
            )
        )
    )
);

CREATE POLICY "vacation_requests_insert_policy"
ON public.vacation_requests FOR INSERT
TO authenticated
WITH CHECK (
    organization_id = public.jwt_org_id()
    AND employee_id = public.jwt_employee_id()
    AND public.jwt_is_active()
);

CREATE POLICY "vacation_requests_cancel_own_policy"
ON public.vacation_requests FOR UPDATE
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND employee_id = public.jwt_employee_id()
    AND status = 'pending'
)
WITH CHECK (
    organization_id = public.jwt_org_id()
    AND employee_id = public.jwt_employee_id()
    AND status = 'cancelled'
);

CREATE POLICY "vacation_requests_approve_policy"
ON public.vacation_requests FOR UPDATE
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND (
        public.jwt_is_admin()
        OR (
            public.jwt_app_role() = 'manager'
            AND employee_id != public.jwt_employee_id()
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = vacation_requests.employee_id
                  AND e.department_id = public.jwt_department_id()
                  AND e.organization_id = public.jwt_org_id()
            )
        )
    )
)
WITH CHECK (status IN ('approved', 'denied'));

CREATE POLICY "vacation_requests_delete_policy"
ON public.vacation_requests FOR DELETE
TO authenticated
USING (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

DROP POLICY IF EXISTS "approvals_select_policy" ON public.approvals;
DROP POLICY IF EXISTS "approvals_insert_policy" ON public.approvals;
DROP POLICY IF EXISTS "approvals_update_policy" ON public.approvals;
DROP POLICY IF EXISTS "approvals_delete_policy" ON public.approvals;

CREATE POLICY "approvals_select_policy"
ON public.approvals FOR SELECT
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND (
        public.jwt_is_admin()
        OR public.jwt_app_role() = 'manager'
        OR EXISTS (
            SELECT 1 FROM public.vacation_requests r
            WHERE r.id = approvals.request_id
              AND r.employee_id = public.jwt_employee_id()
        )
    )
);

CREATE POLICY "approvals_insert_policy"
ON public.approvals FOR INSERT
TO authenticated
WITH CHECK (
    organization_id = public.jwt_org_id()
    AND public.jwt_is_manager()
    AND manager_id = public.jwt_employee_id()
);

CREATE POLICY "approvals_update_policy"
ON public.approvals FOR UPDATE
TO authenticated
USING (organization_id = public.jwt_org_id() AND public.jwt_is_admin())
WITH CHECK (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

CREATE POLICY "approvals_delete_policy"
ON public.approvals FOR DELETE
TO authenticated
USING (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

DROP POLICY IF EXISTS "notifications_select_policy" ON public.notifications;
DROP POLICY IF EXISTS "notifications_insert_policy" ON public.notifications;
DROP POLICY IF EXISTS "notifications_update_policy" ON public.notifications;
DROP POLICY IF EXISTS "notifications_delete_policy" ON public.notifications;

CREATE POLICY "notifications_select_policy"
ON public.notifications FOR SELECT
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND employee_id = public.jwt_employee_id()
);

CREATE POLICY "notifications_insert_policy"
ON public.notifications FOR INSERT
TO authenticated
WITH CHECK (organization_id = public.jwt_org_id());

CREATE POLICY "notifications_update_policy"
ON public.notifications FOR UPDATE
TO authenticated
USING (organization_id = public.jwt_org_id() AND employee_id = public.jwt_employee_id())
WITH CHECK (organization_id = public.jwt_org_id() AND employee_id = public.jwt_employee_id());

CREATE POLICY "notifications_delete_policy"
ON public.notifications FOR DELETE
TO authenticated
USING (organization_id = public.jwt_org_id() AND employee_id = public.jwt_employee_id());

DROP POLICY IF EXISTS "holidays_select_policy" ON public.holidays;
DROP POLICY IF EXISTS "holidays_insert_policy" ON public.holidays;
DROP POLICY IF EXISTS "holidays_update_policy" ON public.holidays;
DROP POLICY IF EXISTS "holidays_delete_policy" ON public.holidays;

CREATE POLICY "holidays_select_policy"
ON public.holidays FOR SELECT
TO authenticated
USING (organization_id = public.jwt_org_id());

CREATE POLICY "holidays_insert_policy"
ON public.holidays FOR INSERT
TO authenticated
WITH CHECK (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

CREATE POLICY "holidays_update_policy"
ON public.holidays FOR UPDATE
TO authenticated
USING (organization_id = public.jwt_org_id() AND public.jwt_is_admin())
WITH CHECK (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

CREATE POLICY "holidays_delete_policy"
ON public.holidays FOR DELETE
TO authenticated
USING (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

DROP POLICY IF EXISTS "audit_logs_select_policy" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_insert_policy" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_update_policy" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_delete_policy" ON public.audit_logs;

CREATE POLICY "audit_logs_select_policy"
ON public.audit_logs FOR SELECT
TO authenticated
USING (
    organization_id = public.jwt_org_id()
    AND (
        public.jwt_is_admin()
        OR actor_employee_id = public.jwt_employee_id()
    )
);

CREATE POLICY "audit_logs_insert_policy"
ON public.audit_logs FOR INSERT
TO authenticated
WITH CHECK (organization_id = public.jwt_org_id());

CREATE POLICY "audit_logs_update_policy"
ON public.audit_logs FOR UPDATE
TO authenticated
USING (false)
WITH CHECK (false);

CREATE POLICY "audit_logs_delete_policy"
ON public.audit_logs FOR DELETE
TO authenticated
USING (false);


-- ==========================================
-- 13. REVOKE LEGACY PROVISIONING RPCs
-- ==========================================
REVOKE EXECUTE ON FUNCTION public.provision_new_employee(UUID, TEXT, TEXT, INT) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.get_or_provision_employee(UUID) FROM authenticated;
