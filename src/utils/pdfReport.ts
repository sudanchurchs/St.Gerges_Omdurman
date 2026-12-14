import { jsPDF } from 'jspdf';
import type {
  AttendanceLog,
  FamilyConfig,
  Member,
  PdfExportOptions,
  SpiritualKey,
} from '../types';
import {
  ARABIC_MONTHS,
  formatArabicDateFull,
  formatArabicDateShort,
  parseIsoDate,
  toIsoDate,
} from './arabic';
import { computeRegularityStatus, getMemberAttendanceSummary } from './attendanceLogic';
import { FAMILY_THEMES } from './themes';

export interface PdfPeriodRange {
  startDate: string | null; // YYYY-MM-DD or null for 'all'
  endDate: string | null; // YYYY-MM-DD or null for 'all'
  label: string;
  fileSlug: string;
}

export interface PdfDaySummary {
  date: string;
  presentCount: number;
  absentCount: number;
  ratePct: number;
}

export interface PdfMemberRow {
  index: number;
  member: Member;
  periodAttendanceCount: number;
  periodDates: string[];
  periodRatePct: number;
  totalAllTimeAttendance: number;
  lastAttendanceDate: string | null;
  regularityLabel: string;
  spiritualCounts: Record<SpiritualKey, number>;
}

export interface PdfReportData {
  family: FamilyConfig;
  period: PdfPeriodRange;
  generatedAtIso: string;
  recordedDatesInPeriod: string[];
  daySummaries: PdfDaySummary[];
  averageAttendanceCount: number;
  averageAttendancePct: number;
  memberRows: PdfMemberRow[];
}

function addDaysIso(iso: string, delta: number): string {
  const p = parseIsoDate(iso);
  if (!p) return iso;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + delta));
  return toIsoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Pure helper computing exact [startDate, endDate] and Arabic label for week/month/year/custom/all PDF periods.
 */
export function buildPdfPeriodRange(options: PdfExportOptions): PdfPeriodRange {
  if (options.periodMode === 'week') {
    const end = options.referenceDate;
    const start = addDaysIso(end, -6);
    return {
      startDate: start,
      endDate: end,
      label: `تقرير أسبوعي: من ${formatArabicDateShort(start)} إلى ${formatArabicDateShort(end)}`,
      fileSlug: `week_${start}_to_${end}`,
    };
  }

  if (options.periodMode === 'month') {
    const year = options.year;
    const month = Math.min(12, Math.max(1, options.month));
    const daysInMonth = new Date(year, month, 0).getDate();
    const mm = String(month).padStart(2, '0');
    const dd = String(daysInMonth).padStart(2, '0');
    const monthName = ARABIC_MONTHS[month - 1] ?? String(month);
    return {
      startDate: `${year}-${mm}-01`,
      endDate: `${year}-${mm}-${dd}`,
      label: `تقرير شهري: ${monthName} ${year}`,
      fileSlug: `month_${year}-${mm}`,
    };
  }

  if (options.periodMode === 'year') {
    const year = options.year;
    return {
      startDate: `${year}-01-01`,
      endDate: `${year}-12-31`,
      label: `تقرير سنوي: عام ${year}`,
      fileSlug: `year_${year}`,
    };
  }

  if (options.periodMode === 'custom') {
    const s = options.customStart <= options.customEnd ? options.customStart : options.customEnd;
    const e = options.customStart <= options.customEnd ? options.customEnd : options.customStart;
    return {
      startDate: s,
      endDate: e,
      label: `فترة مخصصة: من ${formatArabicDateShort(s)} إلى ${formatArabicDateShort(e)}`,
      fileSlug: `range_${s}_to_${e}`,
    };
  }

  return {
    startDate: null,
    endDate: null,
    label: 'التقرير الشامل (كل السجل)',
    fileSlug: 'all_records',
  };
}

function isDateInRange(dateIso: string, startDate: string | null, endDate: string | null): boolean {
  if (startDate && dateIso < startDate) return false;
  if (endDate && dateIso > endDate) return false;
  return true;
}

const REGULARITY_ARABIC: Record<string, string> = {
  regular: 'منتظم',
  intermittent: 'متقطع',
  irregular: 'غير منتظم',
};

/**
 * Pure report builder computing period-filtered attendance statistics + full family database roster.
 */
export function buildPdfReportData(
  family: FamilyConfig,
  familyMembers: Member[],
  familyLogs: AttendanceLog[],
  options: PdfExportOptions,
  todayIso: string
): PdfReportData {
  const period = buildPdfPeriodRange(options);
  const memberIdSet = new Set(familyMembers.map((m) => m.id));

  const periodLogs = familyLogs.filter(
    (l) => memberIdSet.has(l.memberId) && isDateInRange(l.date, period.startDate, period.endDate)
  );

  const datesSet = new Set<string>();
  const presentByDate = new Map<string, Set<string>>();
  const memberPeriodDates = new Map<string, Set<string>>();
  const memberSpiritual = new Map<string, Record<SpiritualKey, number>>();

  for (const log of periodLogs) {
    if (log.type === 'attendance') {
      datesSet.add(log.date);
      let daySet = presentByDate.get(log.date);
      if (!daySet) {
        daySet = new Set();
        presentByDate.set(log.date, daySet);
      }
      daySet.add(log.memberId);

      let mDates = memberPeriodDates.get(log.memberId);
      if (!mDates) {
        mDates = new Set();
        memberPeriodDates.set(log.memberId, mDates);
      }
      mDates.add(log.date);
    } else if (
      log.type === 'bible' ||
      log.type === 'prayer' ||
      log.type === 'communion' ||
      log.type === 'confession'
    ) {
      let sp = memberSpiritual.get(log.memberId);
      if (!sp) {
        sp = { bible: 0, prayer: 0, communion: 0, confession: 0 };
        memberSpiritual.set(log.memberId, sp);
      }
      sp[log.type] += 1;
    }
  }

  const recordedDatesInPeriod = [...datesSet].sort((a, b) => a.localeCompare(b));
  const totalMembers = familyMembers.length;

  const daySummaries: PdfDaySummary[] = recordedDatesInPeriod.map((date) => {
    const presentCount = presentByDate.get(date)?.size ?? 0;
    const absentCount = Math.max(0, totalMembers - presentCount);
    const ratePct = totalMembers > 0 ? Math.round((presentCount / totalMembers) * 100) : 0;
    return { date, presentCount, absentCount, ratePct };
  });

  const averageAttendanceCount =
    daySummaries.length > 0
      ? Math.round(
          (daySummaries.reduce((acc, d) => acc + d.presentCount, 0) / daySummaries.length) * 10
        ) / 10
      : 0;
  const averageAttendancePct =
    daySummaries.length > 0
      ? Math.round(daySummaries.reduce((acc, d) => acc + d.ratePct, 0) / daySummaries.length)
      : 0;

  const refDateForReg = period.endDate && period.endDate <= todayIso ? period.endDate : todayIso;
  const totalPeriodDays = recordedDatesInPeriod.length;

  const memberRows: PdfMemberRow[] = familyMembers.map((member, idx) => {
    const pDates = [...(memberPeriodDates.get(member.id) ?? [])].sort((a, b) => a.localeCompare(b));
    const allSummary = getMemberAttendanceSummary(familyLogs, member.id);
    const reg = computeRegularityStatus(familyLogs, member.id, 'attendance', refDateForReg).status;
    const sp = memberSpiritual.get(member.id) ?? {
      bible: 0,
      prayer: 0,
      communion: 0,
      confession: 0,
    };

    return {
      index: idx + 1,
      member,
      periodAttendanceCount: pDates.length,
      periodDates: pDates,
      periodRatePct: totalPeriodDays > 0 ? Math.round((pDates.length / totalPeriodDays) * 100) : 0,
      totalAllTimeAttendance: allSummary.totalAttendance,
      lastAttendanceDate: allSummary.lastAttendanceDate,
      regularityLabel: REGULARITY_ARABIC[reg] ?? 'غير منتظم',
      spiritualCounts: sp,
    };
  });

  return {
    family,
    period,
    generatedAtIso: todayIso,
    recordedDatesInPeriod,
    daySummaries,
    averageAttendanceCount,
    averageAttendancePct,
    memberRows,
  };
}

// --- High-DPI Arabic RTL Canvas -> Multi-Page A4 PDF Renderer ---

const PAGE_W = 1654; // A4 @ 200 DPI
const PAGE_H = 2339;
const MARGIN_X = 76;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const BOTTOM_LIMIT = PAGE_H - 96;

interface CanvasPage {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

function createPage(): CanvasPage {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  ctx.direction = 'rtl';
  ctx.textBaseline = 'middle';
  return { canvas, ctx };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const clean = (text || '—').replace(/\s+/g, ' ').trim() || '—';
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let out = clean;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

interface TableColumn {
  label: string;
  width: number;
  align?: 'right' | 'center';
}

/**
 * Generates and directly downloads a multi-page, high-resolution, 100% properly shaped
 * Arabic RTL PDF report for a family (attendance for chosen period + full database roster).
 */
export async function generateFamilyPdfReport(
  family: FamilyConfig,
  familyMembers: Member[],
  familyLogs: AttendanceLog[],
  options: PdfExportOptions,
  todayIso: string
): Promise<{ filename: string; pageCount: number }> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise<void>((resolve) => setTimeout(resolve, 1500)),
      ]);
    } catch {
      // proceed with system Arabic font fallback
    }
  }

  const report = buildPdfReportData(family, familyMembers, familyLogs, options, todayIso);
  const palette = FAMILY_THEMES[family.theme] ?? FAMILY_THEMES.indigo;
  const accentHex = palette.swatch || '#312E81';
  const fontFamily = '"Cairo", "Tajawal", "Segoe UI", Tahoma, Arial, sans-serif';

  const pages: CanvasPage[] = [];
  let current = createPage();
  pages.push(current);
  let y = 70;

  const startNewPage = () => {
    current = createPage();
    pages.push(current);
    // Compact continuation top bar
    const { ctx } = current;
    ctx.fillStyle = '#F8F5EE';
    ctx.fillRect(0, 0, PAGE_W, 74);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, PAGE_W, 8);
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1E1B18';
    ctx.font = `700 22px ${fontFamily}`;
    ctx.fillText(`${family.name} — ${report.period.label}`, PAGE_W - MARGIN_X, 42);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#57534E';
    ctx.font = `600 18px ${fontFamily}`;
    ctx.fillText('كنيسة الشهيد العظيم مارجرجس بأم درمان، السودان', MARGIN_X, 42);
    y = 110;
  };

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > BOTTOM_LIMIT) {
      startNewPage();
    }
  };

  // --- Page 1 Hero Header Banner ---
  {
    const { ctx } = current;
    const bannerH = 210;
    drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, bannerH, 24);
    ctx.fillStyle = accentHex;
    ctx.fill();

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.font = `600 22px ${fontFamily}`;
    ctx.fillText(
      'أسر كنيسة الشهيد العظيم مارجرجس بأم درمان، السودان · نظام الحضور والمتابعة الروحية',
      PAGE_W - MARGIN_X - 38,
      y + 48
    );

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 40px ${fontFamily}`;
    ctx.fillText(family.name, PAGE_W - MARGIN_X - 38, y + 104);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `600 24px ${fontFamily}`;
    const subLine = [
      family.stageLabel,
      family.patronName ? `شفيع الفصل: ${family.patronName}` : '',
      report.period.label,
    ]
      .filter(Boolean)
      .join('  ·  ');
    ctx.fillText(fitText(ctx, subLine, CONTENT_W - 76), PAGE_W - MARGIN_X - 38, y + 158);

    // Export date pill on left side of banner
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `600 20px ${fontFamily}`;
    ctx.fillText(`تاريخ التصدير: ${formatArabicDateFull(todayIso)}`, MARGIN_X + 36, y + 48);

    y += bannerH + 30;
  }

  // --- 4 KPI Summary Cards ---
  {
    const { ctx } = current;
    const gap = 22;
    const cardW = (CONTENT_W - gap * 3) / 4;
    const cardH = 114;
    const kpis = [
      { label: 'إجمالي المخدومين', value: String(familyMembers.length), color: '#1E1B18' },
      {
        label: 'أيام الحضور بالفترة',
        value: String(report.recordedDatesInPeriod.length),
        color: accentHex,
      },
      {
        label: 'متوسط حضور اليوم',
        value: String(report.averageAttendanceCount),
        color: '#047857',
      },
      {
        label: 'نسبة الالتزام بالفترة',
        value: `${report.averageAttendancePct}%`,
        color: '#B45309',
      },
    ];

    kpis.forEach((kpi, idx) => {
      // RTL order: index 0 on the right
      const x = PAGE_W - MARGIN_X - (idx + 1) * cardW - idx * gap;
      drawRoundedRect(ctx, x, y, cardW, cardH, 18);
      ctx.fillStyle = '#FBF9F4';
      ctx.fill();
      ctx.strokeStyle = '#E7E2D8';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#57534E';
      ctx.font = `700 20px ${fontFamily}`;
      ctx.fillText(kpi.label, x + cardW - 24, y + 36);

      ctx.fillStyle = kpi.color;
      ctx.font = `800 38px ${fontFamily}`;
      ctx.fillText(kpi.value, x + cardW - 24, y + 80);
    });

    y += cardH + 38;
  }

  const drawSectionHeading = (title: string, subtitle?: string) => {
    ensureSpace(88);
    const { ctx } = current;
    ctx.fillStyle = accentHex;
    ctx.fillRect(PAGE_W - MARGIN_X - 10, y + 4, 10, 36);

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1E1B18';
    ctx.font = `800 30px ${fontFamily}`;
    ctx.fillText(title, PAGE_W - MARGIN_X - 24, y + 22);

    if (subtitle) {
      ctx.fillStyle = '#57534E';
      ctx.font = `600 19px ${fontFamily}`;
      ctx.fillText(subtitle, PAGE_W - MARGIN_X - 24, y + 54);
      y += 78;
    } else {
      y += 54;
    }
  };

  const drawTableHeader = (columns: TableColumn[]) => {
    const { ctx } = current;
    const rowH = 52;
    drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, rowH, 12);
    ctx.fillStyle = accentHex;
    ctx.fill();

    ctx.direction = 'rtl';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 20px ${fontFamily}`;
    let rightCursor = PAGE_W - MARGIN_X;
    for (const col of columns) {
      const leftEdge = rightCursor - col.width;
      if (col.align === 'center') {
        ctx.textAlign = 'center';
        ctx.fillText(col.label, leftEdge + col.width / 2, y + rowH / 2);
      } else {
        ctx.textAlign = 'right';
        ctx.fillText(col.label, rightCursor - 14, y + rowH / 2);
      }
      rightCursor = leftEdge;
    }
    y += rowH;
  };

  const drawTableRow = (
    columns: TableColumn[],
    cells: string[],
    rowIdx: number,
    highlightColors?: Array<string | undefined>
  ) => {
    const rowH = 48;
    if (y + rowH > BOTTOM_LIMIT) {
      startNewPage();
      drawTableHeader(columns);
    }
    const { ctx } = current;
    ctx.fillStyle = rowIdx % 2 === 0 ? '#FFFFFF' : '#FAF8F3';
    ctx.fillRect(MARGIN_X, y, CONTENT_W, rowH);

    ctx.strokeStyle = '#E7E2D8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, y + rowH);
    ctx.lineTo(PAGE_W - MARGIN_X, y + rowH);
    ctx.stroke();

    ctx.direction = 'rtl';
    let rightCursor = PAGE_W - MARGIN_X;
    columns.forEach((col, cIdx) => {
      const leftEdge = rightCursor - col.width;
      const val = cells[cIdx] ?? '—';
      ctx.fillStyle = highlightColors?.[cIdx] ?? '#1E1B18';
      ctx.font = `${cIdx === 1 ? '700' : '600'} 19px ${fontFamily}`;
      const fitted = fitText(ctx, val, col.width - 24);
      if (col.align === 'center') {
        ctx.textAlign = 'center';
        ctx.fillText(fitted, leftEdge + col.width / 2, y + rowH / 2);
      } else {
        ctx.textAlign = 'right';
        ctx.fillText(fitted, rightCursor - 14, y + rowH / 2);
      }
      rightCursor = leftEdge;
    });

    y += rowH;
  };

  // --- SECTION 1: Attendance Summary & Breakdown for Selected Period ---
  if (options.includeAttendance) {
    drawSectionHeading(
      'أولاً: تقرير الحضور والمتابعة خلال الفترة',
      `${report.period.label} · عدد الأيام المسجلة: ${report.recordedDatesInPeriod.length}`
    );

    if (report.daySummaries.length === 0) {
      ensureSpace(74);
      const { ctx } = current;
      drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, 64, 14);
      ctx.fillStyle = '#FEF3C7';
      ctx.fill();
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#92400E';
      ctx.font = `700 22px ${fontFamily}`;
      ctx.fillText(
        'لا توجد أيام حضور مسجلة ضمن الفترة المحددة حالياً.',
        PAGE_W - MARGIN_X - 24,
        y + 32
      );
      y += 84;
    } else {
      // 1A: Attendance by Day Table
      const dayCols: TableColumn[] = [
        { label: '#', width: 70, align: 'center' },
        { label: 'التاريخ', width: 512, align: 'right' },
        { label: 'عدد الحاضرين', width: 290, align: 'center' },
        { label: 'عدد الغائبين', width: 290, align: 'center' },
        { label: 'نسبة الحضور', width: 340, align: 'center' },
      ];
      ensureSpace(120);
      drawTableHeader(dayCols);
      report.daySummaries.forEach((d, idx) => {
        drawTableRow(
          dayCols,
          [
            String(idx + 1),
            formatArabicDateFull(d.date),
            String(d.presentCount),
            String(d.absentCount),
            `${d.ratePct}%`,
          ],
          idx,
          [
            '#78716C',
            '#1E1B18',
            '#047857',
            '#B91C1C',
            d.ratePct >= 60 ? '#047857' : d.ratePct >= 30 ? '#B45309' : '#B91C1C',
          ]
        );
      });
      y += 34;

      // 1B: Per-Member Attendance in Selected Period
      drawSectionHeading(
        'تفاصيل حضور المخدومين خلال الفترة',
        family.hasSpiritualMeans
          ? 'يشمل عدد أيام الحضور، النسبة، وتواريخ الحضور مع مجموع الوسائط الروحية بالفترة'
          : 'يشمل عدد أيام الحضور، النسبة، وتواريخ الحضور المسجلة بالفترة'
      );

      const attCols: TableColumn[] = family.hasSpiritualMeans
        ? [
            { label: '#', width: 64, align: 'center' },
            { label: 'اسم المخدوم', width: 358, align: 'right' },
            { label: 'حضور الفترة', width: 150, align: 'center' },
            { label: 'النسبة', width: 115, align: 'center' },
            { label: 'الحالة', width: 135, align: 'center' },
            { label: 'وسائط روحية', width: 165, align: 'center' },
            { label: 'أيام الحضور في الفترة', width: 515, align: 'right' },
          ]
        : [
            { label: '#', width: 64, align: 'center' },
            { label: 'اسم المخدوم', width: 418, align: 'right' },
            { label: 'حضور الفترة', width: 160, align: 'center' },
            { label: 'النسبة', width: 120, align: 'center' },
            { label: 'الحالة', width: 145, align: 'center' },
            { label: 'أيام الحضور في الفترة', width: 595, align: 'right' },
          ];

      ensureSpace(120);
      drawTableHeader(attCols);
      report.memberRows.forEach((row, idx) => {
        const datesPreview =
          row.periodDates.length === 0
            ? 'لم يحضر خلال الفترة'
            : row.periodDates
                .slice(-5)
                .map((d) => formatArabicDateShort(d))
                .join(' · ') + (row.periodDates.length > 5 ? ` (+${row.periodDates.length - 5})` : '');

        const spTotal =
          row.spiritualCounts.bible +
          row.spiritualCounts.prayer +
          row.spiritualCounts.communion +
          row.spiritualCounts.confession;

        const rateColor =
          row.periodRatePct >= 60 ? '#047857' : row.periodRatePct >= 30 ? '#B45309' : '#B91C1C';

        const cells = family.hasSpiritualMeans
          ? [
              String(row.index),
              row.member.name,
              `${row.periodAttendanceCount} / ${report.recordedDatesInPeriod.length}`,
              `${row.periodRatePct}%`,
              row.regularityLabel,
              String(spTotal),
              datesPreview,
            ]
          : [
              String(row.index),
              row.member.name,
              `${row.periodAttendanceCount} / ${report.recordedDatesInPeriod.length}`,
              `${row.periodRatePct}%`,
              row.regularityLabel,
              datesPreview,
            ];

        const colors = family.hasSpiritualMeans
          ? ['#78716C', '#1E1B18', accentHex, rateColor, rateColor, '#4338CA', '#57534E']
          : ['#78716C', '#1E1B18', accentHex, rateColor, rateColor, '#57534E'];

        drawTableRow(attCols, cells, idx, colors);
      });
      y += 38;
    }
  }

  // --- SECTION 2: Full Family Database & All Names ---
  if (options.includeDatabase) {
    drawSectionHeading(
      options.includeAttendance
        ? 'ثانياً: قاعدة البيانات الكاملة وجميع الأسماء'
        : 'قاعدة البيانات الكاملة وجميع الأسماء',
      `إجمالي الأسماء المسجلة في ${family.name}: ${familyMembers.length} مخدوم`
    );

    const dbCols: TableColumn[] = [
      { label: '#', width: 64, align: 'center' },
      { label: 'اسم المخدوم', width: 320, align: 'right' },
      { label: 'رقم الموبايل', width: 215, align: 'center' },
      { label: 'العنوان', width: 230, align: 'right' },
      { label: 'تاريخ الميلاد', width: 165, align: 'center' },
      { label: 'إجمالي الحضور', width: 145, align: 'center' },
      { label: 'آخر حضور', width: 175, align: 'center' },
      { label: 'ملاحظات / افتقاد', width: 188, align: 'right' },
    ];

    ensureSpace(120);
    drawTableHeader(dbCols);
    report.memberRows.forEach((row, idx) => {
      const m = row.member;
      const combinedNotes = [m.visitationNote, m.notes].filter(Boolean).join(' · ') || '—';
      drawTableRow(
        dbCols,
        [
          String(row.index),
          m.name,
          m.phone || '—',
          m.address || '—',
          m.birthday || '—',
          String(row.totalAllTimeAttendance),
          row.lastAttendanceDate ? formatArabicDateShort(row.lastAttendanceDate) : 'لم يحضر',
          combinedNotes,
        ],
        idx,
        ['#78716C', '#1E1B18', '#0F172A', '#44403C', '#6D28D9', '#047857', '#57534E', '#57534E']
      );
    });
  }

  // --- Page Footers (Page X of N) ---
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    const { ctx } = p;
    ctx.strokeStyle = '#E7E2D8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, PAGE_H - 68);
    ctx.lineTo(PAGE_W - MARGIN_X, PAGE_H - 68);
    ctx.stroke();

    ctx.direction = 'rtl';
    ctx.fillStyle = '#78716C';
    ctx.font = `600 18px ${fontFamily}`;
    ctx.textAlign = 'right';
    ctx.fillText(
      `أسر كنيسة الشهيد العظيم مارجرجس بأم درمان، السودان — ${family.name}`,
      PAGE_W - MARGIN_X,
      PAGE_H - 38
    );
    ctx.textAlign = 'left';
    ctx.fillText(`صفحة ${idx + 1} من ${totalPages}`, MARGIN_X, PAGE_H - 38);
  });

  // --- Assemble Real Multi-Page A4 PDF via jsPDF ---
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  pages.forEach((p, idx) => {
    if (idx > 0) pdf.addPage('a4', 'portrait');
    const imgData = p.canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  });

  const safeFamilyName = family.name.replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_');
  const filename = `تقرير_${safeFamilyName}_${report.period.fileSlug}.pdf`;

  const pdfBlob = pdf.output('blob');
  const blobUrl = URL.createObjectURL(pdfBlob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);

  return { filename, pageCount: totalPages };
}
