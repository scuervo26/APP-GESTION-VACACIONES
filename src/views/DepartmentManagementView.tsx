import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../hooks/useAuth';
import {
  getNestedDepartmentTree,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  getDepartmentEmployees,
  updateDepartmentPosition,
  resetAllDepartmentPositions,
  type CreateDepartmentInput,
  type UpdateDepartmentInput,
  type DepartmentEmployee,
} from '../lib/api/departments';
import {
  getDepartmentRelations,
  createDepartmentRelation,
  deleteDepartmentRelation,
} from '../lib/api/relations';
import type { DepartmentTreeNode } from '../types';
import type { DepartmentRelation, CreateRelationInput } from '../types/canvas';
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { DepartmentTreeItem } from '../components/DepartmentTreeItem';
import { DepartmentFlow, DepartmentFlowSkeleton } from '../components/react-flow';
import { DepartmentModal, DeleteDepartmentModal } from '../components/DepartmentModal';
import { supabase } from '../lib/supabaseClient';
import { InviteEmployeeModal } from '../components/InviteEmployeeModal';
import { logger } from '../logger';
import { BuildingIcon } from '../components/icons';
import {
  CanvasToolbar,
  CanvasPanel,
  CanvasEmptyState,
  useCanvasPanel,
} from '../components/department-canvas';

type ViewMode = 'tree' | 'canvas';

export default function DepartmentManagementView() {
  const { isAdmin, isOwner, canInvite } = useAuth();

  // State
  const [departments, setDepartments] = useState<DepartmentTreeNode[]>([]);
  const [relations, setRelations] = useState<DepartmentRelation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('canvas');

  // Selected department state
  const [selectedDepartment, setSelectedDepartment] = useState<DepartmentTreeNode | null>(null);
  const [selectedEmployees, setSelectedEmployees] = useState<DepartmentEmployee[]>([]);
  const [isLoadingEmployees, setIsLoadingEmployees] = useState(false);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<DepartmentTreeNode | null>(null);
  const [parentIdForNew, setParentIdForNew] = useState<string | null>(null);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteDepartmentId, setInviteDepartmentId] = useState<string | null>(null);

  // Delete confirmation state
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [departmentToDelete, setDepartmentToDelete] = useState<DepartmentTreeNode | null>(null);

  // Permission check
  const canManageDepartments = isAdmin || isOwner;

  // Clear selection handler
  const handleClearSelection = useCallback(() => {
    setSelectedDepartment(null);
    setSelectedEmployees([]);
  }, []);

  // Canvas panel hook
  const { panelMode } = useCanvasPanel({
    selectedDepartment,
    onClearSelection: handleClearSelection,
  });

  // Fetch departments
  const fetchDepartments = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const { data, error: apiError } = await getNestedDepartmentTree();
      if (apiError) throw new Error(apiError);
      setDepartments(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar departamentos');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Fetch relations
  const fetchRelations = useCallback(async () => {
    try {
      const { data, error: apiError } = await getDepartmentRelations();
      if (apiError) throw new Error(apiError);
      setRelations(data || []);
    } catch (err) {
      logger.error('relations.fetch_failed', { error: err });
    }
  }, []);

  useEffect(() => {
    fetchDepartments();
    fetchRelations();
  }, [fetchDepartments, fetchRelations]);

  // Real-time subscription for relations
  useEffect(() => {
    const channel = supabase
      .channel('department-relations-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'department_relations',
        },
        () => {
          fetchRelations();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchRelations]);

  // Fetch employees for selected department
  const fetchEmployees = useCallback(async (departmentId: string) => {
    setIsLoadingEmployees(true);
    try {
      const { data, error: apiError } = await getDepartmentEmployees(departmentId, false);
      if (apiError) throw new Error(apiError);
      setSelectedEmployees(data || []);
    } catch {
      setSelectedEmployees([]);
    } finally {
      setIsLoadingEmployees(false);
    }
  }, []);

  // Handle department selection
  const handleSelectDepartment = useCallback(
    (dept: DepartmentTreeNode) => {
      setSelectedDepartment((prev) => {
        if (prev?.id === dept.id) {
          return dept;
        }
        fetchEmployees(dept.id);
        return dept;
      });
    },
    [fetchEmployees]
  );

  // Modal handlers
  const openCreateModal = (parentId: string | null = null) => {
    setEditingDepartment(null);
    setParentIdForNew(parentId);
    setIsModalOpen(true);
  };

  const openEditModal = (dept: DepartmentTreeNode) => {
    setEditingDepartment(dept);
    setParentIdForNew(null);
    setIsModalOpen(true);
  };

  const openDeleteModal = (id: string) => {
    const dept = findDepartmentById(departments, id);
    if (dept) {
      setDepartmentToDelete(dept);
      setIsDeleteModalOpen(true);
    }
  };

  const openInviteModal = (departmentId?: string) => {
    setInviteDepartmentId(departmentId ?? null);
    setIsInviteModalOpen(true);
  };

  function findDepartmentById(
    nodes: DepartmentTreeNode[],
    id: string
  ): DepartmentTreeNode | null {
    for (const node of nodes) {
      if (node.id === id) return node;
      if (node.children) {
        const found = findDepartmentById(node.children, id);
        if (found) return found;
      }
    }
    return null;
  }

  // Save department (create or update)
  const handleSaveDepartment = async (
    data: CreateDepartmentInput | UpdateDepartmentInput
  ) => {
    if (editingDepartment) {
      const { error: apiError } = await updateDepartment(editingDepartment.id, data);
      if (apiError) throw new Error(apiError);
    } else {
      const { error: apiError } = await createDepartment(data as CreateDepartmentInput);
      if (apiError) throw new Error(apiError);
    }
    await fetchDepartments();
    setIsModalOpen(false);
  };

  // Delete department
  const handleDeleteDepartment = async () => {
    if (!departmentToDelete) return;

    const { error: apiError } = await deleteDepartment(departmentToDelete.id);
    if (apiError) throw new Error(apiError);

    if (selectedDepartment?.id === departmentToDelete.id) {
      setSelectedDepartment(null);
      setSelectedEmployees([]);
    }

    await fetchDepartments();
    setIsDeleteModalOpen(false);
    setDepartmentToDelete(null);
  };

  // Handle position change — only persist to API, don't update React state
  // React Flow manages positions internally; updating departments state would
  // trigger Effect 1 and cause all non-dragged nodes to jump positions.
  const handlePositionChange = useCallback(
    (departmentId: string, x: number, y: number) => {
      updateDepartmentPosition(departmentId, { x, y }).then(({ error: apiError }) => {
        if (apiError) {
          logger.error('departments.position.save_failed', { departmentId, error: apiError });
        }
      });
    },
    []
  );

  // Handle reset all positions
  const handleResetAllPositions = useCallback(async () => {
    logger.info('departments.position.reset_all_start');
    const { error: apiError } = await resetAllDepartmentPositions();
    if (apiError) {
      logger.error('departments.position.reset_all_failed', { error: apiError });
      return;
    }
    await fetchDepartments();
  }, [fetchDepartments]);

  // Handle create relation
  const handleCreateRelation = useCallback(
    async (input: CreateRelationInput) => {
      logger.info('relations.create_start');
      const { error: apiError } = await createDepartmentRelation(input);
      if (apiError) throw new Error(apiError);

      if (input.relation_type === 'subordination') {
        const { error: updateError } = await updateDepartment(
          input.target_department_id,
          { parent_id: input.source_department_id }
        );
        if (updateError) {
          logger.error('relations.sync_parent_failed', { error: updateError });
        }
        await Promise.all([fetchRelations(), fetchDepartments()]);
      } else {
        await fetchRelations();
      }

      logger.info('relations.create_success');
    },
    [fetchRelations, fetchDepartments]
  );

  // Handle delete relation
  const handleDeleteRelation = useCallback(
    async (relationId: string) => {
      logger.info('relations.delete_start', { relationId });

      // Look up the relation to check if it's subordination
      const relation = relations.find((r) => r.id === relationId);

      const { error: apiError } = await deleteDepartmentRelation(relationId);
      if (apiError) {
        logger.error('relations.delete_failed', { relationId, error: apiError });
        return;
      }

      // If subordination, also clear parent_id on the target department
      // so the child becomes a standalone root-level department
      if (relation?.relation_type === 'subordination') {
        const { error: updateError } = await updateDepartment(
          relation.target_department_id,
          { clear_parent: true }
        );
        if (updateError) {
          logger.error('relations.clear_parent_failed', {
            relationId,
            targetId: relation.target_department_id,
            error: updateError,
          });
        }
      }

      await Promise.all([fetchRelations(), fetchDepartments()]);
      logger.info('relations.delete_success', { relationId });
    },
    [relations, fetchRelations, fetchDepartments]
  );

  function countDepartments(nodes: DepartmentTreeNode[]): number {
    return nodes.reduce(
      (sum, node) => sum + 1 + (node.children ? countDepartments(node.children) : 0),
      0
    );
  }

  function countTotalEmployees(nodes: DepartmentTreeNode[]): number {
    return nodes.reduce(
      (sum, node) =>
        sum +
        node.active_employee_count +
        (node.children ? countTotalEmployees(node.children) : 0),
      0
    );
  }

  const totalDepartments = countDepartments(departments);
  const totalEmployees = countTotalEmployees(departments);
  const departmentOptions = useMemo(() => {
    const options: { id: string; name: string }[] = [];

    function traverse(nodes: DepartmentTreeNode[], depth: number) {
      for (const node of nodes) {
        const prefix = depth > 0 ? `${'-- '.repeat(depth)}` : '';
        options.push({ id: node.id, name: `${prefix}${node.name}` });
        if (node.children) {
          traverse(node.children, depth + 1);
        }
      }
    }

    traverse(departments, 0);
    return options;
  }, [departments]);

  // Background click handler — clear selection to show overview
  const handleBackgroundClick = useCallback(() => {
    setSelectedDepartment(null);
    setSelectedEmployees([]);
  }, []);

  // Permission check render
  if (!canManageDepartments) {
    return (
      <div className="max-w-4xl mx-auto">
        <Card>
          <CardContent className="py-12">
            <div className="text-center">
              <BuildingIcon className="w-12 h-12 mx-auto text-muted-foreground/50" />
              <h3 className="mt-4 text-lg font-medium">Acceso restringido</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Solo los administradores y propietarios pueden gestionar departamentos.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="h-dvh max-md:h-[calc(100dvh-3rem)]">
      <div className="relative w-full h-full bg-muted/30">
        {/* Loading state */}
        {isLoading && (
          <DepartmentFlowSkeleton />
        )}

        {/* Error state */}
        {!isLoading && error && (
          <div className="absolute inset-0 z-10 flex items-center justify-center">
            <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-6 max-w-md">
              <p className="text-sm text-destructive">{error}</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={fetchDepartments}
              >
                Reintentar
              </Button>
            </div>
          </div>
        )}

        {/* Empty state */}
        {!isLoading && !error && departments.length === 0 && (
          <CanvasEmptyState onCreateDepartment={() => openCreateModal()} />
        )}

        {/* Main content */}
        {!isLoading && !error && departments.length > 0 && (
          <>
            {viewMode === 'canvas' ? (
              <DepartmentFlow
                departments={departments}
                relations={relations}
                selectedId={selectedDepartment?.id}
                onSelect={handleSelectDepartment}
                onEdit={openEditModal}
                onDelete={openDeleteModal}
                onAddChild={openCreateModal}
                onCreateRelation={handleCreateRelation}
                onDeleteRelation={handleDeleteRelation}
                onPositionChange={handlePositionChange}
                onResetAllPositions={handleResetAllPositions}
                onBackgroundClick={handleBackgroundClick}
              />
            ) : (
              <div className="h-full overflow-y-auto pt-14 pr-[380px]">
                <div className="py-2">
                  {departments.map((dept) => (
                    <DepartmentTreeItem
                      key={dept.id}
                      node={dept}
                      level={0}
                      onEdit={openEditModal}
                      onDelete={openDeleteModal}
                      onAddChild={openCreateModal}
                      onSelect={handleSelectDepartment}
                      selectedId={selectedDepartment?.id}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Floating toolbar */}
            <CanvasToolbar
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              canInvite={canInvite}
              onCreateDepartment={() => openCreateModal()}
              onInviteEmployee={() => openInviteModal(selectedDepartment?.id)}
            />

            {/* Right panel */}
            <CanvasPanel
              panelMode={panelMode}
              departments={departments}
              totalDepartments={totalDepartments}
              totalEmployees={totalEmployees}
              canInvite={canInvite}
              selectedDepartment={selectedDepartment}
              selectedEmployees={selectedEmployees}
              isLoadingEmployees={isLoadingEmployees}
              onCreateDepartment={() => openCreateModal()}
              onInviteEmployee={(deptId) => openInviteModal(deptId)}
              onSelectDepartment={handleSelectDepartment}
              onClearSelection={handleClearSelection}
              onEdit={openEditModal}
              onDelete={openDeleteModal}
              onAddChild={openCreateModal}
            />
          </>
        )}
      </div>

      {/* Modals (unchanged) */}
      <DepartmentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveDepartment}
        department={editingDepartment}
        parentId={parentIdForNew}
        departments={departments}
      />

      <DeleteDepartmentModal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setDepartmentToDelete(null);
        }}
        onConfirm={handleDeleteDepartment}
        departmentName={departmentToDelete?.name || ''}
      />

      <InviteEmployeeModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        departments={departmentOptions}
        defaultDepartmentId={inviteDepartmentId}
      />
    </div>
  );
}
