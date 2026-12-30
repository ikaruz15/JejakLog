import { useState } from 'react';
import { X } from 'lucide-react';
import type { UserProfile, UserRole } from '../types';

interface DeveloperAccountsModalProps {
  isOpen: boolean;
  currentUserId: string;
  profiles: UserProfile[];
  onClose: () => void;
  onChangeRole: (userId: string, nextRole: UserRole) => Promise<void>;
}

export function DeveloperAccountsModal({
  isOpen,
  currentUserId,
  profiles,
  onClose,
  onChangeRole,
}: DeveloperAccountsModalProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleToggleRole = async (profile: UserProfile, nextRole: UserRole) => {
    if (profile.role === nextRole || busyId) return;
    if (profile.id === currentUserId && nextRole !== 'developer') {
      setError('Anda tidak dapat menurunkan role akun Developer yang sedang aktif.');
      return;
    }

    setBusyId(profile.id);
    setError(null);
    try {
      await onChangeRole(profile.id, nextRole);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui role akun.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Daftar Akun Pengguna"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center sm:p-4"
    >
      <div className="bg-white border border-slate-200 rounded-t-lg sm:rounded-md w-full max-w-2xl max-h-[85vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Daftar Akun Pengguna
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Akses khusus Developer. Pembuatan akun baru dilakukan melalui Supabase Auth Dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup daftar akun"
            className="w-9 h-9 flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {error && (
          <div className="px-5 py-2.5 bg-red-50 border-b border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {profiles.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              Belum ada akun terdaftar pada tabel profiles.
            </div>
          ) : (
            profiles.map((p) => {
              const isSelf = p.id === currentUserId;
              return (
                <div
                  key={p.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {p.fullName}
                      {isSelf && (
                        <span className="text-xs font-normal text-slate-500 ml-1.5">
                          (Anda)
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {p.email}
                      {p.username ? ` · @${p.username}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label htmlFor={`role-${p.id}`} className="sr-only">
                      Role untuk {p.fullName}
                    </label>
                    <select
                      id={`role-${p.id}`}
                      value={p.role}
                      disabled={busyId === p.id || isSelf}
                      onChange={(e) =>
                        void handleToggleRole(
                          p,
                          e.target.value === 'developer' ? 'developer' : 'user'
                        )
                      }
                      className="min-h-[38px] px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-100 disabled:text-slate-500"
                    >
                      <option value="user">User</option>
                      <option value="developer">Developer</option>
                    </select>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">Total: {profiles.length} akun</span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-4 py-1.5 text-sm font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
