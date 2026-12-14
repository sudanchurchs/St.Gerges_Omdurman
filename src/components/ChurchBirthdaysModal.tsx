import React, { useMemo, useState } from 'react';
import { ArrowLeft, Cake, CalendarClock, History, Phone, X } from 'lucide-react';
import type { FamilyConfig, Member } from '../types';
import { ARABIC_MONTHS, formatArabicDateFull } from '../utils/arabic';
import {
  computeBirthdays,
  partitionBirthdaysByWindow,
  type BirthdayEntry,
} from '../utils/attendanceLogic';
import {
  buildBirthdayWhatsAppMessage,
  buildDelayedBirthdayWhatsAppMessage,
  buildWhatsAppUrl,
  formatPhoneForContacts,
} from '../utils/phone';
import { FAMILY_THEMES } from '../utils/themes';
import { WhatsAppIcon } from './WhatsAppIcon';

interface Props {
  open: boolean;
  families: FamilyConfig[];
  members: Member[];
  todayIso: string;
  onOpenFamily: (familyId: string) => void;
  onClose: () => void;
}

type WindowFilter = 'all' | 'today' | 'nextWeek' | 'pastWeek';

function formatRelativeFuture(daysUntil: number): string {
  if (daysUntil === 1) return 'غداً';
  if (daysUntil === 2) return 'بعد يومين';
  return `بعد ${daysUntil} أيام`;
}

function formatRelativePast(daysSince: number): string {
  if (daysSince === 1) return 'أمس';
  if (daysSince === 2) return 'قبل يومين';
  return `قبل ${daysSince} أيام`;
}

export const ChurchBirthdaysModal: React.FC<Props> = ({
  open,
  families,
  members,
  todayIso,
  onOpenFamily,
  onClose,
}) => {
  const [filter, setFilter] = useState<WindowFilter>('all');

  const familyById = useMemo(() => new Map(families.map((f) => [f.id, f])), [families]);

  const windows = useMemo(() => {
    const all = computeBirthdays(members, todayIso);
    return partitionBirthdaysByWindow(all);
  }, [members, todayIso]);

  if (!open) return null;

  const totalCount =
    windows.today.length + windows.nextWeek.length + windows.pastWeek.length;

  const renderEntryCard = (
    entry: BirthdayEntry,
    mode: 'today' | 'nextWeek' | 'pastWeek'
  ) => {
    const { member, parsed, daysUntil, daysSince, turningAge, completedAge } = entry;
    const fam = familyById.get(member.familyId);
    const familyName = fam?.name ?? 'أسرة بالكنيسة';
    const palette = FAMILY_THEMES[fam?.theme ?? 'indigo'] ?? FAMILY_THEMES.indigo;
    const phoneInfo = formatPhoneForContacts(member.phone, member.notes);
    const waUrl = buildWhatsAppUrl(
      member.phone,
      member.notes,
      mode === 'pastWeek'
        ? buildDelayedBirthdayWhatsAppMessage(member.name, familyName)
        : buildBirthdayWhatsAppMessage(member.name, familyName)
    );

    const ageText =
      mode === 'today'
        ? turningAge !== null
          ? `يُتم اليوم ${turningAge} عاماً`
          : 'العمر غير مسجل'
        : mode === 'pastWeek'
          ? completedAge !== null
            ? `أتمّ ${completedAge} عاماً`
            : 'العمر غير مسجل'
          : turningAge !== null
            ? `سيُتم ${turningAge} عاماً`
            : 'العمر غير مسجل';

    const timingBadge =
      mode === 'today'
        ? { text: 'اليوم 🎂', cls: 'bg-rose-100 text-rose-800 border-rose-200' }
        : mode === 'nextWeek'
          ? {
              text: formatRelativeFuture(daysUntil),
              cls: 'bg-emerald-100 text-emerald-900 border-emerald-200',
            }
          : {
              text: formatRelativePast(daysSince),
              cls: 'bg-amber-100 text-amber-900 border-amber-200',
            };

    return (
      <div
        key={`${mode}-${member.id}`}
        className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          mode === 'today'
            ? 'bg-gradient-to-l from-amber-50/90 to-rose-50/60 border-amber-200'
            : 'bg-stone-50/70 border-stone-200'
        }`}
      >
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-extrabold text-sm text-stone-900">{member.name}</span>
            <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-lg border ${timingBadge.cls}`}>
              {timingBadge.text}
            </span>
            {fam && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFamily(fam.id);
                }}
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg bg-white border ${palette.cardBorder} ${palette.badgeText} hover:underline`}
              >
                <span>{familyName}</span>
                <ArrowLeft className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-700">
            <span className="font-extrabold text-stone-900 tabular-nums">{ageText}</span>
            <span aria-hidden="true" className="text-stone-300">•</span>
            <span className="tabular-nums text-stone-600">
              {parsed.day} {ARABIC_MONTHS[parsed.month - 1]}
              {parsed.year ? ` ${parsed.year}` : ''}
            </span>
            <span aria-hidden="true" className="text-stone-300">•</span>
            <span className="inline-flex items-center gap-1">
              <Phone className="w-3 h-3 text-stone-400" />
              {member.phone?.trim() ? (
                <span dir="ltr" className="font-mono-num font-bold text-stone-800">
                  {member.phone.trim()}
                </span>
              ) : (
                <span className="text-stone-400">بدون رقم</span>
              )}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {phoneInfo.isValid && (
            <a
              href={phoneInfo.telHref}
              aria-label={`اتصال بـ ${member.name}`}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-blue-50 text-blue-800 hover:bg-blue-100 text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>اتصال</span>
            </a>
          )}
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`تهنئة ${member.name} على واتساب`}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold transition-colors whitespace-nowrap"
            >
              <WhatsAppIcon className="w-3.5 h-3.5" />
              <span>واتساب</span>
            </a>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-xs flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="church-birthdays-title"
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 max-w-3xl w-full overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-l from-amber-800 via-amber-700 to-orange-700 text-white px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Cake className="w-5 h-5 text-amber-200" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 id="church-birthdays-title" className="text-lg font-extrabold truncate">
                  أعياد الميلاد في كل الأسر
                </h2>
                <span className="px-2 py-0.5 rounded-lg bg-white/20 text-white text-xs font-black tabular-nums">
                  اليوم: {windows.today.length}
                </span>
              </div>
              <p className="text-xs text-amber-100 truncate">
                {formatArabicDateFull(todayIso)} — اليوم، الأسبوع القادم، والأسبوع السابق
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة أعياد الميلاد"
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Bar */}
        <div className="px-6 pt-4 pb-3 border-b border-stone-100 bg-[#FDFBF7] flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `الكل (${totalCount})` },
              { id: 'today', label: `اليوم (${windows.today.length})` },
              { id: 'nextWeek', label: `الأسبوع القادم (${windows.nextWeek.length})` },
              { id: 'pastWeek', label: `الأسبوع السابق (${windows.pastWeek.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-colors tabular-nums ${
                filter === tab.id
                  ? 'bg-stone-900 text-white'
                  : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 overflow-y-auto">
          {(filter === 'all' || filter === 'today') && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
                  <Cake className="w-4 h-4 text-rose-600" />
                  <span>أعياد ميلاد اليوم ({windows.today.length})</span>
                </h3>
              </div>
              {windows.today.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-200 bg-stone-50/70 p-4 text-center text-xs font-medium text-stone-500">
                  لا توجد أعياد ميلاد مسجلة بتاريخ اليوم في جميع الأسر.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {windows.today.map((entry) => renderEntryCard(entry, 'today'))}
                </div>
              )}
            </section>
          )}

          {(filter === 'all' || filter === 'nextWeek') && (
            <section className="space-y-3">
              <h3 className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-emerald-700" />
                <span>أعياد الميلاد في الأسبوع القادم ({windows.nextWeek.length})</span>
              </h3>
              {windows.nextWeek.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-200 bg-stone-50/70 p-4 text-center text-xs font-medium text-stone-500">
                  لا توجد أعياد ميلاد خلال الأسبوع القادم.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {windows.nextWeek.map((entry) => renderEntryCard(entry, 'nextWeek'))}
                </div>
              )}
            </section>
          )}

          {(filter === 'all' || filter === 'pastWeek') && (
            <section className="space-y-3">
              <h3 className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
                <History className="w-4 h-4 text-amber-800" />
                <span>أعياد الميلاد في الأسبوع السابق ({windows.pastWeek.length})</span>
              </h3>
              {windows.pastWeek.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-200 bg-stone-50/70 p-4 text-center text-xs font-medium text-stone-500">
                  لا توجد أعياد ميلاد في الأسبوع السابق.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {windows.pastWeek.map((entry) => renderEntryCard(entry, 'pastWeek'))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
