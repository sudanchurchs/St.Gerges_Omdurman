import React, { useMemo, useRef } from 'react';
import {
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Phone,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AttendanceLog,
  FamilyConfig,
  Member,
  RegularityStatus,
  SpiritualKey,
} from '../types';
import { SPIRITUAL_ITEMS } from '../types';
import { formatArabicDateFull, formatArabicDateShort } from '../utils/arabic';
import {
  computeRegularityStatus,
  getMemberAttendanceSummary,
  hasLogOnDate,
} from '../utils/attendanceLogic';
import { buildWhatsAppUrl, formatPhoneForContacts } from '../utils/phone';
import { FAMILY_THEMES } from '../utils/themes';
import { WhatsAppIcon } from './WhatsAppIcon';

interface Props {
  family: FamilyConfig;
  members: Member[];
  logs: AttendanceLog[];
  activeDate: string;
  highlightedMemberId: string | null;
  onAddMemberClick: () => void;
  onUpdateMember: (memberId: string, patch: Partial<Member>) => void;
  onRequestDeleteMember: (member: Member) => void;
  onToggleLog: (memberId: string, type: 'attendance' | SpiritualKey) => void;
  onImportExcelFile: (file: File) => void;
  onExportExcel: () => void;
  onExportJson: () => void;
  onOpenPdfExport: () => void;
}

const REGULARITY_META: Record<RegularityStatus, { label: string; cls: string }> = {
  regular: { label: 'منتظم', cls: 'text-emerald-700 font-bold' },
  intermittent: { label: 'متقطع', cls: 'text-amber-700 font-bold' },
  irregular: { label: 'غير منتظم', cls: 'text-red-700 font-bold' },
};

export const MainRosterTab: React.FC<Props> = ({
  family,
  members,
  logs,
  activeDate,
  highlightedMemberId,
  onAddMemberClick,
  onUpdateMember,
  onRequestDeleteMember,
  onToggleLog,
  onImportExcelFile,
  onExportExcel,
  onExportJson,
  onOpenPdfExport,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const palette = FAMILY_THEMES[family.theme] ?? FAMILY_THEMES.indigo;

  const activePresentCount = useMemo(() => {
    const presentIds = new Set<string>();
    for (const l of logs) {
      if (l.type === 'attendance' && l.date === activeDate) {
        presentIds.add(l.memberId);
      }
    }
    return members.filter((m) => presentIds.has(m.id)).length;
  }, [logs, members, activeDate]);

  const attendancePct =
    members.length > 0 ? Math.round((activePresentCount / members.length) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onAddMemberClick}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-bold transition-colors whitespace-nowrap ${palette.buttonBg}`}
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مخدوم جديد</span>
          </button>

          <div className="text-sm text-stone-700 font-medium flex flex-wrap items-center gap-2">
            <span className="font-bold text-stone-900">{formatArabicDateFull(activeDate)}</span>
            <span aria-hidden="true" className="text-stone-300">·</span>
            <span className="tabular-nums">
              الحضور: <strong className="text-emerald-700">{activePresentCount}</strong> / {members.length} ({attendancePct}%)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.htm,.html"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportExcelFile(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 text-xs font-bold transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>استيراد Excel / CSV</span>
          </button>

          <button
            type="button"
            onClick={onOpenPdfExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 text-xs font-extrabold transition-colors whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-rose-700" />
            <span>تصدير PDF</span>
          </button>

          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 text-xs font-bold transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>تصدير Excel</span>
          </button>

          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 text-xs font-bold transition-colors whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5 text-amber-700" />
            <span>نسخة JSON</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {members.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center space-y-4">
          <div className="text-lg font-bold text-stone-800">لا يوجد مخدومون مسجلون في {family.name} بعد</div>
          <p className="text-sm text-stone-500 max-w-md mx-auto">
            يمكنك إضافة أول مخدوم مباشرة أو استيراد قائمة الأسماء من ملف Excel أو CSV بضغطة زر.
          </p>
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onAddMemberClick}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-bold ${palette.buttonBg}`}
            >
              <Plus className="w-4 h-4" />
              <span>إضافة مخدوم جديد</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 text-stone-700 text-sm font-bold hover:bg-stone-50"
            >
              <Download className="w-4 h-4" />
              <span>استيراد Excel / CSV</span>
            </button>
          </div>
        </div>
      ) : (
        /* Responsive Sticky Roster Table */
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
          <div className="overflow-x-auto max-h-[70vh]">
            <table className="w-full border-collapse text-sm">
              <thead className="sticky top-0 z-20 bg-stone-100 text-stone-700 border-b border-stone-200">
                <tr>
                  {/* Independent Delete Column on far right (RTL) */}
                  <th
                    scope="col"
                    className="sticky right-0 z-30 bg-stone-100 w-11 min-w-[44px] px-1.5 py-3 text-center text-xs font-bold border-l border-stone-200 no-print"
                  >
                    حذف
                  </th>
                  {/* Sticky Name Column */}
                  <th
                    scope="col"
                    className="sticky right-[44px] z-30 bg-stone-100 min-w-[168px] px-2.5 py-3 text-right text-xs font-bold border-l border-stone-200"
                  >
                    الاسم
                  </th>
                  <th scope="col" className="min-w-[164px] px-2.5 py-3 text-right text-xs font-bold">
                    رقم التليفون
                  </th>
                  {family.hasBirthday && (
                    <th scope="col" className="min-w-[112px] px-2 py-3 text-right text-xs font-bold">
                      تاريخ الميلاد
                    </th>
                  )}
                  {family.hasAddress && (
                    <th scope="col" className="min-w-[118px] px-2.5 py-3 text-right text-xs font-bold">
                      العنوان
                    </th>
                  )}
                  <th scope="col" className="min-w-[108px] px-2.5 py-3 text-right text-xs font-bold">
                    ملاحظات
                  </th>
                  <th scope="col" className="min-w-[68px] px-2 py-3 text-center text-xs font-bold bg-emerald-50/70 text-emerald-900">
                    الحضور
                  </th>
                  <th scope="col" className="min-w-[94px] px-2 py-3 text-center text-xs font-bold">
                    آخر حضور
                  </th>
                  <th scope="col" className="min-w-[68px] px-2 py-3 text-center text-xs font-bold">
                    الإجمالي
                  </th>
                  {family.hasSpiritualMeans &&
                    SPIRITUAL_ITEMS.map((item) => (
                      <th
                        key={item.key}
                        scope="col"
                        className="min-w-[78px] px-1.5 py-3 text-center text-xs font-bold bg-amber-50/50 text-stone-800"
                      >
                        {item.label}
                      </th>
                    ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-stone-100">
                {members.map((member, index) => {
                  const isPresent = hasLogOnDate(logs, member.id, 'attendance', activeDate);
                  const summary = getMemberAttendanceSummary(logs, member.id);
                  const phoneInfo = formatPhoneForContacts(member.phone, member.notes);
                  const waUrl = buildWhatsAppUrl(member.phone, member.notes);
                  const isHighlighted = highlightedMemberId === member.id;

                  return (
                    <tr
                      key={member.id}
                      id={`member-row-${member.id}`}
                      className={`group transition-colors hover:bg-stone-50/90 ${
                        isHighlighted ? 'animate-row-highlight ring-2 ring-amber-400' : ''
                      }`}
                    >
                      {/* Independent far-right delete column OUTSIDE name box */}
                      <td className="sticky right-0 z-10 bg-white group-hover:bg-stone-50 px-1.5 py-2 text-center border-l border-stone-200/80 no-print">
                        <button
                          type="button"
                          onClick={() => onRequestDeleteMember(member)}
                          aria-label={`حذف ${member.name} نهائياً`}
                          title="حذف المخدوم نهائياً"
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 hover:text-red-700 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>

                      {/* Name + Serial Number */}
                      <td className="sticky right-[44px] z-10 bg-white group-hover:bg-stone-50 px-2.5 py-2 border-l border-stone-200/80">
                        <div className="flex items-center gap-1.5">
                          <span className="w-6 text-xs font-bold text-stone-400 tabular-nums shrink-0 text-center">
                            {index + 1}
                          </span>
                          <input
                            type="text"
                            aria-label={`اسم المخدوم رقم ${index + 1}`}
                            value={member.name}
                            onChange={(e) => onUpdateMember(member.id, { name: e.target.value })}
                            className="w-full bg-transparent px-1.5 py-1.5 rounded-lg font-bold text-stone-900 border border-transparent hover:border-stone-200 focus:border-amber-500 focus:bg-white focus:outline-none"
                          />
                        </div>
                      </td>

                      {/* Phone + Direct Call & WhatsApp */}
                      <td className="px-2 py-2">
                        <div className="flex items-center gap-1">
                          <input
                            type="tel"
                            dir="ltr"
                            aria-label={`رقم تليفون ${member.name}`}
                            value={member.phone}
                            placeholder="09xxxxxxxx"
                            onChange={(e) => onUpdateMember(member.id, { phone: e.target.value })}
                            className="w-[102px] bg-transparent px-1.5 py-1.5 rounded-lg text-left font-mono-num text-xs text-stone-800 border border-transparent hover:border-stone-200 focus:border-amber-500 focus:bg-white focus:outline-none"
                          />
                          {phoneInfo.isValid && (
                            <div className="flex items-center gap-1 shrink-0 no-print">
                              <a
                                href={phoneInfo.telHref}
                                aria-label={`اتصال هاتفي بـ ${member.name}`}
                                title={`اتصال: ${phoneInfo.e164}`}
                                className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`واتساب ${member.name}`}
                                  title={`واتساب: ${phoneInfo.e164}`}
                                  className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
                                >
                                  <WhatsAppIcon className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Conditional Birthday Column */}
                      {family.hasBirthday && (
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            dir="ltr"
                            aria-label={`تاريخ ميلاد ${member.name}`}
                            value={member.birthday}
                            placeholder="DD/MM/YYYY"
                            onChange={(e) => onUpdateMember(member.id, { birthday: e.target.value })}
                            className="w-full bg-transparent px-2 py-1.5 rounded-lg text-center font-mono-num text-xs text-stone-700 border border-transparent hover:border-stone-200 focus:border-amber-500 focus:bg-white focus:outline-none"
                          />
                        </td>
                      )}

                      {/* Conditional Address Column */}
                      {family.hasAddress && (
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            aria-label={`عنوان ${member.name}`}
                            value={member.address}
                            placeholder="العنوان..."
                            onChange={(e) => onUpdateMember(member.id, { address: e.target.value })}
                            className="w-full bg-transparent px-2 py-1.5 rounded-lg text-xs text-stone-700 border border-transparent hover:border-stone-200 focus:border-amber-500 focus:bg-white focus:outline-none"
                          />
                        </td>
                      )}

                      {/* Notes */}
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          aria-label={`ملاحظات ${member.name}`}
                          value={member.notes}
                          placeholder="ملاحظات..."
                          onChange={(e) => onUpdateMember(member.id, { notes: e.target.value })}
                          className="w-full bg-transparent px-2 py-1.5 rounded-lg text-xs text-stone-700 border border-transparent hover:border-stone-200 focus:border-amber-500 focus:bg-white focus:outline-none"
                        />
                      </td>

                      {/* Active-date Attendance Checkbox */}
                      <td className="px-3 py-2 text-center bg-emerald-50/25">
                        <input
                          type="checkbox"
                          checked={isPresent}
                          onChange={() => onToggleLog(member.id, 'attendance')}
                          aria-label={`تسجيل حضور ${member.name} بتاريخ ${formatArabicDateShort(activeDate)}`}
                          className="w-5 h-5 rounded accent-emerald-700 cursor-pointer"
                        />
                      </td>

                      {/* Last Attendance */}
                      <td className="px-3 py-2 text-center text-xs text-stone-600 tabular-nums whitespace-nowrap">
                        {summary.lastAttendanceDate ? formatArabicDateShort(summary.lastAttendanceDate) : '—'}
                      </td>

                      {/* Total Attendance */}
                      <td className="px-3 py-2 text-center font-bold text-stone-900 tabular-nums">
                        {summary.totalAttendance}
                      </td>

                      {/* 4 Spiritual Means (ONLY for families that have them!) */}
                      {family.hasSpiritualMeans &&
                        SPIRITUAL_ITEMS.map((item) => {
                          const checked = hasLogOnDate(logs, member.id, item.key, activeDate);
                          const reg = computeRegularityStatus(logs, member.id, item.key, activeDate);
                          const meta = REGULARITY_META[reg.status];

                          return (
                            <td key={item.key} className="px-2 py-2 text-center bg-amber-50/15">
                              <div className="flex flex-col items-center gap-1">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => onToggleLog(member.id, item.key)}
                                  aria-label={`${item.label} لـ ${member.name}`}
                                  className="w-4 h-4 rounded accent-amber-700 cursor-pointer"
                                />
                                <span className={`text-[11px] leading-none ${meta.cls}`}>
                                  {meta.label}
                                </span>
                              </div>
                            </td>
                          );
                        })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
