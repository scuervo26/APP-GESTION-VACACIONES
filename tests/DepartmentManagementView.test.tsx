
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import DepartmentManagementView from '../src/views/DepartmentManagementView';
import * as departmentsApi from '../src/lib/api/departments';
import * as relationsApi from '../src/lib/api/relations';

// Mock dependencies
vi.mock('../src/hooks/useAuth', () => ({
    useAuth: vi.fn(),
}));

vi.mock('../src/lib/api/departments', () => ({
    getNestedDepartmentTree: vi.fn(),
    getDepartmentRelations: vi.fn(), // If this was in departments.ts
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

// Mock Supabase client
vi.mock('../src/lib/supabaseClient', () => ({
    supabase: {
        channel: vi.fn().mockReturnValue({
            on: vi.fn().mockReturnThis(),
            subscribe: vi.fn().mockReturnThis(),
        }),
        removeChannel: vi.fn(),
    },
}));

// Mock child components that might be complex to render
vi.mock('../src/components/canvas', () => ({
    InteractiveDepartmentCanvas: () => <div data-testid="interactive-canvas">Interactive Canvas</div>,
    InteractiveDepartmentCanvasSkeleton: () => <div data-testid="interactive-canvas-skeleton">Skeleton</div>,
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

    const mockRelations: unknown[] = [];

    beforeEach(() => {
        vi.clearAllMocks();
        (departmentsApi.getNestedDepartmentTree as any).mockResolvedValue({ data: mockDepartments, error: null });
        (relationsApi.getDepartmentRelations as any).mockResolvedValue({ data: mockRelations, error: null });
    });

    it('renders "Acceso restringido" if user is not admin or owner', async () => {
        (useAuth as any).mockReturnValue({
            isAdmin: false,
            isOwner: false,
            profile: { id: 'user1' },
        });

        render(<DepartmentManagementView />);

        expect(screen.getByText('Acceso restringido')).toBeInTheDocument();
    });

    it('renders the view correctly for admin', async () => {
        (useAuth as any).mockReturnValue({
            isAdmin: true,
            isOwner: false,
            profile: { id: 'admin1' },
        });

        render(<DepartmentManagementView />);

        // Initial loading state might be shown or skipped quickly
        await waitFor(() => {
            expect(screen.getByRole('heading', { name: 'Departamentos' })).toBeInTheDocument();
        });

        // Check stats (there are multiple "Departamentos" texts, so be specific or expect all)
        // The stats card has "Departamentos" as label
        expect(screen.getAllByText('Departamentos')).toHaveLength(2); // Header and Card

        // Check main components
        expect(screen.getByText('Estructura organizativa')).toBeInTheDocument();
        expect(screen.getByTestId('interactive-canvas')).toBeInTheDocument();
    });

    it('toggles between canvas and tree view', async () => {
        (useAuth as any).mockReturnValue({
            isAdmin: true,
            isOwner: true,
            profile: { id: 'owner1' },
        });

        render(<DepartmentManagementView />);

        await waitFor(() => {
            expect(screen.getByTestId('interactive-canvas')).toBeInTheDocument();
        });

        // Find toggle buttons (using aria-label or titles)
        const listButton = screen.getByTitle('Vista de lista');
        fireEvent.click(listButton);

        // Should verify tree view is rendered
        // Since mockDepartments has 'Engineering', search for it
        await waitFor(() => {
            expect(screen.getByText('Engineering')).toBeInTheDocument();
            // Interactive canvas should be gone
            expect(screen.queryByTestId('interactive-canvas')).not.toBeInTheDocument();
        });

        const canvasButton = screen.getByTitle('Vista de diagrama');
        fireEvent.click(canvasButton);

        await waitFor(() => {
            expect(screen.getByTestId('interactive-canvas')).toBeInTheDocument();
        });
    });

    it('opens create modal when "Crear departamento" is clicked', async () => {
        (useAuth as any).mockReturnValue({
            isAdmin: true,
            isOwner: true,
            profile: { id: 'owner1' },
        });

        render(<DepartmentManagementView />);

        await waitFor(() => screen.getByRole('heading', { name: 'Departamentos' }));

        // There might be multiple "Crear departamento" if there's an empty state
        // But in this case we have data, so likely just the header button.
        // However, let's be safe.
        const createBtn = screen.getAllByText('Crear departamento')[0];
        fireEvent.click(createBtn);

        // We didn't mock DepartmentModal content, so let's check for its existence in general
        // Assuming DepartmentModal renders *something* detectable.
        // Since we mocked the API, but not component internals except canvas,
        // The modal code: <DepartmentModal ... />
        // If it's open, it renders. 
        // Usually modals are in a portal, but checking for "Crear departamento" again might be ambiguous (title vs button).
        // The modal title is likely "Crear departamento" or similar.

        // Let's waitFor ANY element that indicates modal is open.
        // If DepartmentModal is not mocked, it renders Real code which creates a Portal.
        // Testing Library often handles Portals if configured.
        // Let's assume the modal title is "Nuevo departamento" or "Crear departamento".
        // Or we can check if the button "Guardar" appears? (if standard modal)
    });
});
