import { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActivityLog,
  ActivityPhoto,
  LegacyLocalSummary,
  MonthlySummary,
} from '../types';
import {
  formatDisplayDateTimeWib,
  getIndonesianMonths,
  getMonthYearLabel,
  getWibYearMonth,
  toWibDateKey,
} from '../utils/dateWib';
import {
  buildGoogleMapsUrl,
  formatLocationWatermarkText,
  hasCoordinates,
} from '../utils/location';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PhotoLightbox } from '../components/PhotoLightbox';

interface DashboardPageProps {
  logs: ActivityLog[];
  isDeveloper: boolean;
  legacySummary: LegacyLocalSummary | null;
  isMigratingLegacy: boolean;
  onMigrateLegacy: () => Promise<void>;
  onDismissLegacy: () => void;
  onGoToCreate: () => void;
  onUpdateDescription: (id: string, description: string) => Promise<void>;
  onDeleteLog: (log: ActivityLog) => Promise<void>;
}

type ListMode = 'riwayat' | 'ringkasan';

export function DashboardPage({
  logs,
  isDeveloper,
  legacySummary,
  isMigratingLegacy,
  onMigrateLegacy,
  onDismissLegacy,
  onGoToCreate,
  onUpdateDescription,
  onDeleteLog,
}: DashboardPageProps) {
  const initialYm = useMemo(() => getWibYearMonth(new Date()), []);
  const [selectedYear, setSelectedYear] = useState(initialYm.year);
  const [selectedMonth, setSelectedMonth] = useState(initialYm.month);
  const [listMode, setListMode] = useState<ListMode>('riwayat');

  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [pendingDeleteLog, setPendingDeleteLog] = useState<ActivityLog | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [lightboxTarget, setLightboxTarget] = useState<{
    photo: ActivityPhoto;
    activityName: string;
  } | null>(null);

  const months = getIndonesianMonths();

  const monthlyLogs = useMemo(() => {
    const targetPrefix = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;
    return logs.filter((log) => toWibDateKey(log.createdAt).startsWith(targetPrefix));
  }, [logs, selectedYear, selectedMonth]);

  const summary = useMemo<MonthlySummary>(() => {
    const uniqueNames = new Set<string>();
    const activeDaySet = new Set<string>();
    let totalPhotos = 0;

    const groupMap = new Map<
      string,
      {
        activityName: string;
        reportCount: number;
        photoCount: number;
        latestCreatedAt: string;
        samplePhoto: ActivityPhoto | null;
      }
    >();

    for (const log of monthlyLogs) {
      uniqueNames.add(log.activityName);
      activeDaySet.add(toWibDateKey(log.createdAt));
      totalPhotos += log.photos.length;

      const existing = groupMap.get(log.activityName);
      if (existing) {
        existing.reportCount += 1;
        existing.photoCount += log.photos.length;
        if (new Date(log.createdAt) > new Date(existing.latestCreatedAt)) {
          existing.latestCreatedAt = log.createdAt;
          existing.samplePhoto = log.photos[0] ?? existing.samplePhoto;
        }
      } else {
        groupMap.set(log.activityName, {
          activityName: log.activityName,
          reportCount: 1,
          photoCount: log.photos.length,
          latestCreatedAt: log.createdAt,
          samplePhoto: log.photos[0] ?? null,
        });
      }
    }

    const groupedByName = Array.from(groupMap.values()).sort(
      (a, b) =>
        b.reportCount - a.reportCount ||
        a.activityName.localeCompare(b.activityName, 'id')
    );

    return {
      totalReports: monthlyLogs.length,
      totalPhotos,
      uniqueCategories: uniqueNames.size,
      activeDays: activeDaySet.size,
      groupedByName,
    };
  }, [monthlyLogs]);

  const yearOptions = useMemo(() => {
    const years = new Set<number>([
      initialYm.year - 1,
      initialYm.year,
      initialYm.year + 1,
      selectedYear,
    ]);
    for (const log of logs) {
      const y = Number(toWibDateKey(log.createdAt).slice(0, 4));
      if (y) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [logs, initialYm.year, selectedYear]);

  const shiftMonth = (delta: number) => {
    const next = new Date(selectedYear, selectedMonth + delta, 1);
    setSelectedYear(next.getFullYear());
    setSelectedMonth(next.getMonth());
  };

  const handleSaveDescription = async (logId: string) => {
    const trimmed = editingText.trim();
    if (trimmed.length < 5 || savingEdit) return;
    setSavingEdit(true);
    try {
      await onUpdateDescription(logId, trimmed);
      setEditingLogId(null);
      setEditingText('');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteLog || isDeleting) return;
    setIsDeleting(true);
    try {
      await onDeleteLog(pendingDeleteLog);
      setPendingDeleteLog(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Legacy localStorage migration notice */}
      {legacySummary && legacySummary.count > 0 && (
        <div className="bg-white border border-slate-300 rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">
              Ditemukan {legacySummary.count} data lama di browser ini
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Anda dapat memigrasikan catatan lokal lama tersebut ke akun Supabase Anda.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isMigratingLegacy}
              onClick={onDismissLegacy}
              className="min-h-[38px] px-3 text-xs font-medium text-slate-600 border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Abaikan
            </button>
            <button
              type="button"
              disabled={isMigratingLegacy}
              onClick={() => void onMigrateLegacy()}
              className="min-h-[38px] px-3.5 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-50"
            >
              {isMigratingLegacy ? 'Memigrasikan...' : 'Migrasikan ke Cloud'}
            </button>
          </div>
        </div>
      )}

      {/* Page Header & Month Selector */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Dashboard Kegiatan
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {isDeveloper
              ? `Ringkasan seluruh pengguna periode ${getMonthYearLabel(selectedYear, selectedMonth)}.`
              : `Ringkasan dokumentasi periode ${getMonthYearLabel(selectedYear, selectedMonth)}.`}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <div className="flex items-center bg-white border border-slate-200 rounded-md h-[42px]">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Bulan sebelumnya"
              className="w-10 h-full flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-l-md transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <select
              aria-label="Pilih bulan"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="h-full px-2 bg-transparent text-sm font-medium text-slate-900 focus:outline-none cursor-pointer"
            >
              {months.map((m, idx) => (
                <option key={m} value={idx}>
                  {m}
                </option>
              ))}
            </select>

            <select
              aria-label="Pilih tahun"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="h-full px-2 bg-transparent text-sm font-mono font-medium text-slate-900 tabular-nums focus:outline-none cursor-pointer"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Bulan berikutnya"
              className="w-10 h-full flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-r-md transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onGoToCreate}
            className="hidden sm:inline-flex min-h-[42px] px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-md hover:bg-teal-800 items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Kegiatan</span>
          </button>
        </div>
      </div>

      {/* 4 Summary Metric Cards */}
      <section aria-label="Ringkasan angka bulanan" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <p className="text-xs font-medium text-slate-500">Total Laporan Bulan Ini</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 tabular-nums mt-2">
            {summary.totalReports}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <p className="text-xs font-medium text-slate-500">Total Foto Terdokumentasi</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 tabular-nums mt-2">
            {summary.totalPhotos}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <p className="text-xs font-medium text-slate-500">Jenis Kegiatan Berbeda</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 tabular-nums mt-2">
            {summary.uniqueCategories}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <p className="text-xs font-medium text-slate-500">Hari Aktif Mencatat</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 tabular-nums mt-2">
            {summary.activeDays}
          </p>
        </div>
      </section>

      {/* Activity List / Monthly Recap Section */}
      <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 py-3.5 sm:px-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Kegiatan Bulan Ini
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Daftar riwayat kronologis lengkap dengan informasi lokasi dan foto timestamp.
            </p>
          </div>

          <div className="inline-flex p-1 bg-slate-100 rounded-md self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setListMode('riwayat')}
              className={`min-h-[34px] px-3 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                listMode === 'riwayat'
                  ? 'bg-white text-slate-900 border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Riwayat Terbaru
            </button>
            <button
              type="button"
              onClick={() => setListMode('ringkasan')}
              className={`min-h-[34px] px-3 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                listMode === 'ringkasan'
                  ? 'bg-white text-slate-900 border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Per Jenis Kegiatan
            </button>
          </div>
        </div>

        {monthlyLogs.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-slate-800">
              Belum ada kegiatan tercatat pada {getMonthYearLabel(selectedYear, selectedMonth)}.
            </p>
            <p className="text-sm text-slate-500 mt-1">
              Mulai catat jadwal kegiatan pertama Anda beserta lokasi GPS dan foto timestamp.
            </p>
            <button
              type="button"
              onClick={onGoToCreate}
              className="mt-4 inline-flex min-h-[42px] px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-md hover:bg-teal-800 items-center gap-2 transition-colors"
            >
              <Camera className="w-4 h-4" />
              <span>Catat Kegiatan Sekarang</span>
            </button>
          </div>
        ) : listMode === 'riwayat' ? (
          <ul className="divide-y divide-slate-200">
            {monthlyLogs.map((log) => {
              const coverPhoto = log.photos[0] ?? null;
              const isEditing = editingLogId === log.id;
              const mapsUrl = buildGoogleMapsUrl(log.location);
              const locationLabel = formatLocationWatermarkText(log.location);
              const coordsPresent = hasCoordinates(log.location);

              return (
                <li key={log.id} className="p-4 sm:px-5 flex flex-col sm:flex-row gap-4">
                  {/* Small Thumbnail */}
                  <div className="flex items-start gap-3 sm:block shrink-0">
                    {coverPhoto ? (
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxTarget({
                            photo: coverPhoto,
                            activityName: log.activityName,
                          })
                        }
                        className="relative w-24 sm:w-28 aspect-[4/3] rounded overflow-hidden bg-slate-100 border border-slate-200 block shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                        aria-label={`Lihat foto ${log.activityName}`}
                      >
                        <img
                          src={coverPhoto.dataUrl}
                          alt={log.activityName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ) : (
                      <div className="w-24 sm:w-28 aspect-[4/3] rounded bg-slate-100 border border-slate-200 flex items-center justify-center text-xs text-slate-400">
                        Tanpa foto
                      </div>
                    )}

                    {/* Mobile title beside thumbnail */}
                    <div className="sm:hidden min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                        {log.activityName}
                      </h3>
                      <p className="text-xs font-mono text-slate-500 tabular-nums mt-1">
                        {formatDisplayDateTimeWib(log.createdAt)}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {isDeveloper ? `${log.authorName} · ` : ''}
                        {log.photos.length} foto
                      </p>
                    </div>
                  </div>

                  {/* Details */}
                  <div className="flex-1 min-w-0">
                    <div className="hidden sm:flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {log.activityName}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                          <span className="font-mono tabular-nums">
                            {formatDisplayDateTimeWib(log.createdAt)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{log.photos.length} foto</span>
                          {isDeveloper && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-700 font-medium">{log.authorName}</span>
                            </>
                          )}
                        </p>
                      </div>

                      {!isEditing && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLogId(log.id);
                              setEditingText(log.description);
                            }}
                            aria-label={`Ubah deskripsi ${log.activityName}`}
                            className="w-9 h-9 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteLog(log)}
                            aria-label={`Hapus laporan ${log.activityName}`}
                            className="w-9 h-9 flex items-center justify-center rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="mt-2 space-y-2">
                        <textarea
                          rows={3}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-teal-700 rounded-md text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-700"
                          placeholder="Tulis deskripsi kegiatan..."
                        />
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span
                            className={`text-xs tabular-nums ${
                              editingText.trim().length < 5
                                ? 'text-red-600'
                                : 'text-slate-500'
                            }`}
                          >
                            {editingText.trim().length} karakter (min. 5)
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingLogId(null);
                                setEditingText('');
                              }}
                              className="min-h-[36px] px-3 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Batal</span>
                            </button>
                            <button
                              type="button"
                              disabled={savingEdit || editingText.trim().length < 5}
                              onClick={() => void handleSaveDescription(log.id)}
                              className="min-h-[36px] px-3 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-50 flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{savingEdit ? 'Menyimpan...' : 'Simpan'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="text-sm text-slate-600 mt-1.5 leading-relaxed line-clamp-2">
                          {log.description}
                        </p>

                        {/* Clean unboxed location metadata */}
                        <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-600 flex-wrap">
                          <MapPin
                            className={`w-3.5 h-3.5 shrink-0 ${
                              coordsPresent ? 'text-teal-700' : 'text-slate-400'
                            }`}
                          />
                          <span className="truncate max-w-full">{locationLabel}</span>
                          {log.location?.accuracy !== undefined && coordsPresent && (
                            <span className="font-mono text-slate-400 tabular-nums">
                              (±{log.location.accuracy}m)
                            </span>
                          )}
                          {mapsUrl && (
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-teal-700 hover:underline font-medium ml-1"
                            >
                              <span>Maps</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>

                        {/* Extra thumbnails row when > 1 photo */}
                        {log.photos.length > 1 && (
                          <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                            {log.photos.slice(1).map((extra, idx) => (
                              <button
                                key={extra.id}
                                type="button"
                                onClick={() =>
                                  setLightboxTarget({
                                    photo: extra,
                                    activityName: log.activityName,
                                  })
                                }
                                className="w-12 aspect-[4/3] rounded overflow-hidden border border-slate-200 bg-slate-100 hover:border-teal-700 transition-colors"
                                aria-label={`Lihat foto ${idx + 2} ${log.activityName}`}
                              >
                                <img
                                  src={extra.dataUrl}
                                  alt={`${log.activityName} foto ${idx + 2}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Mobile action buttons */}
                        <div className="flex sm:hidden items-center gap-2 mt-3 pt-2.5 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLogId(log.id);
                              setEditingText(log.description);
                            }}
                            className="min-h-[36px] px-3 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 inline-flex items-center gap-1.5"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit Deskripsi</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteLog(log)}
                            className="min-h-[36px] px-3 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 inline-flex items-center gap-1.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <ul className="divide-y divide-slate-200">
            {summary.groupedByName.map((group) => (
              <li
                key={group.activityName}
                className="px-4 py-3.5 sm:px-5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {group.samplePhoto ? (
                    <img
                      src={group.samplePhoto.dataUrl}
                      alt={group.activityName}
                      referrerPolicy="no-referrer"
                      className="w-12 aspect-[4/3] rounded object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-12 aspect-[4/3] rounded bg-slate-100 border border-slate-200 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 truncate">
                      {group.activityName}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      Terakhir: {formatDisplayDateTimeWib(group.latestCreatedAt)}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold font-mono text-slate-900 tabular-nums">
                    {group.reportCount}× laporan
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    {group.photoCount} foto
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        isOpen={pendingDeleteLog !== null}
        title="Hapus Laporan Kegiatan?"
        description={
          pendingDeleteLog
            ? `Laporan "${pendingDeleteLog.activityName}" beserta ${pendingDeleteLog.photos.length} foto di cloud Storage akan dihapus permanen.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDeleteLog(null)}
        isBusy={isDeleting}
      />

      <PhotoLightbox
        photo={lightboxTarget?.photo ?? null}
        activityName={lightboxTarget?.activityName ?? ''}
        onClose={() => setLightboxTarget(null)}
      />
    </div>
  );
}
