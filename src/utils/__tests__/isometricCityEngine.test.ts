import { describe, expect, it } from 'vitest';
import {
  buildIsoCitySceneLayout,
  clampIsoCamera,
  ISO_MAX_ZOOM,
  ISO_MIN_ZOOM,
  isoGridToScreen,
  isoScreenToGrid,
  pickIsoEntityAtScreenPoint,
  resolveIsoSpritePath,
  sortIsoEntitiesByDepth,
  type IsoRenderableEntity,
} from '../isometricCityEngine';

describe('isometricCityEngine', () => {
  it('1. isoGridToScreen and isoScreenToGrid are exact inverses across zoom and pan offsets', () => {
    const cameras = [
      { panX: 0, panY: 0, zoom: 1 },
      { panX: 145.5, panY: -82.25, zoom: 0.65 },
      { panX: -310, panY: 220, zoom: 1.85 },
    ];
    const points = [
      { gx: 0, gy: 0 },
      { gx: 14, gy: 14 },
      { gx: 7.5, gy: 19.25 },
      { gx: 26, gy: 4 },
    ];

    for (const camera of cameras) {
      for (const pt of points) {
        const screen = isoGridToScreen(pt.gx, pt.gy, camera, 1280, 720);
        const roundTrip = isoScreenToGrid(screen.sx, screen.sy, camera, 1280, 720);
        expect(roundTrip.gx).toBeCloseTo(pt.gx, 8);
        expect(roundTrip.gy).toBeCloseTo(pt.gy, 8);
      }
    }
  });

  it('2. clampIsoCamera bounds zoom strictly within 0.45..2.2 and guards NaN/Infinity', () => {
    expect(clampIsoCamera({ zoom: 0.1 }).zoom).toBe(ISO_MIN_ZOOM);
    expect(clampIsoCamera({ zoom: 5.5 }).zoom).toBe(ISO_MAX_ZOOM);

    const guarded = clampIsoCamera({
      panX: Number.NaN,
      panY: Number.POSITIVE_INFINITY,
      zoom: Number.NaN,
    });
    expect(Number.isFinite(guarded.panX)).toBe(true);
    expect(Number.isFinite(guarded.panY)).toBe(true);
    expect(guarded.zoom).toBe(1);
  });

  it('3. sortIsoEntitiesByDepth sorts back-to-front by gx + gy without mutating the input array', () => {
    const makeEntity = (id: string, gx: number, gy: number): IsoRenderableEntity => ({
      id,
      kind: 'house',
      gx,
      gy,
      footprintW: 1,
      footprintH: 1,
      level: 1,
      spriteKey: 'house_lv1',
      interactive: false,
    });

    const original = [
      makeEntity('front', 15, 16), // sum 31
      makeEntity('back', 3, 4), // sum 7
      makeEntity('mid_b', 10, 8), // sum 18, gx 10
      makeEntity('mid_a', 6, 12), // sum 18, gx 6
    ];
    const snapshot = original.map((e) => e.id);

    const sorted = sortIsoEntitiesByDepth(original);
    expect(original.map((e) => e.id)).toEqual(snapshot);
    expect(sorted.map((e) => e.id)).toEqual(['back', 'mid_a', 'mid_b', 'front']);
  });

  it('4. resolveIsoSpritePath generates clean deterministic paths and clamps level 1..5', () => {
    expect(resolveIsoSpritePath('town_hall', 3)).toBe('/assets/iso/town_hall_lv3.png');
    expect(resolveIsoSpritePath('blacksmith', 0)).toBe('/assets/iso/blacksmith_lv1.png');
    expect(resolveIsoSpritePath('academy', 99)).toBe('/assets/iso/academy_lv5.png');
    expect(resolveIsoSpritePath('farm', Number.NaN)).toBe('/assets/iso/farm_lv1.png');
  });

  it('5. buildIsoCitySceneLayout includes river, bridge, cobblestone plaza, hubs, trees, and workers', () => {
    const layout = buildIsoCitySceneLayout({
      cityLevel: 2,
      population: 120,
      buildings: [{ id: 'b1', type: 'barracks', level: 2, slotIndex: 0 }],
      emptyPlotCount: 3,
    });

    expect(layout.gridSize).toBe(28);
    expect(layout.riverTiles.length).toBeGreaterThan(20);
    expect(layout.roadTiles.length).toBeGreaterThan(40);
    expect(layout.workers.length).toBeGreaterThanOrEqual(8);

    const kinds = new Set(layout.entities.map((e) => e.kind));
    expect(kinds.has('town_hall')).toBe(true);
    expect(kinds.has('bridge')).toBe(true);
    expect(kinds.has('blacksmith')).toBe(true);
    expect(kinds.has('market')).toBe(true);
    expect(kinds.has('farm')).toBe(true);
    expect(kinds.has('watermill')).toBe(true);
    expect(kinds.has('barracks')).toBe(true);
    expect(kinds.has('empty_plot')).toBe(true);
    expect(kinds.has('tree')).toBe(true);
  });

  it('6. higher cityLevel and population increase house density and unlock wall_tower fortifications at Lv.3+', () => {
    const lv1 = buildIsoCitySceneLayout({ cityLevel: 1, population: 20, seed: 77 });
    const lv5 = buildIsoCitySceneLayout({ cityLevel: 5, population: 1200, seed: 77 });

    const lv1Houses = lv1.entities.filter((e) => e.kind === 'house').length;
    const lv5Houses = lv5.entities.filter((e) => e.kind === 'house').length;
    const lv1Towers = lv1.entities.filter((e) => e.kind === 'wall_tower').length;
    const lv5Towers = lv5.entities.filter((e) => e.kind === 'wall_tower').length;

    expect(lv1Houses).toBeGreaterThanOrEqual(40);
    expect(lv5Houses).toBeGreaterThanOrEqual(220);
    expect(lv5Houses).toBeGreaterThan(lv1Houses);
    expect(lv1Towers).toBe(0);
    expect(lv5Towers).toBeGreaterThan(0);
  });

  it('7. guidanceTargetKind flags the matching interactive entity with isGuidanceTarget = true', () => {
    const layout = buildIsoCitySceneLayout({
      cityLevel: 1,
      population: 30,
      emptyPlotCount: 2,
      guidanceTargetKind: 'blacksmith',
    });

    const flagged = layout.entities.filter((e) => e.isGuidanceTarget);
    expect(flagged).toHaveLength(1);
    expect(flagged[0].kind).toBe('blacksmith');
    expect(flagged[0].interactive).toBe(true);
  });

  it('8. pickIsoEntityAtScreenPoint picks frontmost interactive entity and ignores decorative trees/houses', () => {
    const customEntities: IsoRenderableEntity[] = [
      {
        id: 'market_back',
        kind: 'market',
        gx: 10,
        gy: 10,
        footprintW: 2,
        footprintH: 2,
        level: 2,
        spriteKey: 'market_lv2',
        interactive: true,
      },
      {
        id: 'town_hall_front',
        kind: 'town_hall',
        gx: 10.6,
        gy: 10.6,
        footprintW: 2,
        footprintH: 2,
        level: 3,
        spriteKey: 'town_hall_lv3',
        interactive: true,
      },
      {
        id: 'decor_tree_front',
        kind: 'tree',
        gx: 11,
        gy: 11,
        footprintW: 1,
        footprintH: 1,
        level: 2,
        spriteKey: 'tree_lv2',
        interactive: false,
      },
    ];

    const layout = {
      gridSize: 28,
      riverTiles: [],
      roadTiles: [],
      entities: sortIsoEntitiesByDepth(customEntities),
      workers: [],
    };
    const camera = { panX: 0, panY: 0, zoom: 1 };
    const overlapPoint = isoGridToScreen(11.3, 11.3, camera, 1280, 720);

    const picked = pickIsoEntityAtScreenPoint(
      overlapPoint.sx,
      overlapPoint.sy,
      layout,
      camera,
      1280,
      720
    );
    expect(picked?.id).toBe('town_hall_front');

    const treeOnlyLayout = {
      ...layout,
      entities: [customEntities[2]],
    };
    const ignored = pickIsoEntityAtScreenPoint(
      overlapPoint.sx,
      overlapPoint.sy,
      treeOnlyLayout,
      camera,
      1280,
      720
    );
    expect(ignored).toBeNull();
  });

  it('9. buildIsoCitySceneLayout is strictly deterministic across identical inputs', () => {
    const input = {
      cityLevel: 4,
      population: 480,
      buildings: [
        { id: 'acad_1', type: 'academy', level: 3, slotIndex: 0 },
        { id: 'smith_1', type: 'blacksmith', level: 4, slotIndex: 1 },
      ],
      emptyPlotCount: 4,
      guidanceTargetKind: 'empty_plot' as const,
      seed: 2026,
    };

    const first = buildIsoCitySceneLayout(input);
    const second = buildIsoCitySceneLayout(input);

    expect(first).toEqual(second);
  });

  it('10. guards NaN, Infinity, negative, and empty inputs across all exported functions', () => {
    const badPoint = isoGridToScreen(Number.NaN, Number.NEGATIVE_INFINITY, null, -500, Number.NaN);
    expect(Number.isFinite(badPoint.sx)).toBe(true);
    expect(Number.isFinite(badPoint.sy)).toBe(true);

    const badGrid = isoScreenToGrid(Number.POSITIVE_INFINITY, Number.NaN, undefined, 0, -20);
    expect(Number.isFinite(badGrid.gx)).toBe(true);
    expect(Number.isFinite(badGrid.gy)).toBe(true);

    expect(sortIsoEntitiesByDepth([])).toEqual([]);

    const badLayout = buildIsoCitySceneLayout({
      cityLevel: -10,
      population: Number.NaN,
      buildings: [],
      emptyPlotCount: -5,
      seed: Number.POSITIVE_INFINITY,
    });
    expect(badLayout.entities.length).toBeGreaterThan(0);
    expect(badLayout.workers.length).toBeGreaterThan(0);

    expect(pickIsoEntityAtScreenPoint(Number.NaN, 100, badLayout, null, 800, 600)).toBeNull();
    expect(pickIsoEntityAtScreenPoint(400, 300, null, null, 800, 600)).toBeNull();
  });
});
