import React, { useMemo, useState } from 'react';
import { Check, Phone, UserCheck, UserX, Users, AlertCircle } from 'lucide-react';
import type {
  AttendanceLog,
  FamilyConfig,
  Member,
  RegularityStatus,
  SpiritualKey,
} from '../types';
import { SPIRITUAL_ITEMS } from '../types';
import { formatArabicDateShort } from '../utils/arabic';
import {
  type AbsenceUnit,
  computeRegularityStatus,
  convertAbsenceDurationToDays,
  getAbsentMembers,
} from '../utils/attendanceLogic';
import {
  buildVisitationWhatsAppMessage,
  buildWhatsAppUrl,
  formatPhoneForContacts,
} from '../utils/phone';
import { WhatsAppIcon } from './WhatsAppIcon';

interface Props {
  family: FamilyConfig;
  members: Member[];
  logs: AttendanceLog[];
  activeDate: string;
  onToggleVisited: (member: Member, currentlyVisited: boolean) => void;
  onUpdateVisitationNote: (memberId: string, visitationNote: string) => void;
}

type AbsencePreset = '14' | '21' | '30' | '60' | '90' | 'never' | 'custom';
type VisitedFilter = 'all' | 'unvisited' | 'visited';

export const VisitationTab: React.FC<Props> = ({
  family,
  members,
  logs,
  activeDate,
  onToggleVisited,
  onUpdateVisitationNote,
}) => {
  const [preset, setPreset] = useState<AbsencePreset>('14');
  const [customAmount, setCustomAmount] = useState<number>(10);
  const [customUnit, setCustomUnit] = useState<AbsenceUnit>('days');
  const [visitedFilter, setVisitedFilter] = useState<VisitedFilter>('all');

  // Section 2 filters (Spiritual follow-up)
  const [spiritualItemFilter, setSpiritualItemFilter] = useState<'all' | SpiritualKey>('all');
  const [regularityFilter, setRegularityFilter] = useState<'all' | RegularityStatus>('irregular');

  // Top KPI calculations relative to activeDate
  const kpis = useMemo(() => {
    const needVisitation = getAbsentMembers(members, logs, activeDate, {
      mode: 'threshold',
      minDays: 14,
    }).length;
    const recentRegular = members.length - needVisitation;

    let spirituallyIrregular = 0;
    if (family.hasSpiritualMeans) {
      for (const m of members) {
        const hasAnyIrregular = SPIRITUAL_ITEMS.some(
          (item) => computeRegularityStatus(logs, m.id, item.key, activeDate).status === 'irregular'
        );
        if (hasAnyIrregular) spirituallyIrregular++;
      }
    }

    return {
      total: members.length,
      needVisitation,
      recentRegular,
      spirituallyIrregular,
    };
  }, [members, logs, activeDate, family.hasSpiritualMeans]);

  const absentees = useMemo(() => {
    const filter =
      preset === 'never'
        ? ({ mode: 'never' } as const)
        : preset === 'custom'
        ? ({ mode: 'threshold', minDays: convertAbsenceDurationToDays(customAmount, customUnit) } as const)
        : ({ mode: 'threshold', minDays: Number(preset) } as const);

    const list = getAbsentMembers(members, logs, activeDate, filter);
    if (visitedFilter === 'unvisited') return list.filter((r) => !r.isVisitedInCycle);
    if (visitedFilter === 'visited') return list.filter((r) => r.isVisitedInCycle);
    return list;
  }, [members, logs, activeDate, preset, customAmount, customUnit, visitedFilter]);

  const spiritualRows = useMemo(() => {
    if (!family.hasSpiritualMeans) return [];
    const itemsToCheck =
      spiritualItemFilter === 'all'
        ? SPIRITUAL_ITEMS
        : SPIRITUAL_ITEMS.filter((i) => i.key === spiritualItemFilter);

    const rows: Array<{
      member: Member;
      statuses: Array<{ key: SpiritualKey; label: string; status: RegularityStatus; lastDate: string | null }>;
    }> = [];

    for (const member of members) {
      const statuses = itemsToCheck.map((item) => {
        const res = computeRegularityStatus(logs, member.id, item.key, activeDate);
        return { key: item.key, label: item.label, status: res.status, lastDate: res.lastDate };
      });
      const matches =
        regularityFilter === 'all' || statuses.some((s) => s.status === regularityFilter);
      if (matches) {
        rows.push({ member, statuses });
      }
    }
    return rows;
  }, [family.hasSpiritualMeans, members, logs, activeDate, spiritualItemFilter, regularityFilter]);

  return (
    <div className="space-y-6">
      {/* Top 4 KPI Cards */}
      <div className={`grid grid-cols-2 ${family.hasSpiritualMeans ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-4`}>
        <div className="bg-white rounded-2xl border border-stone-200 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-stone-500">
            <Users className="w-4 h-4 text-stone-600" />
            <span>إجمالي المخدومين</span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-stone-900 tabular-nums">{kpis.total}</div>
        </div>

        <div className="bg-white rounded-2xl border border-red-200/70 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-red-700">
            <UserX className="w-4 h-4" />
            <span>يحتاجون افتقاد (≥ 14 يوماً)</span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-red-700 tabular-nums">
            {kpis.needVisitation}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200/70 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <UserCheck className="w-4 h-4" />
            <span>الحضور المنتظم مؤخراً</span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-700 tabular-nums">
            {kpis.recentRegular}
          </div>
        </div>

        {family.hasSpiritualMeans && (
          <div className="bg-white rounded-2xl border border-amber-200/80 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
              <AlertCircle className="w-4 h-4" />
              <span>غير منتظمين روحياً</span>
            </div>
            <div className="mt-2 text-2xl font-extrabold text-amber-800 tabular-nums">
              {kpis.spirituallyIrregular}
            </div>
          </div>
        )}
      </div>

      {/* Section 1: Absentee Visitation */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-stone-900">المتغيبون عن الحضور والافتقاد</h2>
            <p className="text-xs text-stone-500 mt-0.5">
              عند تسجيل أول حضور للمخدوم بعد انقطاعه يخرج تلقائياً من القائمة مع بقاء ملاحظات الافتقاد محفوظة بالكامل.
            </p>
          </div>

          {/* Visited Status Filter */}
          <div className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-xl self-start">
            {(
              [
                ['all', 'الكل'],
                ['unvisited', 'لم يتم افتقادهم'],
                ['visited', 'تم افتقادهم'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setVisitedFilter(val)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  visitedFilter === val
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Absence Duration Filters */}
        <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-stone-100">
          {(
            [
              ['14', 'أسبوعين (14 يوم)'],
              ['21', '3 أسابيع'],
              ['30', 'شهر'],
              ['60', 'شهرين'],
              ['90', '3 شهور'],
              ['never', 'لم يحضر أبداً'],
              ['custom', 'مدة مخصصة'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPreset(key)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap ${
                preset === key
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
              }`}
            >
              {label}
            </button>
          ))}

          {preset === 'custom' && (
            <div className="flex items-center gap-2 bg-amber-50/70 border border-amber-200 rounded-xl px-3 py-1">
              <input
                type="number"
                min={1}
                max={3650}
                aria-label="عدد مدة الغياب المخصصة"
                value={customAmount}
                onChange={(e) => setCustomAmount(Math.max(1, Number(e.target.value) || 1))}
                className="w-16 bg-white border border-stone-200 rounded-lg px-2 py-1 text-xs font-bold text-center tabular-nums"
              />
              <select
                aria-label="وحدة مدة الغياب المخصصة"
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value as AbsenceUnit)}
                className="bg-white border border-stone-200 rounded-lg px-2 py-1 text-xs font-bold text-stone-800"
              >
                <option value="days">أيام</option>
                <option value="weeks">أسابيع</option>
                <option value="months">شهور</option>
                <option value="years">سنين</option>
              </select>
            </div>
          )}
        </div>

        {/* Absentee List */}
        {absentees.length === 0 ? (
          <div className="py-10 text-center text-sm text-stone-500">
            لا يوجد مخدومون مطابقون لشرط الغياب المحدد حالياً.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {absentees.map(({ member, lastAttendanceDate, daysAbsent, isVisitedInCycle }) => {
              const phoneInfo = formatPhoneForContacts(member.phone, member.notes);
              const waMsg = buildVisitationWhatsAppMessage(member.name, family.name);
              const waUrl = buildWhatsAppUrl(member.phone, member.notes, waMsg);

              return (
                <div
                  key={member.id}
                  className={`py-3.5 flex flex-col lg:flex-row lg:items-center gap-3 justify-between transition-colors ${
                    isVisitedInCycle ? 'bg-emerald-50/35 px-3 rounded-xl' : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 lg:w-[34%]">
                    <label className="mt-0.5 inline-flex items-center gap-2 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={isVisitedInCycle}
                        onChange={() => onToggleVisited(member, isVisitedInCycle)}
                        aria-label={`تم افتقاد ${member.name}`}
                        className="w-5 h-5 rounded accent-emerald-700 cursor-pointer"
                      />
                    </label>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-bold text-sm ${
                            isVisitedInCycle ? 'line-through text-stone-400' : 'text-stone-900'
                          }`}
                        >
                          {member.name}
                        </span>
                        {isVisitedInCycle && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                            <Check className="w-3.5 h-3.5" />
                            تم الافتقاد ✓
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-stone-500 mt-0.5 flex flex-wrap items-center gap-2 tabular-nums">
                        <span>
                          {lastAttendanceDate
                            ? `آخر حضور: ${formatArabicDateShort(lastAttendanceDate)} (منذ ${daysAbsent} يوم)`
                            : 'لم يحضر بعد'}
                        </span>
                        {family.hasAddress && member.address && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{member.address}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Independent Visitation Note (persists permanently) */}
                  <div className="flex-1">
                    <input
                      type="text"
                      aria-label={`ملاحظات افتقاد ${member.name}`}
                      value={member.visitationNote}
                      onChange={(e) => onUpdateVisitationNote(member.id, e.target.value)}
                      placeholder="ملاحظات الافتقاد (تُحفظ بشكل مستقل ودائم)..."
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-stone-50/70 focus:bg-white focus:border-amber-500 focus:outline-none text-xs text-stone-800"
                    />
                  </div>

                  {/* Direct Call & WhatsApp Ready Message */}
                  <div className="flex items-center gap-2 shrink-0 no-print">
                    {phoneInfo.isValid ? (
                      <>
                        <a
                          href={phoneInfo.telHref}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 text-blue-800 hover:bg-blue-100 text-xs font-bold transition-colors whitespace-nowrap"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>اتصال</span>
                        </a>
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold transition-colors whitespace-nowrap"
                          >
                            <WhatsAppIcon className="w-3.5 h-3.5" />
                            <span>رسالة افتقاد</span>
                          </a>
                        )}
                      </>
                    ) : (
                      <span className="text-xs text-stone-400">لا يوجد رقم هاتف</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Spiritual Follow-up (ONLY for families that have the 4 spiritual means) */}
      {family.hasSpiritualMeans && (
        <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-stone-900">المتابعة الروحية</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                متابعة انتظام المخدومين في الوسائط الروحية الأربعة (الكتاب المقدس، الصلاة، التناول، الاعتراف).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="تصفية حسب العنصر الروحي"
                value={spiritualItemFilter}
                onChange={(e) => setSpiritualItemFilter(e.target.value as 'all' | SpiritualKey)}
                className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-800"
              >
                <option value="all">جميع الوسائط الروحية (4)</option>
                {SPIRITUAL_ITEMS.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label}
                  </option>
                ))}
              </select>

              <div className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-xl">
                {(
                  [
                    ['irregular', 'غير منتظم'],
                    ['intermittent', 'متقطع'],
                    ['regular', 'منتظم'],
                    ['all', 'الكل'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setRegularityFilter(val)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                      regularityFilter === val
                        ? 'bg-white text-stone-900 shadow-sm'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {spiritualRows.length === 0 ? (
            <div className="py-8 text-center text-sm text-stone-500">
              لا توجد نتائج مطابقة لهذا التصنيف حالياً.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead className="bg-stone-50 border-y border-stone-200 text-xs text-stone-600">
                  <tr>
                    <th className="px-3 py-2.5 text-right font-bold">المخدوم</th>
                    <th className="px-3 py-2.5 text-right font-bold">حالة الانتظام الروحي</th>
                    <th className="px-3 py-2.5 text-left font-bold no-print">تواصل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {spiritualRows.map(({ member, statuses }) => {
                    const phoneInfo = formatPhoneForContacts(member.phone, member.notes);
                    const waUrl = buildWhatsAppUrl(
                      member.phone,
                      member.notes,
                      buildVisitationWhatsAppMessage(member.name, family.name)
                    );
                    return (
                      <tr key={member.id} className="hover:bg-stone-50/70">
                        <td className="px-3 py-2.5 font-bold text-stone-900">{member.name}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            {statuses.map((st) => (
                              <span key={st.key} className="inline-flex items-center gap-1">
                                <span className="text-stone-600">{st.label}:</span>
                                <strong
                                  className={
                                    st.status === 'regular'
                                      ? 'text-emerald-700'
                                      : st.status === 'intermittent'
                                      ? 'text-amber-700'
                                      : 'text-red-700'
                                  }
                                >
                                  {st.status === 'regular'
                                    ? 'منتظم'
                                    : st.status === 'intermittent'
                                    ? 'متقطع'
                                    : 'غير منتظم'}
                                </strong>
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-left no-print">
                          {phoneInfo.isValid ? (
                            <div className="inline-flex items-center gap-1.5">
                              <a
                                href={phoneInfo.telHref}
                                aria-label={`اتصال بـ ${member.name}`}
                                className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100"
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`واتساب ${member.name}`}
                                  className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                >
                                  <WhatsAppIcon className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-stone-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
