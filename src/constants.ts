
import { Role, RequestStatus, RequestType } from './types';

// Constants matching DB Enums for UI usage

export const ROLES = {
    EMPLOYEE: 'employee' as Role,
    MANAGER: 'manager' as Role,
    ADMIN: 'admin' as Role,
    OWNER: 'owner' as Role,
};

export const REQUEST_STATUSES = {
    PENDING: 'pending' as RequestStatus,
    APPROVED: 'approved' as RequestStatus,
    DENIED: 'denied' as RequestStatus,
    CANCELLED: 'cancelled' as RequestStatus,
};

// UI Labels
export const TYPE_LABELS: Record<RequestType, string> = {
    paid: 'Vacaciones (Pagadas)',
    unpaid: 'Permiso No Retribuido',
    sick: 'Baja Médica',
    personal: 'Asuntos Personales',
};

