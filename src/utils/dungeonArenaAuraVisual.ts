/**
 * Pure visual descriptor for the Dungeon 3D arena center ground aura ring.
 * Enforces flat, unobstructed ground-level rendering with zero wireframe overlays
 * and zero vertical cage walls around fighters.
 */

export const DUNGEON_ARENA_AURA_LIMITS = {
  MIN_HEIGHT_Y: 0.02,
  MAX_HEIGHT_Y: 0.06,
  DEFAULT_HEIGHT_Y: 0.042,
  MIN_OPACITY: 0.08,
  MAX_OPACITY: 0.28,
  DEFAULT_OPACITY: 0.22,
  MIN_ARENA_RADIUS: 1.2,
  MAX_ARENA_RADIUS: 12.0,
  DEFAULT_ARENA_RADIUS: 4.5,
  MIN_SEGMENTS: 24,
  MAX_SEGMENTS: 64,
  DEFAULT_SEGMENTS: 48,
  DEFAULT_COLOR_HEX: '#38bdf8',
} as const;

export interface DungeonArenaAuraVisualInput {
  arenaRadius?: number;
  colorHex?: string;
  opacity?: number;
  heightY?: number;
  innerRadiusRatio?: number;
  outerRadiusRatio?: number;
  segments?: number;
}

export interface DungeonArenaAuraVisualDescriptor {
  readonly wireframe: false;
  readonly hasVerticalCage: false;
  readonly depthWrite: false;
  readonly transparent: true;
  readonly heightY: number;
  readonly innerRadius: number;
  readonly outerRadius: number;
  readonly opacity: number;
  readonly colorHex: string;
  readonly segments: number;
}

function clampFinite(value: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
}

function resolveValidHexColor(hex: string | undefined, fallback: string): string {
  if (typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return hex.trim();
  }
  return fallback;
}

/**
 * Produces a strictly bounded, flat ground-level aura ring descriptor for the dungeon arena.
 * Guarantees:
 * - `wireframe: false`
 * - `hasVerticalCage: false`
 * - `depthWrite: false`
 * - `heightY` within [0.02, 0.06] (always <= 0.1)
 * - `opacity` within [0.08, 0.28]
 */
export function createDungeonArenaAuraVisualDescriptor(
  input?: DungeonArenaAuraVisualInput | null,
): DungeonArenaAuraVisualDescriptor {
  const safeInput = input && typeof input === 'object' ? input : {};
  const arenaRadius = clampFinite(
    safeInput.arenaRadius,
    DUNGEON_ARENA_AURA_LIMITS.MIN_ARENA_RADIUS,
    DUNGEON_ARENA_AURA_LIMITS.MAX_ARENA_RADIUS,
    DUNGEON_ARENA_AURA_LIMITS.DEFAULT_ARENA_RADIUS,
  );
  const innerRatio = clampFinite(safeInput.innerRadiusRatio, 0.3, 0.85, 0.58);
  const outerRatio = clampFinite(
    safeInput.outerRadiusRatio,
    Math.min(0.95, innerRatio + 0.06),
    0.98,
    Math.max(innerRatio + 0.1, 0.68),
  );

  const innerRadius = Number((arenaRadius * innerRatio).toFixed(4));
  const outerRadius = Number((arenaRadius * Math.max(outerRatio, innerRatio + 0.05)).toFixed(4));
  const heightY = Number(
    clampFinite(
      safeInput.heightY,
      DUNGEON_ARENA_AURA_LIMITS.MIN_HEIGHT_Y,
      DUNGEON_ARENA_AURA_LIMITS.MAX_HEIGHT_Y,
      DUNGEON_ARENA_AURA_LIMITS.DEFAULT_HEIGHT_Y,
    ).toFixed(4),
  );
  const opacity = Number(
    clampFinite(
      safeInput.opacity,
      DUNGEON_ARENA_AURA_LIMITS.MIN_OPACITY,
      DUNGEON_ARENA_AURA_LIMITS.MAX_OPACITY,
      DUNGEON_ARENA_AURA_LIMITS.DEFAULT_OPACITY,
    ).toFixed(4),
  );
  const segments = Math.round(
    clampFinite(
      safeInput.segments,
      DUNGEON_ARENA_AURA_LIMITS.MIN_SEGMENTS,
      DUNGEON_ARENA_AURA_LIMITS.MAX_SEGMENTS,
      DUNGEON_ARENA_AURA_LIMITS.DEFAULT_SEGMENTS,
    ),
  );
  const colorHex = resolveValidHexColor(
    safeInput.colorHex,
    DUNGEON_ARENA_AURA_LIMITS.DEFAULT_COLOR_HEX,
  );

  return {
    wireframe: false,
    hasVerticalCage: false,
    depthWrite: false,
    transparent: true,
    heightY,
    innerRadius,
    outerRadius,
    opacity,
    colorHex,
    segments,
  };
}
