import React, { useState } from 'react';
import { VacationRequest, RequestStatus } from '../types';
import { formatDateToSpanish } from '../utils/dateUtils';
import { TrashIcon } from './icons';
import { Skeleton } from './ui/skeleton';
import { cn } from '../lib/utils';

const StatusBadge: React.FC<{ status: RequestStatus }> = ({ status }) => {
    const baseClasses = "px-2.5 py-0.5 text-xs font-semibold rounded-full inline-flex items-center border";
    const statusClasses: { [key: string]: string } = {
        pending: "bg-orange-50 text-orange-700 border-orange-200",
        approved: "bg-green-50 text-green-700 border-green-200",
        denied: "bg-red-50 text-red-700 border-red-200",
        cancelled: "bg-gray-100 text-gray-700 border-gray-200",
    };
    // Fallback for unknown status
    const className = statusClasses[status] || "bg-gray-100 text-gray-700";
    return <span className={cn(baseClasses, className)}>{status}</span>;
};

interface RequestTableProps {
    requests: VacationRequest[];
    isLoading?: boolean;
    error?: string | null;
    onRetry?: () => void;
    showEmployeeColumn?: boolean;
    actionType?: 'approve-reject' | 'edit' | 'none';
    onAction?: (id: string, status: 'approved' | 'denied', comment: string) => void;
    onEdit?: (request: VacationRequest) => void;
    onDelete?: (id: string) => void;
}

const RequestTable: React.FC<RequestTableProps> = ({
    requests,
    isLoading = false,
    error = null,
    onRetry,
    showEmployeeColumn = false,
    actionType = 'none',
    onAction,
    onEdit,
    onDelete
}) => {
    const [actionState, setActionState] = useState<{
        action: 'approve' | 'deny' | null;
        requestId: string | null;
    }>({ action: null, requestId: null });
    const [comment, setComment] = useState('');
    const [requestToDelete, setRequestToDelete] = useState<string | null>(null);


    const handleConfirmAction = () => {
        if (!actionState.action || actionState.requestId === null) return;

        if (actionState.action === 'deny' && !comment.trim()) {
            alert("Es obligatorio indicar un motivo de rechazo.");
            return;
        }

        const status = actionState.action === 'approve' ? 'approved' : 'denied';
        onAction?.(actionState.requestId, status, comment);

        handleCloseModal();
    };

    const handleCloseModal = () => {
        setActionState({ action: null, requestId: null });
        setComment('');
    };

    const handleConfirmDelete = () => {
        if (requestToDelete === null) return;
        onDelete?.(requestToDelete);
        setRequestToDelete(null);
    };

    if (isLoading) {
        return (
            <div className="space-y-4">
                {[...Array(3)].map((_, index) => (
                    <div key={index} className="bg-card rounded-lg p-4 border shadow-sm">
                        <div className="flex justify-between items-start">
                            <div className="flex items-center space-x-2">
                                <Skeleton className="h-4 w-16 rounded-full" />
                                {showEmployeeColumn && <Skeleton className="h-3 w-28 rounded" />}
                            </div>
                            <Skeleton className="h-3 w-16 rounded" />
                        </div>
                        <div className="mt-3 space-y-2">
                            <Skeleton className="h-3 w-48 rounded" />
                            <Skeleton className="h-3 w-32 rounded" />
                            <Skeleton className="h-3 w-24 rounded" />
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    if (error) {
        return (
            <div className="text-center py-8">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-destructive/10 text-destructive border border-destructive/20">
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-4a1 1 0 00-1 1v3a1 1 0 102 0V7a1 1 0 00-1-1zm0 7a1 1 0 100 2 1 1 0 000-2z" clipRule="evenodd" />
                    </svg>
                    <span className="text-sm font-semibold">No se pudieron cargar las solicitudes</span>
                </div>
                <p className="text-xs text-muted-foreground mt-2">{error}</p>
                {onRetry && (
                    <button
                        onClick={onRetry}
                        className="mt-4 text-xs font-medium uppercase tracking-wider text-primary hover:underline"
                    >
                        Reintentar
                    </button>
                )}
            </div>
        );
    }

    if (requests.length === 0) {
        return (
            <div className="text-center text-muted-foreground text-sm py-8">
                No hay solicitudes para mostrar.
            </div>
        );
    }

    return (
        <>
            <div className="space-y-4">
                {requests.map(req => (
                    <div key={req.id} className="bg-card rounded-lg p-4 border shadow-sm transition-shadow hover:shadow-md">
                        <div className="flex justify-between items-start">
                            <div className="flex items-center gap-2">
                                <StatusBadge status={req.status} />
                                {showEmployeeColumn && (
                                    <span className="font-semibold text-sm text-foreground">
                                        {req.employee?.full_name || 'Desconocido'}
                                    </span>
                                )}
                            </div>
                            <span className="text-xs text-muted-foreground font-medium">{formatDateToSpanish(req.created_at)}</span>
                        </div>
                        <div className="mt-3 sm:flex justify-between items-end">
                            <div className="space-y-1.5">
                                <p className="text-sm text-muted-foreground">
                                    <span className="font-medium text-foreground">Período:</span> {formatDateToSpanish(req.start_date)} - {formatDateToSpanish(req.end_date)}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                    <span className="font-medium text-foreground">Días:</span> {req.days_count}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                    <span className="font-medium text-foreground">Tipo:</span> <span className="capitalize">{req.type}</span>
                                </p>
                                {req.reason && (
                                    <p className="text-xs text-muted-foreground italic mt-1">
                                        &quot;{req.reason}&quot;
                                    </p>
                                )}
                            </div>
                            <div className="mt-4 sm:mt-0">
                                {(actionType !== 'none' || onDelete) && (
                                    <div className="flex items-center space-x-3">
                                        {actionType === 'approve-reject' && req.status === 'pending' && onAction && (
                                            <>
                                                <button onClick={() => setActionState({ action: 'approve', requestId: req.id })} className="text-xs font-semibold uppercase tracking-wider text-green-600 hover:text-green-700 border border-green-200 bg-green-50 px-3 py-1.5 rounded-md transition-colors">Aprobar</button>
                                                <button onClick={() => setActionState({ action: 'deny', requestId: req.id })} className="text-xs font-semibold uppercase tracking-wider text-red-600 hover:text-red-700 border border-red-200 bg-red-50 px-3 py-1.5 rounded-md transition-colors">Rechazar</button>
                                            </>
                                        )}
                                        {actionType === 'edit' && onEdit && (
                                            <button onClick={() => onEdit(req)} className="text-xs font-semibold uppercase tracking-wider text-primary hover:text-primary/80 border border-border px-3 py-1.5 rounded-md transition-colors">Editar</button>
                                        )}
                                        {onDelete && (
                                            (!showEmployeeColumn && req.status === 'pending') &&
                                            <button
                                                onClick={() => setRequestToDelete(req.id)}
                                                className="text-xs font-semibold uppercase tracking-wider text-destructive hover:text-destructive/80 border border-border px-3 py-1.5 rounded-md flex items-center transition-colors hover:bg-destructive/5"
                                                title="Cancelar Solicitud"
                                            >
                                                <TrashIcon className="w-3.5 h-3.5 mr-1" />
                                                <span>Cancelar</span>
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Action Modal */}
            {actionState.action && (
                <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex justify-center items-center">
                    <div className="bg-card text-card-foreground rounded-lg shadow-lg p-6 w-full max-w-md border">
                        <h2 className="text-lg font-semibold mb-2">
                            {actionState.action === 'approve' ? 'Aprobar Solicitud' : 'Rechazar Solicitud'}
                        </h2>
                        <p className="mb-4 text-sm text-muted-foreground">
                            ¿Estás seguro de que quieres {actionState.action === 'approve' ? 'aprobar' : 'rechazar'} esta solicitud?
                        </p>
                        <div className="mb-4">
                            <label htmlFor="comment" className="block mb-2 text-sm font-medium text-foreground">
                                Comentario ({actionState.action === 'approve' ? 'Opcional' : 'Obligatorio para rechazo'})
                            </label>
                            <textarea
                                id="comment"
                                rows={3}
                                value={comment}
                                onChange={e => setComment(e.target.value)}
                                className="block p-3 w-full text-sm rounded-md border border-input bg-background focus:ring-2 focus:ring-primary focus-visible:outline-none placeholder:text-muted-foreground"
                                placeholder={actionState.action === 'deny' ? 'Motivo del rechazo...' : 'Añadir un comentario...'}
                            ></textarea>
                        </div>
                        <div className="flex justify-end space-x-3">
                            <button
                                type="button"
                                onClick={handleCloseModal}
                                className="text-sm font-medium text-muted-foreground hover:text-foreground px-4 py-2 rounded-md hover:bg-muted transition-colors"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmAction}
                                className={`text-sm font-medium rounded-md px-4 py-2 text-white transition-colors ${actionState.action === 'approve'
                                    ? 'bg-primary hover:bg-primary/90'
                                    : 'bg-destructive hover:bg-destructive/90'
                                    }`}
                            >
                                Confirmar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Modal */}
            {requestToDelete !== null && (
                <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex justify-center items-center">
                    <div className="bg-card text-card-foreground rounded-lg shadow-lg p-6 w-full max-w-md border">
                        <h2 className="text-lg font-semibold mb-2">
                            Confirmar Cancelación
                        </h2>
                        <p className="mb-4 text-sm text-muted-foreground">
                            ¿Estás seguro de que quieres cancelar esta solicitud?
                        </p>
                        <div className="flex justify-end space-x-3">
                            <button
                                type="button"
                                onClick={() => setRequestToDelete(null)}
                                className="text-sm font-medium text-muted-foreground hover:text-foreground px-4 py-2 rounded-md hover:bg-muted transition-colors"
                            >
                                Volver
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmDelete}
                                className="text-sm font-medium rounded-md px-4 py-2 bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors"
                            >
                                Cancelar Solicitud
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default RequestTable;
