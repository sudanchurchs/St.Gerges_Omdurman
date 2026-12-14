export const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
] as const;

export const ARABIC_DAYS = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
] as const;

export const ARABIC_DAYS_SHORT = ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'] as const;

const EASTERN_TO_WESTERN: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function toWesternDigits(input: string): string {
  if (!input) return '';
  return input.replace(/[٠-٩]/g, (d) => EASTERN_TO_WESTERN[d] ?? d);
}

/**
 * Normalizes Arabic text for smart search:
 * - Strips diacritics (tashkeel) and tatweel
 * - Unifies Alef variants (أ/إ/آ/ٱ -> ا)
 * - Unifies Ta Marbuta (ة -> ه)
 * - Unifies Alef Maksura (ى -> ي)
 * - Converts Eastern Arabic numerals to Western digits
 */
export function normalizeArabic(input: string): string {
  if (!input) return '';
  return input
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => EASTERN_TO_WESTERN[d] ?? d)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseIsoDate(isoDate: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4,5})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day };
}

export function toIsoDate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats an ISO date strictly in clean Arabic WITHOUT numeric parentheticals.
 * Example: "الأحد، 13 ديسمبر 2026"
 */
export function formatArabicDateFull(isoDate: string): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return isoDate;
  const dateObj = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  const dayName = ARABIC_DAYS[dateObj.getUTCDay()];
  const monthName = ARABIC_MONTHS[parsed.month - 1];
  return `${dayName}، ${parsed.day} ${monthName} ${parsed.year}`;
}

/**
 * Clean short Arabic date without weekday or numeric parentheticals.
 * Example: "13 ديسمبر 2026"
 */
export function formatArabicDateShort(isoDate: string): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return isoDate;
  const monthName = ARABIC_MONTHS[parsed.month - 1];
  return `${parsed.day} ${monthName} ${parsed.year}`;
}

export function formatLocalTimeArabic(isoTimestamp: string): string {
  if (!isoTimestamp) return '—';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return '—';
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const suffix = hours >= 12 ? 'م' : 'ص';
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${suffix}`;
}

/**
 * Difference in whole calendar days: (isoA - isoB).
 * Positive if isoA is after isoB.
 */
export function diffCalendarDays(isoA: string, isoB: string): number | null {
  const a = parseIsoDate(isoA);
  const b = parseIsoDate(isoB);
  if (!a || !b) return null;
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msA - msB) / 86_400_000);
}

export interface CalendarCell {
  isoDate: string;
  day: number;
  inCurrentMonth: boolean;
}

/**
 * Generates a 42-cell (6-week) calendar grid for ANY year/month (open-ended, no upper year cap).
 * Week starts on Saturday or Sunday; here Sunday-first matching ARABIC_DAYS_SHORT.
 */
export function buildMonthGrid(year: number, monthIndex0: number): CalendarCell[] {
  const firstDay = new Date(Date.UTC(year, monthIndex0, 1));
  const startDow = firstDay.getUTCDay(); // 0 = Sunday
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(year, monthIndex0, 0)).getUTCDate();

  const cells: CalendarCell[] = [];

  // Leading days from previous month
  for (let i = startDow - 1; i >= 0; i--) {
    const day = prevMonthDays - i;
    const prevDate = new Date(Date.UTC(year, monthIndex0 - 1, day));
    cells.push({
      isoDate: toIsoDate(prevDate.getUTCFullYear(), prevDate.getUTCMonth() + 1, day),
      day,
      inCurrentMonth: false,
    });
  }

  // Current month days
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      isoDate: toIsoDate(year, monthIndex0 + 1, day),
      day,
      inCurrentMonth: true,
    });
  }

  // Trailing days from next month to fill 42 cells
  let nextDay = 1;
  while (cells.length < 42) {
    const nextDate = new Date(Date.UTC(year, monthIndex0 + 1, nextDay));
    cells.push({
      isoDate: toIsoDate(nextDate.getUTCFullYear(), nextDate.getUTCMonth() + 1, nextDay),
      day: nextDay,
      inCurrentMonth: false,
    });
    nextDay++;
  }

  return cells;
}

/**
 * Dynamic open-ended year options: spans from 2020 (or selectedYear - 10) up to max(currentYear, selectedYear) + 100.
 */
export function buildOpenYearRange(selectedYear: number, baseYear: number = new Date().getFullYear()): number[] {
  const minYear = Math.min(2020, baseYear - 5, selectedYear - 10);
  const maxYear = Math.max(baseYear, selectedYear) + 100;
  const years: number[] = [];
  for (let y = minYear; y <= maxYear; y++) {
    years.push(y);
  }
  return years;
}
