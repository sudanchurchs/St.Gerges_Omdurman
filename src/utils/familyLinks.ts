import familyRoutesJson from '../data/familyRoutes.json';
import type { FamilyConfig } from '../types';
import { validateAppsScriptUrl } from './security';

export interface StaticFamilyRouteMeta {
  id: string;
  name: string;
  stageLabel: string;
  patronName: string;
}

export const STATIC_FAMILY_ROUTES: ReadonlyArray<StaticFamilyRouteMeta> = familyRoutesJson;
export const STATIC_FAMILY_ROUTE_IDS: ReadonlySet<string> = new Set(
  STATIC_FAMILY_ROUTES.map((r) => r.id)
);

export const CHURCH_FULL_NAME = 'أسر كنيسة الشهيد العظيم مارجرجس بأم درمان، السودان';
export const CHURCH_SHORT_NAME = 'أسر كنيسة مارجرجس بأم درمان';

export interface ParsedFamilyRoute {
  familyId: string | null;
  isSubLink: boolean;
  syncUrl: string | null;
}

/**
 * Resolves the root base URL of the app (stripping any `/f/<id>/` sub-link suffix,
 * `index.html`, search query, or hash) so sub-links always work from both `/` and `/f/<id>/`.
 */
export function resolveSiteRootUrl(currentHref: string): string {
  try {
    const parsed = new URL(currentHref);
    let path = parsed.pathname;

    // Strip `/f/<familyId>` or `/f/<familyId>/` or `/f/<familyId>/index.html`
    path = path.replace(/\/f\/[a-zA-Z0-9_-]+(?:\/index\.html)?\/?$/, '/');
    // Strip trailing `index.html`
    path = path.replace(/\/index\.html$/i, '/');
    if (!path.endsWith('/')) {
      path = `${path}/`;
    }

    return `${parsed.origin}${path}`;
  } catch {
    return './';
  }
}

/**
 * Generates the dedicated shareable Sub-Link for any family:
 * - Pre-built church families get clean path links (`.../f/<id>/`) with static server-side
 *   OpenGraph preview metadata showing the exact family name & church affiliation!
 * - Runtime user-created custom families get `...?family=<id>` so they work on any static host
 *   without 404s.
 * - Optional `?sync=<url>` is appended ONLY when using a custom non-default Apps Script URL.
 */
export function buildFamilySubLink(
  familyId: string,
  currentHref: string,
  activeScriptUrl?: string,
  defaultScriptUrl?: string
): string {
  const safeId = (familyId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return resolveSiteRootUrl(currentHref);

  const root = resolveSiteRootUrl(currentHref);
  const trimmedScript = (activeScriptUrl || '').trim();
  const hasCustomScript =
    Boolean(trimmedScript) &&
    Boolean(defaultScriptUrl) &&
    trimmedScript !== (defaultScriptUrl || '').trim();

  if (STATIC_FAMILY_ROUTE_IDS.has(safeId)) {
    const base = `${root}f/${safeId}/`;
    if (hasCustomScript) {
      return `${base}?sync=${encodeURIComponent(trimmedScript)}`;
    }
    return base;
  }

  const url = new URL(root);
  url.searchParams.set('family', safeId);
  if (hasCustomScript) {
    url.searchParams.set('sync', trimmedScript);
  }
  return url.toString();
}

/**
 * Parses the current URL (path `/f/<id>/`, query `?family=<id>`, or baked `<meta name="app-family-id">`)
 * to determine whether the app was opened directly into a dedicated family sub-link.
 */
export function parseFamilyRouteFromLocation(
  currentHref: string,
  metaFamilyId?: string | null
): ParsedFamilyRoute {
  let syncUrl: string | null = null;
  let queryFamilyId: string | null = null;
  let pathFamilyId: string | null = null;

  try {
    const parsed = new URL(currentHref);
    const rawQueryFamily = parsed.searchParams.get('family');
    if (rawQueryFamily) {
      const clean = rawQueryFamily.trim().replace(/[^a-zA-Z0-9_-]/g, '');
      if (clean) queryFamilyId = clean;
    }

    const rawSync = parsed.searchParams.get('sync');
    if (rawSync) {
      const check = validateAppsScriptUrl(rawSync);
      if (check.valid && check.normalized) {
        syncUrl = check.normalized;
      }
    }

    const match = /\/f\/([a-zA-Z0-9_-]+)(?:\/index\.html)?\/?$/.exec(parsed.pathname);
    if (match?.[1]) {
      pathFamilyId = match[1];
    }
  } catch {
    // ignore invalid href
  }

  const cleanMeta = (metaFamilyId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '') || null;
  const familyId = queryFamilyId || pathFamilyId || cleanMeta;

  return {
    familyId,
    isSubLink: Boolean(familyId),
    syncUrl,
  };
}

export interface FamilyPreviewMetadata {
  title: string;
  ogTitle: string;
  description: string;
  siteName: string;
}

/**
 * Builds rich Arabic Page Preview metadata (OpenGraph / Twitter / document.title)
 * clearly identifying the specific family (e.g., أسرة ملائكة) and its affiliation
 * with أسر كنيسة الشهيد العظيم مارجرجس بأم درمان، السودان.
 */
export function buildFamilyPreviewMetadata(
  family: Pick<FamilyConfig, 'name' | 'stageLabel' | 'patronName'> | StaticFamilyRouteMeta
): FamilyPreviewMetadata {
  const familyName = family.name.trim();
  const stagePart =
    family.stageLabel && family.stageLabel.trim() !== familyName
      ? ` (${family.stageLabel.trim()})`
      : '';
  const patronPart = family.patronName?.trim()
    ? ` — شفيع الأسرة: ${family.patronName.trim()}`
    : '';

  const ogTitle = `${familyName} — تابعة ل${CHURCH_SHORT_NAME}`;
  const title = `${familyName} — ${CHURCH_FULL_NAME}`;
  const description = `الرابط الخاص بخدمة ${familyName}${stagePart}${patronPart} — تابعة ل${CHURCH_FULL_NAME}. تسجيل الحضور والافتقاد والمتابعة الروحية وأعياد الميلاد بمزامنة فورية.`;

  return {
    title,
    ogTitle,
    description,
    siteName: CHURCH_FULL_NAME,
  };
}
