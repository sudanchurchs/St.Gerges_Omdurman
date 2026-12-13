import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileJson,
  FileSpreadsheet,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AttendanceLog, FamilyConfig, LogType, Member } from '../types';
import { SPIRITUAL_ITEMS } from '../types';
import { formatArabicDateShort, formatLocalTimeArabic, normalizeArabic } from '../utils/arabic';
import { exportLogsExcelOrCsv } from '../utils/excel';

interface Props {
  family: FamilyConfig;
  members: Member[];
  logs: AttendanceLog[];
  onDeleteLog: (log: AttendanceLog) => void;
  onExportJson: () => void;
  onRestoreJsonFile: (file: File) => void;
  onImportExcelFile: (file: File) => void;
}

const LOG_LABELS: Record<LogType, string> = {
  attendance: 'حضور',
  bible: 'الكتاب المقدس',
  prayer: 'الصلاة',
  communion: 'التناول',
  confession: 'الاعتراف',
  visitation: 'افتقاد',
};

export const LogsDatabaseTab: React.FC<Props> = ({
  family,
  members,
  logs,
  onDeleteLog,
  onExportJson,
  onRestoreJsonFile,
  onImportExcelFile,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | LogType>('all');
  const [dateFilter, setDateFilter] = useState('');
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);

  const memberNameMap = useMemo(() => new Map(members.map((m) => [m.id, m.name])), [members]);

  const availableDates = useMemo(() => {
    const set = new Set<string>();
    for (const l of logs) set.add(l.date);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const normQ = normalizeArabic(query);
    return [...logs]
      .filter((l) => {
        if (typeFilter !== 'all' && l.type !== typeFilter) return false;
        if (dateFilter && l.date !== dateFilter) return false;
        if (normQ) {
          const mName = normalizeArabic(memberNameMap.get(l.memberId) ?? '');
          const note = normalizeArabic(l.note ?? '');
          const label = normalizeArabic(LOG_LABELS[l.type] ?? '');
          if (!mName.includes(normQ) && !note.includes(normQ) && !label.includes(normQ)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [logs, typeFilter, dateFilter, query, memberNameMap]);

  const handleExport = (format: 'xlsx' | 'csv') => {
    const rows = filteredLogs.map((l) => ({
      date: formatArabicDateShort(l.date),
      time: formatLocalTimeArabic(l.timestamp),
      memberName: memberNameMap.get(l.memberId) ?? 'مخدوم محذوف',
      typeLabel: LOG_LABELS[l.type],
      note: l.note ?? '',
    }));
    exportLogsExcelOrCsv(family, rows, format);
  };

  return (
    <div className="space-y-4">
      {/* Filters & Backup Actions */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="بحث في سجل البيانات"
                placeholder="بحث بالاسم أو النوع أو الملاحظات..."
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-stone-200 text-xs focus:outline-none focus:border-amber-500"
              />
            </div>

            <select
              aria-label="تصفية حسب نوع السجل"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | LogType)}
              className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700"
            >
              <option value="all">جميع السجلات ({logs.length})</option>
              <option value="attendance">حضور</option>
              <option value="visitation">افتقاد</option>
              {family.hasSpiritualMeans &&
                SPIRITUAL_ITEMS.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label}
                  </option>
                ))}
            </select>

            <select
              aria-label="تصفية حسب التاريخ"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700"
            >
              <option value="">كل التواريخ</option>
              {availableDates.map((d) => (
                <option key={d} value={d}>
                  {formatArabicDateShort(d)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportExcelFile(file);
                e.target.value = '';
              }}
            />
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onRestoreJsonFile(file);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => handleExport('xlsx')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-bold text-stone-700"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>تصدير Excel</span>
            </button>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-bold text-stone-700"
            >
              <Download className="w-3.5 h-3.5 text-stone-600" />
              <span>تصدير CSV</span>
            </button>
            <button
              type="button"
              onClick={() => excelInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-bold text-stone-700"
            >
              <Upload className="w-3.5 h-3.5 text-stone-600" />
              <span>استيراد Excel/CSV</span>
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-bold text-amber-900"
            >
              <FileJson className="w-3.5 h-3.5" />
              <span>نسخة احتياطية JSON</span>
            </button>
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-xs font-bold text-white"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>استعادة JSON</span>
            </button>
          </div>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        {filteredLogs.length === 0 ? (
          <div className="py-12 text-center text-sm text-stone-500">
            لا توجد سجلات مسجلة مطابقة للبحث حالياً.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[65vh]">
            <table className="w-full text-sm border-collapse">
              <thead className="sticky top-0 bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
                <tr>
                  <th className="px-3 py-3 text-right font-bold">التاريخ</th>
                  <th className="px-3 py-3 text-center font-bold">التوقيت الدقيق</th>
                  <th className="px-3 py-3 text-right font-bold">المخدوم</th>
                  <th className="px-3 py-3 text-right font-bold">نوع السجل</th>
                  <th className="px-3 py-3 text-right font-bold">ملاحظات</th>
                  <th className="px-3 py-3 text-center font-bold w-16 no-print">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-stone-50/70">
                    <td className="px-3 py-2.5 text-xs font-bold text-stone-800 tabular-nums whitespace-nowrap">
                      {formatArabicDateShort(log.date)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono-num text-xs text-stone-600 whitespace-nowrap">
                      {formatLocalTimeArabic(log.timestamp)}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-stone-900">
                      {memberNameMap.get(log.memberId) ?? 'مخدوم غير موجود'}
                    </td>
                    <td className="px-3 py-2.5 text-xs font-bold text-stone-700">
                      {LOG_LABELS[log.type]}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-stone-600">{log.note || '—'}</td>
                    <td className="px-3 py-2.5 text-center no-print">
                      <button
                        type="button"
                        onClick={() => onDeleteLog(log)}
                        aria-label={`حذف سجل ${LOG_LABELS[log.type]}`}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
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
