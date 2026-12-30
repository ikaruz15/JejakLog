import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  LocateFixed,
  MapPin,
  Monitor,
  Save,
  X,
} from 'lucide-react';
import type {
  ActivityCategory,
  ActivityLocation,
  ActivityPhoto,
  UploadableDraftPhoto,
} from '../types';
import { formatFileSize } from '../utils/dateWib';
import { renderWatermarkedJpeg } from '../utils/imageWatermark';
import {
  formatCoords,
  formatLocationWatermarkText,
  getCurrentGpsPosition,
  hasCoordinates,
} from '../utils/location';
import { ActivityCombobox } from '../components/ActivityCombobox';
import { CameraCaptureModal } from '../components/CameraCaptureModal';
import { PhotoLightbox } from '../components/PhotoLightbox';

const MAX_PHOTOS = 3;

interface DraftPhotoItem {
  id: string;
  originalBlob: Blob;
  capturedAt: Date;
  uploadable: UploadableDraftPhoto;
}

interface CatatKegiatanPageProps {
  categories: ActivityCategory[];
  onCreateCategory: (name: string) => Promise<ActivityCategory>;
  onSubmitLog: (payload: {
    categoryId: string | null;
    activityName: string;
    description: string;
    photos: UploadableDraftPhoto[];
    location: ActivityLocation;
  }) => Promise<void>;
  onError: (message: string) => void;
}

function makeDraftId(): string {
  return `ph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function CatatKegiatanPage({
  categories,
  onCreateCategory,
  onSubmitLog,
  onError,
}: CatatKegiatanPageProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [activityName, setActivityName] = useState('');
  const [description, setDescription] = useState('');
  const [locationLabel, setLocationLabel] = useState('');

  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [gpsLocation, setGpsLocation] = useState<ActivityLocation | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [draftPhotos, setDraftPhotos] = useState<DraftPhotoItem[]>([]);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isWebcamOpen, setIsWebcamOpen] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<ActivityPhoto | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const fetchGps = useCallback(async () => {
    setGpsStatus('loading');
    setGpsError(null);
    try {
      const pos = await getCurrentGpsPosition();
      setGpsLocation(pos);
      setGpsStatus('success');
    } catch (err) {
      setGpsStatus('error');
      setGpsLocation(null);
      setGpsError(err instanceof Error ? err.message : 'Gagal mengambil lokasi GPS.');
    }
  }, []);

  // Automatically request GPS when the input page opens
  useEffect(() => {
    void fetchGps();
  }, [fetchGps]);

  const effectiveLocation = useMemo<ActivityLocation>(() => {
    const trimmedLabel = locationLabel.trim() || undefined;
    if (gpsLocation && hasCoordinates(gpsLocation)) {
      return {
        lat: gpsLocation.lat,
        lng: gpsLocation.lng,
        accuracy: gpsLocation.accuracy,
        label: trimmedLabel,
        source: 'gps',
      };
    }
    if (trimmedLabel) {
      return {
        label: trimmedLabel,
        source: 'manual',
      };
    }
    return {
      source: 'unavailable',
    };
  }, [gpsLocation, locationLabel]);

  const locationWatermarkText = useMemo(
    () => formatLocationWatermarkText(effectiveLocation),
    [effectiveLocation]
  );

  // Automatically keep all draft photo watermarks synced when activityName or location changes
  useEffect(() => {
    if (draftPhotos.length === 0) return;
    const targetName = activityName.trim() || 'Kegiatan Belum Bernama';
    const targetLocation = locationWatermarkText;

    const needsRestamp = draftPhotos.some(
      (item) =>
        item.uploadable.stampedActivityName !== targetName ||
        item.uploadable.stampedLocationText !== targetLocation
    );
    if (!needsRestamp) return;

    let cancelled = false;

    async function restampAll() {
      const updated = await Promise.all(
        draftPhotos.map(async (item) => {
          if (
            item.uploadable.stampedActivityName === targetName &&
            item.uploadable.stampedLocationText === targetLocation
          ) {
            return item;
          }
          const result = await renderWatermarkedJpeg(
            item.originalBlob,
            targetName,
            item.capturedAt,
            targetLocation
          );
          return {
            ...item,
            uploadable: {
              id: item.id,
              blob: result.blob,
              previewDataUrl: result.dataUrl,
              capturedAtWib: result.capturedAtWib,
              capturedAtIso: result.capturedAtIso,
              stampedActivityName: targetName,
              stampedLocationText: result.stampedLocationText,
              width: result.width,
              height: result.height,
              sizeBytes: result.sizeBytes,
            },
          };
        })
      );
      if (!cancelled) {
        setDraftPhotos(updated);
      }
    }

    void restampAll();

    return () => {
      cancelled = true;
    };
  }, [activityName, locationWatermarkText, draftPhotos]);

  const processBlobs = async (items: Array<{ blob: Blob; capturedAt: Date }>) => {
    const remainingSlots = MAX_PHOTOS - draftPhotos.length;
    if (remainingSlots <= 0) {
      onError('Maksimal 3 foto per laporan.');
      return;
    }

    const toProcess = items.slice(0, remainingSlots);
    if (items.length > remainingSlots) {
      onError(`Hanya ${remainingSlots} foto pertama yang diproses (maksimal 3 foto).`);
    }

    setIsProcessingPhoto(true);
    try {
      const label = activityName.trim() || 'Kegiatan Belum Bernama';
      const added: DraftPhotoItem[] = [];

      for (const item of toProcess) {
        if (!item.blob.type.startsWith('image/') && item.blob.type !== '') {
          onError('File yang dipilih bukan gambar yang valid.');
          continue;
        }
        const id = makeDraftId();
        const stamped = await renderWatermarkedJpeg(
          item.blob,
          label,
          item.capturedAt,
          locationWatermarkText
        );
        added.push({
          id,
          originalBlob: item.blob,
          capturedAt: item.capturedAt,
          uploadable: {
            id,
            blob: stamped.blob,
            previewDataUrl: stamped.dataUrl,
            capturedAtWib: stamped.capturedAtWib,
            capturedAtIso: stamped.capturedAtIso,
            stampedActivityName: label,
            stampedLocationText: stamped.stampedLocationText,
            width: stamped.width,
            height: stamped.height,
            sizeBytes: stamped.sizeBytes,
          },
        });
      }

      if (added.length > 0) {
        setDraftPhotos((prev) => [...prev, ...added].slice(0, MAX_PHOTOS));
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const now = new Date();
    const files = Array.from(fileList).map((file, idx) => ({
      blob: file,
      capturedAt: new Date(now.getTime() + idx * 1000),
    }));

    e.target.value = '';
    await processBlobs(files);
  };

  const handleRemovePhoto = (id: string) => {
    setDraftPhotos((prev) => prev.filter((item) => item.id !== id));
  };

  const trimmedDescription = description.trim();
  const isNameValid = activityName.trim().length > 0;
  const isDescValid = trimmedDescription.length >= 5;
  const isPhotosValid = draftPhotos.length >= 1;
  const canSubmit =
    isNameValid && isDescValid && isPhotosValid && !isSubmitting && !isProcessingPhoto;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setIsSubmitting(true);
    try {
      await onSubmitLog({
        categoryId: selectedCategoryId,
        activityName: activityName.trim(),
        description: trimmedDescription,
        photos: draftPhotos.map((d) => d.uploadable),
        location: effectiveLocation,
      });
      setSelectedCategoryId(null);
      setActivityName('');
      setDescription('');
      setLocationLabel('');
      setDraftPhotos([]);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal menyimpan laporan kegiatan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const canAddMorePhotos = draftPhotos.length < MAX_PHOTOS;

  return (
    <div className="max-w-2xl mx-auto md:mx-0 space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          Catat Kegiatan
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Lengkapi detail jadwal kegiatan, lokasi GPS, dan 1–3 foto dengan watermark 3 baris otomatis.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white border border-slate-200 rounded-md divide-y divide-slate-200"
      >
        {/* Step 1: Nama Kegiatan */}
        <div className="p-4 sm:p-5 space-y-2">
          <label className="block text-sm font-semibold text-slate-900">
            Nama Kegiatan <span className="text-red-600">*</span>
          </label>
          <ActivityCombobox
            categories={categories}
            value={activityName}
            onSelect={(cat) => {
              setSelectedCategoryId(cat.id);
              setActivityName(cat.name);
            }}
            onCreateNew={async (newName) => {
              const created = await onCreateCategory(newName);
              return created;
            }}
            onClear={() => {
              setSelectedCategoryId(null);
              setActivityName('');
            }}
            disabled={isSubmitting}
          />
          <p className="text-xs text-slate-500">
            Pilih dari daftar Master Kegiatan atau ketik nama baru untuk langsung menambahkannya.
          </p>
        </div>

        {/* Step 2: Deskripsi Kegiatan */}
        <div className="p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="activity-description"
              className="block text-sm font-semibold text-slate-900"
            >
              Deskripsi Kegiatan <span className="text-red-600">*</span>
            </label>
            <span
              className={`text-xs font-mono tabular-nums ${
                trimmedDescription.length > 0 && !isDescValid
                  ? 'text-red-600'
                  : 'text-slate-500'
              }`}
            >
              {trimmedDescription.length} / min. 5
            </span>
          </div>
          <textarea
            id="activity-description"
            rows={4}
            value={description}
            disabled={isSubmitting}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jelaskan secara singkat kegiatan yang dilaksanakan, hasil, atau catatan lapangan..."
            className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-100 leading-relaxed"
          />
        </div>

        {/* Step 3: Lokasi GPS & Label Manual */}
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="block text-sm font-semibold text-slate-900">
                Lokasi Kegiatan
              </span>
              <p className="text-xs text-slate-500 mt-0.5">
                Koordinat GPS dicantumkan pada baris ke-3 watermark foto dan tautan peta laporan.
              </p>
            </div>
            <button
              type="button"
              disabled={gpsStatus === 'loading' || isSubmitting}
              onClick={() => void fetchGps()}
              className="self-start sm:self-auto min-h-[38px] px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>{gpsStatus === 'loading' ? 'Mengambil...' : 'Ambil Lokasi'}</span>
            </button>
          </div>

          <div className="px-3 py-2.5 rounded-md bg-slate-50 border border-slate-200 text-xs flex items-start gap-2">
            <MapPin
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                gpsStatus === 'success' ? 'text-teal-700' : 'text-slate-400'
              }`}
            />
            <div className="min-w-0 flex-1">
              {gpsStatus === 'loading' ? (
                <p className="text-slate-700 font-medium">Mengambil lokasi GPS...</p>
              ) : gpsStatus === 'success' && gpsLocation && hasCoordinates(gpsLocation) ? (
                <div className="space-y-0.5">
                  <p className="text-slate-900 font-mono font-medium tabular-nums">
                    {formatCoords(gpsLocation.lat, gpsLocation.lng)}
                    {gpsLocation.accuracy !== undefined && (
                      <span className="text-slate-500 font-normal ml-1.5">
                        (±{gpsLocation.accuracy} meter)
                      </span>
                    )}
                  </p>
                  <p className="text-slate-500">
                    Pratinjau watermark: {locationWatermarkText}
                  </p>
                </div>
              ) : (
                <p className="text-slate-600 leading-relaxed">
                  {gpsError ?? 'Lokasi GPS belum tersedia. Anda tetap dapat menyimpan dengan catatan lokasi manual atau tanpa lokasi.'}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="location-label"
              className="block text-xs font-medium text-slate-700"
            >
              Catatan / Nama Lokasi (Opsional)
            </label>
            <input
              id="location-label"
              type="text"
              disabled={isSubmitting}
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              placeholder="Contoh: Ruang Rapat Lt. 2, Gedung Utama, atau Pos Lapangan B"
              className="w-full min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-100"
            />
          </div>
        </div>

        {/* Step 4: Ambil Foto Langsung (Maks. 3 Foto) */}
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="block text-sm font-semibold text-slate-900">
                Foto Dokumentasi <span className="text-red-600">*</span>
              </span>
              <p className="text-xs text-slate-500 mt-0.5">
                Watermark 3 baris (Kegiatan · WIB · Lokasi), resize maks. 1280px, JPEG 0.75 ke Storage.
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums shrink-0">
              {draftPhotos.length}/{MAX_PHOTOS}
            </span>
          </div>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          {canAddMorePhotos && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={isProcessingPhoto || isSubmitting}
                onClick={() => cameraInputRef.current?.click()}
                className="min-h-[46px] px-3.5 py-2.5 bg-teal-700 text-white text-sm font-medium rounded-md hover:bg-teal-800 disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
              >
                <Camera className="w-4.5 h-4.5 shrink-0" />
                <span>Ambil Foto</span>
              </button>

              <button
                type="button"
                disabled={isProcessingPhoto || isSubmitting}
                onClick={() => setIsWebcamOpen(true)}
                className="min-h-[46px] px-3.5 py-2.5 bg-white text-slate-800 border border-slate-300 text-sm font-medium rounded-md hover:bg-slate-50 disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
              >
                <Monitor className="w-4.5 h-4.5 text-slate-500 shrink-0" />
                <span>Kamera Web</span>
              </button>

              <button
                type="button"
                disabled={isProcessingPhoto || isSubmitting}
                onClick={() => galleryInputRef.current?.click()}
                className="min-h-[46px] px-3.5 py-2.5 bg-white text-slate-800 border border-slate-300 text-sm font-medium rounded-md hover:bg-slate-50 disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
              >
                <ImagePlus className="w-4.5 h-4.5 text-slate-500 shrink-0" />
                <span>Pilih Galeri</span>
              </button>
            </div>
          )}

          {isProcessingPhoto && (
            <p className="text-xs text-teal-800 font-medium">
              Memproses watermark 3 baris & kompresi gambar...
            </p>
          )}

          {draftPhotos.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {draftPhotos.map((item, idx) => (
                <div
                  key={item.id}
                  className="border border-slate-200 rounded-md overflow-hidden bg-slate-50"
                >
                  <div className="relative aspect-[4/3] bg-slate-900">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewPhoto({
                          id: item.id,
                          dataUrl: item.uploadable.previewDataUrl,
                          capturedAtWib: item.uploadable.capturedAtWib,
                          capturedAtIso: item.uploadable.capturedAtIso,
                          stampedActivityName: item.uploadable.stampedActivityName,
                          stampedLocationText: item.uploadable.stampedLocationText,
                          width: item.uploadable.width,
                          height: item.uploadable.height,
                          sizeBytes: item.uploadable.sizeBytes,
                        })
                      }
                      className="w-full h-full block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700"
                      aria-label={`Perbesar foto ${idx + 1}`}
                    >
                      <img
                        src={item.uploadable.previewDataUrl}
                        alt={`Foto dokumentasi ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleRemovePhoto(item.id)}
                      aria-label={`Hapus foto ${idx + 1}`}
                      className="absolute top-1.5 right-1.5 w-8 h-8 rounded bg-slate-900/80 text-white hover:bg-red-600 flex items-center justify-center transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] font-mono text-slate-600 tabular-nums">
                    <span>
                      {item.uploadable.width}×{item.uploadable.height}
                    </span>
                    <span>{formatFileSize(item.uploadable.sizeBytes)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="border border-dashed border-slate-300 rounded-md px-4 py-8 text-center bg-slate-50">
              <p className="text-sm text-slate-600">Belum ada foto yang dilampirkan.</p>
              <p className="text-xs text-slate-500 mt-1">
                Di ponsel, tombol <strong className="font-medium text-slate-700">Ambil Foto</strong> akan langsung membuka kamera belakang.
              </p>
            </div>
          )}
        </div>

        {/* Submit Footer */}
        <div className="p-4 sm:p-5 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            {!isNameValid ? (
              <span>Pilih atau tambahkan nama kegiatan terlebih dahulu.</span>
            ) : !isDescValid ? (
              <span>Isi deskripsi minimal 5 karakter.</span>
            ) : !isPhotosValid ? (
              <span>Tambahkan minimal 1 foto dokumentasi.</span>
            ) : (
              <span className="text-teal-800 font-medium">
                Siap diunggah ({draftPhotos.length} foto terkompresi).
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 bg-teal-700 text-white text-sm font-semibold rounded-md hover:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <Save className="w-4 h-4" />
            <span>{isSubmitting ? 'Mengunggah...' : 'Simpan Laporan'}</span>
          </button>
        </div>
      </form>

      <CameraCaptureModal
        isOpen={isWebcamOpen}
        activityName={activityName}
        locationText={locationWatermarkText}
        onClose={() => setIsWebcamOpen(false)}
        onCapture={async (blob, capturedAt) => {
          await processBlobs([{ blob, capturedAt }]);
        }}
      />

      <PhotoLightbox
        photo={previewPhoto}
        activityName={activityName.trim() || 'Pratinjau Foto'}
        onClose={() => setPreviewPhoto(null)}
      />
    </div>
  );
}
