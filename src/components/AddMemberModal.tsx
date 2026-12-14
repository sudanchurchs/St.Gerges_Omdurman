import React, { useEffect, useState } from 'react';
import { Phone, UserPlus, X } from 'lucide-react';
import type { FamilyConfig } from '../types';
import { formatArabicDateShort } from '../utils/arabic';
import { buildWhatsAppUrl, formatPhoneForContacts } from '../utils/phone';
import { FAMILY_THEMES } from '../utils/themes';
import { WhatsAppIcon } from './WhatsAppIcon';

interface Props {
  open: boolean;
  family: FamilyConfig;
  activeDate: string;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    phone: string;
    birthday: string;
    address: string;
    notes: string;
    markPresentOnActiveDate: boolean;
  }) => void;
}

export const AddMemberModal: React.FC<Props> = ({
  open,
  family,
  activeDate,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthday, setBirthday] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [markPresent, setMarkPresent] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName('');
    setPhone('');
    setBirthday('');
    setAddress('');
    setNotes('');
    setMarkPresent(true);
    setError('');
  }, [open]);

  if (!open) return null;

  const palette = FAMILY_THEMES[family.theme] ?? FAMILY_THEMES.indigo;
  const phonePreview = formatPhoneForContacts(phone, notes);
  const waPreview = buildWhatsAppUrl(phone, notes);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('يرجى إدخال اسم المخدوم.');
      return;
    }
    onSubmit({
      name: trimmedName,
      phone: phone.trim(),
      birthday: birthday.trim(),
      address: address.trim(),
      notes: notes.trim(),
      markPresentOnActiveDate: markPresent,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-member-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/55 backdrop-blur-[2px] no-print"
    >
      <div className="bg-white border border-stone-200 rounded-2xl max-w-lg w-full overflow-hidden shadow-xl">
        <div className={`${palette.headerBg} text-white px-6 py-4 flex items-center justify-between`}>
          <div className="flex items-center gap-2.5">
            <UserPlus className="w-5 h-5" />
            <div>
              <h2 id="add-member-title" className="text-base font-extrabold">
                إضافة مخدوم جديد
              </h2>
              <p className="text-xs text-white/80">{family.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="new-member-name" className="block text-xs font-bold text-stone-700 mb-1.5">
              اسم المخدوم <span className="text-red-600">*</span>
            </label>
            <input
              id="new-member-name"
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="الاسم الثلاثي..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-amber-500 focus:outline-none text-sm font-semibold"
            />
          </div>

          <div>
            <label htmlFor="new-member-phone" className="block text-xs font-bold text-stone-700 mb-1.5">
              رقم التليفون (سوداني أو مصري)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="new-member-phone"
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09xxxxxxxx أو 01xxxxxxxxx"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-amber-500 focus:outline-none text-sm font-mono-num text-left"
              />
              {phonePreview.isValid && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={phonePreview.telHref}
                    aria-label="معاينة الاتصال الهاتفي"
                    title={`اتصال مباشر: ${phonePreview.e164}`}
                    className="inline-flex items-center gap-1 px-2.5 py-2.5 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-bold"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>اتصال</span>
                  </a>
                  {waPreview && (
                    <a
                      href={waPreview}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="معاينة واتساب"
                      title={`واتساب: ${phonePreview.e164}`}
                      className="inline-flex items-center gap-1 px-2.5 py-2.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold"
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5" />
                      <span>واتساب</span>
                    </a>
                  )}
                </div>
              )}
            </div>
            {phonePreview.isValid && (
              <p className="mt-1 text-[11px] text-emerald-700 font-semibold font-mono-num" dir="ltr">
                {phonePreview.e164} ({phonePreview.country === 'SD' ? 'السودان' : phonePreview.country === 'EG' ? 'مصر' : 'دولي'})
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {family.hasAddress && (
              <div>
                <label htmlFor="new-member-address" className="block text-xs font-bold text-stone-700 mb-1.5">
                  العنوان
                </label>
                <input
                  id="new-member-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="مثال: المسالمة / الثورة..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-amber-500 focus:outline-none text-sm"
                />
              </div>
            )}

            <div className={!family.hasAddress ? 'sm:col-span-2' : ''}>
              <label htmlFor="new-member-birthday" className="block text-xs font-bold text-stone-700 mb-1.5">
                تاريخ الميلاد <span className="text-stone-400 font-semibold">(اختياري)</span>
              </label>
              <input
                id="new-member-birthday"
                type="text"
                dir="ltr"
                value={birthday}
                onChange={(e) => setBirthday(e.target.value)}
                placeholder="DD/MM/YYYY"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-amber-500 focus:outline-none text-sm font-mono-num text-center"
              />
              <p className="mt-1 text-[11px] text-stone-500">
                مثال: 15/05/2010 أو 15/05 — حقل اختياري يمكن تركه فارغاً
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="new-member-notes" className="block text-xs font-bold text-stone-700 mb-1.5">
              ملاحظات
            </label>
            <input
              id="new-member-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ملاحظات إضافية (مثال: رقم مصري / رقم سوداني)..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-amber-500 focus:outline-none text-sm"
            />
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 cursor-pointer">
            <input
              type="checkbox"
              checked={markPresent}
              onChange={(e) => setMarkPresent(e.target.checked)}
              className="w-4 h-4 rounded accent-emerald-700"
            />
            <span className="text-xs font-bold text-emerald-950">
              تسجيل حضور المخدوم تلقائياً بتاريخ {formatArabicDateShort(activeDate)}
            </span>
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-stone-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-stone-200 text-stone-700 text-sm font-bold hover:bg-stone-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className={`px-5 py-2.5 rounded-xl text-white text-sm font-bold transition-colors ${palette.buttonBg}`}
            >
              حفظ المخدوم
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
