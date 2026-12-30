import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastNotice } from '../types';

interface ToastBannerProps {
  toast: ToastNotice | null;
  onDismiss: () => void;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  if (!toast) return null;

  const styles =
    toast.type === 'success'
      ? 'bg-slate-900 text-white border-slate-800'
      : toast.type === 'error'
      ? 'bg-red-700 text-white border-red-800'
      : 'bg-white text-slate-900 border-slate-300';

  const Icon =
    toast.type === 'success'
      ? CheckCircle2
      : toast.type === 'error'
      ? AlertCircle
      : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 md:bottom-6 md:left-auto md:right-6 md:max-w-sm z-50 print:hidden"
    >
      <div
        className={`border rounded-md px-4 py-3 flex items-start gap-2.5 ${styles}`}
      >
        <Icon className="w-4.5 h-4.5 shrink-0 mt-0.5" strokeWidth={2} />
        <p className="text-sm font-medium flex-1 leading-snug">{toast.message}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup notifikasi"
          className="p-0.5 opacity-80 hover:opacity-100 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
