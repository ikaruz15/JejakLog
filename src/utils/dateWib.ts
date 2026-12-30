const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const INDONESIAN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const WIB_TIMEZONE = 'Asia/Jakarta';

function getWibParts(date: Date): {
  day: string;
  month: string;
  year: string;
  hour: string;
  minute: string;
  second: string;
} {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: WIB_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes): string => {
    const found = parts.find((p) => p.type === type);
    return found ? found.value : '00';
  };

  let hour = lookup('hour');
  if (hour === '24') {
    hour = '00';
  }

  return {
    day: lookup('day'),
    month: lookup('month'),
    year: lookup('year'),
    hour,
    minute: lookup('minute'),
    second: lookup('second'),
  };
}

/**
 * Formats a Date into exact "DD/MM/YYYY HH:mm:ss WIB" format using Asia/Jakarta timezone.
 */
export function formatWibTimestamp(date: Date = new Date()): string {
  const p = getWibParts(date);
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second} WIB`;
}

/**
 * Formats an ISO string into concise display date/time in WIB, e.g. "29 Des 2026 · 09:15 WIB".
 */
export function formatDisplayDateTimeWib(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  const p = getWibParts(date);
  const monthIdx = Math.max(0, Math.min(11, Number(p.month) - 1));
  return `${Number(p.day)} ${INDONESIAN_MONTHS_SHORT[monthIdx]} ${p.year} · ${p.hour}:${p.minute} WIB`;
}

/**
 * Formats a YYYY-MM-DD string into readable Indonesian date, e.g. "29 Desember 2026".
 */
export function formatDateLongId(dateStr: string): string {
  if (!dateStr) return '-';
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;
  const day = Number(dayStr);
  if (!year || monthIdx < 0 || monthIdx > 11 || !day) {
    return dateStr;
  }
  return `${day} ${INDONESIAN_MONTHS[monthIdx]} ${year}`;
}

/**
 * Extracts YYYY-MM-DD in WIB timezone from an ISO string.
 */
export function toWibDateKey(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const p = getWibParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

/**
 * Returns { year, month } (month 0-indexed) in WIB timezone for a given Date.
 */
export function getWibYearMonth(date: Date = new Date()): { year: number; month: number } {
  const p = getWibParts(date);
  return {
    year: Number(p.year),
    month: Number(p.month) - 1,
  };
}

/**
 * Returns Indonesian month label e.g. "Desember 2026".
 */
export function getMonthYearLabel(year: number, monthIndex: number): string {
  const safeMonth = Math.max(0, Math.min(11, monthIndex));
  return `${INDONESIAN_MONTHS[safeMonth]} ${year}`;
}

export function getIndonesianMonths(): readonly string[] {
  return INDONESIAN_MONTHS;
}

/**
 * Returns the start and end YYYY-MM-DD strings for a given month.
 */
export function getMonthDateRange(year: number, monthIndex: number): {
  startDate: string;
  endDate: string;
} {
  const mm = String(monthIndex + 1).padStart(2, '0');
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return {
    startDate: `${year}-${mm}-01`,
    endDate: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
