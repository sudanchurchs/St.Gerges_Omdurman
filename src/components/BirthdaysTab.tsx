import React, { useMemo, useState } from 'react';
import { Cake, CalendarClock, Gift, History, Phone, Users } from 'lucide-react';
import type { FamilyConfig, Member } from '../types';
import { ARABIC_MONTHS } from '../utils/arabic';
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
import { WhatsAppIcon } from './WhatsAppIcon';

interface Props {
  family: FamilyConfig;
  members: Member[];
  todayIso: string;
  churchTodayBirthdaysCount?: number;
  onOpenChurchBirthdays?: () => void;
}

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

function formatAgeBadge(age: number | null, mode: 'today' | 'past' | 'future'): string {
  if (age === null) return 'العمر غير مسجل';
  if (mode === 'today') return `يُتم اليوم ${age} عاماً`;
  if (mode === 'past') return `أتمّ ${age} عاماً`;
  return `سيُتم ${age} عاماً`;
}

export const BirthdaysTab: React.FC<Props> = ({
  family,
  members,
  todayIso,
  churchTodayBirthdaysCount = 0,
  onOpenChurchBirthdays,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<number>(0); // 0 = all

  const allBirthdays = useMemo(() => computeBirthdays(members, todayIso), [members, todayIso]);

  const windows = useMemo(() => partitionBirthdaysByWindow(allBirthdays), [allBirthdays]);

  const monthCounts = useMemo(() => {
    const counts = new Array(13).fill(0);
    counts[0] = allBirthdays.length;
    for (const b of allBirthdays) {
      counts[b.parsed.month]++;
    }
    return counts;
  }, [allBirthdays]);

  const filteredList = useMemo(() => {
    const list =
      selectedMonth === 0
        ? allBirthdays
        : allBirthdays.filter((b) => b.parsed.month === selectedMonth);
    return [...list].sort(
      (a, b) => a.parsed.month - b.parsed.month || a.parsed.day - b.parsed.day
    );
  }, [allBirthdays, selectedMonth]);

  const renderWindowCard = (
    entry: BirthdayEntry,
    mode: 'today' | 'nextWeek' | 'pastWeek'
  ) => {
    const { member, parsed, daysUntil, daysSince, turningAge, completedAge } = entry;
    const phoneInfo = formatPhoneForContacts(member.phone, member.notes);
    const waMessage =
      mode === 'pastWeek'
        ? buildDelayedBirthdayWhatsAppMessage(member.name, family.name)
        : buildBirthdayWhatsAppMessage(member.name, family.name);
    const waUrl = buildWhatsAppUrl(member.phone, member.notes, waMessage);
    const ageLabel =
      mode === 'today'
        ? formatAgeBadge(turningAge, 'today')
        : mode === 'pastWeek'
          ? formatAgeBadge(completedAge, 'past')
          : formatAgeBadge(turningAge, 'future');

    if (mode === 'today') {
      return (
        <div
          key={member.id}
          className="bg-white/15 backdrop-blur-sm border border-white/25 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-extrabold text-base text-white">{member.name}</span>
              <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-lg bg-amber-300/25 text-amber-100 border border-amber-200/30 tabular-nums">
                {ageLabel}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-amber-100">
              <span className="tabular-nums">
                {parsed.day} {ARABIC_MONTHS[parsed.month - 1]}
                {parsed.year ? ` ${parsed.year}` : ''}
              </span>
              <span aria-hidden="true">·</span>
              {member.phone?.trim() ? (
                <span dir="ltr" className="font-mono-num font-bold text-white">
                  {member.phone.trim()}
                </span>
              ) : (
                <span className="text-amber-200/80">بدون رقم تليفون</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 no-print">
            {phoneInfo.isValid && (
              <a
                href={phoneInfo.telHref}
                aria-label={`اتصال بـ ${member.name}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold transition-colors whitespace-nowrap"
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition-colors whitespace-nowrap"
              >
                <WhatsAppIcon className="w-4 h-4" />
                <span>واتساب</span>
              </a>
            )}
          </div>
        </div>
      );
    }

    const timingLabel =
      mode === 'nextWeek' ? formatRelativeFuture(daysUntil) : formatRelativePast(daysSince);
    const badgeClass =
      mode === 'nextWeek'
        ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
        : 'bg-amber-100 text-amber-900 border-amber-200';

    return (
      <div
        key={member.id}
        className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-extrabold text-sm text-stone-900">{member.name}</span>
            <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-lg border tabular-nums ${badgeClass}`}>
              {timingLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-600">
            <span className="font-bold text-stone-800 tabular-nums">{ageLabel}</span>
            <span aria-hidden="true" className="text-stone-300">•</span>
            <span className="tabular-nums">
              {parsed.day} {ARABIC_MONTHS[parsed.month - 1]}
              {parsed.year ? ` ${parsed.year}` : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <Phone className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            {member.phone?.trim() ? (
              <span dir="ltr" className="font-mono-num font-bold text-stone-800">
                {member.phone.trim()}
              </span>
            ) : (
              <span className="text-stone-400">بدون رقم تليفون</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 no-print">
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
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold transition-colors whitespace-nowrap"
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
    <div className="space-y-6">
      {/* 1. Celebratory Today's Birthdays */}
      <section className="rounded-2xl bg-gradient-to-l from-amber-800 via-amber-700 to-orange-700 text-white p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <Cake className="w-6 h-6 text-amber-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold">أعياد ميلاد اليوم</h2>
                <span className="px-2 py-0.5 rounded-lg bg-white/20 text-white text-xs font-black tabular-nums">
                  {windows.today.length}
                </span>
              </div>
              <p className="text-xs text-amber-100 mt-0.5">
                {windows.today.length > 0
                  ? `كل عام وأبناؤنا بخير — ${windows.today.length} عيد ميلاد اليوم في ${family.name}`
                  : `لا توجد أعياد ميلاد مسجلة بتاريخ اليوم في ${family.name}.`}
              </p>
            </div>
          </div>

          {onOpenChurchBirthdays && (
            <button
              type="button"
              onClick={onOpenChurchBirthdays}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-extrabold transition-colors no-print"
            >
              <Users className="w-4 h-4 text-amber-200" />
              <span>أعياد ميلاد كل الأسر اليوم</span>
              <span className="px-1.5 py-0.5 rounded-md bg-amber-300 text-stone-950 text-[11px] font-black tabular-nums leading-none">
                {churchTodayBirthdaysCount}
              </span>
            </button>
          )}
        </div>

        {windows.today.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {windows.today.map((entry) => renderWindowCard(entry, 'today'))}
          </div>
        )}
      </section>

      {/* 2. Next Week (Next 7 Days) & Past Week (Last 7 Days) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Next Week */}
        <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <CalendarClock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-stone-900">
                  أعياد الميلاد في الأسبوع القادم
                </h3>
                <p className="text-xs text-stone-500">خلال الأيام الـ 7 القادمة من تاريخ اليوم</p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold tabular-nums">
              {windows.nextWeek.length}
            </span>
          </div>

          {windows.nextWeek.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50/60 p-5 text-center text-xs font-medium text-stone-500">
              لا توجد أعياد ميلاد خلال الأسبوع القادم.
            </div>
          ) : (
            <div className="space-y-3">
              {windows.nextWeek.map((entry) => renderWindowCard(entry, 'nextWeek'))}
            </div>
          )}
        </section>

        {/* Past Week */}
        <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
                <History className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-stone-900">
                  أعياد الميلاد في الأسبوع السابق
                </h3>
                <p className="text-xs text-stone-500">خلال الأيام الـ 7 الماضية لمتابعة التهنئة</p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-extrabold tabular-nums">
              {windows.pastWeek.length}
            </span>
          </div>

          {windows.pastWeek.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50/60 p-5 text-center text-xs font-medium text-stone-500">
              لا توجد أعياد ميلاد في الأسبوع السابق.
            </div>
          ) : (
            <div className="space-y-3">
              {windows.pastWeek.map((entry) => renderWindowCard(entry, 'pastWeek'))}
            </div>
          )}
        </section>
      </div>

      {/* 3. 12-Month Filter + Detailed Directory */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Gift className="w-5 h-5 text-amber-700" />
          <h3 className="text-base font-extrabold text-stone-900">دليل أعياد الميلاد حسب الأشهر</h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedMonth(0)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
              selectedMonth === 0
                ? 'bg-stone-900 text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            الكل ({monthCounts[0]})
          </button>
          {ARABIC_MONTHS.map((month, idx) => {
            const mNum = idx + 1;
            const active = selectedMonth === mNum;
            return (
              <button
                key={month}
                type="button"
                onClick={() => setSelectedMonth(mNum)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors tabular-nums ${
                  active
                    ? 'bg-amber-700 text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {month} ({monthCounts[mNum]})
              </button>
            );
          })}
        </div>

        {filteredList.length === 0 ? (
          <div className="py-8 text-center text-sm text-stone-500">
            لا توجد تواريخ ميلاد مسجلة في هذا التصنيف. يمكنك إضافة تواريخ الميلاد من «السجل الرئيسي» أو عند إضافة مخدوم جديد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead className="bg-stone-50 border-y border-stone-200 text-xs text-stone-600">
                <tr>
                  <th className="px-3 py-2.5 text-right font-bold">#</th>
                  <th className="px-3 py-2.5 text-right font-bold">اسم المخدوم</th>
                  <th className="px-3 py-2.5 text-right font-bold">رقم التليفون</th>
                  <th className="px-3 py-2.5 text-right font-bold">تاريخ الميلاد</th>
                  <th className="px-3 py-2.5 text-center font-bold">العمر</th>
                  <th className="px-3 py-2.5 text-center font-bold">الحالة</th>
                  <th className="px-3 py-2.5 text-left font-bold no-print">تواصل وتهنئة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredList.map(({ member, parsed, daysUntil, daysSince, turningAge, completedAge }, idx) => {
                  const phoneInfo = formatPhoneForContacts(member.phone, member.notes);
                  const isPastWeek = daysSince >= 1 && daysSince <= 7;
                  const waUrl = buildWhatsAppUrl(
                    member.phone,
                    member.notes,
                    isPastWeek
                      ? buildDelayedBirthdayWhatsAppMessage(member.name, family.name)
                      : buildBirthdayWhatsAppMessage(member.name, family.name)
                  );
                  return (
                    <tr key={member.id} className="hover:bg-stone-50/70">
                      <td className="px-3 py-2.5 text-xs text-stone-400 tabular-nums">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-bold text-stone-900">{member.name}</td>
                      <td className="px-3 py-2.5 text-stone-700 whitespace-nowrap">
                        {member.phone?.trim() ? (
                          <span dir="ltr" className="font-mono-num font-semibold text-xs">
                            {member.phone.trim()}
                          </span>
                        ) : (
                          <span className="text-xs text-stone-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-stone-700 tabular-nums whitespace-nowrap">
                        {parsed.day} {ARABIC_MONTHS[parsed.month - 1]}
                        {parsed.year ? ` ${parsed.year}` : ''}
                      </td>
                      <td className="px-3 py-2.5 text-center text-stone-700 tabular-nums whitespace-nowrap">
                        {daysUntil === 0 && turningAge !== null ? (
                          <span className="font-bold text-amber-800">يُتم اليوم {turningAge} عاماً</span>
                        ) : isPastWeek && completedAge !== null ? (
                          <span className="font-semibold text-stone-800">أتمّ {completedAge} عاماً</span>
                        ) : turningAge !== null ? (
                          <span>سيُتم {turningAge} عاماً</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center text-xs font-bold tabular-nums whitespace-nowrap">
                        {daysUntil === 0 ? (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900">اليوم! 🎂</span>
                        ) : isPastWeek ? (
                          <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700">
                            {formatRelativePast(daysSince)}
                          </span>
                        ) : daysUntil <= 7 ? (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                            {formatRelativeFuture(daysUntil)}
                          </span>
                        ) : (
                          <span className="text-stone-500">بعد {daysUntil} يوم</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-left no-print">
                        <div className="inline-flex items-center gap-1.5">
                          {phoneInfo.isValid && (
                            <a
                              href={phoneInfo.telHref}
                              aria-label={`اتصال بـ ${member.name}`}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-bold"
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
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-bold"
                            >
                              <WhatsAppIcon className="w-3.5 h-3.5" />
                              <span>واتساب</span>
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
