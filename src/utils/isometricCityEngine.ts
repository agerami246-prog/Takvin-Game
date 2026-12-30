export const TILE_WIDTH = 96;
export const TILE_HEIGHT = 48;
export const ISO_GRID_SIZE = 28;
export const ISO_MIN_ZOOM = 0.45;
export const ISO_MAX_ZOOM = 2.2;
export const ISO_DEFAULT_ZOOM = 1;

export interface IsoGridPoint {
  gx: number;
  gy: number;
}

export interface IsoScreenPoint {
  sx: number;
  sy: number;
}

export interface IsoCameraState {
  panX: number;
  panY: number;
  zoom: number;
}

export type IsoBuildingKind =
  | 'town_hall'
  | 'house'
  | 'blacksmith'
  | 'market'
  | 'farm'
  | 'barracks'
  | 'academy'
  | 'watermill'
  | 'empty_plot'
  | 'wall_tower'
  | 'tree'
  | 'bridge';

export interface IsoRenderableEntity {
  id: string;
  kind: IsoBuildingKind;
  gx: number;
  gy: number;
  footprintW: number;
  footprintH: number;
  level: number;
  spriteKey: string;
  interactive: boolean;
  slotIndex?: number;
  labelFa?: string;
  labelEn?: string;
  isGuidanceTarget?: boolean;
}

export interface IsoCityWorker {
  id: string;
  role: 'blacksmith' | 'builder' | 'farmer' | 'hunter' | 'villager';
  homeGx: number;
  homeGy: number;
  targetGx: number;
  targetGy: number;
  speed: number;
  tier: number;
  cloakHex: string;
}

export interface IsoCitySceneLayout {
  gridSize: number;
  riverTiles: IsoGridPoint[];
  roadTiles: IsoGridPoint[];
  entities: IsoRenderableEntity[];
  workers: IsoCityWorker[];
}

export interface IsoCityLayoutInput {
  cityLevel?: number;
  population?: number;
  buildings?: Array<{ id: string; type: string; level: number; slotIndex?: number }>;
  emptyPlotCount?: number;
  guidanceTargetKind?: IsoBuildingKind | null;
  seed?: number;
}

const VALID_BUILDING_KINDS = new Set<IsoBuildingKind>([
  'town_hall',
  'house',
  'blacksmith',
  'market',
  'farm',
  'barracks',
  'academy',
  'watermill',
  'empty_plot',
  'wall_tower',
  'tree',
  'bridge',
]);

const GRID_CENTER = ISO_GRID_SIZE * 0.5;
const HALF_TILE_W = TILE_WIDTH * 0.5;
const HALF_TILE_H = TILE_HEIGHT * 0.5;

function safeFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function createSeededRng(seed: number): () => number {
  let state = (Math.floor(safeFinite(seed, 101)) >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sanitizeViewportDimension(val: number): number {
  const finite = safeFinite(val, 0);
  return finite > 0 ? finite : 0;
}

export function clampIsoCamera(camera?: Partial<IsoCameraState> | null): IsoCameraState {
  const panX = clamp(safeFinite(camera?.panX, 0), -4000, 4000);
  const panY = clamp(safeFinite(camera?.panY, 0), -4000, 4000);
  const zoom = clamp(safeFinite(camera?.zoom, ISO_DEFAULT_ZOOM), ISO_MIN_ZOOM, ISO_MAX_ZOOM);
  return { panX, panY, zoom };
}

export function isoGridToScreen(
  gx: number,
  gy: number,
  camera: Partial<IsoCameraState> | null | undefined,
  viewportW: number,
  viewportH: number
): IsoScreenPoint {
  const safeGx = safeFinite(gx, 0);
  const safeGy = safeFinite(gy, 0);
  const cam = clampIsoCamera(camera);
  const vw = sanitizeViewportDimension(viewportW);
  const vh = sanitizeViewportDimension(viewportH);

  const dx = safeGx - GRID_CENTER;
  const dy = safeGy - GRID_CENTER;

  const sx = vw * 0.5 + (dx - dy) * HALF_TILE_W * cam.zoom + cam.panX;
  const sy = vh * 0.5 + (dx + dy) * HALF_TILE_H * cam.zoom + cam.panY;

  return { sx, sy };
}

export function isoScreenToGrid(
  sx: number,
  sy: number,
  camera: Partial<IsoCameraState> | null | undefined,
  viewportW: number,
  viewportH: number
): IsoGridPoint {
  const safeSx = safeFinite(sx, 0);
  const safeSy = safeFinite(sy, 0);
  const cam = clampIsoCamera(camera);
  const vw = sanitizeViewportDimension(viewportW);
  const vh = sanitizeViewportDimension(viewportH);

  const nx = (safeSx - vw * 0.5 - cam.panX) / (HALF_TILE_W * cam.zoom);
  const ny = (safeSy - vh * 0.5 - cam.panY) / (HALF_TILE_H * cam.zoom);

  const dx = (nx + ny) * 0.5;
  const dy = (ny - nx) * 0.5;

  return {
    gx: dx + GRID_CENTER,
    gy: dy + GRID_CENTER,
  };
}

export function sortIsoEntitiesByDepth(
  entities: readonly IsoRenderableEntity[] | null | undefined
): IsoRenderableEntity[] {
  if (!Array.isArray(entities) || entities.length === 0) {
    return [];
  }

  return [...entities].sort((a, b) => {
    const depthA = safeFinite(a.gx, 0) + safeFinite(a.gy, 0);
    const depthB = safeFinite(b.gx, 0) + safeFinite(b.gy, 0);
    if (depthA !== depthB) return depthA - depthB;

    const gxA = safeFinite(a.gx, 0);
    const gxB = safeFinite(b.gx, 0);
    if (gxA !== gxB) return gxA - gxB;

    return String(a.id ?? '').localeCompare(String(b.id ?? ''));
  });
}

export function resolveIsoSpritePath(kind: IsoBuildingKind, level: number): string {
  const safeKind: IsoBuildingKind = VALID_BUILDING_KINDS.has(kind) ? kind : 'house';
  const safeLevel = Math.round(clamp(safeFinite(level, 1), 1, 5));
  return `/assets/iso/${safeKind}_lv${safeLevel}.png`;
}

function makeSpriteKey(kind: IsoBuildingKind, level: number): string {
  const safeKind: IsoBuildingKind = VALID_BUILDING_KINDS.has(kind) ? kind : 'house';
  const safeLevel = Math.round(clamp(safeFinite(level, 1), 1, 5));
  return `${safeKind}_lv${safeLevel}`;
}

function normalizeBuildingKind(rawType: unknown): IsoBuildingKind {
  if (typeof rawType !== 'string') return 'house';
  const normalized = rawType.trim().toLowerCase();
  if (VALID_BUILDING_KINDS.has(normalized as IsoBuildingKind)) {
    return normalized as IsoBuildingKind;
  }
  if (normalized.includes('hall') || normalized.includes('citadel') || normalized.includes('palace')) {
    return 'town_hall';
  }
  if (normalized.includes('smith') || normalized.includes('forge') || normalized.includes('armory')) {
    return 'blacksmith';
  }
  if (normalized.includes('market') || normalized.includes('bazaar') || normalized.includes('trade')) {
    return 'market';
  }
  if (normalized.includes('farm') || normalized.includes('granary') || normalized.includes('wheat')) {
    return 'farm';
  }
  if (normalized.includes('barrack') || normalized.includes('garrison') || normalized.includes('training')) {
    return 'barracks';
  }
  if (normalized.includes('academ') || normalized.includes('library') || normalized.includes('temple') || normalized.includes('sect')) {
    return 'academy';
  }
  if (normalized.includes('mill') || normalized.includes('water')) {
    return 'watermill';
  }
  if (normalized.includes('tower') || normalized.includes('wall')) {
    return 'wall_tower';
  }
  return 'house';
}

const KIND_LABELS: Record<IsoBuildingKind, { fa: string; en: string }> = {
  town_hall: { fa: 'تالار شهر', en: 'Town Hall' },
  house: { fa: 'خانه مسکونی', en: 'Cottage' },
  blacksmith: { fa: 'آهنگری', en: 'Blacksmith' },
  market: { fa: 'بازارچه', en: 'Market' },
  farm: { fa: 'مزرعه گندم', en: 'Wheat Farm' },
  barracks: { fa: 'پادگان', en: 'Barracks' },
  academy: { fa: 'آکادمی', en: 'Academy' },
  watermill: { fa: 'آسیاب آبی', en: 'Watermill' },
  empty_plot: { fa: 'زمین ساخت', en: 'Build Plot' },
  wall_tower: { fa: 'برج نگهبانی', en: 'Watchtower' },
  tree: { fa: 'درخت', en: 'Tree' },
  bridge: { fa: 'پل سنگی', en: 'Stone Bridge' },
};

const HUB_SLOTS: Array<{ gx: number; gy: number; w: number; h: number }> = [
  { gx: 10, gy: 11, w: 2, h: 2 },
  { gx: 16, gy: 11, w: 2, h: 2 },
  { gx: 10, gy: 15, w: 2, h: 2 },
  { gx: 16, gy: 15, w: 2, h: 2 },
  { gx: 10, gy: 8, w: 2, h: 2 },
  { gx: 16, gy: 8, w: 2, h: 2 },
  { gx: 7, gy: 11, w: 2, h: 2 },
  { gx: 19, gy: 11, w: 2, h: 2 },
  { gx: 7, gy: 15, w: 2, h: 2 },
  { gx: 19, gy: 15, w: 2, h: 2 },
  { gx: 13, gy: 7, w: 2, h: 2 },
  { gx: 10, gy: 18, w: 2, h: 2 },
];

const EXTRA_PLOT_SLOTS: Array<{ gx: number; gy: number }> = [
  { gx: 16, gy: 18 },
  { gx: 11, gy: 5 },
  { gx: 16, gy: 5 },
  { gx: 5, gy: 11 },
  { gx: 21, gy: 11 },
  { gx: 5, gy: 15 },
  { gx: 21, gy: 15 },
  { gx: 8, gy: 18 },
  { gx: 19, gy: 18 },
  { gx: 7, gy: 8 },
  { gx: 19, gy: 8 },
  { gx: 14, gy: 18 },
];

function tileKey(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

function markFootprint(occupied: Set<string>, gx: number, gy: number, w: number, h: number): void {
  for (let dx = 0; dx < w; dx++) {
    for (let dy = 0; dy < h; dy++) {
      occupied.add(tileKey(gx + dx, gy + dy));
    }
  }
}

function isFootprintFree(occupied: Set<string>, gx: number, gy: number, w: number, h: number): boolean {
  for (let dx = 0; dx < w; dx++) {
    for (let dy = 0; dy < h; dy++) {
      if (occupied.has(tileKey(gx + dx, gy + dy))) return false;
    }
  }
  return true;
}

export function buildIsoCitySceneLayout(input: IsoCityLayoutInput = {}): IsoCitySceneLayout {
  const rawCityLevel = Math.max(1, Math.floor(safeFinite(input?.cityLevel, 1)));
  const clampedVisualLevel = Math.round(clamp(rawCityLevel, 1, 5));
  const population = Math.max(0, Math.floor(safeFinite(input?.population, 25)));
  const emptyPlotCount = Math.round(clamp(safeFinite(input?.emptyPlotCount, 3), 0, 12));
  const seed = Math.floor(safeFinite(input?.seed, 101));
  const rng = createSeededRng(seed);
  const guidanceTargetKind = input?.guidanceTargetKind ?? null;

  const occupied = new Set<string>();
  const riverTileSet = new Set<string>();
  const riverTiles: IsoGridPoint[] = [];

  // Scenic curving river along the front-left valley edge (gy ~ 21..23)
  for (let gx = 0; gx < ISO_GRID_SIZE; gx++) {
    const curveOffset = Math.round(Math.sin(gx * 0.28) * 1.1);
    const baseGy = 22 + curveOffset;
    for (let w = 0; w < 2; w++) {
      const gy = clamp(baseGy + w, 19, ISO_GRID_SIZE - 2);
      const key = tileKey(gx, gy);
      if (!riverTileSet.has(key)) {
        riverTileSet.add(key);
        riverTiles.push({ gx, gy });
        occupied.add(key);
      }
    }
  }

  // Warm cobblestone main avenues & central plaza
  const roadTileSet = new Set<string>();
  const roadTiles: IsoGridPoint[] = [];
  const addRoad = (gx: number, gy: number) => {
    if (gx < 0 || gy < 0 || gx >= ISO_GRID_SIZE || gy >= ISO_GRID_SIZE) return;
    const key = tileKey(gx, gy);
    if (riverTileSet.has(key) || roadTileSet.has(key)) return;
    roadTileSet.add(key);
    roadTiles.push({ gx, gy });
    occupied.add(key);
  };

  // Central plaza perimeter & square
  for (let gx = 12; gx <= 15; gx++) {
    for (let gy = 12; gy <= 15; gy++) {
      addRoad(gx, gy);
    }
  }
  // North-South & East-West avenues
  for (let i = 3; i <= 25; i++) {
    addRoad(13, i);
    addRoad(14, i);
    addRoad(i, 13);
    addRoad(i, 14);
  }
  // Neighborhood ring avenues
  for (let i = 6; i <= 21; i++) {
    addRoad(9, i);
    addRoad(18, i);
    addRoad(i, 9);
    addRoad(i, 18);
  }

  const entities: IsoRenderableEntity[] = [];

  // Central Town Hall (2x2 at 13, 13)
  markFootprint(occupied, 13, 13, 2, 2);
  entities.push({
    id: 'town_hall',
    kind: 'town_hall',
    gx: 13,
    gy: 13,
    footprintW: 2,
    footprintH: 2,
    level: clampedVisualLevel,
    spriteKey: makeSpriteKey('town_hall', clampedVisualLevel),
    interactive: true,
    labelFa: KIND_LABELS.town_hall.fa,
    labelEn: KIND_LABELS.town_hall.en,
  });

  // Stone Bridge across the river along the central avenue (gx 13..14)
  const bridgeGy = 22 + Math.round(Math.sin(13 * 0.28) * 1.1);
  entities.push({
    id: 'river_bridge',
    kind: 'bridge',
    gx: 13,
    gy: bridgeGy,
    footprintW: 2,
    footprintH: 2,
    level: clampedVisualLevel,
    spriteKey: makeSpriteKey('bridge', clampedVisualLevel),
    interactive: false,
    labelFa: KIND_LABELS.bridge.fa,
    labelEn: KIND_LABELS.bridge.en,
  });

  // Process player buildings into plaza slots
  const inputBuildings = Array.isArray(input?.buildings) ? input.buildings : [];
  const presentKinds = new Set<IsoBuildingKind>(['town_hall']);
  let nextHubSlotIdx = 0;

  const findNextFreeSlot = (preferWatermill = false): { gx: number; gy: number; w: number; h: number } | null => {
    if (preferWatermill) {
      const millGx = 10;
      const millGy = clamp(bridgeGy - 2, 18, 20);
      if (isFootprintFree(occupied, millGx, millGy, 2, 2)) {
        return { gx: millGx, gy: millGy, w: 2, h: 2 };
      }
    }
    while (nextHubSlotIdx < HUB_SLOTS.length) {
      const candidate = HUB_SLOTS[nextHubSlotIdx++];
      if (isFootprintFree(occupied, candidate.gx, candidate.gy, candidate.w, candidate.h)) {
        return candidate;
      }
    }
    for (const extra of EXTRA_PLOT_SLOTS) {
      if (isFootprintFree(occupied, extra.gx, extra.gy, 2, 2)) {
        return { gx: extra.gx, gy: extra.gy, w: 2, h: 2 };
      }
    }
    return null;
  };

  for (let i = 0; i < inputBuildings.length; i++) {
    const b = inputBuildings[i];
    if (!b || typeof b !== 'object') continue;
    const kind = normalizeBuildingKind(b.type);
    const level = Math.round(clamp(safeFinite(b.level, 1), 1, 5));

    if (kind === 'town_hall') {
      // Upgrade town hall entity level if provided explicitly
      entities[0].id = typeof b.id === 'string' && b.id.trim() ? b.id : 'town_hall';
      entities[0].level = Math.max(entities[0].level, level);
      entities[0].spriteKey = makeSpriteKey('town_hall', entities[0].level);
      if (typeof b.slotIndex === 'number' && Number.isFinite(b.slotIndex)) {
        entities[0].slotIndex = b.slotIndex;
      }
      continue;
    }

    const slot = findNextFreeSlot(kind === 'watermill');
    if (!slot) continue;

    markFootprint(occupied, slot.gx, slot.gy, slot.w, slot.h);
    presentKinds.add(kind);
    entities.push({
      id: typeof b.id === 'string' && b.id.trim() ? b.id : `building_${i}`,
      kind,
      gx: slot.gx,
      gy: slot.gy,
      footprintW: slot.w,
      footprintH: slot.h,
      level,
      spriteKey: makeSpriteKey(kind, level),
      interactive: true,
      slotIndex: typeof b.slotIndex === 'number' && Number.isFinite(b.slotIndex) ? b.slotIndex : i,
      labelFa: KIND_LABELS[kind].fa,
      labelEn: KIND_LABELS[kind].en,
    });
  }

  // Ensure concrete animated profession hubs always exist in the valley
  const essentialHubs: IsoBuildingKind[] = ['blacksmith', 'market', 'farm', 'watermill'];
  for (const hubKind of essentialHubs) {
    if (presentKinds.has(hubKind)) continue;
    const slot = findNextFreeSlot(hubKind === 'watermill');
    if (!slot) continue;
    markFootprint(occupied, slot.gx, slot.gy, slot.w, slot.h);
    presentKinds.add(hubKind);
    entities.push({
      id: `hub_${hubKind}`,
      kind: hubKind,
      gx: slot.gx,
      gy: slot.gy,
      footprintW: slot.w,
      footprintH: slot.h,
      level: clampedVisualLevel,
      spriteKey: makeSpriteKey(hubKind, clampedVisualLevel),
      interactive: true,
      labelFa: KIND_LABELS[hubKind].fa,
      labelEn: KIND_LABELS[hubKind].en,
    });
  }

  // Add clickable empty_plot pads around the plaza
  let plotsPlaced = 0;
  for (const candidate of [...HUB_SLOTS.slice(nextHubSlotIdx), ...EXTRA_PLOT_SLOTS]) {
    if (plotsPlaced >= emptyPlotCount) break;
    if (!isFootprintFree(occupied, candidate.gx, candidate.gy, 2, 2)) continue;
    markFootprint(occupied, candidate.gx, candidate.gy, 2, 2);
    entities.push({
      id: `empty_plot_${plotsPlaced}`,
      kind: 'empty_plot',
      gx: candidate.gx,
      gy: candidate.gy,
      footprintW: 2,
      footprintH: 2,
      level: 1,
      spriteKey: makeSpriteKey('empty_plot', 1),
      interactive: true,
      slotIndex: plotsPlaced,
      labelFa: KIND_LABELS.empty_plot.fa,
      labelEn: KIND_LABELS.empty_plot.en,
    });
    plotsPlaced++;
  }

  // Perimeter wall_tower ramparts unlocked at City Level 3+
  if (rawCityLevel >= 3) {
    const towerPositions: IsoGridPoint[] = [
      { gx: 3, gy: 3 },
      { gx: 12, gy: 3 },
      { gx: 15, gy: 3 },
      { gx: 24, gy: 3 },
      { gx: 3, gy: 12 },
      { gx: 3, gy: 15 },
      { gx: 24, gy: 12 },
      { gx: 24, gy: 15 },
      { gx: 3, gy: 19 },
      { gx: 24, gy: 19 },
    ];
    for (let i = 0; i < towerPositions.length; i++) {
      const pos = towerPositions[i];
      if (!isFootprintFree(occupied, pos.gx, pos.gy, 1, 1)) continue;
      markFootprint(occupied, pos.gx, pos.gy, 1, 1);
      entities.push({
        id: `wall_tower_${i}`,
        kind: 'wall_tower',
        gx: pos.gx,
        gy: pos.gy,
        footprintW: 1,
        footprintH: 1,
        level: clampedVisualLevel,
        spriteKey: makeSpriteKey('wall_tower', clampedVisualLevel),
        interactive: false,
        labelFa: KIND_LABELS.wall_tower.fa,
        labelEn: KIND_LABELS.wall_tower.en,
      });
    }
  }

  // Lush perimeter tree groves framing the valley seamlessly (placed early on outer rim & riverbank)
  const treeCandidates: IsoGridPoint[] = [];
  for (let gx = -2; gx <= ISO_GRID_SIZE + 1; gx++) {
    for (let gy = -2; gy <= ISO_GRID_SIZE + 1; gy++) {
      const isOuterRim = gx <= 1 || gx >= ISO_GRID_SIZE - 2 || gy <= 1 || gy >= ISO_GRID_SIZE - 2;
      const isRiverBank = gy >= 20 && !riverTileSet.has(tileKey(gx, gy)) && !roadTileSet.has(tileKey(gx, gy));
      if (!isOuterRim && !isRiverBank) continue;
      if (roadTileSet.has(tileKey(gx, gy)) || riverTileSet.has(tileKey(gx, gy))) continue;
      if (occupied.has(tileKey(gx, gy))) continue;
      treeCandidates.push({ gx, gy });
    }
  }
  // Deterministically place lush groves (~42% of rim/riverbank tiles)
  let treeIndex = 0;
  for (const pt of treeCandidates) {
    const roll = rng();
    if (roll < 0.44) {
      if (pt.gx >= 0 && pt.gx < ISO_GRID_SIZE && pt.gy >= 0 && pt.gy < ISO_GRID_SIZE) {
        occupied.add(tileKey(pt.gx, pt.gy));
      }
      const treeLevel = 1 + Math.floor(rng() * 3);
      entities.push({
        id: `tree_${treeIndex++}`,
        kind: 'tree',
        gx: pt.gx,
        gy: pt.gy,
        footprintW: 1,
        footprintH: 1,
        level: treeLevel,
        spriteKey: makeSpriteKey('tree', treeLevel),
        interactive: false,
      });
    }
  }

  // Scalable urban neighborhood houses: 40 at Lv.1 up to 220+ at higher levels / population
  const targetHouseCount = Math.round(
    clamp(
      40 + (rawCityLevel - 1) * 48 + Math.floor(Math.min(1800, population) / 18),
      40,
      260
    )
  );

  // Collect all free interior neighborhood cells sorted by distance to city center so growth radiates naturally outward
  const neighborhoodCells: Array<{ gx: number; gy: number; dist: number; tie: number }> = [];
  for (let gx = 2; gx <= ISO_GRID_SIZE - 3; gx++) {
    for (let gy = 2; gy <= 20; gy++) {
      if (occupied.has(tileKey(gx, gy))) continue;
      const dist = Math.hypot(gx - 13.5, gy - 13.5);
      neighborhoodCells.push({ gx, gy, dist, tie: rng() });
    }
  }
  neighborhoodCells.sort((a, b) => {
    const bucketA = Math.floor(a.dist * 1.5);
    const bucketB = Math.floor(b.dist * 1.5);
    if (bucketA !== bucketB) return bucketA - bucketB;
    return a.tie - b.tie;
  });

  const houseCount = Math.min(targetHouseCount, neighborhoodCells.length);
  for (let i = 0; i < houseCount; i++) {
    const cell = neighborhoodCells[i];
    occupied.add(tileKey(cell.gx, cell.gy));
    const houseLevel = Math.round(clamp(1 + Math.floor(rng() * clampedVisualLevel), 1, 5));
    entities.push({
      id: `house_${i}`,
      kind: 'house',
      gx: cell.gx,
      gy: cell.gy,
      footprintW: 1,
      footprintH: 1,
      level: houseLevel,
      spriteKey: makeSpriteKey('house', houseLevel),
      interactive: false,
    });
  }

  // Flag guidance target if requested
  if (guidanceTargetKind) {
    const targetEntity = entities.find((e) => e.interactive && e.kind === guidanceTargetKind);
    if (targetEntity) {
      targetEntity.isGuidanceTarget = true;
    }
  }

  // Animated profession workers & ranked hunters
  const workerCount = Math.round(clamp(8 + (rawCityLevel - 1) * 4 + Math.floor(population / 40), 8, 28));
  const roles: IsoCityWorker['role'][] = ['blacksmith', 'builder', 'farmer', 'hunter', 'villager'];
  const cloaks: Record<IsoCityWorker['role'], string[]> = {
    blacksmith: ['#9a3412', '#b45309'],
    builder: ['#1d4ed8', '#0369a1'],
    farmer: ['#15803d', '#4d7c0f'],
    hunter: ['#6d28d9', '#be123c'],
    villager: ['#475569', '#78350f', '#0f766e'],
  };

  const blacksmithEntity = entities.find((e) => e.kind === 'blacksmith');
  const farmEntity = entities.find((e) => e.kind === 'farm');
  const marketEntity = entities.find((e) => e.kind === 'market');

  const workers: IsoCityWorker[] = [];
  for (let i = 0; i < workerCount; i++) {
    const role = roles[i % roles.length];
    let homeGx = 13 + ((i % 3) - 1);
    let homeGy = 14 + ((i % 2) === 0 ? 0 : 1);
    let targetGx = 14;
    let targetGy = 20;

    if (role === 'blacksmith' && blacksmithEntity) {
      homeGx = blacksmithEntity.gx + 1;
      homeGy = blacksmithEntity.gy + 1;
      targetGx = 13;
      targetGy = 14;
    } else if (role === 'farmer' && farmEntity) {
      homeGx = farmEntity.gx + 0.5;
      homeGy = farmEntity.gy + 0.5;
      targetGx = marketEntity ? marketEntity.gx + 1 : 14;
      targetGy = marketEntity ? marketEntity.gy + 1 : 14;
    } else if (role === 'builder') {
      homeGx = 13.5;
      homeGy = 12.5;
      targetGx = 9 + Math.floor(rng() * 9);
      targetGy = 9 + Math.floor(rng() * 9);
    } else if (role === 'hunter') {
      homeGx = 13.5;
      homeGy = 15.5;
      targetGx = 13.5;
      targetGy = bridgeGy + 1;
    } else {
      const roadSample = roadTiles.length > 0 ? roadTiles[Math.floor(rng() * roadTiles.length)] : { gx: 13, gy: 13 };
      const roadTarget = roadTiles.length > 0 ? roadTiles[Math.floor(rng() * roadTiles.length)] : { gx: 14, gy: 14 };
      homeGx = roadSample.gx + 0.5;
      homeGy = roadSample.gy + 0.5;
      targetGx = roadTarget.gx + 0.5;
      targetGy = roadTarget.gy + 0.5;
    }

    const palette = cloaks[role];
    workers.push({
      id: `worker_${i}`,
      role,
      homeGx,
      homeGy,
      targetGx,
      targetGy,
      speed: Number((0.42 + rng() * 0.58).toFixed(2)),
      tier: Math.round(clamp(1 + Math.floor(rng() * (rawCityLevel * 2)), 1, 10)),
      cloakHex: palette[i % palette.length],
    });
  }

  return {
    gridSize: ISO_GRID_SIZE,
    riverTiles,
    roadTiles,
    entities: sortIsoEntitiesByDepth(entities),
    workers,
  };
}

export function pickIsoEntityAtScreenPoint(
  sx: number,
  sy: number,
  layout: IsoCitySceneLayout | null | undefined,
  camera: Partial<IsoCameraState> | null | undefined,
  viewportW: number,
  viewportH: number
): IsoRenderableEntity | null {
  if (!Number.isFinite(sx) || !Number.isFinite(sy)) return null;
  if (!layout || !Array.isArray(layout.entities) || layout.entities.length === 0) return null;

  const cam = clampIsoCamera(camera);
  const gridPoint = isoScreenToGrid(sx, sy, cam, viewportW, viewportH);
  const sorted = sortIsoEntitiesByDepth(layout.entities);

  for (let i = sorted.length - 1; i >= 0; i--) {
    const entity = sorted[i];
    if (!entity || !entity.interactive) continue;

    const fw = Math.max(1, safeFinite(entity.footprintW, 1));
    const fh = Math.max(1, safeFinite(entity.footprintH, 1));

    // 1. Exact footprint diamond test
    const inFootprint =
      gridPoint.gx >= entity.gx &&
      gridPoint.gx <= entity.gx + fw &&
      gridPoint.gy >= entity.gy &&
      gridPoint.gy <= entity.gy + fh;

    if (inFootprint) {
      return entity;
    }

    // 2. Vertical facade hit test for 2.5D structures (not flat empty_plot pads)
    if (entity.kind !== 'empty_plot') {
      const centerGx = entity.gx + fw * 0.5;
      const centerGy = entity.gy + fh * 0.5;
      const baseScreen = isoGridToScreen(centerGx, centerGy, cam, viewportW, viewportH);

      const levelBonus = clamp(safeFinite(entity.level, 1), 1, 5) * 6;
      const structureHeight =
        (entity.kind === 'town_hall' || entity.kind === 'academy' ? 78 : 54) + levelBonus;
      const halfWidthPx = fw * HALF_TILE_W * 0.85 * cam.zoom;
      const topY = baseScreen.sy - structureHeight * cam.zoom;
      const bottomY = baseScreen.sy + fh * HALF_TILE_H * 0.35 * cam.zoom;

      if (
        sx >= baseScreen.sx - halfWidthPx &&
        sx <= baseScreen.sx + halfWidthPx &&
        sy >= topY &&
        sy <= bottomY
      ) {
        return entity;
      }
    }
  }

  return null;
}
