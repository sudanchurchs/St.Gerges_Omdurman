import type {
  AbsenceAlertThreshold,
  AppNotificationItem,
  AttendanceLog,
  FamilyConfig,
  FamilyNotificationSetting,
  Member,
  NotificationPreferencesMap,
} from '../types';
import { formatArabicDateShort, parseIsoDate, toIsoDate } from './arabic';
import { computeBirthdays, getAbsentMembers } from './attendanceLogic';

export const NOTIF_PREFS_STORAGE_KEY = 'stgeorge_omdurman_notif_prefs_v1';
export const NOTIF_READ_STORAGE_KEY = 'stgeorge_omdurman_notif_read_v1';
export const NOTIF_SENT_STORAGE_KEY = 'stgeorge_omdurman_notif_sent_v1';

export const ABSENCE_THRESHOLD_OPTIONS: ReadonlyArray<{
  days: AbsenceAlertThreshold;
  label: string;
  shortLabel: string;
}> = [
  { days: 7, label: 'أسبوع (7 أيام)', shortLabel: 'أسبوع' },
  { days: 14, label: 'أسبوعين (14 يوماً)', shortLabel: 'أسبوعين' },
  { days: 21, label: '3 أسابيع (21 يوماً)', shortLabel: '3 أسابيع' },
  { days: 30, label: 'شهر (30 يوماً)', shortLabel: 'شهر' },
];

export const BIRTHDAY_LOOKAHEAD_OPTIONS: ReadonlyArray<{
  days: 0 | 3 | 7 | 14;
  label: string;
}> = [
  { days: 0, label: 'اليوم فقط' },
  { days: 3, label: 'اليوم وخلال 3 أيام' },
  { days: 7, label: 'اليوم وخلال أسبوع' },
  { days: 14, label: 'اليوم وخلال أسبوعين' },
];

export function createDefaultFamilyNotificationSetting(): FamilyNotificationSetting {
  return {
    enabled: false,
    birthdaysEnabled: true,
    birthdayDaysAhead: 7,
    visitationEnabled: true,
    absenceDaysThreshold: 14,
    includeNeverAttended: true,
  };
}

export function getFamilyNotificationSetting(
  prefs: NotificationPreferencesMap,
  familyId: string
): FamilyNotificationSetting {
  const existing = prefs[familyId];
  if (!existing) return createDefaultFamilyNotificationSetting();
  const validDays: AbsenceAlertThreshold[] = [7, 14, 21, 30];
  const validLookahead: Array<0 | 3 | 7 | 14> = [0, 3, 7, 14];
  return {
    enabled: Boolean(existing.enabled),
    birthdaysEnabled: existing.birthdaysEnabled !== false,
    birthdayDaysAhead: validLookahead.includes(existing.birthdayDaysAhead) ? existing.birthdayDaysAhead : 7,
    visitationEnabled: existing.visitationEnabled !== false,
    absenceDaysThreshold: validDays.includes(existing.absenceDaysThreshold) ? existing.absenceDaysThreshold : 14,
    includeNeverAttended: existing.includeNeverAttended !== false,
  };
}

export function describeAbsenceBucket(daysAbsent: number | null): string {
  if (daysAbsent === null) return 'لم يُسجّل حضور بعد';
  if (daysAbsent >= 30) {
    const months = Math.floor(daysAbsent / 30);
    return months === 1 ? `غائب منذ شهر (${daysAbsent} يوماً)` : `غائب منذ ${months} أشهر (${daysAbsent} يوماً)`;
  }
  if (daysAbsent >= 21) return `غائب منذ 3 أسابيع (${daysAbsent} يوماً)`;
  if (daysAbsent >= 14) return `غائب منذ أسبوعين (${daysAbsent} يوماً)`;
  if (daysAbsent >= 7) return `غائب منذ أسبوع (${daysAbsent} يوماً)`;
  return `غائب منذ ${daysAbsent} أيام`;
}

/**
 * Computes all active alerts (birthdays + visitation/absence) for a single family
 * given its notification setting. Pure & deterministic for unit testing.
 */
export function computeFamilyNotifications(
  family: FamilyConfig,
  familyMembers: Member[],
  familyLogs: AttendanceLog[],
  todayIso: string,
  setting: FamilyNotificationSetting
): AppNotificationItem[] {
  if (!setting.enabled) return [];

  const items: AppNotificationItem[] = [];

  // 1) Birthday notifications
  if (setting.birthdaysEnabled) {
    const birthdays = computeBirthdays(familyMembers, todayIso);
    const todayParsed = parseIsoDate(todayIso);
    for (const b of birthdays) {
      if (b.daysUntil > setting.birthdayDaysAhead) continue;
      const isToday = b.daysUntil === 0;
      const nextBirthdayIso = (() => {
        if (!todayParsed) return todayIso;
        const dt = new Date(
          Date.UTC(todayParsed.year, todayParsed.month - 1, todayParsed.day + b.daysUntil)
        );
        return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
      })();
      const title = isToday
        ? `الليلة عيد ميلاد ${b.member.name} 🎂`
        : `عيد ميلاد قريب: ${b.member.name}`;
      const badgeLabel = isToday
        ? 'اليوم 🎂'
        : b.daysUntil === 1
          ? 'غداً 🎂'
          : `بعد ${b.daysUntil} أيام`;
      const agePart =
        b.turningAge !== null
          ? isToday
            ? ` — يُتم اليوم ${b.turningAge} عاماً`
            : ` — سيُتم ${b.turningAge} عاماً`
          : '';
      const body = isToday
        ? `الليلة عيد ميلاد ${b.member.name} في ${family.name}${agePart}. تواصل معه لتهنئته!`
        : `عيد ميلاد ${b.member.name} في ${family.name} يوم ${formatArabicDateShort(nextBirthdayIso)}${agePart}.`;

      items.push({
        id: `bday:${family.id}:${b.member.id}:${nextBirthdayIso}`,
        familyId: family.id,
        familyName: family.name,
        familyTheme: family.theme,
        memberId: b.member.id,
        memberName: b.member.name,
        phone: b.member.phone,
        kind: 'birthday',
        urgency: isToday ? 'high' : b.daysUntil <= 3 ? 'medium' : 'normal',
        title,
        body,
        badgeLabel,
        dateKey: todayIso,
        whatsappMessage: `كل سنة وأنت طيب يا ${b.member.name} 🎂🎉 نتمنى لك عاماً مباركاً مليئاً بالفرح والنعمة — خدام ${family.name} بكنيسة الشهيد العظيم مارجرجس بأم درمان.`,
      });
    }
  }

  // 2) Visitation / Absence notifications (1 week, 2 weeks, 3 weeks, 1 month)
  if (setting.visitationEnabled) {
    const absentCandidates = getAbsentMembers(familyMembers, familyLogs, todayIso, {
      mode: 'threshold',
      minDays: setting.absenceDaysThreshold,
    });

    for (const c of absentCandidates) {
      // Skip already visited in current absence cycle
      if (c.isVisitedInCycle) continue;
      if (!setting.includeNeverAttended && c.lastAttendanceDate === null) continue;

      const absenceText = describeAbsenceBucket(c.daysAbsent);
      const isSevere = c.daysAbsent !== null && c.daysAbsent >= 21;
      const lastDateText = c.lastAttendanceDate
        ? `آخر حضور: ${formatArabicDateShort(c.lastAttendanceDate)}`
        : 'لا يوجد حضور مسجل حتى الآن';

      items.push({
        id: `visit:${family.id}:${c.member.id}:${todayIso}`,
        familyId: family.id,
        familyName: family.name,
        familyTheme: family.theme,
        memberId: c.member.id,
        memberName: c.member.name,
        phone: c.member.phone,
        kind: 'visitation',
        urgency: isSevere ? 'high' : c.daysAbsent !== null && c.daysAbsent >= 14 ? 'medium' : 'normal',
        title: `افتقاد مطلوب: ${c.member.name}`,
        body: `${absenceText} في ${family.name} — ${lastDateText}.`,
        badgeLabel: c.daysAbsent === null ? 'لم يحضر بعد' : `غائب ${c.daysAbsent} يوم`,
        dateKey: todayIso,
        whatsappMessage: `سلام ونعمة يا ${c.member.name}، مفتقدينك جداً في ${family.name} بكنيسة الشهيد مارجرجس بأم درمان، طمنا عليك ومنتظرين نشوفك قريب جداً 🙏`,
      });
    }
  }

  const urgencyRank = { high: 0, medium: 1, normal: 2 };
  return items.sort((a, b) => {
    if (urgencyRank[a.urgency] !== urgencyRank[b.urgency]) {
      return urgencyRank[a.urgency] - urgencyRank[b.urgency];
    }
    if (a.kind !== b.kind) return a.kind === 'birthday' ? -1 : 1;
    return a.memberName.localeCompare(b.memberName, 'ar');
  });
}

/**
 * Aggregates notifications strictly across families the servant has enabled on this device.
 */
export function computeEnabledNotifications(
  families: FamilyConfig[],
  members: Member[],
  logs: AttendanceLog[],
  todayIso: string,
  prefs: NotificationPreferencesMap
): AppNotificationItem[] {
  const membersByFamily = new Map<string, Member[]>();
  for (const m of members) {
    const arr = membersByFamily.get(m.familyId);
    if (arr) arr.push(m);
    else membersByFamily.set(m.familyId, [m]);
  }

  const logsByFamily = new Map<string, AttendanceLog[]>();
  for (const l of logs) {
    const arr = logsByFamily.get(l.familyId);
    if (arr) arr.push(l);
    else logsByFamily.set(l.familyId, [l]);
  }

  const all: AppNotificationItem[] = [];
  for (const fam of families) {
    const setting = getFamilyNotificationSetting(prefs, fam.id);
    if (!setting.enabled) continue;
    all.push(
      ...computeFamilyNotifications(
        fam,
        membersByFamily.get(fam.id) ?? [],
        logsByFamily.get(fam.id) ?? [],
        todayIso,
        setting
      )
    );
  }

  const urgencyRank = { high: 0, medium: 1, normal: 2 };
  return all.sort((a, b) => {
    if (urgencyRank[a.urgency] !== urgencyRank[b.urgency]) {
      return urgencyRank[a.urgency] - urgencyRank[b.urgency];
    }
    if (a.kind !== b.kind) return a.kind === 'birthday' ? -1 : 1;
    return a.familyName.localeCompare(b.familyName, 'ar');
  });
}

/**
 * Computes automatic daily birthday alerts for EVERY member whose birthday is TODAY
 * across ALL families, so servants are notified automatically each day someone celebrates.
 */
export function computeDailyTodayBirthdayAlerts(
  families: FamilyConfig[],
  members: Member[],
  todayIso: string
): AppNotificationItem[] {
  const familyById = new Map(families.map((f) => [f.id, f]));
  const birthdays = computeBirthdays(members, todayIso).filter((b) => b.daysUntil === 0);
  const alerts: AppNotificationItem[] = [];

  for (const b of birthdays) {
    const family = familyById.get(b.member.familyId);
    if (!family) continue;
    const agePart = b.turningAge !== null ? ` — يُتم اليوم ${b.turningAge} عاماً` : '';
    alerts.push({
      id: `bday:${family.id}:${b.member.id}:${todayIso}`,
      familyId: family.id,
      familyName: family.name,
      familyTheme: family.theme,
      memberId: b.member.id,
      memberName: b.member.name,
      phone: b.member.phone,
      kind: 'birthday',
      urgency: 'high',
      title: `الليلة عيد ميلاد ${b.member.name} 🎂`,
      body: `الليلة عيد ميلاد ${b.member.name} في ${family.name}${agePart}. تواصل معه الآن لتهنئته!`,
      badgeLabel: 'اليوم 🎂',
      dateKey: todayIso,
      whatsappMessage: `كل سنة وأنت طيب يا ${b.member.name} 🎂🎉 نتمنى لك عاماً مباركاً مليئاً بالفرح والنعمة — خدام ${family.name} بكنيسة الشهيد العظيم مارجرجس بأم درمان.`,
    });
  }

  return alerts.sort(
    (a, b) =>
      a.familyName.localeCompare(b.familyName, 'ar') ||
      a.memberName.localeCompare(b.memberName, 'ar')
  );
}

/**
 * Merges two notification lists cleanly without duplicates (by `id`), sorting
 * high-urgency & birthday notifications first.
 */
export function mergeNotificationLists(
  primary: AppNotificationItem[],
  secondary: AppNotificationItem[]
): AppNotificationItem[] {
  const map = new Map<string, AppNotificationItem>();
  for (const item of primary) {
    map.set(item.id, item);
  }
  for (const item of secondary) {
    if (!map.has(item.id)) {
      map.set(item.id, item);
    }
  }
  const urgencyRank = { high: 0, medium: 1, normal: 2 };
  return Array.from(map.values()).sort((a, b) => {
    if (urgencyRank[a.urgency] !== urgencyRank[b.urgency]) {
      return urgencyRank[a.urgency] - urgencyRank[b.urgency];
    }
    if (a.kind !== b.kind) return a.kind === 'birthday' ? -1 : 1;
    return (
      a.familyName.localeCompare(b.familyName, 'ar') ||
      a.memberName.localeCompare(b.memberName, 'ar')
    );
  });
}

export function loadNotificationPrefs(): NotificationPreferencesMap {
  try {
    const raw = localStorage.getItem(NOTIF_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as NotificationPreferencesMap) : {};
  } catch {
    return {};
  }
}

export function saveNotificationPrefs(prefs: NotificationPreferencesMap): void {
  try {
    localStorage.setItem(NOTIF_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function loadReadNotificationIds(): Set<string> {
  try {
    const raw = localStorage.getItem(NOTIF_READ_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function saveReadNotificationIds(ids: Set<string>): void {
  try {
    localStorage.setItem(NOTIF_READ_STORAGE_KEY, JSON.stringify([...ids].slice(-500)));
  } catch {
    // ignore
  }
}

export function loadSentBrowserNotifIds(): Set<string> {
  try {
    const raw = localStorage.getItem(NOTIF_SENT_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function saveSentBrowserNotifIds(ids: Set<string>): void {
  try {
    localStorage.setItem(NOTIF_SENT_STORAGE_KEY, JSON.stringify([...ids].slice(-500)));
  } catch {
    // ignore
  }
}

export type BrowserNotifPermissionState = 'granted' | 'default' | 'denied' | 'unsupported';

export function getBrowserNotificationStatus(): BrowserNotifPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('./sw.js');
    return reg;
  } catch {
    return null;
  }
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotifPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      void registerNotificationServiceWorker();
    }
    return perm;
  } catch {
    return Notification.permission ?? 'denied';
  }
}

export type NotificationIconKind = 'visitation' | 'birthday';

/**
 * Resolves absolute PNG URLs for OS/Browser notification icon (full-color left logo)
 * and badge (monochrome transparent alpha-mask icon next to the site name on Android).
 * Always uses dedicated transparent-background PNGs so Android/Windows never render a white box.
 */
export function resolveNotificationIconUrls(
  kind: NotificationIconKind = 'visitation',
  baseHref?: string
): { icon: string; badge: string } {
  const iconRel = kind === 'birthday' ? 'icons/notif-cake.png' : 'icons/notif-cross.png';
  const badgeRel = kind === 'birthday' ? 'icons/badge-cake.png' : 'icons/badge-cross.png';

  const originBase =
    baseHref ??
    (typeof document !== 'undefined' && document.baseURI
      ? document.baseURI
      : typeof window !== 'undefined'
        ? window.location.href
        : '');

  if (originBase) {
    try {
      return {
        icon: new URL(iconRel, originBase).href,
        badge: new URL(badgeRel, originBase).href,
      };
    } catch {
      // fall through to relative path
    }
  }

  return {
    icon: `./${iconRel}`,
    badge: `./${badgeRel}`,
  };
}

/**
 * Dispatches a native OS/Browser notification safely (using Service Worker on Android Chrome
 * when available, falling back cleanly to `new Notification(...)`). Never throws.
 */
export async function dispatchBrowserNotification(
  title: string,
  body: string,
  tag?: string,
  kind: NotificationIconKind = 'visitation'
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const { icon, badge } = resolveNotificationIconUrls(kind);
  const options: NotificationOptions & { vibrate?: number[] } = {
    body,
    icon,
    badge,
    dir: 'rtl',
    lang: 'ar',
    silent: false,
    vibrate: [220, 140, 220, 140, 320],
    tag: tag || `stgeorge-${kind}-${Date.now()}`,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall through to standard Notification constructor
  }

  try {
    const { vibrate: _v, ...stdOptions } = options;
    const notif = new Notification(title, stdOptions);
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}
