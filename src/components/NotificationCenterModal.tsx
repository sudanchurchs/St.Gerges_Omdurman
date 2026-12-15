import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  Phone,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AppNotificationItem,
  FamilyConfig,
  NotificationPreferencesMap,
} from '../types';
import {
  getFamilyNotificationSetting,
  type BrowserNotifPermissionState,
} from '../utils/notifications';
import { buildWhatsAppUrl, formatPhoneForContacts } from '../utils/phone';
import { WhatsAppIcon } from './WhatsAppIcon';

interface Props {
  open: boolean;
  families: FamilyConfig[];
  prefs: NotificationPreferencesMap;
  alerts: AppNotificationItem[];
  readIds: Set<string>;
  browserPermission: BrowserNotifPermissionState;
  soundEnabled: boolean;
  soundPlaying: boolean;
  onToggleSound: (enabled: boolean) => void;
  onPreviewSound: () => void;
  onRequestBrowserPermission: () => void;
  onSendTestNotification: (kind?: 'visitation' | 'birthday') => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: (ids: string[]) => void;
  onOpenFamily: (familyId: string) => void;
  onClose: () => void;
}

export const NotificationCenterModal: React.FC<Props> = ({
  open,
  families,
  prefs,
  alerts,
  readIds,
  browserPermission,
  soundEnabled,
  soundPlaying,
  onToggleSound,
  onPreviewSound,
  onRequestBrowserPermission,
  onSendTestNotification,
  onMarkRead,
  onMarkAllRead,
  onOpenFamily,
  onClose,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | 'birthday' | 'visitation'>('all');

  const enabledFamilies = useMemo(
    () => families.filter((f) => getFamilyNotificationSetting(prefs, f.id).enabled),
    [families, prefs]
  );

  const visibleAlerts = useMemo(() => {
    if (filterKind === 'birthday') return alerts.filter((a) => a.kind === 'birthday');
    if (filterKind === 'visitation') return alerts.filter((a) => a.kind === 'visitation');
    return alerts;
  }, [alerts, filterKind]);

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
      aria-labelledby="notif-center-title"
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 max-w-2xl w-full overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="bg-stone-900 text-white px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="notif-center-title" className="text-lg font-extrabold truncate">
                مركز الإشعارات والتنبيهات
              </h2>
              <p className="text-xs text-stone-300 truncate">
                تنبيهات أعياد ميلاد اليوم في كل الأسر تلقائياً + تنبيهات الافتقاد للأسر المفعّلة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق مركز الإشعارات"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto">
          {/* Enabled Families Bar + Device Permission */}
          <div className="rounded-2xl border border-stone-200 bg-[#FDFBF7] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-stone-800">
                الأسر المفعّلة للإشعارات ({enabledFamilies.length} من {families.length}):
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {browserPermission === 'default' && (
                  <button
                    type="button"
                    onClick={onRequestBrowserPermission}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                  >
                    <Bell className="w-3 h-3" />
                    <span>تفعيل إشعارات الجهاز</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onToggleSound(!soundEnabled)}
                  aria-pressed={soundEnabled}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                    soundEnabled
                      ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                      : 'border-stone-300 bg-white text-stone-500 hover:bg-stone-100'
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
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                    soundPlaying
                      ? 'border-rose-300 bg-rose-600 text-white hover:bg-rose-700'
                      : 'border-stone-300 bg-white hover:bg-stone-100 text-stone-800'
                  }`}
                >
                  {soundPlaying ? (
                    <>
                      <Square className="w-3 h-3 fill-current" />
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
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-[11px] font-bold"
                >
                  <Send className="w-3 h-3 text-amber-700" />
                  <span>إشعار تجريبي</span>
                </button>
              </div>
            </div>

            {enabledFamilies.length === 0 ? (
              <p className="text-xs text-stone-600 leading-relaxed">
                لم تقم بتفعيل إشعارات أي أسرة بعد. افتح أي أسرة تخدم بها واضغط على زر{' '}
                <strong className="text-stone-900">«إشعارات الأسرة»</strong> في الشريط العلوي لتفعيل تنبيهات أعياد الميلاد والافتقاد الخاصة بها.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {enabledFamilies.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFamily(f.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-stone-200 hover:border-amber-400 text-xs font-bold text-stone-800 transition-colors"
                  >
                    <span>{f.name}</span>
                    <ArrowLeft className="w-3 h-3 text-stone-400" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Alerts Filter & Feed */}
          {(enabledFamilies.length > 0 || alerts.length > 0) && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `الكل (${alerts.length})` },
                      {
                        id: 'birthday',
                        label: `أعياد ميلاد (${alerts.filter((a) => a.kind === 'birthday').length})`,
                      },
                      {
                        id: 'visitation',
                        label: `افتقاد (${alerts.filter((a) => a.kind === 'visitation').length})`,
                      },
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
                <div className="rounded-2xl border border-stone-200 bg-stone-50 p-8 text-center text-xs font-bold text-stone-500">
                  لا توجد إشعارات جديدة في هذا القسم حالياً.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-96 overflow-y-auto pl-1">
                  {visibleAlerts.map((item) => {
                    const isRead = readIds.has(item.id);
                    const phoneInfo = item.phone ? formatPhoneForContacts(item.phone) : null;
                    const waUrl = item.phone
                      ? buildWhatsAppUrl(item.phone, '', item.whatsappMessage)
                      : null;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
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
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-white border border-stone-200 text-stone-700">
                                {item.familyName}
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
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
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
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenFamily(item.familyId);
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-[11px] font-bold text-stone-700"
                          >
                            فتح الأسرة
                          </button>
                          {!isRead && (
                            <button
                              type="button"
                              onClick={() => onMarkRead(item.id)}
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
            </>
          )}
        </div>
      </div>
    </div>
  );
};
