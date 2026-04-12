import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as departmentsApi from '../src/lib/api/departments';
import * as relationsApi from '../src/lib/api/relations';
import DepartmentManagementView from '../src/views/DepartmentManagementView';

vi.mock('../src/hooks/useAuth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../src/lib/api/departments', () => ({
  getNestedDepartmentTree: vi.fn(),
  createDepartment: vi.fn(),
  updateDepartment: vi.fn(),
  deleteDepartment: vi.fn(),
  getDepartmentEmployees: vi.fn(),
  updateDepartmentPosition: vi.fn(),
  resetAllDepartmentPositions: vi.fn(),
}));

vi.mock('../src/lib/api/relations', () => ({
  getDepartmentRelations: vi.fn(),
  createDepartmentRelation: vi.fn(),
  deleteDepartmentRelation: vi.fn(),
}));

vi.mock('../src/lib/supabaseClient', () => ({
  supabase: {
    channel: vi.fn().mockReturnValue({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnThis(),
    }),
    removeChannel: vi.fn(),
  },
}));

vi.mock('../src/components/react-flow', () => ({
  DepartmentFlow: () => <div data-testid="interactive-canvas">Interactive Canvas</div>,
  DepartmentFlowSkeleton: () => <div data-testid="interactive-canvas-skeleton">Skeleton</div>,
}));

vi.mock('../src/components/department-canvas', () => ({
  CanvasEmptyState: ({ onCreateDepartment }: { onCreateDepartment: () => void }) => (
    <div>
      <span>Empty state</span>
      <button type="button" onClick={onCreateDepartment}>
        Crear
      </button>
    </div>
  ),
  CanvasPanel: ({ departments }: { departments: Array<{ id: string; name: string }> }) => (
    <div>
      <h2>Organizacion</h2>
      <span>{departments.length} departamentos</span>
    </div>
  ),
  CanvasToolbar: ({
    viewMode,
    onViewModeChange,
    onCreateDepartment,
  }: {
    viewMode: 'tree' | 'canvas';
    onViewModeChange: (mode: 'tree' | 'canvas') => void;
    onCreateDepartment: () => void;
  }) => (
    <div>
      <h1>Departamentos</h1>
      <button
        type="button"
        title="Vista de lista"
        aria-label="Vista de lista"
        aria-pressed={viewMode === 'tree'}
        onClick={() => onViewModeChange('tree')}
      >
        Lista
      </button>
      <button
        type="button"
        title="Vista de diagrama"
        aria-label="Vista de diagrama"
        aria-pressed={viewMode === 'canvas'}
        onClick={() => onViewModeChange('canvas')}
      >
        Diagrama
      </button>
      <button type="button" onClick={onCreateDepartment}>
        Crear
      </button>
    </div>
  ),
  useCanvasPanel: () => ({
    panelMode: 'overview',
  }),
}));

vi.mock('../src/components/DepartmentTreeItem', () => ({
  DepartmentTreeItem: ({ node }: { node: { name: string } }) => <div>{node.name}</div>,
}));

vi.mock('../src/components/DepartmentModal', () => ({
  DepartmentModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div role="dialog">Crear departamento</div> : null,
  DeleteDepartmentModal: () => null,
}));

vi.mock('../src/components/InviteEmployeeModal', () => ({
  InviteEmployeeModal: () => null,
}));

import { useAuth } from '../src/hooks/useAuth';

describe('DepartmentManagementView', () => {
  const mockDepartments = [
    {
      id: 'd1',
      name: 'Engineering',
      description: 'Engineering Dept',
      parent_id: null,
      level: 0,
      active_employee_count: 5,
      children: [],
      canvas_x: 100,
      canvas_y: 100,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    (departmentsApi.getNestedDepartmentTree as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: mockDepartments,
      error: null,
    });
    (departmentsApi.getDepartmentEmployees as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: [],
      error: null,
    });
    (relationsApi.getDepartmentRelations as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: [],
      error: null,
    });
  });

  it('renders "Acceso restringido" if user is not admin or owner', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({
      isAdmin: false,
      isOwner: false,
      canInvite: false,
    });

    render(<DepartmentManagementView />);

    await waitFor(() => {
      expect(screen.getByText('Acceso restringido')).toBeInTheDocument();
    });
  });

  it('renders the view correctly for admin', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({
      isAdmin: true,
      isOwner: false,
      canInvite: false,
    });

    render(<DepartmentManagementView />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Departamentos' })).toBeInTheDocument();
    });

    expect(screen.getByText('Organizacion')).toBeInTheDocument();
    expect(screen.getByTestId('interactive-canvas')).toBeInTheDocument();
  });

  it('toggles between canvas and tree view', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({
      isAdmin: true,
      isOwner: true,
      canInvite: true,
    });

    render(<DepartmentManagementView />);

    await waitFor(() => {
      expect(screen.getByTestId('interactive-canvas')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('Vista de lista'));

    await waitFor(() => {
      expect(screen.getByText('Engineering')).toBeInTheDocument();
      expect(screen.queryByTestId('interactive-canvas')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('Vista de diagrama'));

    await waitFor(() => {
      expect(screen.getByTestId('interactive-canvas')).toBeInTheDocument();
    });
  });

  it('opens create modal when "Crear" is clicked', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({
      isAdmin: true,
      isOwner: true,
      canInvite: true,
    });

    render(<DepartmentManagementView />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Departamentos' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Crear' }));

    expect(screen.getByRole('dialog')).toHaveTextContent('Crear departamento');
  });
});
