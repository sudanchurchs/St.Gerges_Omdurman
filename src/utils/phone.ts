import { normalizeArabic } from './arabic';

export interface FormattedPhone {
  raw: string;
  e164: string; // e.g. +249919866198 or +201012345678
  waNumber: string; // digits only without + for wa.me
  country: 'SD' | 'EG' | 'INTL' | 'INVALID';
  telHref: string;
  isValid: boolean;
}

const EASTERN_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

/**
 * Parses Sudanese (+249) and Egyptian (+20) mobile numbers cleanly.
 * Supports:
 * - Sudanese 10-digit local numbers: 09xxxxxxxx, 01xxxxxxxx (e.g. 0919866198, 0122000650)
 * - Sudanese 9-digit numbers without leading 0 (common in Excel imports): 916900676, 113477211, 127660542
 * - Sudanese international: 00249..., +249..., 249...
 * - Egyptian 11-digit local numbers: 010/011/012/015 + 8 digits (e.g. 01012345678)
 * - Egyptian international: 0020..., +20..., 20...
 * - Note hints: "رقم سوداني" or "رقم مصري"
 */
export function formatPhoneForContacts(rawPhone: string, notes: string = ''): FormattedPhone {
  const cleanRaw = (rawPhone || '').trim();
  if (!cleanRaw) {
    return { raw: '', e164: '', waNumber: '', country: 'INVALID', telHref: '', isValid: false };
  }

  const ascii = cleanRaw.replace(/[٠-٩]/g, (d) => EASTERN_DIGITS[d] ?? d);
  const hasPlus = ascii.startsWith('+');
  const digits = ascii.replace(/\D/g, '');

  if (digits.length < 8) {
    return { raw: cleanRaw, e164: '', waNumber: '', country: 'INVALID', telHref: '', isValid: false };
  }

  const normalizedNotes = normalizeArabic(notes);
  const forceSudan =
    normalizedNotes.includes('سوداني') || normalizedNotes.includes('سودان') || normalizedNotes.includes('249');
  const forceEgypt =
    normalizedNotes.includes('مصري') || normalizedNotes.includes('مصر') || normalizedNotes.includes('+20');

  let e164 = '';
  let country: FormattedPhone['country'] = 'SD';

  if (digits.startsWith('00249')) {
    e164 = `+249${digits.slice(5).replace(/^0/, '')}`;
    country = 'SD';
  } else if (digits.startsWith('249') && digits.length >= 12) {
    e164 = `+249${digits.slice(3).replace(/^0/, '')}`;
    country = 'SD';
  } else if (digits.startsWith('0020')) {
    e164 = `+20${digits.slice(4).replace(/^0/, '')}`;
    country = 'EG';
  } else if (digits.startsWith('20') && digits.length === 12) {
    e164 = `+20${digits.slice(2)}`;
    country = 'EG';
  } else if (hasPlus) {
    e164 = `+${digits}`;
    country = digits.startsWith('249') ? 'SD' : digits.startsWith('20') ? 'EG' : 'INTL';
  } else if (forceEgypt && !forceSudan) {
    const trimmed = digits.startsWith('0') ? digits.slice(1) : digits;
    e164 = `+20${trimmed}`;
    country = 'EG';
  } else if (forceSudan) {
    const trimmed = digits.startsWith('0') ? digits.slice(1) : digits;
    e164 = `+249${trimmed}`;
    country = 'SD';
  } else if (/^01[0125]\d{8}$/.test(digits)) {
    // 11-digit Egyptian mobile number (010 / 011 / 012 / 015)
    e164 = `+20${digits.slice(1)}`;
    country = 'EG';
  } else if (/^0[19]\d{8}$/.test(digits)) {
    // 10-digit Sudanese mobile number (09x or 01x Sudani)
    e164 = `+249${digits.slice(1)}`;
    country = 'SD';
  } else if (/^[19]\d{8}$/.test(digits)) {
    // 9-digit Sudanese mobile number missing leading zero (Excel strips leading 0)
    e164 = `+249${digits}`;
    country = 'SD';
  } else if (digits.length === 8 && /^[19]/.test(digits)) {
    // Short Sudanese entry missing leading zero/digit — still allow dial via +249
    e164 = `+249${digits}`;
    country = 'SD';
  } else {
    // Default Sudan for Omdurman church
    const trimmed = digits.startsWith('0') ? digits.slice(1) : digits;
    e164 = `+249${trimmed}`;
    country = 'SD';
  }

  const waNumber = e164.replace(/^\+/, '');
  return {
    raw: cleanRaw,
    e164,
    waNumber,
    country,
    telHref: `tel:${e164}`,
    isValid: waNumber.length >= 10,
  };
}

export function buildWhatsAppUrl(rawPhone: string, notes: string = '', message: string = ''): string | null {
  const formatted = formatPhoneForContacts(rawPhone, notes);
  if (!formatted.isValid) return null;
  const base = `https://wa.me/${formatted.waNumber}`;
  if (!message.trim()) return base;
  return `${base}?text=${encodeURIComponent(message)}`;
}

export function buildVisitationWhatsAppMessage(memberName: string, familyName: string): string {
  const firstName = memberName.trim().split(/\s+/)[0] || memberName.trim();
  return `سلام ونعمة يا ${firstName} ✝️\nمفتقدينك جداً في ${familyName} بكنيسة الشهيد العظيم مارجرجس بأمدرمان، بنتطمن عليك وبنتمنى نشوفك قريباً بالخير والبركة 🙏`;
}

export function buildBirthdayWhatsAppMessage(memberName: string, familyName: string): string {
  const firstName = memberName.trim().split(/\s+/)[0] || memberName.trim();
  return `كل سنة وأنت طيب يا ${firstName} 🎉🎂\nتتمنى لك ${familyName} بكنيسة الشهيد العظيم مارجرجس بأمدرمان عاماً جديداً مليئاً بالنعمة والفرح والبركة ✝️🙏`;
}

export function buildDelayedBirthdayWhatsAppMessage(memberName: string, familyName: string): string {
  const firstName = memberName.trim().split(/\s+/)[0] || memberName.trim();
  return `كل سنة وأنت طيب يا ${firstName} 🎉🎂 (ولو متأخرة شوية!)\nتتمنى لك ${familyName} بكنيسة الشهيد العظيم مارجرجس بأمدرمان عاماً سعيداً مليئاً بالنعمة والفرح والبركة ✝️🙏`;
}
