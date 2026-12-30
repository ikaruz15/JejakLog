import { requireSupabase, STORAGE_BUCKET_PHOTOS } from '../lib/supabase';
import type {
  ActivityCategory,
  ActivityLog,
  ActivityPhoto,
  ActivityService,
  CreateActivityPayload,
  LegacyLocalSummary,
  UserProfile,
  UserRole,
} from '../types';
import { dataUrlToBlob } from '../utils/imageWatermark';
import { normalizeLocation } from '../utils/location';
import { fetchOrBuildProfile } from './authService';

const LEGACY_LOGS_KEY = 'logkegiatan_logs_v1';
const LEGACY_DISMISSED_KEY = 'logkegiatan_legacy_migrated_v1';

interface RawPhotoRow {
  id?: unknown;
  url?: unknown;
  dataUrl?: unknown;
  path?: unknown;
  storagePath?: unknown;
  capturedAtWib?: unknown;
  capturedAtIso?: unknown;
  stampedActivityName?: unknown;
  stampedLocationText?: unknown;
  width?: unknown;
  height?: unknown;
  sizeBytes?: unknown;
}

interface RawLogRow {
  id: string;
  user_id: string;
  activity_id: string | null;
  activity_name: string;
  description: string;
  photo_urls: unknown;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  location_label: string | null;
  location_source: string | null;
  created_at: string;
  updated_at: string | null;
  profiles?: {
    full_name?: string | null;
    email?: string | null;
    username?: string | null;
  } | null;
}

function generateClientId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function normalizePhotoArray(rawPhotos: unknown, fallbackActivityName: string): ActivityPhoto[] {
  if (!Array.isArray(rawPhotos)) return [];

  const result: ActivityPhoto[] = [];
  for (let i = 0; i < rawPhotos.length; i += 1) {
    const entry = rawPhotos[i];
    if (typeof entry === 'string' && entry.trim()) {
      result.push({
        id: `ph_${i}`,
        dataUrl: entry.trim(),
        capturedAtWib: '-',
        capturedAtIso: new Date().toISOString(),
        stampedActivityName: fallbackActivityName,
        width: 1280,
        height: 960,
        sizeBytes: 0,
      });
      continue;
    }

    if (entry && typeof entry === 'object') {
      const obj = entry as RawPhotoRow;
      const urlValue =
        typeof obj.url === 'string' && obj.url.trim()
          ? obj.url.trim()
          : typeof obj.dataUrl === 'string' && obj.dataUrl.trim()
          ? obj.dataUrl.trim()
          : '';
      if (!urlValue) continue;

      result.push({
        id: typeof obj.id === 'string' && obj.id ? obj.id : `ph_${i}`,
        dataUrl: urlValue,
        storagePath:
          typeof obj.path === 'string'
            ? obj.path
            : typeof obj.storagePath === 'string'
            ? obj.storagePath
            : undefined,
        capturedAtWib: typeof obj.capturedAtWib === 'string' ? obj.capturedAtWib : '-',
        capturedAtIso:
          typeof obj.capturedAtIso === 'string' ? obj.capturedAtIso : new Date().toISOString(),
        stampedActivityName:
          typeof obj.stampedActivityName === 'string'
            ? obj.stampedActivityName
            : fallbackActivityName,
        stampedLocationText:
          typeof obj.stampedLocationText === 'string' ? obj.stampedLocationText : undefined,
        width: typeof obj.width === 'number' && obj.width > 0 ? obj.width : 1280,
        height: typeof obj.height === 'number' && obj.height > 0 ? obj.height : 960,
        sizeBytes: typeof obj.sizeBytes === 'number' && obj.sizeBytes >= 0 ? obj.sizeBytes : 0,
      });
    }
  }
  return result;
}

/**
 * Safely maps a Supabase activity_logs row into our normalized ActivityLog type.
 */
function mapLogRow(row: RawLogRow): ActivityLog {
  const authorName =
    row.profiles?.full_name?.trim() ||
    row.profiles?.username?.trim() ||
    row.profiles?.email?.split('@')[0] ||
    'Pengguna';

  return {
    id: row.id,
    userId: row.user_id,
    authorName,
    authorEmail: row.profiles?.email ?? undefined,
    categoryId: row.activity_id,
    activityName: row.activity_name,
    description: row.description,
    photos: normalizePhotoArray(row.photo_urls, row.activity_name),
    location: normalizeLocation({
      lat: row.lat,
      lng: row.lng,
      accuracy: row.accuracy,
      label: row.location_label,
      source: row.location_source,
    }),
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? undefined,
  };
}

/**
 * Uploads a compressed JPEG blob into Supabase Storage bucket `activity-photos`
 * under `<userId>/<logFolderId>/<photoId>.jpg`.
 */
async function uploadPhotoBlob(
  userId: string,
  logFolderId: string,
  photoId: string,
  blob: Blob
): Promise<{ publicUrl: string; path: string }> {
  const client = requireSupabase();
  const safePhotoId = photoId.replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `${userId}/${logFolderId}/${safePhotoId}.jpg`;

  const { error: uploadError } = await client.storage
    .from(STORAGE_BUCKET_PHOTOS)
    .upload(path, blob, {
      contentType: 'image/jpeg',
      cacheControl: '31536000',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Gagal mengunggah foto ke Storage: ${uploadError.message}`);
  }

  const { data } = client.storage.from(STORAGE_BUCKET_PHOTOS).getPublicUrl(path);
  return {
    publicUrl: data.publicUrl,
    path,
  };
}

class SupabaseActivityService implements ActivityService {
  async getCurrentProfile(): Promise<UserProfile | null> {
    const client = requireSupabase();
    const {
      data: { session },
    } = await client.auth.getSession();
    if (!session?.user) return null;
    return await fetchOrBuildProfile(session.user.id, session.user.email ?? '');
  }

  async listProfiles(): Promise<UserProfile[]> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('profiles')
      .select('id, email, username, full_name, role, created_at')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error('Gagal memuat daftar akun pengguna.');
    }

    return (data ?? []).map((row) => ({
      id: String(row.id),
      email: String(row.email ?? ''),
      username: typeof row.username === 'string' ? row.username : null,
      fullName:
        typeof row.full_name === 'string' && row.full_name.trim()
          ? row.full_name.trim()
          : String(row.email ?? '').split('@')[0] || 'Pengguna',
      role: row.role === 'developer' ? 'developer' : 'user',
      createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    }));
  }

  async updateProfileRole(userId: string, role: UserRole): Promise<UserProfile> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('profiles')
      .update({ role })
      .eq('id', userId)
      .select('id, email, username, full_name, role, created_at')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Gagal mengubah role pengguna.');
    }

    return {
      id: String(data.id),
      email: String(data.email ?? ''),
      username: typeof data.username === 'string' ? data.username : null,
      fullName:
        typeof data.full_name === 'string' && data.full_name.trim()
          ? data.full_name.trim()
          : String(data.email ?? '').split('@')[0] || 'Pengguna',
      role: data.role === 'developer' ? 'developer' : 'user',
      createdAt: typeof data.created_at === 'string' ? data.created_at : new Date().toISOString(),
    };
  }

  async getCategories(): Promise<ActivityCategory[]> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('activities_master')
      .select('id, name, created_by, created_at')
      .order('name', { ascending: true });

    if (error) {
      throw new Error(
        'Gagal memuat Master Kegiatan. Pastikan tabel activities_master sudah dibuat.'
      );
    }

    return (data ?? []).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      createdBy: typeof row.created_by === 'string' ? row.created_by : null,
      createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    }));
  }

  async addCategory(name: string, createdBy?: string): Promise<ActivityCategory> {
    const client = requireSupabase();
    const cleaned = name.trim();
    if (!cleaned) {
      throw new Error('Nama kegiatan tidak boleh kosong.');
    }

    // Check existing case-insensitively first
    const { data: existing } = await client
      .from('activities_master')
      .select('id, name, created_by, created_at')
      .ilike('name', cleaned)
      .maybeSingle();

    if (existing) {
      return {
        id: String(existing.id),
        name: String(existing.name),
        createdBy: typeof existing.created_by === 'string' ? existing.created_by : null,
        createdAt:
          typeof existing.created_at === 'string'
            ? existing.created_at
            : new Date().toISOString(),
      };
    }

    const { data, error } = await client
      .from('activities_master')
      .insert({
        name: cleaned,
        created_by: createdBy ?? null,
      })
      .select('id, name, created_by, created_at')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Gagal menambahkan kegiatan ke Master.');
    }

    return {
      id: String(data.id),
      name: String(data.name),
      createdBy: typeof data.created_by === 'string' ? data.created_by : null,
      createdAt: typeof data.created_at === 'string' ? data.created_at : new Date().toISOString(),
    };
  }

  async updateCategory(id: string, newName: string): Promise<ActivityCategory> {
    const client = requireSupabase();
    const cleaned = newName.trim();
    if (!cleaned) {
      throw new Error('Nama kegiatan tidak boleh kosong.');
    }

    const { data, error } = await client
      .from('activities_master')
      .update({ name: cleaned })
      .eq('id', id)
      .select('id, name, created_by, created_at')
      .single();

    if (error || !data) {
      throw new Error(
        error?.message || 'Hanya akun Developer yang dapat mengubah Master Kegiatan.'
      );
    }

    // Keep linked logs synced with renamed category
    await client
      .from('activity_logs')
      .update({ activity_name: cleaned })
      .eq('activity_id', id);

    return {
      id: String(data.id),
      name: String(data.name),
      createdBy: typeof data.created_by === 'string' ? data.created_by : null,
      createdAt: typeof data.created_at === 'string' ? data.created_at : new Date().toISOString(),
    };
  }

  async deleteCategory(id: string): Promise<void> {
    const client = requireSupabase();
    const { error } = await client.from('activities_master').delete().eq('id', id);
    if (error) {
      throw new Error(
        error.message || 'Hanya akun Developer yang dapat menghapus Master Kegiatan.'
      );
    }
  }

  async getLogs(): Promise<ActivityLog[]> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('activity_logs')
      .select(
        'id, user_id, activity_id, activity_name, description, photo_urls, lat, lng, accuracy, location_label, location_source, created_at, updated_at, profiles:user_id(full_name, email, username)'
      )
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(
        'Gagal memuat laporan kegiatan. Pastikan tabel activity_logs dan RLS sudah aktif.'
      );
    }

    return ((data ?? []) as unknown as RawLogRow[]).map(mapLogRow);
  }

  async createLog(payload: CreateActivityPayload): Promise<ActivityLog> {
    const client = requireSupabase();
    const cleanedName = payload.activityName.trim();
    const cleanedDesc = payload.description.trim();

    if (!cleanedName) {
      throw new Error('Nama kegiatan wajib diisi.');
    }
    if (cleanedDesc.length < 5) {
      throw new Error('Deskripsi kegiatan minimal 5 karakter.');
    }
    if (!payload.photos.length) {
      throw new Error('Minimal 1 foto dokumentasi wajib dilampirkan.');
    }

    const folderId = generateClientId('log');
    const uploadedMeta: Array<{
      id: string;
      url: string;
      path: string;
      capturedAtWib: string;
      capturedAtIso: string;
      stampedActivityName: string;
      stampedLocationText: string;
      width: number;
      height: number;
      sizeBytes: number;
    }> = [];

    const uploadedPaths: string[] = [];

    try {
      for (const draft of payload.photos.slice(0, 3)) {
        const { publicUrl, path } = await uploadPhotoBlob(
          payload.userId,
          folderId,
          draft.id,
          draft.blob
        );
        uploadedPaths.push(path);
        uploadedMeta.push({
          id: draft.id,
          url: publicUrl,
          path,
          capturedAtWib: draft.capturedAtWib,
          capturedAtIso: draft.capturedAtIso,
          stampedActivityName: draft.stampedActivityName,
          stampedLocationText: draft.stampedLocationText,
          width: draft.width,
          height: draft.height,
          sizeBytes: draft.sizeBytes,
        });
      }

      const normLoc = normalizeLocation({ location: payload.location });

      const { data, error } = await client
        .from('activity_logs')
        .insert({
          user_id: payload.userId,
          activity_id: payload.categoryId,
          activity_name: cleanedName,
          description: cleanedDesc,
          photo_urls: uploadedMeta,
          lat: normLoc.lat ?? null,
          lng: normLoc.lng ?? null,
          accuracy: normLoc.accuracy ?? null,
          location_label: normLoc.label ?? null,
          location_source: normLoc.source,
          created_at: payload.createdAt ?? new Date().toISOString(),
        })
        .select(
          'id, user_id, activity_id, activity_name, description, photo_urls, lat, lng, accuracy, location_label, location_source, created_at, updated_at, profiles:user_id(full_name, email, username)'
        )
        .single();

      if (error || !data) {
        throw new Error(error?.message || 'Gagal menyimpan laporan ke database.');
      }

      return mapLogRow(data as unknown as RawLogRow);
    } catch (err) {
      // Clean up orphaned uploaded photos if DB insert failed
      if (uploadedPaths.length > 0) {
        await client.storage.from(STORAGE_BUCKET_PHOTOS).remove(uploadedPaths);
      }
      throw err;
    }
  }

  async updateLogDescription(id: string, description: string): Promise<ActivityLog> {
    const client = requireSupabase();
    const cleaned = description.trim();
    if (cleaned.length < 5) {
      throw new Error('Deskripsi kegiatan minimal 5 karakter.');
    }

    const { data, error } = await client
      .from('activity_logs')
      .update({
        description: cleaned,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select(
        'id, user_id, activity_id, activity_name, description, photo_urls, lat, lng, accuracy, location_label, location_source, created_at, updated_at, profiles:user_id(full_name, email, username)'
      )
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Gagal memperbarui deskripsi laporan.');
    }

    return mapLogRow(data as unknown as RawLogRow);
  }

  async deleteLog(log: ActivityLog): Promise<void> {
    const client = requireSupabase();

    const { error } = await client.from('activity_logs').delete().eq('id', log.id);
    if (error) {
      throw new Error(error.message || 'Gagal menghapus laporan.');
    }

    const storagePaths = log.photos
      .map((p) => p.storagePath)
      .filter((p): p is string => typeof p === 'string' && p.length > 0);

    if (storagePaths.length > 0) {
      await client.storage.from(STORAGE_BUCKET_PHOTOS).remove(storagePaths);
    }
  }
}

export const activityService: ActivityService = new SupabaseActivityService();

/**
 * Detects legacy localStorage records from earlier versions (safely normalizing missing `location`).
 */
export function detectLegacyLocalLogs(): LegacyLocalSummary | null {
  if (typeof window === 'undefined') return null;
  if (window.localStorage.getItem(LEGACY_DISMISSED_KEY) === 'true') return null;

  try {
    const raw = window.localStorage.getItem(LEGACY_LOGS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return null;

    const normalized: ActivityLog[] = parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => {
        const name =
          typeof item.activityName === 'string' && item.activityName.trim()
            ? item.activityName.trim()
            : 'Kegiatan Lama';
        const desc =
          typeof item.description === 'string' && item.description.trim().length >= 5
            ? item.description.trim()
            : 'Migrasi catatan lama';
        const createdAt =
          typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString();

        return {
          id: typeof item.id === 'string' ? item.id : `legacy_${idx}`,
          userId: '',
          authorName: 'Arsip Lokal',
          categoryId: null,
          activityName: name,
          description: desc,
          photos: normalizePhotoArray(item.photos, name),
          location: normalizeLocation({
            location:
              item.location && typeof item.location === 'object'
                ? (item.location as Partial<ActivityLog['location']>)
                : null,
          }),
          createdAt,
        };
      });

    if (normalized.length === 0) return null;
    return {
      count: normalized.length,
      logs: normalized,
    };
  } catch {
    return null;
  }
}

export function dismissLegacyLocalLogs(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LEGACY_DISMISSED_KEY, 'true');
}

/**
 * Safely migrates legacy localStorage logs into the authenticated user's Supabase account.
 */
export async function migrateLegacyLogsToCloud(
  userId: string,
  legacyLogs: ActivityLog[]
): Promise<number> {
  let migrated = 0;

  for (const oldLog of legacyLogs) {
    const draftPhotos = [];
    for (const p of oldLog.photos.slice(0, 3)) {
      if (p.dataUrl.startsWith('data:image/') || p.dataUrl.startsWith('/src/assets/')) {
        try {
          const blob = await dataUrlToBlob(p.dataUrl);
          draftPhotos.push({
            id: generateClientId('ph'),
            blob,
            previewDataUrl: p.dataUrl,
            capturedAtWib: p.capturedAtWib,
            capturedAtIso: p.capturedAtIso,
            stampedActivityName: oldLog.activityName,
            stampedLocationText: 'Lokasi tidak tersedia',
            width: p.width,
            height: p.height,
            sizeBytes: blob.size || p.sizeBytes,
          });
        } catch {
          // Skip unreadable legacy image gracefully
        }
      }
    }

    if (draftPhotos.length === 0) {
      continue;
    }

    const cat = await activityService.addCategory(oldLog.activityName, userId);
    await activityService.createLog({
      userId,
      categoryId: cat.id,
      activityName: oldLog.activityName,
      description: oldLog.description,
      photos: draftPhotos,
      location: normalizeLocation({ location: oldLog.location }),
      createdAt: oldLog.createdAt,
    });
    migrated += 1;
  }

  dismissLegacyLocalLogs();
  return migrated;
}
