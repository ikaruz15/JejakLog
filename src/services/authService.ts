import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { requireSupabase, supabase } from '../lib/supabase';
import type { UserProfile } from '../types';

export interface LoginCredentials {
  identifier: string; // email or username
  password: string;
}

export async function getActiveSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    return null;
  }
  return data.session;
}

export function subscribeToAuthChanges(
  callback: (event: AuthChangeEvent, session: Session | null) => void
): () => void {
  if (!supabase) {
    return () => {};
  }
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => {
    callback(event, session);
  });
  return () => {
    subscription.unsubscribe();
  };
}

/**
 * Resolves an email from either a direct email address or a username lookup
 * via the safe SECURITY DEFINER RPC `resolve_login_email` in Supabase.
 */
async function resolveEmailForLogin(identifier: string): Promise<string> {
  const cleaned = identifier.trim();
  if (!cleaned) {
    throw new Error('Masukkan email atau username Anda.');
  }

  if (cleaned.includes('@')) {
    return cleaned.toLowerCase();
  }

  const client = requireSupabase();
  const { data, error } = await client.rpc('resolve_login_email', {
    p_username: cleaned.toLowerCase(),
  });

  if (error) {
    throw new Error(
      'Login dengan username memerlukan fungsi RPC resolve_login_email di Supabase (lihat supabase_schema.sql). Gunakan email untuk sementara.'
    );
  }

  if (!data || typeof data !== 'string') {
    throw new Error('Username tidak ditemukan. Periksa kembali atau login menggunakan email.');
  }

  return data.toLowerCase();
}

export async function signInWithIdentifier(
  credentials: LoginCredentials
): Promise<{ session: Session; profile: UserProfile }> {
  const client = requireSupabase();
  const password = credentials.password;
  if (!password) {
    throw new Error('Password wajib diisi.');
  }

  const email = await resolveEmailForLogin(credentials.identifier);

  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.session || !data.user) {
    throw new Error('Email/username atau password tidak sesuai.');
  }

  const profile = await fetchOrBuildProfile(data.user.id, data.user.email ?? email);
  return { session: data.session, profile };
}

export async function signOutUser(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error('Gagal keluar dari sesi. Silakan coba lagi.');
  }
}

export async function fetchOrBuildProfile(
  userId: string,
  fallbackEmail: string
): Promise<UserProfile> {
  const client = requireSupabase();

  const { data, error } = await client
    .from('profiles')
    .select('id, email, username, full_name, role, created_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(
      'Gagal memuat profil pengguna. Pastikan tabel profiles dan kebijakan RLS di supabase_schema.sql sudah dijalankan.'
    );
  }

  if (!data) {
    return {
      id: userId,
      email: fallbackEmail,
      username: null,
      fullName: fallbackEmail.split('@')[0] || 'Pengguna',
      role: 'user',
      createdAt: new Date().toISOString(),
    };
  }

  const role = data.role === 'developer' ? 'developer' : 'user';
  return {
    id: String(data.id),
    email: String(data.email ?? fallbackEmail),
    username: typeof data.username === 'string' ? data.username : null,
    fullName:
      typeof data.full_name === 'string' && data.full_name.trim()
        ? data.full_name.trim()
        : String(data.email ?? fallbackEmail).split('@')[0] || 'Pengguna',
    role,
    createdAt: typeof data.created_at === 'string' ? data.created_at : new Date().toISOString(),
  };
}
