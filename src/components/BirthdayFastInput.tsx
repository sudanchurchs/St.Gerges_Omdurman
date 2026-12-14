import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Cake, CalendarDays, Check, Eraser, X } from 'lucide-react';
import type { MinistryStage } from '../types';
import { ARABIC_MONTHS, toWesternDigits } from '../utils/arabic';
import { parseBirthdayString } from '../utils/attendanceLogic';
import {
  buildBirthdayYearOptions,
  composeBirthdayValue,
  formatBirthdayArabicPreview,
  formatBirthdayTyping,
  getDaysInMonth,
  getSuggestedBirthYears,
} from '../utils/birthdayInput';

interface Props {
  value: string;
  onChange: (nextValue: string) => void;
  stageGroup?: MinistryStage;
  memberName?: string;
  inputId?: string;
  ariaLabel: string;
  variant?: 'table' | 'modal';
}

export const BirthdayFastInput: React.FC<Props> = ({
  value,
  onChange,
  stageGroup = 'elementary',
  memberName,
  inputId,
  ariaLabel,
  variant = 'table',
}) => {
  const [open, setOpen] = useState(false);
  const [dayText, setDayText] = useState('');
  const [monthText, setMonthText] = useState('');
  const [yearText, setYearText] = useState('');
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties>({});

  const anchorRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const dayInputRef = useRef<HTMLInputElement>(null);
  const monthInputRef = useRef<HTMLInputElement>(null);
  const yearInputRef = useRef<HTMLInputElement>(null);

  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => buildBirthdayYearOptions(currentYear), [currentYear]);
  const suggestedYears = useMemo(
    () => getSuggestedBirthYears(stageGroup, currentYear),
    [stageGroup, currentYear]
  );

  // Sync popover draft state whenever it opens
  const openPopover = () => {
    const parsed = parseBirthdayString(value);
    if (parsed) {
      setDayText(String(parsed.day));
      setMonthText(String(parsed.month));
      setYearText(parsed.year ? String(parsed.year) : '');
    } else {
      setDayText('');
      setMonthText('');
      setYearText('');
    }
    setOpen(true);
  };

  // Smart viewport-safe positioning (never clipped by scrollable table containers)
  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const popRect = popoverRef.current?.getBoundingClientRect();
      const popWidth = popRect?.width ? Math.ceil(popRect.width) : Math.min(340, window.innerWidth - 16);
      const popHeight = Math.min(
        popRect?.height ? Math.ceil(popRect.height) : 410,
        window.innerHeight - 24
      );

      const spaceBelow = window.innerHeight - rect.bottom;
      const openAbove = spaceBelow < popHeight + 16 && rect.top > spaceBelow;
      const rawTop = openAbove ? rect.top - popHeight - 8 : rect.bottom + 8;
      const top = Math.max(12, Math.min(rawTop, window.innerHeight - popHeight - 12));

      // Center horizontally relative to anchor, clamped strictly inside viewport
      const desiredLeft = rect.left + rect.width / 2 - popWidth / 2;
      const left = Math.max(8, Math.min(desiredLeft, window.innerWidth - popWidth - 8));

      setPopoverStyle({
        position: 'fixed',
        top: `${top}px`,
        left: `${left}px`,
        maxHeight: 'calc(100vh - 24px)',
        zIndex: 80,
      });
    };

    updatePosition();
    const rafId = window.requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    const timer = window.setTimeout(() => {
      dayInputRef.current?.focus();
      dayInputRef.current?.select();
    }, 20);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  // Close on Escape or outside click
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        anchorRef.current &&
        !anchorRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  const parsedDay = dayText ? Number(dayText) : null;
  const parsedMonth = monthText ? Number(monthText) : null;
  const parsedYear = yearText.length === 4 ? Number(yearText) : null;

  const validMonth = parsedMonth && parsedMonth >= 1 && parsedMonth <= 12 ? parsedMonth : null;
  const maxDayForMonth = validMonth ? getDaysInMonth(validMonth, parsedYear) : 31;
  const validDay = parsedDay && parsedDay >= 1 && parsedDay <= maxDayForMonth ? parsedDay : null;
  const validYear = parsedYear && parsedYear >= 1900 && parsedYear <= 2100 ? parsedYear : null;
  const hasPartialInvalidYear = yearText.length > 0 && yearText.length < 4;

  const canApply = validDay !== null && validMonth !== null && !hasPartialInvalidYear;
  const arabicPreview = canApply ? formatBirthdayArabicPreview(validDay, validMonth, validYear) : '';

  const applySelection = () => {
    if (!canApply) return;
    const formatted = composeBirthdayValue(validDay, validMonth, validYear);
    if (formatted) {
      onChange(formatted);
      setOpen(false);
    }
  };

  const handleClear = () => {
    setDayText('');
    setMonthText('');
    setYearText('');
    onChange('');
    setOpen(false);
  };

  const handleDirectInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatBirthdayTyping(e.target.value, value);
    onChange(formatted);
  };

  const handleDayInput = (raw: string) => {
    const western = toWesternDigits(raw);
    const hitSeparator = /[\/\-\s.]/.test(western);
    const digits = western.replace(/\D/g, '').slice(0, 2);
    setDayText(digits);
    const num = Number(digits);
    if (
      (digits.length === 2) ||
      (digits.length === 1 && num >= 4) ||
      (hitSeparator && digits.length >= 1)
    ) {
      monthInputRef.current?.focus();
      monthInputRef.current?.select();
    }
  };

  const handleMonthInput = (raw: string) => {
    const western = toWesternDigits(raw);
    const hitSeparator = /[\/\-\s.]/.test(western);
    const digits = western.replace(/\D/g, '').slice(0, 2);

    // If user typed "1" followed by 3..9 (e.g. typing "1" for Jan then starting year), split cleanly
    if (digits.length === 2 && Number(digits) > 12) {
      setMonthText(digits[0]);
      setYearText((prev) => (prev ? prev : digits[1]));
      yearInputRef.current?.focus();
      return;
    }

    setMonthText(digits);
    const num = Number(digits);
    if (
      digits.length === 2 ||
      (digits.length === 1 && num >= 2 && num <= 9) ||
      (hitSeparator && digits.length >= 1)
    ) {
      yearInputRef.current?.focus();
      yearInputRef.current?.select();
    }
  };

  const handleYearInput = (raw: string) => {
    const digits = toWesternDigits(raw).replace(/\D/g, '').slice(0, 4);
    setYearText(digits);
  };

  const handlePopoverKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && canApply) {
      e.preventDefault();
      applySelection();
    }
  };

  const isModal = variant === 'modal';

  return (
    <div ref={anchorRef} className="relative flex items-center gap-1">
      <input
        id={inputId}
        type="text"
        inputMode="numeric"
        dir="ltr"
        aria-label={ariaLabel}
        title="اكتب التاريخ مباشرة (مثال: 15/5/2010 أو 1552010) أو اضغط أيقونة القائمة السريعة"
        value={value}
        placeholder="يوم/شهر/سنة"
        onChange={handleDirectInputChange}
        className={
          isModal
            ? 'flex-1 px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-amber-500 focus:outline-none text-sm font-mono-num text-center'
            : 'w-[96px] bg-transparent px-1.5 py-1.5 rounded-lg text-center font-mono-num text-xs text-stone-700 border border-transparent hover:border-stone-200 focus:border-amber-500 focus:bg-white focus:outline-none'
        }
      />

      <button
        type="button"
        onClick={() => (open ? setOpen(false) : openPopover())}
        aria-label={memberName ? `اختيار سريع لتاريخ ميلاد ${memberName}` : 'اختيار سريع لتاريخ الميلاد'}
        aria-expanded={open}
        title="قائمة اختيار سريع لتاريخ الميلاد (بدون تقليب السنين)"
        className={
          isModal
            ? 'inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 text-xs font-bold transition-colors shrink-0'
            : 'p-1.5 rounded-lg text-amber-700 hover:bg-amber-50 hover:text-amber-900 transition-colors shrink-0 no-print'
        }
      >
        <CalendarDays className={isModal ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
        {isModal && <span>اختيار سريع</span>}
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={memberName ? `إدخال سريع لتاريخ ميلاد ${memberName}` : 'إدخال سريع لتاريخ الميلاد'}
            dir="rtl"
            style={popoverStyle}
            onKeyDown={handlePopoverKeyDown}
            className="w-[340px] max-w-[calc(100vw-16px)] bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-y-auto text-stone-900"
          >
            {/* Header */}
            <div className="bg-amber-700 text-white px-4 py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Cake className="w-4 h-4 shrink-0" />
                <div className="truncate">
                  <div className="text-xs font-extrabold leading-tight">إدخال سريع لتاريخ الميلاد</div>
                  {memberName && (
                    <div className="text-[11px] text-amber-100 truncate">{memberName}</div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="إغلاق قائمة تاريخ الميلاد"
                className="p-1 rounded-lg bg-white/15 hover:bg-white/25 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-3 space-y-2.5">
              {/* 1. Ultra-Fast Auto-Advance 3-Box Numeric Entry (RTL-aligned directly above matching dropdowns) */}
              <div>
                <div className="text-[11px] font-bold text-stone-500 mb-1">
                  اكتب الأرقام مباشرة (ينتقل تلقائياً بين الخانات):
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-stone-600 text-center mb-1">
                      اليوم (1-31)
                    </label>
                    <input
                      ref={dayInputRef}
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      aria-label="يوم الميلاد"
                      placeholder="15"
                      value={dayText}
                      onChange={(e) => handleDayInput(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl border border-stone-300 focus:border-amber-600 focus:outline-none text-center font-mono-num text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-stone-600 text-center mb-1">
                      الشهر (1-12)
                    </label>
                    <input
                      ref={monthInputRef}
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      aria-label="شهر الميلاد"
                      placeholder="5 أو 12"
                      value={monthText}
                      onChange={(e) => handleMonthInput(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl border border-stone-300 focus:border-amber-600 focus:outline-none text-center font-mono-num text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-stone-600 text-center mb-1">
                      السنة (اختياري)
                    </label>
                    <input
                      ref={yearInputRef}
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      aria-label="سنة الميلاد"
                      placeholder="2012"
                      value={yearText}
                      onChange={(e) => handleYearInput(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl border border-stone-300 focus:border-amber-600 focus:outline-none text-center font-mono-num text-sm font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* 2. One-Tap Dropdowns (Day / Arabic Month / Year) */}
              <div className="grid grid-cols-3 gap-2">
                <select
                  aria-label="اختيار يوم الميلاد من القائمة"
                  value={validDay ? String(validDay) : ''}
                  onChange={(e) => setDayText(e.target.value)}
                  className="px-2 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-bold text-stone-800 focus:border-amber-600 focus:outline-none"
                >
                  <option value="">اليوم</option>
                  {Array.from({ length: maxDayForMonth }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={String(d)}>
                      {d}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="اختيار شهر الميلاد من القائمة"
                  value={validMonth ? String(validMonth) : ''}
                  onChange={(e) => {
                    const mVal = e.target.value;
                    setMonthText(mVal);
                    if (mVal && validDay) {
                      const nextMax = getDaysInMonth(Number(mVal), validYear);
                      if (validDay > nextMax) {
                        setDayText(String(nextMax));
                      }
                    }
                  }}
                  className="px-2 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-bold text-stone-800 focus:border-amber-600 focus:outline-none"
                >
                  <option value="">الشهر</option>
                  {ARABIC_MONTHS.map((label, idx) => (
                    <option key={label} value={String(idx + 1)}>
                      {idx + 1} - {label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="اختيار سنة الميلاد من القائمة"
                  value={validYear ? String(validYear) : ''}
                  onChange={(e) => setYearText(e.target.value)}
                  className="px-2 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-bold text-stone-800 focus:border-amber-600 focus:outline-none"
                >
                  <option value="">بدون سنة</option>
                  {yearOptions.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. One-Tap Stage-Tailored Quick Year Chips */}
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-stone-500">سنوات سريعة (ضغطة واحدة):</div>
                <div className="flex flex-wrap gap-1.5" dir="ltr">
                  {suggestedYears.map((y) => {
                    const active = yearText === String(y);
                    return (
                      <button
                        key={y}
                        type="button"
                        onClick={() => setYearText(String(y))}
                        className={`px-2 py-1 rounded-lg text-[11px] font-mono-num font-bold border transition-colors ${
                          active
                            ? 'bg-amber-700 text-white border-amber-700'
                            : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-amber-50 hover:border-amber-300'
                        }`}
                      >
                        {y}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Live Arabic Preview */}
              <div className="rounded-xl px-3 py-2 bg-stone-50 border border-stone-200/80 flex items-center justify-between text-xs min-h-[36px]">
                {arabicPreview ? (
                  <>
                    <span className="font-extrabold text-emerald-800">{arabicPreview}</span>
                    <span className="font-mono-num text-[11px] font-bold text-stone-500" dir="ltr">
                      {composeBirthdayValue(validDay, validMonth, validYear)}
                    </span>
                  </>
                ) : hasPartialInvalidYear ? (
                  <span className="text-amber-700 font-bold text-[11px]">
                    أكمل السنة من 4 أرقام (مثال: 2012) أو اتركها فارغة
                  </span>
                ) : (
                  <span className="text-stone-400 font-semibold text-[11px]">
                    اختر اليوم والشهر (السنة اختيارية)
                  </span>
                )}
              </div>

              {/* 5. Actions */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-stone-200 text-stone-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-bold transition-colors"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>مسح</span>
                </button>

                <button
                  type="button"
                  disabled={!canApply}
                  onClick={applySelection}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-extrabold transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Check className="w-4 h-4" />
                  <span>اعتماد التاريخ</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
