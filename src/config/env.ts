export const env = {
  APP_ENV: process.env.EXPO_PUBLIC_APP_ENV || 'development',
  SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL || '',
  SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
};

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/**
 * Validates and retrieves the required Supabase environment configuration.
 * Fails clearly with a descriptive development error if called when values are missing.
 *
 * Note: The anon key is a client-side public key intended to be safely bundled in mobile apps.
 * It is not a server secret, but it must always be paired with Row Level Security (RLS) policies.
 */
export function getSupabaseConfig(): SupabaseConfig {
  const url = env.SUPABASE_URL.trim();
  const anonKey = env.SUPABASE_ANON_KEY.trim();

  if (!url || !anonKey) {
    throw new Error(
      'Missing Supabase configuration: EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY must be defined in .env when initializing the Supabase client.',
    );
  }

  return {
    url,
    anonKey,
  };
}
