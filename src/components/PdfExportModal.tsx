import React, { useMemo, useState } from 'react';
import { CalendarRange, CheckSquare, Database, Download, FileText, Loader2, X } from 'lucide-react';
import type { AttendanceLog, FamilyConfig, Member, PdfExportOptions, PdfPeriodMode } from '../types';
import { ARABIC_MONTHS, buildOpenYearRange, parseIsoDate } from '../utils/arabic';
import { buildPdfReportData, generateFamilyPdfReport } from '../utils/pdfReport';
import { FAMILY_THEMES } from '../utils/themes';

interface Props {
  open: boolean;
  family: FamilyConfig;
  members: Member[];
  logs: AttendanceLog[];
  activeDate: string;
  todayIso: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

const PERIOD_MODES: ReadonlyArray<{ id: PdfPeriodMode; label: string; desc: string }> = [
  { id: 'week', label: 'أسبوع', desc: 'آخر 7 أيام' },
  { id: 'month', label: 'شهر', desc: 'شهر كامل' },
  { id: 'year', label: 'سنة', desc: 'سنة كاملة' },
  { id: 'custom', label: 'فترة مخصصة', desc: 'من تاريخ إلى تاريخ' },
  { id: 'all', label: 'كل السجل', desc: 'جميع الأيام' },
];

export const PdfExportModal: React.FC<Props> = ({
  open,
  family,
  members,
  logs,
  activeDate,
  todayIso,
  onClose,
  onSuccess,
  onError,
}) => {
  const initialParsed = useMemo(() => {
    const p = parseIsoDate(activeDate || todayIso);
    if (p) return p;
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
  }, [activeDate, todayIso]);
  const [periodMode, setPeriodMode] = useState<PdfPeriodMode>('month');
  const [referenceDate, setReferenceDate] = useState<string>(activeDate || todayIso);
  const [month, setMonth] = useState<number>(initialParsed.month);
  const [year, setYear] = useState<number>(initialParsed.year);
  const [customStart, setCustomStart] = useState<string>(
    `${initialParsed.year}-${String(initialParsed.month).padStart(2, '0')}-01`
  );
  const [customEnd, setCustomEnd] = useState<string>(activeDate || todayIso);
  const [includeAttendance, setIncludeAttendance] = useState<boolean>(true);
  const [includeDatabase, setIncludeDatabase] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);

  const palette = FAMILY_THEMES[family.theme] ?? FAMILY_THEMES.indigo;
  const yearOptions = useMemo(
    () => buildOpenYearRange(year, initialParsed.year),
    [year, initialParsed.year]
  );

  const options: PdfExportOptions = useMemo(
    () => ({
      periodMode,
      referenceDate,
      month,
      year,
      customStart,
      customEnd,
      includeAttendance,
      includeDatabase,
    }),
    [periodMode, referenceDate, month, year, customStart, customEnd, includeAttendance, includeDatabase]
  );

  const preview = useMemo(
    () => buildPdfReportData(family, members, logs, options, todayIso),
    [family, members, logs, options, todayIso]
  );

  if (!open) return null;

  const canExport = (includeAttendance || includeDatabase) && !exporting;

  const handleDownloadPdf = async () => {
    if (!canExport) return;
    setExporting(true);
    try {
      const { filename, pageCount } = await generateFamilyPdfReport(
        family,
        members,
        logs,
        options,
        todayIso
      );
      onSuccess(`تم تصدير ملف PDF بنجاح (${pageCount} صفحة): ${filename}`);
      onClose();
    } catch (err) {
      console.error('PDF export failed:', err);
      onError('تعذر إنشاء ملف PDF. يرجى المحاولة مرة أخرى.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-xs flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-export-modal-title"
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 max-w-2xl w-full overflow-hidden max-h-[92vh] flex flex-col">
        {/* Colored Header */}
        <div className={`${palette.headerBg} text-white px-6 py-4 flex items-center justify-between gap-3`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="pdf-export-modal-title" className="text-lg font-extrabold truncate">
                تصدير تقرير PDF — {family.name}
              </h2>
              <p className="text-xs text-white/80 truncate">
                اختر فترة الحضور ومحتويات التقرير لتحميل ملف PDF عربي منسّق وجاهز للطباعة والمشاركة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة تصدير PDF"
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* 1) Period Selection */}
          <div className="space-y-2.5">
            <label className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
              <CalendarRange className="w-4 h-4 text-amber-700" />
              <span>1) اختر فترة تقرير الحضور</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {PERIOD_MODES.map((m) => {
                const active = periodMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPeriodMode(m.id)}
                    aria-pressed={active}
                    className={`px-3 py-2.5 rounded-xl border text-center transition-all ${
                      active
                        ? `${palette.buttonBg} text-white border-transparent shadow-xs`
                        : 'bg-stone-50 hover:bg-stone-100 border-stone-200 text-stone-800'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{m.label}</div>
                    <div className={`text-[10px] mt-0.5 ${active ? 'text-white/80' : 'text-stone-500'}`}>
                      {m.desc}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Dynamic Period Pickers */}
            {periodMode === 'week' && (
              <div className="bg-stone-50 border border-stone-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-bold text-stone-700">نهاية الأسبوع (آخر 7 أيام حتى هذا التاريخ):</span>
                <input
                  type="date"
                  value={referenceDate}
                  onChange={(e) => e.target.value && setReferenceDate(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-stone-300 bg-white text-sm font-bold text-stone-900 tabular-nums"
                />
              </div>
            )}

            {periodMode === 'month' && (
              <div className="bg-stone-50 border border-stone-200 rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="text-xs font-bold text-stone-700">الشهر</span>
                  <select
                    value={month}
                    onChange={(e) => setMonth(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-sm font-bold text-stone-900"
                  >
                    {ARABIC_MONTHS.map((mName, idx) => (
                      <option key={mName} value={idx + 1}>
                        {mName}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-bold text-stone-700">السنة</span>
                  <select
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-sm font-bold text-stone-900 tabular-nums"
                  >
                    {yearOptions.map((yVal) => (
                      <option key={yVal} value={yVal}>
                        {yVal}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {periodMode === 'year' && (
              <div className="bg-stone-50 border border-stone-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-bold text-stone-700">اختر السنة المطلوبة:</span>
                <select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="px-4 py-2 rounded-xl border border-stone-300 bg-white text-sm font-bold text-stone-900 tabular-nums"
                >
                  {yearOptions.map((yVal) => (
                    <option key={yVal} value={yVal}>
                      {yVal}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {periodMode === 'custom' && (
              <div className="bg-stone-50 border border-stone-200 rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="text-xs font-bold text-stone-700">من تاريخ</span>
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => e.target.value && setCustomStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-sm font-bold text-stone-900 tabular-nums"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-bold text-stone-700">إلى تاريخ</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => e.target.value && setCustomEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-sm font-bold text-stone-900 tabular-nums"
                  />
                </label>
              </div>
            )}
          </div>

          {/* 2) Content Inclusion Toggles */}
          <div className="space-y-2.5">
            <div className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-emerald-700" />
              <span>2) محتويات ملف PDF</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-stone-200 bg-stone-50/70 hover:bg-stone-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAttendance}
                  onChange={(e) => setIncludeAttendance(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-emerald-700"
                />
                <div>
                  <div className="text-xs font-extrabold text-stone-900">تقرير الحضور والمتابعة</div>
                  <p className="text-[11px] text-stone-500 mt-0.5 leading-relaxed">
                    جدول أيام الحضور خلال الفترة ونسب الالتزام وتفاصيل حضور كل مخدوم
                    {family.hasSpiritualMeans ? ' والوسائط الروحية' : ''}.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-stone-200 bg-stone-50/70 hover:bg-stone-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeDatabase}
                  onChange={(e) => setIncludeDatabase(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-emerald-700"
                />
                <div>
                  <div className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-amber-700" />
                    <span>قاعدة البيانات وكل الأسماء</span>
                  </div>
                  <p className="text-[11px] text-stone-500 mt-0.5 leading-relaxed">
                    الكشف الكامل لجميع مخدومي الأسرة ({members.length} اسم) بالأرقام والعناوين وأعياد الميلاد والملاحظات.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Live Summary Preview Box */}
          <div className="rounded-2xl border border-amber-200/80 bg-[#FDFBF7] p-4 space-y-2">
            <div className="text-xs font-extrabold text-stone-900">{preview.period.label}</div>
            <div className="grid grid-cols-3 gap-3 pt-1 text-center tabular-nums">
              <div className="rounded-xl bg-white border border-stone-200/80 p-2.5">
                <div className="text-[11px] text-stone-500 font-bold">إجمالي الأسماء</div>
                <div className="text-lg font-extrabold text-stone-900">{members.length}</div>
              </div>
              <div className="rounded-xl bg-white border border-stone-200/80 p-2.5">
                <div className="text-[11px] text-stone-500 font-bold">أيام حضور بالفترة</div>
                <div className="text-lg font-extrabold text-emerald-700">
                  {preview.recordedDatesInPeriod.length}
                </div>
              </div>
              <div className="rounded-xl bg-white border border-stone-200/80 p-2.5">
                <div className="text-[11px] text-stone-500 font-bold">متوسط نسبة الحضور</div>
                <div className="text-lg font-extrabold text-amber-700">{preview.averageAttendancePct}%</div>
              </div>
            </div>
          </div>

          {!includeAttendance && !includeDatabase && (
            <div className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              يرجى اختيار قسم واحد على الأقل (تقرير الحضور أو قاعدة البيانات) لتصدير الملف.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-stone-50 border-t border-stone-200 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 text-xs sm:text-sm font-bold transition-colors"
          >
            إلغاء
          </button>

          <button
            type="button"
            disabled={!canExport}
            onClick={handleDownloadPdf}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-extrabold transition-colors disabled:opacity-50 ${palette.buttonBg}`}
          >
            {exporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري تجهيز ملف PDF...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>تحميل ملف PDF الآن</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
