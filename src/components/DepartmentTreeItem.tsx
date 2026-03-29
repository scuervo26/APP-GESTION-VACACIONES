import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { Button } from './ui/button';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  PencilIcon,
  TrashIcon,
  PlusIcon,
  UsersIcon,
} from './icons';
import type { DepartmentTreeNode } from '../types';

interface DepartmentTreeItemProps {
  node: DepartmentTreeNode;
  level: number;
  onEdit: (department: DepartmentTreeNode) => void;
  onDelete: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onSelect?: (department: DepartmentTreeNode) => void;
  selectedId?: string | null;
  isExpanded?: boolean;
  onToggleExpand?: (id: string) => void;
}

export const DepartmentTreeItem: React.FC<DepartmentTreeItemProps> = ({
  node,
  level,
  onEdit,
  onDelete,
  onAddChild,
  onSelect,
  selectedId,
  isExpanded: controlledExpanded,
  onToggleExpand,
}) => {
  const [localExpanded, setLocalExpanded] = useState(true);
  const isExpanded = controlledExpanded ?? localExpanded;
  const hasChildren = node.children && node.children.length > 0;
  const isSelected = selectedId === node.id;

  const handleToggle = () => {
    if (onToggleExpand) {
      onToggleExpand(node.id);
    } else {
      setLocalExpanded(!localExpanded);
    }
  };

  const handleSelect = () => {
    onSelect?.(node);
  };

  return (
    <div className="select-none">
      <div
        className={cn(
          'group flex items-center gap-2 py-2 px-3 rounded-md transition-colors',
          'hover:bg-muted/50',
          isSelected && 'bg-primary/10 hover:bg-primary/15'
        )}
        style={{ paddingLeft: `${level * 20 + 12}px` }}
      >
        {/* Expand/Collapse Button */}
        <button
          onClick={handleToggle}
          className={cn(
            'flex items-center justify-center w-5 h-5 rounded transition-colors',
            hasChildren
              ? 'text-muted-foreground hover:text-foreground hover:bg-muted'
              : 'invisible'
          )}
          aria-label={isExpanded ? 'Contraer' : 'Expandir'}
        >
          {hasChildren && (
            isExpanded ? (
              <ChevronDownIcon className="w-4 h-4" />
            ) : (
              <ChevronRightIcon className="w-4 h-4" />
            )
          )}
        </button>

        {/* Department Info */}
        <div
          className="flex-1 min-w-0 cursor-pointer"
          onClick={handleSelect}
        >
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm text-foreground truncate">
              {node.name}
            </span>
            {node.has_children && (
              <span className="text-xs text-muted-foreground">
                ({node.children?.length || 0})
              </span>
            )}
          </div>
          {node.description && (
            <p className="text-xs text-muted-foreground truncate mt-0.5">
              {node.description}
            </p>
          )}
        </div>

        {/* Employee Count Badge */}
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <UsersIcon className="w-3.5 h-3.5" />
          <span>{node.active_employee_count}</span>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(e) => {
              e.stopPropagation();
              onAddChild(node.id);
            }}
            title="Agregar subdepartamento"
            aria-label={`Agregar subdepartamento a ${node.name}`}
          >
            <PlusIcon className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(node);
            }}
            title="Editar departamento"
            aria-label={`Editar departamento ${node.name}`}
          >
            <PencilIcon className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(node.id);
            }}
            title="Eliminar departamento"
            aria-label={`Eliminar departamento ${node.name}`}
            disabled={node.active_employee_count > 0 || hasChildren}
          >
            <TrashIcon className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Children */}
      <AnimatePresence initial={false}>
        {isExpanded && hasChildren && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden"
          >
            {node.children?.map((child) => (
              <DepartmentTreeItem
                key={child.id}
                node={child}
                level={level + 1}
                onEdit={onEdit}
                onDelete={onDelete}
                onAddChild={onAddChild}
                onSelect={onSelect}
                selectedId={selectedId}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// Skeleton for loading state
export function DepartmentTreeSkeleton() {
  return (
    <div className="space-y-2 p-4">
      {[1, 2, 3].map((i) => (
        <div key={i} className="space-y-2">
          <div className="flex items-center gap-2 py-2 px-3">
            <div className="w-5 h-5 bg-muted rounded animate-pulse" />
            <div className="flex-1 space-y-1.5">
              <div className="h-4 w-32 bg-muted rounded animate-pulse" />
              <div className="h-3 w-48 bg-muted rounded animate-pulse" />
            </div>
          </div>
          {i === 1 && (
            <div className="ml-8 space-y-2">
              {[1, 2].map((j) => (
                <div key={j} className="flex items-center gap-2 py-2 px-3">
                  <div className="w-5 h-5 bg-muted rounded animate-pulse" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-4 w-28 bg-muted rounded animate-pulse" />
                    <div className="h-3 w-40 bg-muted rounded animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
