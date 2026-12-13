import * as XLSX from 'xlsx';
import type { AttendanceLog, ChurchDatabase, FamilyConfig, Member } from '../types';
import { SPIRITUAL_ITEMS } from '../types';
import {
  formatArabicDateShort,
  formatLocalTimeArabic,
  normalizeArabic,
} from './arabic';
import { getMemberAttendanceSummary, hasLogOnDate } from './attendanceLogic';
import {
  MAX_IMPORT_ROWS,
  MAX_UPLOAD_BYTES,
  sanitizeDatabasePayload,
  sanitizeSpreadsheetCell,
} from './security';

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const ARABIC_DIGITS_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

function toWesternDigits(input: string): string {
  return input.replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGITS_MAP[ch] ?? ch);
}

const ARABIC_MONTH_LOOKUP: Record<string, number> = {
  يناير: 1,
  فبراير: 2,
  مارس: 3,
  ابريل: 4,
  أبريل: 4,
  مايو: 5,
  يونيو: 6,
  يونية: 6,
  يوليو: 7,
  يولية: 7,
  اغسطس: 8,
  أغسطس: 8,
  سبتمبر: 9,
  اكتوبر: 10,
  أكتوبر: 10,
  نوفمبر: 11,
  ديسمبر: 12,
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function formatIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildIsoIfValid(year: number, month: number, day: number): string | null {
  if (year < 1990 || year > 2150 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return formatIsoDate(d);
}

function excelSerialToIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 35000 || serial > 60000) return null;
  // Excel epoch is 1899-12-30 (accounting for the 1900 leap-year bug)
  const utcMs = Date.UTC(1899, 11, 30) + Math.floor(serial) * 86_400_000;
  const d = new Date(utcMs);
  return buildIsoIfValid(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Parses a spreadsheet column header into a canonical YYYY-MM-DD ISO date string
 * when the header represents a calendar date (Excel serial, ISO, DD/MM/YYYY, DD/MM, or Arabic month).
 */
export function parseAttendanceDateHeader(
  header: unknown,
  fallbackYear: number = new Date().getFullYear()
): string | null {
  if (header instanceof Date && !Number.isNaN(header.getTime())) {
    return formatIsoDate(header);
  }

  // Excel serial date (roughly 1995-01-01 to 2064-01-01)
  if (typeof header === 'number' && Number.isFinite(header) && header >= 35000 && header <= 60000) {
    return excelSerialToIso(header);
  }

  const raw = toWesternDigits(String(header ?? '').trim());
  if (!raw) return null;

  // Reject pure phone/ID columns or general text labels
  if (/^\d{5,}$/.test(raw)) {
    const num = Number(raw);
    if (num >= 35000 && num <= 60000) {
      return excelSerialToIso(num);
    }
    return null;
  }

  // ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = raw.match(/\b(\d{4})[\/\-.\s](\d{1,2})[\/\-.\s](\d{1,2})\b/);
  if (isoMatch) {
    return buildIsoIfValid(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  const dmyMatch = raw.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/);
  if (dmyMatch) {
    let year = Number(dmyMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    // Prefer DD/MM/YYYY (Sudan/Egypt convention), fallback to MM/DD/YYYY if first <= 12 and second > 12
    return (
      buildIsoIfValid(year, second, first) ??
      (first <= 12 && second > 12 ? buildIsoIfValid(year, first, second) : null)
    );
  }

  // DD/MM or DD-MM (without year, common in church attendance sheets)
  const dmMatch = raw.match(/(?:^|\s)(\d{1,2})[\/\-](\d{1,2})(?:$|\s)/);
  if (dmMatch) {
    const first = Number(dmMatch[1]);
    const second = Number(dmMatch[2]);
    return (
      buildIsoIfValid(fallbackYear, second, first) ??
      (first <= 12 && second > 12 ? buildIsoIfValid(fallbackYear, first, second) : null)
    );
  }

  // Arabic or English month name with day (e.g. "15 نوفمبر 2026" or "5 ديسمبر")
  const norm = normalizeArabic(raw).toLowerCase();
  for (const [monthName, monthNum] of Object.entries(ARABIC_MONTH_LOOKUP)) {
    const normMonth = normalizeArabic(monthName).toLowerCase();
    if (norm.includes(normMonth)) {
      const nums = raw.match(/\d+/g)?.map(Number) ?? [];
      const day = nums.find((n) => n >= 1 && n <= 31);
      const year = nums.find((n) => n >= 1990 && n <= 2150) ?? fallbackYear;
      if (day) {
        return buildIsoIfValid(year, monthNum, day);
      }
    }
  }

  return null;
}

/**
 * Checks whether a cell inside a date column denotes attendance.
 * Recognizes "+", "++", "+1", checkmarks ("✓", "✔", "√"), "1", "ح", "حاضر", "نعم", "x", "p", "yes", "true".
 */
export function isAttendanceMarkCell(val: unknown): boolean {
  if (val === true || val === 1) return true;
  const cleaned = toWesternDigits(String(val ?? '').trim()).toLowerCase();
  if (!cleaned) return false;
  if (cleaned === '-' || cleaned === '—' || cleaned === '0' || cleaned === 'false' || cleaned === 'no' || cleaned === 'غ' || cleaned === 'غائب' || cleaned === 'لا') {
    return false;
  }
  if (/^\++1?$/.test(cleaned)) return true;
  if (/^[✓✔√☑✅]+$/.test(cleaned)) return true;
  if (['1', 'x', 'p', 'yes', 'true', 'present', 'ح', 'حاضر', 'حضور', 'نعم', 'صح'].includes(cleaned)) {
    return true;
  }
  return false;
}

export interface ImportedRosterResult {
  members: Member[];
  logs: AttendanceLog[];
  importedDatesCount: number;
  importedMarksCount: number;
  matchedExistingCount: number;
  skipped: number;
}

/**
 * Pure parser operating on a 2D sheet matrix (rows x cols).
 * Automatically finds the header row, extracts members, AND imports every "+" / check attendance mark
 * across all dated columns while deduplicating against existing family members.
 */
export function extractRosterAndAttendanceFromMatrix(
  matrix: unknown[][],
  familyId: string,
  existingMembers: Member[] = [],
  fallbackYear: number = new Date().getFullYear()
): ImportedRosterResult {
  if (matrix.length === 0) {
    return {
      members: [],
      logs: [],
      importedDatesCount: 0,
      importedMarksCount: 0,
      matchedExistingCount: 0,
      skipped: 0,
    };
  }

  // Locate header row within the first 15 rows (handles decorative church title headers above table)
  let headerRowIdx = 0;
  let bestScore = -1;
  const maxScan = Math.min(matrix.length, 15);
  for (let r = 0; r < maxScan; r++) {
    const row = matrix[r] ?? [];
    let score = 0;
    for (const cell of row) {
      const norm = normalizeArabic(String(cell ?? '')).toLowerCase();
      if (!norm) continue;
      if (['اسم', 'المخدوم', 'الاسماء', 'name'].some((k) => norm.includes(k))) score += 5;
      if (['موبايل', 'تليفون', 'هاتف', 'جوال', 'phone', 'mobile'].some((k) => norm.includes(k))) score += 2;
      if (['عنوان', 'السكن', 'address'].some((k) => norm.includes(k))) score += 2;
      if (parseAttendanceDateHeader(cell, fallbackYear)) score += 3;
    }
    if (score > bestScore) {
      bestScore = score;
      headerRowIdx = r;
    }
  }

  const headerRow = matrix[headerRowIdx] ?? [];
  const dataRows = matrix.slice(headerRowIdx + 1);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    throw new Error(`عدد الصفوف يتجاوز الحد الأقصى (${MAX_IMPORT_ROWS} صف).`);
  }

  // Identify column indices
  let nameCol = -1;
  let phoneCol = -1;
  let addressCol = -1;
  let birthdayCol = -1;
  let notesCol = -1;
  const dateColumns: Array<{ colIdx: number; dateIso: string }> = [];

  headerRow.forEach((cell, colIdx) => {
    const rawStr = String(cell ?? '').trim();
    const norm = normalizeArabic(rawStr).toLowerCase();

    if (nameCol === -1 && ['اسم المخدوم', 'الاسم', 'اسم', 'الاسماء', 'name'].some((k) => norm.includes(k))) {
      nameCol = colIdx;
      return;
    }
    if (phoneCol === -1 && ['موبايل', 'تليفون', 'هاتف', 'جوال', 'رقم الهاتف', 'phone', 'mobile'].some((k) => norm.includes(k))) {
      phoneCol = colIdx;
      return;
    }
    if (addressCol === -1 && ['عنوان', 'السكن', 'المنطقة', 'address'].some((k) => norm.includes(k))) {
      addressCol = colIdx;
      return;
    }
    if (birthdayCol === -1 && ['ميلاد', 'تاريخ الميلاد', 'birthday', 'dob'].some((k) => norm.includes(k))) {
      birthdayCol = colIdx;
      return;
    }
    if (notesCol === -1 && ['ملاحظات', 'ملاحظة', 'notes'].some((k) => norm.includes(k))) {
      notesCol = colIdx;
      return;
    }

    const parsedDate = parseAttendanceDateHeader(cell, fallbackYear);
    if (parsedDate) {
      dateColumns.push({ colIdx, dateIso: parsedDate });
    }
  });

  // Fallback: if no explicit name header was found, look for the first text-heavy column
  if (nameCol === -1 && headerRow.length > 0) {
    nameCol = headerRow.findIndex((_, idx) =>
      dataRows.slice(0, 10).some((r) => {
        const v = String(r?.[idx] ?? '').trim();
        return v.length >= 3 && !/^\d+$/.test(v) && !isAttendanceMarkCell(v);
      })
    );
  }

  const existingByNormName = new Map<string, Member>();
  for (const m of existingMembers) {
    existingByNormName.set(normalizeArabic(m.name), m);
  }

  const nowIso = new Date().toISOString();
  const newMembers: Member[] = [];
  const logs: AttendanceLog[] = [];
  const importedDatesSet = new Set<string>();
  let matchedExistingCount = 0;
  let skipped = 0;

  dataRows.forEach((row, idx) => {
    if (!row || nameCol === -1) {
      skipped++;
      return;
    }
    const rawName = String(row[nameCol] ?? '').trim();
    const normName = normalizeArabic(rawName);
    if (!rawName || rawName.length < 2 || normName === 'الاجمالي' || normName === 'المجموع' || normName === 'total') {
      skipped++;
      return;
    }

    const phone = phoneCol >= 0 ? toWesternDigits(String(row[phoneCol] ?? '').trim()) : '';
    const address = addressCol >= 0 ? String(row[addressCol] ?? '').trim() : '';
    const birthday = birthdayCol >= 0 ? toWesternDigits(String(row[birthdayCol] ?? '').trim()) : '';
    const notes = notesCol >= 0 ? String(row[notesCol] ?? '').trim() : '';

    let memberId: string;
    const matched = existingByNormName.get(normName);
    if (matched) {
      memberId = matched.id;
      matchedExistingCount++;
    } else {
      memberId = `imp_${familyId}_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
      const created: Member = {
        id: memberId,
        familyId,
        name: rawName.slice(0, 140),
        phone: phone.slice(0, 40),
        address: address.slice(0, 200),
        birthday: birthday.slice(0, 30),
        notes: notes.slice(0, 500),
        visitationNote: '',
        visitedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      newMembers.push(created);
      existingByNormName.set(normName, created);
    }

    for (const dc of dateColumns) {
      if (isAttendanceMarkCell(row[dc.colIdx])) {
        importedDatesSet.add(dc.dateIso);
        logs.push({
          id: `imp_log_${memberId}_attendance_${dc.dateIso}`,
          familyId,
          memberId,
          date: dc.dateIso,
          type: 'attendance',
          timestamp: `${dc.dateIso}T12:00:00.000Z`,
        });
      }
    }
  });

  return {
    members: newMembers,
    logs,
    importedDatesCount: importedDatesSet.size,
    importedMarksCount: logs.length,
    matchedExistingCount,
    skipped,
  };
}

export function exportFamilyRosterExcel(
  family: FamilyConfig,
  members: Member[],
  logs: AttendanceLog[],
  activeDate: string
) {
  const rows = members.map((member, index) => {
    const summary = getMemberAttendanceSummary(logs, member.id);
    const row: Record<string, string | number> = {
      '#': index + 1,
      'اسم المخدوم': sanitizeSpreadsheetCell(member.name),
      'رقم الموبايل': sanitizeSpreadsheetCell(member.phone),
    };
    if (family.hasAddress) {
      row['العنوان'] = sanitizeSpreadsheetCell(member.address);
    }
    if (family.hasBirthday) {
      row['تاريخ الميلاد'] = sanitizeSpreadsheetCell(member.birthday);
    }
    row['ملاحظات'] = sanitizeSpreadsheetCell(member.notes);
    row[`حضور (${formatArabicDateShort(activeDate)})`] = hasLogOnDate(logs, member.id, 'attendance', activeDate)
      ? 'حاضر'
      : 'غائب';
    row['آخر حضور'] = summary.lastAttendanceDate ? formatArabicDateShort(summary.lastAttendanceDate) : '—';
    row['إجمالي الحضور'] = summary.totalAttendance;

    if (family.hasSpiritualMeans) {
      for (const item of SPIRITUAL_ITEMS) {
        row[item.label] = hasLogOnDate(logs, member.id, item.key, activeDate) ? '✓' : '';
      }
    }
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, family.name.slice(0, 30));
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  triggerBlobDownload(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${family.name}_${activeDate}.xlsx`
  );
}

export function exportDateAttendanceExcel(
  family: FamilyConfig,
  attendees: Array<{ member: Member; timestamp: string; spiritualLabels: string[] }>,
  dateIso: string
) {
  const rows = attendees.map((entry, idx) => {
    const row: Record<string, string | number> = {
      '#': idx + 1,
      'اسم المخدوم': sanitizeSpreadsheetCell(entry.member.name),
      'رقم الموبايل': sanitizeSpreadsheetCell(entry.member.phone),
    };
    if (family.hasAddress) {
      row['العنوان'] = sanitizeSpreadsheetCell(entry.member.address);
    }
    row['وقت التسجيل'] = formatLocalTimeArabic(entry.timestamp);
    if (family.hasSpiritualMeans) {
      row['الوسائط الروحية'] = entry.spiritualLabels.join(' - ') || '—';
    }
    row['ملاحظات'] = sanitizeSpreadsheetCell(entry.member.notes);
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'الحضور');
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  triggerBlobDownload(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `حضور_${family.name}_${dateIso}.xlsx`
  );
}

export function exportLogsExcelOrCsv(
  family: FamilyConfig,
  rowsData: Array<{
    date: string;
    time: string;
    memberName: string;
    typeLabel: string;
    note: string;
  }>,
  format: 'xlsx' | 'csv'
) {
  const safeRows = rowsData.map((r, i) => ({
    '#': i + 1,
    'التاريخ': sanitizeSpreadsheetCell(r.date),
    'التوقيت': sanitizeSpreadsheetCell(r.time),
    'اسم المخدوم': sanitizeSpreadsheetCell(r.memberName),
    'النوع': sanitizeSpreadsheetCell(r.typeLabel),
    'ملاحظات': sanitizeSpreadsheetCell(r.note),
  }));

  if (format === 'csv') {
    const headers = ['#', 'التاريخ', 'التوقيت', 'اسم المخدوم', 'النوع', 'ملاحظات'];
    const csvLines = [
      headers.join(','),
      ...safeRows.map((row) =>
        headers
          .map((h) => {
            const cell = String((row as Record<string, unknown>)[h] ?? '').replace(/"/g, '""');
            return `"${cell}"`;
          })
          .join(',')
      ),
    ];
    const bom = '\uFEFF';
    triggerBlobDownload(
      new Blob([bom + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' }),
      `سجل_بيانات_${family.name}.csv`
    );
    return;
  }

  const ws = XLSX.utils.json_to_sheet(safeRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'سجل البيانات');
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  triggerBlobDownload(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `سجل_بيانات_${family.name}.xlsx`
  );
}

export function exportDatabaseJson(db: ChurchDatabase, label = 'نسخة_احتياطية_أسر_مارجرجس') {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json;charset=utf-8' });
  const datePart = new Date().toISOString().slice(0, 10);
  triggerBlobDownload(blob, `${label}_${datePart}.json`);
}

export async function parseImportedMembersFile(
  file: File,
  familyId: string,
  existingMembers: Member[] = []
): Promise<ImportedRosterResult> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('حجم الملف يتجاوز الحد الأقصى المسموح به (5 ميجابايت).');
  }

  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.htm') || lowerName.endsWith('.html')) {
    const htmlText = await file.text();
    if (/Excel Workbook Frameset|<frameset/i.test(htmlText) && /sheet001\.htm/i.test(htmlText)) {
      throw new Error(
        'هذا الملف هو غلاف إطارات Excel فقط ولا يحتوي على الجدول. يرجى رفع ملف Excel الأصلي (.xlsx) أو ملف sheet001.htm الموجود داخل المجلد المرفق (_files).'
      );
    }
    const workbook = XLSX.read(htmlText, { type: 'string', cellDates: false });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('ملف HTML لا يحتوي على أي جدول بيانات.');
    }
    const sheet = workbook.Sheets[firstSheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    return extractRosterAndAttendanceFromMatrix(matrix, familyId, existingMembers);
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('الملف لا يحتوي على أي ورقة عمل.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  return extractRosterAndAttendanceFromMatrix(matrix, familyId, existingMembers);
}

export async function parseValidatedJsonBackup(file: File): Promise<ChurchDatabase> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('حجم ملف النسخة الاحتياطية يتجاوز الحد المسموح (5 ميجابايت).');
  }
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('ملف JSON غير صالح أو تالف.');
  }
  const sanitized = sanitizeDatabasePayload(parsed);
  if (!sanitized) {
    throw new Error('هيكل ملف النسخة الاحتياطية غير متوافق مع النظام.');
  }
  return sanitized;
}
