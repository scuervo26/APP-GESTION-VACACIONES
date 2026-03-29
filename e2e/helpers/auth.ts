import { createClient, type Session } from '@supabase/supabase-js';
import type { Page } from '@playwright/test';

const supabaseUrl = process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321';
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || '';

if (!supabaseAnonKey) {
  throw new Error('Missing VITE_SUPABASE_ANON_KEY for Playwright tests.');
}

const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

type AuthCredentials = {
  email: string;
  password: string;
  createIfMissing?: boolean;
};

export async function getSessionForUser({
  email,
  password,
  createIfMissing = false,
}: AuthCredentials): Promise<Session> {
  const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (!signInError && signInData.session) {
    return signInData.session;
  }

  if (!createIfMissing) {
    throw new Error(signInError?.message || 'Failed to sign in for E2E tests.');
  }

  const { error: signUpError } = await supabase.auth.signUp({ email, password });
  if (signUpError && !signUpError.message.toLowerCase().includes('already')) {
    throw new Error(signUpError.message);
  }

  const { data: retryData, error: retryError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (retryError || !retryData.session) {
    throw new Error(retryError?.message || 'Failed to sign in after sign up.');
  }

  return retryData.session;
}

export async function loginWithSession(page: Page, session: Session) {
  const storageKey = getStorageKey(supabaseUrl);
  await page.addInitScript(
    ({ storageKey, session }) => {
      window.localStorage.setItem(storageKey, JSON.stringify(session));
    },
    { storageKey, session }
  );
}

export async function loginAs(page: Page, creds: AuthCredentials) {
  const session = await getSessionForUser(creds);
  await loginWithSession(page, session);
}

export function uniqueEmail(prefix = 'e2e.user') {
  return `${prefix}.${Date.now()}@company.com`;
}

export function extractInviteToken(link: string): string {
  // First, try to extract from URL query params (standard URLs)
  try {
    const url = new URL(link);
    const tokenFromQuery = url.searchParams.get('invite');
    if (tokenFromQuery) {
      return tokenFromQuery;
    }
    // For hash-based routing (e.g., /#/onboarding?invite=TOKEN),
    // the invite param is inside the hash fragment
    if (url.hash.includes('invite=')) {
      const hashParts = url.hash.split('invite=');
      const token = hashParts[1]?.split('&')[0]; // Handle additional params
      if (token) {
        return token;
      }
    }
  } catch {
    // Not a valid URL, fall through to string parsing
  }

  // Fallback: simple string parsing for any format
  if (link.includes('invite=')) {
    const parts = link.split('invite=');
    const token = parts[1]?.split('&')[0]; // Handle additional params
    if (token) {
      return token;
    }
  }

  // Return as-is if it looks like a raw token (64-char hex)
  return link;
}

function getStorageKey(url: string) {
  const hostname = new URL(url).hostname;
  const projectRef = hostname.split('.')[0] || hostname;
  return `sb-${projectRef}-auth-token`;
}
