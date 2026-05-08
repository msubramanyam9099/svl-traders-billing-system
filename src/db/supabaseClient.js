import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Initialises the Supabase client using project credentials from .env.
 */
export const supabase = createClient(url, key);
