import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../src/context/AuthContext';
import { useAuth } from '../src/hooks/useAuth';

vi.mock('../src/lib/supabaseClient', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    })),
  },
}));

vi.mock('../src/lib/supabase/auth', () => ({
  OAuthProvider: 'google',
  OAUTH_PROVIDERS: {
    google: {
      id: 'google',
      name: 'Google',
      icon: '',
      bgColor: '',
      textColor: '',
      hoverBgColor: '',
    },
  },
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
  getSession: vi.fn().mockResolvedValue(null),
  refreshSession: vi.fn(),
  parseAuthError: vi.fn((error: Error) => ({
    code: 'unknown',
    message: error.message,
    userMessage: 'Error',
    recoverable: true,
  })),
  getOAuthErrorFromUrl: vi.fn(() => null),
  clearOAuthErrorFromUrl: vi.fn(),
  setupAutoRefresh: vi.fn(() => () => {}),
  isSignInEvent: vi.fn(() => false),
  isSignOutEvent: vi.fn(() => false),
  provisionEmployee: vi.fn(),
}));

const AuthConsumer = () => {
  const { isAuthenticated } = useAuth();
  return <div>{isAuthenticated ? 'yes' : 'no'}</div>;
};

describe('AuthContext', () => {
  it('renders unauthenticated state by default', async () => {
    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    expect(await screen.findByText('no')).toBeInTheDocument();
  });
});
