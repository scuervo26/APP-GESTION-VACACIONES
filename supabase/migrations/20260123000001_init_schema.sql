-- =================================================================================================
-- INITIAL SCHEMA MIGRATION: 20260123000001_init_schema.sql
-- Description: Core Postgres schema for the Vacation Management app.
-- Notes:
--   - DATE columns are timezone-agnostic calendar dates (YYYY-MM-DD).
--   - TIMESTAMPTZ columns store timezone-aware timestamps.
--   - Rollover and accrual logic should be implemented by yearly jobs/scripts.
-- =================================================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 2. UPDATED_AT TRIGGER FUNCTION
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3. DEPARTMENTS
CREATE TABLE public.departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.departments IS 'Organization units that group employees.';
COMMENT ON COLUMN public.departments.name IS 'Display name for the department.';

-- 4. EMPLOYEES
CREATE TABLE public.employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE CHECK (email ~* '^.+@.+\..+$'),
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'employee' CHECK (role IN ('employee', 'manager', 'admin')),
    department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
    manager_employee_id UUID REFERENCES public.employees(id),
    is_active BOOLEAN NOT NULL DEFAULT true,
    hire_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.employees IS 'Employee profile linked 1:1 with auth.users.';
COMMENT ON COLUMN public.employees.user_id IS 'Supabase auth.users foreign key.';
COMMENT ON COLUMN public.employees.manager_employee_id IS 'Self-referential manager assignment.';
COMMENT ON COLUMN public.employees.is_active IS 'Soft delete flag; inactive employees are excluded from most queries.';

CREATE INDEX idx_employees_user_id ON public.employees(user_id);
CREATE INDEX idx_employees_department_id ON public.employees(department_id);
CREATE INDEX idx_employees_manager_id ON public.employees(manager_employee_id);
CREATE INDEX idx_employees_is_active ON public.employees(is_active) WHERE is_active = true;

-- 5. VACATION BALANCES
CREATE TABLE public.vacation_balances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    year INT NOT NULL CHECK (year BETWEEN 2000 AND 2100),
    total_days INT NOT NULL DEFAULT 0 CHECK (total_days >= 0),
    used_days INT NOT NULL DEFAULT 0 CHECK (used_days >= 0),
    remaining_days INT GENERATED ALWAYS AS (total_days - used_days) STORED,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT vacation_balances_employee_year_key UNIQUE (employee_id, year),
    CONSTRAINT vacation_balances_usage_check CHECK (used_days <= total_days)
);

COMMENT ON TABLE public.vacation_balances IS 'Annual vacation entitlement per employee.';
COMMENT ON COLUMN public.vacation_balances.total_days IS 'Allocated days for the year.';
COMMENT ON COLUMN public.vacation_balances.remaining_days IS 'Generated: total_days minus used_days.';
COMMENT ON COLUMN public.vacation_balances.year IS 'Calendar year; rollover handled by scheduled jobs.';

CREATE INDEX idx_vacation_balances_employee_year ON public.vacation_balances(employee_id, year);

-- 6. VACATION REQUESTS
CREATE TABLE public.vacation_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    type TEXT NOT NULL DEFAULT 'paid' CHECK (type IN ('paid', 'unpaid', 'sick', 'personal')),
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied', 'cancelled')),
    days_count INT GENERATED ALWAYS AS (end_date - start_date + 1) STORED,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT vacation_requests_date_order CHECK (end_date >= start_date),
    CONSTRAINT vacation_requests_max_duration CHECK ((end_date - start_date) < 365)
);

COMMENT ON TABLE public.vacation_requests IS 'Requests for time off; overlaps prevented for pending/approved.';
COMMENT ON COLUMN public.vacation_requests.start_date IS 'Calendar date (timezone agnostic).';
COMMENT ON COLUMN public.vacation_requests.end_date IS 'Calendar date (timezone agnostic).';
COMMENT ON COLUMN public.vacation_requests.type IS 'Future extension: half-day or hourly requests.';

ALTER TABLE public.vacation_requests
    ADD CONSTRAINT idx_no_overlap
    EXCLUDE USING gist (
        employee_id WITH =,
        daterange(start_date, end_date, '[]') WITH &&
    ) WHERE (status IN ('pending', 'approved'));

CREATE INDEX idx_vacation_requests_employee_id ON public.vacation_requests(employee_id);
CREATE INDEX idx_vacation_requests_status ON public.vacation_requests(status);
CREATE INDEX idx_vacation_requests_dates ON public.vacation_requests(start_date, end_date);
CREATE INDEX idx_vacation_requests_employee_status ON public.vacation_requests(employee_id, status);

-- 7. APPROVALS
CREATE TABLE public.approvals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES public.vacation_requests(id) ON DELETE CASCADE,
    manager_id UUID NOT NULL REFERENCES public.employees(id),
    decision TEXT NOT NULL CHECK (decision IN ('approved', 'denied')),
    comment TEXT,
    decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT approvals_request_unique UNIQUE (request_id)
);

COMMENT ON TABLE public.approvals IS 'Manager decision per request; one approval per request.';
COMMENT ON COLUMN public.approvals.manager_id IS 'Approver; cannot be the same employee as the request owner.';

CREATE INDEX idx_approvals_request_id ON public.approvals(request_id);
CREATE INDEX idx_approvals_manager_id ON public.approvals(manager_id);

-- 8. AUDIT LOG
CREATE TABLE public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id UUID NOT NULL,
    meta JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.audit_logs IS 'Append-only system activity log. Avoid UPDATE or DELETE.';
COMMENT ON COLUMN public.audit_logs.meta IS 'Flexible metadata payload for auditing.';
COMMENT ON COLUMN public.audit_logs.action IS 'Action name such as CREATE_REQUEST or APPROVE_REQUEST.';
COMMENT ON COLUMN public.audit_logs.entity IS 'Table or domain entity affected.';
COMMENT ON COLUMN public.audit_logs.entity_id IS 'Primary key of the affected entity.';

CREATE INDEX idx_audit_log_actor ON public.audit_logs(actor_employee_id);
CREATE INDEX idx_audit_log_entity ON public.audit_logs(entity, entity_id);
CREATE INDEX idx_audit_log_created_at ON public.audit_logs(created_at DESC);

-- 9. TRIGGERS
CREATE TRIGGER set_departments_updated_at
    BEFORE UPDATE ON public.departments
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER set_employees_updated_at
    BEFORE UPDATE ON public.employees
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER set_vacation_balances_updated_at
    BEFORE UPDATE ON public.vacation_balances
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER set_vacation_requests_updated_at
    BEFORE UPDATE ON public.vacation_requests
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER set_approvals_updated_at
    BEFORE UPDATE ON public.approvals
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER set_audit_log_updated_at
    BEFORE UPDATE ON public.audit_logs
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 10. SELF-APPROVAL GUARD
CREATE OR REPLACE FUNCTION public.enforce_no_self_approval()
RETURNS TRIGGER AS $$
DECLARE
    request_employee_id UUID;
BEGIN
    SELECT employee_id INTO request_employee_id
    FROM public.vacation_requests
    WHERE id = NEW.request_id;

    IF request_employee_id = NEW.manager_id THEN
        RAISE EXCEPTION 'Managers cannot approve their own requests.';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER approvals_no_self_approval
    BEFORE INSERT OR UPDATE ON public.approvals
    FOR EACH ROW EXECUTE FUNCTION public.enforce_no_self_approval();
