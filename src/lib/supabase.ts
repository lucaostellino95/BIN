import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabasePublishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

export const supabase = supabaseUrl && supabasePublishableKey
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export const isSupabaseConfigured = supabase !== null;

export async function testSupabaseConnection(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!supabase) {
    return {
      ok: false,
      message: 'Configurazione Supabase non trovata. Controlla il file .env.',
    };
  }

  const { data, error } = await supabase
    .from('categories')
    .select('id')
    .limit(1);

  if (error) {
    return {
      ok: false,
      message: `Supabase risponde, ma la lettura del database non è riuscita: ${error.message}`,
    };
  }

  return {
    ok: true,
    message: `Collegamento riuscito! Lettura della tabella categorie completata (${data.length} record restituiti).`,
  };
}
