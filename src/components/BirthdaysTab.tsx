import React, { useMemo, useState } from 'react';
import { Cake, Gift, Phone } from 'lucide-react';
import type { FamilyConfig, Member } from '../types';
import { ARABIC_MONTHS } from '../utils/arabic';
import { computeBirthdays } from '../utils/attendanceLogic';
import {
  buildBirthdayWhatsAppMessage,
  buildWhatsAppUrl,
  formatPhoneForContacts,
} from '../utils/phone';
import { WhatsAppIcon } from './WhatsAppIcon';

interface Props {
  family: FamilyConfig;
  members: Member[];
  todayIso: string;
}

export const BirthdaysTab: React.FC<Props> = ({ family, members, todayIso }) => {
  const [selectedMonth, setSelectedMonth] = useState<number>(0); // 0 = all

  const allBirthdays = useMemo(() => computeBirthdays(members, todayIso), [members, todayIso]);

  const todayBirthdays = useMemo(
    () => allBirthdays.filter((b) => b.daysUntil === 0),
    [allBirthdays]
  );

  const upcoming30Days = useMemo(
    () => allBirthdays.filter((b) => b.daysUntil > 0 && b.daysUntil <= 30),
    [allBirthdays]
  );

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

  return (
    <div className="space-y-6">
      {/* Celebratory Today's Birthdays */}
      <section className="rounded-2xl bg-gradient-to-l from-amber-800 via-amber-700 to-orange-700 text-white p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center">
              <Cake className="w-6 h-6 text-amber-200" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold">أعياد ميلاد اليوم</h2>
              <p className="text-xs text-amber-100">
                {todayBirthdays.length > 0
                  ? `كل عام وأبناؤنا بخير — ${todayBirthdays.length} احتفال اليوم`
                  : 'لا توجد أعياد ميلاد مسجلة بتاريخ اليوم.'}
              </p>
            </div>
          </div>
        </div>

        {todayBirthdays.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {todayBirthdays.map(({ member, turningAge }) => {
              const waUrl = buildWhatsAppUrl(
                member.phone,
                member.notes,
                buildBirthdayWhatsAppMessage(member.name, family.name)
              );
              return (
                <div
                  key={member.id}
                  className="bg-white/15 backdrop-blur-sm border border-white/20 rounded-xl p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-extrabold text-base">{member.name}</div>
                    <div className="text-xs text-amber-100 mt-0.5 tabular-nums">
                      {turningAge !== null ? `يُتم اليوم ${turningAge} عاماً` : 'عيد ميلاد سعيد'}
                    </div>
                  </div>
                  {waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition-colors whitespace-nowrap"
                    >
                      <WhatsAppIcon className="w-4 h-4" />
                      <span>تهنئة واتساب</span>
                    </a>
                  ) : (
                    <span className="text-xs text-amber-200">بدون رقم</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Upcoming 30 Days */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Gift className="w-5 h-5 text-amber-700" />
          <h3 className="text-base font-extrabold text-stone-900">
            أعياد الميلاد القادمة خلال 30 يوماً ({upcoming30Days.length})
          </h3>
        </div>

        {upcoming30Days.length === 0 ? (
          <p className="text-sm text-stone-500">لا توجد أعياد ميلاد قادمة خلال الثلاثين يوماً المقبلة.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {upcoming30Days.map(({ member, parsed, daysUntil, turningAge }) => {
              const waUrl = buildWhatsAppUrl(
                member.phone,
                member.notes,
                buildBirthdayWhatsAppMessage(member.name, family.name)
              );
              return (
                <div
                  key={member.id}
                  className="rounded-xl border border-stone-200 p-3.5 flex items-center justify-between gap-3 bg-stone-50/50"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-stone-900 truncate">{member.name}</div>
                    <div className="text-xs text-stone-600 mt-0.5 tabular-nums">
                      {parsed.day} {ARABIC_MONTHS[parsed.month - 1]}
                      {turningAge !== null ? ` · ${turningAge} سنة` : ''}
                      {` · بعد ${daysUntil} يوم`}
                    </div>
                  </div>
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`تهنئة ${member.name} على واتساب`}
                      className="p-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 shrink-0"
                    >
                      <WhatsAppIcon className="w-4 h-4" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 12-Month Filter + Detailed Directory */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <h3 className="text-base font-extrabold text-stone-900">دليل أعياد الميلاد حسب الأشهر</h3>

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
                  <th className="px-3 py-2.5 text-right font-bold">يوم الميلاد</th>
                  <th className="px-3 py-2.5 text-center font-bold">العمر القادم</th>
                  <th className="px-3 py-2.5 text-center font-bold">المتبقي</th>
                  <th className="px-3 py-2.5 text-left font-bold no-print">تهنئة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredList.map(({ member, parsed, daysUntil, turningAge }, idx) => {
                  const phoneInfo = formatPhoneForContacts(member.phone, member.notes);
                  const waUrl = buildWhatsAppUrl(
                    member.phone,
                    member.notes,
                    buildBirthdayWhatsAppMessage(member.name, family.name)
                  );
                  return (
                    <tr key={member.id} className="hover:bg-stone-50/70">
                      <td className="px-3 py-2.5 text-xs text-stone-400 tabular-nums">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-bold text-stone-900">{member.name}</td>
                      <td className="px-3 py-2.5 text-stone-700 tabular-nums">
                        {parsed.day} {ARABIC_MONTHS[parsed.month - 1]}
                        {parsed.year ? ` ${parsed.year}` : ''}
                      </td>
                      <td className="px-3 py-2.5 text-center text-stone-700 tabular-nums">
                        {turningAge !== null ? `${turningAge} سنة` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-center text-xs font-bold tabular-nums">
                        {daysUntil === 0 ? (
                          <span className="text-amber-700">اليوم!</span>
                        ) : (
                          <span className="text-stone-600">{daysUntil} يوم</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-left no-print">
                        <div className="inline-flex items-center gap-1.5">
                          {phoneInfo.isValid && (
                            <a
                              href={phoneInfo.telHref}
                              aria-label={`اتصال بـ ${member.name}`}
                              className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100"
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-bold"
                            >
                              <WhatsAppIcon className="w-3.5 h-3.5" />
                              <span>تهنئة</span>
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
