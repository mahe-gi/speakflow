import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from '@/config/env';
import type { Database } from '@/types/database.types';
import { authStorage } from './auth-storage';

let supabaseInstance: SupabaseClient<Database> | null = null;
let isAppStateListenerRegistered = false;

/**
 * Accessor function initializing and returning the singleton Supabase client.
 * Fails clearly with a descriptive development error if called before environment variables are configured.
 */
export function getSupabaseClient(): SupabaseClient<Database> {
  if (supabaseInstance) {
    return supabaseInstance;
  }

  const config = getSupabaseConfig();

  supabaseInstance = createClient<Database>(config.url, config.anonKey, {
    auth: {
      storage: authStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });

  if (!isAppStateListenerRegistered) {
    isAppStateListenerRegistered = true;
    AppState.addEventListener('change', (state) => {
      if (!supabaseInstance) {
        return;
      }
      if (state === 'active') {
        supabaseInstance.auth.startAutoRefresh();
      } else {
        supabaseInstance.auth.stopAutoRefresh();
      }
    });
  }

  return supabaseInstance;
}

/**
 * Singleton Supabase client proxy.
 * Lazily initializes on first property access so importing this module never crashes
 * when health or foundation screens are rendered prior to environment setup.
 */
export const supabase: SupabaseClient<Database> = new Proxy({} as SupabaseClient<Database>, {
  get(_target, prop, receiver) {
    const client = getSupabaseClient();
    return Reflect.get(client, prop, receiver);
  },
});
