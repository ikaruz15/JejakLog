import { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { formatWibTimestamp } from '../utils/dateWib';
import { captureVideoFrameAsBlob } from '../utils/imageWatermark';

interface CameraCaptureModalProps {
  isOpen: boolean;
  activityName: string;
  locationText: string;
  onClose: () => void;
  onCapture: (blob: Blob, capturedAt: Date) => Promise<void>;
}

export function CameraCaptureModal({
  isOpen,
  activityName,
  locationText,
  onClose,
  onCapture,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [liveTime, setLiveTime] = useState(() => formatWibTimestamp(new Date()));

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setInterval(() => {
      setLiveTime(formatWibTimestamp(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    async function startCamera() {
      setErrorMsg(null);
      setIsReady(false);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMsg(
          'Browser tidak mendukung akses kamera langsung. Gunakan tombol Pilih Galeri untuk mengunggah foto.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setIsReady(true);
        }
      } catch {
        if (!cancelled) {
          setErrorMsg(
            'Akses kamera tidak diizinkan atau perangkat tidak memiliki kamera aktif. Anda tetap dapat mengunggah foto dari perangkat.'
          );
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setIsReady(false);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleShutter = async () => {
    if (!videoRef.current || !isReady || isCapturing) return;
    setIsCapturing(true);
    try {
      const capturedAt = new Date();
      const blob = await captureVideoFrameAsBlob(videoRef.current);
      await onCapture(blob, capturedAt);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengambil foto.');
    } finally {
      setIsCapturing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kamera Timestamp"
      className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-md w-full max-w-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Kamera Langsung (Watermark 3 Baris)
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kamera"
            className="w-9 h-9 flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="bg-slate-950 relative aspect-[4/3] w-full flex items-center justify-center overflow-hidden">
          {errorMsg ? (
            <div className="p-6 text-center max-w-sm">
              <p className="text-sm text-slate-200 leading-relaxed">{errorMsg}</p>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {!isReady && (
                <p className="absolute text-sm text-slate-300">
                  Menyiapkan kamera...
                </p>
              )}
              {isReady && (
                <div className="absolute bottom-0 left-0 right-0 bg-slate-900/80 border-t border-white/20 px-3.5 py-2.5 space-y-0.5">
                  <p className="text-xs sm:text-sm font-semibold text-white truncate">
                    {activityName.trim() || 'Kegiatan Belum Bernama'}
                  </p>
                  <p className="text-[11px] sm:text-xs font-mono text-slate-100 tabular-nums">
                    {liveTime}
                  </p>
                  <p className="text-[11px] text-slate-200 truncate">
                    {locationText || 'Lokasi tidak tersedia'}
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-4 py-3 bg-white border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          {!errorMsg && (
            <button
              type="button"
              disabled={!isReady || isCapturing}
              onClick={handleShutter}
              className="min-h-[40px] px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 transition-colors"
            >
              <Camera className="w-4 h-4" />
              <span>{isCapturing ? 'Memproses...' : 'Jepret Foto'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
