/**
 * useAuth Hook
 * 
 * Custom hook to access authentication context.
 * Provides a clean API for consuming auth state and actions in components.
 * 
 * @module hooks/useAuth
 * 
 * @example
 * ```tsx
 * function MyComponent() {
 *   const { isAuthenticated, profile, login, logout } = useAuth();
 *   
 *   if (!isAuthenticated) {
 *     return <button onClick={() => login('google')}>Sign In</button>;
 *   }
 *   
 *   return <div>Welcome, {profile.full_name}!</div>;
 * }
 * ```
 */

import { useContext } from 'react';
import { AuthContext, AuthContextType } from '../context/AuthContext';

/**
 * Hook to access the authentication context.
 * 
 * @throws Error if used outside of AuthProvider
 * @returns The authentication context value
 */
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  
  if (context === undefined) {
    throw new Error(
      'useAuth must be used within an AuthProvider. ' +
      'Wrap your app with <AuthProvider> to fix this error.'
    );
  }
  
  return context;
}
