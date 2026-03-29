/**
 * Application Types
 * 
 * This file exports types used throughout the application.
 * Database types are generated in lib/database.types.ts
 * 
 * For database operations, prefer using the types from lib/database.types.ts
 * For application-specific types with relations, use the types here.
 */

export type Role = 'employee' | 'manager' | 'admin' | 'owner';
export type RequestStatus = 'pending' | 'approved' | 'denied' | 'cancelled';
export type RequestType = 'paid' | 'unpaid' | 'sick' | 'personal';

export interface Department {
    id: string;
    organization_id: string;
    name: string;
    description: string | null;
    parent_id: string | null;
    path: string;
    level: number;
    sort_order: number;
    canvas_x: number | null;  // Manual X position on canvas (null = auto-calculate)
    canvas_y: number | null;  // Manual Y position on canvas (null = auto-calculate)
    created_at: string;
    updated_at: string;

    // Relations (Hydrated)
    parent?: Department;
    children?: Department[];
}

export interface DepartmentTreeNode extends Department {
    employee_count: number;
    active_employee_count: number;
    has_children: boolean;
    children?: DepartmentTreeNode[];
}

export interface DepartmentBreadcrumb {
    id: string;
    name: string;
    level: number;
}

export interface TransferEmployeeResult {
    success: boolean;
    employee_id: string;
    from_department: string | null;
    to_department: string | null;
}

export interface BulkTransferResult {
    success: boolean;
    transferred_count: number;
    target_department_id: string | null;
}

export interface Organization {
    id: string;
    name: string;
    created_by_user_id: string | null;
    created_at: string;
    updated_at: string;
}

export interface Employee {
    id: string;
    user_id: string | null;
    email: string;
    full_name: string;
    role: Role;
    department_id: string | null;
    manager_employee_id: string | null;
    organization_id: string;
    can_invite: boolean;
    hire_date: string;
    is_active: boolean;
    created_at: string;
    updated_at: string;

    // Relations (Hydrated)
    department?: Department;
    manager?: Employee;
    balance?: VacationBalance;
    organization?: Organization;
}

export interface VacationBalance {
    id: string;
    organization_id: string;
    employee_id: string;
    year: number;
    total_days: number;
    used_days: number;
    remaining_days: number; // Generated
    created_at: string;
    updated_at: string;
}

export interface VacationRequest {
    id: string;
    organization_id: string;
    employee_id: string;
    start_date: string;
    end_date: string;
    days_count: number; // Generated
    type: RequestType;
    reason: string | null;
    status: RequestStatus;
    created_at: string;
    updated_at: string;

    // Relations
    employee?: Employee;
}

export interface Approval {
    id: string;
    organization_id: string;
    request_id: string;
    manager_id: string;
    decision: 'approved' | 'denied';
    comment: string | null;
    decided_at: string;
    created_at: string;
    updated_at: string;

    // Relations
    manager?: Employee;
    request?: VacationRequest;
}

export type AuditAction =
    | 'CREATE_REQUEST'
    | 'APPROVE_REQUEST'
    | 'DENY_REQUEST'
    | 'CANCEL_REQUEST'
    | 'GENERATE_RECURRING_HOLIDAYS';

export type AuditEntity = 'vacation_requests' | 'holidays';

export interface AuditLog {
    id: string;
    organization_id: string;
    actor_employee_id: string | null;
    action: AuditAction;
    entity: AuditEntity;
    entity_id: string;
    meta: Record<string, unknown> | null;
    created_at: string;
    updated_at: string;

    // Relations
    actor?: Employee;
}

// New types for Phase 2

export interface Notification {
    id: string;
    organization_id: string;
    employee_id: string;
    type: 'request_approved' | 'request_denied' | 'new_request' | 'reminder' | 'request_cancelled' | 'balance_updated' | 'welcome';
    title: string;
    body: string | null;
    related_entity_type: 'vacation_request' | 'approval' | 'employee' | 'vacation_balance' | null;
    related_entity_id: string | null;
    is_read: boolean;
    read_at: string | null;
    created_at: string;
    updated_at: string;
}

export interface Holiday {
    id: string;
    organization_id: string;
    name: string;
    date: string;
    type: 'national' | 'regional' | 'company' | 'observance';
    is_recurring: boolean;
    description: string | null;
    created_at: string;
    updated_at: string;
}

export interface Invitation {
    id: string;
    organization_id: string;
    invited_by_employee_id: string | null;
    email: string | null;
    role: Role;
    department_id: string | null;
    can_invite: boolean;
    status: 'pending' | 'accepted' | 'revoked' | 'expired';
    expires_at: string;
    accepted_at: string | null;
    accepted_by_user_id: string | null;
    created_at: string;
    updated_at: string;

    department?: Department;
    inviter?: Employee;
}

// Function return types
export interface ApproveRequestResult {
    success: boolean;
    approval_id?: string;
    request_id?: string;
    decision?: string;
    message?: string;
    error?: string;
}

export interface CancelRequestResult {
    success: boolean;
    request_id?: string;
    previous_status?: string;
    message?: string;
    error?: string;
}

