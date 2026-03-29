import React, { useContext, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import { RequestContext } from '../context/RequestContext';
import { RequestType } from '../types';
import DashboardCard from '../components/DashboardCard';
import RequestTable from '../components/RequestTable';
import RequestModal from '../components/RequestModal';
import { PlusIcon, CalendarIcon, ClockIcon, CheckCircleIcon } from '../components/icons';
import { Card, CardHeader, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { motion } from 'framer-motion';
import { logger } from '../logger';

const EmployeeDashboard: React.FC = () => {
    const [isModalOpen, setIsModalOpen] = useState(false);

    const authContext = useContext(AuthContext);
    const requestContext = useContext(RequestContext);

    // Safety
    if (!authContext?.profile || !requestContext) return null;

    const { profile } = authContext;
    const { userRequests, addRequest, cancelRequest, isLoading, error, refreshRequests } = requestContext;

    const handleNewRequest = async (data: {
        startDate: string;
        endDate: string;
        type: RequestType;
        reason?: string;
    }) => {
        try {
            // Adapt to new Context API
            await addRequest(data.startDate, data.endDate, data.type, data.reason || '');
            setIsModalOpen(false);
        } catch (err) {
            logger.error('requests.create.failed', { error: err });
        }
    };

    const handleDeleteRequest = async (id: string) => {
        try {
            await cancelRequest(id);
        } catch (err) {
            logger.error('requests.cancel.failed', { requestId: id, error: err });
        }
    };

    const container = {
        hidden: { opacity: 0 },
        show: {
            opacity: 1,
            transition: {
                staggerChildren: 0.12
            }
        }
    };

    const item = {
        hidden: { opacity: 0, y: 18 },
        show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] as const } }
    };

    // Derived Balance Values
    const totalDays = profile.balance?.total_days ?? 22;
    const usedDays = profile.balance?.used_days ?? 0;
    const availableDays = profile.balance?.remaining_days ?? 22;

    return (
        <motion.div
            className="space-y-8"
            variants={container}
            initial="hidden"
            animate="show"
        >
            <motion.div variants={item} className="space-y-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Bienvenido, {profile.full_name.split(' ')[0]}.</h1>
                <p className="text-muted-foreground">Gestiona tus solicitudes y visualiza tu balance actualizado.</p>
            </motion.div>

            {/* Dashboard Cards */}
            <motion.div variants={item} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                <DashboardCard title="Días Disponibles" value={availableDays.toString()} icon={<ClockIcon />} iconBgClass="bg-primary/10" iconColorClass="text-primary" />
                <DashboardCard title="Días Usados" value={usedDays.toString()} icon={<CheckCircleIcon />} iconBgClass="bg-secondary" iconColorClass="text-secondary-foreground" />
                <DashboardCard title="Total Anual" value={totalDays.toString()} icon={<CalendarIcon />} iconBgClass="bg-muted" iconColorClass="text-muted-foreground" />
            </motion.div>

            {/* Request List */}
            <motion.div variants={item}>
                <Card>
                    <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b">
                        <div>
                            <h3 className="text-lg font-semibold text-foreground">Mis Solicitudes</h3>
                            <p className="text-sm text-muted-foreground">Revisa el estado de tus peticiones recientes.</p>
                        </div>
                        <Button
                            onClick={() => setIsModalOpen(true)}
                            disabled={availableDays <= 0}
                            title={availableDays <= 0 ? "No tienes días disponibles para solicitar" : "Crear una nueva solicitud"}
                            leftIcon={<PlusIcon className="w-4 h-4" />}
                            variant="default"
                            className="w-full sm:w-auto"
                        >
                            Nueva Solicitud
                        </Button>
                    </CardHeader>
                    <CardContent className="pt-6">
                        <RequestTable
                            requests={userRequests}
                            isLoading={isLoading}
                            error={error}
                            onRetry={() => refreshRequests(true)}
                            onDelete={handleDeleteRequest}
                        />
                    </CardContent>
                </Card>
            </motion.div>

            {isModalOpen && (
                <RequestModal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    onSubmit={handleNewRequest}
                    availableDays={availableDays}
                />
            )}
        </motion.div>
    );
};

export default EmployeeDashboard;
