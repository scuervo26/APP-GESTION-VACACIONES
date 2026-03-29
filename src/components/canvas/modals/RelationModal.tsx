/**
 * Relation Modal Component
 *
 * Modal for creating and editing department relations.
 *
 * @module components/canvas/modals/RelationModal
 */

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../../lib/utils';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import type {
  DepartmentRelation,
  DepartmentRelationType,
  CreateRelationInput,
} from '../../../types/canvas';
import { RELATION_COLORS, RELATION_LABELS } from '../../../lib/canvas/constants';
import { getRelationDefaults } from '../../../lib/canvas/validation';

interface RelationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (input: CreateRelationInput) => Promise<void>;
  sourceDepartmentName: string;
  targetDepartmentName: string;
  sourceDepartmentId: string;
  targetDepartmentId: string;
  existingRelation?: DepartmentRelation | null;
}

export const RelationModal: React.FC<RelationModalProps> = ({
  isOpen,
  onClose,
  onSave,
  sourceDepartmentName,
  targetDepartmentName,
  sourceDepartmentId,
  targetDepartmentId,
  existingRelation,
}) => {
  const [relationType, setRelationType] = useState<DepartmentRelationType>('collaboration');
  const [isBidirectional, setIsBidirectional] = useState(true);
  const [label, setLabel] = useState('');
  const [color, setColor] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize form when opening
  useEffect(() => {
    if (isOpen) {
      if (existingRelation) {
        setRelationType(existingRelation.relation_type);
        setIsBidirectional(existingRelation.is_bidirectional);
        setLabel(existingRelation.label || '');
        setColor(existingRelation.color || '');
      } else {
        const defaults = getRelationDefaults('collaboration');
        setRelationType('collaboration');
        setIsBidirectional(defaults.isBidirectional);
        setLabel('');
        setColor('');
      }
      setError(null);
    }
  }, [isOpen, existingRelation]);

  // Update defaults when type changes
  const handleTypeChange = useCallback((type: DepartmentRelationType) => {
    setRelationType(type);
    const defaults = getRelationDefaults(type);
    setIsBidirectional(defaults.isBidirectional);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      await onSave({
        source_department_id: sourceDepartmentId,
        target_department_id: targetDepartmentId,
        relation_type: relationType,
        is_bidirectional: isBidirectional,
        label: label || undefined,
        color: color || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar la relación');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  // Use portal to render outside any overflow:hidden containers
  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/50"
              onClick={onClose}
            />

            {/* Modal */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-transparent"
            >
              <div className="bg-background rounded-xl border shadow-xl p-6">
                <h2 className="text-lg font-semibold mb-1">
                  {existingRelation ? 'Editar Relación' : 'Nueva Relación'}
                </h2>
                <p className="text-sm text-muted-foreground mb-4">
                  {sourceDepartmentName} → {targetDepartmentName}
                </p>

                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Relation Type */}
                  <div className="space-y-2">
                    <Label>Tipo de relación</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['subordination', 'collaboration'] as const).map((type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => handleTypeChange(type)}
                          className={cn(
                            'px-3 py-2 rounded-lg border text-sm font-medium transition-colors',
                            relationType === type
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-border hover:border-primary/50'
                          )}
                        >
                          <div
                            className="w-3 h-3 rounded-full mx-auto mb-1"
                            style={{ backgroundColor: RELATION_COLORS[type] }}
                          />
                          {type === 'subordination' ? 'Subordinación' : 'Colaboración'}
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {RELATION_LABELS[relationType]}
                    </p>
                  </div>

                  {/* Bidirectional */}
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      id="bidirectional"
                      checked={isBidirectional}
                      onChange={(e) => setIsBidirectional(e.target.checked)}
                      className="w-4 h-4 rounded border-border"
                    />
                    <Label htmlFor="bidirectional" className="cursor-pointer">
                      Bidireccional
                    </Label>
                  </div>

                  {/* Label and Color - only for collaboration type */}
                  {relationType === 'collaboration' && (
                    <>
                      {/* Label */}
                      <div className="space-y-2">
                        <Label htmlFor="label">Etiqueta (opcional)</Label>
                        <Input
                          id="label"
                          value={label}
                          onChange={(e) => setLabel(e.target.value)}
                          placeholder="ej. Proyecto Alpha"
                          maxLength={50}
                        />
                      </div>

                      {/* Color */}
                      <div className="space-y-2">
                        <Label htmlFor="color">Color personalizado (opcional)</Label>
                        <div className="flex gap-2">
                          <Input
                            id="color"
                            type="color"
                            value={color || RELATION_COLORS[relationType]}
                            onChange={(e) => setColor(e.target.value)}
                            className="w-12 h-10 p-1"
                          />
                          <Input
                            value={color}
                            onChange={(e) => setColor(e.target.value)}
                            placeholder="#3b82f6"
                            className="flex-1"
                          />
                          {color && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setColor('')}
                            >
                              Restablecer
                            </Button>
                          )}
                        </div>
                      </div>
                    </>
                  )}

                  {/* Error */}
                  {error && (
                    <div className="text-sm text-destructive bg-destructive/10 rounded-lg p-3">
                      {error}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex justify-end gap-3 pt-2">
                    <Button type="button" variant="outline" onClick={onClose}>
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={isLoading}>
                      {isLoading ? 'Guardando...' : existingRelation ? 'Guardar' : 'Crear'}
                    </Button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
};
