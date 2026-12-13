import type { FamilyThemeKey } from '../types';

export interface ThemePalette {
  key: FamilyThemeKey;
  label: string;
  headerBg: string;
  cardAccentBg: string;
  cardBorder: string;
  badgeText: string;
  buttonBg: string;
  buttonHover: string;
  ring: string;
  swatch: string;
  softSurface: string;
}

export const FAMILY_THEMES: Record<FamilyThemeKey, ThemePalette> = {
  sky: {
    key: 'sky',
    label: 'أزرق سماوي',
    headerBg: 'bg-gradient-to-l from-sky-800 via-sky-700 to-cyan-700',
    cardAccentBg: 'from-sky-700 to-cyan-700',
    cardBorder: 'border-sky-200/80',
    badgeText: 'text-sky-800',
    buttonBg: 'bg-sky-700 hover:bg-sky-800',
    buttonHover: 'hover:border-sky-400',
    ring: 'focus-visible:ring-sky-500',
    swatch: '#0369A1',
    softSurface: 'bg-sky-50/70',
  },
  emerald: {
    key: 'emerald',
    label: 'أخضر زمردي',
    headerBg: 'bg-gradient-to-l from-emerald-800 via-emerald-700 to-teal-700',
    cardAccentBg: 'from-emerald-700 to-teal-700',
    cardBorder: 'border-emerald-200/80',
    badgeText: 'text-emerald-800',
    buttonBg: 'bg-emerald-700 hover:bg-emerald-800',
    buttonHover: 'hover:border-emerald-400',
    ring: 'focus-visible:ring-emerald-500',
    swatch: '#047857',
    softSurface: 'bg-emerald-50/70',
  },
  indigo: {
    key: 'indigo',
    label: 'نيلي عميق',
    headerBg: 'bg-gradient-to-l from-indigo-900 via-indigo-800 to-blue-800',
    cardAccentBg: 'from-indigo-800 to-blue-700',
    cardBorder: 'border-indigo-200/80',
    badgeText: 'text-indigo-800',
    buttonBg: 'bg-indigo-700 hover:bg-indigo-800',
    buttonHover: 'hover:border-indigo-400',
    ring: 'focus-visible:ring-indigo-500',
    swatch: '#3730A3',
    softSurface: 'bg-indigo-50/70',
  },
  purple: {
    key: 'purple',
    label: 'أرجواني كنسي',
    headerBg: 'bg-gradient-to-l from-purple-900 via-purple-800 to-violet-800',
    cardAccentBg: 'from-purple-800 to-violet-700',
    cardBorder: 'border-purple-200/80',
    badgeText: 'text-purple-800',
    buttonBg: 'bg-purple-700 hover:bg-purple-800',
    buttonHover: 'hover:border-purple-400',
    ring: 'focus-visible:ring-purple-500',
    swatch: '#6B21A8',
    softSurface: 'bg-purple-50/70',
  },
  crimson: {
    key: 'crimson',
    label: 'عنابي قرمزي',
    headerBg: 'bg-gradient-to-l from-rose-900 via-red-800 to-rose-800',
    cardAccentBg: 'from-red-800 to-rose-700',
    cardBorder: 'border-rose-200/80',
    badgeText: 'text-rose-800',
    buttonBg: 'bg-rose-800 hover:bg-rose-900',
    buttonHover: 'hover:border-rose-400',
    ring: 'focus-visible:ring-rose-500',
    swatch: '#9F1239',
    softSurface: 'bg-rose-50/70',
  },
  forest: {
    key: 'forest',
    label: 'أخضر زيتوني',
    headerBg: 'bg-gradient-to-l from-teal-900 via-emerald-800 to-green-800',
    cardAccentBg: 'from-teal-800 to-emerald-700',
    cardBorder: 'border-teal-200/80',
    badgeText: 'text-teal-800',
    buttonBg: 'bg-teal-800 hover:bg-teal-900',
    buttonHover: 'hover:border-teal-400',
    ring: 'focus-visible:ring-teal-500',
    swatch: '#115E59',
    softSurface: 'bg-teal-50/70',
  },
  royal: {
    key: 'royal',
    label: 'أزرق مريمي',
    headerBg: 'bg-gradient-to-l from-blue-950 via-blue-900 to-sky-800',
    cardAccentBg: 'from-blue-900 to-sky-800',
    cardBorder: 'border-blue-200/80',
    badgeText: 'text-blue-900',
    buttonBg: 'bg-blue-800 hover:bg-blue-900',
    buttonHover: 'hover:border-blue-400',
    ring: 'focus-visible:ring-blue-600',
    swatch: '#1E3A8A',
    softSurface: 'bg-blue-50/70',
  },
  slate: {
    key: 'slate',
    label: 'أردوازي بترولي',
    headerBg: 'bg-gradient-to-l from-slate-900 via-slate-800 to-cyan-900',
    cardAccentBg: 'from-slate-800 to-cyan-900',
    cardBorder: 'border-slate-200',
    badgeText: 'text-slate-800',
    buttonBg: 'bg-slate-800 hover:bg-slate-900',
    buttonHover: 'hover:border-slate-400',
    ring: 'focus-visible:ring-slate-600',
    swatch: '#1E293B',
    softSurface: 'bg-slate-100/70',
  },
  rose: {
    key: 'rose',
    label: 'وردي توتي',
    headerBg: 'bg-gradient-to-l from-pink-900 via-rose-700 to-pink-700',
    cardAccentBg: 'from-pink-800 to-rose-600',
    cardBorder: 'border-pink-200/80',
    badgeText: 'text-pink-800',
    buttonBg: 'bg-pink-700 hover:bg-pink-800',
    buttonHover: 'hover:border-pink-400',
    ring: 'focus-visible:ring-pink-500',
    swatch: '#BE185D',
    softSurface: 'bg-pink-50/70',
  },
  amber: {
    key: 'amber',
    label: 'كهرماني ذهبي',
    headerBg: 'bg-gradient-to-l from-amber-900 via-amber-800 to-yellow-800',
    cardAccentBg: 'from-amber-800 to-orange-700',
    cardBorder: 'border-amber-200/80',
    badgeText: 'text-amber-900',
    buttonBg: 'bg-amber-700 hover:bg-amber-800',
    buttonHover: 'hover:border-amber-400',
    ring: 'focus-visible:ring-amber-600',
    swatch: '#B45309',
    softSurface: 'bg-amber-50/70',
  },
};

export const THEME_LIST: ThemePalette[] = Object.values(FAMILY_THEMES);

export const STAGE_LABELS: Record<string, string> = {
  all: 'جميع الأسر',
  elementary: 'الطفولة والابتدائي',
  youth_school: 'إعدادي وثانوي',
  university_meetings: 'الشباب ودراسة الكتاب',
};
