/**
 * useAuthGuard Hook
 *
 * Route protection hooks for authentication-based access control.
 *
 * @module hooks/useAuthGuard
 */

import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './useAuth';

/**
 * Guard for public routes that should redirect authenticated users.
 * Useful for login pages.
 */
export function usePublicOnlyGuard(redirectTo = '/dashboard') {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate(redirectTo, { replace: true });
    }
  }, [isLoading, isAuthenticated, navigate, redirectTo]);

  return {
    shouldRender: !isLoading && !isAuthenticated,
    isLoading,
    isAuthenticated,
  };
}
