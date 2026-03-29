import React, { useContext, useState, useEffect, useCallback } from 'react';
import { AuthContext } from '../context/AuthContext';
import { Department, Employee, VacationBalance, Role } from '../types';
import { getEmployees, deactivateEmployee, updateEmployee, updateVacationBalance, getDepartments } from '../lib/api/employees';
import { PlusIcon, PencilIcon, TrashIcon } from '../components/icons';
import UserModal from '../components/UserModal';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader } from '../components/ui/card';
import { Skeleton } from '../components/ui/skeleton';
import { InviteEmployeeModal } from '../components/InviteEmployeeModal';
import { logger } from '../logger';

const EmployeeManagementView: React.FC = () => {
    const authContext = useContext(AuthContext);
    const { profile, isOwner, isManager } = authContext || {};
    const canInviteEmployees = !!profile && (isOwner || isManager);

    const [employees, setEmployees] = useState<Employee[]>([]);
    const [departments, setDepartments] = useState<Department[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Modal states
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
    const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
    const [employeeToDelete, setEmployeeToDelete] = useState<string | null>(null);
    const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);

    const fetchEmployees = useCallback(async () => {
        setIsLoading(true);
        try {
            setError(null);
            const { data, error: apiError } = await getEmployees({
                includeBalances: true,
            });

            if (apiError) throw new Error(apiError);

            // Map balances to current year logic
            const currentYear = new Date().getFullYear();
            const mapped = (data || []).map((emp: Employee & { balances?: VacationBalance[] }) => {
                const bal = (emp.balances || []).find((b: VacationBalance) => b.year === currentYear);
                return { ...emp, balance: bal };
            });

            setEmployees(mapped);

            const { data: deptData } = await getDepartments();
            setDepartments(deptData || []);
        } catch (err) {
            logger.error('employees.fetch_failed', { error: err });
            setError(err instanceof Error ? err.message : 'Error al cargar empleados');
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (profile) fetchEmployees();
    }, [profile, fetchEmployees]);

    // Actions
    const handleSoftDelete = async () => {
        if (!employeeToDelete) return;
        try {
            logger.info('employees.deactivate_start', { employeeId: employeeToDelete });
            const { error: apiError } = await deactivateEmployee(employeeToDelete);

            if (apiError) throw new Error(apiError);
            fetchEmployees();
            logger.info('employees.deactivate_success', { employeeId: employeeToDelete });
        } catch (err: unknown) {
            logger.error('employees.deactivate_failed', { employeeId: employeeToDelete, error: err });
            alert("Error al desactivar empleado: " + (err instanceof Error ? err.message : 'Error desconocido'));
        } finally {
            setIsDeleteConfirmOpen(false);
            setEmployeeToDelete(null);
        }
    };

    const confirmDelete = (id: string) => {
        setEmployeeToDelete(id);
        setIsDeleteConfirmOpen(true);
    };

    const openModalForNew = () => {
        if (!canInviteEmployees) return;
        setIsInviteModalOpen(true);
    };

    const openModalForEdit = (emp: Employee) => {
        setEditingEmployee(emp);
        setIsModalOpen(true);
    };

    const handleSave = async (data: { full_name: string; role: Role; department_id?: string | null; total_days: number }) => {
        if (!editingEmployee) return;

        try {
            setError(null);
            logger.info('employees.update_start', { employeeId: editingEmployee.id });
            const { error: updateError } = await updateEmployee(editingEmployee.id, {
                full_name: data.full_name,
                role: data.role,
                department_id: data.department_id ?? null,
            });

            if (updateError) throw new Error(updateError);

            const currentYear = new Date().getFullYear();
            const { error: balanceError } = await updateVacationBalance(
                editingEmployee.id,
                currentYear,
                data.total_days,
                editingEmployee.organization_id
            );

            if (balanceError) throw new Error(balanceError);

            setIsModalOpen(false);
            await fetchEmployees();
            logger.info('employees.update_success', { employeeId: editingEmployee.id });
        } catch (err: unknown) {
            logger.error('employees.update_failed', { employeeId: editingEmployee.id, error: err });
            alert("Error al guardar empleado: " + (err instanceof Error ? err.message : 'Error desconocido'));
        }
    };

    return (
        <div className="space-y-8">
            <div className="space-y-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Gestión de Empleados</h1>
                <p className="text-muted-foreground">Gestiona la información y los permisos del equipo.</p>
            </div>

            <Card>
                <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b">
                    <div>
                        <h2 className="text-lg font-semibold text-foreground">Miembros del Equipo</h2>
                        <p className="text-sm text-muted-foreground">Administra roles, estado y días disponibles.</p>
                    </div>
                    {canInviteEmployees && (
                        <Button
                            onClick={openModalForNew}
                            leftIcon={<PlusIcon className="w-4 h-4" />}
                            variant="default"
                            className="w-full sm:w-auto"
                        >
                            Invitar Empleado
                        </Button>
                    )}
                </CardHeader>

                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        {isLoading ? (
                            <div className="p-6 space-y-4">
                                {[...Array(5)].map((_, index) => (
                                        <div key={index} className="grid grid-cols-6 gap-4 items-center">
                                            <Skeleton className="col-span-2 h-4" />
                                            <Skeleton className="col-span-2 h-4" />
                                            <Skeleton className="col-span-1 h-4" />
                                            <Skeleton className="col-span-1 h-4" />
                                        </div>
                                    ))}
                                </div>
                        ) : error ? (
                            <div className="m-6 rounded-md bg-destructive/10 p-4 text-sm text-destructive">
                                <p className="font-semibold">No se pudieron cargar los empleados</p>
                                <p className="mt-1">{error}</p>
                            </div>
                        ) : (
                            <table className="w-full text-sm text-left">
                                <thead className="text-xs font-medium text-muted-foreground bg-muted/50 border-b">
                                    <tr>
                                        <th scope="col" className="py-3 px-6">Nombre</th>
                                        <th scope="col" className="py-3 px-6">Email</th>
                                        <th scope="col" className="py-3 px-6">Rol</th>
                                        <th scope="col" className="py-3 px-6 text-center">Estado</th>
                                        <th scope="col" className="py-3 px-6 text-center">Disponibles</th>
                                        <th scope="col" className="py-3 px-6 text-right">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {employees.map(emp => (
                                        <tr key={emp.id} className={`hover:bg-muted/50 transition-colors ${!emp.is_active ? 'opacity-50' : ''}`}>
                                            <td className="py-4 px-6 font-medium text-foreground whitespace-nowrap">
                                                {emp.full_name}
                                                {emp.department && <span className="block text-xs text-muted-foreground mt-0.5">{emp.department.name}</span>}
                                            </td>
                                            <td className="py-4 px-6 text-muted-foreground">{emp.email}</td>
                                            <td className="py-4 px-6">
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${emp.role === 'manager' || emp.role === 'admin' || emp.role === 'owner' ? 'bg-secondary text-secondary-foreground border-transparent' : 'bg-primary/10 text-primary border-primary/20'}`}>
                                                    {emp.role}
                                                </span>
                                            </td>
                                            <td className="py-4 px-6 text-center text-muted-foreground">
                                                {emp.is_active ? 'Activo' : 'Inactivo'}
                                            </td>
                                            <td className="py-4 px-6 text-center font-medium">
                                                {emp.balance?.remaining_days ?? '-'}
                                            </td>
                                            <td className="py-4 px-6 text-right space-x-2">
                                                <Button variant="ghost" size="icon" onClick={() => openModalForEdit(emp)} className="h-8 w-8 text-muted-foreground hover:text-foreground">
                                                    <PencilIcon className="w-4 h-4" />
                                                </Button>
                                                {emp.is_active && (
                                                    <Button variant="ghost" size="icon" onClick={() => confirmDelete(emp.id)} className="h-8 w-8 text-muted-foreground hover:text-destructive">
                                                        <TrashIcon className="w-4 h-4" />
                                                    </Button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </CardContent>
            </Card>

            <UserModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSave={handleSave}
                employeeToEdit={editingEmployee}
                departments={departments}
            />

            <InviteEmployeeModal
                isOpen={isInviteModalOpen}
                onClose={() => setIsInviteModalOpen(false)}
                departments={departments.map((dept) => ({ id: dept.id, name: dept.name }))}
            />

            {isDeleteConfirmOpen && (
                <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex justify-center items-center">
                    <div className="bg-card text-card-foreground rounded-lg shadow-lg p-6 w-full max-w-md border">
                        <h2 className="text-lg font-semibold mb-2">Confirmar Desactivación</h2>
                        <p className="text-sm text-muted-foreground mb-6">¿Estás seguro de que quieres desactivar este empleado? No podrá acceder al sistema.</p>
                        <div className="flex justify-end space-x-2">
                            <Button variant="outline" onClick={() => setIsDeleteConfirmOpen(false)}>Cancelar</Button>
                            <Button variant="destructive" onClick={handleSoftDelete}>Desactivar</Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default EmployeeManagementView;
