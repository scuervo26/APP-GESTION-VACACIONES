import React, { useState, useEffect } from 'react';
import { Department, Employee, Role } from '../types';
import { ROLES } from '../constants';
import { Modal } from './ui/modal';
import { Button } from './ui/button';

interface UserModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (data: UserModalFormData) => void;
    employeeToEdit: Employee | null;
    departments?: Department[];
}

interface UserModalFormData {
    full_name: string;
    email: string;
    role: Role;
    total_days: number;
    department_id: string | null;
}

const UserModal: React.FC<UserModalProps> = ({ isOpen, onClose, onSave, employeeToEdit, departments = [] }) => {
    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [role, setRole] = useState<Role>('employee');
    const [totalDays, setTotalDays] = useState(22);
    const [departmentId, setDepartmentId] = useState<string | null>(null);

    useEffect(() => {
        if (employeeToEdit) {
            setFullName(employeeToEdit.full_name);
            setEmail(employeeToEdit.email);
            setRole(employeeToEdit.role);
            setDepartmentId(employeeToEdit.department_id);

            // Extract balance from object or relation
            const bal = employeeToEdit.balance?.total_days ?? 22;
            setTotalDays(bal);
        } else {
            // Reset form for new user
            setFullName('');
            setEmail('');
            setRole('employee');
            setTotalDays(22);
            setDepartmentId(null);
        }
    }, [employeeToEdit, isOpen]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave({
            full_name: fullName,
            email,
            role,
            total_days: totalDays,
            department_id: departmentId
        });
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={employeeToEdit ? 'Editar Empleado' : 'Añadir Empleado'}
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label htmlFor="fullName" className="block mb-2 text-sm font-medium text-foreground">Nombre Completo</label>
                    <input
                        type="text"
                        id="fullName"
                        value={fullName}
                        onChange={e => setFullName(e.target.value)}
                        required
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        placeholder="Ej. Juan Pérez"
                    />
                </div>
                <div>
                    <label htmlFor="email" className="block mb-2 text-sm font-medium text-foreground">Email Corporativo</label>
                    <input
                        type="email"
                        id="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        required
                        disabled={!!employeeToEdit} // Prevent email change usually
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                        placeholder="usuario@empresa.com"
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="role" className="block mb-2 text-sm font-medium text-foreground">Rol</label>
                        <select
                            id="role"
                            value={role}
                            onChange={e => setRole(e.target.value as Role)}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        >
                            {Object.values(ROLES).map(r => <option key={r} value={r}>{r}</option>)}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="totalDays" className="block mb-2 text-sm font-medium text-foreground">Días Totales</label>
                        <input
                            type="number"
                            id="totalDays"
                            value={totalDays}
                            onChange={e => setTotalDays(parseInt(e.target.value, 10))}
                            required
                            min="0"
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        />
                    </div>
                </div>

                <div>
                    <label htmlFor="department" className="block mb-2 text-sm font-medium text-foreground">Departamento</label>
                    <select
                        id="department"
                        value={departmentId ?? ''}
                        onChange={e => setDepartmentId(e.target.value || null)}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                        <option value="">Sin departamento</option>
                        {departments.map(dept => (
                            <option key={dept.id} value={dept.id}>{dept.name}</option>
                        ))}
                    </select>
                </div>

                <div className="flex justify-end space-x-3 pt-4">
                    <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
                    <Button type="submit" variant="default">Guardar</Button>
                </div>
            </form>
        </Modal>
    );
};

export default UserModal;
