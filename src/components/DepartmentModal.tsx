import React, { useState, useEffect } from 'react';
import { z } from 'zod';
import { Modal } from './ui/modal';
import { Button } from './ui/button';
import { cn } from '../lib/utils';
import type { DepartmentTreeNode } from '../types';

// Validation schema
const departmentFormSchema = z.object({
  name: z
    .string()
    .min(1, 'El nombre es obligatorio')
    .max(100, 'El nombre no puede exceder 100 caracteres'),
  description: z.string().max(500, 'La descripción no puede exceder 500 caracteres').optional(),
  parent_id: z.string().nullable().optional(),
});

type DepartmentFormData = z.infer<typeof departmentFormSchema>;

interface FormErrors {
  name?: string;
  description?: string;
  parent_id?: string;
}

interface DepartmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: DepartmentFormData) => Promise<void>;
  department?: DepartmentTreeNode | null;
  parentId?: string | null;
  departments: DepartmentTreeNode[];
  isLoading?: boolean;
}

// Flatten tree for parent selection dropdown
function flattenDepartments(
  nodes: DepartmentTreeNode[],
  excludeId?: string,
  prefix: string = ''
): { id: string; name: string; level: number }[] {
  const result: { id: string; name: string; level: number }[] = [];

  function traverse(node: DepartmentTreeNode, depth: number) {
    if (node.id !== excludeId) {
      result.push({
        id: node.id,
        name: prefix.repeat(depth) + node.name,
        level: depth,
      });
      node.children?.forEach((child) => traverse(child, depth + 1));
    }
  }

  nodes.forEach((node) => traverse(node, 0));
  return result;
}

export function DepartmentModal({
  isOpen,
  onClose,
  onSave,
  department,
  parentId,
  departments,
  isLoading: _isLoading = false,
}: DepartmentModalProps) {
  const isEditing = !!department;
  const [formData, setFormData] = useState<DepartmentFormData>({
    name: '',
    description: '',
    parent_id: null,
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Reset form when modal opens/closes or department changes
  useEffect(() => {
    if (isOpen) {
      if (department) {
        setFormData({
          name: department.name,
          description: department.description || '',
          parent_id: department.parent_id,
        });
      } else {
        setFormData({
          name: '',
          description: '',
          parent_id: parentId || null,
        });
      }
      setErrors({});
      setSubmitError(null);
    }
  }, [isOpen, department, parentId]);

  const validateForm = (): boolean => {
    const result = departmentFormSchema.safeParse(formData);

    if (!result.success) {
      const newErrors: FormErrors = {};
      result.error.issues.forEach((issue) => {
        const field = issue.path[0] as keyof FormErrors;
        if (!newErrors[field]) {
          newErrors[field] = issue.message;
        }
      });
      setErrors(newErrors);
      return false;
    }

    setErrors({});
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) return;

    setIsSaving(true);
    setSubmitError(null);
    try {
      await onSave(formData);
      onClose();
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Error al guardar el departamento'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleChange = (
    field: keyof DepartmentFormData,
    value: string | null
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    // Clear error for this field
    if (errors[field as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  // Get available parent options (exclude current department and its descendants)
  const parentOptions = flattenDepartments(departments, department?.id, '\u00A0\u00A0');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Editar Departamento' : 'Crear Departamento'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Submit error */}
        {submitError && (
          <div className="bg-destructive/10 border border-destructive/20 rounded-md p-3">
            <p className="text-sm text-destructive">{submitError}</p>
          </div>
        )}

        {/* Name field */}
        <div className="space-y-1.5">
          <label
            htmlFor="dept-name"
            className="text-sm font-medium text-foreground"
          >
            Nombre <span className="text-destructive">*</span>
          </label>
          <input
            id="dept-name"
            type="text"
            value={formData.name}
            onChange={(e) => handleChange('name', e.target.value)}
            className={cn(
              'w-full px-3 py-2 text-sm rounded-md border bg-background',
              'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              errors.name && 'border-destructive focus:ring-destructive'
            )}
            placeholder="Ej: Ingeniería"
            disabled={isSaving}
            autoFocus
          />
          {errors.name && (
            <p className="text-xs text-destructive">{errors.name}</p>
          )}
        </div>

        {/* Description field */}
        <div className="space-y-1.5">
          <label
            htmlFor="dept-description"
            className="text-sm font-medium text-foreground"
          >
            Descripción
          </label>
          <textarea
            id="dept-description"
            value={formData.description || ''}
            onChange={(e) => handleChange('description', e.target.value)}
            className={cn(
              'w-full px-3 py-2 text-sm rounded-md border bg-background resize-none',
              'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              errors.description && 'border-destructive focus:ring-destructive'
            )}
            placeholder="Descripción opcional del departamento"
            rows={3}
            disabled={isSaving}
          />
          {errors.description && (
            <p className="text-xs text-destructive">{errors.description}</p>
          )}
        </div>

        {/* Parent department field */}
        <div className="space-y-1.5">
          <label
            htmlFor="dept-parent"
            className="text-sm font-medium text-foreground"
          >
            Departamento padre
          </label>
          <select
            id="dept-parent"
            value={formData.parent_id || ''}
            onChange={(e) =>
              handleChange('parent_id', e.target.value || null)
            }
            className={cn(
              'w-full px-3 py-2 text-sm rounded-md border bg-background',
              'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
              'disabled:opacity-50 disabled:cursor-not-allowed'
            )}
            disabled={isSaving}
          >
            <option value="">Sin departamento padre (raíz)</option>
            {parentOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.name}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">
            Selecciona un departamento padre para crear una estructura jerárquica.
          </p>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3 pt-4 border-t">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancelar
          </Button>
          <Button type="submit" isLoading={isSaving}>
            {isEditing ? 'Guardar cambios' : 'Crear departamento'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Delete confirmation modal
interface DeleteConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  departmentName: string;
  isLoading?: boolean;
}

export function DeleteDepartmentModal({
  isOpen,
  onClose,
  onConfirm,
  departmentName,
  isLoading: _isLoading = false,
}: DeleteConfirmModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleConfirm = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await onConfirm();
      onClose();
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : 'Error al eliminar el departamento'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  // Reset error when modal closes
  React.useEffect(() => {
    if (!isOpen) {
      setDeleteError(null);
    }
  }, [isOpen]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Eliminar Departamento">
      <div className="space-y-4">
        {deleteError && (
          <div className="bg-destructive/10 border border-destructive/20 rounded-md p-3">
            <p className="text-sm text-destructive">{deleteError}</p>
          </div>
        )}
        <p className="text-sm text-foreground">
          ¿Estás seguro de que deseas eliminar el departamento{' '}
          <span className="font-semibold">{departmentName}</span>?
        </p>
        <p className="text-sm text-muted-foreground">
          Esta acción no se puede deshacer. El departamento solo puede eliminarse
          si no tiene empleados asignados ni subdepartamentos.
        </p>

        <div className="flex justify-end gap-3 pt-4 border-t">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isDeleting}
          >
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={handleConfirm}
            isLoading={isDeleting}
          >
            Eliminar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
