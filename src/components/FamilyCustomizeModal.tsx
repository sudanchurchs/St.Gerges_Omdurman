import React, { useEffect, useRef, useState } from 'react';
import { Eraser, ImagePlus, RotateCcw, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type { FamilyConfig, FamilyThemeKey, MinistryStage, PatronImageTransform } from '../types';
import { PRESET_PATRON_GALLERY } from '../data/initialFamilies';
import { resolvePatronImageSrc } from '../data/patronAssets';
import { fileToResizedDataUrl, removeExteriorBackgroundToPng } from '../utils/imageTools';
import { MAX_UPLOAD_BYTES } from '../utils/security';
import { FAMILY_THEMES, THEME_LIST } from '../utils/themes';
import { PatronVisual } from './PatronVisual';

interface Props {
  open: boolean;
  family: FamilyConfig | null; // null => creating a brand-new family
  onClose: () => void;
  onSave: (updated: FamilyConfig, isNew: boolean) => void;
  onDeleteFamily?: (family: FamilyConfig) => void;
}

const DEFAULT_TRANSFORM: PatronImageTransform = {
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  dropShadow: true,
  removeWhiteBg: true,
};

export const FamilyCustomizeModal: React.FC<Props> = ({
  open,
  family,
  onClose,
  onSave,
  onDeleteFamily,
}) => {
  const isNew = family === null;
  const [name, setName] = useState('');
  const [stageLabel, setStageLabel] = useState('');
  const [stageGroup, setStageGroup] = useState<MinistryStage>('elementary');
  const [patronName, setPatronName] = useState('');
  const [patronImage, setPatronImage] = useState('');
  const [originalImageBeforeBg, setOriginalImageBeforeBg] = useState('');
  const [transform, setTransform] = useState<PatronImageTransform>({ ...DEFAULT_TRANSFORM });
  const [theme, setTheme] = useState<FamilyThemeKey>('indigo');
  const [hasSpiritualMeans, setHasSpiritualMeans] = useState(true);
  const [hasAddress, setHasAddress] = useState(true);
  const [hasBirthday, setHasBirthday] = useState(false);

  const [bgTolerance, setBgTolerance] = useState(30);
  const [processingBg, setProcessingBg] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (family) {
      setName(family.name);
      setStageLabel(family.stageLabel);
      setStageGroup(family.stageGroup);
      setPatronName(family.patronName);
      setPatronImage(family.patronImage);
      setOriginalImageBeforeBg(family.patronImage);
      setTransform({ ...DEFAULT_TRANSFORM, ...family.patronTransform });
      setTheme(family.theme);
      setHasSpiritualMeans(family.hasSpiritualMeans);
      setHasAddress(family.hasAddress);
      setHasBirthday(family.hasBirthday);
    } else {
      setName('');
      setStageLabel('');
      setStageGroup('university_meetings');
      setPatronName('');
      setPatronImage('');
      setOriginalImageBeforeBg('');
      setTransform({ ...DEFAULT_TRANSFORM });
      setTheme('indigo');
      setHasSpiritualMeans(false);
      setHasAddress(true);
      setHasBirthday(false);
    }
    setError('');
  }, [open, family]);

  if (!open) return null;

  const palette = FAMILY_THEMES[theme] ?? FAMILY_THEMES.indigo;

  const handleUploadImage = async (file: File) => {
    setError('');
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('حجم الصورة يجب ألا يتجاوز 5 ميجابايت.');
      return;
    }
    try {
      const dataUrl = await fileToResizedDataUrl(file, 540);
      setPatronImage(dataUrl);
      setOriginalImageBeforeBg(dataUrl);
    } catch {
      setError('تعذر تحميل الصورة المختارة.');
    }
  };

  const handleRemoveBg = async () => {
    const source = originalImageBeforeBg || patronImage;
    if (!source) return;
    setProcessingBg(true);
    setError('');
    try {
      const pngCutout = await removeExteriorBackgroundToPng(resolvePatronImageSrc(source), {
        tolerance: bgTolerance,
        maxHeight: 540,
      });
      setPatronImage(pngCutout);
      setTransform((t) => ({ ...t, removeWhiteBg: false }));
    } catch {
      setError('تعذر إزالة الخلفية لهذه الصورة.');
    } finally {
      setProcessingBg(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('يرجى إدخال اسم الأسرة.');
      return;
    }
    const result: FamilyConfig = {
      id: family?.id ?? `fam_${Date.now().toString(36)}`,
      name: trimmedName,
      stageLabel: stageLabel.trim() || trimmedName,
      stageGroup,
      patronName: patronName.trim(),
      patronImage,
      patronTransform: transform,
      theme,
      hasSpiritualMeans,
      hasAddress,
      hasBirthday,
      order: family?.order ?? 99,
    };
    onSave(result, isNew);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="customize-family-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-[2px] no-print"
    >
      <div className="bg-white border border-stone-200 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className={`${palette.headerBg} text-white px-6 py-4 flex items-center justify-between shrink-0`}>
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5" />
            <div>
              <h2 id="customize-family-title" className="text-base font-extrabold">
                {isNew ? 'إضافة أسرة جديدة' : `تخصيص الأسرة والشفيع: ${family.name}`}
              </h2>
              <p className="text-xs text-white/80">
                تعديل اسم الأسرة، الشفيع، الصورة وتحجيمها وإزالة خلفيتها، وأعمدة السجل
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة التخصيص"
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-6">
          {error && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
              {error}
            </div>
          )}

          {/* Basic Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="fam-name" className="block text-xs font-bold text-stone-700 mb-1.5">
                اسم الأسرة <span className="text-red-600">*</span>
              </label>
              <input
                id="fam-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: أسرة إعدادي"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-amber-500 focus:outline-none text-sm font-bold"
              />
            </div>

            <div>
              <label htmlFor="fam-stage-label" className="block text-xs font-bold text-stone-700 mb-1.5">
                عنوان المرحلة / الوصف المختصر
              </label>
              <input
                id="fam-stage-label"
                type="text"
                value={stageLabel}
                onChange={(e) => setStageLabel(e.target.value)}
                placeholder="مثال: المرحلة الإعدادية"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-amber-500 focus:outline-none text-sm"
              />
            </div>

            <div>
              <label htmlFor="fam-patron-name" className="block text-xs font-bold text-stone-700 mb-1.5">
                اسم شفيع الفصل (اتركه فارغاً إن لم يوجد)
              </label>
              <input
                id="fam-patron-name"
                type="text"
                value={patronName}
                onChange={(e) => setPatronName(e.target.value)}
                placeholder="مثال: أبونا فلتاؤس أو السيدة العذراء..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-amber-500 focus:outline-none text-sm"
              />
            </div>

            <div>
              <label htmlFor="fam-stage-group" className="block text-xs font-bold text-stone-700 mb-1.5">
                مجموعة العرض في الصفحة الرئيسية
              </label>
              <select
                id="fam-stage-group"
                value={stageGroup}
                onChange={(e) => setStageGroup(e.target.value as MinistryStage)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm font-semibold"
              >
                <option value="elementary">الطفولة والابتدائي</option>
                <option value="youth_school">إعدادي وثانوي</option>
                <option value="university_meetings">الشباب ودراسة الكتاب</option>
              </select>
            </div>
          </div>

          {/* Theme Color Picker */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-stone-700">لون وهوية الأسرة</div>
            <div className="flex flex-wrap items-center gap-2">
              {THEME_LIST.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTheme(t.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                    theme === t.key
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0 border border-white/40"
                    style={{ backgroundColor: t.swatch }}
                  />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Column Settings */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-stone-50 border border-stone-200/80">
            <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-stone-800">
              <input
                type="checkbox"
                checked={hasSpiritualMeans}
                onChange={(e) => setHasSpiritualMeans(e.target.checked)}
                className="w-4 h-4 rounded accent-amber-700"
              />
              <span>تفعيل الوسائط الروحية (4)</span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-stone-800">
              <input
                type="checkbox"
                checked={hasAddress}
                onChange={(e) => setHasAddress(e.target.checked)}
                className="w-4 h-4 rounded accent-amber-700"
              />
              <span>إظهار عمود العنوان</span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-stone-800">
              <input
                type="checkbox"
                checked={hasBirthday}
                onChange={(e) => setHasBirthday(e.target.checked)}
                className="w-4 h-4 rounded accent-amber-700"
              />
              <span>إظهار عمود تاريخ الميلاد</span>
            </label>
          </div>

          {/* Patron Image Studio: Upload, Local Background Removal, Scale & Position */}
          <div className="rounded-2xl border border-stone-200 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-stone-900">
                  استوديو صورة الشفيع (إضافة · تحجيم · إزالة الخلفية محلياً)
                </h3>
                <p className="text-xs text-stone-500">
                  ارفع صورة الشفيع أو اختر من الأيقونات الجاهزة وعدّل الحجم والموضع وأزل الخلفية بضغطة زر.
                </p>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadImage(f);
                  e.target.value = '';
                }}
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-900 text-white hover:bg-stone-800 text-xs font-bold"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>رفع صورة من الجهاز</span>
                </button>
                {patronImage && (
                  <button
                    type="button"
                    onClick={() => {
                      setPatronImage('');
                      setOriginalImageBeforeBg('');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-bold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>إزالة الصورة</span>
                  </button>
                )}
              </div>
            </div>

            {/* Preset Gallery */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-stone-500 ml-1">أيقونات جاهزة:</span>
              {PRESET_PATRON_GALLERY.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setPatronImage(preset.src);
                    setOriginalImageBeforeBg(preset.src);
                    setTransform((t) => ({ ...t, removeWhiteBg: true }));
                  }}
                  className="px-2.5 py-1 rounded-lg border border-stone-200 bg-stone-50 hover:bg-amber-50 hover:border-amber-300 text-[11px] font-bold text-stone-700 transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Live Preview + Sliders */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center pt-2">
              {/* Preview Surface */}
              <div className={`rounded-2xl border ${palette.cardBorder} ${palette.softSurface} p-5 flex flex-col items-center justify-center min-h-[210px] overflow-hidden`}>
                <PatronVisual
                  src={patronImage}
                  alt={patronName || name || 'صورة الشفيع'}
                  transform={transform}
                  heightClass="h-40"
                  fallbackColor={palette.swatch}
                />
                <div className="mt-3 text-xs font-bold text-stone-700">
                  {patronName || (patronImage ? 'معاينة حية للصورة' : 'بدون صورة شفيع حالياً')}
                </div>
              </div>

              {/* Transform & Background Removal Controls */}
              <div className="space-y-3.5">
                <div>
                  <div className="flex justify-between text-xs font-bold text-stone-700 mb-1">
                    <span>التحجيم (التكبير / التصغير)</span>
                    <span className="tabular-nums">{Math.round(transform.scale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.8}
                    step={0.05}
                    value={transform.scale}
                    onChange={(e) => setTransform((t) => ({ ...t, scale: Number(e.target.value) }))}
                    className="w-full accent-amber-700"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-xs font-bold text-stone-700 mb-1">
                      <span>إزاحة أفقية</span>
                      <span className="tabular-nums">{transform.offsetX}px</span>
                    </div>
                    <input
                      type="range"
                      min={-40}
                      max={40}
                      step={2}
                      value={transform.offsetX}
                      onChange={(e) => setTransform((t) => ({ ...t, offsetX: Number(e.target.value) }))}
                      className="w-full accent-amber-700"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs font-bold text-stone-700 mb-1">
                      <span>إزاحة رأسية</span>
                      <span className="tabular-nums">{transform.offsetY}px</span>
                    </div>
                    <input
                      type="range"
                      min={-40}
                      max={40}
                      step={2}
                      value={transform.offsetY}
                      onChange={(e) => setTransform((t) => ({ ...t, offsetY: Number(e.target.value) }))}
                      className="w-full accent-amber-700"
                    />
                  </div>
                </div>

                {/* Local Background Removal Tool */}
                {patronImage && (
                  <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                    <div className="flex justify-between text-xs font-bold text-stone-700">
                      <span>حساسية إزالة الخلفية الفاتحة</span>
                      <span className="tabular-nums">{bgTolerance}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={75}
                      step={2}
                      value={bgTolerance}
                      onChange={(e) => setBgTolerance(Number(e.target.value))}
                      className="w-full accent-emerald-700"
                    />
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={processingBg}
                        onClick={handleRemoveBg}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-60"
                      >
                        <Eraser className="w-3.5 h-3.5" />
                        <span>{processingBg ? 'جاري الإزالة...' : 'إزالة الخلفية الآن'}</span>
                      </button>
                      {originalImageBeforeBg && originalImageBeforeBg !== patronImage && (
                        <button
                          type="button"
                          onClick={() => setPatronImage(originalImageBeforeBg)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 text-stone-700 hover:bg-white text-xs font-bold"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>استرجاع الأصل</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={transform.dropShadow}
                      onChange={(e) => setTransform((t) => ({ ...t, dropShadow: e.target.checked }))}
                      className="w-4 h-4 rounded accent-amber-700"
                    />
                    <span>ظل خفيف ناعم حول الصورة</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => setTransform({ ...DEFAULT_TRANSFORM })}
                    className="text-xs font-bold text-amber-800 hover:underline"
                  >
                    إعادة الضبط
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone-200">
            <div>
              {!isNew && onDeleteFamily && (
                <button
                  type="button"
                  onClick={() => onDeleteFamily(family)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-bold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف هذه الأسرة</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-stone-200 text-stone-700 text-sm font-bold hover:bg-stone-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className={`px-6 py-2.5 rounded-xl text-white text-sm font-bold transition-colors ${palette.buttonBg}`}
              >
                {isNew ? 'إنشاء الأسرة' : 'حفظ التعديلات'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
