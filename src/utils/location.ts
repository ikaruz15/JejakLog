import type { ActivityLocation } from '../types';

export interface GeolocationResult {
  status: 'idle' | 'loading' | 'success' | 'error';
  location?: ActivityLocation;
  errorMessage?: string;
}

export function isValidCoordinates(
  lat: unknown,
  lng: unknown
): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function hasCoordinates(
  location?: ActivityLocation
): location is ActivityLocation & { lat: number; lng: number } {
  if (!location) return false;
  return (
    typeof location.lat === 'number' &&
    typeof location.lng === 'number' &&
    Number.isFinite(location.lat) &&
    Number.isFinite(location.lng) &&
    location.lat >= -90 &&
    location.lat <= 90 &&
    location.lng >= -180 &&
    location.lng <= 180
  );
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

/**
 * Formats the location string for watermarks, dashboard cards, and PDF reports.
 * Prioritizes manual/custom label + coordinates; falls back cleanly when unavailable.
 */
export function formatLocationWatermarkText(location?: ActivityLocation): string {
  if (!location) {
    return 'Lokasi tidak tersedia';
  }
  const label = location.label?.trim() ?? '';
  const coordsOk = hasCoordinates(location);

  if (label && coordsOk) {
    return `${label} (${formatCoords(location.lat, location.lng)})`;
  }
  if (coordsOk) {
    return formatCoords(location.lat, location.lng);
  }
  if (label) {
    return label;
  }
  return 'Lokasi tidak tersedia';
}

export function buildGoogleMapsUrl(location?: ActivityLocation): string | null {
  if (!hasCoordinates(location)) return null;
  const lat = encodeURIComponent(location.lat.toFixed(6));
  const lng = encodeURIComponent(location.lng.toFixed(6));
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

export function getCurrentGpsPosition(): Promise<ActivityLocation> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Perangkat atau browser ini tidak mendukung GPS.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: Number.isFinite(position.coords.accuracy)
            ? Math.round(position.coords.accuracy)
            : undefined,
          source: 'gps',
        });
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          reject(
            new Error(
              'Izin lokasi ditolak. Aktifkan izin lokasi browser atau isi nama lokasi secara manual.'
            )
          );
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          reject(
            new Error(
              'Sinyal lokasi tidak tersedia saat ini. Coba ulangi atau isi catatan lokasi.'
            )
          );
        } else if (error.code === error.TIMEOUT) {
          reject(
            new Error(
              'Waktu pengambilan lokasi habis (timeout). Klik Ambil Lokasi untuk mencoba lagi.'
            )
          );
        } else {
          reject(new Error('Gagal mengambil lokasi GPS.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  });
}

/**
 * Safely normalizes any raw location shape (e.g., from legacy localStorage or nullable DB rows)
 * so undefined/partial fields never crash the UI.
 */
export function normalizeLocation(input: {
  location?: Partial<ActivityLocation> | null;
  lat?: number | null;
  lng?: number | null;
  accuracy?: number | null;
  label?: string | null;
  source?: string | null;
}): ActivityLocation {
  const rawLoc = input.location;
  const lat =
    typeof input.lat === 'number'
      ? input.lat
      : typeof rawLoc?.lat === 'number'
      ? rawLoc.lat
      : NaN;
  const lng =
    typeof input.lng === 'number'
      ? input.lng
      : typeof rawLoc?.lng === 'number'
      ? rawLoc.lng
      : NaN;
  const accuracyVal =
    typeof input.accuracy === 'number'
      ? input.accuracy
      : typeof rawLoc?.accuracy === 'number'
      ? rawLoc.accuracy
      : undefined;
  const labelRaw = input.label ?? rawLoc?.label ?? undefined;
  const label = typeof labelRaw === 'string' && labelRaw.trim() ? labelRaw.trim() : undefined;

  const validCoords = Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

  const rawSource = input.source ?? rawLoc?.source;
  let source: ActivityLocation['source'] = 'unavailable';
  if (rawSource === 'gps' && validCoords) {
    source = 'gps';
  } else if (rawSource === 'manual' && (label || validCoords)) {
    source = 'manual';
  } else if (validCoords) {
    source = 'gps';
  } else if (label) {
    source = 'manual';
  }

  return {
    lat: validCoords ? lat : undefined,
    lng: validCoords ? lng : undefined,
    accuracy:
      validCoords && typeof accuracyVal === 'number' && Number.isFinite(accuracyVal)
        ? Math.round(accuracyVal)
        : undefined,
    label,
    source,
  };
}
