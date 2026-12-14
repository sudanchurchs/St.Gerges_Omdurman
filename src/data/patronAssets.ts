import imgStGeorge from '../assets/images/patron_st_george_v2.png';
import imgAnbaWanas from '../assets/images/patron_anba_wanas_v2.png';
import imgPopeKyrillos from '../assets/images/patron_pope_kyrillos_v3.png';
import imgPopePetros from '../assets/images/patron_pope_petros_1797201659884.jpg';
import imgAbounaFaltaous from '../assets/images/patron_abouna_faltaous_v2.png';
import imgVirginMary from '../assets/images/patron_virgin_mary_1797201660335.jpg';
import imgBibleStudy from '../assets/images/patron_bible_study_v2.png';

/**
 * Maps every canonical & legacy patron image filename (regardless of leading `/` or `./` prefix,
 * including older paths already stored in Google Sheets or localStorage) to its Vite-bundled
 * asset URL so images ALWAYS render reliably on GitHub Pages subpaths, root domains, and dev servers.
 */
const BUNDLED_BY_FILENAME: Readonly<Record<string, string>> = {
  'patron_st_george_v2.png': imgStGeorge,
  'patron_st_george_1797201655926.jpg': imgStGeorge,
  'patron_anba_wanas_v2.png': imgAnbaWanas,
  'patron_anba_wanas_1797201658695.jpg': imgAnbaWanas,
  'patron_pope_kyrillos_v3.png': imgPopeKyrillos,
  'patron_pope_kyrillos_v2.png': imgPopeKyrillos,
  'patron_pope_kyrillos_1797201658067.jpg': imgPopeKyrillos,
  'patron_pope_petros_1797201659884.jpg': imgPopePetros,
  'patron_abouna_faltaous_v2.png': imgAbounaFaltaous,
  'patron_abouna_faltaous_1797201660987.jpg': imgAbounaFaltaous,
  'patron_virgin_mary_1797201660335.jpg': imgVirginMary,
  'patron_bible_study_v2.png': imgBibleStudy,
};

const PREBAKED_TRANSPARENT_FILENAMES: ReadonlySet<string> = new Set([
  'patron_st_george_v2.png',
  'patron_st_george_1797201655926.jpg',
  'patron_anba_wanas_v2.png',
  'patron_anba_wanas_1797201658695.jpg',
  'patron_pope_kyrillos_v3.png',
  'patron_pope_kyrillos_v2.png',
  'patron_pope_kyrillos_1797201658067.jpg',
  'patron_abouna_faltaous_v2.png',
  'patron_abouna_faltaous_1797201660987.jpg',
  'patron_bible_study_v2.png',
]);

function extractFilename(raw: string): string {
  const clean = raw.split(/[?#]/)[0].trim();
  const idx = clean.lastIndexOf('/');
  return idx >= 0 ? clean.slice(idx + 1) : clean;
}

/**
 * Resolves any stored patron image path to a guaranteed-working browser URL
 * (bundled Vite asset URL when known, or subpath-safe relative URL otherwise).
 */
export function resolvePatronImageSrc(rawSrc: string): string {
  const trimmed = (rawSrc || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) {
    return trimmed;
  }

  const filename = extractFilename(trimmed);
  if (filename && BUNDLED_BY_FILENAME[filename]) {
    return BUNDLED_BY_FILENAME[filename];
  }

  // Never leave a root-absolute `/src/assets/...` or `/assets/...` path that 404s on GitHub Pages subpaths
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) {
    return `.${trimmed}`;
  }

  return trimmed;
}

/**
 * Returns true if the image is already a pre-baked 32-bit RGBA transparent PNG cutout
 * (including Vite-hashed production filenames like `patron_pope_kyrillos_v3-Ck8xA12b.png`).
 */
export function isPrebakedTransparentPatron(rawSrc: string, resolvedSrc?: string): boolean {
  const filename = extractFilename(rawSrc || '');
  if (filename && PREBAKED_TRANSPARENT_FILENAMES.has(filename)) {
    return true;
  }
  const target = resolvedSrc || rawSrc || '';
  return /_v\d+(?:-[A-Za-z0-9_-]+)?\.png(?:[?#].*)?$/i.test(target);
}
