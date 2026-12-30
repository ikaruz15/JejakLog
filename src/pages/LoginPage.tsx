import { useState } from 'react';
import { AlertCircle, CalendarClock, Eye, EyeOff, LogIn } from 'lucide-react';
import { isSupabaseConfigured, supabaseConfigError } from '../lib/supabase';
import { signInWithIdentifier } from '../services/authService';
import type { UserProfile } from '../types';

interface LoginPageProps {
  onLoginSuccess: (profile: UserProfile) => void;
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured || isSubmitting) return;

    const cleanedId = identifier.trim();
    if (!cleanedId || !password) {
      setErrorMsg('Email/username dan password wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const { profile } = await signInWithIdentifier({
        identifier: cleanedId,
        password,
      });
      onLoginSuccess(profile);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal masuk. Periksa kembali akun Anda.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="w-10 h-10 rounded-md bg-teal-700 text-white flex items-center justify-center">
            <CalendarClock className="w-5 h-5" strokeWidth={2} />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 mt-3">
            LogKegiatan
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Pencatatan jadwal kegiatan dan dokumentasi foto ber-timestamp.
          </p>
        </div>

        {/* Missing Env Var Notice */}
        {!isSupabaseConfigured ? (
          <div className="bg-white border border-amber-300 rounded-md p-5 space-y-3">
            <div className="flex items-start gap-2.5 text-amber-800">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Konfigurasi Supabase Diperlukan
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {supabaseConfigError}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 space-y-1.5">
              <p className="font-medium text-slate-800">Langkah cepat:</p>
              <ol className="list-decimal list-inside space-y-1 text-slate-600">
                <li>Jalankan isi file <code className="font-mono text-[11px] text-slate-800">supabase_schema.sql</code> di SQL Editor Supabase.</li>
                <li>Isi <code className="font-mono text-[11px] text-slate-800">VITE_SUPABASE_URL</code> dan <code className="font-mono text-[11px] text-slate-800">VITE_SUPABASE_ANON_KEY</code> pada file <code className="font-mono text-[11px] text-slate-800">.env</code> atau Vercel.</li>
                <li>Buat akun di Supabase Auth, lalu atur role <code className="font-mono text-[11px] text-slate-800">developer</code> pada tabel <code className="font-mono text-[11px] text-slate-800">profiles</code>.</li>
              </ol>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="bg-white border border-slate-200 rounded-md p-5 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Masuk ke Akun
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Gunakan email atau username yang sudah terdaftar.
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 leading-relaxed flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="login-identifier"
                className="block text-xs font-semibold text-slate-700"
              >
                Email atau Username
              </label>
              <input
                id="login-identifier"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                disabled={isSubmitting}
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="nama@domain.com atau username"
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700"
              >
                Password
              </label>
              <div className="relative flex items-center">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  disabled={isSubmitting}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Masukkan password"
                  className="w-full min-h-[44px] pl-3 pr-11 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-1 w-9 h-9 flex items-center justify-center rounded text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !identifier.trim() || !password}
              className="w-full min-h-[44px] px-4 py-2.5 bg-teal-700 text-white text-sm font-semibold rounded-md hover:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              <LogIn className="w-4 h-4" />
              <span>{isSubmitting ? 'Memeriksa akun...' : 'Masuk'}</span>
            </button>
          </form>
        )}

        <p className="text-center text-xs text-slate-500">
          Akun baru dikelola langsung melalui Administrator / Supabase Auth.
        </p>
      </div>
    </div>
  );
}
