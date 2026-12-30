export type PageRoute = 'dashboard' | 'catat' | 'rekap';

export type UserRole = 'user' | 'developer';

export interface UserProfile {
  id: string;
  email: string;
  username: string | null;
  fullName: string;
  role: UserRole;
  createdAt: string;
}

export interface ActivityLocation {
  lat?: number;
  lng?: number;
  accuracy?: number;
  label?: string;
  source: 'gps' | 'manual' | 'unavailable';
}

export interface ActivityCategory {
  id: string;
  name: string;
  createdAt: string;
  createdBy?: string | null;
}

export interface ActivityPhoto {
  id: string;
  /** Public Storage URL (or temporary preview Data URL while composing). */
  dataUrl: string;
  /** Supabase Storage object path (e.g. "<userId>/<logId>/<photoId>.jpg") for safe deletion. */
  storagePath?: string;
  /** Display timestamp string formatted strictly as DD/MM/YYYY HH:mm:ss WIB. */
  capturedAtWib: string;
  /** ISO timestamp when the photo was captured or selected. */
  capturedAtIso: string;
  /** Activity name stamped onto the watermark at capture time. */
  stampedActivityName: string;
  /** Location text stamped onto the watermark (line 3). */
  stampedLocationText?: string;
  /** Output dimensions after proportional resize. */
  width: number;
  height: number;
  /** Approximate byte size of the compressed JPEG. */
  sizeBytes: number;
}

export interface ActivityLog {
  id: string;
  userId: string;
  authorName: string;
  authorEmail?: string;
  categoryId: string | null;
  activityName: string;
  description: string;
  photos: ActivityPhoto[];
  /** Optional location metadata (normalized safely for older records). */
  location?: ActivityLocation;
  /** Separate ISO timestamp saved at submission time (distinct from photo watermark time). */
  createdAt: string;
  updatedAt?: string;
}

export interface UploadableDraftPhoto {
  id: string;
  blob: Blob;
  previewDataUrl: string;
  capturedAtWib: string;
  capturedAtIso: string;
  stampedActivityName: string;
  stampedLocationText: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export interface CreateActivityPayload {
  userId: string;
  categoryId: string | null;
  activityName: string;
  description: string;
  photos: UploadableDraftPhoto[];
  location: ActivityLocation;
  createdAt?: string;
}

export interface ActivityFilter {
  startDate: string; // YYYY-MM-DD or empty string
  endDate: string;   // YYYY-MM-DD or empty string
  activityName: string; // 'ALL' or specific activityName
  userId: string; // 'ALL' or specific userId (Developer only)
}

export interface MonthlySummary {
  totalReports: number;
  totalPhotos: number;
  uniqueCategories: number;
  activeDays: number;
  groupedByName: Array<{
    activityName: string;
    reportCount: number;
    photoCount: number;
    latestCreatedAt: string;
    samplePhoto: ActivityPhoto | null;
  }>;
}

export interface LegacyLocalSummary {
  count: number;
  logs: ActivityLog[];
}

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

/**
 * Cloud service contract backed by Supabase Database & Storage.
 */
export interface ActivityService {
  getCurrentProfile(): Promise<UserProfile | null>;
  listProfiles(): Promise<UserProfile[]>;
  updateProfileRole(userId: string, role: UserRole): Promise<UserProfile>;

  getCategories(): Promise<ActivityCategory[]>;
  addCategory(name: string, createdBy?: string): Promise<ActivityCategory>;
  updateCategory(id: string, newName: string): Promise<ActivityCategory>;
  deleteCategory(id: string): Promise<void>;

  getLogs(): Promise<ActivityLog[]>;
  createLog(payload: CreateActivityPayload): Promise<ActivityLog>;
  updateLogDescription(id: string, description: string): Promise<ActivityLog>;
  deleteLog(log: ActivityLog): Promise<void>;
}
