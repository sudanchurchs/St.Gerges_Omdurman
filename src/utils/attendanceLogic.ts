import type { AttendanceLog, Member, RegularityStatus, SpiritualKey, Tombstone } from '../types';
import { diffCalendarDays, parseIsoDate, toWesternDigits } from './arabic';

/**
 * Finds the most recent log date for a member & type STRICTLY on or before `activeDate`.
 * Logs after `activeDate` are ignored so navigating to historical dates reflects that point in time.
 */
export function getLastLogDateUpTo(
  logs: AttendanceLog[],
  memberId: string,
  type: 'attendance' | SpiritualKey,
  activeDate: string
): string | null {
  let latest: string | null = null;
  for (const log of logs) {
    if (log.memberId !== memberId || log.type !== type) continue;
    if (log.date > activeDate) continue;
    if (!latest || log.date > latest) {
      latest = log.date;
    }
  }
  return latest;
}

/**
 * Computes spiritual regularity relative to `activeDate` (ignoring logs after `activeDate`):
 * - regular (أخضر): 0 to 7 days
 * - intermittent (أصفر): 8 to 13 days
 * - irregular (أحمر): >= 14 days or never logged
 */
export function computeRegularityStatus(
  logs: AttendanceLog[],
  memberId: string,
  type: 'attendance' | SpiritualKey,
  activeDate: string
): { status: RegularityStatus; daysSince: number | null; lastDate: string | null } {
  const lastDate = getLastLogDateUpTo(logs, memberId, type, activeDate);
  if (!lastDate) {
    return { status: 'irregular', daysSince: null, lastDate: null };
  }
  const diff = diffCalendarDays(activeDate, lastDate);
  if (diff === null || diff < 0) {
    return { status: 'irregular', daysSince: null, lastDate };
  }
  if (diff <= 7) {
    return { status: 'regular', daysSince: diff, lastDate };
  }
  if (diff <= 13) {
    return { status: 'intermittent', daysSince: diff, lastDate };
  }
  return { status: 'irregular', daysSince: diff, lastDate };
}

export function hasLogOnDate(
  logs: AttendanceLog[],
  memberId: string,
  type: 'attendance' | SpiritualKey,
  date: string
): boolean {
  return logs.some((l) => l.memberId === memberId && l.type === type && l.date === date);
}

export function getMemberAttendanceSummary(
  logs: AttendanceLog[],
  memberId: string
): { totalAttendance: number; lastAttendanceDate: string | null } {
  const dates = new Set<string>();
  let latest: string | null = null;
  for (const l of logs) {
    if (l.memberId === memberId && l.type === 'attendance') {
      dates.add(l.date);
      if (!latest || l.date > latest) {
        latest = l.date;
      }
    }
  }
  return { totalAttendance: dates.size, lastAttendanceDate: latest };
}

export type AbsenceUnit = 'days' | 'weeks' | 'months' | 'years';

export function convertAbsenceDurationToDays(amount: number, unit: AbsenceUnit): number {
  const safe = Math.max(1, Math.floor(amount || 1));
  switch (unit) {
    case 'days':
      return safe;
    case 'weeks':
      return safe * 7;
    case 'months':
      return safe * 30;
    case 'years':
      return safe * 365;
  }
}

export interface AbsenteeRecord {
  member: Member;
  lastAttendanceDate: string | null;
  daysAbsent: number | null; // null means never attended
  isVisitedInCycle: boolean;
}

/**
 * Determines whether a member is currently considered "visited" in their current absence cycle.
 * If they have attended AFTER `visitedAt`, the cycle has automatically reset (returns false),
 * while `member.visitationNote` remains untouched and preserved!
 */
export function isVisitedForCurrentAbsence(
  member: Member,
  lastAttendanceDate: string | null
): boolean {
  if (!member.visitedAt) return false;
  if (lastAttendanceDate && lastAttendanceDate >= member.visitedAt) {
    return false;
  }
  return true;
}

/**
 * Filters absent members as of `referenceDate` using either a minimum day threshold or "never attended".
 * Sorts unvisited members first, visited members (line-through) below.
 */
export function getAbsentMembers(
  members: Member[],
  logs: AttendanceLog[],
  referenceDate: string,
  filter: { mode: 'threshold'; minDays: number } | { mode: 'never' }
): AbsenteeRecord[] {
  const results: AbsenteeRecord[] = [];

  for (const member of members) {
    const lastDate = getLastLogDateUpTo(logs, member.id, 'attendance', referenceDate);
    const daysAbsent = lastDate ? diffCalendarDays(referenceDate, lastDate) : null;

    let include = false;
    if (filter.mode === 'never') {
      include = lastDate === null;
    } else {
      include = daysAbsent === null || daysAbsent >= filter.minDays;
    }

    if (include) {
      results.push({
        member,
        lastAttendanceDate: lastDate,
        daysAbsent,
        isVisitedInCycle: isVisitedForCurrentAbsence(member, lastDate),
      });
    }
  }

  // Unvisited first, then visited; within each group sort by longest absence first
  results.sort((a, b) => {
    if (a.isVisitedInCycle !== b.isVisitedInCycle) {
      return a.isVisitedInCycle ? 1 : -1;
    }
    const aDays = a.daysAbsent ?? 999999;
    const bDays = b.daysAbsent ?? 999999;
    if (bDays !== aDays) return bDays - aDays;
    return a.member.name.localeCompare(b.member.name, 'ar');
  });

  return results;
}

export interface ParsedBirthday {
  day: number;
  month: number; // 1..12
  year: number | null;
}

/**
 * Parses birthday strings in DD/MM/YYYY, D/M/YYYY, YYYY-MM-DD, or DD-MM-YYYY formats.
 */
export function parseBirthdayString(raw: string): ParsedBirthday | null {
  const s = toWesternDigits((raw || '').trim()).replace(/[\/\-.]+$/, '');
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/.exec(s);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { day, month, year };
    }
  }

  // DD/MM/YYYY, D/M/YYYY, DD-MM-YYYY, DD.MM.YYYY, or DD/MM (without year)
  const dmyMatch = /^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$/.exec(s);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year: number | null = dmyMatch[3] ? Number(dmyMatch[3]) : null;
    if (year !== null && year < 100) {
      year = year > 30 ? 1900 + year : 2000 + year;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { day, month, year };
    }
  }

  return null;
}

export interface BirthdayEntry {
  member: Member;
  parsed: ParsedBirthday;
  daysUntil: number; // 0 = today, 1..365 = days until next birthday
  turningAge: number | null; // age turning on today or next birthday
  daysSince: number; // 0 = today, 1..365 = days since most recent birthday
  completedAge: number | null; // age completed on today or most recent birthday
}

export interface BirthdayWindows {
  today: BirthdayEntry[];
  pastWeek: BirthdayEntry[];
  nextWeek: BirthdayEntry[];
  upcoming30Days: BirthdayEntry[];
}

export function computeBirthdays(members: Member[], todayIso: string): BirthdayEntry[] {
  const today = parseIsoDate(todayIso);
  if (!today) return [];

  const todayMs = Date.UTC(today.year, today.month - 1, today.day);
  const entries: BirthdayEntry[] = [];

  for (const member of members) {
    const parsed = parseBirthdayString(member.birthday);
    if (!parsed) continue;

    // Forward: today or next upcoming birthday
    let nextYear = today.year;
    let nextMs = Date.UTC(nextYear, parsed.month - 1, parsed.day);
    if (nextMs < todayMs) {
      nextYear += 1;
      nextMs = Date.UTC(nextYear, parsed.month - 1, parsed.day);
    }
    const daysUntil = Math.round((nextMs - todayMs) / 86_400_000);
    const turningAge = parsed.year !== null ? nextYear - parsed.year : null;

    // Backward: today or most recent past birthday (handles Dec/Jan year wrap cleanly)
    let prevYear = today.year;
    let prevMs = Date.UTC(prevYear, parsed.month - 1, parsed.day);
    if (prevMs > todayMs) {
      prevYear -= 1;
      prevMs = Date.UTC(prevYear, parsed.month - 1, parsed.day);
    }
    const daysSince = Math.round((todayMs - prevMs) / 86_400_000);
    const completedAge = parsed.year !== null ? prevYear - parsed.year : null;

    entries.push({
      member,
      parsed,
      daysUntil,
      turningAge,
      daysSince,
      completedAge,
    });
  }

  entries.sort((a, b) => a.daysUntil - b.daysUntil || a.member.name.localeCompare(b.member.name, 'ar'));
  return entries;
}

/**
 * Partitions computed birthdays into Today, Past Week (1..7 days ago),
 * Next Week (1..7 days ahead), and Upcoming 30 Days.
 */
export function partitionBirthdaysByWindow(entries: BirthdayEntry[]): BirthdayWindows {
  const today = entries
    .filter((b) => b.daysUntil === 0)
    .sort((a, b) => a.member.name.localeCompare(b.member.name, 'ar'));

  const pastWeek = entries
    .filter((b) => b.daysSince >= 1 && b.daysSince <= 7)
    .sort((a, b) => a.daysSince - b.daysSince || a.member.name.localeCompare(b.member.name, 'ar'));

  const nextWeek = entries
    .filter((b) => b.daysUntil >= 1 && b.daysUntil <= 7)
    .sort((a, b) => a.daysUntil - b.daysUntil || a.member.name.localeCompare(b.member.name, 'ar'));

  const upcoming30Days = entries
    .filter((b) => b.daysUntil >= 1 && b.daysUntil <= 30)
    .sort((a, b) => a.daysUntil - b.daysUntil || a.member.name.localeCompare(b.member.name, 'ar'));

  return { today, pastWeek, nextWeek, upcoming30Days };
}

/**
 * Merges remote and local records while respecting Tombstones so deleted members/logs
 * NEVER resurrect during bidirectional synchronization.
 */
export function mergeWithTombstones<T extends { id: string; updatedAt?: string }>(
  localItems: T[],
  remoteItems: T[],
  tombstones: Tombstone[],
  kind: 'member' | 'log'
): T[] {
  const deletedIds = new Set(tombstones.filter((t) => t.kind === kind).map((t) => t.id));
  const map = new Map<string, T>();

  for (const item of remoteItems) {
    if (deletedIds.has(item.id)) continue;
    map.set(item.id, item);
  }
  for (const item of localItems) {
    if (deletedIds.has(item.id)) continue;
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else if (item.updatedAt && existing.updatedAt) {
      if (item.updatedAt >= existing.updatedAt) {
        map.set(item.id, item);
      }
    } else {
      map.set(item.id, item);
    }
  }

  return Array.from(map.values());
}
