import { createClient } from '@supabase/supabase-js';
import { isPublishableKey } from './validation.js';

const url = import.meta.env.VITE_SUPABASE_URL || 'https://ktrywlfeqerkmvnuhsxt.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';

export const demoMode = import.meta.env.VITE_DEMO_MODE !== 'false';

export const configurationError = demoMode ? '' : !key
  ? 'Member registration is not open yet. The administrator still needs to connect Supabase.'
  : !isPublishableKey(key)
    ? 'The website configuration is invalid. Only a Supabase publishable or legacy anon key may be used.'
    : '';

export const supabase = demoMode || configurationError ? null : createClient(url, key, {
  auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true },
});
