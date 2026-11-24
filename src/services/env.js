/* Backend configuration, read from the Vite environment (.env / Bolt "Environment variables").
   Without VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY the app runs in local mode:
   everything is stored in this browser's IndexedDB and the OpenAI key is typed in the settings. */
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
export const REMOTE = !!(SUPABASE_URL && SUPABASE_ANON_KEY);
