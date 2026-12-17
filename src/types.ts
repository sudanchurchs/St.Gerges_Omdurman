export type SpiritualKey = 'bible' | 'prayer' | 'communion' | 'confession';

export const SPIRITUAL_ITEMS: ReadonlyArray<{ key: SpiritualKey; label: string }> = [
  { key: 'bible', label: 'الكتاب المقدس' },
  { key: 'prayer', label: 'الصلاة' },
  { key: 'communion', label: 'التناول' },
  { key: 'confession', label: 'الاعتراف' },
];

export type MinistryStage = 'elementary' | 'youth_school' | 'university_meetings';

export type FamilyThemeKey =
  | 'sky'
  | 'emerald'
  | 'indigo'
  | 'purple'
  | 'crimson'
  | 'forest'
  | 'royal'
  | 'slate'
  | 'rose'
  | 'amber';

export interface PatronImageTransform {
  scale: number; // 0.5 to 1.8
  offsetX: number; // -40 to 40 px
  offsetY: number; // -40 to 40 px
  dropShadow: boolean;
  removeWhiteBg: boolean;
}

export interface FamilyConfig {
  id: string;
  name: string;
  stageLabel: string;
  stageGroup: MinistryStage;
  patronName: string; // Empty string if file had no patron saint
  patronImage: string; // Local asset path or custom data URL; empty if none
  patronTransform: PatronImageTransform;
  theme: FamilyThemeKey;
  hasSpiritualMeans: boolean; // True for the 4 spiritual means classes; false otherwise
  hasAddress: boolean;
  hasBirthday: boolean;
  order: number;
}

export interface Member {
  id: string;
  familyId: string;
  name: string;
  phone: string;
  address: string;
  birthday: string; // DD/MM/YYYY or YYYY-MM-DD or ''
  notes: string;
  visitationNote: string; // Independent note for Visitation tab — never cleared automatically
  visitedAt: string | null; // ISO date YYYY-MM-DD when marked visited in current absence cycle
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

export type LogType = 'attendance' | SpiritualKey | 'visitation';

export interface AttendanceLog {
  id: string;
  familyId: string;
  memberId: string;
  date: string; // YYYY-MM-DD
  type: LogType;
  timestamp: string; // ISO timestamp for exact local time
  note?: string;
}

export interface Tombstone {
  id: string; // memberId, logId, or familyId
  kind: 'member' | 'log' | 'family';
  familyId: string;
  deletedAt: string; // ISO timestamp
}

export type RegularityStatus = 'regular' | 'intermittent' | 'irregular';

export type FontSizeScale = 'sm' | 'md' | 'lg';

export type WorkspaceTab =
  | 'roster'
  | 'visitation'
  | 'birthdays'
  | 'today'
  | 'by-date'
  | 'logs';

export type SyncStatus = 'idle' | 'saving' | 'saved' | 'syncing' | 'error';

export interface SyncConfig {
  scriptUrl: string;
  lastSyncedAt: string | null;
}

export interface ChurchDatabase {
  version: number;
  families: FamilyConfig[];
  members: Member[];
  logs: AttendanceLog[];
  tombstones: Tombstone[];
  updatedAt: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
  iconKind?: 'visitation' | 'birthday';
}

export type PdfPeriodMode = 'week' | 'month' | 'year' | 'custom' | 'all';

export interface PdfExportOptions {
  periodMode: PdfPeriodMode;
  referenceDate: string; // YYYY-MM-DD used for 'week'
  month: number; // 1..12 used for 'month'
  year: number; // YYYY used for 'month' and 'year'
  customStart: string; // YYYY-MM-DD
  customEnd: string; // YYYY-MM-DD
  includeAttendance: boolean;
  includeDatabase: boolean;
}

export type AbsenceAlertThreshold = 7 | 14 | 21 | 30;

export interface FamilyNotificationSetting {
  enabled: boolean;
  birthdaysEnabled: boolean;
  birthdayDaysAhead: 0 | 3 | 7 | 14;
  visitationEnabled: boolean;
  absenceDaysThreshold: AbsenceAlertThreshold;
  includeNeverAttended: boolean;
}

export type NotificationPreferencesMap = Record<string, FamilyNotificationSetting>;

export interface AppNotificationItem {
  id: string;
  familyId: string;
  familyName: string;
  familyTheme: FamilyThemeKey;
  memberId: string;
  memberName: string;
  phone: string;
  kind: 'birthday' | 'visitation';
  urgency: 'high' | 'medium' | 'normal';
  title: string;
  body: string;
  badgeLabel: string;
  dateKey: string;
  whatsappMessage: string;
}
