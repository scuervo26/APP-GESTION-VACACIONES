import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuditAction, AuditEntity, AuditLog } from '../types';
import { getAuditLogs, getAuditLogActors, type AuditLogActor } from '../lib/api/auditLogs';
import { AuditLogTable } from '../components/AuditLogTable';
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { ChevronLeftIcon, ChevronRightIcon } from '../components/icons';

const actionOptions: { value: AuditAction; label: string }[] = [
  { value: 'CREATE_REQUEST', label: 'Solicitud Creada' },
  { value: 'APPROVE_REQUEST', label: 'Solicitud Aprobada' },
  { value: 'DENY_REQUEST', label: 'Solicitud Rechazada' },
  { value: 'CANCEL_REQUEST', label: 'Solicitud Cancelada' },
  { value: 'GENERATE_RECURRING_HOLIDAYS', label: 'Festivos Generados' },
];

const entityOptions: { value: AuditEntity; label: string }[] = [
  { value: 'vacation_requests', label: 'Solicitudes' },
  { value: 'holidays', label: 'Festivos' },
];

const PAGE_SIZE = 10;

export default function AuditLogView() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actors, setActors] = useState<AuditLogActor[]>([]);
  const [isLoadingActors, setIsLoadingActors] = useState(false);

  const [actionFilter, setActionFilter] = useState<AuditAction | 'all'>('all');
  const [entityFilter, setEntityFilter] = useState<AuditEntity | 'all'>('all');
  const [actorFilter, setActorFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const totalPages = useMemo(() => {
    return Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  }, [totalCount]);

  const canGoPrev = page > 1;
  const canGoNext = totalCount ? page < totalPages : logs.length === PAGE_SIZE;

  const fetchActors = useCallback(async () => {
    setIsLoadingActors(true);
    const { data, error: apiError } = await getAuditLogActors();
    if (!apiError) {
      setActors(data || []);
    }
    setIsLoadingActors(false);
  }, []);

  const fetchLogs = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    const offset = (page - 1) * PAGE_SIZE;
    const startDateValue = startDate ? `${startDate}T00:00:00.000Z` : undefined;
    const endDateValue = endDate ? `${endDate}T23:59:59.999Z` : undefined;
    const searchValue = search.trim() || undefined;

    const { data, error: apiError, count } = await getAuditLogs({
      action: actionFilter === 'all' ? undefined : actionFilter,
      entity: entityFilter === 'all' ? undefined : entityFilter,
      actorId: actorFilter === 'all' ? undefined : actorFilter,
      startDate: startDateValue,
      endDate: endDateValue,
      limit: PAGE_SIZE,
      offset,
      search: searchValue,
    });

    if (apiError) {
      setError(apiError);
      setLogs([]);
      setTotalCount(0);
      setIsLoading(false);
      return;
    }

    setLogs(data || []);
    setTotalCount(count || 0);
    setIsLoading(false);
  }, [actionFilter, actorFilter, endDate, entityFilter, page, search, startDate]);

  useEffect(() => {
    fetchActors();
  }, [fetchActors]);

  useEffect(() => {
    setPage(1);
  }, [actionFilter, actorFilter, endDate, entityFilter, search, startDate]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleResetFilters = () => {
    setActionFilter('all');
    setEntityFilter('all');
    setActorFilter('all');
    setStartDate('');
    setEndDate('');
    setSearch('');
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold text-foreground">Registro de Actividad</h1>
        <p className="text-sm text-muted-foreground">
          Consulta las acciones recientes del sistema y filtra por actor o tipo de evento.
        </p>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div className="space-y-2">
              <Label htmlFor="auditAction">Accion</Label>
              <select
                id="auditAction"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value as AuditAction | 'all')}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              >
                <option value="all">Todas</option>
                {actionOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="auditEntity">Entidad</Label>
              <select
                id="auditEntity"
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value as AuditEntity | 'all')}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              >
                <option value="all">Todas</option>
                {entityOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="auditActor">Actor</Label>
              <select
                id="auditActor"
                value={actorFilter}
                onChange={(e) => setActorFilter(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              >
                <option value="all">Todos</option>
                {actors.map((actor) => (
                  <option key={actor.id} value={actor.id}>
                    {actor.full_name}
                  </option>
                ))}
              </select>
              {isLoadingActors && (
                <p className="text-xs text-muted-foreground">Cargando actores...</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="auditStart">Desde</Label>
              <Input
                id="auditStart"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="auditEnd">Hasta</Label>
              <Input
                id="auditEnd"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="flex-1">
              <Label htmlFor="auditSearch">Buscar</Label>
              <Input
                id="auditSearch"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por entidad o accion"
              />
            </div>
            <div className="flex items-end">
              <Button variant="outline" onClick={handleResetFilters}>
                Limpiar filtros
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <AuditLogTable logs={logs} isLoading={isLoading} error={error} onRetry={fetchLogs} />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="text-xs text-muted-foreground">
          Mostrando {logs.length} de {totalCount} registros
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            disabled={!canGoPrev}
            leftIcon={<ChevronLeftIcon className="w-4 h-4" />}
          >
            Anterior
          </Button>
          <span className="text-xs text-muted-foreground">
            Pagina {page} de {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((prev) => prev + 1)}
            disabled={!canGoNext}
            rightIcon={<ChevronRightIcon className="w-4 h-4" />}
          >
            Siguiente
          </Button>
        </div>
      </div>
    </div>
  );
}
