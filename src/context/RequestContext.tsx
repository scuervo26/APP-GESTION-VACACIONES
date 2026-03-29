import React, { createContext, useState, ReactNode, useContext, useCallback } from 'react';
import { VacationRequest } from '../types';
import { AuthContext } from './AuthContext';
import { useRealtimeRequests } from '../hooks/useRealtimeRequests';
import { useToast } from '../hooks/useToast';
import { logger } from '../logger';
import {
    createRequest,
    approveRequest as approveRequestApi,
    cancelRequest as cancelRequestApi,
} from '../lib/api/requests';

interface RequestContextType {
    requests: VacationRequest[];
    userRequests: VacationRequest[]; // Filtered for current user
    pendingApprovals: VacationRequest[]; // For managers
    isLoading: boolean;
    error: string | null;
    clearError: () => void;

    addRequest: (startDate: string, endDate: string, type: 'paid' | 'unpaid' | 'sick' | 'personal', reason: string) => Promise<void>;
    approveRequest: (request: VacationRequest, decision: 'approved' | 'denied', comment: string) => Promise<void>;
    cancelRequest: (requestId: string) => Promise<void>;
    refreshRequests: (showLoading?: boolean) => Promise<void>;
    isConnected: boolean;
}

export const RequestContext = createContext<RequestContextType | undefined>(undefined);

export const RequestProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [actionError, setActionError] = useState<string | null>(null);
    const { addToast } = useToast();

    const auth = useContext(AuthContext);
    const { profile, isAuthenticated } = auth || {};

    const {
        requests,
        isLoading,
        error: fetchError,
        refresh: refreshRequests,
        isConnected,
    } = useRealtimeRequests({
        enabled: Boolean(isAuthenticated && profile),
    });

    const error = actionError || fetchError;

    const clearError = useCallback(() => {
        setActionError(null);
    }, []);

    // Derived states
    const userRequests = requests.filter(r => r.employee_id === profile?.id);

    // For managers: requests from others in my department (logic partially handled by RLS, but explicit filtering helps UI)
    const pendingApprovals = requests.filter(r =>
        r.status === 'pending' &&
        r.employee_id !== profile?.id // Verify it's not self
    );

    const addRequest = async (startDate: string, endDate: string, type: 'paid' | 'unpaid' | 'sick' | 'personal', reason: string) => {
        if (!profile) return;

        try {
            setActionError(null);
            logger.info('requests.create.start');
            const { error: apiError } = await createRequest({
                organization_id: profile.organization_id,
                employee_id: profile.id,
                start_date: startDate,
                end_date: endDate,
                type,
                reason,
            });

            if (apiError) {
                setActionError(apiError);
                addToast('error', `Error al crear solicitud: ${apiError}`);
                throw new Error(apiError);
            }
            await refreshRequests(false);
            addToast('success', 'Solicitud creada correctamente');
            logger.info('requests.create.success');
        } catch (err: unknown) {
            logger.error('requests.create.failed', { error: err });
            throw err;
        }
    };

    const approveRequest = async (request: VacationRequest, decision: 'approved' | 'denied', comment: string) => {
        if (!profile) return;

        try {
            setActionError(null);
            logger.info('requests.approval.start', { requestId: request.id, decision });
            const { error: apiError } = await approveRequestApi(request.id, decision, comment);

            if (apiError) {
                setActionError(apiError);
                addToast('error', `Error al procesar solicitud: ${apiError}`);
                throw new Error(apiError);
            }

            await refreshRequests(false);
            const label = decision === 'approved' ? 'aprobada' : 'denegada';
            addToast('success', `Solicitud ${label} correctamente`);
            logger.info('requests.approval.success', { requestId: request.id, decision });
        } catch (err: unknown) {
            logger.error('requests.approval.failed', { requestId: request.id, decision, error: err });
            throw err;
        }
    };

    const cancelRequest = async (requestId: string) => {
        try {
            setActionError(null);
            logger.info('requests.cancel.start', { requestId });
            const { error: apiError } = await cancelRequestApi(requestId);

            if (apiError) {
                setActionError(apiError);
                addToast('error', `Error al cancelar solicitud: ${apiError}`);
                throw new Error(apiError);
            }

            await refreshRequests(false);
            addToast('success', 'Solicitud cancelada correctamente');
            logger.info('requests.cancel.success', { requestId });
        } catch (err: unknown) {
            logger.error('requests.cancel.failed', { requestId, error: err });
            throw err;
        }
    };

    return (
        <RequestContext.Provider value={{
            requests,
            userRequests,
            pendingApprovals,
            isLoading,
            error,
            clearError,
            addRequest,
            approveRequest,
            cancelRequest,
            refreshRequests,
            isConnected
        }}>
            {children}
        </RequestContext.Provider>
    );
};
