import React, { useEffect, useState } from 'react';
import { Check, Cloud, CloudOff, Copy, Link2, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { GOOGLE_APPS_SCRIPT_CODE } from '../utils/googleSheets';
import { validateAppsScriptUrl } from '../utils/security';

interface Props {
  open: boolean;
  currentUrl: string;
  lastSyncedAt: string | null;
  onClose: () => void;
  onSaveUrl: (url: string) => Promise<void>;
  onDisconnect: () => void;
}

export const GoogleSheetsModal: React.FC<Props> = ({
  open,
  currentUrl,
  lastSyncedAt,
  onClose,
  onSaveUrl,
  onDisconnect,
}) => {
  const [urlInput, setUrlInput] = useState(currentUrl);
  const [error, setError] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setUrlInput(currentUrl);
      setError('');
      setCopied(false);
    }
  }, [open, currentUrl]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateAppsScriptUrl(urlInput);
    if (!check.valid || !check.normalized) {
      setError(check.reason || 'رابط غير صالح.');
      return;
    }
    setError('');
    setConnecting(true);
    try {
      await onSaveUrl(check.normalized);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال بالرابط.');
    } finally {
      setConnecting(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('تعذر النسخ التلقائي — يمكنك تحديد الكود ونسخه يدوياً.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheets-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-[2px] no-print"
    >
      <div className="bg-white border border-stone-200 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="bg-stone-900 text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 id="sheets-modal-title" className="text-base font-extrabold">
                إعدادات قاعدة البيانات السحابية (Google Sheets)
              </h2>
              <p className="text-xs text-stone-300">
                مزامنة حية ثنائية الاتجاه بين جميع الأجهزة مع حفظ فوري آمن
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق إعدادات Google Sheets"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-6 space-y-6">
          {/* Connection Form */}
          <form onSubmit={handleSave} className="space-y-3">
            <label htmlFor="apps-script-url" className="block text-xs font-bold text-stone-700">
              رابط Google Apps Script Web App (يجب أن يبدأ بـ https://script.google.com/macros/s/...)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="apps-script-url"
                  type="url"
                  dir="ltr"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="w-full pr-9 pl-3 py-2.5 rounded-xl border border-stone-300 focus:border-emerald-600 focus:outline-none text-xs font-mono text-left"
                />
              </div>

              <button
                type="submit"
                disabled={connecting}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${connecting ? 'animate-spin' : ''}`} />
                <span>{connecting ? 'جاري الربط...' : 'حفظ ومزامنة الآن'}</span>
              </button>
            </div>

            {error && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
              <div className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>اتصال مشفر HTTPS بدون ملفات تعريف ارتباط ومهلة أمان 20 ثانية.</span>
              </div>
              {currentUrl && (
                <button
                  type="button"
                  onClick={() => {
                    onDisconnect();
                    setUrlInput('');
                  }}
                  className="inline-flex items-center gap-1 text-red-700 font-bold hover:underline"
                >
                  <CloudOff className="w-3.5 h-3.5" />
                  <span>فصل الربط (الوضع المحلي)</span>
                </button>
              )}
            </div>
            {lastSyncedAt && (
              <p className="text-[11px] text-stone-400">
                آخر مزامنة ناجحة: {new Date(lastSyncedAt).toLocaleString('ar-EG')}
              </p>
            )}
          </form>

          {/* Setup Steps */}
          <div className="rounded-2xl bg-amber-50/70 border border-amber-200/80 p-4 space-y-2 text-xs text-stone-800">
            <h3 className="font-extrabold text-amber-950">خطوات ربط أو تحديث جدول Google Sheets (الإصدار 2.0):</h3>
            <ol className="list-decimal list-inside space-y-1 leading-relaxed">
              <li>افتح جدول Google Sheets الخاص بك ← <strong>الإضافات (Extensions) ← Apps Script</strong>.</li>
              <li>امسح الكود القديم بالكامل، ثم انسخ الكود الكامل أدناه والصقه واضغط حفظ (Ctrl+S).</li>
              <li>
                <strong>إذا كان لديك رابط منشور مسبقاً:</strong> اضغط <strong>نشر (Deploy) ← إدارة عمليات النشر (Manage deployments) ← تعديل (القلم) ← إصدار جديد (New version) ← نشر</strong> (سيبقى نفس الرابط شغالاً تلقائياً).
              </li>
              <li>
                <strong>إذا كان أول مرة:</strong> اضغط <strong>نشر (Deploy) ← نشر جديد (New deployment) ← تطبيق ويب (Web app)</strong>، التنفيذ بصفتي <strong>أنا (Me)</strong>، الصلاحية <strong>أي شخص (Anyone)</strong>، ثم انسخ الرابط وضعه أعلاه.
              </li>
            </ol>
          </div>

          {/* Copyable Google Apps Script Code */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold text-stone-800">
                كود Google Apps Script الكامل (Code.gs — الإصدار 2.0)
              </h3>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'تم النسخ ✓' : 'نسخ الكود بالكامل'}</span>
              </button>
            </div>
            <pre
              dir="ltr"
              className="bg-stone-950 text-stone-100 rounded-xl p-4 text-[11px] leading-relaxed font-mono overflow-x-auto max-h-72 select-all"
            >
              {GOOGLE_APPS_SCRIPT_CODE}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
