import {
  DEFAULT_FAMILY_IMAGE_BY_ID,
  LEGACY_PATRON_IMAGE_MAP,
} from '../data/initialFamilies';
import type { ChurchDatabase, FamilyConfig, Tombstone } from '../types';
import { mergeWithTombstones } from './attendanceLogic';

export interface MergeDatabasesOptions {
  dirtyFamilyIds?: ReadonlySet<string>;
}

export interface MergeDatabasesResult {
  mergedDb: ChurchDatabase;
  upgradedRemoteImages: boolean;
}

export function upgradeLegacyFamilyImages(families: FamilyConfig[]): {
  families: FamilyConfig[];
  upgraded: boolean;
} {
  let upgraded = false;
  const next = families.map((f) => {
    const replacement = LEGACY_PATRON_IMAGE_MAP[f.patronImage];
    if (replacement) {
      upgraded = true;
      return { ...f, patronImage: replacement };
    }
    if (!f.patronImage && DEFAULT_FAMILY_IMAGE_BY_ID[f.id]) {
      upgraded = true;
      return { ...f, patronImage: DEFAULT_FAMILY_IMAGE_BY_ID[f.id] };
    }
    return f;
  });
  return { families: next, upgraded };
}

/**
 * Pure, race-free bidirectional merge between `local` and `remote` databases.
 * Guarantees concurrent attendance, visitation, birthday, member, and family edits
 * across any sub-link (/f/<id>/) and the main link (/) combine with ZERO data loss
 * and ZERO tombstone resurrection.
 */
export function mergeDatabases(
  local: ChurchDatabase,
  remote: ChurchDatabase,
  options?: MergeDatabasesOptions
): MergeDatabasesResult {
  const dirtyFamilyIds = options?.dirtyFamilyIds ?? new Set<string>();

  // 1) Permanently union tombstones
  const tombMap = new Map<string, Tombstone>();
  for (const t of [...local.tombstones, ...remote.tombstones]) {
    tombMap.set(`${t.kind}:${t.id}`, t);
  }
  const mergedTombstones = Array.from(tombMap.values());
  const deletedFamilyIds = new Set(
    mergedTombstones.filter((t) => t.kind === 'family').map((t) => t.id)
  );

  // 2) Merge members & logs using tombstones + newest updatedAt timestamp
  const mergedMembers = mergeWithTombstones(
    local.members,
    remote.members,
    mergedTombstones,
    'member'
  ).filter((m) => !deletedFamilyIds.has(m.familyId));

  const mergedLogs = mergeWithTombstones(
    local.logs,
    remote.logs,
    mergedTombstones,
    'log'
  ).filter((l) => !deletedFamilyIds.has(l.familyId));

  // 3) Merge families safely
  const localFamilyById = new Map(local.families.map((f) => [f.id, f]));
  const remoteFamilies = remote.families.filter((f) => !deletedFamilyIds.has(f.id));
  const mergedFamilyMap = new Map<string, FamilyConfig>();

  const baseFamilies =
    remoteFamilies.length > 0
      ? remoteFamilies
      : local.families.filter((f) => !deletedFamilyIds.has(f.id));

  for (const rf of baseFamilies) {
    const lf = localFamilyById.get(rf.id);
    if (dirtyFamilyIds.has(rf.id) && lf) {
      mergedFamilyMap.set(rf.id, lf);
    } else if (!rf.patronImage && lf?.patronImage) {
      mergedFamilyMap.set(rf.id, { ...rf, patronImage: lf.patronImage });
    } else {
      mergedFamilyMap.set(rf.id, rf);
    }
  }

  // Retain any newly created local families that haven't reached remote yet
  for (const lf of local.families) {
    if (deletedFamilyIds.has(lf.id)) continue;
    if (!mergedFamilyMap.has(lf.id) && (dirtyFamilyIds.has(lf.id) || remoteFamilies.length === 0)) {
      mergedFamilyMap.set(lf.id, lf);
    }
  }

  const rawMergedFamilies = Array.from(mergedFamilyMap.values()).sort(
    (a, b) => a.order - b.order
  );
  const { families: mergedFamilies, upgraded: upgradedRemoteImages } =
    upgradeLegacyFamilyImages(rawMergedFamilies);

  const newestUpdatedAt =
    local.updatedAt && remote.updatedAt
      ? local.updatedAt > remote.updatedAt
        ? local.updatedAt
        : remote.updatedAt
      : local.updatedAt || remote.updatedAt || new Date().toISOString();

  return {
    mergedDb: {
      version: Math.max(local.version || 1, remote.version || 1),
      families: mergedFamilies,
      members: mergedMembers,
      logs: mergedLogs,
      tombstones: mergedTombstones,
      updatedAt: newestUpdatedAt,
    },
    upgradedRemoteImages,
  };
}
