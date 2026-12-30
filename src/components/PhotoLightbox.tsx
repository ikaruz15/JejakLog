import { X } from 'lucide-react';
import type { ActivityPhoto } from '../types';
import { formatFileSize } from '../utils/dateWib';

interface PhotoLightboxProps {
  photo: ActivityPhoto | null;
  activityName: string;
  onClose: () => void;
}

export function PhotoLightbox({ photo, activityName, onClose }: PhotoLightboxProps) {
  if (!photo) return null;

  const isUnstampedSeed = photo.dataUrl.startsWith('/src/assets/');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Foto Dokumentasi"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-md border border-slate-200 w-full max-w-3xl overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 truncate">
              {activityName}
            </h3>
            <p className="text-xs font-mono text-slate-500 tabular-nums mt-0.5 truncate">
              {photo.capturedAtWib} · {photo.width}×{photo.height}
              {photo.sizeBytes > 0 ? ` · ${formatFileSize(photo.sizeBytes)}` : ''}
            </p>
            {photo.stampedLocationText && (
              <p className="text-xs text-slate-600 mt-0.5 truncate">
                {photo.stampedLocationText}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau foto"
            className="w-9 h-9 flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-slate-950 relative max-h-[75vh] overflow-hidden flex items-center justify-center">
          <img
            src={photo.dataUrl}
            alt={`Dokumentasi ${activityName}`}
            referrerPolicy="no-referrer"
            className="max-h-[75vh] w-full object-contain"
          />
          {isUnstampedSeed && (
            <div className="absolute bottom-0 left-0 right-0 bg-slate-900/80 border-t border-white/20 px-4 py-2.5">
              <p className="text-sm font-semibold text-white">{activityName}</p>
              <p className="text-xs font-mono text-slate-100 tabular-nums mt-0.5">
                {photo.capturedAtWib}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
