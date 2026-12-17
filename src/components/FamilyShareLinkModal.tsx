import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { FamilyConfig } from '../types';
import { buildFamilyPreviewMetadata } from '../utils/familyLinks';
import { FAMILY_THEMES } from '../utils/themes';
import { WhatsAppIcon } from './WhatsAppIcon';

interface Props {
  open: boolean;
  family: FamilyConfig | null;
  subLinkUrl: string;
  isSubLinkMode: boolean;
  isCloudConnected: boolean;
  onClose: () => void;
}

export const FamilyShareLinkModal: React.FC<Props> = ({
  open,
  family,
  subLinkUrl,
  isSubLinkMode,
  isCloudConnected,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open, subLinkUrl]);

  if (!open || !family) return null;

  const palette = FAMILY_THEMES[family.theme] ?? FAMILY_THEMES.indigo;
  const preview = buildFamilyPreviewMetadata(family);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(subLinkUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2600);
    } catch {
      const input = document.getElementById('family-sublink-input') as HTMLInputElement | null;
      if (input) {
        input.select();
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2600);
      }
    }
  };

  const whatsappText = `${preview.ogTitle}\n${preview.description}\n\n${subLinkUrl}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(whatsappText)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="family-share-link-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-[2px] no-print"
    >
      <div className="bg-white border border-stone-200 rounded-3xl max-w-xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className={`${palette.headerBg} text-white px-6 py-4 flex items-center justify-between gap-3`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Link2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="family-share-link-title" className="text-base sm:text-lg font-extrabold truncate">
                الرابط الخاص بـ {family.name}
              </h2>
              <p className="text-xs text-white/80 truncate">
                رابط مخصص لخدام الأسرة بمزامنة فورية مع اللينك الأساسي
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة رابط الأسرة"
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Sync & Isolation Guarantee Card */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-emerald-950">
              <RefreshCw className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {isCloudConnected
                  ? 'مزامنة حية 100% بين هذا الرابط الفرعي واللينك الأساسي'
                  : 'تعمل المزامنة التلقائية فور الربط مع Google Sheets أو داخل نفس الجهاز'}
              </span>
            </div>
            <ul className="text-xs text-emerald-900/90 space-y-1 pr-5 list-disc leading-relaxed">
              <li>أي تسجيل حضور أو افتقاد أو تعديل يتم في هذا الرابط يظهر فوراً في اللينك الأساسي والعكس.</li>
              <li>زر الرجوع إلى «القائمة الرئيسية» مخفي تماماً داخل هذا الرابط لخدمة هذه الأسرة فقط.</li>
            </ul>
          </div>

          {/* Copyable Direct URL */}
          <div className="space-y-2">
            <label
              htmlFor="family-sublink-input"
              className="block text-xs font-extrabold text-stone-800"
            >
              الرابط المباشر للأسرة:
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                id="family-sublink-input"
                type="text"
                readOnly
                dir="ltr"
                value={subLinkUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-stone-300 bg-stone-50 font-mono-num text-xs text-stone-800 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 ${
                  copied
                    ? 'bg-emerald-700 text-white'
                    : `${palette.buttonBg} text-white`
                }`}
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'تم النسخ ✓' : 'نسخ الرابط'}</span>
              </button>
            </div>
          </div>

          {/* Quick Share Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors"
            >
              <WhatsAppIcon className="w-4 h-4" />
              <span>إرسال الرابط لخدام الأسرة عبر واتساب</span>
            </a>

            {!isSubLinkMode && (
              <a
                href={subLinkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-bold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>تجربة فتح الرابط الفرعي</span>
              </a>
            )}
          </div>

          {/* Live Link Page Preview Card */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-stone-700">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
              <span>معاينة شكل الرابط عند المشاركة (Page Preview):</span>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-[#F8F6F2] overflow-hidden shadow-xs">
              <div className="flex items-center gap-3 p-3.5">
                <img
                  src="./og-preview.jpg"
                  alt={preview.ogTitle}
                  className="w-20 h-16 rounded-xl object-cover border border-stone-200 shrink-0"
                />
                <div className="min-w-0 space-y-1">
                  <div className="text-[11px] font-bold text-stone-500 truncate" dir="ltr">
                    {subLinkUrl.split('?')[0]}
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-stone-900 leading-snug">
                    {preview.ogTitle}
                  </div>
                  <p className="text-[11px] text-stone-600 line-clamp-2 leading-relaxed">
                    {preview.description}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-stone-50 border-t border-stone-200 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs sm:text-sm font-bold"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
