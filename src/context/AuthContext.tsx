/**
 * Authentication Context
 *
 * Production-grade authentication context providing:
 * - OAuth sign-in/sign-out with multiple providers
 * - Automatic session refresh before token expiry
 * - Per-operation loading states (login, logout, refresh, profile fetch)
 * - Proper error handling with user-friendly messages
 * - Employee profile hydration from database
 *
 * @module context/AuthContext
 */

import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import type React from 'react';
import {
  createContext,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  type AuthErrorInfo,
  type AuthLoadingState,
  signOut as authSignOut,
  clearOAuthErrorFromUrl,
  getOAuthErrorFromUrl,
  getSession,
  isSignInEvent,
  isSignOutEvent,
  type OAuthProvider,
  parseAuthError,
  refreshSession,
  setupAutoRefresh,
  signInWithOAuth,
} from '../lib/supabase/auth';
import { supabase } from '../lib/supabaseClient';
import { logger } from '../logger';
import type { Employee, Organization, Role, VacationBalance } from '../types';

// ============================================================================
// TYPES
// ============================================================================

/** Authentication context value exposed to consumers */
export interface AuthContextType {
  // State
  session: Session | null;
  profile: Employee | null;
  isAuthenticated: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  isManager: boolean;
  isEmployee: boolean;
  canInvite: boolean;
  needsOnboarding: boolean;
  organization: Organization | null;

  // Loading states (granular)
  isLoading: boolean;
  loadingState: AuthLoadingState;

  // Error state
  error: AuthErrorInfo | null;

  // Actions
  login: (provider?: OAuthProvider) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearError: () => void;
}

/** Internal state for the auth provider */
interface AuthState {
  session: Session | null;
  profile: Employee | null;
  loadingState: AuthLoadingState;
  error: AuthErrorInfo | null;
  initialized: boolean;
}

// ============================================================================
// INITIAL STATE
// ============================================================================

const initialLoadingState: AuthLoadingState = {
  login: false,
  logout: false,
  refresh: false,
  fetchProfile: false,
};

const initialState: AuthState = {
  session: null,
  profile: null,
  loadingState: { ...initialLoadingState },
  error: null,
  initialized: false,
};

// ============================================================================
// CONTEXT
// ============================================================================

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

// ============================================================================
// PROVIDER
// ============================================================================

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AuthState>(initialState);
  const autoRefreshCleanupRef = useRef<(() => void) | null>(null);
  const profileFetchAbortRef = useRef<AbortController | null>(null);

  // Helper to update loading state
  const setLoadingState = useCallback((key: keyof AuthLoadingState, value: boolean) => {
    setState((prev) => ({
      ...prev,
      loadingState: { ...prev.loadingState, [key]: value },
    }));
  }, []);

  // Helper to set error
  const setError = useCallback((error: AuthErrorInfo | null) => {
    setState((prev) => ({ ...prev, error }));
  }, []);

  /**
   * Fetches the employee profile from the database.
   * Includes department and current year vacation balance.
   */
  const fetchProfile = useCallback(
    async (authUserId: string): Promise<Employee | null> => {
      // Cancel any in-flight profile fetch
      if (profileFetchAbortRef.current) {
        profileFetchAbortRef.current.abort();
      }
      profileFetchAbortRef.current = new AbortController();

      setLoadingState('fetchProfile', true);
      setError(null);

      try {
        const { data, error } = await supabase
          .from('employees')
          .select(`
          *,
          department:departments(*),
          balances:vacation_balances(*),
          organization:organizations(*)
        `)
          .eq('user_id', authUserId)
          .eq('is_active', true)
          .maybeSingle();

        if (error) {
          logger.error('auth.profile.fetch_failed', { error });
          setError(parseAuthError(error));
          return null;
        }

        if (!data) {
          return null;
        }

        // Extract current year's vacation balance
        const currentYear = new Date().getFullYear();
        const balances = (data.balances as VacationBalance[] | null) ?? [];
        const currentBalance = balances.find((b) => b.year === currentYear);

        const employee: Employee = {
          ...data,
          balance: currentBalance || null,
        };

        return employee;
      } catch (err: unknown) {
        logger.error('auth.profile.fetch_failed', { error: err });
        setError(parseAuthError(err));
        return null;
      } finally {
        setLoadingState('fetchProfile', false);
      }
    },
    [setLoadingState, setError]
  );

  /**
   * Handles authentication state changes from Supabase.
   */
  const handleAuthChange = useCallback(
    async (event: AuthChangeEvent, session: Session | null) => {
      logger.info('auth.state.changed', { event });

      if (isSignInEvent(event) && session) {
        // User signed in or token refreshed
        setState((prev) => ({ ...prev, session }));

        const profile = await fetchProfile(session.user.id);
        setState((prev) => ({
          ...prev,
          profile,
          initialized: true,
        }));

        // Set up auto-refresh for the new session
        if (autoRefreshCleanupRef.current) {
          autoRefreshCleanupRef.current();
        }
        autoRefreshCleanupRef.current = setupAutoRefresh(
          (newSession) => {
            logger.info('auth.session.auto_refreshed');
            setState((prev) => ({ ...prev, session: newSession }));
          },
          (error) => {
            logger.error('auth.session.auto_refresh_failed', { error });
            setError(parseAuthError(error));
          }
        );
      } else if (isSignOutEvent(event)) {
        // User signed out
        setState((prev) => ({
          ...prev,
          session: null,
          profile: null,
          error: null,
          initialized: true,
        }));

        // Clean up auto-refresh
        if (autoRefreshCleanupRef.current) {
          autoRefreshCleanupRef.current();
          autoRefreshCleanupRef.current = null;
        }
      }
    },
    [fetchProfile, setError]
  );

  /**
   * Initialize auth state on mount.
   */
  useEffect(() => {
    let mounted = true;
    const correlationId = Math.random().toString(36).substring(7); // Correlation ID for logs

    // Helper: Timeout wrapper for promises
    const withTimeout = <T,>(promise: Promise<T>, ms: number, opName: string): Promise<T> => {
      let timeoutId: NodeJS.Timeout;
      const timeoutPromise = new Promise<T>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(
            new Error(`[Auth:${correlationId}] Operation '${opName}' timed out after ${ms}ms`)
          );
        }, ms);
      });

      return Promise.race([
        promise.then((res) => {
          clearTimeout(timeoutId);
          return res;
        }),
        timeoutPromise,
      ]);
    };

    // Safety timeout: force initialization after 5 seconds to prevent infinite loading
    const safetyTimeout = setTimeout(() => {
      if (mounted) {
        setState((prev) => {
          if (!prev.initialized) {
            logger.warn('auth.init.timeout', {
              id: correlationId,
              hasSession: !!prev.session,
              hasProfile: !!prev.profile,
            });

            // Create a non-breaking error to inform the user
            const timeoutError: AuthErrorInfo = {
              code: 'timeout',
              message: 'Authentication initialization timed out',
              userMessage:
                'La conexión está tardando más de lo esperado. Por favor, recarga la página si persiste.',
              recoverable: true,
            };

            // CRITICAL FIX: Reset ALL loading states
            return {
              ...prev,
              initialized: true,
              loadingState: {
                login: false,
                logout: false,
                refresh: false,
                fetchProfile: false,
              },
              error: prev.error || timeoutError,
            };
          }
          return prev;
        });
      }
    }, 5000);

    const initializeAuth = async () => {
      logger.info('auth.init.start', { id: correlationId });

      // Check for OAuth errors in URL (from redirect)
      const urlError = getOAuthErrorFromUrl();
      if (urlError) {
        logger.error('auth.oauth.error_in_url', { id: correlationId, code: urlError.code });
        setError(urlError);
        clearOAuthErrorFromUrl();
      }

      // Get initial session
      let session: Session | null = null;
      try {
        logger.debug('auth.session.check_start', { id: correlationId });
        // Wrap getSession with a 5s timeout
        session = await withTimeout(getSession(), 5000, 'getSession');
        logger.info('auth.session.check_complete', {
          id: correlationId,
          hasSession: Boolean(session),
        });
      } catch (err: unknown) {
        logger.error('auth.session.check_failed', { id: correlationId, error: err });
        const errorInfo = parseAuthError(
          err instanceof Error ? err : new Error('Failed to load session')
        );
        setError(errorInfo);
        if (mounted) {
          // If session check fails, we are initialized (as unauthenticated)
          setState((prev) => ({
            ...prev,
            initialized: true,
            loadingState: { ...prev.loadingState, fetchProfile: false },
          }));
        }
        return;
      }

      if (!mounted) return;

      if (session) {
        setState((prev) => ({ ...prev, session }));
        logger.debug('auth.profile.fetch_start', { id: correlationId });

        try {
          // Wrap fetchProfile with a 10s timeout
          const profile = await withTimeout(fetchProfile(session.user.id), 10000, 'fetchProfile');

          if (!mounted) return;

          setState((prev) => ({
            ...prev,
            profile,
            initialized: true,
            loadingState: { ...prev.loadingState, fetchProfile: false }, // ensure this is cleared
          }));
          logger.info('auth.init.complete', { id: correlationId, authenticated: true });

          // Set up auto-refresh
          autoRefreshCleanupRef.current = setupAutoRefresh(
            (newSession) => {
              if (mounted) {
                logger.info('auth.session.auto_refreshed', { id: correlationId });
                setState((prev) => ({ ...prev, session: newSession }));
              }
            },
            (error) => {
              logger.error('auth.session.auto_refresh_failed', { id: correlationId, error });
              if (mounted) {
                setError(parseAuthError(error));
              }
            }
          );
        } catch (profileErr) {
          logger.error('auth.profile.fetch_failed', { id: correlationId, error: profileErr });
          // Even if profile fetch fails, we mark initialized so UI shows error
          if (mounted) {
            setError(parseAuthError(profileErr));
            setState((prev) => ({
              ...prev,
              initialized: true,
              loadingState: { ...prev.loadingState, fetchProfile: false },
            }));
          }
        }
      } else {
        logger.info('auth.init.complete', { id: correlationId, authenticated: false });
        // Explicitly clear loading states
        setState((prev) => ({
          ...prev,
          initialized: true,
          loadingState: {
            login: false,
            logout: false,
            refresh: false,
            fetchProfile: false,
          },
        }));
      }
    };

    initializeAuth();

    // Subscribe to auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      logger.debug('auth.state.change_event', { id: correlationId, event });
      handleAuthChange(event, session);
    });

    return () => {
      mounted = false;
      clearTimeout(safetyTimeout);
      subscription.unsubscribe();

      if (autoRefreshCleanupRef.current) {
        autoRefreshCleanupRef.current();
      }
      if (profileFetchAbortRef.current) {
        profileFetchAbortRef.current.abort();
      }
    };
  }, [handleAuthChange, fetchProfile, setError]);

  // ============================================================================
  // ACTIONS
  // ============================================================================

  /**
   * Initiates OAuth login with the specified provider.
   */
  const login = useCallback(
    async (provider: OAuthProvider = 'google') => {
      setLoadingState('login', true);
      setError(null);

      try {
        await signInWithOAuth(provider);
        // Note: The actual session update will come through onAuthStateChange
        // after the OAuth redirect completes
      } catch (err: unknown) {
        logger.error('auth.login_failed', { error: err });
        setError(parseAuthError(err));
        setLoadingState('login', false);
      }
    },
    [setLoadingState, setError]
  );

  /**
   * Signs out the current user.
   */
  const logout = useCallback(async () => {
    setLoadingState('logout', true);
    setError(null);

    try {
      await authSignOut('global');

      setState((prev) => ({
        ...prev,
        session: null,
        profile: null,
        loadingState: { ...prev.loadingState, logout: false },
      }));
    } catch (err: unknown) {
      logger.error('auth.logout_failed', { error: err });
      setError(parseAuthError(err));
      setLoadingState('logout', false);
    }
  }, [setLoadingState, setError]);

  /**
   * Manually refreshes the user profile from the database.
   * Useful after profile updates or provisioning.
   */
  const refreshProfile = useCallback(async () => {
    if (!state.session) {
      logger.warn('auth.profile.refresh_skipped', { reason: 'no_session' });
      return;
    }

    setLoadingState('refresh', true);

    try {
      // Also refresh the session token
      const newSession = await refreshSession();

      if (newSession) {
        const profile = await fetchProfile(newSession.user.id);
        setState((prev) => ({
          ...prev,
          session: newSession,
          profile,
        }));
      }
    } catch (err: unknown) {
      logger.error('auth.profile.refresh_failed', { error: err });
      setError(parseAuthError(err));
    } finally {
      setLoadingState('refresh', false);
    }
  }, [state.session, fetchProfile, setLoadingState, setError]);

  /**
   * Clears the current error state.
   */
  const clearError = useCallback(() => {
    setError(null);
  }, [setError]);

  // ============================================================================
  // COMPUTED VALUES
  // ============================================================================

  const contextValue = useMemo<AuthContextType>(() => {
    const { session, profile, loadingState, error, initialized } = state;

    // Overall loading: either not initialized or any operation in progress
    const isLoading =
      !initialized ||
      loadingState.login ||
      loadingState.logout ||
      loadingState.refresh ||
      loadingState.fetchProfile;

    // Must have both session AND profile to be considered authenticated
    const isAuthenticated = !!session && !!profile && profile.is_active;

    // Role checks
    const role: Role | null = profile?.role || null;
    const isOwner = role === 'owner';
    const isAdmin = role === 'admin' || isOwner;
    const isManager = role === 'manager' || isAdmin;
    const isEmployee = role === 'employee';
    const canInvite = !!profile && isManager;
    const needsOnboarding = !!session && !profile;
    const organization = profile?.organization ?? null;

    return {
      session,
      profile,
      isAuthenticated,
      isOwner,
      isAdmin,
      isManager,
      isEmployee,
      canInvite,
      needsOnboarding,
      organization,
      isLoading,
      loadingState,
      error,
      login,
      logout,
      refreshProfile,
      clearError,
    };
  }, [state, login, logout, refreshProfile, clearError]);

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
};

// ============================================================================
// EXPORTS
// ============================================================================

export type { AuthErrorInfo, AuthLoadingState, OAuthProvider };
