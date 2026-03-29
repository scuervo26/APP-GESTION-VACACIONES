/**
 * Main Application Component
 * 
 * Handles routing and authentication-based view rendering.
 * Uses the enhanced authentication hooks for cleaner code.
 * 
 * @module App
 */

import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';
import { RequestProvider } from './context/RequestContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import Layout from './views/Layout';
import LoginPage from './views/LoginPage';
import OnboardingView from './views/OnboardingView';
import OrganizationSettingsView from './views/OrganizationSettingsView';
import EmployeeDashboard from './views/EmployeeDashboard';
import ApproverDashboard from './views/ApproverDashboard';
import TeamCalendarView from './views/TeamCalendarView';
import EmployeeManagementView from './views/EmployeeManagementView';
import DepartmentManagementView from './views/DepartmentManagementView';
import AuditLogView from './views/AuditLogView';

// ============================================================================
// COMPONENTS
// ============================================================================

/**
 * Full-screen loading indicator
 */
const FullScreenLoader: React.FC<{ message: string }> = ({ message }) => (
  <div className="flex items-center justify-center h-screen bg-background text-foreground">
    <div className="text-center">
      <div className="relative">
        <div className="animate-spin rounded-full h-16 w-16 border-4 border-border-subtle border-t-accent mx-auto" />
      </div>
      <p className="mt-6 text-[12px] font-sans uppercase tracking-[0.2em] text-foreground/70">
        {message}
      </p>
    </div>
  </div>
);

/**
 * Protected route wrapper that redirects unauthenticated users
 */
const ProtectedRoutes: React.FC = () => {
  const { isManager, isAdmin, isEmployee, isOwner } = useAuth();
  
  const canManage = isManager || isAdmin;
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        {/* Employee-only routes */}
        {isEmployee && !canManage && (
          <>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<EmployeeDashboard />} />
            <Route path="calendar" element={<TeamCalendarView />} />
          </>
        )}
        
        {/* Manager/Admin routes */}
        {canManage && (
          <>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<ApproverDashboard />} />
            <Route path="calendar" element={<TeamCalendarView />} />
            <Route path="employees" element={<EmployeeManagementView />} />
            <Route path="departments" element={<DepartmentManagementView />} />
            {(isAdmin || isOwner) && (
              <Route path="audit-logs" element={<AuditLogView />} />
            )}
            {isOwner && (
              <Route path="organization" element={<OrganizationSettingsView />} />
            )}
          </>
        )}
        
        {/* Fallback route */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
};

// ============================================================================
// MAIN APP
// ============================================================================

const App: React.FC = () => {
  const { isAuthenticated, isLoading, error, profile, session, needsOnboarding } = useAuth();

  // Show loading while initializing auth
  if (isLoading) {
    return <FullScreenLoader message="Autenticando..." />;
  }

  if (needsOnboarding && session) {
    return (
      <HashRouter>
        <Routes>
          <Route path="*" element={<OnboardingView />} />
        </Routes>
      </HashRouter>
    );
  }

  // Show login page for unauthenticated users or when there's an auth error
  if (!isAuthenticated || !profile || error) {
    return (
      <HashRouter>
        <Routes>
          <Route path="*" element={<LoginPage />} />
        </Routes>
      </HashRouter>
    );
  }

  // Authenticated user - render protected routes
  return (
    <HashRouter>
      <ErrorBoundary scope="app">
        <RequestProvider>
          <ProtectedRoutes />
        </RequestProvider>
      </ErrorBoundary>
    </HashRouter>
  );
};

export default App;
