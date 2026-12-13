import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import {
  ARABIC_DAYS_SHORT,
  ARABIC_MONTHS,
  buildMonthGrid,
  buildOpenYearRange,
  formatArabicDateFull,
  formatArabicDateShort,
  getTodayIsoDate,
  parseIsoDate,
} from '../utils/arabic';

interface Props {
  activeDate: string;
  onSelectDate: (isoDate: string) => void;
  recordedDates: Set<string>;
  compact?: boolean;
  labelPrefix?: string;
}

export const ArabicCalendar: React.FC<Props> = ({
  activeDate,
  onSelectDate,
  recordedDates,
  compact = false,
  labelPrefix,
}) => {
  const [open, setOpen] = useState(false);
  const todayIso = getTodayIsoDate();
  const parsedActive = parseIsoDate(activeDate) ?? parseIsoDate(todayIso)!;

  const [viewYear, setViewYear] = useState(parsedActive.year);
  const [viewMonth0, setViewMonth0] = useState(parsedActive.month - 1);
  const [yearInput, setYearInput] = useState(String(parsedActive.year));

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const p = parseIsoDate(activeDate);
    if (p) {
      setViewYear(p.year);
      setViewMonth0(p.month - 1);
      setYearInput(String(p.year));
    }
  }, [activeDate]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth0), [viewYear, viewMonth0]);
  const yearOptions = useMemo(() => buildOpenYearRange(viewYear), [viewYear]);

  const stepMonth = (delta: number) => {
    let nextMonth = viewMonth0 + delta;
    let nextYear = viewYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear = Math.max(1900, viewYear - 1);
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear = viewYear + 1;
    }
    setViewMonth0(nextMonth);
    setViewYear(nextYear);
    setYearInput(String(nextYear));
  };

  const stepYear = (delta: number) => {
    const next = Math.max(1900, viewYear + delta);
    setViewYear(next);
    setYearInput(String(next));
  };

  const commitYearInput = () => {
    const parsed = parseInt(yearInput.trim(), 10);
    if (Number.isFinite(parsed) && parsed >= 1900 && parsed <= 9999) {
      setViewYear(parsed);
      setYearInput(String(parsed));
    } else {
      setYearInput(String(viewYear));
    }
  };

  const isTodaySelected = activeDate === todayIso;

  return (
    <div ref={containerRef} className="relative inline-flex items-center gap-2 no-print">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="اختيار التاريخ النشط من التقويم العربي"
        className={`inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white text-stone-800 hover:border-amber-500/70 hover:bg-amber-50/40 transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs font-semibold' : 'px-4 py-2.5 text-sm font-bold'
        }`}
      >
        <CalendarIcon className="w-4 h-4 text-amber-700 shrink-0" />
        {labelPrefix && <span className="text-stone-500 font-medium">{labelPrefix}</span>}
        <span className="tabular-nums">{formatArabicDateFull(activeDate)}</span>
      </button>

      {!isTodaySelected && (
        <button
          type="button"
          onClick={() => onSelectDate(todayIso)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-100 text-amber-900 hover:bg-amber-200 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          العودة لليوم
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="التقويم العربي المفتوح"
          className="absolute top-full right-0 mt-2 z-50 w-[332px] max-w-[calc(100vw-2rem)] bg-white border border-stone-200 rounded-2xl shadow-xl p-4 space-y-3.5"
        >
          {/* Open-ended Year Row */}
          <div className="flex items-center gap-1.5 bg-stone-50 p-1.5 rounded-xl border border-stone-200/70">
            <button
              type="button"
              onClick={() => stepYear(-1)}
              className="px-2 py-1 rounded-lg bg-white border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-100 transition-colors whitespace-nowrap"
            >
              سنة -
            </button>
            <select
              aria-label="اختيار السنة"
              value={viewYear}
              onChange={(e) => {
                const y = Number(e.target.value);
                setViewYear(y);
                setYearInput(String(y));
              }}
              className="flex-1 min-w-0 bg-white border border-stone-200 rounded-lg px-2 py-1 text-xs font-bold text-stone-800 tabular-nums"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1900}
              max={9999}
              aria-label="كتابة أي سنة مباشرة"
              value={yearInput}
              onChange={(e) => setYearInput(e.target.value)}
              onBlur={commitYearInput}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitYearInput();
              }}
              className="w-16 bg-white border border-stone-200 rounded-lg px-1.5 py-1 text-xs font-bold text-center text-stone-800 tabular-nums"
              placeholder="السنة"
            />
            <button
              type="button"
              onClick={() => stepYear(1)}
              className="px-2 py-1 rounded-lg bg-white border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-100 transition-colors whitespace-nowrap"
            >
              سنة +
            </button>
          </div>

          {/* Month Navigation */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label="الشهر السابق"
              className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-700"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <select
              aria-label="اختيار الشهر"
              value={viewMonth0}
              onChange={(e) => setViewMonth0(Number(e.target.value))}
              className="flex-1 text-center bg-transparent font-bold text-sm text-stone-900 cursor-pointer focus:outline-none"
            >
              {ARABIC_MONTHS.map((m, idx) => (
                <option key={m} value={idx}>
                  {m} {viewYear}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label="الشهر التالي"
              className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-700"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          {/* Days Header */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {ARABIC_DAYS_SHORT.map((d) => (
              <div key={d} className="text-[11px] font-bold text-stone-500 py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Day Cells */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const isSelected = cell.isoDate === activeDate;
              const isToday = cell.isoDate === todayIso;
              const hasAttendance = recordedDates.has(cell.isoDate);

              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  onClick={() => {
                    onSelectDate(cell.isoDate);
                    setOpen(false);
                  }}
                  className={`relative h-9 rounded-lg text-xs font-semibold tabular-nums flex flex-col items-center justify-center transition-colors ${
                    isSelected
                      ? 'bg-stone-900 text-white font-bold'
                      : isToday
                      ? 'bg-amber-100 text-amber-950 border border-amber-400 font-bold'
                      : cell.inCurrentMonth
                      ? 'text-stone-800 hover:bg-stone-100'
                      : 'text-stone-300 hover:bg-stone-50'
                  }`}
                >
                  <span>{cell.day}</span>
                  {hasAttendance && (
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                        isSelected ? 'bg-emerald-400' : 'bg-emerald-600'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend & Quick Today Button */}
          <div className="pt-2.5 border-t border-stone-100 flex items-center justify-between gap-2 text-[11px] text-stone-500">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                أيام بها حضور
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-amber-300 border border-amber-500" />
                اليوم (مباشر)
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onSelectDate(todayIso);
                setOpen(false);
              }}
              className="text-amber-800 font-bold hover:underline whitespace-nowrap"
            >
              اليوم: {formatArabicDateShort(todayIso)}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
