import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
        'Missing Supabase Environment Variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY). Check .env.local'
    );
}

export const supabase = createClient(
    supabaseUrl as string,
    supabaseAnonKey as string,
    {
        auth: {
            // Persist session to localStorage so user stays logged in
            persistSession: true,
            // Automatically refresh token before it expires
            autoRefreshToken: true,
            // Detect OAuth callback tokens in URL after redirect
            detectSessionInUrl: true,
            // Use localStorage for session storage (works on mobile browsers)
            storage: typeof window !== 'undefined' ? window.localStorage : undefined,
            // Keep session alive across browser tabs
            storageKey: 'vacation-app-auth',
            // Flow type for OAuth - use PKCE for better security
            flowType: 'pkce',
        }
    }
);
