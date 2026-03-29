-- =================================================================================================
-- SEED DATA: Local Development Environment
-- =================================================================================================

-- Truncate in reverse dependency order
TRUNCATE TABLE
  public.notifications,
  public.approvals,
  public.vacation_requests,
  public.vacation_balances,
  public.audit_logs,
  public.employees,
  public.departments,
  public.invitations,
  public.organizations
RESTART IDENTITY CASCADE;

-- Note: holidays table is NOT truncated as it's seeded in migration with recurring holidays

-- 0. AUTH USERS (Required for employees.user_id FK)
-- Note: GoTrue requires token fields to be empty strings, not NULL
INSERT INTO auth.users (
  id,
  instance_id,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  is_super_admin,
  created_at,
  updated_at,
  aud,
  role,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change,
  email_change_token_current,
  reauthentication_token,
  phone,
  phone_change,
  phone_change_token
)
VALUES
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'admin@company.com', crypt('password', gen_salt('bf')), NOW(), '{"provider":"email","providers":["email"]}', '{}'::jsonb, false, NOW(), NOW(), 'authenticated', 'authenticated', '', '', '', '', '', '', NULL, '', ''),
  ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'it.manager@company.com', crypt('password', gen_salt('bf')), NOW(), '{"provider":"email","providers":["email"]}', '{}'::jsonb, false, NOW(), NOW(), 'authenticated', 'authenticated', '', '', '', '', '', '', NULL, '', ''),
  ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'developer@company.com', crypt('password', gen_salt('bf')), NOW(), '{"provider":"email","providers":["email"]}', '{}'::jsonb, false, NOW(), NOW(), 'authenticated', 'authenticated', '', '', '', '', '', '', NULL, '', ''),
  ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'hr.manager@company.com', crypt('password', gen_salt('bf')), NOW(), '{"provider":"email","providers":["email"]}', '{}'::jsonb, false, NOW(), NOW(), 'authenticated', 'authenticated', '', '', '', '', '', '', NULL, '', ''),
  ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000000', 'finance.analyst@company.com', crypt('password', gen_salt('bf')), NOW(), '{"provider":"email","providers":["email"]}', '{}'::jsonb, false, NOW(), NOW(), 'authenticated', 'authenticated', '', '', '', '', '', '', NULL, '', '');

-- 0b. AUTH IDENTITIES (Required for email/password sign-in)
INSERT INTO auth.identities (
  id,
  user_id,
  provider_id,
  identity_data,
  provider,
  last_sign_in_at,
  created_at,
  updated_at
)
VALUES
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'admin@company.com', '{"sub":"00000000-0000-0000-0000-000000000001","email":"admin@company.com","email_verified":true}'::jsonb, 'email', NOW(), NOW(), NOW()),
  ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'it.manager@company.com', '{"sub":"00000000-0000-0000-0000-000000000002","email":"it.manager@company.com","email_verified":true}'::jsonb, 'email', NOW(), NOW(), NOW()),
  ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003', 'developer@company.com', '{"sub":"00000000-0000-0000-0000-000000000003","email":"developer@company.com","email_verified":true}'::jsonb, 'email', NOW(), NOW(), NOW()),
  ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000004', 'hr.manager@company.com', '{"sub":"00000000-0000-0000-0000-000000000004","email":"hr.manager@company.com","email_verified":true}'::jsonb, 'email', NOW(), NOW(), NOW()),
  ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000005', 'finance.analyst@company.com', '{"sub":"00000000-0000-0000-0000-000000000005","email":"finance.analyst@company.com","email_verified":true}'::jsonb, 'email', NOW(), NOW(), NOW());

-- 1. ORGANIZATIONS
INSERT INTO public.organizations (id, name, created_by_user_id)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Default Organization', '00000000-0000-0000-0000-000000000001');

-- 2. DEPARTMENTS
INSERT INTO public.departments (id, organization_id, name, description)
VALUES
  ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '11111111-1111-1111-1111-111111111111', 'Executive', 'C-Level and Admin'),
  ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12', '11111111-1111-1111-1111-111111111111', 'IT', 'Information Technology'),
  ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a13', '11111111-1111-1111-1111-111111111111', 'HR', 'Human Resources'),
  ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a14', '11111111-1111-1111-1111-111111111111', 'Finance', 'Accounting and Payroll');
-- 3. EMPLOYEES (Mocking Auth Link)
INSERT INTO public.employees (id, user_id, email, full_name, role, department_id, organization_id, can_invite, is_active)
VALUES
  ('b1000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'admin@company.com', 'System Admin', 'owner', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '11111111-1111-1111-1111-111111111111', true, true);

INSERT INTO public.employees (id, user_id, email, full_name, role, department_id, manager_employee_id, organization_id, can_invite)
VALUES
  ('b1000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'it.manager@company.com', 'IT Manager', 'manager', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12', 'b1000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', false),
  ('b1000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003', 'developer@company.com', 'Senior Developer', 'employee', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12', 'b1000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', false),
  ('b1000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000004', 'hr.manager@company.com', 'HR Director', 'manager', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a13', 'b1000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', false),
  ('b1000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000005', 'finance.analyst@company.com', 'Finance Analyst', 'employee', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a14', 'b1000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', false);

-- 4. VACATION BALANCES (Current Year)
INSERT INTO public.vacation_balances (organization_id, employee_id, year, total_days, used_days)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000001', DATE_PART('year', CURRENT_DATE)::INT, 30, 5),
  ('11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000002', DATE_PART('year', CURRENT_DATE)::INT, 25, 0),
  ('11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000003', DATE_PART('year', CURRENT_DATE)::INT, 22, 4),
  ('11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000004', DATE_PART('year', CURRENT_DATE)::INT, 25, 2),
  ('11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000005', DATE_PART('year', CURRENT_DATE)::INT, 20, 0);

-- 5. VACATION REQUESTS
INSERT INTO public.vacation_requests (id, organization_id, employee_id, start_date, end_date, type, status, reason)
VALUES
  ('c1000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000003', CURRENT_DATE + 10, CURRENT_DATE + 14, 'paid', 'pending', 'Summer Holiday'),
  ('c1000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000003', CURRENT_DATE - 20, CURRENT_DATE - 15, 'paid', 'approved', 'Winter Break'),
  ('c1000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000004', CURRENT_DATE + 30, CURRENT_DATE + 32, 'personal', 'pending', 'Family event'),
  ('c1000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000005', CURRENT_DATE - 8, CURRENT_DATE - 6, 'sick', 'denied', 'Medical leave');

-- 6. APPROVALS
INSERT INTO public.approvals (organization_id, request_id, manager_id, decision, comment)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'c1000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000002', 'approved', 'Have fun!'),
  ('11111111-1111-1111-1111-111111111111', 'c1000000-0000-0000-0000-000000000004', 'b1000000-0000-0000-0000-000000000001', 'denied', 'Insufficient documentation.');

-- 7. AUDIT LOGS
INSERT INTO public.audit_logs (organization_id, actor_employee_id, action, entity, entity_id, meta)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000002', 'APPROVE_REQUEST', 'vacation_requests', 'c1000000-0000-0000-0000-000000000002', '{"decision":"approved"}'),
  ('11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000001', 'DENY_REQUEST', 'vacation_requests', 'c1000000-0000-0000-0000-000000000004', '{"decision":"denied"}');

-- 8. NOTIFICATIONS (Sample notifications for testing)
INSERT INTO public.notifications (organization_id, employee_id, type, title, body, related_entity_type, related_entity_id, is_read, created_at)
VALUES
  -- Welcome notification for developer
  ('11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000003', 'welcome', 'Bienvenido al Sistema de Vacaciones', 'Tu cuenta ha sido configurada correctamente. Ya puedes solicitar tus vacaciones.', 'employee', 'b1000000-0000-0000-0000-000000000003', true, NOW() - INTERVAL '30 days'),
  -- Approval notification for developer
  ('11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000003', 'request_approved', 'Solicitud de vacaciones aprobada', 'Tu solicitud de Winter Break ha sido aprobada por IT Manager.', 'vacation_request', 'c1000000-0000-0000-0000-000000000002', true, NOW() - INTERVAL '25 days'),
  -- Denial notification for finance analyst
  ('11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000005', 'request_denied', 'Solicitud de vacaciones denegada', 'Tu solicitud de Medical leave ha sido denegada. Motivo: Insufficient documentation.', 'vacation_request', 'c1000000-0000-0000-0000-000000000004', false, NOW() - INTERVAL '5 days'),
  -- New request notification for IT Manager
  ('11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000002', 'new_request', 'Nueva solicitud de vacaciones', 'Senior Developer ha solicitado vacaciones del 03/02/2026 al 07/02/2026 (5 dias laborables).', 'vacation_request', 'c1000000-0000-0000-0000-000000000001', false, NOW() - INTERVAL '2 days'),
  -- New request notification for Admin (from HR)
  ('11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000001', 'new_request', 'Nueva solicitud de vacaciones', 'HR Director ha solicitado vacaciones del 23/02/2026 al 25/02/2026 (3 dias laborables).', 'vacation_request', 'c1000000-0000-0000-0000-000000000003', false, NOW() - INTERVAL '1 day'),
  -- Reminder notification for developer
  ('11111111-1111-1111-1111-111111111111', 'b1000000-0000-0000-0000-000000000003', 'reminder', 'Recordatorio: Vacaciones proximas', 'Tus vacaciones comienzan en 10 dias. Asegurate de completar tus tareas pendientes.', 'vacation_request', 'c1000000-0000-0000-0000-000000000001', false, NOW());
