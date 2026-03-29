import React from 'react';
import { motion } from 'framer-motion';
import type { DepartmentTreeNode } from '../../types';
import { Button } from '../ui/button';
import {
  BuildingIcon,
  UsersIcon,
  GridIcon,
  PlusIcon,
  UserPlusIcon,
} from '../icons';

interface CanvasPanelOverviewProps {
  departments: DepartmentTreeNode[];
  totalDepartments: number;
  totalEmployees: number;
  canInvite: boolean;
  onCreateDepartment: () => void;
  onInviteEmployee: () => void;
  onSelectDepartment: (dept: DepartmentTreeNode) => void;
}

const staggerItem = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0 },
};

function flattenDepartments(nodes: DepartmentTreeNode[]): DepartmentTreeNode[] {
  const result: DepartmentTreeNode[] = [];
  function traverse(items: DepartmentTreeNode[]) {
    for (const item of items) {
      result.push(item);
      if (item.children) {
        traverse(item.children);
      }
    }
  }
  traverse(nodes);
  return result;
}

export function CanvasPanelOverview({
  departments,
  totalDepartments,
  totalEmployees,
  canInvite,
  onCreateDepartment,
  onInviteEmployee,
  onSelectDepartment,
}: CanvasPanelOverviewProps) {
  const flatDepts = flattenDepartments(departments);

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: 0.04 } },
      }}
      className="flex flex-col gap-5 p-5"
    >
      {/* Header */}
      <motion.div variants={staggerItem}>
        <h2 className="text-lg font-semibold">Organizacion</h2>
        <p className="text-sm text-muted-foreground mt-0.5">
          Vista general de la estructura
        </p>
      </motion.div>

      {/* Stats Grid */}
      <motion.div variants={staggerItem} className="grid grid-cols-3 gap-2">
        <div className="bg-muted/50 rounded-lg p-3 text-center">
          <BuildingIcon className="w-4 h-4 mx-auto text-muted-foreground mb-1" />
          <p className="text-lg font-semibold">{totalDepartments}</p>
          <p className="text-[10px] text-muted-foreground">Departamentos</p>
        </div>
        <div className="bg-muted/50 rounded-lg p-3 text-center">
          <UsersIcon className="w-4 h-4 mx-auto text-muted-foreground mb-1" />
          <p className="text-lg font-semibold">{totalEmployees}</p>
          <p className="text-[10px] text-muted-foreground">Empleados</p>
        </div>
        <div className="bg-muted/50 rounded-lg p-3 text-center">
          <GridIcon className="w-4 h-4 mx-auto text-muted-foreground mb-1" />
          <p className="text-lg font-semibold">{departments.length}</p>
          <p className="text-[10px] text-muted-foreground">Raiz</p>
        </div>
      </motion.div>

      {/* Quick Actions */}
      <motion.div variants={staggerItem} className="flex gap-2">
        <Button
          size="sm"
          className="flex-1"
          onClick={onCreateDepartment}
          leftIcon={<PlusIcon className="w-3.5 h-3.5" />}
        >
          Crear dept.
        </Button>
        {canInvite && (
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={onInviteEmployee}
            leftIcon={<UserPlusIcon className="w-3.5 h-3.5" />}
          >
            Invitar
          </Button>
        )}
      </motion.div>

      {/* Department List */}
      <motion.div variants={staggerItem} className="flex flex-col gap-1">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">
          Departamentos
        </h3>
        <div className="flex flex-col gap-0.5 max-h-[calc(100dvh-22rem)] overflow-y-auto">
          {flatDepts.map((dept) => (
            <button
              key={dept.id}
              onClick={() => onSelectDepartment(dept)}
              className="flex items-center gap-3 px-3 py-2 rounded-md text-left hover:bg-muted/60 transition-colors group"
            >
              <BuildingIcon className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{dept.name}</p>
                <p className="text-xs text-muted-foreground">
                  {dept.active_employee_count} empleados
                  {dept.level > 0 && ` · Nivel ${dept.level}`}
                </p>
              </div>
            </button>
          ))}
          {flatDepts.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-6">
              No hay departamentos aun.
            </p>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
