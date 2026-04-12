/**
 * Department Node Component
 *
 * Custom React Flow node for department visualization.
 *
 * @module components/react-flow/nodes/DepartmentNode
 */

import { Handle, type NodeProps, Position } from '@xyflow/react';
import { AnimatePresence, motion } from 'framer-motion';
import type React from 'react';
import { memo, useCallback, useState } from 'react';
import { NODE_HEIGHT, NODE_WIDTH } from '../../../lib/canvas/constants';
import { cn } from '../../../lib/utils';
import type { DepartmentFlowNode, DepartmentNodeData } from '../../../types/react-flow';
import { PencilIcon, PlusIcon, TrashIcon, UsersIcon } from '../../icons';
import { Button } from '../../ui/button';

const handleStyle = {
  width: 8,
  height: 8,
  border: '2px solid hsl(var(--primary))',
  backgroundColor: 'hsl(var(--background))',
};

const validTargetHandleStyle = {
  ...handleStyle,
  border: '2px solid #22c55e',
  backgroundColor: '#22c55e',
};

export const DepartmentNode = memo(function DepartmentNode({
  data,
  selected,
}: NodeProps<DepartmentFlowNode>) {
  const { department, onEdit, onDelete, onAddChild, onSelect, isConnecting, isValidTarget } =
    data as DepartmentNodeData;
  const [isHovered, setIsHovered] = useState(false);

  const hasChildren = department.children && department.children.length > 0;
  const canDelete = department.active_employee_count === 0 && !hasChildren;

  const showPorts = isHovered || selected || isConnecting || isValidTarget;

  const handleClick = useCallback(() => {
    onSelect?.(department);
  }, [department, onSelect]);

  const handleEdit = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onEdit(department);
    },
    [department, onEdit]
  );

  const handleDelete = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (canDelete) {
        onDelete(department.id);
      }
    },
    [department.id, onDelete, canDelete]
  );

  const handleAddChild = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onAddChild(department.id);
    },
    [department.id, onAddChild]
  );

  const currentHandleStyle = isValidTarget ? validTargetHandleStyle : handleStyle;

  return (
    <>
      {/* Connection Handles */}
      <Handle
        type="target"
        position={Position.Top}
        id="top"
        style={{
          ...currentHandleStyle,
          opacity: showPorts ? 1 : 0,
          transition: 'opacity 0.2s',
        }}
      />
      <Handle
        type="source"
        position={Position.Top}
        id="top-source"
        style={{
          ...currentHandleStyle,
          opacity: showPorts ? 1 : 0,
          transition: 'opacity 0.2s',
        }}
      />
      <Handle
        type="target"
        position={Position.Bottom}
        id="bottom"
        style={{
          ...currentHandleStyle,
          opacity: showPorts ? 1 : 0,
          transition: 'opacity 0.2s',
        }}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom-source"
        style={{
          ...currentHandleStyle,
          opacity: showPorts ? 1 : 0,
          transition: 'opacity 0.2s',
        }}
      />
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        style={{
          ...currentHandleStyle,
          opacity: showPorts ? 1 : 0,
          transition: 'opacity 0.2s',
        }}
      />
      <Handle
        type="source"
        position={Position.Left}
        id="left-source"
        style={{
          ...currentHandleStyle,
          opacity: showPorts ? 1 : 0,
          transition: 'opacity 0.2s',
        }}
      />
      <Handle
        type="target"
        position={Position.Right}
        id="right"
        style={{
          ...currentHandleStyle,
          opacity: showPorts ? 1 : 0,
          transition: 'opacity 0.2s',
        }}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right-source"
        style={{
          ...currentHandleStyle,
          opacity: showPorts ? 1 : 0,
          transition: 'opacity 0.2s',
        }}
      />

      {/* Node Content */}
      <motion.div
        role="button"
        tabIndex={0}
        aria-label={`Departamento ${department.name}, ${department.active_employee_count} empleado${department.active_employee_count !== 1 ? 's' : ''}`}
        aria-selected={selected}
        className={cn(
          'rounded-xl border-2 bg-card p-4 select-none cursor-grab',
          'transition-all duration-200',
          'hover:shadow-lg hover:shadow-primary/5',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
          'active:cursor-grabbing',
          isValidTarget && 'border-green-500 bg-green-500/5 ring-2 ring-green-500/30',
          selected && !isValidTarget
            ? 'border-primary bg-primary/5 shadow-md shadow-primary/10'
            : !isValidTarget && 'border-border/50 hover:border-border'
        )}
        style={{
          width: NODE_WIDTH,
          height: NODE_HEIGHT,
        }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={handleClick}
        initial={false}
        animate={{
          scale: selected ? 1.02 : 1,
        }}
        transition={{ duration: 0.15 }}
      >
        <div className="flex items-start justify-between gap-3 h-full">
          <div className="flex-1 min-w-0 flex flex-col justify-center">
            {/* Department Icon + Name */}
            <div className="flex items-center gap-2 mb-1.5">
              <div
                className={cn(
                  'w-2 h-2 rounded-full flex-shrink-0',
                  isValidTarget
                    ? 'bg-green-500'
                    : selected
                      ? 'bg-primary'
                      : 'bg-muted-foreground/40'
                )}
              />
              <h4 className="font-semibold text-sm text-foreground truncate leading-tight">
                {department.name}
              </h4>
            </div>

            {/* Employee Count */}
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground ml-4">
              <UsersIcon className="w-3.5 h-3.5" />
              <span>
                {department.active_employee_count} empleado
                {department.active_employee_count !== 1 ? 's' : ''}
              </span>
            </div>

            {/* Hierarchy indicator */}
            {hasChildren && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground/60 mt-1 ml-4">
                <svg
                  className="w-3 h-3"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
                <span>{department.children?.length} subdept.</span>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <AnimatePresence>
            {(isHovered || selected) && !isConnecting && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.15 }}
                className="flex flex-col items-center gap-0.5"
              >
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 rounded-lg hover:bg-primary/10 hover:text-primary"
                  onClick={handleAddChild}
                  title="Agregar subdepartamento"
                >
                  <PlusIcon className="w-3 h-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 rounded-lg hover:bg-muted"
                  onClick={handleEdit}
                  title="Editar"
                >
                  <PencilIcon className="w-3 h-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    'h-6 w-6 rounded-lg',
                    canDelete
                      ? 'hover:bg-destructive/10 hover:text-destructive'
                      : 'opacity-30 cursor-not-allowed'
                  )}
                  onClick={handleDelete}
                  title={
                    canDelete
                      ? 'Eliminar'
                      : 'No se puede eliminar (tiene empleados o subdepartamentos)'
                  }
                  disabled={!canDelete}
                >
                  <TrashIcon className="w-3 h-3" />
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </>
  );
});
