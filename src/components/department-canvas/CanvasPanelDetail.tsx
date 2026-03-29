import React from 'react';
import { motion } from 'framer-motion';
import type { DepartmentTreeNode } from '../../types';
import type { DepartmentEmployee } from '../../lib/api/departments';
import { Button } from '../ui/button';
import { Skeleton } from '../ui/skeleton';
import {
  BuildingIcon,
  UsersIcon,
  PencilIcon,
  PlusIcon,
  UserPlusIcon,
  ChevronLeftIcon,
} from '../icons';
import { cn } from '../../lib/utils';

interface CanvasPanelDetailProps {
  department: DepartmentTreeNode;
  employees: DepartmentEmployee[];
  isLoadingEmployees: boolean;
  canInvite: boolean;
  onSelectDepartment: (dept: DepartmentTreeNode) => void;
  onEdit: (dept: DepartmentTreeNode) => void;
  onDelete: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onInviteEmployee: (departmentId: string) => void;
  onBack: () => void;
}

const staggerItem = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0 },
};

export function CanvasPanelDetail({
  department,
  employees,
  isLoadingEmployees,
  canInvite,
  onSelectDepartment,
  onEdit,
  onAddChild,
  onInviteEmployee,
  onBack,
}: CanvasPanelDetailProps) {
  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: 0.04 } },
      }}
      className="flex flex-col gap-4 p-5"
    >
      {/* Back + Header */}
      <motion.div variants={staggerItem}>
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-2"
        >
          <ChevronLeftIcon className="w-4 h-4" />
          <span>Vista general</span>
        </button>
        <h2 className="text-lg font-semibold">{department.name}</h2>
        {department.description && (
          <p className="text-sm text-muted-foreground mt-1">
            {department.description}
          </p>
        )}
        <div className="flex items-center gap-3 mt-2">
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <UsersIcon className="w-3.5 h-3.5" />
            {department.active_employee_count} empleados
          </span>
          <span className="inline-flex items-center gap-1 text-xs bg-muted/60 px-2 py-0.5 rounded-full">
            <BuildingIcon className="w-3 h-3" />
            Nivel {department.level}
          </span>
        </div>
      </motion.div>

      {/* Actions */}
      <motion.div variants={staggerItem} className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => onEdit(department)}
          leftIcon={<PencilIcon className="w-3.5 h-3.5" />}
        >
          Editar
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => onAddChild(department.id)}
          leftIcon={<PlusIcon className="w-3.5 h-3.5" />}
        >
          Sub-dept.
        </Button>
        {canInvite && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onInviteEmployee(department.id)}
            leftIcon={<UserPlusIcon className="w-3.5 h-3.5" />}
          >
            Invitar
          </Button>
        )}
      </motion.div>

      {/* Employees */}
      <motion.div variants={staggerItem}>
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
          Empleados
        </h3>
        {isLoadingEmployees ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : employees.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            No hay empleados en este departamento.
          </p>
        ) : (
          <div className="space-y-1 max-h-52 overflow-y-auto">
            {employees.map((emp) => (
              <div
                key={emp.id}
                className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 transition-colors"
              >
                <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                  <span className="text-[10px] font-medium text-primary">
                    {emp.full_name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{emp.full_name}</p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {emp.email}
                  </p>
                </div>
                <span
                  className={cn(
                    'text-[10px] px-1.5 py-0.5 rounded-full shrink-0',
                    emp.role === 'owner' || emp.role === 'admin'
                      ? 'bg-primary/10 text-primary'
                      : 'bg-muted text-muted-foreground'
                  )}
                >
                  {emp.role}
                </span>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      {/* Subdepartments */}
      <motion.div variants={staggerItem}>
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
          Subdepartamentos
        </h3>
        {!department.children || department.children.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            No hay subdepartamentos.
          </p>
        ) : (
          <div className="space-y-0.5 max-h-40 overflow-y-auto">
            {department.children.map((sub) => (
              <button
                key={sub.id}
                onClick={() => onSelectDepartment(sub)}
                className="flex items-center gap-3 w-full px-2 py-2 rounded-md text-left hover:bg-muted/50 transition-colors"
              >
                <BuildingIcon className="w-4 h-4 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{sub.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {sub.active_employee_count} empleados
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
