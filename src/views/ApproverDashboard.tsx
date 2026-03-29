import React, { useState, useContext } from 'react';
import { RequestContext } from '../context/RequestContext';
import { RequestStatus } from '../types';
import RequestTable from '../components/RequestTable';
import { Card, CardHeader, CardContent } from '../components/ui/card';
import { REQUEST_STATUSES } from '../constants';
import { logger } from '../logger';

const ApproverDashboard: React.FC = () => {
    const [filter, setFilter] = useState<RequestStatus | 'all'>('all');

    const requestContext = useContext(RequestContext);

    if (!requestContext) return null;

    const { requests, pendingApprovals, approveRequest, isLoading, error, refreshRequests } = requestContext;

    const handleAction = async (id: string, status: 'approved' | 'denied', comment: string) => {
        const request = requests.find(req => req.id === id);
        if (!request) return;
        try {
            await approveRequest(request, status, comment);
        } catch (err) {
            logger.error('requests.approval.failed', { requestId: id, decision: status, error: err });
        }
    };

    const filteredRequests = filter === 'all' ? requests : requests.filter(r => r.status === filter);

    return (
        <div className="space-y-8">
            <div className="space-y-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Panel de aprobaciones</h1>
                <p className="text-muted-foreground">Revisa y gestiona las solicitudes del equipo.</p>
            </div>

            <Card>
                <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b">
                    <div>
                        <h3 className="text-lg font-semibold text-foreground">Solicitudes Pendientes</h3>
                        <p className="text-sm text-muted-foreground">{pendingApprovals.length} pendientes de revision.</p>
                    </div>
                    {pendingApprovals.length > 0 && (
                        <span className="inline-flex items-center rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-700">
                            Prioridad
                        </span>
                    )}
                </CardHeader>
                <CardContent className="pt-6">
                    {pendingApprovals.length > 0 ? (
                        <RequestTable
                            requests={pendingApprovals}
                            isLoading={isLoading}
                            error={error}
                            onRetry={() => refreshRequests(true)}
                            showEmployeeColumn={true}
                            actionType="approve-reject"
                            onAction={handleAction}
                        />
                    ) : (
                        <div className="text-center py-8">
                            <p className="text-muted-foreground text-sm">No hay solicitudes pendientes de revisión.</p>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b">
                    <div>
                        <h3 className="text-lg font-semibold text-foreground">Historial del Equipo</h3>
                        <p className="text-sm text-muted-foreground">Filtro por estado para revisar el flujo completo.</p>
                    </div>
                    <div className="w-full sm:w-64">
                        <select
                            value={filter}
                            onChange={(e) => setFilter(e.target.value as RequestStatus | 'all')}
                            className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <option value="all">Todos los estados</option>
                            {Object.values(REQUEST_STATUSES).map(status => (
                                <option key={status} value={status}>{status}</option>
                            ))}
                        </select>
                    </div>
                </CardHeader>
                <CardContent className="pt-6">
                    <RequestTable
                        requests={filteredRequests}
                        isLoading={isLoading}
                        error={error}
                        onRetry={() => refreshRequests(true)}
                        showEmployeeColumn={true}
                        actionType="none"
                    />
                </CardContent>
            </Card>
        </div>
    );
};

export default ApproverDashboard;
