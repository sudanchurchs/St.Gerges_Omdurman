import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Cake,
  Cloud,
  CloudOff,
  Link2,
  Plus,
  RefreshCw,
  Settings,
  SlidersHorizontal,
  Users,
  UserCheck,
} from 'lucide-react';
import type {
  AttendanceLog,
  FamilyConfig,
  FontSizeScale,
  Member,
  MinistryStage,
  NotificationPreferencesMap,
} from '../types';
import { formatArabicDateFull } from '../utils/arabic';
import { computeBirthdays } from '../utils/attendanceLogic';
import { getFamilyNotificationSetting } from '../utils/notifications';
import { FAMILY_THEMES, STAGE_LABELS } from '../utils/themes';
import { CHURCH_PATRON_IMAGE } from '../data/initialFamilies';
import { PatronVisual } from './PatronVisual';

interface Props {
  families: FamilyConfig[];
  members: Member[];
  logs: AttendanceLog[];
  todayIso: string;
  isCloudConnected: boolean;
  isSyncing: boolean;
  fontSize: FontSizeScale;
  onFontSizeChange: (scale: FontSizeScale) => void;
  onRefresh: () => void;
  onOpenSettings: () => void;
  onSelectFamily: (familyId: string) => void;
  onCustomizeFamily: (family: FamilyConfig) => void;
  onShareFamilyLink: (family: FamilyConfig) => void;
  onAddFamily: () => void;
  notifPrefs: NotificationPreferencesMap;
  unreadNotificationsCount: number;
  enabledNotifFamiliesCount: number;
  onOpenNotificationCenter: () => void;
  onOpenChurchBirthdays: () => void;
}

export const HomeDashboard: React.FC<Props> = ({
  families,
  members,
  logs,
  todayIso,
  isCloudConnected,
  isSyncing,
  fontSize,
  onFontSizeChange,
  onRefresh,
  onOpenSettings,
  onSelectFamily,
  onCustomizeFamily,
  onShareFamilyLink,
  onAddFamily,
  notifPrefs,
  unreadNotificationsCount,
  enabledNotifFamiliesCount,
  onOpenNotificationCenter,
  onOpenChurchBirthdays,
}) => {
  const [stageFilter, setStageFilter] = useState<'all' | MinistryStage>('all');

  const stats = useMemo(() => {
    const todayMemberIds = new Set<string>();
    const perFamilyMembers = new Map<string, number>();
    const perFamilyToday = new Map<string, Set<string>>();
    const perFamilyDates = new Map<string, Set<string>>();

    for (const m of members) {
      perFamilyMembers.set(m.familyId, (perFamilyMembers.get(m.familyId) ?? 0) + 1);
    }

    for (const log of logs) {
      if (log.type !== 'attendance') continue;
      let dates = perFamilyDates.get(log.familyId);
      if (!dates) {
        dates = new Set();
        perFamilyDates.set(log.familyId, dates);
      }
      dates.add(log.date);

      if (log.date === todayIso) {
        todayMemberIds.add(log.memberId);
        let fToday = perFamilyToday.get(log.familyId);
        if (!fToday) {
          fToday = new Set();
          perFamilyToday.set(log.familyId, fToday);
        }
        fToday.add(log.memberId);
      }
    }

    const todayBirthdaysAll = computeBirthdays(members, todayIso).filter((b) => b.daysUntil === 0);
    const perFamilyTodayBirthdays = new Map<string, number>();
    for (const b of todayBirthdaysAll) {
      perFamilyTodayBirthdays.set(
        b.member.familyId,
        (perFamilyTodayBirthdays.get(b.member.familyId) ?? 0) + 1
      );
    }

    return {
      totalMembers: members.length,
      todayAttendance: todayMemberIds.size,
      todayBirthdaysTotal: todayBirthdaysAll.length,
      perFamilyMembers,
      perFamilyToday,
      perFamilyDates,
      perFamilyTodayBirthdays,
    };
  }, [members, logs, todayIso]);

  const sortedFamilies = useMemo(
    () => [...families].sort((a, b) => a.order - b.order),
    [families]
  );

  const visibleFamilies = useMemo(() => {
    if (stageFilter === 'all') return sortedFamilies;
    return sortedFamilies.filter((f) => f.stageGroup === stageFilter);
  }, [sortedFamilies, stageFilter]);

  const stageCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: families.length,
      elementary: 0,
      youth_school: 0,
      university_meetings: 0,
    };
    for (const f of families) {
      counts[f.stageGroup] = (counts[f.stageGroup] ?? 0) + 1;
    }
    return counts;
  }, [families]);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#FDFBF7] text-stone-900 pb-16">
      {/* Sticky Top Control Bar */}
      <header className="sticky top-0 z-30 bg-[#FDFBF7]/95 backdrop-blur border-b border-stone-200/80 no-print">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 lg:gap-3">
          {/* Cloud status + Clean Arabic Today Date */}
          <div className="flex items-center justify-between lg:justify-start gap-2 w-full lg:w-auto min-w-0">
            <button
              type="button"
              onClick={onOpenSettings}
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl border text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                isCloudConnected
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100'
                  : 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'
              }`}
            >
              {isCloudConnected ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="hidden sm:inline">متصل بـ Google Sheets 🟢</span>
                  <span className="sm:hidden">متصل بالسحابة 🟢</span>
                </>
              ) : (
                <>
                  <CloudOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>وضع محلي 🟡</span>
                </>
              )}
            </button>

            <span className="text-xs sm:text-sm font-bold text-stone-700 tabular-nums truncate">
              {formatArabicDateFull(todayIso)}
            </span>
          </div>

          {/* Action Controls: Balanced 2-Row Grid on Mobile, Sleek Single Row on Desktop */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap lg:flex-nowrap items-stretch sm:items-center sm:justify-end gap-2 w-full lg:w-auto min-w-0">
            {/* Primary Alerts: Birthdays + Notifications */}
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:order-2">
              <button
                type="button"
                onClick={onOpenChurchBirthdays}
                aria-label={`أعياد الميلاد اليوم في كل الأسر (${stats.todayBirthdaysTotal})`}
                className={`relative inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors whitespace-nowrap ${
                  stats.todayBirthdaysTotal > 0
                    ? 'border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <Cake
                  className={`w-3.5 h-3.5 shrink-0 ${
                    stats.todayBirthdaysTotal > 0 ? 'text-rose-600' : 'text-amber-700'
                  }`}
                />
                <span>أعياد الميلاد</span>
                <span
                  data-testid="home-today-birthdays-count"
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums leading-none ${
                    stats.todayBirthdaysTotal > 0
                      ? 'bg-rose-600 text-white'
                      : 'bg-stone-200 text-stone-700'
                  }`}
                >
                  {stats.todayBirthdaysTotal}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenNotificationCenter}
                aria-label="مركز إشعارات الأسر"
                className={`relative inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors whitespace-nowrap ${
                  enabledNotifFamiliesCount > 0 || unreadNotificationsCount > 0
                    ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                {enabledNotifFamiliesCount > 0 || unreadNotificationsCount > 0 ? (
                  <BellRing className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                ) : (
                  <Bell className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                )}
                <span>الإشعارات</span>
                {unreadNotificationsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black tabular-nums leading-none">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>
            </div>

            {/* Utility Controls: Font Size + Refresh + Settings */}
            <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 sm:contents">
              <div
                role="group"
                aria-label="التحكم في حجم الخط"
                className="inline-flex items-center rounded-xl border border-stone-200 bg-white p-0.5 shrink-0 sm:order-1"
              >
                {(['sm', 'md', 'lg'] as FontSizeScale[]).map((size) => {
                  const label = size === 'sm' ? 'A-' : size === 'md' ? 'A' : 'A+';
                  const active = fontSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => onFontSizeChange(size)}
                      aria-pressed={active}
                      className={`px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                        active ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onRefresh}
                disabled={isSyncing}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-60 sm:order-3"
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-stone-900 text-white hover:bg-stone-800 text-xs font-bold transition-colors whitespace-nowrap sm:order-4"
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">إعدادات Google Sheets</span>
                <span className="sm:hidden">الإعدادات</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 space-y-6 sm:space-y-8">
        {/* Architectural Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-[#2A1B12] via-[#432316] to-[#6B2D1B] text-white border border-amber-900/20 px-4 sm:px-10 py-6 sm:py-8">
          <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-5 sm:gap-6">
            <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 text-center sm:text-right">
              <div className="w-28 h-28 sm:w-44 sm:h-44 shrink-0 flex items-center justify-center">
                <PatronVisual
                  src={CHURCH_PATRON_IMAGE}
                  alt="الشهيد العظيم مارجرجس الروماني"
                  heightClass="h-full w-full"
                  transform={{ scale: 1, offsetX: 0, offsetY: 0, dropShadow: true, removeWhiteBg: false }}
                />
              </div>
              <div className="space-y-1.5 sm:space-y-2 max-w-2xl">
                <p className="text-amber-200/95 text-xs sm:text-sm font-semibold tracking-wide">
                  نظام الحضور والمتابعة الروحية والافتقاد
                </p>
                <h1 className="text-xl sm:text-3xl lg:text-4xl font-extrabold leading-snug text-balance">
                  أسر كنيسة الشهيد العظيم مارجرجس بأمدرمان - السودان
                </h1>
              </div>
            </div>

            {/* Live KPI Pair */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 w-full lg:w-auto lg:min-w-[300px] shrink-0">
              <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-3 sm:px-5 py-3.5 sm:py-4 text-center">
                <div className="flex items-center justify-center gap-1.5 text-amber-200 text-xs font-semibold">
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>إجمالي المخدومين</span>
                </div>
                <div className="mt-1.5 text-2xl sm:text-3xl font-extrabold tabular-nums text-white">
                  {stats.totalMembers}
                </div>
              </div>

              <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-3 sm:px-5 py-3.5 sm:py-4 text-center">
                <div className="flex items-center justify-center gap-1.5 text-emerald-200 text-xs font-semibold">
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>حضور اليوم</span>
                </div>
                <div className="mt-1.5 text-2xl sm:text-3xl font-extrabold tabular-nums text-white">
                  {stats.todayAttendance}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Stage Filter & Add Family Toolbar */}
        <section className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="تصفية الأسر حسب المرحلة"
            className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 bg-stone-100/90 p-1 rounded-2xl border border-stone-200/70"
          >
            {(['all', 'elementary', 'youth_school', 'university_meetings'] as const).map((stage) => {
              const active = stageFilter === stage;
              return (
                <button
                  key={stage}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStageFilter(stage)}
                  className={`px-2.5 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors text-center truncate ${
                    active
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <span>{STAGE_LABELS[stage]}</span>
                  <span className="mr-1 text-stone-400 tabular-nums">({stageCounts[stage] ?? 0})</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onAddFamily}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 hover:border-stone-400 text-sm font-bold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة أسرة جديدة</span>
          </button>
        </section>

        {/* Responsive Architectural Grid for all Families */}
        <section
          aria-label="قائمة أسر الكنيسة"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5"
        >
          {visibleFamilies.map((family) => {
            const palette = FAMILY_THEMES[family.theme] ?? FAMILY_THEMES.indigo;
            const memberCount = stats.perFamilyMembers.get(family.id) ?? 0;
            const todayCount = stats.perFamilyToday.get(family.id)?.size ?? 0;
            const recordedDays = stats.perFamilyDates.get(family.id)?.size ?? 0;
            const attendanceRate =
              memberCount > 0 ? Math.round((todayCount / memberCount) * 100) : 0;

            return (
              <article
                key={family.id}
                className={`group relative bg-white rounded-2xl border ${palette.cardBorder} overflow-hidden flex flex-col justify-between transition-all duration-150 hover:shadow-md min-w-0`}
              >
                {/* Top Colored Header Strip */}
                <div className={`h-1.5 w-full bg-gradient-to-l ${palette.cardAccentBg}`} />

                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4 min-w-0">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <h2 className="text-base sm:text-lg font-extrabold text-stone-900 leading-snug">
                        {family.name}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500 font-medium">
                        <span>{family.stageLabel}</span>
                        {family.patronName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={`font-bold ${palette.badgeText}`}>
                              شفيع الفصل: {family.patronName}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onShareFamilyLink(family)}
                        aria-label={`الرابط الخاص لـ ${family.name}`}
                        title="نسخ ومشاركة الرابط الخاص للأسرة"
                        className="p-2 rounded-xl border border-stone-200 text-stone-500 hover:text-amber-800 hover:bg-amber-50 hover:border-amber-200 transition-colors shrink-0"
                      >
                        <Link2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onCustomizeFamily(family)}
                        aria-label={`تخصيص ${family.name}`}
                        title="تعديل الاسم والشفيع والصورة"
                        className="p-2 rounded-xl border border-stone-200 text-stone-500 hover:text-stone-900 hover:bg-stone-50 transition-colors shrink-0"
                      >
                        <SlidersHorizontal className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Visual Cutout + Live Stats */}
                  <div className="flex items-end justify-between gap-3 sm:gap-4 pt-1 min-w-0">
                    <div className="grid grid-cols-2 gap-2 sm:gap-2.5 flex-1 min-w-0">
                      <div className="rounded-xl bg-stone-50 border border-stone-100 px-2.5 sm:px-3 py-2 sm:py-2.5">
                        <div className="text-[11px] font-medium text-stone-500 truncate">المخدومون</div>
                        <div className="mt-0.5 text-lg sm:text-xl font-extrabold text-stone-900 tabular-nums">
                          {memberCount}
                        </div>
                      </div>
                      <div className="rounded-xl bg-stone-50 border border-stone-100 px-2.5 sm:px-3 py-2 sm:py-2.5">
                        <div className="text-[11px] font-medium text-stone-500 truncate">حضور اليوم</div>
                        <div className="mt-0.5 text-lg sm:text-xl font-extrabold text-emerald-700 tabular-nums">
                          {todayCount}
                        </div>
                      </div>
                      <div className="rounded-xl bg-stone-50 border border-stone-100 px-2.5 sm:px-3 py-2 sm:py-2.5">
                        <div className="text-[11px] font-medium text-stone-500 truncate">نسبة الحضور</div>
                        <div className="mt-0.5 text-sm sm:text-base font-bold text-stone-800 tabular-nums">
                          {attendanceRate}%
                        </div>
                      </div>
                      <div className="rounded-xl bg-stone-50 border border-stone-100 px-2.5 sm:px-3 py-2 sm:py-2.5">
                        <div className="text-[11px] font-medium text-stone-500 truncate">الأيام المسجلة</div>
                        <div className="mt-0.5 text-sm sm:text-base font-bold text-stone-800 tabular-nums">
                          {recordedDays}
                        </div>
                      </div>
                    </div>

                    {/* Full-height transparent patron cutout with zero frame */}
                    <div className="w-[92px] sm:w-[112px] h-32 sm:h-36 shrink-0 flex items-end justify-center">
                      <PatronVisual
                        src={family.patronImage}
                        alt={family.patronName ? `شفيع ${family.name}: ${family.patronName}` : family.name}
                        transform={family.patronTransform}
                        heightClass="h-32 sm:h-36 w-full"
                        fallbackColor={palette.swatch}
                      />
                    </div>
                  </div>

                  {/* Clean Metadata Footer + Action */}
                  <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2.5 min-w-0">
                    <div className="text-xs text-stone-500 font-medium min-w-0 flex flex-wrap items-center gap-1.5">
                      <span className="truncate">
                        {family.hasSpiritualMeans ? 'حضور + 4 وسائط روحية' : 'سجل حضور وافتقاد'}
                        {family.hasBirthday ? ' · أعياد ميلاد' : ''}
                      </span>
                      {getFamilyNotificationSetting(notifPrefs, family.id).enabled && (
                        <span
                          title="إشعارات هذه الأسرة مفعّلة"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold shrink-0"
                        >
                          <BellRing className="w-2.5 h-2.5" />
                          <span>إشعارات</span>
                        </span>
                      )}
                      {(stats.perFamilyTodayBirthdays.get(family.id) ?? 0) > 0 && (
                        <span
                          title="أعياد ميلاد اليوم في هذه الأسرة"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-extrabold shrink-0 tabular-nums"
                        >
                          <Cake className="w-2.5 h-2.5" />
                          <span>{stats.perFamilyTodayBirthdays.get(family.id)} اليوم</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectFamily(family.id)}
                      className={`inline-flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${palette.buttonBg}`}
                    >
                      <span>فتح السجل</span>
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      </main>
    </div>
  );
};
