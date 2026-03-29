import React from 'react';
import { motion } from 'framer-motion';
import { Button } from '../ui/button';
import { BuildingIcon, PlusIcon } from '../icons';

interface CanvasEmptyStateProps {
  onCreateDepartment: () => void;
}

export function CanvasEmptyState({ onCreateDepartment }: CanvasEmptyStateProps) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center">
      {/* Dot pattern background */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: 'radial-gradient(circle, currentColor 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="relative flex flex-col items-center text-center max-w-sm px-6"
      >
        <div className="w-16 h-16 rounded-2xl bg-muted/60 flex items-center justify-center mb-5">
          <BuildingIcon className="w-8 h-8 text-muted-foreground/60" />
        </div>
        <h2 className="text-xl font-semibold">Sin departamentos</h2>
        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
          Aun no has creado ningun departamento. Comienza creando tu primer
          departamento para organizar tu equipo.
        </p>
        <Button
          className="mt-5"
          onClick={onCreateDepartment}
          leftIcon={<PlusIcon className="w-4 h-4" />}
        >
          Crear primer departamento
        </Button>
      </motion.div>
    </div>
  );
}
