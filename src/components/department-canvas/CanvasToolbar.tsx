import React from 'react';
import { motion } from 'framer-motion';
import { Button } from '../ui/button';
import {
  PlusIcon,
  UsersIcon,
  ListIcon,
  GridIcon,
} from '../icons';
import { cn } from '../../lib/utils';

type ViewMode = 'tree' | 'canvas';

interface CanvasToolbarProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  canInvite: boolean;
  onCreateDepartment: () => void;
  onInviteEmployee: () => void;
}

export function CanvasToolbar({
  viewMode,
  onViewModeChange,
  canInvite,
  onCreateDepartment,
  onInviteEmployee,
}: CanvasToolbarProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="absolute top-0 left-0 right-[380px] z-10 bg-background/70 backdrop-blur-md border-b border-border/50"
    >
      <div className="flex items-center justify-between px-4 h-12">
        {/* Left: Title */}
        <h1 className="text-sm font-semibold text-foreground">Departamentos</h1>

        {/* Center: View mode toggle */}
        <div
          className="flex items-center gap-0.5 p-0.5 bg-muted/60 rounded-md"
          role="group"
          aria-label="Modo de visualizacion"
        >
          <button
            onClick={() => onViewModeChange('tree')}
            className={cn(
              'p-1.5 rounded transition-colors',
              viewMode === 'tree'
                ? 'bg-background shadow-sm text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
            title="Vista de lista"
            aria-label="Vista de lista"
            aria-pressed={viewMode === 'tree'}
          >
            <ListIcon className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onViewModeChange('canvas')}
            className={cn(
              'p-1.5 rounded transition-colors',
              viewMode === 'canvas'
                ? 'bg-background shadow-sm text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
            title="Vista de diagrama"
            aria-label="Vista de diagrama"
            aria-pressed={viewMode === 'canvas'}
          >
            <GridIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2">
          {canInvite && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onInviteEmployee}
              leftIcon={<UsersIcon className="w-3.5 h-3.5" />}
              className="h-8 text-xs"
            >
              Invitar
            </Button>
          )}
          <Button
            size="sm"
            onClick={onCreateDepartment}
            leftIcon={<PlusIcon className="w-3.5 h-3.5" />}
            className="h-8 text-xs"
          >
            Crear
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
