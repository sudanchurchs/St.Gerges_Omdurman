import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AttendanceLog,
  ChurchDatabase,
  FamilyConfig,
  FamilyNotificationSetting,
  FontSizeScale,
  Member,
  NotificationPreferencesMap,
  SpiritualKey,
  SyncConfig,
  SyncStatus,
  ToastMessage,
} from './types';
import {
  createInitialDatabase,
  DEFAULT_FAMILY_IMAGE_BY_ID,
  LEGACY_PATRON_IMAGE_MAP,
} from './data/initialFamilies';
import { getTodayIsoDate } from './utils/arabic';
import { mergeDatabases, upgradeLegacyFamilyImages } from './utils/databaseSync';
import {
  buildFamilyPreviewMetadata,
  buildFamilySubLink,
  CHURCH_FULL_NAME,
  parseFamilyRouteFromLocation,
} from './utils/familyLinks';
import {
  exportDatabaseJson,
  exportFamilyRosterExcel,
  parseImportedMembersFile,
  parseValidatedJsonBackup,
} from './utils/excel';
import {
  familyWriteQueue,
  pullCloudDatabase,
  pushCloudDatabase,
} from './utils/googleSheets';
import {
  computeDailyTodayBirthdayAlerts,
  computeEnabledNotifications,
  dispatchBrowserNotification,
  getBrowserNotificationStatus,
  getFamilyNotificationSetting,
  loadNotificationPrefs,
  loadReadNotificationIds,
  loadSentBrowserNotifIds,
  mergeNotificationLists,
  registerNotificationServiceWorker,
  requestBrowserNotificationPermission,
  saveNotificationPrefs,
  saveReadNotificationIds,
  saveSentBrowserNotifIds,
  type BrowserNotifPermissionState,
  type NotificationIconKind,
} from './utils/notifications';
import {
  isNotificationSoundEnabled,
  playNotificationSound,
  primeNotificationAudio,
  setNotificationSoundEnabled,
  stopNotificationSound,
  subscribeNotificationSoundState,
} from './utils/notificationSound';
import { sanitizeDatabasePayload } from './utils/security';
import { AddMemberModal } from './components/AddMemberModal';
import { ChurchBirthdaysModal } from './components/ChurchBirthdaysModal';
import { ConfirmModal } from './components/ConfirmModal';
import { FamilyCustomizeModal } from './components/FamilyCustomizeModal';
import { FamilyShareLinkModal } from './components/FamilyShareLinkModal';
import { FamilyWorkspace } from './components/FamilyWorkspace';
import { GoogleSheetsModal } from './components/GoogleSheetsModal';
import { HomeDashboard } from './components/HomeDashboard';
import { NotificationCenterModal } from './components/NotificationCenterModal';
import { ToastContainer } from './components/ToastContainer';

const DB_STORAGE_KEY = 'mar_girgis_omdurman_db_v1';
const SYNC_STORAGE_KEY = 'mar_girgis_omdurman_sync_v1';
const SYNC_DISCONNECTED_KEY = 'mar_girgis_omdurman_sync_disconnected_v1';
const FONT_STORAGE_KEY = 'mar_girgis_omdurman_font_v1';
const PENDING_CLOUD_PUSH_KEY = 'stgeorge_omdurman_pending_push_v1';
const DB_BROADCAST_CHANNEL = 'stgeorge_omdurman_db_sync_v1';
const DEFAULT_DESCRIPTION =
  'نظام متكامل لإدارة الحضور والمتابعة الروحية والافتقاد وأعياد الميلاد لأسر كنيسة الشهيد العظيم مارجرجس بأم درمان، السودان.';
const DEFAULT_GOOGLE_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbwIhmaKKK0q7ooWaLOb9NdtNKCavKtitjKWlajcwOfrqP9vwaNzFreBMrCwzVSKVcU84w/exec';

const TAB_INSTANCE_ID = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const FONT_SCALE_VALUES: Record<FontSizeScale, string> = {
  sm: '0.92',
  md: '1',
  lg: '1.12',
};

function loadPendingDirtyState(): { dirtyFamilyIds: string[]; pendingPush: boolean } {
  try {
    const raw = localStorage.getItem(PENDING_CLOUD_PUSH_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const ids = Array.isArray(parsed?.dirtyFamilyIds)
        ? parsed.dirtyFamilyIds.filter((id: unknown): id is string => typeof id === 'string')
        : [];
      return {
        dirtyFamilyIds: ids,
        pendingPush: Boolean(parsed?.pendingPush) || ids.length > 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { dirtyFamilyIds: [], pendingPush: false };
}

function savePendingDirtyState(dirtyFamilyIds: ReadonlySet<string>, pendingPush: boolean): void {
  try {
    if (!pendingPush && dirtyFamilyIds.size === 0) {
      localStorage.removeItem(PENDING_CLOUD_PUSH_KEY);
      return;
    }
    localStorage.setItem(
      PENDING_CLOUD_PUSH_KEY,
      JSON.stringify({
        dirtyFamilyIds: Array.from(dirtyFamilyIds),
        pendingPush,
      })
    );
  } catch {
    // ignore storage quota
  }
}

function loadInitialDb(): ChurchDatabase {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = sanitizeDatabasePayload(JSON.parse(raw));
      if (parsed && parsed.families.length > 0) {
        const { families } = upgradeLegacyFamilyImages(parsed.families);
        return { ...parsed, families };
      }
    }
  } catch {
    // Fall back to clean seed database
  }
  return createInitialDatabase();
}

function loadSyncConfig(routeSyncUrl?: string | null): SyncConfig {
  if (routeSyncUrl) {
    return { scriptUrl: routeSyncUrl, lastSyncedAt: null };
  }
  try {
    if (localStorage.getItem(SYNC_DISCONNECTED_KEY) === '1') {
      return { scriptUrl: '', lastSyncedAt: null };
    }
    const raw = localStorage.getItem(SYNC_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const savedUrl = typeof parsed?.scriptUrl === 'string' ? parsed.scriptUrl.trim() : '';
      if (savedUrl) {
        return {
          scriptUrl: savedUrl,
          lastSyncedAt: typeof parsed?.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
        };
      }
    }
  } catch {
    // ignore
  }
  return { scriptUrl: DEFAULT_GOOGLE_SCRIPT_URL, lastSyncedAt: null };
}

function loadFontSize(): FontSizeScale {
  const saved = localStorage.getItem(FONT_STORAGE_KEY);
  if (saved === 'sm' || saved === 'md' || saved === 'lg') return saved;
  return 'md';
}

function setMetaTagContent(selector: string, content: string): void {
  const el = document.querySelector(selector);
  if (el) {
    el.setAttribute('content', content);
  }
}

export default function App() {
  const initialRoute = useMemo(() => {
    const metaFamilyId =
      document.querySelector('meta[name="app-family-id"]')?.getAttribute('content') ?? null;
    return parseFamilyRouteFromLocation(window.location.href, metaFamilyId);
  }, []);

  const isSubLinkMode = initialRoute.isSubLink;
  const subLinkFamilyId = initialRoute.familyId;

  const [db, setDb] = useState<ChurchDatabase>(loadInitialDb);
  const [syncConfig, setSyncConfig] = useState<SyncConfig>(() => loadSyncConfig(initialRoute.syncUrl));
  const [fontSize, setFontSize] = useState<FontSizeScale>(loadFontSize);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('saved');

  const [selectedFamilyId, setSelectedFamilyId] = useState<string | null>(initialRoute.familyId);
  const [activeDate, setActiveDate] = useState<string>(() => getTodayIsoDate());
  const [highlightedMemberId, setHighlightedMemberId] = useState<string | null>(null);
  const [shareLinkFamily, setShareLinkFamily] = useState<FamilyConfig | null>(null);

  // Modals
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [notifCenterOpen, setNotifCenterOpen] = useState(false);
  const [churchBirthdaysOpen, setChurchBirthdaysOpen] = useState(false);
  const [customizeModal, setCustomizeModal] = useState<{ open: boolean; family: FamilyConfig | null }>({
    open: false,
    family: null,
  });

  // Per-family servant notifications (stored locally per device)
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferencesMap>(loadNotificationPrefs);
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(loadReadNotificationIds);
  const [browserPermission, setBrowserPermission] = useState<BrowserNotifPermissionState>(
    getBrowserNotificationStatus
  );
  const [notifTick, setNotifTick] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(isNotificationSoundEnabled);
  const [soundPlaying, setSoundPlaying] = useState<boolean>(false);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    description: '',
    onConfirm: () => {},
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const dbRef = useRef(db);
  dbRef.current = db;
  const syncUrlRef = useRef(syncConfig.scriptUrl);
  syncUrlRef.current = syncConfig.scriptUrl;

  const initialPending = useMemo(loadPendingDirtyState, []);
  const pendingPushRef = useRef<boolean>(initialPending.pendingPush);
  const dirtyFamilyIdsRef = useRef<Set<string>>(new Set(initialPending.dirtyFamilyIds));
  const dirtyRevisionRef = useRef<number>(initialPending.pendingPush ? 1 : 0);
  const pushDebounceRef = useRef<number | null>(null);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);

  // Automatically refreshes across midnight when notifTick fires
  const todayIso = useMemo(() => getTodayIsoDate(), [notifTick]);

  const pushToast = useCallback(
    (type: ToastMessage['type'], message: string, iconKind?: NotificationIconKind) => {
      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message, iconKind }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Apply font scale CSS variable & save locally
  useEffect(() => {
    document.documentElement.style.setProperty('--app-font-scale', FONT_SCALE_VALUES[fontSize]);
    try {
      localStorage.setItem(FONT_STORAGE_KEY, fontSize);
    } catch {
      // ignore storage quota
    }
  }, [fontSize]);

  // Persist DB to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
    } catch {
      pushToast('warning', 'مساحة التخزين المحلي ممتلئة؛ يرجى أخذ نسخة احتياطية JSON أو تقليل حجم الصور.');
    }
  }, [db, pushToast]);

  // Persist sync config
  useEffect(() => {
    try {
      localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(syncConfig));
    } catch {
      // ignore
    }
  }, [syncConfig]);

  // Persist per-family notification preferences & read IDs
  useEffect(() => {
    saveNotificationPrefs(notifPrefs);
  }, [notifPrefs]);

  useEffect(() => {
    saveReadNotificationIds(readNotifIds);
  }, [readNotifIds]);

  // Register lightweight SW, unlock notification audio on first interaction & check notifications periodically
  useEffect(() => {
    if (getBrowserNotificationStatus() === 'granted') {
      void registerNotificationServiceWorker();
    }
    const unsubAudio = subscribeNotificationSoundState(setSoundPlaying);
    const onFirstGesture = () => {
      primeNotificationAudio();
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });

    const interval = window.setInterval(() => setNotifTick((n) => n + 1), 15 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setBrowserPermission(getBrowserNotificationStatus());
        setNotifTick((n) => n + 1);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      unsubAudio();
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const persistDbLocally = useCallback((snapshot: ChurchDatabase) => {
    try {
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore storage quota errors cleanly
    }
  }, []);

  const broadcastDbSnapshot = useCallback((snapshot: ChurchDatabase) => {
    try {
      broadcastChannelRef.current?.postMessage({
        sourceTabId: TAB_INSTANCE_ID,
        db: snapshot,
      });
    } catch {
      // BroadcastChannel may be unavailable in restricted contexts; storage event covers fallback
    }
  }, []);

  // Same-device instant bidirectional sync across tabs (Main Link <-> Sub-Links)
  useEffect(() => {
    const applyIncomingTabDb = (rawIncoming: unknown) => {
      const sanitized = sanitizeDatabasePayload(rawIncoming);
      if (!sanitized || sanitized.families.length === 0) return;

      const dirtyIds = new Set<string>(dirtyFamilyIdsRef.current);
      const { mergedDb } = mergeDatabases(dbRef.current, sanitized, { dirtyFamilyIds: dirtyIds });

      dbRef.current = mergedDb;
      setDb(mergedDb);
    };

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(DB_BROADCAST_CHANNEL);
        broadcastChannelRef.current = bc;
        bc.onmessage = (ev: MessageEvent) => {
          const data = ev.data as { sourceTabId?: string; db?: unknown } | null;
          if (!data || data.sourceTabId === TAB_INSTANCE_ID || !data.db) return;
          applyIncomingTabDb(data.db);
        };
      } catch {
        bc = null;
      }
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key !== DB_STORAGE_KEY || !e.newValue) return;
      try {
        applyIncomingTabDb(JSON.parse(e.newValue));
      } catch {
        // ignore invalid JSON in storage event
      }
    };

    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      if (bc) {
        bc.close();
        broadcastChannelRef.current = null;
      }
    };
  }, []);

  /**
   * Serialized Coalesced Pull-Merge-Push Engine:
   * Never drops concurrent edits between a Sub-Link (/f/<id>/) and the Main Link (/).
   * Pulls latest remote snapshot first, merges safely via mergeDatabases + tombstones,
   * and pushes the combined truth back cleanly.
   */
  const flushPendingCloudSync = useCallback(
    async (silent = true) => {
      const url = syncUrlRef.current;
      if (!url) {
        pendingPushRef.current = false;
        dirtyFamilyIdsRef.current.clear();
        savePendingDirtyState(dirtyFamilyIdsRef.current, false);
        setSyncStatus('saved');
        return;
      }

      setSyncStatus('saving');
      try {
        await familyWriteQueue.enqueue('cloud_sync', async () => {
          const activeUrl = syncUrlRef.current;
          if (!activeUrl) return;

          const startRevision = dirtyRevisionRef.current;
          const localSnapshot = dbRef.current;
          const dirtySet = new Set<string>(dirtyFamilyIdsRef.current);

          let dbToPush = localSnapshot;
          try {
            const remote = await pullCloudDatabase(activeUrl);
            const isRemoteEmpty =
              remote.families.length === 0 &&
              remote.members.length === 0 &&
              remote.logs.length === 0 &&
              remote.tombstones.length === 0;

            if (!isRemoteEmpty) {
              const { mergedDb } = mergeDatabases(dbRef.current, remote, {
                dirtyFamilyIds: dirtySet,
              });
              dbToPush = mergedDb;
              dbRef.current = mergedDb;
              setDb(mergedDb);
              persistDbLocally(mergedDb);
              broadcastDbSnapshot(mergedDb);
            }
          } catch {
            // If pre-push pull fails transiently, keep queued dirty state so next push/pull retries
            // while still attempting push or preserving local changes safely.
          }

          await pushCloudDatabase(activeUrl, 'cloud_sync_push', dbToPush);

          if (dirtyRevisionRef.current === startRevision) {
            pendingPushRef.current = false;
            dirtyFamilyIdsRef.current.clear();
            savePendingDirtyState(dirtyFamilyIdsRef.current, false);
          } else {
            // Newer local mutations occurred while this request was in flight; keep dirty flags for immediate next flush
            pendingPushRef.current = true;
            savePendingDirtyState(dirtyFamilyIdsRef.current, true);
          }
        });

        setSyncStatus('saved');
        setSyncConfig((c) => ({ ...c, lastSyncedAt: new Date().toISOString() }));

        if (pendingPushRef.current) {
          void flushPendingCloudSync(true);
        }
      } catch (err) {
        pendingPushRef.current = true;
        savePendingDirtyState(dirtyFamilyIdsRef.current, true);
        setSyncStatus('error');
        if (!silent) {
          pushToast(
            'warning',
            err instanceof Error
              ? `تم الحفظ محلياً وسيُرفع تلقائياً عند استقرار الاتصال: ${err.message}`
              : 'تم الحفظ محلياً في الجهاز، وستُرفع التعديلات إلى Google Sheets تلقائياً عند عودة الاتصال.'
          );
        }
      }
    },
    [broadcastDbSnapshot, persistDbLocally, pushToast]
  );

  /**
   * Optimistic mutation helper that writes synchronously to localStorage + BroadcastChannel,
   * then schedules a coalesced Pull-Merge-Push cloud sync with zero rollbacks or overwrites.
   */
  const commitDatabaseChange = useCallback(
    (queueKey: string, mutator: (prev: ChurchDatabase) => ChurchDatabase, silent = false) => {
      const previousSnapshot = dbRef.current;
      const nextSnapshot: ChurchDatabase = {
        ...mutator(previousSnapshot),
        updatedAt: new Date().toISOString(),
      };

      dbRef.current = nextSnapshot;
      setDb(nextSnapshot);
      persistDbLocally(nextSnapshot);
      broadcastDbSnapshot(nextSnapshot);

      dirtyRevisionRef.current += 1;
      if (queueKey === 'global') {
        for (const fam of nextSnapshot.families) {
          dirtyFamilyIdsRef.current.add(fam.id);
        }
      } else {
        dirtyFamilyIdsRef.current.add(queueKey);
      }
      pendingPushRef.current = Boolean(syncUrlRef.current);
      if (syncUrlRef.current) {
        savePendingDirtyState(dirtyFamilyIdsRef.current, true);
      }

      if (!syncUrlRef.current) {
        setSyncStatus('saved');
        return;
      }

      setSyncStatus('saving');
      if (pushDebounceRef.current !== null) {
        window.clearTimeout(pushDebounceRef.current);
      }
      pushDebounceRef.current = window.setTimeout(() => {
        pushDebounceRef.current = null;
        void flushPendingCloudSync(silent);
      }, 200);
    },
    [broadcastDbSnapshot, flushPendingCloudSync, persistDbLocally]
  );

  /**
   * Pulls remote database from Google Sheets and merges cleanly using tombstones.
   * If any local changes are pending push, performs Pull-Merge-Push instead so zero edits are lost.
   */
  const syncFromCloud = useCallback(
    async (manual = false) => {
      const url = syncUrlRef.current;
      if (!url) {
        if (manual) pushToast('info', 'التطبيق يعمل حالياً في الوضع المحلي. اربط Google Sheets من الإعدادات للمزامنة.');
        return;
      }

      if (pendingPushRef.current || dirtyFamilyIdsRef.current.size > 0) {
        await flushPendingCloudSync(!manual);
        if (manual && !pendingPushRef.current) {
          pushToast('success', 'تمت مزامنة التعديلات وتحديث البيانات من Google Sheets بنجاح.');
        }
        return;
      }

      setSyncStatus('syncing');
      try {
        await familyWriteQueue.enqueue('cloud_sync', async () => {
          const activeUrl = syncUrlRef.current;
          if (!activeUrl) return;

          const remote = await pullCloudDatabase(activeUrl);
          const local = dbRef.current;

          const isRemoteEmpty =
            remote.families.length === 0 &&
            remote.members.length === 0 &&
            remote.logs.length === 0 &&
            remote.tombstones.length === 0;

          if (isRemoteEmpty && (local.families.length > 0 || local.members.length > 0)) {
            await pushCloudDatabase(activeUrl, 'initial_seed', local);
            return;
          }

          const { mergedDb, upgradedRemoteImages } = mergeDatabases(local, remote, {
            dirtyFamilyIds: dirtyFamilyIdsRef.current,
          });

          dbRef.current = mergedDb;
          setDb(mergedDb);
          persistDbLocally(mergedDb);
          broadcastDbSnapshot(mergedDb);

          if (upgradedRemoteImages) {
            await pushCloudDatabase(activeUrl, 'upgrade_patron_images', mergedDb);
          }
        });

        setSyncStatus('saved');
        setSyncConfig((c) => ({ ...c, lastSyncedAt: new Date().toISOString() }));
        if (manual) pushToast('success', 'تم تحديث البيانات من Google Sheets بنجاح.');
      } catch (err) {
        setSyncStatus('error');
        if (manual) {
          pushToast('error', err instanceof Error ? err.message : 'تعذر التحديث من Google Sheets.');
        }
      }
    },
    [broadcastDbSnapshot, flushPendingCloudSync, persistDbLocally, pushToast]
  );

  // Live bidirectional sync: on mount, on focus/visibilitychange, online reconnect, and every 8 seconds
  useEffect(() => {
    if (!syncConfig.scriptUrl) return;
    void syncFromCloud(false);

    const onFocus = () => void syncFromCloud(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void syncFromCloud(false);
    };
    const onOnline = () => void syncFromCloud(false);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncFromCloud(false);
      }
    }, 8_000);

    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [syncConfig.scriptUrl, syncFromCloud]);

  const selectedFamily = useMemo(
    () => db.families.find((f) => f.id === selectedFamilyId) ?? null,
    [db.families, selectedFamilyId]
  );

  // Keep page <title> & preview meta tags synchronized with active family / sub-link
  useEffect(() => {
    if (selectedFamily) {
      const meta = buildFamilyPreviewMetadata(selectedFamily);
      document.title = meta.title;
      setMetaTagContent('meta[name="description"]', meta.description);
      setMetaTagContent('meta[property="og:title"]', meta.ogTitle);
      setMetaTagContent('meta[property="og:description"]', meta.description);
      setMetaTagContent('meta[name="twitter:title"]', meta.ogTitle);
      setMetaTagContent('meta[name="twitter:description"]', meta.description);
      setMetaTagContent('meta[itemprop="name"]', meta.ogTitle);
      setMetaTagContent('meta[itemprop="description"]', meta.description);
      return;
    }

    if (!isSubLinkMode) {
      document.title = CHURCH_FULL_NAME;
      setMetaTagContent('meta[name="description"]', DEFAULT_DESCRIPTION);
      setMetaTagContent('meta[property="og:title"]', CHURCH_FULL_NAME);
      setMetaTagContent('meta[property="og:description"]', DEFAULT_DESCRIPTION);
      setMetaTagContent('meta[name="twitter:title"]', CHURCH_FULL_NAME);
      setMetaTagContent('meta[name="twitter:description"]', DEFAULT_DESCRIPTION);
      setMetaTagContent('meta[itemprop="name"]', CHURCH_FULL_NAME);
      setMetaTagContent('meta[itemprop="description"]', DEFAULT_DESCRIPTION);
    }
  }, [selectedFamily, isSubLinkMode]);

  const selectedFamilyMembers = useMemo(
    () => db.members.filter((m) => m.familyId === selectedFamilyId),
    [db.members, selectedFamilyId]
  );

  const selectedFamilyLogs = useMemo(
    () => db.logs.filter((l) => l.familyId === selectedFamilyId),
    [db.logs, selectedFamilyId]
  );

  const highlightMember = useCallback((memberId: string) => {
    setHighlightedMemberId(memberId);
    setTimeout(() => {
      setHighlightedMemberId((cur) => (cur === memberId ? null : cur));
    }, 2800);
  }, []);

  // Handlers
  const handleAddMember = (payload: {
    name: string;
    phone: string;
    birthday: string;
    address: string;
    notes: string;
    markPresentOnActiveDate: boolean;
  }) => {
    if (!selectedFamily) return;
    const nowIso = new Date().toISOString();
    const newMemberId = `mem_${selectedFamily.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newMember: Member = {
      id: newMemberId,
      familyId: selectedFamily.id,
      name: payload.name,
      phone: payload.phone,
      address: payload.address,
      birthday: payload.birthday,
      notes: payload.notes,
      visitationNote: '',
      visitedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const newLog: AttendanceLog | null = payload.markPresentOnActiveDate
      ? {
          id: `log_${newMemberId}_attendance_${activeDate}`,
          familyId: selectedFamily.id,
          memberId: newMemberId,
          date: activeDate,
          type: 'attendance',
          timestamp: nowIso,
        }
      : null;

    commitDatabaseChange(selectedFamily.id, (prev) => ({
      ...prev,
      members: [...prev.members, newMember],
      logs: newLog ? [...prev.logs, newLog] : prev.logs,
    }));

    pushToast('success', `تمت إضافة «${payload.name}» بنجاح.`);
    highlightMember(newMemberId);
    setTimeout(() => {
      document.getElementById(`member-row-${newMemberId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 80);
  };

  const handleUpdateMember = (memberId: string, patch: Partial<Member>) => {
    if (!selectedFamily) return;
    const nowIso = new Date().toISOString();
    commitDatabaseChange(
      selectedFamily.id,
      (prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId ? { ...m, ...patch, updatedAt: nowIso } : m
        ),
      }),
      true
    );
  };

  const handleRequestDeleteMember = (member: Member) => {
    setConfirmState({
      open: true,
      title: 'حذف المخدوم نهائياً',
      description: `هل أنت متأكد من حذف «${member.name}» وجميع سجلات حضوره ومتابعته الروحية نهائياً؟ لا يمكن التراجع عن هذا الإجراء.`,
      confirmLabel: 'حذف نهائي',
      onConfirm: () => {
        const nowIso = new Date().toISOString();
        commitDatabaseChange(member.familyId, (prev) => {
          const memberLogs = prev.logs.filter((l) => l.memberId === member.id);
          const newTombstones = [
            { id: member.id, kind: 'member' as const, familyId: member.familyId, deletedAt: nowIso },
            ...memberLogs.map((l) => ({
              id: l.id,
              kind: 'log' as const,
              familyId: l.familyId,
              deletedAt: nowIso,
            })),
          ];
          return {
            ...prev,
            members: prev.members.filter((m) => m.id !== member.id),
            logs: prev.logs.filter((l) => l.memberId !== member.id),
            tombstones: [...prev.tombstones, ...newTombstones],
          };
        });
        setConfirmState((s) => ({ ...s, open: false }));
        pushToast('success', `تم حذف «${member.name}» نهائياً.`);
      },
    });
  };

  const handleToggleLog = (memberId: string, type: 'attendance' | SpiritualKey, dateIso: string) => {
    if (!selectedFamily) return;
    const nowIso = new Date().toISOString();
    commitDatabaseChange(selectedFamily.id, (prev) => {
      const existing = prev.logs.find(
        (l) => l.memberId === memberId && l.type === type && l.date === dateIso
      );

      if (existing) {
        return {
          ...prev,
          logs: prev.logs.filter((l) => l.id !== existing.id),
          tombstones: [
            ...prev.tombstones,
            { id: existing.id, kind: 'log', familyId: selectedFamily.id, deletedAt: nowIso },
          ],
        };
      }

      const created: AttendanceLog = {
        id: `log_${memberId}_${type}_${dateIso}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        familyId: selectedFamily.id,
        memberId,
        date: dateIso,
        type,
        timestamp: nowIso,
      };

      // Auto-reset visitation cycle when attendance is recorded, WHILE preserving visitationNote intact!
      const updatedMembers =
        type === 'attendance'
          ? prev.members.map((m) =>
              m.id === memberId && m.visitedAt && dateIso >= m.visitedAt
                ? { ...m, visitedAt: null, updatedAt: nowIso }
                : m
            )
          : prev.members;

      return {
        ...prev,
        members: updatedMembers,
        logs: [...prev.logs, created],
      };
    });
  };

  const handleToggleVisited = (member: Member, currentlyVisited: boolean) => {
    const nowIso = new Date().toISOString();
    commitDatabaseChange(member.familyId, (prev) => {
      const nextVisitedAt = currentlyVisited ? null : activeDate;
      const updatedMembers = prev.members.map((m) =>
        m.id === member.id ? { ...m, visitedAt: nextVisitedAt, updatedAt: nowIso } : m
      );
      const nextLogs = !currentlyVisited
        ? [
            ...prev.logs,
            {
              id: `vis_${member.id}_${activeDate}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              familyId: member.familyId,
              memberId: member.id,
              date: activeDate,
              type: 'visitation' as const,
              timestamp: nowIso,
              note: member.visitationNote || 'تم الافتقاد',
            },
          ]
        : prev.logs;
      return {
        ...prev,
        members: updatedMembers,
        logs: nextLogs,
      };
    });
  };

  const handleUpdateVisitationNote = (memberId: string, visitationNote: string) => {
    if (!selectedFamily) return;
    const nowIso = new Date().toISOString();
    commitDatabaseChange(
      selectedFamily.id,
      (prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId ? { ...m, visitationNote, updatedAt: nowIso } : m
        ),
      }),
      true
    );
  };

  const handleDeleteLog = (log: AttendanceLog) => {
    setConfirmState({
      open: true,
      title: 'حذف هذا السجل',
      description: 'هل تريد حذف هذا السجل المنفرد نهائياً من قاعدة البيانات؟',
      confirmLabel: 'حذف السجل',
      onConfirm: () => {
        const nowIso = new Date().toISOString();
        commitDatabaseChange(log.familyId, (prev) => ({
          ...prev,
          logs: prev.logs.filter((l) => l.id !== log.id),
          tombstones: [
            ...prev.tombstones,
            { id: log.id, kind: 'log', familyId: log.familyId, deletedAt: nowIso },
          ],
        }));
        setConfirmState((s) => ({ ...s, open: false }));
        pushToast('success', 'تم حذف السجل بنجاح.');
      },
    });
  };

  const handleImportExcelFile = async (file: File) => {
    if (!selectedFamily) return;
    try {
      const {
        members: importedMembers,
        logs: importedLogs,
        importedDatesCount,
        importedMarksCount,
        matchedExistingCount,
        skipped,
      } = await parseImportedMembersFile(file, selectedFamily.id, selectedFamilyMembers);

      if (importedMembers.length === 0 && importedLogs.length === 0) {
        pushToast('warning', 'لم يتم العثور على أسماء جديدة أو علامات حضور (+) صالحة داخل الملف.');
        return;
      }

      commitDatabaseChange(selectedFamily.id, (prev) => {
        const existingLogKeys = new Set(
          prev.logs
            .filter((l) => l.familyId === selectedFamily.id)
            .map((l) => `${l.memberId}__${l.type}__${l.date}`)
        );
        const uniqueNewLogs = importedLogs.filter((l) => {
          const k = `${l.memberId}__${l.type}__${l.date}`;
          if (existingLogKeys.has(k)) return false;
          existingLogKeys.add(k);
          return true;
        });

        return {
          ...prev,
          members: [...prev.members, ...importedMembers],
          logs: [...prev.logs, ...uniqueNewLogs],
        };
      });

      const parts: string[] = [];
      if (importedMembers.length > 0) parts.push(`${importedMembers.length} مخدوم جديد`);
      if (matchedExistingCount > 0) parts.push(`تحديث ${matchedExistingCount} مخدوم موجود`);
      if (importedMarksCount > 0) {
        parts.push(`${importedMarksCount} تسجيل حضور على ${importedDatesCount} يوم`);
      }
      if (skipped > 0) parts.push(`تخطي ${skipped} صف فارغ`);

      pushToast('success', `تم الاستيراد إلى ${selectedFamily.name}: ${parts.join(' · ')}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'تعذر استيراد الملف.');
    }
  };

  const handleRestoreJsonFile = async (file: File) => {
    try {
      const restored = await parseValidatedJsonBackup(file);
      setConfirmState({
        open: true,
        title: 'استعادة نسخة احتياطية JSON',
        description: `سيتم استبدال البيانات الحالية بـ ${restored.members.length} مخدوم و${restored.logs.length} سجل من ملف النسخة الاحتياطية. هل تريد المتابعة؟`,
        confirmLabel: 'استعادة الآن',
        onConfirm: () => {
          commitDatabaseChange('global', (prev) => ({
            ...restored,
            families: restored.families.length > 0 ? restored.families : prev.families,
          }));
          setConfirmState((s) => ({ ...s, open: false }));
          pushToast('success', 'تمت استعادة النسخة الاحتياطية بنجاح.');
        },
      });
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'ملف النسخة الاحتياطية غير صالح.');
    }
  };

  const handleSaveFamilyCustomization = (updated: FamilyConfig, isNew: boolean) => {
    commitDatabaseChange(updated.id, (prev) => {
      if (isNew) {
        return {
          ...prev,
          families: [...prev.families, { ...updated, order: prev.families.length }],
        };
      }
      return {
        ...prev,
        families: prev.families.map((f) => (f.id === updated.id ? updated : f)),
      };
    });
    pushToast('success', isNew ? `تم إنشاء «${updated.name}» بنجاح.` : `تم تحديث إعدادات «${updated.name}».`);
  };

  const handleDeleteFamily = (family: FamilyConfig) => {
    if (isSubLinkMode) return;
    setCustomizeModal({ open: false, family: null });
    setConfirmState({
      open: true,
      title: `حذف ${family.name}`,
      description: `سيتم حذف «${family.name}» وجميع المخدومين والسجلات التابعة لها نهائياً. هل أنت متأكد؟`,
      confirmLabel: 'حذف الأسرة نهائياً',
      onConfirm: () => {
        const nowIso = new Date().toISOString();
        commitDatabaseChange('global', (prev) => {
          const famMembers = prev.members.filter((m) => m.familyId === family.id);
          const famLogs = prev.logs.filter((l) => l.familyId === family.id);
          return {
            ...prev,
            families: prev.families.filter((f) => f.id !== family.id),
            members: prev.members.filter((m) => m.familyId !== family.id),
            logs: prev.logs.filter((l) => l.familyId !== family.id),
            tombstones: [
              ...prev.tombstones,
              { id: family.id, kind: 'family' as const, familyId: family.id, deletedAt: nowIso },
              ...famMembers.map((m) => ({
                id: m.id,
                kind: 'member' as const,
                familyId: family.id,
                deletedAt: nowIso,
              })),
              ...famLogs.map((l) => ({
                id: l.id,
                kind: 'log' as const,
                familyId: family.id,
                deletedAt: nowIso,
              })),
            ],
          };
        });
        if (selectedFamilyId === family.id) setSelectedFamilyId(null);
        setConfirmState((s) => ({ ...s, open: false }));
        pushToast('success', `تم حذف «${family.name}».`);
      },
    });
  };

  const handleConnectSheets = async (url: string) => {
    try {
      const remote = await pullCloudDatabase(url);
      const isRemoteEmpty =
        remote.families.length === 0 &&
        remote.members.length === 0 &&
        remote.logs.length === 0 &&
        remote.tombstones.length === 0;
      const targetDb = isRemoteEmpty
        ? dbRef.current
        : mergeDatabases(dbRef.current, remote, {
            dirtyFamilyIds: dirtyFamilyIdsRef.current,
          }).mergedDb;
      dbRef.current = targetDb;
      setDb(targetDb);
      persistDbLocally(targetDb);
      await pushCloudDatabase(url, 'connect', targetDb);
    } catch {
      await pushCloudDatabase(url, 'connect', dbRef.current);
    }

    pendingPushRef.current = false;
    dirtyFamilyIdsRef.current.clear();
    savePendingDirtyState(dirtyFamilyIdsRef.current, false);
    try {
      localStorage.removeItem(SYNC_DISCONNECTED_KEY);
    } catch {
      // ignore
    }
    setSyncConfig({ scriptUrl: url, lastSyncedAt: new Date().toISOString() });
    syncUrlRef.current = url;
    setSyncStatus('saved');
    pushToast('success', 'تم الربط مع Google Sheets ومزامنة جميع البيانات بنجاح!');
  };

  const handleDisconnectSheets = () => {
    try {
      localStorage.setItem(SYNC_DISCONNECTED_KEY, '1');
    } catch {
      // ignore
    }
    setSyncConfig({ scriptUrl: '', lastSyncedAt: null });
    syncUrlRef.current = '';
    setSyncStatus('saved');
    pushToast('info', 'تم التحويل إلى الوضع المحلي.');
  };

  // Automatic daily birthday alerts across ALL families for TODAY
  const todayChurchBirthdayAlerts = useMemo(
    () => computeDailyTodayBirthdayAlerts(db.families, db.members, todayIso),
    [db.families, db.members, todayIso]
  );

  // Live computed notifications strictly for servant-enabled families (upcoming birthdays + visitation)
  const enabledNotifications = useMemo(
    () =>
      computeEnabledNotifications(
        db.families,
        db.members,
        db.logs,
        todayIso,
        notifPrefs
      ),
    [db.families, db.members, db.logs, todayIso, notifPrefs, notifTick]
  );

  // Combined live alerts: automatic daily birthdays across all families + enabled family alerts (deduplicated)
  const allActiveNotifications = useMemo(
    () => mergeNotificationLists(todayChurchBirthdayAlerts, enabledNotifications),
    [todayChurchBirthdayAlerts, enabledNotifications]
  );

  const unreadNotificationsCount = useMemo(
    () => allActiveNotifications.filter((n) => !readNotifIds.has(n.id)).length,
    [allActiveNotifications, readNotifIds]
  );

  const enabledNotifFamiliesCount = useMemo(
    () => db.families.filter((f) => getFamilyNotificationSetting(notifPrefs, f.id).enabled).length,
    [db.families, notifPrefs]
  );

  const selectedFamilyAlerts = useMemo(
    () =>
      selectedFamily
        ? allActiveNotifications.filter((n) => n.familyId === selectedFamily.id)
        : [],
    [allActiveNotifications, selectedFamily]
  );

  // Automatic delivery of unsent notifications (in-app toast + native browser/OS notification)
  // Fires separately for birthdays (Cake icon) and visitation (Cross icon) so every OS notification
  // carries its exact matching icon & transparent monochrome badge.
  useEffect(() => {
    if (allActiveNotifications.length === 0) return;
    const sent = loadSentBrowserNotifIds();
    const unsent = allActiveNotifications.filter((n) => !sent.has(n.id) && !readNotifIds.has(n.id));
    if (unsent.length === 0) return;

    const unsentBirthdays = unsent.filter((n) => n.kind === 'birthday');
    const unsentVisitations = unsent.filter((n) => n.kind === 'visitation');
    const canDispatchBrowser = getBrowserNotificationStatus() === 'granted';

    if (unsentBirthdays.length > 0) {
      const todayBirthdays = unsentBirthdays.filter((n) => n.badgeLabel.includes('اليوم'));
      let bdayTitle: string;
      let bdayBody: string;

      if (todayBirthdays.length === 1 && unsentBirthdays.length === 1) {
        bdayTitle = todayBirthdays[0].title;
        bdayBody = todayBirthdays[0].body;
      } else if (todayBirthdays.length > 0) {
        const names = todayBirthdays
          .slice(0, 3)
          .map((b) => b.memberName)
          .join('، ');
        const more = todayBirthdays.length > 3 ? ` وآخرين (${todayBirthdays.length})` : '';
        bdayTitle = `الليلة أعياد ميلاد في الكنيسة (${todayBirthdays.length}) 🎂`;
        bdayBody = `الليلة عيد ميلاد ${names}${more} — افتح قائمة أعياد الميلاد لتهنئتهم الآن!`;
      } else if (unsentBirthdays.length === 1) {
        bdayTitle = unsentBirthdays[0].title;
        bdayBody = unsentBirthdays[0].body;
      } else {
        bdayTitle = `أعياد ميلاد قريبة (${unsentBirthdays.length}) 🎂`;
        bdayBody = `أبرزها: ${unsentBirthdays[0].title} — ${unsentBirthdays[0].body}`;
      }

      pushToast('info', `${bdayTitle}: ${bdayBody}`, 'birthday');
      if (canDispatchBrowser) {
        void dispatchBrowserNotification(bdayTitle, bdayBody, `stgeorge-bday-${todayIso}`, 'birthday');
      }
    }

    if (unsentVisitations.length > 0) {
      const firstVisit = unsentVisitations[0];
      const visitTitle =
        unsentVisitations.length === 1
          ? firstVisit.title
          : `تنبيهات افتقاد أسر كنيسة مارجرجس (${unsentVisitations.length})`;
      const visitBody =
        unsentVisitations.length === 1
          ? firstVisit.body
          : `لديك ${unsentVisitations.length} حالة افتقاد في الأسر المفعّلة — أبرزها: ${firstVisit.title}`;

      pushToast('info', `${visitTitle}: ${visitBody}`, 'visitation');
      if (canDispatchBrowser) {
        void dispatchBrowserNotification(visitTitle, visitBody, `stgeorge-visit-${todayIso}`, 'visitation');
      }
    }

    void playNotificationSound({
      variant: unsentBirthdays.length > 0 ? 'birthday' : 'default',
    });

    for (const item of unsent) {
      sent.add(item.id);
    }
    saveSentBrowserNotifIds(sent);
  }, [allActiveNotifications, readNotifIds, todayIso, pushToast]);

  const handleRequestBrowserPermission = useCallback(async () => {
    const perm = await requestBrowserNotificationPermission();
    setBrowserPermission(perm);
    if (perm === 'granted') {
      pushToast('success', 'تم تفعيل إشعارات الجهاز بنجاح! ستصلك التنبيهات على المتصفح والهاتف.');
    } else if (perm === 'denied') {
      pushToast('warning', 'تم حظر إشعارات المتصفح من إعدادات الجهاز؛ ستصلك الإشعارات دائماً داخل التطبيق.');
    } else {
      pushToast('info', 'الإشعارات مفعّلة داخل التطبيق عبر جرس التنبيهات.');
    }
  }, [pushToast]);

  const notifPrefsRef = useRef(notifPrefs);
  notifPrefsRef.current = notifPrefs;

  const handleUpdateFamilyNotificationSetting = useCallback(
    (familyId: string, familyName: string, patch: Partial<FamilyNotificationSetting>) => {
      const current = getFamilyNotificationSetting(notifPrefsRef.current, familyId);
      setNotifPrefs((prev) => {
        const latest = getFamilyNotificationSetting(prev, familyId);
        return { ...prev, [familyId]: { ...latest, ...patch } };
      });
      if (patch.enabled === true && !current.enabled) {
        if (getBrowserNotificationStatus() === 'default') {
          void requestBrowserNotificationPermission().then((perm) => setBrowserPermission(perm));
        }
        pushToast(
          'success',
          `تم تفعيل إشعارات «${familyName}»! ستصلك تنبيهات أعياد الميلاد والافتقاد تلقائياً.`
        );
      } else if (patch.enabled === false && current.enabled) {
        pushToast('info', `تم إيقاف إشعارات «${familyName}».`);
      }
    },
    [pushToast]
  );

  const handleToggleNotificationSound = useCallback(
    (enabled: boolean) => {
      setNotificationSoundEnabled(enabled);
      setSoundEnabled(enabled);
      if (enabled) {
        pushToast('success', 'تم تفعيل نغمة الإشعارات المميزة (5 ثوانٍ).');
      } else {
        pushToast('info', 'تم كتم نغمة الإشعارات.');
      }
    },
    [pushToast]
  );

  const handlePreviewNotificationSound = useCallback(() => {
    if (soundPlaying) {
      stopNotificationSound();
      return;
    }
    void playNotificationSound({ variant: 'default', force: true });
  }, [soundPlaying]);

  const handleSendTestNotification = useCallback(
    async (family?: FamilyConfig, kind: NotificationIconKind = 'visitation') => {
      const targetName = family ? family.name : 'أسر كنيسة مارجرجس';
      const isBirthday = kind === 'birthday';
      const title = isBirthday
        ? `إشعار تجريبي لعيد ميلاد — ${targetName}`
        : `إشعار تجريبي للافتقاد — ${targetName}`;
      const body = isBirthday
        ? `إشعارات أعياد الميلاد والنغمة المميزة تعمل بنجاح 100% في ${targetName}!`
        : `إشعارات الافتقاد والنغمة المميزة تعمل بنجاح 100% في ${targetName}!`;
      pushToast('success', `${title}: ${body}`, kind);
      void playNotificationSound({ variant: isBirthday ? 'birthday' : 'default', force: true });

      let perm = getBrowserNotificationStatus();
      if (perm === 'default') {
        perm = await requestBrowserNotificationPermission();
        setBrowserPermission(perm);
      }
      if (perm === 'granted') {
        await dispatchBrowserNotification(title, body, `stgeorge-test-${kind}-${Date.now()}`, kind);
      }
    },
    [pushToast]
  );

  const handleMarkNotifRead = useCallback((id: string) => {
    setReadNotifIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const handleMarkAllNotifRead = useCallback((ids: string[]) => {
    setReadNotifIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
  }, []);

  const shareLinkUrl = useMemo(() => {
    if (!shareLinkFamily) return '';
    return buildFamilySubLink(
      shareLinkFamily.id,
      window.location.href,
      syncConfig.scriptUrl,
      DEFAULT_GOOGLE_SCRIPT_URL
    );
  }, [shareLinkFamily, syncConfig.scriptUrl]);

  return (
    <>
      {selectedFamily ? (
        <FamilyWorkspace
          family={selectedFamily}
          familyMembers={selectedFamilyMembers}
          familyLogs={selectedFamilyLogs}
          grandTotalMembers={db.members.length}
          todayIso={todayIso}
          activeDate={activeDate}
          onActiveDateChange={setActiveDate}
          fontSize={fontSize}
          onFontSizeChange={setFontSize}
          syncStatus={syncStatus}
          onBackHome={() => {
            if (!isSubLinkMode) setSelectedFamilyId(null);
          }}
          onRefresh={() => syncFromCloud(true)}
          onCustomizeFamily={(fam) => setCustomizeModal({ open: true, family: fam })}
          onOpenAddMember={() => setAddMemberOpen(true)}
          onUpdateMember={handleUpdateMember}
          onRequestDeleteMember={handleRequestDeleteMember}
          onToggleLog={handleToggleLog}
          onToggleVisited={handleToggleVisited}
          onUpdateVisitationNote={handleUpdateVisitationNote}
          onDeleteLog={handleDeleteLog}
          onImportExcelFile={handleImportExcelFile}
          onExportRosterExcel={() =>
            exportFamilyRosterExcel(selectedFamily, selectedFamilyMembers, selectedFamilyLogs, activeDate)
          }
          onExportJson={() => exportDatabaseJson(db, `نسخة_${selectedFamily.name}`)}
          onRestoreJsonFile={handleRestoreJsonFile}
          highlightedMemberId={highlightedMemberId}
          onHighlightMember={highlightMember}
          notificationSetting={getFamilyNotificationSetting(notifPrefs, selectedFamily.id)}
          familyAlerts={selectedFamilyAlerts}
          readNotifIds={readNotifIds}
          browserPermission={browserPermission}
          onUpdateNotificationSetting={(patch) =>
            handleUpdateFamilyNotificationSetting(selectedFamily.id, selectedFamily.name, patch)
          }
          onRequestBrowserPermission={handleRequestBrowserPermission}
          onSendTestNotification={(kind) => handleSendTestNotification(selectedFamily, kind)}
          onMarkNotifRead={handleMarkNotifRead}
          onMarkAllNotifRead={handleMarkAllNotifRead}
          soundEnabled={soundEnabled}
          soundPlaying={soundPlaying}
          onToggleSound={handleToggleNotificationSound}
          onPreviewSound={handlePreviewNotificationSound}
          onNotifySuccess={(msg) => pushToast('success', msg)}
          onNotifyError={(msg) => pushToast('error', msg)}
          churchTodayBirthdaysCount={todayChurchBirthdayAlerts.length}
          onOpenChurchBirthdays={() => setChurchBirthdaysOpen(true)}
          isSubLinkMode={isSubLinkMode}
          onOpenShareLink={() => setShareLinkFamily(selectedFamily)}
        />
      ) : isSubLinkMode ? (
        <div
          dir="rtl"
          className="min-h-screen bg-[#FDFBF7] flex items-center justify-center p-6 text-center"
        >
          <div className="max-w-md w-full rounded-3xl bg-white border border-stone-200 shadow-lg p-7 space-y-4">
            <div className="text-lg font-extrabold text-stone-900">
              {syncStatus === 'syncing'
                ? 'جاري تحميل بيانات الأسرة من السحابة...'
                : `تعذر العثور على الأسرة المطلوبة (${subLinkFamilyId || ''})`}
            </div>
            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
              {syncStatus === 'syncing'
                ? 'يتم الآن جلب أحدث البيانات الخاصة بهذه الأسرة ومزامنتها تلقائياً.'
                : 'تأكد من صحة الرابط أو اضغط تحديث لجلب أحدث الأسر المضافة من Google Sheets.'}
            </p>
            <button
              type="button"
              onClick={() => syncFromCloud(true)}
              className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs sm:text-sm font-bold transition-colors"
            >
              تحديث البيانات الآن
            </button>
          </div>
        </div>
      ) : (
        <HomeDashboard
          families={db.families}
          members={db.members}
          logs={db.logs}
          todayIso={todayIso}
          isCloudConnected={Boolean(syncConfig.scriptUrl)}
          isSyncing={syncStatus === 'syncing'}
          fontSize={fontSize}
          onFontSizeChange={setFontSize}
          onRefresh={() => syncFromCloud(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onSelectFamily={(id) => {
            setSelectedFamilyId(id);
            window.scrollTo({ top: 0, behavior: 'instant' });
          }}
          onCustomizeFamily={(fam) => setCustomizeModal({ open: true, family: fam })}
          onShareFamilyLink={(fam) => setShareLinkFamily(fam)}
          onAddFamily={() => setCustomizeModal({ open: true, family: null })}
          notifPrefs={notifPrefs}
          unreadNotificationsCount={unreadNotificationsCount}
          enabledNotifFamiliesCount={enabledNotifFamiliesCount}
          onOpenNotificationCenter={() => setNotifCenterOpen(true)}
          onOpenChurchBirthdays={() => setChurchBirthdaysOpen(true)}
        />
      )}

      {/* Modals */}
      <ChurchBirthdaysModal
        open={churchBirthdaysOpen}
        families={db.families}
        members={db.members}
        todayIso={todayIso}
        onOpenFamily={(id) => {
          if (!isSubLinkMode) {
            setSelectedFamilyId(id);
            window.scrollTo({ top: 0, behavior: 'instant' });
          }
        }}
        onClose={() => setChurchBirthdaysOpen(false)}
      />

      <NotificationCenterModal
        open={notifCenterOpen}
        families={db.families}
        prefs={notifPrefs}
        alerts={allActiveNotifications}
        readIds={readNotifIds}
        browserPermission={browserPermission}
        soundEnabled={soundEnabled}
        soundPlaying={soundPlaying}
        onToggleSound={handleToggleNotificationSound}
        onPreviewSound={handlePreviewNotificationSound}
        onRequestBrowserPermission={handleRequestBrowserPermission}
        onSendTestNotification={(kind) => handleSendTestNotification(undefined, kind)}
        onMarkRead={handleMarkNotifRead}
        onMarkAllRead={handleMarkAllNotifRead}
        onOpenFamily={(id) => {
          if (!isSubLinkMode) {
            setSelectedFamilyId(id);
            window.scrollTo({ top: 0, behavior: 'instant' });
          }
        }}
        onClose={() => setNotifCenterOpen(false)}
      />

      {selectedFamily && (
        <AddMemberModal
          open={addMemberOpen}
          family={selectedFamily}
          activeDate={activeDate}
          onClose={() => setAddMemberOpen(false)}
          onSubmit={handleAddMember}
        />
      )}

      <FamilyCustomizeModal
        open={customizeModal.open}
        family={customizeModal.family}
        onClose={() => setCustomizeModal({ open: false, family: null })}
        onSave={handleSaveFamilyCustomization}
        onDeleteFamily={isSubLinkMode ? undefined : handleDeleteFamily}
      />

      <FamilyShareLinkModal
        open={shareLinkFamily !== null}
        family={shareLinkFamily}
        subLinkUrl={shareLinkUrl}
        isSubLinkMode={isSubLinkMode}
        isCloudConnected={Boolean(syncConfig.scriptUrl)}
        onClose={() => setShareLinkFamily(null)}
      />

      <GoogleSheetsModal
        open={settingsOpen}
        currentUrl={syncConfig.scriptUrl}
        lastSyncedAt={syncConfig.lastSyncedAt}
        onClose={() => setSettingsOpen(false)}
        onSaveUrl={handleConnectSheets}
        onDisconnect={handleDisconnectSheets}
      />

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
