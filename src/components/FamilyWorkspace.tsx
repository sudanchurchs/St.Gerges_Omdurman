import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellRing,
  CalendarDays,
  Check,
  Database,
  FileText,
  HeartHandshake,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Table2,
  UserCheck,
  Cake,
  X,
} from 'lucide-react';
import type {
  AppNotificationItem,
  AttendanceLog,
  FamilyConfig,
  FamilyNotificationSetting,
  FontSizeScale,
  Member,
  SpiritualKey,
  SyncStatus,
  WorkspaceTab,
} from '../types';
import { normalizeArabic } from '../utils/arabic';
import { computeBirthdays, hasLogOnDate } from '../utils/attendanceLogic';
import type { BrowserNotifPermissionState } from '../utils/notifications';
import { FAMILY_THEMES } from '../utils/themes';
import { ArabicCalendar } from './ArabicCalendar';
import { AttendanceSheetTab } from './AttendanceSheetTab';
import { BirthdaysTab } from './BirthdaysTab';
import { FamilyNotificationsModal } from './FamilyNotificationsModal';
import { LogsDatabaseTab } from './LogsDatabaseTab';
import { MainRosterTab } from './MainRosterTab';
import { PatronVisual } from './PatronVisual';
import { PdfExportModal } from './PdfExportModal';
import { VisitationTab } from './VisitationTab';

interface Props {
  family: FamilyConfig;
  familyMembers: Member[];
  familyLogs: AttendanceLog[];
  grandTotalMembers: number;
  todayIso: string;
  activeDate: string;
  onActiveDateChange: (iso: string) => void;
  fontSize: FontSizeScale;
  onFontSizeChange: (scale: FontSizeScale) => void;
  syncStatus: SyncStatus;
  onBackHome: () => void;
  onRefresh: () => void;
  onCustomizeFamily: (family: FamilyConfig) => void;
  onOpenAddMember: () => void;
  onUpdateMember: (memberId: string, patch: Partial<Member>) => void;
  onRequestDeleteMember: (member: Member) => void;
  onToggleLog: (memberId: string, type: 'attendance' | SpiritualKey, dateIso: string) => void;
  onToggleVisited: (member: Member, currentlyVisited: boolean) => void;
  onUpdateVisitationNote: (memberId: string, note: string) => void;
  onDeleteLog: (log: AttendanceLog) => void;
  onImportExcelFile: (file: File) => void;
  onExportRosterExcel: () => void;
  onExportJson: () => void;
  onRestoreJsonFile: (file: File) => void;
  highlightedMemberId: string | null;
  onHighlightMember: (memberId: string) => void;
  notificationSetting: FamilyNotificationSetting;
  familyAlerts: AppNotificationItem[];
  readNotifIds: Set<string>;
  browserPermission: BrowserNotifPermissionState;
  onUpdateNotificationSetting: (patch: Partial<FamilyNotificationSetting>) => void;
  onRequestBrowserPermission: () => void;
  onSendTestNotification: (kind?: 'visitation' | 'birthday') => void;
  onMarkNotifRead: (id: string) => void;
  onMarkAllNotifRead: (ids: string[]) => void;
  soundEnabled: boolean;
  soundPlaying: boolean;
  onToggleSound: (enabled: boolean) => void;
  onPreviewSound: () => void;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
  churchTodayBirthdaysCount: number;
  onOpenChurchBirthdays: () => void;
  isSubLinkMode: boolean;
  onOpenShareLink: () => void;
}

export const FamilyWorkspace: React.FC<Props> = ({
  family,
  familyMembers,
  familyLogs,
  grandTotalMembers,
  todayIso,
  activeDate,
  onActiveDateChange,
  fontSize,
  onFontSizeChange,
  syncStatus,
  onBackHome,
  onRefresh,
  onCustomizeFamily,
  onOpenAddMember,
  onUpdateMember,
  onRequestDeleteMember,
  onToggleLog,
  onToggleVisited,
  onUpdateVisitationNote,
  onDeleteLog,
  onImportExcelFile,
  onExportRosterExcel,
  onExportJson,
  onRestoreJsonFile,
  highlightedMemberId,
  onHighlightMember,
  notificationSetting,
  familyAlerts,
  readNotifIds,
  browserPermission,
  onUpdateNotificationSetting,
  onRequestBrowserPermission,
  onSendTestNotification,
  onMarkNotifRead,
  onMarkAllNotifRead,
  soundEnabled,
  soundPlaying,
  onToggleSound,
  onPreviewSound,
  onNotifySuccess,
  onNotifyError,
  churchTodayBirthdaysCount,
  onOpenChurchBirthdays,
  isSubLinkMode,
  onOpenShareLink,
}) => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('roster');
  const [byDateSelection, setByDateSelection] = useState<string>(activeDate);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const unreadAlertsCount = useMemo(
    () => familyAlerts.filter((a) => !readNotifIds.has(a.id)).length,
    [familyAlerts, readNotifIds]
  );

  const palette = FAMILY_THEMES[family.theme] ?? FAMILY_THEMES.indigo;

  useEffect(() => {
    setByDateSelection(activeDate);
  }, [activeDate]);

  useEffect(() => {
    if (!searchOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [searchOpen]);

  const recordedDates = useMemo(() => {
    const set = new Set<string>();
    for (const l of familyLogs) {
      if (l.type === 'attendance') set.add(l.date);
    }
    return set;
  }, [familyLogs]);

  const todayPresentCount = useMemo(() => {
    const ids = new Set<string>();
    for (const l of familyLogs) {
      if (l.type === 'attendance' && l.date === todayIso) ids.add(l.memberId);
    }
    return familyMembers.filter((m) => ids.has(m.id)).length;
  }, [familyLogs, familyMembers, todayIso]);

  const todayBirthdaysCount = useMemo(() => {
    return computeBirthdays(familyMembers, todayIso).filter((b) => b.daysUntil === 0).length;
  }, [familyMembers, todayIso]);

  // Smart Arabic Autocomplete search
  const searchMatches = useMemo(() => {
    const norm = normalizeArabic(searchQuery);
    if (!norm) return [];
    return familyMembers
      .filter((m) => {
        const hay = normalizeArabic(`${m.name} ${m.phone} ${m.notes} ${m.address}`);
        return hay.includes(norm);
      })
      .slice(0, 10);
  }, [searchQuery, familyMembers]);

  const jumpToMember = (memberId: string) => {
    setActiveTab('roster');
    setSearchOpen(false);
    setSearchQuery('');
    onHighlightMember(memberId);
    setTimeout(() => {
      const el = document.getElementById(`member-row-${memberId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const tabs: Array<{
    id: WorkspaceTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
    badgeTone?: 'celebration' | 'default';
  }> = [
    { id: 'roster', label: 'السجل الرئيسي', icon: Table2 },
    { id: 'visitation', label: 'الافتقاد والمتابعة', icon: HeartHandshake },
    {
      id: 'birthdays',
      label: 'أعياد الميلاد',
      icon: Cake,
      badge: todayBirthdaysCount,
      badgeTone: todayBirthdaysCount > 0 ? 'celebration' : 'default',
    },
    {
      id: 'today',
      label: 'حضور اليوم',
      icon: UserCheck,
      badge: todayPresentCount,
    },
    { id: 'by-date', label: 'الحضور بالتاريخ', icon: CalendarDays },
    { id: 'logs', label: 'بيانات سجل الحضور', icon: Database },
  ];

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-stone-900 pb-14">
      {/* Colored Family Header */}
      <header className={`${palette.headerBg} text-white shadow-sm no-print`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            {/* Back (hidden in dedicated family Sub-Link) + Patron Cutout + Family Title */}
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              {!isSubLinkMode && (
                <button
                  type="button"
                  onClick={onBackHome}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>القائمة الرئيسية</span>
                </button>
              )}

              {family.patronImage && (
                <div className="w-12 sm:w-14 h-14 sm:h-16 shrink-0 flex items-end justify-center">
                  <PatronVisual
                    src={family.patronImage}
                    alt={family.patronName || family.name}
                    transform={family.patronTransform}
                    heightClass="h-full w-full"
                  />
                </div>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-extrabold truncate">{family.name}</h1>
                  <button
                    type="button"
                    onClick={() => onCustomizeFamily(family)}
                    aria-label="تخصيص اسم الأسرة والشفيع"
                    title="تعديل اسم الأسرة وصورة الشفيع"
                    className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors shrink-0"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-white/80 truncate">
                  {family.stageLabel}
                  {family.patronName ? ` · شفيع الفصل: ${family.patronName}` : ''}
                </p>
              </div>
            </div>

            {/* Live Counters + Save Status + Font Size + Refresh */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-3 bg-white/10 border border-white/15 rounded-xl px-3.5 py-2 text-xs tabular-nums">
                <div>
                  <span className="text-white/75">مخدومو الأسرة: </span>
                  <strong className="font-extrabold">{familyMembers.length}</strong>
                </div>
                <span aria-hidden="true" className="text-white/30">|</span>
                <div>
                  <span className="text-white/75">الإجمالي الكلي: </span>
                  <strong className="font-extrabold">{grandTotalMembers}</strong>
                </div>
                <span aria-hidden="true" className="text-white/30">|</span>
                <div>
                  <span className="text-white/75">حضور اليوم: </span>
                  <strong className="font-extrabold text-emerald-300">{todayPresentCount}</strong>
                </div>
              </div>

              {/* Save status */}
              <div className="text-xs font-bold text-white/90 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/15 whitespace-nowrap">
                {syncStatus === 'saving' || syncStatus === 'syncing' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>جاري الحفظ...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                    <span>تم الحفظ ✓</span>
                  </>
                )}
              </div>

              {/* Font Size Control */}
              <div
                role="group"
                aria-label="حجم الخط"
                className="inline-flex items-center rounded-xl bg-white/10 border border-white/15 p-0.5"
              >
                {(['sm', 'md', 'lg'] as FontSizeScale[]).map((size) => {
                  const label = size === 'sm' ? 'A-' : size === 'md' ? 'A' : 'A+';
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => onFontSizeChange(size)}
                      aria-pressed={fontSize === size}
                      className={`px-2 py-1 rounded-lg text-xs font-bold transition-colors ${
                        fontSize === size
                          ? 'bg-white text-stone-900'
                          : 'text-white/85 hover:bg-white/15'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setPdfModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-stone-900 hover:bg-amber-50 text-xs font-extrabold transition-colors whitespace-nowrap shadow-xs"
              >
                <FileText className="w-3.5 h-3.5 text-rose-700" />
                <span>تصدير PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setNotifModalOpen(true)}
                className={`relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap ${
                  notificationSetting.enabled
                    ? 'bg-emerald-500/25 border border-emerald-300/50 text-white hover:bg-emerald-500/35'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                {notificationSetting.enabled ? (
                  <BellRing className="w-3.5 h-3.5 text-emerald-200" />
                ) : (
                  <Bell className="w-3.5 h-3.5" />
                )}
                <span>{notificationSetting.enabled ? 'الإشعارات مفعّلة' : 'إشعارات الأسرة'}</span>
                {notificationSetting.enabled && unreadAlertsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-stone-950 text-[10px] font-black tabular-nums leading-none">
                    {unreadAlertsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenShareLink}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold transition-colors whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>رابط الأسرة</span>
              </button>

              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Search + Active Date Control Bar + 6 Navigation Tabs */}
      <div className="bg-white border-b border-stone-200 sticky top-0 z-20 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 space-y-3">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Smart Arabic Autocomplete Search */}
            <div ref={searchRef} className="relative flex-1 max-w-xl">
              <Search className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                aria-label="بحث ذكي عن مخدوم بالاسم أو رقم التليفون أو الملاحظات"
                placeholder="بحث ذكي بالاسم أو رقم التليفون أو الملاحظات..."
                className="w-full pr-10 pl-9 py-2.5 rounded-xl border border-stone-200 bg-stone-50/70 focus:bg-white focus:border-amber-500 focus:outline-none text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-stone-400 hover:text-stone-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {searchOpen && searchQuery.trim().length > 0 && (
                <div className="absolute top-full right-0 left-0 mt-1.5 z-40 bg-white border border-stone-200 rounded-2xl shadow-xl overflow-hidden max-h-72 overflow-y-auto">
                  {searchMatches.length === 0 ? (
                    <div className="p-4 text-center text-xs text-stone-500">
                      لا توجد نتائج مطابقة لـ «{searchQuery}»
                    </div>
                  ) : (
                    searchMatches.map((m) => {
                      const present = hasLogOnDate(familyLogs, m.id, 'attendance', activeDate);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => jumpToMember(m.id)}
                          className="w-full px-4 py-2.5 text-right hover:bg-amber-50/60 flex items-center justify-between gap-3 border-b last:border-b-0 border-stone-100 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-stone-900 truncate">{m.name}</div>
                            <div className="text-xs text-stone-500 truncate">
                              {m.phone || 'بدون رقم'}
                              {m.address ? ` · ${m.address}` : ''}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-bold whitespace-nowrap ${
                              present ? 'text-emerald-700' : 'text-stone-400'
                            }`}
                          >
                            {present ? 'حاضر ✓' : 'غير مسجل'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Active Date Arabic Calendar */}
            <ArabicCalendar
              activeDate={activeDate}
              onSelectDate={onActiveDateChange}
              recordedDates={recordedDates}
            />
          </div>

          {/* 6 Workspace Tabs */}
          <nav
            role="tablist"
            aria-label="أقسام مساحة عمل الأسرة"
            className="flex items-center gap-1 overflow-x-auto pb-0.5"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? `${palette.buttonBg} text-white`
                      : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  {typeof tab.badge === 'number' && (
                    <span
                      className={`text-[11px] font-extrabold tabular-nums px-1.5 py-0.5 rounded-md ${
                        tab.badgeTone === 'celebration'
                          ? active
                            ? 'bg-amber-300 text-stone-950'
                            : 'bg-rose-600 text-white'
                          : active
                            ? 'bg-white/20 text-white'
                            : 'bg-stone-200/80 text-stone-800'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Active Tab Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-5">
        {activeTab === 'roster' && (
          <MainRosterTab
            family={family}
            members={familyMembers}
            logs={familyLogs}
            activeDate={activeDate}
            highlightedMemberId={highlightedMemberId}
            onAddMemberClick={onOpenAddMember}
            onUpdateMember={onUpdateMember}
            onRequestDeleteMember={onRequestDeleteMember}
            onToggleLog={(memberId, type) => onToggleLog(memberId, type, activeDate)}
            onImportExcelFile={onImportExcelFile}
            onExportExcel={onExportRosterExcel}
            onExportJson={onExportJson}
            onOpenPdfExport={() => setPdfModalOpen(true)}
          />
        )}

        {activeTab === 'visitation' && (
          <VisitationTab
            family={family}
            members={familyMembers}
            logs={familyLogs}
            activeDate={activeDate}
            onToggleVisited={onToggleVisited}
            onUpdateVisitationNote={onUpdateVisitationNote}
          />
        )}

        {activeTab === 'birthdays' && (
          <BirthdaysTab
            family={family}
            members={familyMembers}
            todayIso={todayIso}
            churchTodayBirthdaysCount={churchTodayBirthdaysCount}
            onOpenChurchBirthdays={isSubLinkMode ? undefined : onOpenChurchBirthdays}
          />
        )}

        {activeTab === 'today' && (
          <AttendanceSheetTab
            family={family}
            members={familyMembers}
            logs={familyLogs}
            targetDate={todayIso}
            allowDatePicking={false}
            recordedDates={recordedDates}
          />
        )}

        {activeTab === 'by-date' && (
          <AttendanceSheetTab
            family={family}
            members={familyMembers}
            logs={familyLogs}
            targetDate={byDateSelection}
            allowDatePicking={true}
            recordedDates={recordedDates}
            onSelectDate={setByDateSelection}
          />
        )}

        {activeTab === 'logs' && (
          <LogsDatabaseTab
            family={family}
            members={familyMembers}
            logs={familyLogs}
            onDeleteLog={onDeleteLog}
            onExportJson={onExportJson}
            onRestoreJsonFile={onRestoreJsonFile}
            onImportExcelFile={onImportExcelFile}
          />
        )}
      </main>

      <PdfExportModal
        open={pdfModalOpen}
        family={family}
        members={familyMembers}
        logs={familyLogs}
        activeDate={activeDate}
        todayIso={todayIso}
        onClose={() => setPdfModalOpen(false)}
        onSuccess={onNotifySuccess}
        onError={onNotifyError}
      />

      <FamilyNotificationsModal
        open={notifModalOpen}
        family={family}
        setting={notificationSetting}
        alerts={familyAlerts}
        readIds={readNotifIds}
        browserPermission={browserPermission}
        soundEnabled={soundEnabled}
        soundPlaying={soundPlaying}
        onToggleSound={onToggleSound}
        onPreviewSound={onPreviewSound}
        onUpdateSetting={onUpdateNotificationSetting}
        onRequestBrowserPermission={onRequestBrowserPermission}
        onSendTestNotification={onSendTestNotification}
        onMarkRead={onMarkNotifRead}
        onMarkAllRead={onMarkAllNotifRead}
        onClose={() => setNotifModalOpen(false)}
      />
    </div>
  );
};
