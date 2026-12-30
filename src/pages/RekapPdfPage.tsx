import { useMemo, useState } from 'react';
import { ExternalLink, MapPin, Printer, RotateCcw } from 'lucide-react';
import type {
  ActivityCategory,
  ActivityFilter,
  ActivityLog,
  ActivityPhoto,
  UserProfile,
} from '../types';
import {
  formatDateLongId,
  formatDisplayDateTimeWib,
  formatWibTimestamp,
  getMonthDateRange,
  getWibYearMonth,
  toWibDateKey,
} from '../utils/dateWib';
import {
  buildGoogleMapsUrl,
  formatLocationWatermarkText,
  hasCoordinates,
} from '../utils/location';
import { PhotoLightbox } from '../components/PhotoLightbox';

interface RekapPdfPageProps {
  logs: ActivityLog[];
  categories: ActivityCategory[];
  isDeveloper: boolean;
  profiles: UserProfile[];
}

export function RekapPdfPage({
  logs,
  categories,
  isDeveloper,
  profiles,
}: RekapPdfPageProps) {
  const defaultRange = useMemo(() => {
    const { year, month } = getWibYearMonth(new Date());
    return getMonthDateRange(year, month);
  }, []);

  const [filter, setFilter] = useState<ActivityFilter>({
    startDate: defaultRange.startDate,
    endDate: defaultRange.endDate,
    activityName: 'ALL',
    userId: 'ALL',
  });

  const [lightboxTarget, setLightboxTarget] = useState<{
    photo: ActivityPhoto;
    activityName: string;
  } | null>(null);

  const activityFilterOptions = useMemo(() => {
    const set = new Set<string>();
    for (const cat of categories) set.add(cat.name);
    for (const log of logs) set.add(log.activityName);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [categories, logs]);

  const userFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of profiles) {
      map.set(p.id, p.username ? `${p.fullName} (@${p.username})` : p.fullName);
    }
    for (const log of logs) {
      if (!map.has(log.userId)) {
        map.set(log.userId, log.authorName);
      }
    }
    return Array.from(map.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id'));
  }, [profiles, logs]);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const dateKey = toWibDateKey(log.createdAt);
      if (filter.startDate && dateKey < filter.startDate) return false;
      if (filter.endDate && dateKey > filter.endDate) return false;
      if (filter.activityName !== 'ALL' && log.activityName !== filter.activityName) {
        return false;
      }
      if (isDeveloper && filter.userId !== 'ALL' && log.userId !== filter.userId) {
        return false;
      }
      return true;
    });
  }, [logs, filter, isDeveloper]);

  const totalMatchingPhotos = useMemo(
    () => filteredLogs.reduce((acc, log) => acc + log.photos.length, 0),
    [filteredLogs]
  );

  const printedAtLabel = formatWibTimestamp(new Date());

  const periodLabel = useMemo(() => {
    if (filter.startDate && filter.endDate) {
      return `${formatDateLongId(filter.startDate)} – ${formatDateLongId(filter.endDate)}`;
    }
    if (filter.startDate) {
      return `Mulai ${formatDateLongId(filter.startDate)}`;
    }
    if (filter.endDate) {
      return `Sampai ${formatDateLongId(filter.endDate)}`;
    }
    return 'Semua Periode';
  }, [filter.startDate, filter.endDate]);

  const selectedUserLabel = useMemo(() => {
    if (!isDeveloper || filter.userId === 'ALL') return 'Semua Pengguna';
    return userFilterOptions.find((u) => u.id === filter.userId)?.label ?? 'Pengguna';
  }, [isDeveloper, filter.userId, userFilterOptions]);

  const handleReset = () => {
    setFilter({
      startDate: '',
      endDate: '',
      activityName: 'ALL',
      userId: 'ALL',
    });
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 print:space-y-0">
      {/* Screen-only Header & Print Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Rekap & PDF
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Filter laporan berdasarkan tanggal, kegiatan{isDeveloper ? ', atau pengguna' : ''}, lalu cetak sebagai PDF A4 Portrait.
          </p>
        </div>

        <button
          type="button"
          disabled={filteredLogs.length === 0}
          onClick={handlePrint}
          className="min-h-[44px] px-5 py-2.5 bg-teal-700 text-white text-sm font-semibold rounded-md hover:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
        >
          <Printer className="w-4 h-4" />
          <span>Unduh / Cetak PDF</span>
        </button>
      </div>

      {/* Screen-only Filters Card */}
      <section
        aria-label="Filter laporan"
        className="bg-white border border-slate-200 rounded-md p-4 sm:p-5 space-y-4 print:hidden"
      >
        <div
          className={`grid grid-cols-1 gap-3.5 ${
            isDeveloper ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
          }`}
        >
          <div className="space-y-1.5">
            <label
              htmlFor="filter-start-date"
              className="block text-xs font-semibold text-slate-700"
            >
              Dari Tanggal
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={filter.startDate}
              onChange={(e) => setFilter((prev) => ({ ...prev, startDate: e.target.value }))}
              className="w-full min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-md text-sm font-mono text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="filter-end-date"
              className="block text-xs font-semibold text-slate-700"
            >
              Sampai Tanggal
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={filter.endDate}
              onChange={(e) => setFilter((prev) => ({ ...prev, endDate: e.target.value }))}
              className="w-full min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-md text-sm font-mono text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="filter-activity-name"
              className="block text-xs font-semibold text-slate-700"
            >
              Nama Kegiatan
            </label>
            <select
              id="filter-activity-name"
              value={filter.activityName}
              onChange={(e) => setFilter((prev) => ({ ...prev, activityName: e.target.value }))}
              className="w-full min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
            >
              <option value="ALL">Semua Kegiatan</option>
              {activityFilterOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          {isDeveloper && (
            <div className="space-y-1.5">
              <label
                htmlFor="filter-user-id"
                className="block text-xs font-semibold text-slate-700"
              >
                Akun Pengguna
              </label>
              <select
                id="filter-user-id"
                value={filter.userId}
                onChange={(e) => setFilter((prev) => ({ ...prev, userId: e.target.value }))}
                className="w-full min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-md text-sm text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              >
                <option value="ALL">Semua Pengguna</option>
                {userFilterOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-slate-700">
            Menampilkan{' '}
            <strong className="font-mono font-semibold text-slate-900 tabular-nums">
              {filteredLogs.length}
            </strong>{' '}
            laporan ·{' '}
            <strong className="font-mono font-semibold text-slate-900 tabular-nums">
              {totalMatchingPhotos}
            </strong>{' '}
            foto dokumentasi
          </p>

          <button
            type="button"
            onClick={handleReset}
            className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 self-start sm:self-auto transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filter</span>
          </button>
        </div>
      </section>

      {/* Printable A4 Portrait Report Preview */}
      <article className="print-report-root bg-white border border-slate-200 rounded-md p-5 sm:p-8 print:p-0 print:border-0">
        {/* Report Header */}
        <header className="pb-4 mb-6 border-b-2 border-slate-900">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
            Laporan Dokumentasi Kegiatan
          </h2>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-xs text-slate-700">
            <div className="flex gap-2">
              <span className="text-slate-500 w-28 shrink-0">Periode Tanggal</span>
              <span className="font-medium text-slate-900">: {periodLabel}</span>
            </div>
            <div className="flex gap-2">
              <span className="text-slate-500 w-28 shrink-0">Tanggal Cetak</span>
              <span className="font-mono text-slate-900 tabular-nums">: {printedAtLabel}</span>
            </div>
            <div className="flex gap-2">
              <span className="text-slate-500 w-28 shrink-0">Filter Kegiatan</span>
              <span className="font-medium text-slate-900">
                : {filter.activityName === 'ALL' ? 'Semua Kegiatan' : filter.activityName}
              </span>
            </div>
            <div className="flex gap-2">
              <span className="text-slate-500 w-28 shrink-0">Total Laporan</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                : {filteredLogs.length} laporan ({totalMatchingPhotos} foto)
              </span>
            </div>
            {isDeveloper && (
              <div className="flex gap-2 sm:col-span-2">
                <span className="text-slate-500 w-28 shrink-0">Filter Pengguna</span>
                <span className="font-medium text-slate-900">: {selectedUserLabel}</span>
              </div>
            )}
          </div>
        </header>

        {/* Report Body */}
        {filteredLogs.length === 0 ? (
          <div className="py-12 text-center print:py-8">
            <p className="text-sm font-medium text-slate-800">
              Tidak ada data laporan yang cocok dengan filter aktif.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Sesuaikan rentang tanggal atau pilih "Reset Filter" untuk menampilkan semua laporan.
            </p>
          </div>
        ) : (
          <div className="space-y-6 print:space-y-5">
            {filteredLogs.map((log, index) => {
              const mapsUrl = buildGoogleMapsUrl(log.location);
              const locationText = formatLocationWatermarkText(log.location);
              const coordsOk = hasCoordinates(log.location);

              return (
                <section
                  key={log.id}
                  className="print-item pb-5 border-b border-slate-200 last:border-b-0 last:pb-0"
                >
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                    <h3 className="text-sm sm:text-[15px] font-bold text-slate-900">
                      {index + 1}. {log.activityName}
                    </h3>
                    <p className="text-xs font-mono text-slate-600 tabular-nums shrink-0">
                      {formatDisplayDateTimeWib(log.createdAt)}
                      {isDeveloper ? ` · ${log.authorName}` : ''}
                    </p>
                  </div>

                  <p className="text-sm text-slate-700 mt-2 leading-relaxed">
                    {log.description}
                  </p>

                  {/* Location line: clickable Google Maps link on screen, plain text on print */}
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-600 flex-wrap">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{locationText}</span>
                    {log.location?.accuracy !== undefined && coordsOk && (
                      <span className="font-mono text-slate-500 tabular-nums">
                        (±{log.location.accuracy}m)
                      </span>
                    )}
                    {mapsUrl && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="print:hidden inline-flex items-center gap-1 text-teal-700 hover:underline font-medium ml-1"
                      >
                        <span>Buka Google Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {log.photos.length > 0 && (
                    <div className="print-photo-grid grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-3 mt-3.5">
                      {log.photos.slice(0, 3).map((photo, photoIdx) => (
                        <figure key={photo.id} className="m-0">
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxTarget({
                                photo,
                                activityName: log.activityName,
                              })
                            }
                            className="relative w-full aspect-[4/3] overflow-hidden rounded border border-slate-200 bg-slate-100 block print:pointer-events-none"
                            aria-label={`Lihat foto ${photoIdx + 1} ${log.activityName}`}
                          >
                            <img
                              src={photo.dataUrl}
                              alt={`${log.activityName} foto ${photoIdx + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </button>
                          <figcaption className="text-[11px] font-mono text-slate-500 tabular-nums mt-1">
                            Foto {photoIdx + 1} · {photo.capturedAtWib}
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </article>

      <PhotoLightbox
        photo={lightboxTarget?.photo ?? null}
        activityName={lightboxTarget?.activityName ?? ''}
        onClose={() => setLightboxTarget(null)}
      />
    </div>
  );
}
