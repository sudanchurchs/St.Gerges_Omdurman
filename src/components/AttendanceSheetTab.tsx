import React, { useMemo } from 'react';
import { FileSpreadsheet, Printer, UserCheck } from 'lucide-react';
import type { AttendanceLog, FamilyConfig, Member } from '../types';
import { SPIRITUAL_ITEMS } from '../types';
import { formatArabicDateFull, formatLocalTimeArabic } from '../utils/arabic';
import { exportDateAttendanceExcel } from '../utils/excel';
import { ArabicCalendar } from './ArabicCalendar';

interface Props {
  family: FamilyConfig;
  members: Member[];
  logs: AttendanceLog[];
  targetDate: string;
  allowDatePicking: boolean;
  recordedDates: Set<string>;
  onSelectDate?: (isoDate: string) => void;
}

export const AttendanceSheetTab: React.FC<Props> = ({
  family,
  members,
  logs,
  targetDate,
  allowDatePicking,
  recordedDates,
  onSelectDate,
}) => {
  const attendees = useMemo(() => {
    const memberMap = new Map(members.map((m) => [m.id, m]));
    const dayAttendanceMap = new Map<string, AttendanceLog>();
    const daySpiritualMap = new Map<string, Set<string>>();

    for (const log of logs) {
      if (log.date !== targetDate) continue;
      if (log.type === 'attendance') {
        if (!dayAttendanceMap.has(log.memberId)) {
          dayAttendanceMap.set(log.memberId, log);
        }
      } else if (log.type !== 'visitation') {
        let set = daySpiritualMap.get(log.memberId);
        if (!set) {
          set = new Set();
          daySpiritualMap.set(log.memberId, set);
        }
        const label = SPIRITUAL_ITEMS.find((i) => i.key === log.type)?.label;
        if (label) set.add(label);
      }
    }

    const result: Array<{ member: Member; timestamp: string; spiritualLabels: string[] }> = [];
    for (const [memberId, attLog] of dayAttendanceMap.entries()) {
      const member = memberMap.get(memberId);
      if (!member) continue;
      result.push({
        member,
        timestamp: attLog.timestamp,
        spiritualLabels: Array.from(daySpiritualMap.get(memberId) ?? []),
      });
    }

    result.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    return result;
  }, [members, logs, targetDate]);

  const pct = members.length > 0 ? Math.round((attendees.length / members.length) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-extrabold text-stone-900">
              {allowDatePicking ? 'كشف الحضور بالتاريخ' : 'حضور اليوم المباشر'}
            </h2>
            {allowDatePicking && onSelectDate ? (
              <ArabicCalendar
                activeDate={targetDate}
                onSelectDate={onSelectDate}
                recordedDates={recordedDates}
                compact
              />
            ) : (
              <span className="text-sm font-bold text-amber-800">
                {formatArabicDateFull(targetDate)}
              </span>
            )}
          </div>
          <p className="text-xs text-stone-600 tabular-nums">
            إجمالي الحاضرين: <strong className="text-emerald-700">{attendees.length}</strong> من أصل{' '}
            <strong>{members.length}</strong> ({pct}%)
          </p>
        </div>

        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => exportDateAttendanceExcel(family, attendees, targetDate)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 text-xs font-bold transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>تصدير Excel</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-900 text-white hover:bg-stone-800 text-xs font-bold transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة الكشف</span>
          </button>
        </div>
      </div>

      {/* Print-only Header */}
      <div className="print-only text-center pb-4 border-b border-stone-300">
        <div className="text-lg font-bold">كنيسة الشهيد العظيم مارجرجس بأمدرمان - السودان</div>
        <div className="text-base font-bold mt-1">
          {family.name} — كشف الحضور ليوم {formatArabicDateFull(targetDate)}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        {attendees.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <UserCheck className="w-10 h-10 text-stone-300 mx-auto" />
            <div className="text-sm font-bold text-stone-700">
              لم يُسجَّل حضور في يوم {formatArabicDateFull(targetDate)} بعد
            </div>
            <p className="text-xs text-stone-500">
              يمكنك تسجيل الحضور مباشرة من تبويب «السجل الرئيسي» بعد اختيار هذا التاريخ.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
                <tr>
                  <th className="px-3 py-3 text-right font-bold w-12">#</th>
                  <th className="px-3 py-3 text-right font-bold">اسم المخدوم</th>
                  <th className="px-3 py-3 text-right font-bold">رقم التليفون</th>
                  {family.hasAddress && <th className="px-3 py-3 text-right font-bold">العنوان</th>}
                  <th className="px-3 py-3 text-center font-bold">وقت التسجيل</th>
                  {family.hasSpiritualMeans && (
                    <th className="px-3 py-3 text-right font-bold">الوسائط الروحية المسجلة</th>
                  )}
                  <th className="px-3 py-3 text-right font-bold">ملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {attendees.map(({ member, timestamp, spiritualLabels }, idx) => (
                  <tr key={member.id} className="hover:bg-stone-50/70">
                    <td className="px-3 py-2.5 text-xs text-stone-400 tabular-nums">{idx + 1}</td>
                    <td className="px-3 py-2.5 font-bold text-stone-900">{member.name}</td>
                    <td className="px-3 py-2.5 font-mono-num text-xs text-stone-700" dir="ltr">
                      {member.phone || '—'}
                    </td>
                    {family.hasAddress && (
                      <td className="px-3 py-2.5 text-xs text-stone-600">{member.address || '—'}</td>
                    )}
                    <td className="px-3 py-2.5 text-center font-mono-num text-xs font-bold text-emerald-700 whitespace-nowrap">
                      {formatLocalTimeArabic(timestamp)}
                    </td>
                    {family.hasSpiritualMeans && (
                      <td className="px-3 py-2.5 text-xs text-stone-700">
                        {spiritualLabels.length > 0 ? spiritualLabels.join(' · ') : '—'}
                      </td>
                    )}
                    <td className="px-3 py-2.5 text-xs text-stone-600">{member.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
