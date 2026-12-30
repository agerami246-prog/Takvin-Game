/**
 * @file worldMapMonumentsEngine.ts
 * @description Pure, deterministic, SSR-safe engine resolving jumpable World Map
 * coordinates for built Iran-Shahr historical monuments and clean non-overlapping
 * label visibility rules on the interactive World Map.
 */

import { IRANSHAHR_MONUMENTS, type IranShahrMonument } from './iranplanetRegistry';
import { IRANSHAHR_MONUMENT_FALLBACK_COORDS } from './iranShahrMythicHeroesEngine';

export interface LiveMonumentPlacement {
  readonly x: number;
  readonly y?: number;
  readonly z: number;
}

export interface WorldMapMonumentPin {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly era?: string;
  readonly x: number;
  readonly z: number;
  readonly isBuilt: boolean;
  readonly usesFallbackCoords: boolean;
}

export interface ResolveBuiltMonumentPinsInput {
  /** Map of monumentId -> true for monuments built/unlocked in the active save. */
  readonly unlockedMonuments?: Readonly<Record<string, boolean>> | null;
  /** Optional live terrain-snapped 3D coordinates reported by WorldLandmarks3D. */
  readonly livePlacements?: Readonly<Record<string, LiveMonumentPlacement | undefined>> | null;
  /** Optional catalog override for deterministic unit testing. */
  readonly catalog?: readonly IranShahrMonument[];
  /** Optional world pan clamp limit (default 1000). */
  readonly worldPanLimit?: number;
  /** If true, includes unbuilt monuments with isBuilt: false. Defaults to false. */
  readonly includeUnbuilt?: boolean;
}

function clampCoord(value: number, limit: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value > limit) return limit;
  if (value < -limit) return -limit;
  return value;
}

function hasFiniteXZ(p: LiveMonumentPlacement | undefined): p is LiveMonumentPlacement {
  return Boolean(p && Number.isFinite(p.x) && Number.isFinite(p.z));
}

/**
 * Resolves valid, finite, jumpable `(x, z)` coordinates for built Iran-Shahr monuments.
 * Prefers live terrain-snapped coordinates from `WorldLandmarks3D`; gracefully falls back
 * to canonical coordinates in `IRANSHAHR_MONUMENT_FALLBACK_COORDS` if missing or non-finite.
 */
export function resolveWorldMapMonumentPins(
  input: ResolveBuiltMonumentPinsInput,
): WorldMapMonumentPin[] {
  const catalog = Array.isArray(input?.catalog) ? input.catalog : IRANSHAHR_MONUMENTS;
  const unlocked =
    input?.unlockedMonuments && typeof input.unlockedMonuments === 'object'
      ? input.unlockedMonuments
      : {};
  const live =
    input?.livePlacements && typeof input.livePlacements === 'object'
      ? input.livePlacements
      : {};
  const rawLimit = input?.worldPanLimit;
  const limit =
    typeof rawLimit === 'number' && Number.isFinite(rawLimit) && rawLimit > 0
      ? rawLimit
      : 1000;
  const includeUnbuilt = Boolean(input?.includeUnbuilt);

  const seen = new Set<string>();
  const result: WorldMapMonumentPin[] = [];

  for (let i = 0; i < catalog.length; i += 1) {
    const mon = catalog[i];
    if (!mon || typeof mon.id !== 'string' || !mon.id.trim() || seen.has(mon.id)) {
      continue;
    }
    const isBuilt = Boolean(unlocked[mon.id]);
    if (!isBuilt && !includeUnbuilt) {
      continue;
    }
    seen.add(mon.id);

    const livePos = live[mon.id];
    const fallback = IRANSHAHR_MONUMENT_FALLBACK_COORDS[mon.id];

    let x: number;
    let z: number;
    let usesFallbackCoords = false;

    if (hasFiniteXZ(livePos)) {
      x = clampCoord(livePos.x, limit);
      z = clampCoord(livePos.z, limit);
    } else if (fallback && Number.isFinite(fallback[0]) && Number.isFinite(fallback[2])) {
      x = clampCoord(fallback[0], limit);
      z = clampCoord(fallback[2], limit);
      usesFallbackCoords = true;
    } else {
      // Deterministic non-zero spiral fallback so a built monument is never lost on the map.
      const angle = i * 1.17;
      const radius = 140 + (i % 5) * 45;
      x = clampCoord(Math.cos(angle) * radius, limit);
      z = clampCoord(Math.sin(angle) * radius, limit);
      usesFallbackCoords = true;
    }

    result.push({
      id: mon.id,
      name: typeof mon.name === 'string' && mon.name.trim() ? mon.name.trim() : mon.id,
      subtitle:
        typeof mon.description === 'string' && mon.description.trim()
          ? mon.description.trim()
          : 'سازه باستانی ایران‌شهر',
      era: typeof mon.era === 'string' && mon.era.trim() ? mon.era.trim() : undefined,
      x: Math.round(x * 10) / 10,
      z: Math.round(z * 10) / 10,
      isBuilt,
      usesFallbackCoords,
    });
  }

  return result;
}

/**
 * Enforces anti-overlap labeling on the World Map:
 * Only the player capital pin and the currently selected pin show full text labels.
 */
export function shouldShowWorldMapPinLabel(params: {
  readonly pinId: string;
  readonly isCapital?: boolean;
  readonly selectedPinId?: string | null;
}): boolean {
  if (params.isCapital) return true;
  if (!params.selectedPinId) return false;
  return params.pinId === params.selectedPinId;
}
