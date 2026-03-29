
import React, { useState, useContext } from 'react';
import Calendar from '../components/Calendar';
import { Card, CardContent, CardHeader } from '../components/ui/card';
import { Skeleton } from '../components/ui/skeleton';
import { RequestContext } from '../context/RequestContext';
import { REQUEST_STATUSES } from '../constants';
import { parseSpanishDate } from '../utils/dateUtils';
import { RequestType } from '../types';

const TeamCalendarView: React.FC = () => {
    const [currentDate, setCurrentDate] = useState(new Date());
    const requestContext = useContext(RequestContext);
    const { requests, isLoading, error, refreshRequests } = requestContext!;

    const relevantRequests = requests.filter(
        req => req.status === REQUEST_STATUSES.APPROVED
    );

    const events = relevantRequests
        .map(r => ({
            start: parseSpanishDate(r.start_date),
            end: parseSpanishDate(r.end_date),
            title: r.employee?.full_name || 'Empleado',
            type: r.type
        }))
        .filter((e): e is { start: Date; end: Date; title: string, type: RequestType } => !!e.start && !!e.end);

    return (
        <div className="space-y-8">
            <div className="space-y-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Calendario del Equipo</h1>
                <p className="text-muted-foreground">Consulta las ausencias aprobadas en una sola vista.</p>
            </div>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                    <h3 className="text-lg font-semibold text-foreground">Vista global</h3>
                </CardHeader>
                <CardContent>
                    {error && (
                        <div className="mb-4 rounded-md bg-destructive/10 p-4 text-sm text-destructive flex items-center justify-between">
                            <span>No se pudo cargar el calendario: {error}</span>
                            <button
                                onClick={() => refreshRequests(true)}
                                className="font-medium underline hover:text-destructive/80"
                            >
                                Reintentar
                            </button>
                        </div>
                    )}

                    {isLoading ? (
                        <div className="space-y-4">
                            <Skeleton className="h-6 w-40" />
                            <Skeleton className="h-[420px] w-full" />
                        </div>
                    ) : (
                        <Calendar
                            date={currentDate}
                            setDate={setCurrentDate}
                            events={events}
                        />
                    )}
                </CardContent>
            </Card>
        </div>
    );
};
export default TeamCalendarView;
