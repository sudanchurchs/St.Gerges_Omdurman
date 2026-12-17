import type {
  AttendanceLog,
  ChurchDatabase,
  FamilyConfig,
  FamilyThemeKey,
  LogType,
  Member,
  MinistryStage,
  Tombstone,
} from '../types';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB
export const MAX_IMPORT_ROWS = 5000;

const ALLOWED_THEMES: ReadonlySet<FamilyThemeKey> = new Set([
  'sky',
  'emerald',
  'indigo',
  'purple',
  'crimson',
  'forest',
  'royal',
  'slate',
  'rose',
  'amber',
]);

const ALLOWED_STAGES: ReadonlySet<MinistryStage> = new Set([
  'elementary',
  'youth_school',
  'university_meetings',
]);

const ALLOWED_LOG_TYPES: ReadonlySet<LogType> = new Set([
  'attendance',
  'bible',
  'prayer',
  'communion',
  'confession',
  'visitation',
]);

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Strictly validates Google Apps Script Web App URLs:
 * - Must be HTTPS
 * - Hostname must be script.google.com or script.googleusercontent.com
 */
export function validateAppsScriptUrl(url: string): { valid: boolean; reason?: string; normalized?: string } {
  const trimmed = (url || '').trim();
  if (!trimmed) {
    return { valid: false, reason: 'يرجى إدخال رابط Google Apps Script أولاً.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, reason: 'يجب أن يبدأ الرابط ببروتوكول الأمان https://' };
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== 'script.google.com' && host !== 'script.googleusercontent.com') {
      return {
        valid: false,
        reason: 'يُسمح فقط بنطاقات Google Apps Script الرسمية (script.google.com أو script.googleusercontent.com).',
      };
    }
    if (!parsed.pathname.includes('/macros/') && host === 'script.google.com') {
      return {
        valid: false,
        reason: 'الرابط يجب أن يكون رابط Web App منشور (/macros/s/.../exec).',
      };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return { valid: false, reason: 'صيغة الرابط غير صالحة.' };
  }
}

/**
 * Neutralizes OWASP CWE-1236 spreadsheet formula injection on CSV/Excel export
 * while keeping standard international phone numbers (+249... / +20...) readable.
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = String(value ?? '').replace(/\r\n|\r|\n/g, ' ').trim();
  if (!str) return '';

  // Allow safe international phone numbers like +249919866198 or +201012345678
  if (/^\+\d[\d\s-]{6,18}$/.test(str)) {
    return `\u200E${str}`;
  }

  // Neutralize formula-leading characters (=, +, -, @, tab, CR)
  if (/^[=+\-@\t]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Safely clones plain JSON objects while stripping prototype pollution keys.
 */
export function stripDangerousKeys<T>(input: unknown): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousKeys(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      clean[key] = stripDangerousKeys(val);
    }
    return clean as T;
  }
  return input as T;
}

function safeString(val: unknown, maxLen = 400): string {
  if (typeof val !== 'string' && typeof val !== 'number') return '';
  return String(val).slice(0, maxLen).trim();
}

function safeImageSrc(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('./src/assets/') ||
    trimmed.startsWith('src/assets/') ||
    trimmed.startsWith('./assets/') ||
    trimmed.startsWith('assets/') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/webp;base64,')
  ) {
    return trimmed;
  }
  return '';
}

export function sanitizeFamily(raw: unknown, fallbackOrder = 0): FamilyConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = safeString(obj.id, 64).replace(/[^a-zA-Z0-9_-]/g, '');
  const name = safeString(obj.name, 120);
  if (!id || !name) return null;

  const theme = ALLOWED_THEMES.has(obj.theme as FamilyThemeKey) ? (obj.theme as FamilyThemeKey) : 'indigo';
  const stageGroup = ALLOWED_STAGES.has(obj.stageGroup as MinistryStage)
    ? (obj.stageGroup as MinistryStage)
    : 'elementary';

  const t = (obj.patronTransform && typeof obj.patronTransform === 'object'
    ? (obj.patronTransform as Record<string, unknown>)
    : {}) as Record<string, unknown>;

  const scale = typeof t.scale === 'number' && Number.isFinite(t.scale) ? Math.min(1.8, Math.max(0.5, t.scale)) : 1;
  const offsetX =
    typeof t.offsetX === 'number' && Number.isFinite(t.offsetX) ? Math.min(40, Math.max(-40, t.offsetX)) : 0;
  const offsetY =
    typeof t.offsetY === 'number' && Number.isFinite(t.offsetY) ? Math.min(40, Math.max(-40, t.offsetY)) : 0;

  return {
    id,
    name,
    stageLabel: safeString(obj.stageLabel, 100) || name,
    stageGroup,
    patronName: safeString(obj.patronName, 100),
    patronImage: safeImageSrc(obj.patronImage),
    patronTransform: {
      scale,
      offsetX,
      offsetY,
      dropShadow: t.dropShadow !== false,
      removeWhiteBg: t.removeWhiteBg !== false,
    },
    theme,
    hasSpiritualMeans: Boolean(obj.hasSpiritualMeans),
    hasAddress: obj.hasAddress !== false,
    hasBirthday: true,
    order: typeof obj.order === 'number' && Number.isFinite(obj.order) ? obj.order : fallbackOrder,
  };
}

export function sanitizeMember(raw: unknown): Member | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = safeString(obj.id, 80);
  const familyId = safeString(obj.familyId, 64);
  const name = safeString(obj.name, 140);
  if (!id || !familyId || !name) return null;

  const visitedRaw = safeString(obj.visitedAt, 20);
  const visitedAt = /^\d{4,5}-\d{2}-\d{2}$/.test(visitedRaw) ? visitedRaw : null;

  const nowIso = new Date().toISOString();
  return {
    id,
    familyId,
    name,
    phone: safeString(obj.phone, 40),
    address: safeString(obj.address, 200),
    birthday: safeString(obj.birthday, 30),
    notes: safeString(obj.notes, 500),
    visitationNote: safeString(obj.visitationNote, 600),
    visitedAt,
    createdAt: safeString(obj.createdAt, 40) || nowIso,
    updatedAt: safeString(obj.updatedAt, 40) || nowIso,
  };
}

export function sanitizeLog(raw: unknown): AttendanceLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = safeString(obj.id, 100);
  const familyId = safeString(obj.familyId, 64);
  const memberId = safeString(obj.memberId, 80);
  const date = safeString(obj.date, 20);
  const type = obj.type as LogType;
  if (!id || !familyId || !memberId || !/^\d{4,5}-\d{2}-\d{2}$/.test(date) || !ALLOWED_LOG_TYPES.has(type)) {
    return null;
  }
  return {
    id,
    familyId,
    memberId,
    date,
    type,
    timestamp: safeString(obj.timestamp, 40) || new Date().toISOString(),
    note: safeString(obj.note, 300) || undefined,
  };
}

export function sanitizeTombstone(raw: unknown): Tombstone | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = safeString(obj.id, 100);
  const familyId = safeString(obj.familyId, 64);
  const kind =
    obj.kind === 'log'
      ? 'log'
      : obj.kind === 'member'
        ? 'member'
        : obj.kind === 'family'
          ? 'family'
          : null;
  if (!id || !familyId || !kind) return null;
  return {
    id,
    kind,
    familyId,
    deletedAt: safeString(obj.deletedAt, 40) || new Date().toISOString(),
  };
}

export function sanitizeDatabasePayload(raw: unknown): ChurchDatabase | null {
  if (!raw || typeof raw !== 'object') return null;
  const clean = stripDangerousKeys<Record<string, unknown>>(raw);
  if (!Array.isArray(clean.members) || !Array.isArray(clean.logs)) {
    return null;
  }
  const families = Array.isArray(clean.families)
    ? clean.families
        .map((f, idx) => sanitizeFamily(f, idx))
        .filter((f): f is FamilyConfig => f !== null)
    : [];

  const members = clean.members
    .slice(0, MAX_IMPORT_ROWS)
    .map((m) => sanitizeMember(m))
    .filter((m): m is Member => m !== null);

  const logs = clean.logs
    .slice(0, MAX_IMPORT_ROWS * 20)
    .map((l) => sanitizeLog(l))
    .filter((l): l is AttendanceLog => l !== null);

  const tombstones = Array.isArray(clean.tombstones)
    ? clean.tombstones
        .slice(0, MAX_IMPORT_ROWS * 4)
        .map((t) => sanitizeTombstone(t))
        .filter((t): t is Tombstone => t !== null)
    : [];

  return {
    version: typeof clean.version === 'number' ? clean.version : 1,
    families,
    members,
    logs,
    tombstones,
    updatedAt: safeString(clean.updatedAt, 40) || new Date().toISOString(),
  };
}
