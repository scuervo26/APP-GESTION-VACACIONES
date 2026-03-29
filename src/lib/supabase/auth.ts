/**
 * Centralized Authentication Utilities
 * 
 * This module provides production-grade OAuth configuration, session management,
 * and authentication utilities for the Vacation Management App.
 * 
 * Features:
 * - OAuth provider configuration (Google)
 * - Token refresh utilities
 * - Session validation helpers
 * - Error code handling for OAuth flows
 * 
 * @module lib/supabase/auth
 */

import { AuthError, Session, Provider, AuthChangeEvent } from '@supabase/supabase-js';
import { supabase } from '../supabaseClient';
import { logger } from '../../logger';

// ============================================================================
// TYPES
// ============================================================================

/** Supported OAuth providers */
export type OAuthProvider = 'google';

/** OAuth provider display configuration (internal use) */
interface OAuthProviderConfig {
  id: Provider;
  name: string;
  icon: string;
  bgColor: string;
  textColor: string;
  hoverBgColor: string;
}

/** Authentication operation states */
export interface AuthLoadingState {
  login: boolean;
  logout: boolean;
  refresh: boolean;
  fetchProfile: boolean;
}

/** OAuth error codes with user-friendly messages */
export interface AuthErrorInfo {
  code: string;
  message: string;
  userMessage: string;
  recoverable: boolean;
}

/** Session validation result (internal use) */
interface SessionValidation {
  isValid: boolean;
  session: Session | null;
  needsRefresh: boolean;
  expiresAt: Date | null;
}

// ============================================================================
// CONSTANTS
// ============================================================================

/** OAuth provider configurations for UI rendering */
export const OAUTH_PROVIDERS: Record<OAuthProvider, OAuthProviderConfig> = {
  google: {
    id: 'google',
    name: 'Google',
    icon: 'https://www.svgrepo.com/show/475656/google-color.svg',
    bgColor: 'bg-primary',
    textColor: 'text-primary-foreground',
    hoverBgColor: 'hover:bg-primary/90',
  },
};

/** OAuth error code mappings for user-friendly messages */
const AUTH_ERROR_MESSAGES: Record<string, AuthErrorInfo> = {
  'access_denied': {
    code: 'access_denied',
    message: 'Access was denied by the OAuth provider',
    userMessage: 'Acceso denegado. Por favor, autoriza la aplicación para continuar.',
    recoverable: true,
  },
  'invalid_request': {
    code: 'invalid_request',
    message: 'Invalid OAuth request',
    userMessage: 'Error en la solicitud de autenticación. Por favor, inténtalo de nuevo.',
    recoverable: true,
  },
  'server_error': {
    code: 'server_error',
    message: 'OAuth server error',
    userMessage: 'Error del servidor de autenticación. Por favor, inténtalo más tarde.',
    recoverable: true,
  },
  'temporarily_unavailable': {
    code: 'temporarily_unavailable',
    message: 'OAuth server temporarily unavailable',
    userMessage: 'Servicio temporalmente no disponible. Por favor, inténtalo más tarde.',
    recoverable: true,
  },
  'network_error': {
    code: 'network_error',
    message: 'Network connectivity issue',
    userMessage: 'Error de conexión. Verifica tu conexión a internet.',
    recoverable: true,
  },
  'session_expired': {
    code: 'session_expired',
    message: 'Session has expired',
    userMessage: 'Tu sesión ha expirado. Por favor, inicia sesión nuevamente.',
    recoverable: true,
  },
  'user_not_provisioned': {
    code: 'user_not_provisioned',
    message: 'User exists in auth but not in employees table',
    userMessage: 'Tu cuenta está siendo configurada. Por favor, espera unos segundos e inténtalo de nuevo.',
    recoverable: true,
  },
  'unknown': {
    code: 'unknown',
    message: 'Unknown authentication error',
    userMessage: 'Error de autenticación desconocido. Por favor, contacta al administrador.',
    recoverable: false,
  },
};

/** Session refresh threshold in milliseconds (5 minutes before expiry) */
const SESSION_REFRESH_THRESHOLD_MS = 5 * 60 * 1000;

/** Maximum retry attempts for session refresh */
const MAX_REFRESH_RETRIES = 3;

// ============================================================================
// OAUTH UTILITIES
// ============================================================================

/**
 * Initiates OAuth sign-in with the specified provider.
 * 
 * @param provider - The OAuth provider to use ('google')
 * @param redirectTo - Optional custom redirect URL after authentication
 * @returns Promise that resolves when the OAuth flow is initiated
 * @throws AuthError if the OAuth flow fails to start
 * 
 * @example
 * ```typescript
 * try {
 *   await signInWithOAuth('google');
 *   // User will be redirected to Google
 * } catch (error) {
 *   logger.error('auth.oauth.start_failed', { error });
 * }
 * ```
 */
export async function signInWithOAuth(
  provider: OAuthProvider,
  redirectTo?: string
): Promise<void> {
  const providerConfig = OAUTH_PROVIDERS[provider];
  
  if (!providerConfig) {
    throw new Error(`Unsupported OAuth provider: ${provider}`);
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: providerConfig.id,
    options: {
      redirectTo: redirectTo || `${window.location.origin}`,
      // Request additional scopes for profile information
      scopes: 'openid email profile',
    },
  });

  if (error) {
    throw error;
  }
}

/**
 * Signs out the current user and clears the session.
 * 
 * @param scope - 'local' clears only this tab, 'global' clears all sessions
 * @returns Promise that resolves when sign-out is complete
 */
export async function signOut(scope: 'local' | 'global' = 'local'): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope });
  
  if (error) {
    throw error;
  }
}

// ============================================================================
// SESSION UTILITIES
// ============================================================================

/**
 * Retrieves the current session from Supabase Auth.
 * 
 * @returns Promise containing the current session or null
 */
export async function getSession(): Promise<Session | null> {
  const { data: { session }, error } = await supabase.auth.getSession();
  
  if (error) {
    logger.error('auth.session.get_failed', { error });
    return null;
  }
  
  return session;
}

/**
 * Validates the current session and checks if it needs refresh (internal use).
 *
 * @returns SessionValidation object with validity status and refresh needs
 */
async function validateSession(): Promise<SessionValidation> {
  const session = await getSession();
  
  if (!session) {
    return {
      isValid: false,
      session: null,
      needsRefresh: false,
      expiresAt: null,
    };
  }

  const expiresAt = session.expires_at 
    ? new Date(session.expires_at * 1000)
    : null;
  
  const now = new Date();
  const timeUntilExpiry = expiresAt 
    ? expiresAt.getTime() - now.getTime()
    : Infinity;
  
  const needsRefresh = timeUntilExpiry < SESSION_REFRESH_THRESHOLD_MS;
  const isValid = timeUntilExpiry > 0;

  return {
    isValid,
    session: isValid ? session : null,
    needsRefresh,
    expiresAt,
  };
}

/**
 * Refreshes the current session token.
 * 
 * @param retryCount - Current retry attempt (internal use)
 * @returns Promise containing the refreshed session or null
 */
export async function refreshSession(retryCount = 0): Promise<Session | null> {
  try {
    const { data: { session }, error } = await supabase.auth.refreshSession();
    
    if (error) {
      if (retryCount < MAX_REFRESH_RETRIES) {
        // Exponential backoff: 1s, 2s, 4s
        const delay = Math.pow(2, retryCount) * 1000;
        await new Promise(resolve => setTimeout(resolve, delay));
        return refreshSession(retryCount + 1);
      }
      throw error;
    }
    
    return session;
  } catch (error) {
    logger.error('auth.session.refresh_failed', { error });
    return null;
  }
}

/**
 * Sets up automatic session refresh before token expiry.
 * 
 * @param onRefresh - Callback when session is refreshed
 * @param onError - Callback when refresh fails
 * @returns Cleanup function to cancel the scheduled refresh
 */
export function setupAutoRefresh(
  onRefresh?: (session: Session) => void,
  onError?: (error: Error) => void
): () => void {
  let timeoutId: NodeJS.Timeout | null = null;

  const scheduleRefresh = async () => {
    const validation = await validateSession();
    
    if (!validation.isValid || !validation.expiresAt) {
      return;
    }

    // Schedule refresh 5 minutes before expiry
    const refreshTime = validation.expiresAt.getTime() - SESSION_REFRESH_THRESHOLD_MS;
    const delay = Math.max(0, refreshTime - Date.now());

    timeoutId = setTimeout(async () => {
      try {
        const newSession = await refreshSession();
        if (newSession) {
          onRefresh?.(newSession);
          scheduleRefresh(); // Schedule next refresh
        } else {
          onError?.(new Error('Session refresh returned null'));
        }
      } catch (error) {
        onError?.(error instanceof Error ? error : new Error('Unknown refresh error'));
      }
    }, delay);
  };

  // Start the refresh cycle
  scheduleRefresh();

  // Return cleanup function
  return () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  };
}

// ============================================================================
// ERROR HANDLING
// ============================================================================

/**
 * Parses an OAuth/Auth error into a user-friendly format.
 * 
 * @param error - The error from Supabase Auth
 * @returns Structured error information with user-friendly message
 */
export function parseAuthError(error: AuthError | Error | unknown): AuthErrorInfo {
  if (!error) {
    return AUTH_ERROR_MESSAGES.unknown;
  }

  // Handle AuthError from Supabase
  if (error instanceof AuthError || (typeof error === 'object' && error !== null && '__isAuthError' in error)) {
    const authError = error as AuthError;
    const code = authError.code || authError.message?.toLowerCase().replace(/\s+/g, '_') || 'unknown';
    
    // Check for known error codes
    if (AUTH_ERROR_MESSAGES[code]) {
      return AUTH_ERROR_MESSAGES[code];
    }

    // Handle specific error messages
    if (authError.message?.includes('network')) {
      return AUTH_ERROR_MESSAGES.network_error;
    }
    if (authError.message?.includes('expired')) {
      return AUTH_ERROR_MESSAGES.session_expired;
    }

    return {
      code,
      message: authError.message,
      userMessage: authError.message || AUTH_ERROR_MESSAGES.unknown.userMessage,
      recoverable: true,
    };
  }

  // Handle standard Error
  if (error instanceof Error) {
    if (error.message.includes('not provisioned') || error.message.includes('no profile')) {
      return AUTH_ERROR_MESSAGES.user_not_provisioned;
    }
    
    return {
      code: 'error',
      message: error.message,
      userMessage: error.message,
      recoverable: true,
    };
  }

  // Handle string errors
  if (typeof error === 'string') {
    return {
      code: 'string_error',
      message: error,
      userMessage: error,
      recoverable: true,
    };
  }

  return AUTH_ERROR_MESSAGES.unknown;
}

/**
 * Extracts OAuth error from URL parameters (after redirect).
 * 
 * @returns Error info if present in URL, null otherwise
 */
export function getOAuthErrorFromUrl(): AuthErrorInfo | null {
  const params = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.substring(1));
  
  const errorCode = params.get('error') || hashParams.get('error');
  const errorDescription = params.get('error_description') || hashParams.get('error_description');
  
  if (!errorCode) {
    return null;
  }

  const errorInfo = AUTH_ERROR_MESSAGES[errorCode] || {
    code: errorCode,
    message: errorDescription || 'OAuth error',
    userMessage: errorDescription || 'Error de autenticación. Por favor, inténtalo de nuevo.',
    recoverable: true,
  };

  return errorInfo;
}

/**
 * Clears OAuth error parameters from the URL.
 */
export function clearOAuthErrorFromUrl(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete('error');
  url.searchParams.delete('error_description');
  window.history.replaceState({}, '', url.toString());
}

// ============================================================================
// AUTH STATE UTILITIES
// ============================================================================

/**
 * Checks if the current auth event indicates a successful sign-in.
 */
export function isSignInEvent(event: AuthChangeEvent): boolean {
  return event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED';
}

/**
 * Checks if the current auth event indicates a sign-out.
 */
export function isSignOutEvent(event: AuthChangeEvent): boolean {
  return event === 'SIGNED_OUT';
}

// ============================================================================
// OAUTH SETUP INSTRUCTIONS (for documentation)
// ============================================================================

/**
 * GOOGLE OAUTH SETUP:
 * 
 * 1. Go to Google Cloud Console: https://console.cloud.google.com/
 * 2. Create a new project or select existing one
 * 3. Go to "APIs & Services" > "OAuth consent screen"
 *    - Choose "External" user type
 *    - Fill in app name, user support email, developer contact
 *    - Add scopes: email, profile, openid
 * 4. Go to "APIs & Services" > "Credentials"
 *    - Click "Create Credentials" > "OAuth 2.0 Client IDs"
 *    - Application type: Web application
 *    - Add authorized redirect URIs:
 *      - For local dev: http://localhost:54321/auth/v1/callback
 *      - For production: https://YOUR_PROJECT.supabase.co/auth/v1/callback
 * 5. Copy Client ID and Client Secret
 * 6. In Supabase Dashboard:
 *    - Go to Authentication > Providers > Google
 *    - Enable Google provider
 *    - Paste Client ID and Client Secret
 * 7. Set environment variables in production:
 *    - SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID
 *    - SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET
 * 
 */
