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
 * قاعدة بيانات أسر كنيسة الشهيد العظيم مارجرجس بأمدرمان - السودان
 * Google Apps Script Web App — مزامنة حية ثنائية الاتجاه (Bidirectional Sync)
 *
 * خطوات التفعيل:
 * 1. افتح جدول Google Sheets جديد > الإضافات (Extensions) > Apps Script
 *    (أو إذا أنشأت سكربت مستقل من script.google.com يمكنك لصق معرف الجدول في SPREADSHEET_ID بالأسفل،
 *    أو تركه فارغاً ليقوم السكربت بإنشاء جدول بيانات تلقائياً وحفظه).
 * 2. امسح الكود القديم والصق هذا الكود بالكامل ثم اضغط حفظ (Ctrl+S).
 * 3. اختر الدالة setupDatabase من القائمة العلوية واضغط تشغيل (Run) مرة واحدة لمنح الصلاحيات وإنشاء الأوراق.
 * 4. اضغط: نشر (Deploy) > نشر جديد (New deployment) > تطبيق ويب (Web app).
 * 5. نفّذ بصفتي: أنا (Me) | من لديه صلاحية الوصول: أي شخص (Anyone).
 * 6. انسخ رابط Web App (ينتهي بـ /exec) وضعه في إعدادات التطبيق.
 */

// اختياري: إذا كنت تستخدم سكربت مستقل ضع هنا معرف جدول Google Sheets (من رابط الجدول بين /d/ و /edit)
// اتركه فارغاً '' إذا فتحت السكربت من داخل Google Sheets أو أردت إنشاء جدول تلقائياً.
const SPREADSHEET_ID = '';

const SHEETS = {
  FAMILIES: 'Families',
  MEMBERS: 'Members',
  LOGS: 'Logs',
  TOMBSTONES: 'Tombstones',
  META: 'Meta',
};

/**
 * شغّل هذه الدالة مرة واحدة من المحرر لإنشاء أوراق قاعدة البيانات والتأكد من الربط.
 */
function setupDatabase() {
  const ss = getSpreadsheet();
  initSheets(ss);
  Logger.log('تم تجهيز قاعدة البيانات بنجاح: ' + ss.getUrl());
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

function getOrCreateSheet(ss, name, headers) {
  const spreadsheet = ss || getSpreadsheet();
  const sheetName = name || SHEETS.FAMILIES;
  const sheetHeaders = headers || ['id'];

  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, sheetHeaders.length).setValues([sheetHeaders]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, sheetHeaders.length).setFontWeight('bold');
  }
  return sheet;
}

function initSheets(ss) {
  const spreadsheet = ss || getSpreadsheet();
  return {
    families: getOrCreateSheet(spreadsheet, SHEETS.FAMILIES, [
      'id', 'name', 'stageLabel', 'stageGroup', 'patronName', 'patronImage',
      'patronTransformJson', 'theme', 'hasSpiritualMeans', 'hasAddress', 'hasBirthday', 'order'
    ]),
    members: getOrCreateSheet(spreadsheet, SHEETS.MEMBERS, [
      'id', 'familyId', 'name', 'phone', 'address', 'birthday',
      'notes', 'visitationNote', 'visitedAt', 'createdAt', 'updatedAt'
    ]),
    logs: getOrCreateSheet(spreadsheet, SHEETS.LOGS, [
      'id', 'familyId', 'memberId', 'date', 'type', 'timestamp', 'note'
    ]),
    tombstones: getOrCreateSheet(spreadsheet, SHEETS.TOMBSTONES, [
      'id', 'kind', 'familyId', 'deletedAt'
    ]),
    meta: getOrCreateSheet(spreadsheet, SHEETS.META, ['key', 'value']),
  };
}

function readSheetObjects(sheet) {
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const headers = values[0];
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (!row[0]) continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = row[c];
    }
    rows.push(obj);
  }
  return rows;
}

function writeSheetRows(sheet, headers, rows) {
  sheet.clearContents();
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (rows.length > 0) {
    const matrix = rows.map(function (r) {
      return headers.map(function (h) {
        const v = r[h];
        return v === undefined || v === null ? '' : v;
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
      id: String(f.id || ''),
      name: String(f.name || ''),
      stageLabel: String(f.stageLabel || f.name || ''),
      stageGroup: String(f.stageGroup || 'elementary'),
      patronName: String(f.patronName || ''),
      patronImage: String(f.patronImage || ''),
      patronTransform: transform,
      theme: String(f.theme || 'indigo'),
      hasSpiritualMeans: f.hasSpiritualMeans === true || String(f.hasSpiritualMeans).toLowerCase() === 'true',
      hasAddress: f.hasAddress !== false && String(f.hasAddress).toLowerCase() !== 'false',
      hasBirthday: f.hasBirthday === true || String(f.hasBirthday).toLowerCase() === 'true',
      order: Number(f.order || idx),
    };
  });

  const members = readSheetObjects(s.members).map(function (m) {
    return {
      id: String(m.id || ''),
      familyId: String(m.familyId || ''),
      name: String(m.name || ''),
      phone: String(m.phone || ''),
      address: String(m.address || ''),
      birthday: String(m.birthday || ''),
      notes: String(m.notes || ''),
      visitationNote: String(m.visitationNote || ''),
      visitedAt: m.visitedAt ? String(m.visitedAt) : null,
      createdAt: String(m.createdAt || ''),
      updatedAt: String(m.updatedAt || ''),
    };
  });

  const logs = readSheetObjects(s.logs).map(function (l) {
    return {
      id: String(l.id || ''),
      familyId: String(l.familyId || ''),
      memberId: String(l.memberId || ''),
      date: String(l.date || ''),
      type: String(l.type || 'attendance'),
      timestamp: String(l.timestamp || ''),
      note: l.note ? String(l.note) : '',
    };
  });

  const tombstones = readSheetObjects(s.tombstones).map(function (t) {
    return {
      id: String(t.id || ''),
      kind: String(t.kind || 'member'),
      familyId: String(t.familyId || ''),
      deletedAt: String(t.deletedAt || ''),
    };
  });

  const metaRows = readSheetObjects(s.meta);
  const updatedRow = metaRows.find(function (r) { return r.key === 'updatedAt'; });

  return {
    version: 1,
    families: families,
    members: members,
    logs: logs,
    tombstones: tombstones,
    updatedAt: updatedRow ? String(updatedRow.value) : new Date().toISOString(),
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

    // Merge tombstones permanently so deleted records never return
    const existingTombstones = readSheetObjects(s.tombstones);
    const tombMap = {};
    existingTombstones.concat(incoming.tombstones || []).forEach(function (t) {
      if (t && t.id) tombMap[t.kind + ':' + t.id] = t;
    });
    const mergedTombstones = Object.keys(tombMap).map(function (k) { return tombMap[k]; });
    const deletedMemberIds = {};
    const deletedLogIds = {};
    mergedTombstones.forEach(function (t) {
      if (t.kind === 'member') deletedMemberIds[t.id] = true;
      if (t.kind === 'log') deletedLogIds[t.id] = true;
    });

    // Write Families
    const familyHeaders = [
      'id', 'name', 'stageLabel', 'stageGroup', 'patronName', 'patronImage',
      'patronTransformJson', 'theme', 'hasSpiritualMeans', 'hasAddress', 'hasBirthday', 'order'
    ];
    const familyRows = (incoming.families || []).map(function (f, idx) {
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
        hasBirthday: Boolean(f.hasBirthday),
        order: typeof f.order === 'number' ? f.order : idx,
      };
    });
    writeSheetRows(s.families, familyHeaders, familyRows);

    // Write Members (excluding tombstoned members)
    const memberHeaders = [
      'id', 'familyId', 'name', 'phone', 'address', 'birthday',
      'notes', 'visitationNote', 'visitedAt', 'createdAt', 'updatedAt'
    ];
    const cleanMembers = incoming.members.filter(function (m) { return m && m.id && !deletedMemberIds[m.id]; });
    writeSheetRows(s.members, memberHeaders, cleanMembers);

    // Write Logs (excluding tombstoned logs or deleted members)
    const logHeaders = ['id', 'familyId', 'memberId', 'date', 'type', 'timestamp', 'note'];
    const cleanLogs = (incoming.logs || []).filter(function (l) {
      return l && l.id && !deletedLogIds[l.id] && !deletedMemberIds[l.memberId];
    });
    writeSheetRows(s.logs, logHeaders, cleanLogs);

    // Write Tombstones
    const tombHeaders = ['id', 'kind', 'familyId', 'deletedAt'];
    writeSheetRows(s.tombstones, tombHeaders, mergedTombstones);

    // Update Meta timestamp
    writeSheetRows(s.meta, ['key', 'value'], [
      { key: 'updatedAt', value: new Date().toISOString() },
    ]);

    return jsonResponse({ ok: true, updatedAt: new Date().toISOString() });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
`;
