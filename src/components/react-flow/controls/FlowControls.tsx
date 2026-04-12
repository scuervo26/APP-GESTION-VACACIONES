/**
 * Flow Controls Component
 *
 * Zoom and layout controls for the React Flow canvas.
 *
 * @module components/react-flow/controls/FlowControls
 */

import { Panel, useReactFlow } from '@xyflow/react';
import { motion } from 'framer-motion';
import type React from 'react';
import { memo, useCallback, useState } from 'react';
import { RESET_ANIMATION_DELAY, ZOOM_MAX, ZOOM_MIN } from '../../../lib/canvas/constants';
import { cn } from '../../../lib/utils';
import { Button } from '../../ui/button';

interface FlowControlsProps {
  onResetLayout?: () => Promise<void>;
  onAnimateToTreeLayout?: () => void;
  containerRef?: React.RefObject<HTMLDivElement>;
  className?: string;
}

export const FlowControls = memo(function FlowControls({
  onResetLayout,
  onAnimateToTreeLayout,
  containerRef,
  className,
}: FlowControlsProps) {
  const { zoomIn, zoomOut, fitView, getZoom, setViewport } = useReactFlow();

  const handleZoomIn = useCallback(() => {
    const currentZoom = getZoom();
    if (currentZoom < ZOOM_MAX) {
      zoomIn({ duration: 200 });
    }
  }, [zoomIn, getZoom]);

  const handleZoomOut = useCallback(() => {
    const currentZoom = getZoom();
    if (currentZoom > ZOOM_MIN) {
      zoomOut({ duration: 200 });
    }
  }, [zoomOut, getZoom]);

  const handleFitView = useCallback(() => {
    fitView({ padding: 0.2, duration: 300 });
  }, [fitView]);

  const handleResetZoom = useCallback(() => {
    const viewport = { x: 0, y: 0, zoom: 1 };
    setViewport(viewport, { duration: 200 });
  }, [setViewport]);

  const [isResetting, setIsResetting] = useState(false);

  const handleResetLayout = useCallback(async () => {
    if (!onResetLayout || isResetting) return;
    setIsResetting(true);

    // 1. Enable CSS transition on nodes
    containerRef?.current?.classList.add('flow-transitioning');

    // 2. Animate nodes to tree positions
    onAnimateToTreeLayout?.();

    try {
      // 3. Wait for BOTH the animation and the API reset to complete
      await Promise.all([
        new Promise((resolve) => setTimeout(resolve, RESET_ANIMATION_DELAY)),
        onResetLayout(),
      ]);
    } catch {
      // Error is handled by the parent (toast/notification)
    } finally {
      // 4. Clean up transition class and fit view
      containerRef?.current?.classList.remove('flow-transitioning');
      fitView({ padding: 0.2, duration: 300 });
      setIsResetting(false);
    }
  }, [onResetLayout, onAnimateToTreeLayout, containerRef, fitView, isResetting]);

  return (
    <Panel position="bottom-left" className={cn('flex flex-col gap-2', className)}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-1.5 bg-background/80 backdrop-blur-md border border-border/50 rounded-lg p-1.5 shadow-lg"
      >
        {/* Zoom In */}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-md hover:bg-muted"
          onClick={handleZoomIn}
          title="Acercar (Ctrl + +)"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12M6 12h12" />
          </svg>
        </Button>

        {/* Zoom Out */}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-md hover:bg-muted"
          onClick={handleZoomOut}
          title="Alejar (Ctrl + -)"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 12h12" />
          </svg>
        </Button>

        {/* Reset Zoom */}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-md hover:bg-muted"
          onClick={handleResetZoom}
          title="Restablecer zoom (Ctrl + 0)"
        >
          <span className="text-xs font-medium">1:1</span>
        </Button>

        {/* Fit View */}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-md hover:bg-muted"
          onClick={handleFitView}
          title="Ajustar vista"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
            />
          </svg>
        </Button>

        {/* Divider */}
        {onResetLayout && <div className="h-px bg-border my-0.5" />}

        {/* Reset Layout */}
        {onResetLayout && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-md hover:bg-muted"
            onClick={handleResetLayout}
            disabled={isResetting}
            title="Restablecer posiciones"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </Button>
        )}
      </motion.div>

      {/* Help hint */}
      <div className="text-[10px] text-muted-foreground/70 bg-background/70 backdrop-blur-sm px-2 py-1 rounded border border-border/50">
        <span className="font-medium">Tip:</span> Arrastra desde los puntos para conectar
      </div>
    </Panel>
  );
});
