import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useContext } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../src/components/ui/toast';
import { AuthContext } from '../src/context/AuthContext';
import { RequestContext, RequestProvider } from '../src/context/RequestContext';
import type { VacationRequest } from '../src/types';

const { refreshMock, createRequestMock, approveRequestMock, cancelRequestMock } = vi.hoisted(
  () => ({
    refreshMock: vi.fn(),
    createRequestMock: vi.fn(async () => ({ error: null })),
    approveRequestMock: vi.fn(async () => ({ error: null })),
    cancelRequestMock: vi.fn(async () => ({ error: null })),
  })
);

vi.mock('../src/hooks/useRealtimeRequests', () => ({
  useRealtimeRequests: () => ({
    requests: [
      {
        id: 'req-1',
        employee_id: 'emp-1',
        start_date: '2025-02-10',
        end_date: '2025-02-12',
        days_count: 3,
        type: 'paid',
        status: 'pending',
        reason: null,
        created_at: '2025-02-01',
        updated_at: '2025-02-01',
      },
      {
        id: 'req-2',
        employee_id: 'emp-2',
        start_date: '2025-03-01',
        end_date: '2025-03-05',
        days_count: 5,
        type: 'paid',
        status: 'pending',
        reason: null,
        created_at: '2025-02-02',
        updated_at: '2025-02-02',
      },
    ] as VacationRequest[],
    isLoading: false,
    error: null,
    refresh: refreshMock,
    isConnected: true,
  }),
}));

vi.mock('../src/lib/api/requests', () => ({
  createRequest: createRequestMock,
  approveRequest: approveRequestMock,
  cancelRequest: cancelRequestMock,
}));

const RequestConsumer = () => {
  const context = useContext(RequestContext);
  if (!context) return null;
  const { userRequests, pendingApprovals, addRequest } = context;

  return (
    <div>
      <span data-testid="user-count">{userRequests.length}</span>
      <span data-testid="pending-count">{pendingApprovals.length}</span>
      <button onClick={() => addRequest('2025-02-10', '2025-02-12', 'paid', '')}>Add</button>
    </div>
  );
};

describe('RequestContext', () => {
  it('filters user requests and pending approvals', () => {
    render(
      <ToastProvider>
        <AuthContext.Provider
          value={{
            session: null,
            profile: {
              id: 'emp-1',
              user_id: null,
              email: 'user@example.com',
              full_name: 'User One',
              role: 'employee',
              department_id: null,
              manager_employee_id: null,
              organization_id: 'org-1',
              can_invite: false,
              hire_date: '2024-01-01',
              is_active: true,
              created_at: '2024-01-01',
              updated_at: '2024-01-01',
            },
            isAuthenticated: true,
            isOwner: false,
            isAdmin: false,
            isManager: false,
            isEmployee: true,
            canInvite: false,
            needsOnboarding: false,
            organization: null,
            isLoading: false,
            loadingState: {
              login: false,
              logout: false,
              refresh: false,
              fetchProfile: false,
            },
            error: null,
            login: vi.fn(),
            logout: vi.fn(),
            refreshProfile: vi.fn(),
            clearError: vi.fn(),
          }}
        >
          <RequestProvider>
            <RequestConsumer />
          </RequestProvider>
        </AuthContext.Provider>
      </ToastProvider>
    );

    expect(screen.getByTestId('user-count')).toHaveTextContent('1');
    expect(screen.getByTestId('pending-count')).toHaveTextContent('1');
  });

  it('calls createRequest and refresh', async () => {
    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthContext.Provider
          value={{
            session: null,
            profile: {
              id: 'emp-1',
              user_id: null,
              email: 'user@example.com',
              full_name: 'User One',
              role: 'employee',
              department_id: null,
              manager_employee_id: null,
              organization_id: 'org-1',
              can_invite: false,
              hire_date: '2024-01-01',
              is_active: true,
              created_at: '2024-01-01',
              updated_at: '2024-01-01',
            },
            isAuthenticated: true,
            isOwner: false,
            isAdmin: false,
            isManager: false,
            isEmployee: true,
            canInvite: false,
            needsOnboarding: false,
            organization: null,
            isLoading: false,
            loadingState: {
              login: false,
              logout: false,
              refresh: false,
              fetchProfile: false,
            },
            error: null,
            login: vi.fn(),
            logout: vi.fn(),
            refreshProfile: vi.fn(),
            clearError: vi.fn(),
          }}
        >
          <RequestProvider>
            <RequestConsumer />
          </RequestProvider>
        </AuthContext.Provider>
      </ToastProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(createRequestMock).toHaveBeenCalledWith({
      organization_id: 'org-1',
      employee_id: 'emp-1',
      start_date: '2025-02-10',
      end_date: '2025-02-12',
      type: 'paid',
      reason: '',
    });
    expect(refreshMock).toHaveBeenCalledWith(false);
  });
});
