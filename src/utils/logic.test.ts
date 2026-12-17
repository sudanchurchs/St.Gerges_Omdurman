import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthGrid,
  buildOpenYearRange,
  formatArabicDateFull,
  formatArabicDateShort,
  normalizeArabic,
} from './arabic';
import { formatPhoneForContacts, buildWhatsAppUrl } from './phone';
import {
  computeBirthdays,
  computeRegularityStatus,
  convertAbsenceDurationToDays,
  getAbsentMembers,
  mergeWithTombstones,
  parseBirthdayString,
  partitionBirthdaysByWindow,
} from './attendanceLogic';
import { sanitizeFamily, sanitizeSpreadsheetCell, validateAppsScriptUrl } from './security';
import { GOOGLE_APPS_SCRIPT_CODE } from './googleSheets';
import {
  composeBirthdayValue,
  formatBirthdayArabicPreview,
  formatBirthdayTyping,
  getDaysInMonth,
  getSuggestedBirthYears,
} from './birthdayInput';
import {
  extractRosterAndAttendanceFromMatrix,
  isAttendanceMarkCell,
  parseAttendanceDateHeader,
} from './excel';
import { createInitialDatabase } from '../data/initialFamilies';
import { buildPdfPeriodRange, buildPdfReportData } from './pdfReport';
import {
  computeDailyTodayBirthdayAlerts,
  computeEnabledNotifications,
  computeFamilyNotifications,
  createDefaultFamilyNotificationSetting,
  mergeNotificationLists,
  resolveNotificationIconUrls,
} from './notifications';
import {
  buildNotificationChimeSequence,
  getChimeSequenceDurationSec,
} from './notificationSound';
import {
  buildFamilyPreviewMetadata,
  buildFamilySubLink,
  parseFamilyRouteFromLocation,
  resolveSiteRootUrl,
  STATIC_FAMILY_ROUTES,
} from './familyLinks';
import { mergeDatabases } from './databaseSync';
import type { AttendanceLog, Member, Tombstone } from '../types';

test('normalizeArabic handles hamza, ta marbuta, alef maksura, and diacritics', () => {
  assert.equal(normalizeArabic('أَبانُوب إِبْراهِيم'), normalizeArabic('ابانوب ابراهيم'));
  assert.equal(normalizeArabic('المسالمة'), normalizeArabic('المسالمه'));
  assert.equal(normalizeArabic('موسى'), normalizeArabic('موسي'));
});

test('Arabic date formatting has no numeric parentheticals and supports open-ended years', () => {
  const full = formatArabicDateFull('2026-11-20');
  assert.equal(full, 'الجمعة، 20 نوفمبر 2026');
  assert.equal(full.includes('('), false);
  assert.equal(formatArabicDateShort('2099-05-04'), '4 مايو 2099');

  const years = buildOpenYearRange(2045, 2026);
  assert.ok(years.includes(2145));
  const futureGrid = buildMonthGrid(2150, 0);
  assert.equal(futureGrid.length, 42);
});

test('phone formatting supports Sudanese (+249) and Egyptian (+20) numbers accurately', () => {
  const sd10 = formatPhoneForContacts('0919866198');
  assert.equal(sd10.e164, '+249919866198');
  assert.equal(sd10.country, 'SD');

  const sdSudani = formatPhoneForContacts('0122000650');
  assert.equal(sdSudani.e164, '+249122000650');

  const sd9 = formatPhoneForContacts('916900676');
  assert.equal(sd9.e164, '+249916900676');

  const eg11 = formatPhoneForContacts('01012345678');
  assert.equal(eg11.e164, '+201012345678');
  assert.equal(eg11.country, 'EG');

  const sdByNote = formatPhoneForContacts('0101234567', 'رقم سوداني');
  assert.equal(sdByNote.country, 'SD');

  const wa = buildWhatsAppUrl('0919866198', '', 'سلام');
  assert.ok(wa?.startsWith('https://wa.me/249919866198?text='));
});

test('spiritual regularity computes strictly relative to activeDate and ignores future logs', () => {
  const logs: AttendanceLog[] = [
    { id: 'l1', familyId: 'prep', memberId: 'm1', date: '2026-11-01', type: 'prayer', timestamp: '2026-11-01T10:00:00Z' },
    { id: 'l2', familyId: 'prep', memberId: 'm1', date: '2026-11-25', type: 'prayer', timestamp: '2026-11-25T10:00:00Z' },
  ];

  // Within 0..7 days -> regular
  assert.equal(computeRegularityStatus(logs, 'm1', 'prayer', '2026-11-08').status, 'regular');
  // 8..13 days -> intermittent
  assert.equal(computeRegularityStatus(logs, 'm1', 'prayer', '2026-11-12').status, 'intermittent');
  // >= 14 days -> irregular (must ignore 2026-11-25 log in the future!)
  assert.equal(computeRegularityStatus(logs, 'm1', 'prayer', '2026-11-16').status, 'irregular');
  // Once activeDate reaches 2026-11-26 -> regular again
  assert.equal(computeRegularityStatus(logs, 'm1', 'prayer', '2026-11-26').status, 'regular');
});

test('visitation auto-exits when attendance is recorded while preserving visitationNote', () => {
  const member: Member = {
    id: 'm1',
    familyId: 'prep',
    name: 'أبانوب',
    phone: '0919866198',
    address: 'الثورة',
    birthday: '',
    notes: '',
    visitationNote: 'مريض ويحتاج صلاة',
    visitedAt: '2026-11-10',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-11-10T00:00:00Z',
  };

  // Absent 20 days -> appears as visited
  const logsBefore: AttendanceLog[] = [
    { id: 'a1', familyId: 'prep', memberId: 'm1', date: '2026-10-25', type: 'attendance', timestamp: '2026-10-25T10:00:00Z' },
  ];
  const absentBefore = getAbsentMembers([member], logsBefore, '2026-11-14', { mode: 'threshold', minDays: 14 });
  assert.equal(absentBefore.length, 1);
  assert.equal(absentBefore[0].isVisitedInCycle, true);
  assert.equal(absentBefore[0].member.visitationNote, 'مريض ويحتاج صلاة');

  // Member attends on 2026-11-15 -> auto-exits absent list
  const logsAfterReturn: AttendanceLog[] = [
    ...logsBefore,
    { id: 'a2', familyId: 'prep', memberId: 'm1', date: '2026-11-15', type: 'attendance', timestamp: '2026-11-15T10:00:00Z' },
  ];
  const absentAfterReturn = getAbsentMembers([member], logsAfterReturn, '2026-11-15', { mode: 'threshold', minDays: 14 });
  assert.equal(absentAfterReturn.length, 0);

  // If member later misses 20 days again (2026-12-05), reappears with visited=false AND visitationNote preserved!
  const absentAgain = getAbsentMembers([member], logsAfterReturn, '2026-12-05', { mode: 'threshold', minDays: 14 });
  assert.equal(absentAgain.length, 1);
  assert.equal(absentAgain[0].isVisitedInCycle, false);
  assert.equal(absentAgain[0].member.visitationNote, 'مريض ويحتاج صلاة');

  assert.equal(convertAbsenceDurationToDays(3, 'weeks'), 21);
  assert.equal(convertAbsenceDurationToDays(2, 'months'), 60);
});

test('birthdays parse DD/MM/YYYY from highschool roster accurately', () => {
  const db = createInitialDatabase();
  assert.equal(db.families.length, 10);
  assert.equal(db.members.length, 218);

  const highschoolMembers = db.members.filter((m) => m.familyId === 'highschool');
  assert.equal(highschoolMembers.length, 35);

  const birthdays = computeBirthdays(highschoolMembers, '2026-11-02');
  const todayBdays = birthdays.filter((b) => b.daysUntil === 0);
  assert.equal(todayBdays.length, 1);
  assert.equal(todayBdays[0].member.name, 'اثناسيوس');
  assert.equal(todayBdays[0].turningAge, 15);
});

test('security validators block invalid Apps Script URLs, CSV formulas, and resurrecting tombstones', () => {
  assert.equal(validateAppsScriptUrl('http://script.google.com/macros/s/abc/exec').valid, false);
  assert.equal(validateAppsScriptUrl('https://evil.example.com/macros/s/abc/exec').valid, false);
  assert.equal(validateAppsScriptUrl('https://script.google.com/macros/s/AKfycbx123/exec').valid, true);

  assert.equal(sanitizeSpreadsheetCell('=CMD()'), "'=CMD()");
  assert.equal(sanitizeSpreadsheetCell('+249919866198'), '\u200E+249919866198');

  const tombstones: Tombstone[] = [
    { id: 'm_del', kind: 'member', familyId: 'prep', deletedAt: '2026-11-10T00:00:00Z' },
  ];
  const merged = mergeWithTombstones(
    [{ id: 'm_keep', updatedAt: '2026-11-10T00:00:00Z' }],
    [
      { id: 'm_keep', updatedAt: '2026-11-09T00:00:00Z' },
      { id: 'm_del', updatedAt: '2026-11-08T00:00:00Z' },
    ],
    tombstones,
    'member'
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, 'm_keep');
});

test('Excel/HTML matrix importer detects date columns and "+" attendance marks across multiple days', () => {
  assert.equal(parseAttendanceDateHeader('15/11/2026'), '2026-11-15');
  assert.equal(parseAttendanceDateHeader('2026-11-22'), '2026-11-22');
  assert.equal(parseAttendanceDateHeader('5/12', 2026), '2026-12-05');
  assert.equal(parseAttendanceDateHeader(45976), '2025-11-15');
  assert.equal(parseAttendanceDateHeader('رقم الموبايل'), null);

  assert.equal(isAttendanceMarkCell('+'), true);
  assert.equal(isAttendanceMarkCell(' + '), true);
  assert.equal(isAttendanceMarkCell('✓'), true);
  assert.equal(isAttendanceMarkCell('-'), false);
  assert.equal(isAttendanceMarkCell(''), false);

  const matrix = [
    ['بسم الثالوث القدوس — أسرة اجتماع الشباب'],
    ['#', 'اسم المخدوم', 'رقم الموبايل', 'العنوان', '15/11/2026', '22/11/2026', '29/11/2026'],
    [1, 'مينا عادل', '0912345678', 'المسالمة', '+', '', '+'],
    [2, 'كيرلس سامي', '0922334455', 'الثورة', '', '+', '+'],
    [3, '', '', '', '', '', ''],
  ];

  const imported = extractRosterAndAttendanceFromMatrix(matrix, 'youth_men', [], 2026);
  assert.equal(imported.members.length, 2);
  assert.equal(imported.importedDatesCount, 3);
  assert.equal(imported.importedMarksCount, 4);
  assert.equal(imported.skipped, 1);

  const mina = imported.members[0];
  const minaDates = imported.logs.filter((l) => l.memberId === mina.id).map((l) => l.date);
  assert.deepEqual(minaDates, ['2026-11-15', '2026-11-29']);

  // Re-importing with existing members matches existing without duplicating member rows
  const reimported = extractRosterAndAttendanceFromMatrix(matrix, 'youth_men', imported.members, 2026);
  assert.equal(reimported.members.length, 0);
  assert.equal(reimported.matchedExistingCount, 2);
  assert.equal(reimported.importedMarksCount, 4);
});

test('PDF report builder accurately filters week/month/year/custom/all attendance and retains complete member database', () => {
  const db = createInitialDatabase();
  const fam = db.families.find((f) => f.id === 'grade3')!;
  const members = db.members.filter((m) => m.familyId === 'grade3');
  const m1 = members[0];
  const m2 = members[1];

  const logs: AttendanceLog[] = [
    { id: 'a1', familyId: 'grade3', memberId: m1.id, date: '2026-11-10', type: 'attendance', timestamp: '2026-11-10T09:00:00Z' },
    { id: 'a2', familyId: 'grade3', memberId: m1.id, date: '2026-12-06', type: 'attendance', timestamp: '2026-12-06T09:00:00Z' },
    { id: 'a3', familyId: 'grade3', memberId: m2.id, date: '2026-12-13', type: 'attendance', timestamp: '2026-12-13T09:00:00Z' },
    { id: 'a4', familyId: 'grade3', memberId: m1.id, date: '2026-12-13', type: 'attendance', timestamp: '2026-12-13T09:00:00Z' },
  ];

  // Week ending 2026-12-14 -> [2026-12-08 .. 2026-12-14]
  const weekRange = buildPdfPeriodRange({
    periodMode: 'week',
    referenceDate: '2026-12-14',
    month: 12,
    year: 2026,
    customStart: '2026-12-01',
    customEnd: '2026-12-14',
    includeAttendance: true,
    includeDatabase: true,
  });
  assert.equal(weekRange.startDate, '2026-12-08');
  assert.equal(weekRange.endDate, '2026-12-14');

  const decReport = buildPdfReportData(
    fam,
    members,
    logs,
    {
      periodMode: 'month',
      referenceDate: '2026-12-14',
      month: 12,
      year: 2026,
      customStart: '2026-12-01',
      customEnd: '2026-12-14',
      includeAttendance: true,
      includeDatabase: true,
    },
    '2026-12-14'
  );
  // December has 2 recorded dates (Dec 6 and Dec 13); Nov 10 excluded from period
  assert.deepEqual(decReport.recordedDatesInPeriod, ['2026-12-06', '2026-12-13']);
  // Complete database retains ALL members of grade3
  assert.equal(decReport.memberRows.length, members.length);
  const rowM1 = decReport.memberRows.find((r) => r.member.id === m1.id)!;
  assert.equal(rowM1.periodAttendanceCount, 2);
  assert.equal(rowM1.totalAllTimeAttendance, 3);

  const yearReport = buildPdfReportData(
    fam,
    members,
    logs,
    {
      periodMode: 'year',
      referenceDate: '2026-12-14',
      month: 12,
      year: 2026,
      customStart: '2026-01-01',
      customEnd: '2026-12-31',
      includeAttendance: true,
      includeDatabase: true,
    },
    '2026-12-14'
  );
  assert.equal(yearReport.recordedDatesInPeriod.length, 3);
});

test('Per-family notifications alert birthdays & 1w/2w/3w/1m absences ONLY for enabled families', () => {
  const db = createInitialDatabase();
  const fam = db.families.find((f) => f.id === 'highschool')!;
  const otherFam = db.families.find((f) => f.id === 'prep')!;
  const todayIso = '2026-12-14';

  const testMembers: Member[] = [
    {
      id: 'hm1',
      familyId: 'highschool',
      name: 'مينا عيد ميلاد اليوم',
      phone: '0912345678',
      address: 'المسالمة',
      birthday: '14/12/2010',
      notes: '',
      visitationNote: '',
      visitedAt: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'hm2',
      familyId: 'highschool',
      name: 'كيرلس غائب 3 أسابيع',
      phone: '0922334455',
      address: 'الثورة',
      birthday: '',
      notes: '',
      visitationNote: '',
      visitedAt: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'hm3',
      familyId: 'highschool',
      name: 'مارينا حضرت أمس',
      phone: '0911112222',
      address: 'الموردة',
      birthday: '',
      notes: '',
      visitationNote: '',
      visitedAt: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'pm1',
      familyId: 'prep',
      name: 'مخدوم أسرة غير مفعلة',
      phone: '',
      address: '',
      birthday: '14/12/2012',
      notes: '',
      visitationNote: '',
      visitedAt: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  const testLogs: AttendanceLog[] = [
    { id: 'l1', familyId: 'highschool', memberId: 'hm1', date: '2026-12-13', type: 'attendance', timestamp: '2026-12-13T09:00:00Z' },
    { id: 'l2', familyId: 'highschool', memberId: 'hm2', date: '2026-11-20', type: 'attendance', timestamp: '2026-11-20T09:00:00Z' }, // 24 days absent
    { id: 'l3', familyId: 'highschool', memberId: 'hm3', date: '2026-12-13', type: 'attendance', timestamp: '2026-12-13T09:00:00Z' },
  ];

  // Disabled family -> 0 alerts
  const disabledAlerts = computeFamilyNotifications(
    fam,
    testMembers.filter((m) => m.familyId === 'highschool'),
    testLogs,
    todayIso,
    { ...createDefaultFamilyNotificationSetting(), enabled: false }
  );
  assert.equal(disabledAlerts.length, 0);

  // Enabled with 21-day (3 weeks) threshold -> catches birthday today (hm1) AND 24-day absence (hm2), excludes hm3
  const enabled21 = computeFamilyNotifications(
    fam,
    testMembers.filter((m) => m.familyId === 'highschool'),
    testLogs,
    todayIso,
    {
      enabled: true,
      birthdaysEnabled: true,
      birthdayDaysAhead: 7,
      visitationEnabled: true,
      absenceDaysThreshold: 21,
      includeNeverAttended: false,
    }
  );
  assert.equal(enabled21.length, 2);
  assert.equal(enabled21.some((a) => a.kind === 'birthday' && a.memberId === 'hm1'), true);
  assert.equal(enabled21.some((a) => a.kind === 'visitation' && a.memberId === 'hm2'), true);

  // With 30-day (1 month) threshold -> 24-day absence (hm2) NOT alerted yet, only birthday (hm1)
  const enabled30 = computeFamilyNotifications(
    fam,
    testMembers.filter((m) => m.familyId === 'highschool'),
    testLogs,
    todayIso,
    {
      enabled: true,
      birthdaysEnabled: true,
      birthdayDaysAhead: 7,
      visitationEnabled: true,
      absenceDaysThreshold: 30,
      includeNeverAttended: false,
    }
  );
  assert.equal(enabled30.length, 1);
  assert.equal(enabled30[0].kind, 'birthday');

  // Aggregator strictly ignores disabled families (prep has birthday today, must NOT appear!)
  const aggregated = computeEnabledNotifications(
    [fam, otherFam],
    testMembers,
    testLogs,
    todayIso,
    {
      highschool: {
        enabled: true,
        birthdaysEnabled: true,
        birthdayDaysAhead: 7,
        visitationEnabled: true,
        absenceDaysThreshold: 14,
        includeNeverAttended: false,
      },
      prep: {
        enabled: false,
        birthdaysEnabled: true,
        birthdayDaysAhead: 7,
        visitationEnabled: true,
        absenceDaysThreshold: 7,
        includeNeverAttended: true,
      },
    }
  );
  assert.equal(aggregated.every((a) => a.familyId === 'highschool'), true);
  assert.equal(aggregated.length, 2);
});

test('universal optional birthdays work in all families with Arabic digits & Apps Script v2 text safety', () => {
  const db = createInitialDatabase();
  // Every initial family must have hasBirthday enabled
  assert.equal(db.families.every((f) => f.hasBirthday === true), true);

  // Even legacy cloud family payloads with hasBirthday: false sanitize to hasBirthday: true
  const legacySanitized = sanitizeFamily({
    id: 'angels',
    name: 'أسرة ملائكة',
    hasBirthday: false,
  });
  assert.equal(legacySanitized?.hasBirthday, true);

  // Optional blank birthday parses cleanly to null without errors
  assert.equal(parseBirthdayString(''), null);
  assert.equal(parseBirthdayString('   '), null);

  // Supports Arabic-Indic numerals, DD/MM without year, dot separators, and ISO
  assert.deepEqual(parseBirthdayString('١٤/١٢/٢٠١٠'), { day: 14, month: 12, year: 2010 });
  assert.deepEqual(parseBirthdayString('15/05'), { day: 15, month: 5, year: null });
  assert.deepEqual(parseBirthdayString('07.01.2015'), { day: 7, month: 1, year: 2015 });
  assert.deepEqual(parseBirthdayString('2012-08-22'), { day: 22, month: 8, year: 2012 });

  // Apps Script v2 code enforces plain-text '@' formatting on birthday/phone and Date formatting on read
  assert.equal(GOOGLE_APPS_SCRIPT_CODE.includes("setNumberFormat('@')"), true);
  assert.equal(GOOGLE_APPS_SCRIPT_CODE.includes("'birthday'"), true);
  assert.equal(GOOGLE_APPS_SCRIPT_CODE.includes('formatCellAsString'), true);
  assert.equal(GOOGLE_APPS_SCRIPT_CODE.includes("scriptVersion', value: '2.0'"), true);
});

test('fast birthday auto-formatter and quick picker helpers handle single-digit months (1-9), Arabic digits, leap years, and stage presets', () => {
  // Single-digit months (1..9 without leading zero!) work smoothly with or without slashes
  assert.equal(formatBirthdayTyping('15', '1'), '15/');
  assert.equal(formatBirthdayTyping('15/5', '15/'), '15/5/'); // single digit 2..9 auto-advances
  assert.equal(formatBirthdayTyping('15/5//', '15/5/'), '15/5/'); // manual slash doesn't duplicate
  assert.equal(formatBirthdayTyping('15/5', '15/5/'), '15/5'); // backspace removes slash cleanly
  assert.equal(formatBirthdayTyping('15/5/2010', '15/5/201'), '15/5/2010');
  assert.equal(formatBirthdayTyping('15/1/2010', '15/1/201'), '15/1/2010');
  assert.equal(formatBirthdayTyping('1552010', ''), '15/5/2010');
  assert.equal(formatBirthdayTyping('1512010', ''), '15/1/2010');
  assert.equal(formatBirthdayTyping('562011', ''), '5/6/2011');
  assert.equal(formatBirthdayTyping('١٥/٥/٢٠١٠', ''), '15/5/2010');
  assert.equal(formatBirthdayTyping('١٥٥٢٠١٠', ''), '15/5/2010');

  // Two-digit zero-padded & 10-12 months ALSO remain 100% supported
  assert.equal(formatBirthdayTyping('15052010', ''), '15/05/2010');
  assert.equal(formatBirthdayTyping('١٤١٢٢٠١٨', ''), '14/12/2018');
  assert.equal(formatBirthdayTyping('5/12/2010', '5/12/201'), '5/12/2010');

  // Trailing slash from day+single-digit-month (e.g. "15/5/") parses cleanly as May 15!
  assert.deepEqual(parseBirthdayString('15/5/'), { day: 15, month: 5, year: null });
  assert.deepEqual(parseBirthdayString('15/1/2010'), { day: 15, month: 1, year: 2010 });
  assert.deepEqual(parseBirthdayString('5/9/2014'), { day: 5, month: 9, year: 2014 });

  // Exact calendar day limits, leap-year clamping, and clean unpadded D/M/YYYY composition
  assert.equal(getDaysInMonth(2, 2024), 29);
  assert.equal(getDaysInMonth(2, 2023), 28);
  assert.equal(getDaysInMonth(2, null), 29);
  assert.equal(composeBirthdayValue(31, 2, 2023), '28/2/2023');
  assert.equal(composeBirthdayValue(5, 4, null), '5/4');
  assert.equal(composeBirthdayValue(15, 5, 2010), '15/5/2010');
  assert.equal(formatBirthdayArabicPreview(14, 12, 2018), '14 ديسمبر 2018');
  assert.equal(formatBirthdayArabicPreview(15, 5, null), '15 مايو');

  // Stage-tailored one-tap birth year suggestions
  const elemYears = getSuggestedBirthYears('elementary', 2026);
  const youthYears = getSuggestedBirthYears('youth_school', 2026);
  assert.equal(elemYears.includes(2019), true);
  assert.equal(youthYears.includes(2011), true);
});

test('birthday windows accurately separate today, past week, and next week across year boundaries and generate daily alerts', () => {
  const db = createInitialDatabase();
  const makeMember = (id: string, familyId: string, name: string, birthday: string, phone = '0912345678'): Member => ({
    id,
    familyId,
    name,
    phone,
    address: '',
    birthday,
    notes: '',
    visitationNote: '',
    visitedAt: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  });

  // Standard mid-December date (2026-12-14)
  const sampleMembers: Member[] = [
    makeMember('b_today', 'highschool', 'بيشوي اليوم', '14/12/2011', '0912345678'),
    makeMember('b_today2', 'prep', 'مارينا اليوم', '14/12/2013', '0922334455'),
    makeMember('b_past', 'highschool', 'كيرلس قبل 4 أيام', '10/12/2012', '0911223344'),
    makeMember('b_next', 'highschool', 'مريم بعد 4 أيام', '18/12/2010', '0919876543'),
    makeMember('b_far', 'highschool', 'مينا بعيد', '15/5/2011', '0910000000'),
  ];

  const entries = computeBirthdays(sampleMembers, '2026-12-14');
  const win = partitionBirthdaysByWindow(entries);

  assert.equal(win.today.length, 2);
  assert.equal(win.today.find((e) => e.member.id === 'b_today')?.turningAge, 15);
  assert.equal(win.today.find((e) => e.member.id === 'b_today')?.completedAge, 15);

  assert.equal(win.pastWeek.length, 1);
  assert.equal(win.pastWeek[0].member.id, 'b_past');
  assert.equal(win.pastWeek[0].daysSince, 4);
  assert.equal(win.pastWeek[0].completedAge, 14);

  assert.equal(win.nextWeek.length, 1);
  assert.equal(win.nextWeek[0].member.id, 'b_next');
  assert.equal(win.nextWeek[0].daysUntil, 4);
  assert.equal(win.nextWeek[0].turningAge, 16);

  // Year boundary wrap test: Jan 3, 2026 looking back to Dec 30, 2010 (4 days ago, completed age 15)
  const wrapMembers: Member[] = [
    makeMember('w_dec', 'highschool', 'أبانوب نهاية ديسمبر', '30/12/2010'),
    makeMember('w_jan', 'highschool', 'يوستينا بداية يناير', '3/1/2011'),
  ];
  const jan3Win = partitionBirthdaysByWindow(computeBirthdays(wrapMembers, '2026-01-03'));
  assert.equal(jan3Win.today.length, 1);
  assert.equal(jan3Win.today[0].member.id, 'w_jan');
  assert.equal(jan3Win.today[0].turningAge, 15);
  assert.equal(jan3Win.pastWeek.length, 1);
  assert.equal(jan3Win.pastWeek[0].member.id, 'w_dec');
  assert.equal(jan3Win.pastWeek[0].daysSince, 4);
  assert.equal(jan3Win.pastWeek[0].completedAge, 15);

  // Year boundary wrap forward: Dec 29, 2026 looking forward to Jan 3, 2011 (5 days ahead, turning age 16)
  const dec29Win = partitionBirthdaysByWindow(computeBirthdays(wrapMembers, '2026-12-29'));
  assert.equal(dec29Win.nextWeek.length, 2);
  const janEntry = dec29Win.nextWeek.find((e) => e.member.id === 'w_jan')!;
  assert.equal(janEntry.daysUntil, 5);
  assert.equal(janEntry.turningAge, 16);

  // Automatic daily today-birthday alerts fire across ALL families & deduplicate cleanly with enabled family alerts
  const dailyAlerts = computeDailyTodayBirthdayAlerts(db.families, sampleMembers, '2026-12-14');
  assert.equal(dailyAlerts.length, 2);
  assert.equal(dailyAlerts.every((a) => a.title.includes('الليلة عيد ميلاد')), true);
  assert.equal(dailyAlerts.some((a) => a.memberId === 'b_today' && a.body.includes('15 عاماً')), true);
  assert.equal(dailyAlerts.some((a) => a.memberId === 'b_today2' && a.body.includes('13 عاماً')), true);

  const merged = mergeNotificationLists(dailyAlerts, dailyAlerts);
  assert.equal(merged.length, 2);
});

test('signature notification chime repeats 3 prominent bursts over ~5 seconds with audible non-clipping notes', () => {
  for (const variant of ['default', 'birthday'] as const) {
    const seq = buildNotificationChimeSequence(variant);
    const burstIndices = new Set(seq.map((e) => e.burstIndex));
    assert.equal(burstIndices.size, 3);
    assert.equal(seq.length, 12);

    const totalSec = getChimeSequenceDurationSec(seq);
    assert.ok(totalSec >= 4.8 && totalSec <= 5.2, `Expected ~5s duration, got ${totalSec}s`);

    for (const ev of seq) {
      assert.ok(ev.freqHz >= 500 && ev.freqHz <= 2500);
      assert.ok(ev.gain > 0.2 && ev.gain <= 0.7);
      assert.ok(ev.durationSec > 0.2);
    }
  }
});

test('notification icons resolve to Cross PNGs for visitation and Cake PNGs for birthdays across root and subpath deployments', () => {
  const rootVisit = resolveNotificationIconUrls('visitation', 'https://church.example.com/');
  assert.equal(rootVisit.icon, 'https://church.example.com/icons/notif-cross.png');
  assert.equal(rootVisit.badge, 'https://church.example.com/icons/badge-cross.png');

  const rootBday = resolveNotificationIconUrls('birthday', 'https://church.example.com/');
  assert.equal(rootBday.icon, 'https://church.example.com/icons/notif-cake.png');
  assert.equal(rootBday.badge, 'https://church.example.com/icons/badge-cake.png');

  // GitHub Pages subpath & app bridge resolution
  const ghVisit = resolveNotificationIconUrls(
    'visitation',
    'https://user.github.io/stgeorge-omdurman/app/index.html'
  );
  assert.equal(ghVisit.icon, 'https://user.github.io/stgeorge-omdurman/app/icons/notif-cross.png');
  assert.equal(ghVisit.badge, 'https://user.github.io/stgeorge-omdurman/app/icons/badge-cross.png');

  const ghBday = resolveNotificationIconUrls(
    'birthday',
    'https://user.github.io/stgeorge-omdurman/'
  );
  assert.equal(ghBday.icon, 'https://user.github.io/stgeorge-omdurman/icons/notif-cake.png');
  assert.equal(ghBday.badge, 'https://user.github.io/stgeorge-omdurman/icons/badge-cake.png');

  // Fallback without base URL still avoids favicon.png
  const fallback = resolveNotificationIconUrls('visitation', '');
  assert.equal(fallback.icon, './icons/notif-cross.png');
  assert.equal(fallback.badge, './icons/badge-cross.png');
});

test('per-family sub-links generate clean static & custom URLs, parse routes accurately, and include church-affiliated Page Preview metadata', () => {
  assert.equal(STATIC_FAMILY_ROUTES.length, 10);

  // Root URL resolution strips /f/<id>/ cleanly even on GitHub Pages subpaths
  assert.equal(resolveSiteRootUrl('https://church.example.com/'), 'https://church.example.com/');
  assert.equal(
    resolveSiteRootUrl('https://church.example.com/f/angels/'),
    'https://church.example.com/'
  );
  assert.equal(
    resolveSiteRootUrl('https://user.github.io/stgeorge-omdurman/f/grade12/index.html?x=1'),
    'https://user.github.io/stgeorge-omdurman/'
  );

  // Built-in families get clean path links /f/<id>/
  const angelsLink = buildFamilySubLink('angels', 'https://user.github.io/stgeorge-omdurman/f/grade12/');
  assert.equal(angelsLink, 'https://user.github.io/stgeorge-omdurman/f/angels/');

  // Runtime custom families get ?family=<id>
  const customLink = buildFamilySubLink('custom_grads', 'https://church.example.com/');
  assert.equal(customLink, 'https://church.example.com/?family=custom_grads');

  // Custom non-default script URL propagates safely via ?sync=
  const defaultScript = 'https://script.google.com/macros/s/DEFAULT/exec';
  const customScript = 'https://script.google.com/macros/s/CUSTOM123/exec';
  const withCustomSync = buildFamilySubLink(
    'prep',
    'https://church.example.com/',
    customScript,
    defaultScript
  );
  assert.equal(
    withCustomSync,
    `https://church.example.com/f/prep/?sync=${encodeURIComponent(customScript)}`
  );

  // Route parsing detects /f/<id>/, ?family=<id>, and meta fallback
  const parsedPath = parseFamilyRouteFromLocation(withCustomSync);
  assert.equal(parsedPath.familyId, 'prep');
  assert.equal(parsedPath.isSubLink, true);
  assert.equal(parsedPath.syncUrl, customScript);

  const parsedQuery = parseFamilyRouteFromLocation(customLink);
  assert.equal(parsedQuery.familyId, 'custom_grads');
  assert.equal(parsedQuery.isSubLink, true);

  const parsedMeta = parseFamilyRouteFromLocation('https://church.example.com/', 'highschool');
  assert.equal(parsedMeta.familyId, 'highschool');
  assert.equal(parsedMeta.isSubLink, true);

  const parsedHome = parseFamilyRouteFromLocation('https://church.example.com/');
  assert.equal(parsedHome.familyId, null);
  assert.equal(parsedHome.isSubLink, false);

  // Every static family route produces Arabic Page Preview metadata naming BOTH the family & St. George Omdurman Church
  for (const route of STATIC_FAMILY_ROUTES) {
    const meta = buildFamilyPreviewMetadata(route);
    assert.equal(meta.title.includes(route.name), true);
    assert.equal(meta.title.includes('مارجرجس'), true);
    assert.equal(meta.ogTitle.includes(route.name), true);
    assert.equal(meta.ogTitle.includes('كنيسة مارجرجس بأم درمان'), true);
    assert.equal(meta.description.includes(route.name), true);
    assert.equal(meta.description.includes('كنيسة الشهيد العظيم مارجرجس بأم درمان'), true);
  }
});

test('mergeDatabases seamlessly combines concurrent Sub-Link & Main Link edits with zero data loss or tombstone resurrection', () => {
  const base = createInitialDatabase();
  const angelsMember = base.members.find((m) => m.familyId === 'angels')!;
  const grade3Member = base.members.find((m) => m.familyId === 'grade3')!;

  // Sub-link user marks angelsMember present + visited + visitationNote
  const subLinkDb = {
    ...base,
    updatedAt: '2026-12-17T10:05:00.000Z',
    members: base.members.map((m) =>
      m.id === angelsMember.id
        ? {
            ...m,
            visitedAt: '2026-12-17',
            visitationNote: 'اتصلنا بالأسرة وهو بخير',
            updatedAt: '2026-12-17T10:05:00.000Z',
          }
        : m
    ),
    logs: [
      ...base.logs,
      {
        id: 'log_sub_att_1',
        familyId: 'angels',
        memberId: angelsMember.id,
        date: '2026-12-17',
        type: 'attendance' as const,
        timestamp: '2026-12-17T10:05:00.000Z',
      },
      {
        id: 'vis_sub_1',
        familyId: 'angels',
        memberId: angelsMember.id,
        date: '2026-12-17',
        type: 'visitation' as const,
        timestamp: '2026-12-17T10:05:00.000Z',
        note: 'اتصلنا بالأسرة وهو بخير',
      },
    ],
  };

  // Meanwhile Main Link user marks grade3Member present, customizes grade3 title, and deletes an old log
  const mainLinkDb = {
    ...base,
    updatedAt: '2026-12-17T10:04:00.000Z',
    families: base.families.map((f) =>
      f.id === 'grade3' ? { ...f, name: 'أسرة ثالثة ابتدائي المحدثة' } : f
    ),
    logs: [
      ...base.logs,
      {
        id: 'log_main_att_1',
        familyId: 'grade3',
        memberId: grade3Member.id,
        date: '2026-12-17',
        type: 'attendance' as const,
        timestamp: '2026-12-17T10:04:00.000Z',
      },
    ],
    tombstones: [
      {
        id: 'log_sub_deleted_check',
        kind: 'log' as const,
        familyId: 'grade3',
        deletedAt: '2026-12-17T10:04:00.000Z',
      },
    ],
  };

  // Even if remote has a tombstone-deleted log, merging suppresses it permanently while keeping BOTH concurrent edits
  const subWithStaleLog = {
    ...subLinkDb,
    logs: [
      ...subLinkDb.logs,
      {
        id: 'log_sub_deleted_check',
        familyId: 'grade3',
        memberId: grade3Member.id,
        date: '2026-12-10',
        type: 'attendance' as const,
        timestamp: '2026-12-10T10:00:00.000Z',
      },
    ],
  };

  const { mergedDb } = mergeDatabases(mainLinkDb, subWithStaleLog, {
    dirtyFamilyIds: new Set(['grade3']),
  });

  // Both concurrent attendance & visitation logs exist in merged result
  assert.equal(mergedDb.logs.some((l) => l.id === 'log_sub_att_1'), true);
  assert.equal(mergedDb.logs.some((l) => l.id === 'vis_sub_1'), true);
  assert.equal(mergedDb.logs.some((l) => l.id === 'log_main_att_1'), true);
  // Tombstone-deleted log stays dead
  assert.equal(mergedDb.logs.some((l) => l.id === 'log_sub_deleted_check'), false);
  // Sub-link member visitation update is preserved on Main Link
  const mergedAngelsMember = mergedDb.members.find((m) => m.id === angelsMember.id)!;
  assert.equal(mergedAngelsMember.visitedAt, '2026-12-17');
  assert.equal(mergedAngelsMember.visitationNote, 'اتصلنا بالأسرة وهو بخير');
  // Dirty Main Link family rename is preserved over remote stale name
  assert.equal(
    mergedDb.families.find((f) => f.id === 'grade3')?.name,
    'أسرة ثالثة ابتدائي المحدثة'
  );
});
