import type { ChurchDatabase } from '../types';
import { sanitizeDatabasePayload, validateAppsScriptUrl } from './security';

const REQUEST_TIMEOUT_MS = 20_000;

/**
 * Serialized write queue per family key to guarantee zero race conditions
 * and strict write ordering during rapid checkbox clicks or edits.
 */
class SerializedWriteQueue {
  private queues = new Map<string, Promise<unknown>>();
  private activeCount = 0;

  enqueue<T>(key: string, task: () => Promise<T>): Promise<T> {
    const prev = this.queues.get(key) ?? Promise.resolve();
    this.activeCount++;

    const next = prev
      .catch(() => undefined)
      .then(() => task())
      .finally(() => {
        this.activeCount = Math.max(0, this.activeCount - 1);
      });

    this.queues.set(key, next);
    return next;
  }

  hasPendingWrites(): boolean {
    return this.activeCount > 0;
  }
}

export const familyWriteQueue = new SerializedWriteQueue();

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...init,
      cache: 'no-store',
      credentials: 'omit',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function pullCloudDatabase(scriptUrl: string): Promise<ChurchDatabase> {
  const validation = validateAppsScriptUrl(scriptUrl);
  if (!validation.valid || !validation.normalized) {
    throw new Error(validation.reason || 'رابط Google Sheets غير صالح.');
  }

  const sep = validation.normalized.includes('?') ? '&' : '?';
  const url = `${validation.normalized}${sep}action=pull&_t=${Date.now()}`;

  const res = await fetchWithTimeout(url, { method: 'GET' });
  if (!res.ok) {
    throw new Error(`فشل الاتصال بـ Google Sheets (HTTP ${res.status}).`);
  }

  const data = await res.json();
  if (data && data.ok === false) {
    throw new Error(data.error || 'خطأ من خادم Google Sheets.');
  }

  const payload = data?.database ?? data;
  const sanitized = sanitizeDatabasePayload(payload);
  if (!sanitized) {
    throw new Error('بيانات السحابة فارغة أو غير صالحة.');
  }
  return sanitized;
}

export async function pushCloudDatabase(
  scriptUrl: string,
  queueKey: string,
  database: ChurchDatabase
): Promise<void> {
  const validation = validateAppsScriptUrl(scriptUrl);
  if (!validation.valid || !validation.normalized) {
    throw new Error(validation.reason || 'رابط Google Sheets غير صالح.');
  }

  return familyWriteQueue.enqueue(queueKey, async () => {
    const sep = validation.normalized!.includes('?') ? '&' : '?';
    const url = `${validation.normalized}${sep}action=push&_t=${Date.now()}`;

    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'push',
        database,
      }),
    });

    if (!res.ok) {
      throw new Error(`فشل الحفظ في Google Sheets (HTTP ${res.status}).`);
    }

    const result = await res.json().catch(() => ({ ok: true }));
    if (result && result.ok === false) {
      throw new Error(result.error || 'تعذر حفظ التعديلات في Google Sheets.');
    }
  });
}

/**
 * Full, production-ready Google Apps Script (Code.gs) backend for bidirectional sync
 * across all families, members, attendance/spiritual logs, and permanent tombstones.
 */
export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * قاعدة بيانات أسر كنيسة الشهيد العظيم مارجرجس بأمدرمان - السودان (الإصدار 2.0)
 * Google Apps Script Web App — مزامنة حية ثنائية الاتجاه (Bidirectional Sync)
 *
 * الجديد في الإصدار 2.0:
 * - دعم عمود تاريخ الميلاد (birthday) اختيارياً لجميع المخدومين في كل الأسر وربطه بتبويب أعياد الميلاد والتنبيهات.
 * - حماية تلقائية لتنسيق النص الصريح (@) لأعمدة أرقام التليفونات وتواريخ الميلاد والتواريخ حتى لا يحوّلها Google Sheets تلقائياً أو يحذف الصفر من بداية الرقم.
 * - قراءة آمنة لأي تاريخ محفوظ مسبقاً كـ Date داخل Google Sheets وتحويله تلقائياً إلى صيغة DD/MM/YYYY أو YYYY-MM-DD.
 * - تحديث تلقائي لأعمدة الأوراق الحالية دون فقدان أي بيانات سابقة.
 *
 * خطوات التحديث (إذا كان لديك رابط منشور بالفعل وتريد الحفاظ على نفس الرابط):
 * 1. افتح مشروع Apps Script الخاص بجدول البيانات.
 * 2. امسح الكود القديم بالكامل والصق هذا الكود ثم اضغط حفظ (Ctrl+S).
 * 3. اضغط: نشر (Deploy) > إدارة عمليات النشر (Manage deployments) > تعديل (أيقونة القلم).
 * 4. اختر في الإصدار (Version): إصدار جديد (New version) ثم اضغط نشر (Deploy).
 *    (سيبقى نفس رابط Web App القديم شغالاً تلقائياً دون الحاجة لتغييره في الموقع!).
 *
 * خطوات التفعيل لأول مرة:
 * 1. افتح جدول Google Sheets > الإضافات (Extensions) > Apps Script.
 * 2. الصق هذا الكود بالكامل واضغط حفظ (Ctrl+S).
 * 3. اختر الدالة setupDatabase واضغط تشغيل (Run) مرة واحدة لمنح الصلاحيات وتجهيز الأوراق.
 * 4. اضغط: نشر (Deploy) > نشر جديد (New deployment) > تطبيق ويب (Web app).
 * 5. نفّذ بصفتي: أنا (Me) | من لديه صلاحية الوصول: أي شخص (Anyone).
 * 6. انسخ رابط Web App (ينتهي بـ /exec) وضعه في إعدادات التطبيق.
 */

// اختياري: إذا كنت تستخدم سكربت مستقل ضع هنا معرف جدول Google Sheets (من رابط الجدول بين /d/ و /edit)
// اتركه فارغاً '' إذا فتحت السكربت من داخل Google Sheets أو أردت إنشاء جدول تلقائياً.
const SPREADSHEET_ID = '';
const DEFAULT_TIMEZONE = 'Africa/Khartoum';

const SHEETS = {
  FAMILIES: 'Families',
  MEMBERS: 'Members',
  LOGS: 'Logs',
  TOMBSTONES: 'Tombstones',
  META: 'Meta',
};

const FAMILY_HEADERS = [
  'id', 'name', 'stageLabel', 'stageGroup', 'patronName', 'patronImage',
  'patronTransformJson', 'theme', 'hasSpiritualMeans', 'hasAddress', 'hasBirthday', 'order',
];

const MEMBER_HEADERS = [
  'id', 'familyId', 'name', 'phone', 'address', 'birthday',
  'notes', 'visitationNote', 'visitedAt', 'createdAt', 'updatedAt',
];

const LOG_HEADERS = [
  'id', 'familyId', 'memberId', 'date', 'type', 'timestamp', 'note',
];

const TOMBSTONE_HEADERS = [
  'id', 'kind', 'familyId', 'deletedAt',
];

const META_HEADERS = ['key', 'value'];

/**
 * شغّل هذه الدالة مرة واحدة من المحرر لتجهيز أوراق قاعدة البيانات أو تحديث أعمدة الأوراق الحالية بأمان.
 */
function setupDatabase() {
  const ss = getSpreadsheet();
  initSheets(ss);
  Logger.log('تم تجهيز وتحديث قاعدة البيانات بنجاح: ' + ss.getUrl());
  return ss.getUrl();
}

function getSpreadsheet() {
  // 1. إذا كان معرف الجدول محدداً يدوياً
  if (SPREADSHEET_ID && SPREADSHEET_ID.trim()) {
    return SpreadsheetApp.openById(SPREADSHEET_ID.trim());
  }

  // 2. إذا كان السكربت مرتبطاً مباشرة بجدول Google Sheets
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    return active;
  }

  // 3. للسكربت المستقل: استرجاع الجدول المنشأ سابقاً أو إنشاء جدول جديد تلقائياً
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty('AUTO_SPREADSHEET_ID');
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (e) {
      // في حال حُذف الجدول السابق، ننشئ جدولاً جديداً
    }
  }

  const created = SpreadsheetApp.create('قاعدة بيانات أسر كنيسة الشهيد مارجرجس بأمدرمان');
  props.setProperty('AUTO_SPREADSHEET_ID', created.getId());
  return created;
}

/**
 * يضمن وجود الورقة وجميع الأعمدة المطلوبة دون حذف أي بيانات موجودة مسبقاً.
 */
function getOrCreateSheet(ss, name, headers) {
  const spreadsheet = ss || getSpreadsheet();
  const sheetName = name || SHEETS.FAMILIES;
  const expectedHeaders = headers || ['id'];

  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, expectedHeaders.length).setFontWeight('bold');
    return sheet;
  }

  // التحقق من وجود جميع الأعمدة في الصف الأول وإضافة أي عمود ناقص (مثل birthday) بأمان
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, expectedHeaders.length).setFontWeight('bold');
    return sheet;
  }

  const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  const missing = expectedHeaders.filter(function (h) {
    return currentHeaders.indexOf(h) === -1;
  });

  if (missing.length > 0) {
    const startCol = currentHeaders.length + 1;
    sheet.getRange(1, startCol, 1, missing.length).setValues([missing]);
    sheet.getRange(1, startCol, 1, missing.length).setFontWeight('bold');
  }

  return sheet;
}

function initSheets(ss) {
  const spreadsheet = ss || getSpreadsheet();
  return {
    families: getOrCreateSheet(spreadsheet, SHEETS.FAMILIES, FAMILY_HEADERS),
    members: getOrCreateSheet(spreadsheet, SHEETS.MEMBERS, MEMBER_HEADERS),
    logs: getOrCreateSheet(spreadsheet, SHEETS.LOGS, LOG_HEADERS),
    tombstones: getOrCreateSheet(spreadsheet, SHEETS.TOMBSTONES, TOMBSTONE_HEADERS),
    meta: getOrCreateSheet(spreadsheet, SHEETS.META, META_HEADERS),
  };
}

/**
 * يحوّل قيم الخلايا إلى نص نظيف، ويعالج كائنات Date التي ينشئها Google Sheets تلقائياً
 * بحيث تبقى تواريخ الميلاد بصيغة DD/MM/YYYY وتواريخ الحضور بصيغة YYYY-MM-DD.
 */
function formatCellAsString(val, dateMode) {
  if (val === undefined || val === null || val === '') return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    const tz = Session.getScriptTimeZone() || DEFAULT_TIMEZONE;
    if (dateMode === 'dmy') {
      return Utilities.formatDate(val, tz, 'dd/MM/yyyy');
    }
    if (dateMode === 'iso') {
      return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
    }
    return val.toISOString();
  }
  return String(val).trim();
}

function readSheetObjects(sheet) {
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const headers = values[0].map(function (h) { return String(h || '').trim(); });
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (!row[0]) continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) {
        obj[headers[c]] = row[c];
      }
    }
    rows.push(obj);
  }
  return rows;
}

/**
 * يكتب الصفوف مع تطبيق تنسيق النص الصريح (@) على الأعمدة الحساسة (phone, birthday, date, visitedAt)
 * لمنع Google Sheets من تحويل تاريخ الميلاد إلى Date أو حذف الصفر من بداية أرقام التليفون.
 */
function writeSheetRows(sheet, headers, rows, textColumns) {
  sheet.clearContents();
  const headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setValues([headers]);
  headerRange.setFontWeight('bold');
  sheet.setFrozenRows(1);

  if (rows.length > 0) {
    const textColSet = {};
    (textColumns || []).forEach(function (colName) {
      textColSet[colName] = true;
    });

    // تهيئة أعمدة النص الصريح قبل الكتابة
    headers.forEach(function (h, colIdx) {
      if (textColSet[h]) {
        sheet.getRange(2, colIdx + 1, rows.length, 1).setNumberFormat('@');
      }
    });

    const matrix = rows.map(function (r) {
      return headers.map(function (h) {
        const v = r[h];
        if (v === undefined || v === null) return '';
        if (textColSet[h]) return String(v).trim();
        return v;
      });
    });

    sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function readDatabase() {
  const ss = getSpreadsheet();
  const s = initSheets(ss);

  const familiesRaw = readSheetObjects(s.families);
  const families = familiesRaw.map(function (f, idx) {
    let transform = { scale: 1, offsetX: 0, offsetY: 0, dropShadow: true, removeWhiteBg: true };
    try {
      if (f.patronTransformJson) transform = JSON.parse(String(f.patronTransformJson));
    } catch (e) {}
    return {
      id: formatCellAsString(f.id, 'raw'),
      name: formatCellAsString(f.name, 'raw'),
      stageLabel: formatCellAsString(f.stageLabel || f.name, 'raw'),
      stageGroup: formatCellAsString(f.stageGroup, 'raw') || 'elementary',
      patronName: formatCellAsString(f.patronName, 'raw'),
      patronImage: formatCellAsString(f.patronImage, 'raw'),
      patronTransform: transform,
      theme: formatCellAsString(f.theme, 'raw') || 'indigo',
      hasSpiritualMeans: f.hasSpiritualMeans === true || String(f.hasSpiritualMeans).toLowerCase() === 'true',
      hasAddress: f.hasAddress !== false && String(f.hasAddress).toLowerCase() !== 'false',
      hasBirthday: true,
      order: Number(f.order || idx),
    };
  });

  const members = readSheetObjects(s.members).map(function (m) {
    const visitedRaw = formatCellAsString(m.visitedAt, 'iso');
    return {
      id: formatCellAsString(m.id, 'raw'),
      familyId: formatCellAsString(m.familyId, 'raw'),
      name: formatCellAsString(m.name, 'raw'),
      phone: formatCellAsString(m.phone, 'raw'),
      address: formatCellAsString(m.address, 'raw'),
      birthday: formatCellAsString(m.birthday, 'dmy'),
      notes: formatCellAsString(m.notes, 'raw'),
      visitationNote: formatCellAsString(m.visitationNote, 'raw'),
      visitedAt: visitedRaw || null,
      createdAt: formatCellAsString(m.createdAt, 'raw'),
      updatedAt: formatCellAsString(m.updatedAt, 'raw'),
    };
  });

  const logs = readSheetObjects(s.logs).map(function (l) {
    return {
      id: formatCellAsString(l.id, 'raw'),
      familyId: formatCellAsString(l.familyId, 'raw'),
      memberId: formatCellAsString(l.memberId, 'raw'),
      date: formatCellAsString(l.date, 'iso'),
      type: formatCellAsString(l.type, 'raw') || 'attendance',
      timestamp: formatCellAsString(l.timestamp, 'raw'),
      note: formatCellAsString(l.note, 'raw'),
    };
  });

  const tombstones = readSheetObjects(s.tombstones).map(function (t) {
    return {
      id: formatCellAsString(t.id, 'raw'),
      kind: formatCellAsString(t.kind, 'raw') || 'member',
      familyId: formatCellAsString(t.familyId, 'raw'),
      deletedAt: formatCellAsString(t.deletedAt, 'raw'),
    };
  });

  const metaRows = readSheetObjects(s.meta);
  const updatedRow = metaRows.find(function (r) { return r.key === 'updatedAt'; });

  return {
    version: 2,
    families: families,
    members: members,
    logs: logs,
    tombstones: tombstones,
    updatedAt: updatedRow ? formatCellAsString(updatedRow.value, 'raw') : new Date().toISOString(),
  };
}

function doGet(e) {
  try {
    const db = readDatabase();
    return jsonResponse({ ok: true, database: db });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const rawContents = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(rawContents);
    const incoming = body.database;
    if (!incoming || !Array.isArray(incoming.members)) {
      return jsonResponse({ ok: false, error: 'Invalid database payload' });
    }

    const ss = getSpreadsheet();
    const s = initSheets(ss);

    // دمج سجلات الحذف النهائي (Tombstones) حتى لا يعود أي مخدوم أو سجل محذوف أبداً
    const existingTombstones = readSheetObjects(s.tombstones);
    const tombMap = {};
    existingTombstones.concat(incoming.tombstones || []).forEach(function (t) {
      if (t && t.id) tombMap[t.kind + ':' + t.id] = t;
    });
    const mergedTombstones = Object.keys(tombMap).map(function (k) { return tombMap[k]; });
    const deletedMemberIds = {};
    const deletedLogIds = {};
    const deletedFamilyIds = {};
    mergedTombstones.forEach(function (t) {
      if (t.kind === 'member') deletedMemberIds[t.id] = true;
      if (t.kind === 'log') deletedLogIds[t.id] = true;
      if (t.kind === 'family') deletedFamilyIds[t.id] = true;
    });

    // 1. حفظ الأسر (مع تفعيل عمود أعياد الميلاد لجميع الأسر)
    const familyRows = (incoming.families || [])
      .filter(function (f) { return f && f.id && !deletedFamilyIds[f.id]; })
      .map(function (f, idx) {
        return {
          id: f.id,
          name: f.name,
          stageLabel: f.stageLabel || f.name,
          stageGroup: f.stageGroup || 'elementary',
          patronName: f.patronName || '',
          patronImage: (f.patronImage && String(f.patronImage).length < 48000) ? f.patronImage : '',
          patronTransformJson: JSON.stringify(f.patronTransform || {}),
          theme: f.theme || 'indigo',
          hasSpiritualMeans: Boolean(f.hasSpiritualMeans),
          hasAddress: f.hasAddress !== false,
          hasBirthday: true,
          order: typeof f.order === 'number' ? f.order : idx,
        };
      });
    writeSheetRows(s.families, FAMILY_HEADERS, familyRows, ['id']);

    // 2. حفظ المخدومين (مع حماية النص الصريح لأرقام التليفون وتواريخ الميلاد الاختيارية)
    const cleanMembers = incoming.members
      .filter(function (m) {
        return m && m.id && !deletedMemberIds[m.id] && !deletedFamilyIds[m.familyId];
      })
      .map(function (m) {
        return {
          id: m.id,
          familyId: m.familyId || '',
          name: m.name || '',
          phone: m.phone ? String(m.phone).trim() : '',
          address: m.address ? String(m.address).trim() : '',
          birthday: m.birthday ? String(m.birthday).trim() : '',
          notes: m.notes ? String(m.notes).trim() : '',
          visitationNote: m.visitationNote ? String(m.visitationNote).trim() : '',
          visitedAt: m.visitedAt ? String(m.visitedAt).trim() : '',
          createdAt: m.createdAt || '',
          updatedAt: m.updatedAt || '',
        };
      });
    writeSheetRows(s.members, MEMBER_HEADERS, cleanMembers, ['id', 'phone', 'birthday', 'visitedAt']);

    // 3. حفظ سجلات الحضور والوسائط الروحية (مع حماية عمود التاريخ كنص YYYY-MM-DD)
    const cleanLogs = (incoming.logs || []).filter(function (l) {
      return l && l.id && !deletedLogIds[l.id] && !deletedMemberIds[l.memberId];
    });
    writeSheetRows(s.logs, LOG_HEADERS, cleanLogs, ['id', 'date']);

    // 4. حفظ سجلات الحذف النهائي
    writeSheetRows(s.tombstones, TOMBSTONE_HEADERS, mergedTombstones, ['id']);

    // 5. تحديث وقت آخر مزامنة وإصدار السكربت
    const nowIso = new Date().toISOString();
    writeSheetRows(s.meta, META_HEADERS, [
      { key: 'updatedAt', value: nowIso },
      { key: 'scriptVersion', value: '2.0' },
    ], ['key', 'value']);

    return jsonResponse({ ok: true, updatedAt: nowIso, scriptVersion: '2.0' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
`;

