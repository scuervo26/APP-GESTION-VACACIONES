import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { DepartmentTreeNode } from '../../types';
import type { DepartmentEmployee } from '../../lib/api/departments';
import { CanvasPanelOverview } from './CanvasPanelOverview';
import { CanvasPanelDetail } from './CanvasPanelDetail';
import type { PanelMode } from './useCanvasPanel';

interface CanvasPanelProps {
  panelMode: PanelMode;
  departments: DepartmentTreeNode[];
  totalDepartments: number;
  totalEmployees: number;
  canInvite: boolean;
  selectedDepartment: DepartmentTreeNode | null;
  selectedEmployees: DepartmentEmployee[];
  isLoadingEmployees: boolean;
  onCreateDepartment: () => void;
  onInviteEmployee: (departmentId?: string) => void;
  onSelectDepartment: (dept: DepartmentTreeNode) => void;
  onClearSelection: () => void;
  onEdit: (dept: DepartmentTreeNode) => void;
  onDelete: (id: string) => void;
  onAddChild: (parentId: string) => void;
}

export function CanvasPanel({
  panelMode,
  departments,
  totalDepartments,
  totalEmployees,
  canInvite,
  selectedDepartment,
  selectedEmployees,
  isLoadingEmployees,
  onCreateDepartment,
  onInviteEmployee,
  onSelectDepartment,
  onClearSelection,
  onEdit,
  onDelete,
  onAddChild,
}: CanvasPanelProps) {
  return (
    <div className="absolute top-0 right-0 h-full w-[380px] z-20 bg-background/80 backdrop-blur-xl border-l border-border/50 shadow-[-4px_0_24px_rgba(0,0,0,0.06)]">
      <div className="h-full overflow-y-auto">
        <AnimatePresence mode="wait">
          {panelMode === 'detail' && selectedDepartment ? (
            <motion.div
              key={`detail-${selectedDepartment.id}`}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              <CanvasPanelDetail
                department={selectedDepartment}
                employees={selectedEmployees}
                isLoadingEmployees={isLoadingEmployees}
                canInvite={canInvite}
                onSelectDepartment={onSelectDepartment}
                onEdit={onEdit}
                onDelete={onDelete}
                onAddChild={onAddChild}
                onInviteEmployee={(deptId) => onInviteEmployee(deptId)}
                onBack={onClearSelection}
              />
            </motion.div>
          ) : (
            <motion.div
              key="overview"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              <CanvasPanelOverview
                departments={departments}
                totalDepartments={totalDepartments}
                totalEmployees={totalEmployees}
                canInvite={canInvite}
                onCreateDepartment={onCreateDepartment}
                onInviteEmployee={() => onInviteEmployee()}
                onSelectDepartment={onSelectDepartment}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
