import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  CheckCheck,
  Phone,
  Send,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AppNotificationItem,
  FamilyConfig,
  FamilyNotificationSetting,
} from '../types';
import {
  ABSENCE_THRESHOLD_OPTIONS,
  BIRTHDAY_LOOKAHEAD_OPTIONS,
  type BrowserNotifPermissionState,
} from '../utils/notifications';
import { buildWhatsAppUrl, formatPhoneForContacts } from '../utils/phone';
import { FAMILY_THEMES } from '../utils/themes';
import { WhatsAppIcon } from './WhatsAppIcon';

interface Props {
  open: boolean;
  family: FamilyConfig;
  setting: FamilyNotificationSetting;
  alerts: AppNotificationItem[];
  readIds: Set<string>;
  browserPermission: BrowserNotifPermissionState;
  soundEnabled: boolean;
  soundPlaying: boolean;
  onToggleSound: (enabled: boolean) => void;
  onPreviewSound: () => void;
  onUpdateSetting: (patch: Partial<FamilyNotificationSetting>) => void;
  onRequestBrowserPermission: () => void;
  onSendTestNotification: (kind?: 'visitation' | 'birthday') => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: (ids: string[]) => void;
  onClose: () => void;
}

export const FamilyNotificationsModal: React.FC<Props> = ({
  open,
  family,
  setting,
  alerts,
  readIds,
  browserPermission,
  soundEnabled,
  soundPlaying,
  onToggleSound,
  onPreviewSound,
  onUpdateSetting,
  onRequestBrowserPermission,
  onSendTestNotification,
  onMarkRead,
  onMarkAllRead,
  onClose,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | 'birthday' | 'visitation'>('all');
  const palette = FAMILY_THEMES[family.theme] ?? FAMILY_THEMES.indigo;

  const birthdayAlerts = useMemo(() => alerts.filter((a) => a.kind === 'birthday'), [alerts]);
  const visitationAlerts = useMemo(() => alerts.filter((a) => a.kind === 'visitation'), [alerts]);
  const visibleAlerts = useMemo(() => {
    if (filterKind === 'birthday') return birthdayAlerts;
    if (filterKind === 'visitation') return visitationAlerts;
    return alerts;
  }, [alerts, birthdayAlerts, visitationAlerts, filterKind]);

  const unreadIds = useMemo(
    () => alerts.filter((a) => !readIds.has(a.id)).map((a) => a.id),
    [alerts, readIds]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-xs flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="family-notif-modal-title"
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 max-w-2xl w-full overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className={`${palette.headerBg} text-white px-6 py-4 flex items-center justify-between gap-3`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              {setting.enabled ? <BellRing className="w-5 h-5" /> : <BellOff className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h2 id="family-notif-modal-title" className="text-lg font-extrabold truncate">
                إشعارات وتنبيهات — {family.name}
              </h2>
              <p className="text-xs text-white/80 truncate">
                فعّل إشعارات هذه الأسرة لتصلك تنبيهات أعياد الميلاد والافتقاد للغائبين تلقائياً
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة إشعارات الأسرة"
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Master Enable Toggle Card */}
          <div
            className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-4 transition-colors ${
              setting.enabled
                ? 'bg-emerald-50/70 border-emerald-300'
                : 'bg-stone-50 border-stone-200'
            }`}
          >
            <div className="space-y-1">
              <div className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
                <Bell className={`w-4 h-4 ${setting.enabled ? 'text-emerald-700' : 'text-stone-500'}`} />
                <span>تفعيل إشعارات {family.name} على هذا الجهاز</span>
              </div>
              <p className="text-xs text-stone-600">
                {setting.enabled
                  ? 'مفعّلة ✓ — ستصلك تنبيهات أعياد الميلاد والافتقاد الخاصة بمخدومي هذه الأسرة فقط.'
                  : 'غير مفعّلة — قم بالتفعيل لتلقي تنبيهات أعياد الميلاد وحالات الافتقاد لهذه الأسرة.'}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={setting.enabled}
              onClick={() => onUpdateSetting({ enabled: !setting.enabled })}
              className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap ${
                setting.enabled
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  : 'bg-stone-900 hover:bg-stone-800 text-white'
              }`}
            >
              {setting.enabled ? 'الإشعارات مفعّلة ✓ (إيقاف)' : 'تفعيل إشعارات الأسرة الآن'}
            </button>
          </div>

          {/* Detailed Settings (always editable, highlighted when enabled) */}
          <div className={`space-y-4 ${!setting.enabled ? 'opacity-60' : ''}`}>
            {/* Visitation / Absence Alerts Config */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={setting.visitationEnabled}
                    onChange={(e) => onUpdateSetting({ visitationEnabled: e.target.checked })}
                    className="w-4 h-4 accent-amber-700"
                  />
                  <img
                    src="./icons/notif-cross.png"
                    alt="صليب الافتقاد"
                    className="w-5 h-5 rounded-full object-contain shrink-0"
                  />
                  <span className="text-sm font-extrabold text-stone-900">
                    تنبيهات الافتقاد والغياب
                  </span>
                </label>
                <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg tabular-nums">
                  {visitationAlerts.length} حالة حالياً
                </span>
              </div>

              {setting.visitationEnabled && (
                <div className="space-y-3 pt-1">
                  <div className="text-xs font-bold text-stone-600">
                    أرسل تنبيه افتقاد عند غياب المخدوم لمدة:
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ABSENCE_THRESHOLD_OPTIONS.map((opt) => {
                      const active = setting.absenceDaysThreshold === opt.days;
                      return (
                        <button
                          key={opt.days}
                          type="button"
                          onClick={() => onUpdateSetting({ absenceDaysThreshold: opt.days })}
                          aria-pressed={active}
                          className={`px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
                            active
                              ? `${palette.buttonBg} text-white border-transparent`
                              : 'bg-stone-50 hover:bg-stone-100 border-stone-200 text-stone-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={setting.includeNeverAttended}
                      onChange={(e) => onUpdateSetting({ includeNeverAttended: e.target.checked })}
                      className="w-3.5 h-3.5 accent-amber-700"
                    />
                    <span>تضمين المخدومين الذين لم يُسجّل لهم حضور بعد في تنبيهات الافتقاد</span>
                  </label>
                </div>
              )}
            </div>

            {/* Birthday Alerts Config */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={setting.birthdaysEnabled}
                    onChange={(e) => onUpdateSetting({ birthdaysEnabled: e.target.checked })}
                    className="w-4 h-4 accent-pink-700"
                  />
                  <img
                    src="./icons/notif-cake.png"
                    alt="تورطة عيد الميلاد"
                    className="w-5 h-5 rounded-full object-contain shrink-0"
                  />
                  <span className="text-sm font-extrabold text-stone-900">
                    تنبيهات أعياد الميلاد
                  </span>
                </label>
                <span className="text-xs font-bold text-pink-800 bg-pink-50 border border-pink-200 px-2.5 py-0.5 rounded-lg tabular-nums">
                  {birthdayAlerts.length} عيد ميلاد
                </span>
              </div>

              {setting.birthdaysEnabled && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {BIRTHDAY_LOOKAHEAD_OPTIONS.map((opt) => {
                    const active = setting.birthdayDaysAhead === opt.days;
                    return (
                      <button
                        key={opt.days}
                        type="button"
                        onClick={() => onUpdateSetting({ birthdayDaysAhead: opt.days })}
                        aria-pressed={active}
                        className={`px-2.5 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
                          active
                            ? 'bg-pink-700 text-white border-transparent'
                            : 'bg-stone-50 hover:bg-stone-100 border-stone-200 text-stone-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Browser / OS Push Permission + Instant Test */}
            <div className="rounded-2xl border border-stone-200 bg-[#FDFBF7] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>
                    إشعارات المتصفح / الهاتف:{' '}
                    {browserPermission === 'granted'
                      ? 'مفعّلة على الجهاز ✓'
                      : browserPermission === 'denied'
                        ? 'محظورة من إعدادات المتصفح (ستصل داخل التطبيق دائماً)'
                        : browserPermission === 'unsupported'
                          ? 'ستصل التنبيهات داخل التطبيق مباشرة'
                          : 'جاهزة للتفعيل'}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500">
                  التنبيهات تصل دائماً داخل التطبيق مع جرس التنبيهات، ويمكن تفعيل إشعارات المتصفح لتظهر على شاشة الهاتف أو الكمبيوتر أيضاً.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {browserPermission === 'default' && (
                  <button
                    type="button"
                    onClick={onRequestBrowserPermission}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-extrabold transition-colors"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>تفعيل إشعارات الجهاز</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onToggleSound(!soundEnabled)}
                  aria-pressed={soundEnabled}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
                    soundEnabled
                      ? 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950'
                      : 'border-stone-300 bg-white hover:bg-stone-100 text-stone-500'
                  }`}
                >
                  {soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5 text-amber-700" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-stone-400" />
                  )}
                  <span>{soundEnabled ? 'النغمة المميزة: مفعّلة' : 'النغمة: مكتومة'}</span>
                </button>

                <button
                  type="button"
                  onClick={onPreviewSound}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
                    soundPlaying
                      ? 'border-rose-300 bg-rose-600 hover:bg-rose-700 text-white'
                      : 'border-stone-300 bg-white hover:bg-stone-100 text-stone-800'
                  }`}
                >
                  {soundPlaying ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>إيقاف النغمة</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-amber-700" />
                      <span>سماع النغمة (5 ثوانٍ)</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onSendTestNotification(filterKind === 'birthday' ? 'birthday' : 'visitation')
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-extrabold transition-colors"
                >
                  <Send className="w-3.5 h-3.5 text-amber-700" />
                  <span>إرسال إشعار تجريبي الآن</span>
                </button>
              </div>
            </div>
          </div>

          {/* Live Active Alerts Feed for this Family */}
          {(setting.enabled || alerts.length > 0) && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `الكل (${alerts.length})` },
                      { id: 'birthday', label: `أعياد ميلاد (${birthdayAlerts.length})` },
                      { id: 'visitation', label: `افتقاد (${visitationAlerts.length})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterKind(tab.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                        filterKind === tab.id
                          ? 'bg-stone-900 text-white'
                          : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {unreadIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onMarkAllRead(unreadIds)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-900"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>تحديد الكل كمقروء</span>
                  </button>
                )}
              </div>

              {visibleAlerts.length === 0 ? (
                <div className="rounded-2xl border border-stone-200 bg-stone-50 p-6 text-center text-xs font-bold text-stone-500">
                  لا توجد تنبيهات نشطة في هذا القسم حالياً — كل المخدومين بخير!
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pl-1">
                  {visibleAlerts.map((item) => {
                    const isRead = readIds.has(item.id);
                    const phoneInfo = item.phone ? formatPhoneForContacts(item.phone) : null;
                    const waUrl = item.phone
                      ? buildWhatsAppUrl(item.phone, '', item.whatsappMessage)
                      : null;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                          isRead
                            ? 'bg-stone-50/70 border-stone-200 opacity-75'
                            : item.kind === 'birthday'
                              ? 'bg-pink-50/50 border-pink-200'
                              : 'bg-amber-50/50 border-amber-200'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <img
                            src={
                              item.kind === 'birthday'
                                ? './icons/notif-cake.png'
                                : './icons/notif-cross.png'
                            }
                            alt={item.kind === 'birthday' ? 'تورطة عيد الميلاد' : 'صليب الافتقاد'}
                            className="w-9 h-9 rounded-full shrink-0 mt-0.5 object-contain"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-extrabold text-stone-900">
                                {item.title}
                              </span>
                              <span
                                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md ${
                                  item.kind === 'birthday'
                                    ? 'bg-pink-100 text-pink-800'
                                    : item.urgency === 'high'
                                      ? 'bg-red-100 text-red-800'
                                      : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {item.badgeLabel}
                              </span>
                            </div>
                            <p className="text-[11px] text-stone-600 mt-0.5">{item.body}</p>
                            {item.phone?.trim() && (
                              <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-stone-700 font-bold">
                                <Phone className="w-3 h-3 text-stone-400" />
                                <span dir="ltr" className="font-mono-num">
                                  {item.phone.trim()}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                            >
                              <WhatsAppIcon className="w-3.5 h-3.5" />
                              <span>واتساب</span>
                            </a>
                          )}
                          {phoneInfo?.isValid && (
                            <a
                              href={phoneInfo.telHref}
                              aria-label={`اتصال بـ ${item.memberName}`}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 text-[11px] font-bold"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>اتصال</span>
                            </a>
                          )}
                          {!isRead && (
                            <button
                              type="button"
                              onClick={() => onMarkRead(item.id)}
                              title="تحديد كمقروء"
                              aria-label={`تحديد تنبيه ${item.memberName} كمقروء`}
                              className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-emerald-50 text-emerald-700"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-stone-50 border-t border-stone-200 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className={`px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-extrabold ${palette.buttonBg}`}
          >
            تم الحفظ والإغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
