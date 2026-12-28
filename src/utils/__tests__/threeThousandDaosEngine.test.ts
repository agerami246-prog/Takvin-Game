import { describe, expect, it } from 'vitest';
import {
  MAX_ACTIVE_PLANET_LAWS,
  SUPREME_DAO_PILLARS,
  TOTAL_DAO_LAWS,
  advanceThreeThousandDaosTick,
  comprehendDaoLaw,
  createInitialThreeThousandDaosState,
  equipHeroAvatarLaw,
  evaluateThreeThousandDaosSummary,
  getActivePlanetVisualManifestations,
  getDaoLawById,
  queryDaoLawsPage,
  togglePlanetManifestedLaw,
  type ThreeThousandDaosState,
} from '../threeThousandDaosEngine';

describe('threeThousandDaosEngine', () => {
  it('1. defines all 12 Supreme Laws (IDs 1..12) with 12 distinct primaryGeometry & avatarHaloStyle values', () => {
    expect(SUPREME_DAO_PILLARS).toHaveLength(12);

    const geometries = new Set<string>();
    const halos = new Set<string>();
    const particles = new Set<string>();
    const pillars = new Set<string>();

    for (let id = 1; id <= 12; id += 1) {
      const law = getDaoLawById(id);
      const pillarDef = SUPREME_DAO_PILLARS[id - 1];

      expect(law.id).toBe(id);
      expect(law.tier).toBe('supreme');
      expect(law.primaryPillar).toBe(pillarDef.id);
      expect(law.secondaryPillar).toBe(pillarDef.id);
      expect(law.visualDna.primaryGeometry).toBe(pillarDef.primaryGeometry);
      expect(law.visualDna.avatarHaloStyle).toBe(pillarDef.avatarHaloStyle);
      expect(law.nameFa.length).toBeGreaterThan(0);
      expect(law.nameEn.length).toBeGreaterThan(0);

      geometries.add(law.visualDna.primaryGeometry);
      halos.add(law.visualDna.avatarHaloStyle);
      particles.add(law.visualDna.particleStyle);
      pillars.add(law.primaryPillar);
    }

    expect(geometries.size).toBe(12);
    expect(halos.size).toBe(12);
    expect(particles.size).toBe(12);
    expect(pillars.size).toBe(12);
  });

  it('2. deterministically synthesizes unique 3D visual DNA across catalog boundaries (1, 12, 13, 300, 301, 1777, 3000)', () => {
    const sampleIds = [1, 12, 13, 300, 301, 1777, 3000];
    const signatures = new Set<string>();
    const hexColorRegex = /^#[0-9a-f]{6}$/i;

    for (const id of sampleIds) {
      const firstCall = getDaoLawById(id);
      const secondCall = getDaoLawById(id);
      expect(firstCall).toEqual(secondCall);

      if (id <= 12) expect(firstCall.tier).toBe('supreme');
      else if (id <= 300) expect(firstCall.tier).toBe('great');
      else expect(firstCall.tier).toBe('lesser');

      const dna = firstCall.visualDna;
      expect(dna.primaryHex).toMatch(hexColorRegex);
      expect(dna.secondaryHex).toMatch(hexColorRegex);
      expect(dna.ringCount).toBeGreaterThanOrEqual(1);
      expect(dna.ringCount).toBeLessThanOrEqual(6);
      expect(dna.symmetryOrder).toBeGreaterThanOrEqual(3);
      expect(dna.symmetryOrder).toBeLessThanOrEqual(12);
      expect(dna.orbitalTiltDeg).toBeGreaterThanOrEqual(-60);
      expect(dna.orbitalTiltDeg).toBeLessThanOrEqual(60);
      expect(dna.orbitSpeed).toBeGreaterThanOrEqual(0.2);
      expect(dna.orbitSpeed).toBeLessThanOrEqual(3.0);
      expect(dna.timeScaleEffect).toBeGreaterThanOrEqual(0.35);
      expect(dna.timeScaleEffect).toBeLessThanOrEqual(2.0);
      expect(dna.pulseFrequency).toBeGreaterThanOrEqual(0.5);
      expect(dna.pulseFrequency).toBeLessThanOrEqual(4.0);
      expect(dna.emissiveIntensity).toBeGreaterThanOrEqual(0.7);
      expect(dna.emissiveIntensity).toBeLessThanOrEqual(2.6);
      expect(dna.particleCount).toBeGreaterThanOrEqual(16);
      expect(dna.particleCount).toBeLessThanOrEqual(64);
      expect(dna.domainRadiusScale).toBeGreaterThanOrEqual(1.0);
      expect(dna.domainRadiusScale).toBeLessThanOrEqual(2.4);

      if (id >= 13) {
        expect(firstCall.primaryPillar).not.toBe(firstCall.secondaryPillar);
        expect(dna.primaryGeometry).not.toBe(dna.secondaryGeometry);
      }

      const sig = `${dna.primaryGeometry}|${dna.secondaryGeometry}|${dna.symmetryOrder}|${dna.primaryHex}|${dna.orbitalTiltDeg}|${dna.particleCount}`;
      signatures.add(sig);
    }

    expect(signatures.size).toBe(sampleIds.length);
  });

  it('3. paginates and filters all 3,000 laws accurately by tier, pillar, and bilingual/numeric search', () => {
    const fullCatalog = queryDaoLawsPage({ page: 1, pageSize: 12 });
    expect(fullCatalog.totalMatched).toBe(TOTAL_DAO_LAWS);
    expect(fullCatalog.totalPages).toBe(250);
    expect(fullCatalog.items).toHaveLength(12);
    expect(fullCatalog.items[0].id).toBe(1);
    expect(fullCatalog.items[11].id).toBe(12);

    const lastPage = queryDaoLawsPage({ page: 250, pageSize: 12 });
    expect(lastPage.page).toBe(250);
    expect(lastPage.items[lastPage.items.length - 1].id).toBe(3000);

    const supremeOnly = queryDaoLawsPage({ tier: 'supreme', pageSize: 20 });
    expect(supremeOnly.totalMatched).toBe(12);
    expect(supremeOnly.items.every((item) => item.tier === 'supreme')).toBe(true);

    const greatOnly = queryDaoLawsPage({ tier: 'great', pageSize: 20 });
    expect(greatOnly.totalMatched).toBe(288);
    expect(greatOnly.items.every((item) => item.tier === 'great')).toBe(true);

    const flamePillar = queryDaoLawsPage({ pillar: 'flame', pageSize: 12 });
    expect(flamePillar.totalMatched).toBe(250);
    expect(flamePillar.items.every((item) => item.primaryPillar === 'flame')).toBe(true);

    const byNumber = queryDaoLawsPage({ search: '#1777' });
    expect(byNumber.totalMatched).toBeGreaterThanOrEqual(1);
    expect(byNumber.items.some((item) => item.id === 1777)).toBe(true);

    const byPersianName = queryDaoLawsPage({ search: 'آذرخش', tier: 'supreme' });
    expect(byPersianName.totalMatched).toBe(1);
    expect(byPersianName.items[0].id).toBe(6);
  });

  it('4. deducts Dao Insight and advances comprehension with 0.6x Supreme rate and +10 minimum gain', () => {
    const initial = createInitialThreeThousandDaosState();
    expect(initial.daoInsightPoints).toBe(150);
    expect(initial.comprehensionRecords[1].comprehensionPercent).toBe(25);

    // Supreme law #1 with cost 10 => 10 * 0.6 = 6, floored to minimum +10
    const step1 = comprehendDaoLaw(initial, 1, 10, 120);
    expect(step1.success).toBe(true);
    expect(step1.updatedState.daoInsightPoints).toBe(140);
    expect(step1.record?.comprehensionPercent).toBe(35);
    expect(step1.becameAvatar).toBe(false);

    // Supreme law #1 with cost 30 => round(30 * 0.6) = +18
    const step2 = comprehendDaoLaw(step1.updatedState, 1, 30, 121);
    expect(step2.success).toBe(true);
    expect(step2.updatedState.daoInsightPoints).toBe(110);
    expect(step2.record?.comprehensionPercent).toBe(53);

    // Reject when insufficient insight
    const failLowInsight = comprehendDaoLaw(step2.updatedState, 2, 500, 122);
    expect(failLowInsight.success).toBe(false);
    expect(failLowInsight.updatedState.daoInsightPoints).toBe(110);
  });

  it('5. triggers becameAvatar at 100% comprehension and auto-equips heroAvatarLawId when null', () => {
    const baseState: ThreeThousandDaosState = {
      ...createInitialThreeThousandDaosState(),
      daoInsightPoints: 400,
    };

    // Great law #15 at 1.0x rate: 100 insight brings 0% -> 100% in one breakthrough
    const res = comprehendDaoLaw(baseState, 15, 100, 480);
    expect(res.success).toBe(true);
    expect(res.becameAvatar).toBe(true);
    expect(res.record?.comprehensionPercent).toBe(100);
    expect(res.record?.isAvatarManifested).toBe(true);
    expect(res.record?.manifestedYear).toBe(480);
    expect(res.updatedState.totalAvatarsManifested).toBe(1);
    expect(res.updatedState.heroAvatarLawId).toBe(15);

    // Second manifested law should NOT overwrite already equipped heroAvatarLawId
    const res2 = comprehendDaoLaw(res.updatedState, 25, 100, 485);
    expect(res2.success).toBe(true);
    expect(res2.becameAvatar).toBe(true);
    expect(res2.updatedState.totalAvatarsManifested).toBe(2);
    expect(res2.updatedState.heroAvatarLawId).toBe(15);

    // Further comprehension on an already-100% law fails without spending insight
    const redundant = comprehendDaoLaw(res2.updatedState, 15, 30, 486);
    expect(redundant.success).toBe(false);
    expect(redundant.updatedState.daoInsightPoints).toBe(res2.updatedState.daoInsightPoints);
  });

  it('6. equipHeroAvatarLaw rejects un-manifested laws, equips manifested laws, and allows unequipping via null', () => {
    const initial: ThreeThousandDaosState = {
      ...createInitialThreeThousandDaosState(),
      daoInsightPoints: 300,
    };

    // Law #1 is only at 25% comprehension
    const rejectPartial = equipHeroAvatarLaw(initial, 1);
    expect(rejectPartial.success).toBe(false);
    expect(rejectPartial.updatedState.heroAvatarLawId).toBeNull();

    // Law #42 is undiscovered
    const rejectUndiscovered = equipHeroAvatarLaw(initial, 42);
    expect(rejectUndiscovered.success).toBe(false);

    // Manifest law #42 and law #99
    const m1 = comprehendDaoLaw(initial, 42, 100, 200).updatedState;
    const m2 = comprehendDaoLaw(m1, 99, 100, 205).updatedState;

    const equip99 = equipHeroAvatarLaw(m2, 99);
    expect(equip99.success).toBe(true);
    expect(equip99.updatedState.heroAvatarLawId).toBe(99);

    const unequip = equipHeroAvatarLaw(equip99.updatedState, null);
    expect(unequip.success).toBe(true);
    expect(unequip.updatedState.heroAvatarLawId).toBeNull();
  });

  it('7. togglePlanetManifestedLaw enforces the max 3 active 3D planet laws cap and requires discovery', () => {
    let state: ThreeThousandDaosState = {
      ...createInitialThreeThousandDaosState(),
      daoInsightPoints: 300,
    };

    // Undiscovered law #2 cannot be manifested on planet
    const undiscoveredToggle = togglePlanetManifestedLaw(state, 2);
    expect(undiscoveredToggle.success).toBe(false);
    expect(undiscoveredToggle.active).toBe(false);

    // Discover laws #2, #3, #4
    state = comprehendDaoLaw(state, 2, 20, 10).updatedState;
    state = comprehendDaoLaw(state, 3, 20, 11).updatedState;
    state = comprehendDaoLaw(state, 4, 20, 12).updatedState;

    // Activate #2 and #3 (now [1, 2, 3] = 3 active laws)
    const act2 = togglePlanetManifestedLaw(state, 2);
    expect(act2.success).toBe(true);
    expect(act2.active).toBe(true);

    const act3 = togglePlanetManifestedLaw(act2.updatedState, 3);
    expect(act3.success).toBe(true);
    expect(act3.active).toBe(true);
    expect(act3.updatedState.activePlanetLawIds).toHaveLength(MAX_ACTIVE_PLANET_LAWS);

    // Attempting to activate a 4th law (#4) must fail
    const act4Blocked = togglePlanetManifestedLaw(act3.updatedState, 4);
    expect(act4Blocked.success).toBe(false);
    expect(act4Blocked.active).toBe(false);
    expect(act4Blocked.updatedState.activePlanetLawIds).toEqual([1, 2, 3]);

    // Turning off #1 frees a slot so #4 can be activated
    const deactivate1 = togglePlanetManifestedLaw(act3.updatedState, 1);
    expect(deactivate1.success).toBe(true);
    expect(deactivate1.active).toBe(false);

    const act4Allowed = togglePlanetManifestedLaw(deactivate1.updatedState, 4);
    expect(act4Allowed.success).toBe(true);
    expect(act4Allowed.active).toBe(true);
    expect(act4Allowed.updatedState.activePlanetLawIds).toEqual([2, 3, 4]);
  });

  it('8. getActivePlanetVisualManifestations returns resolved 3D visual DNA blueprints for active planet laws', () => {
    let state: ThreeThousandDaosState = {
      ...createInitialThreeThousandDaosState(),
      daoInsightPoints: 200,
    };
    state = comprehendDaoLaw(state, 5, 30, 50).updatedState;
    state = comprehendDaoLaw(state, 1777, 30, 51).updatedState;
    state = togglePlanetManifestedLaw(state, 5).updatedState;
    state = togglePlanetManifestedLaw(state, 1777).updatedState;

    const manifestations = getActivePlanetVisualManifestations(state);
    expect(manifestations).toHaveLength(3);
    expect(manifestations.map((m) => m.id)).toEqual([1, 5, 1777]);
    expect(manifestations[0].visualDna.primaryGeometry).toBe('clockwork_rings');
    expect(manifestations[1].visualDna.primaryGeometry).toBe('solar_crown');
    expect(manifestations[2].visualDna.particleCount).toBeGreaterThanOrEqual(16);
    expect(manifestations[2].visualDna.particleCount).toBeLessThanOrEqual(64);
  });

  it('9. advanceThreeThousandDaosTick grants +20 base insight +5 per active planet law and returns updated summary', () => {
    let state = createInitialThreeThousandDaosState(); // 1 active planet law, 150 insight
    const tick1 = advanceThreeThousandDaosTick(state);
    expect(tick1.insightGained).toBe(25);
    expect(tick1.updatedState.daoInsightPoints).toBe(175);
    expect(tick1.summary.activePlanetLawsCount).toBe(1);
    expect(tick1.summary.totalCatalogCount).toBe(3000);
    expect(tick1.summary.realmTitleFa).toBe('سالک دائو');
    expect(tick1.summary.realmTitleEn).toBe('Dao Seeker');

    // Add 2 more active planet laws => 3 active => +35 insight per tick
    state = comprehendDaoLaw(tick1.updatedState, 2, 20, 100).updatedState;
    state = comprehendDaoLaw(state, 3, 20, 101).updatedState;
    state = togglePlanetManifestedLaw(state, 2).updatedState;
    state = togglePlanetManifestedLaw(state, 3).updatedState;

    const tick2 = advanceThreeThousandDaosTick(state);
    expect(tick2.insightGained).toBe(35);
    expect(tick2.updatedState.daoInsightPoints).toBe(state.daoInsightPoints + 35);
    expect(tick2.summary.activePlanetLawsCount).toBe(3);

    // Verify Master of 12 Supreme Laws realm title
    const masterState: ThreeThousandDaosState = {
      ...state,
      comprehensionRecords: Object.fromEntries(
        Array.from({ length: 12 }, (_, idx) => [
          idx + 1,
          { lawId: idx + 1, comprehensionPercent: 100, isAvatarManifested: true, manifestedYear: 500 },
        ]),
      ),
      heroAvatarLawId: 1,
      totalLawsDiscovered: 12,
      totalAvatarsManifested: 12,
    };
    const masterSummary = evaluateThreeThousandDaosSummary(masterState);
    expect(masterSummary.realmTitleFa).toBe('ارباب دوازده قانون برتر');
    expect(masterSummary.realmTitleEn).toBe('Master of the 12 Supreme Laws');
    expect(masterSummary.heroAvatarLawNameFa).toBe(getDaoLawById(1).nameFa);
  });

  it('10. safely guards against NaN, Infinity, negative, and out-of-range inputs (0, 9999)', () => {
    // getDaoLawById clamps/sanitizes safely into 1..3000
    expect(getDaoLawById(0).id).toBe(1);
    expect(getDaoLawById(-50).id).toBe(1);
    expect(getDaoLawById(Number.NaN).id).toBe(1);
    expect(getDaoLawById(Number.POSITIVE_INFINITY).id).toBe(1);
    expect(getDaoLawById(Number.NEGATIVE_INFINITY).id).toBe(1);
    expect(getDaoLawById(9999).id).toBe(3000);

    // queryDaoLawsPage clamps page & pageSize cleanly
    const weirdPage = queryDaoLawsPage({
      page: Number.NaN,
      pageSize: 9999,
    });
    expect(weirdPage.page).toBe(1);
    expect(weirdPage.items).toHaveLength(50);

    const negativePage = queryDaoLawsPage({
      page: -10,
      pageSize: -5,
    });
    expect(negativePage.page).toBe(1);
    expect(negativePage.items).toHaveLength(1);

    const initial = createInitialThreeThousandDaosState();

    // comprehendDaoLaw rejects invalid IDs & costs without throwing or mutating state
    expect(comprehendDaoLaw(initial, 0, 30, 10).success).toBe(false);
    expect(comprehendDaoLaw(initial, 9999, 30, 10).success).toBe(false);
    expect(comprehendDaoLaw(initial, Number.NaN, 30, 10).success).toBe(false);
    expect(comprehendDaoLaw(initial, 1.5, 30, 10).success).toBe(false);
    expect(comprehendDaoLaw(initial, 1, Number.NaN, 10).success).toBe(false);
    expect(comprehendDaoLaw(initial, 1, Number.POSITIVE_INFINITY, 10).success).toBe(false);
    expect(comprehendDaoLaw(initial, 1, -25, 10).success).toBe(false);
    expect(comprehendDaoLaw(initial, 1, 5, 10).success).toBe(false);

    // togglePlanetManifestedLaw & equipHeroAvatarLaw reject invalid IDs
    expect(togglePlanetManifestedLaw(initial, 0).success).toBe(false);
    expect(togglePlanetManifestedLaw(initial, 9999).success).toBe(false);
    expect(togglePlanetManifestedLaw(initial, Number.NaN).success).toBe(false);
    expect(equipHeroAvatarLaw(initial, 0).success).toBe(false);
    expect(equipHeroAvatarLaw(initial, 9999).success).toBe(false);
    expect(equipHeroAvatarLaw(initial, Number.POSITIVE_INFINITY).success).toBe(false);
  });
});
