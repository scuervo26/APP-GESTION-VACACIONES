import type React from 'react';
import { useState } from 'react';
import { cn } from '../lib/utils';
import type { AuditAction, AuditEntity, AuditLog } from '../types';
import { formatDateToSpanish } from '../utils/dateUtils';
import { ChevronDownIcon, ChevronUpIcon } from './icons';
import { Button } from './ui/button';
import { Skeleton } from './ui/skeleton';

const actionLabels: Record<AuditAction, string> = {
  CREATE_REQUEST: 'Solicitud Creada',
  APPROVE_REQUEST: 'Solicitud Aprobada',
  DENY_REQUEST: 'Solicitud Rechazada',
  CANCEL_REQUEST: 'Solicitud Cancelada',
  GENERATE_RECURRING_HOLIDAYS: 'Festivos Generados',
};

const actionStyles: Record<AuditAction, string> = {
  CREATE_REQUEST: 'bg-blue-50 text-blue-700 border-blue-200',
  APPROVE_REQUEST: 'bg-green-50 text-green-700 border-green-200',
  DENY_REQUEST: 'bg-red-50 text-red-700 border-red-200',
  CANCEL_REQUEST: 'bg-gray-100 text-gray-700 border-gray-200',
  GENERATE_RECURRING_HOLIDAYS: 'bg-purple-50 text-purple-700 border-purple-200',
};

const entityLabels: Record<AuditEntity, string> = {
  vacation_requests: 'Solicitudes',
  holidays: 'Festivos',
};

const ActionBadge: React.FC<{ action: AuditAction }> = ({ action }) => {
  const baseClasses =
    'px-2.5 py-0.5 text-xs font-semibold rounded-full inline-flex items-center border';
  const className = actionStyles[action] || 'bg-muted text-muted-foreground border-border';
  const label = actionLabels[action] || action;
  return <span className={cn(baseClasses, className)}>{label}</span>;
};

interface AuditLogTableProps {
  logs: AuditLog[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

const loadingCardKeys = [
  'audit-log-skeleton-1',
  'audit-log-skeleton-2',
  'audit-log-skeleton-3',
  'audit-log-skeleton-4',
];

const AuditLogTable: React.FC<AuditLogTableProps> = ({
  logs,
  isLoading = false,
  error = null,
  onRetry,
}) => {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        {loadingCardKeys.map((key) => (
          <div key={key} className="bg-card rounded-lg p-4 border shadow-sm">
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-2">
                <Skeleton className="h-4 w-24 rounded-full" />
                <Skeleton className="h-3 w-28 rounded" />
              </div>
              <Skeleton className="h-3 w-20 rounded" />
            </div>
            <div className="mt-3 space-y-2">
              <Skeleton className="h-3 w-48 rounded" />
              <Skeleton className="h-3 w-32 rounded" />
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
            <path
              fillRule="evenodd"
              d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-4a1 1 0 00-1 1v3a1 1 0 102 0V7a1 1 0 00-1-1zm0 7a1 1 0 100 2 1 1 0 000-2z"
              clipRule="evenodd"
            />
          </svg>
          <span className="text-sm font-semibold">No se pudieron cargar los registros</span>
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

  if (logs.length === 0) {
    return (
      <div className="text-center text-muted-foreground text-sm py-8">
        No hay actividad para mostrar.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {logs.map((log) => {
        const actorName = log.actor?.full_name || 'Sistema';
        const dateLabel = formatDateToSpanish(log.created_at);
        const timeLabel = new Date(log.created_at).toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
        });
        const entityLabel = entityLabels[log.entity] || log.entity;
        const isExpanded = !!expandedIds[log.id];

        return (
          <div
            key={log.id}
            className="bg-card rounded-lg p-4 border shadow-sm transition-shadow hover:shadow-md"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <ActionBadge action={log.action} />
                <span className="text-sm font-semibold text-foreground">{actorName}</span>
              </div>
              <span className="text-xs text-muted-foreground font-medium">
                {dateLabel} · {timeLabel}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">Entidad:</span> {entityLabel}
              </p>
              <p>
                <span className="font-medium text-foreground">ID:</span> {log.entity_id}
              </p>
              <p>
                <span className="font-medium text-foreground">Actor:</span> {actorName}
              </p>
            </div>

            <div className="mt-3 flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => toggleExpanded(log.id)}
                rightIcon={
                  isExpanded ? (
                    <ChevronUpIcon className="w-4 h-4" />
                  ) : (
                    <ChevronDownIcon className="w-4 h-4" />
                  )
                }
              >
                {isExpanded ? 'Ocultar detalles' : 'Ver detalles'}
              </Button>
            </div>

            {isExpanded && (
              <div className="mt-3 rounded-md border border-border bg-muted/40 p-3">
                <pre className="text-xs text-muted-foreground whitespace-pre-wrap break-words">
                  {log.meta ? JSON.stringify(log.meta, null, 2) : 'Sin detalles'}
                </pre>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export { AuditLogTable };
