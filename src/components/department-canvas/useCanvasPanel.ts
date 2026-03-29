import { useEffect, useMemo } from 'react';
import type { DepartmentTreeNode } from '../../types';

export type PanelMode = 'overview' | 'detail';

interface UseCanvasPanelProps {
  selectedDepartment: DepartmentTreeNode | null;
  onClearSelection: () => void;
}

interface UseCanvasPanelReturn {
  panelMode: PanelMode;
}

export function useCanvasPanel({
  selectedDepartment,
  onClearSelection,
}: UseCanvasPanelProps): UseCanvasPanelReturn {
  const panelMode: PanelMode = selectedDepartment ? 'detail' : 'overview';

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedDepartment) {
        onClearSelection();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedDepartment, onClearSelection]);

  return useMemo(() => ({ panelMode }), [panelMode]);
}
