import type { MinistryStage } from '../types';
import { ARABIC_MONTHS, toWesternDigits } from './arabic';

/**
 * Returns the exact number of calendar days for a given month (1..12) and optional year.
 * When year is null (day/month-only birthday), February allows 29 days.
 */
export function getDaysInMonth(month: number, year: number | null): number {
  if (month < 1 || month > 12) return 31;
  if (month === 2) {
    if (year === null) return 29;
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return isLeap ? 29 : 28;
  }
  if (month === 4 || month === 6 || month === 9 || month === 11) {
    return 30;
  }
  return 31;
}

/**
 * Smart live auto-slash formatter for ultra-fast keyboard birthday entry:
 * - Converts Eastern Arabic numerals (٠-٩) to Western digits (0-9)
 * - Fully accepts single-digit months (1..9 without leading 0) AND two-digit months (01..12):
 *   * Typing "15/5/2010", "1552010", or "15" -> "5" -> "2010" formats cleanly to "15/5/2010"
 *   * Typing "5/6/2011" or "5" -> "6" -> "2011" formats cleanly to "5/6/2011"
 *   * Typing "15/1/2010", "15/05/2010", or "15052010" all work cleanly
 * - Collapses accidental duplicate slashes ("//") when a user also presses "/" manually
 * - Backspace over a slash never traps the cursor
 */
export function formatBirthdayTyping(nextRaw: string, prevValue: string): string {
  const western = toWesternDigits(nextRaw || '').replace(/[\-.]/g, '/');
  const prevWestern = toWesternDigits(prevValue || '').replace(/[\-.]/g, '/');
  const isDeleting = western.length < prevWestern.length;

  // Keep only digits and forward slashes; collapse duplicate slashes & strip leading slashes
  const cleaned = western
    .replace(/[^\d/]/g, '')
    .replace(/\/{2,}/g, '/')
    .replace(/^\/+/, '');
  if (!cleaned) return '';

  // Handle input that already contains slashes
  if (cleaned.includes('/')) {
    const rawParts = cleaned.split('/');
    const dPart = (rawParts[0] ?? '').slice(0, 2);
    const mPart = (rawParts[1] ?? '').slice(0, 2);
    const yPart = (rawParts[2] ?? '').slice(0, 4);

    if (rawParts.length === 2) {
      if (!mPart) {
        return `${dPart}/`;
      }
      // If user typed 2 digits in month > 12 (e.g. "1" for Jan followed immediately by "9" -> "19"),
      // split into single-digit month + start of year!
      if (mPart.length === 2 && Number(mPart) > 12) {
        return `${dPart}/${mPart[0]}/${mPart[1]}`;
      }
      if (!isDeleting) {
        // Single-digit month 2..9 cannot have a second month digit -> auto-advance with "/"
        if (mPart.length === 1 && Number(mPart) >= 2 && Number(mPart) <= 9) {
          return `${dPart}/${mPart}/`;
        }
        // Two-digit month (01..09 or 10..12) -> auto-advance with "/"
        if (mPart.length === 2) {
          return `${dPart}/${mPart}/`;
        }
      }
      return `${dPart}/${mPart}`;
    }

    // 3+ parts -> cap at D(D)/M(M)/YYYY
    return `${dPart}/${mPart}/${yPart}`;
  }

  // Pure digit stream (e.g., typing or pasting "1552010", "15052010", "562011", "1512010")
  const digits = cleaned.slice(0, 8);

  // Determine day length (1 digit if 4..9 because max day is 31, otherwise up to 2 digits)
  if (digits.length === 1) {
    if (!isDeleting && Number(digits) >= 4) {
      return `${digits}/`;
    }
    return digits;
  }

  let dayLen = 2;
  if (Number(digits[0]) >= 4 || Number(digits.slice(0, 2)) > 31) {
    dayLen = 1;
  }

  const d = digits.slice(0, dayLen);
  const rest = digits.slice(dayLen);

  if (!rest) {
    if (!isDeleting && dayLen === 2) {
      return `${d}/`;
    }
    return d;
  }

  // Determine month length from remaining digits (supports 1..9 without leading zero!)
  let monthLen = 1;
  if (rest.length === 1) {
    if (!isDeleting && Number(rest) >= 2 && Number(rest) <= 9) {
      return `${d}/${rest}/`;
    }
    return `${d}/${rest}`;
  }

  const firstM = Number(rest[0]);
  const twoM = Number(rest.slice(0, 2));
  if (firstM >= 2 && firstM <= 9) {
    // Months 2..9 are always single-digit when not zero-padded
    monthLen = 1;
  } else if (firstM === 0 && twoM >= 1 && twoM <= 9) {
    // Explicit zero-padded month 01..09
    monthLen = 2;
  } else if (firstM === 1) {
    // Could be "1" + 4-digit year (e.g. "12010" -> month 1, year 2010) OR 2-digit month "10".."12"
    const tailIfSingle = rest.slice(1);
    const tailYear = Number(tailIfSingle);
    if (
      rest.length === 5 &&
      tailIfSingle.length === 4 &&
      tailYear >= 1900 &&
      tailYear <= 2100
    ) {
      monthLen = 1;
    } else if (twoM >= 10 && twoM <= 12) {
      monthLen = 2;
    } else {
      monthLen = 1;
    }
  }

  const m = rest.slice(0, monthLen);
  const y = rest.slice(monthLen, monthLen + 4);

  if (!y) {
    if (!isDeleting && (monthLen === 2 || (monthLen === 1 && Number(m) >= 2))) {
      return `${d}/${m}/`;
    }
    return `${d}/${m}`;
  }

  return `${d}/${m}/${y}`;
}

/**
 * Composes a clean D/M/YYYY (or D/M when year is null) string from numeric parts
 * without forcing leading zeros on single-digit days or months (1..9).
 */
export function composeBirthdayValue(
  day: number | null,
  month: number | null,
  year: number | null
): string {
  if (!day || !month || month < 1 || month > 12) return '';
  const safeYear =
    year !== null && Number.isFinite(year) && year >= 1900 && year <= 2100 ? Math.floor(year) : null;
  const maxDay = getDaysInMonth(month, safeYear);
  const safeDay = Math.min(Math.max(1, Math.floor(day)), maxDay);

  const dStr = String(safeDay);
  const mStr = String(Math.floor(month));
  if (safeYear !== null) {
    return `${dStr}/${mStr}/${safeYear}`;
  }
  return `${dStr}/${mStr}`;
}

/**
 * Formats a human-readable Arabic preview of the selected birthday, e.g. "15 مايو 2010" or "15 مايو".
 */
export function formatBirthdayArabicPreview(
  day: number | null,
  month: number | null,
  year: number | null
): string {
  if (!day || !month || month < 1 || month > 12) return '';
  const safeYear =
    year !== null && Number.isFinite(year) && year >= 1900 && year <= 2100 ? Math.floor(year) : null;
  const maxDay = getDaysInMonth(month, safeYear);
  const safeDay = Math.min(Math.max(1, Math.floor(day)), maxDay);
  const monthName = ARABIC_MONTHS[month - 1];
  return safeYear ? `${safeDay} ${monthName} ${safeYear}` : `${safeDay} ${monthName}`;
}

/**
 * Full descending list of selectable birth years (from currentYear down to 1935).
 */
export function buildBirthdayYearOptions(currentYear: number = new Date().getFullYear()): number[] {
  const top = Math.max(2026, currentYear);
  const years: number[] = [];
  for (let y = top; y >= 1935; y--) {
    years.push(y);
  }
  return years;
}

/**
 * One-tap suggested birth years tailored to each family's ministry stage so servants
 * never have to scroll through decades of calendar months.
 */
export function getSuggestedBirthYears(
  stageGroup: MinistryStage = 'elementary',
  currentYear: number = new Date().getFullYear()
): number[] {
  switch (stageGroup) {
    case 'elementary':
      return [
        currentYear - 5,
        currentYear - 6,
        currentYear - 7,
        currentYear - 8,
        currentYear - 9,
        currentYear - 10,
        currentYear - 11,
        currentYear - 12,
      ];
    case 'youth_school':
      return [
        currentYear - 12,
        currentYear - 13,
        currentYear - 14,
        currentYear - 15,
        currentYear - 16,
        currentYear - 17,
        currentYear - 18,
      ];
    case 'university_meetings':
      return [
        currentYear - 19,
        currentYear - 20,
        currentYear - 22,
        currentYear - 24,
        currentYear - 26,
        currentYear - 30,
        currentYear - 35,
      ];
  }
}
