import { describe, expect, it } from 'vitest';
import {
  appendChronicleEntry,
  buildMonument,
  calculateLineageBonuses,
  createInitialChronicle,
  createInitialLineage,
  createInitialMonuments,
  inheritHeroLineage,
  type HeroLineageRecord,
  type MonumentState,
} from '../chronicleLineageEngine';

describe('chronicleLineageEngine (Phase 12 - Live Chronicle, Hero Lineage TK-19 & Memorial Monuments)', () => {
  it('1. creates initial chronicle, starter Gen-1 lineage hero, and 3 canonical unbuilt monuments', () => {
    const chronicle = createInitialChronicle();
    expect(chronicle).toHaveLength(1);
    expect(chronicle[0].year).toBe(1);
    expect(chronicle[0].category).toBe('founding');
    expect(chronicle[0].titleFa).toBe('آغاز تاریخ تمدن');

    const lineage = createInitialLineage();
    expect(lineage).toHaveLength(1);
    expect(lineage[0].nameFa).toBe('آرش بنیانگذار');
    expect(lineage[0].generation).toBe(1);
    expect(lineage[0].parentId).toBeNull();
    expect(lineage[0].inheritedSkillFa).toBe('شمشیرزنی مبدأ');
    expect(lineage[0].legacyPower).toBe(25);
    expect(lineage[0].active).toBe(true);

    const monuments = createInitialMonuments();
    expect(monuments).toHaveLength(3);
    expect(monuments.map((m) => m.nameFa)).toEqual([
      'بنای یادبود بنیانگذاران',
      'تندیس قهرمانان جاوید',
      'آرشیو بزرگ تاریخ',
    ]);
    expect(monuments.every((m) => !m.built && m.builtYear === null)).toBe(true);
  });

  it('2. appends chronicle entries with deterministic IDs and enforces maxEntries cap without mutating input', () => {
    const initial = createInitialChronicle(1);
    const snapshot = [...initial];

    let entries = appendChronicleEntry(
      initial,
      {
        year: 5,
        category: 'discovery',
        titleFa: 'کشف معدن بلور',
        summaryFa: 'رگه‌ای غنی از بلورهای باستانی کشف شد.',
      },
      3
    );

    expect(initial).toEqual(snapshot);
    expect(entries).toHaveLength(2);
    expect(entries[0].titleFa).toBe('کشف معدن بلور');

    entries = appendChronicleEntry(
      entries,
      { year: 8, category: 'war', titleFa: 'نبرد گذرگاه', summaryFa: 'دفاع موفق از مرز شرقی.' },
      3
    );
    entries = appendChronicleEntry(
      entries,
      { year: 12, category: 'monument', titleFa: 'بنای نخست', summaryFa: 'تکمیل بنای یادبود.' },
      3
    );

    expect(entries).toHaveLength(3);
    expect(entries[0].year).toBe(12);
    expect(entries[2].year).toBe(5);
    expect(new Set(entries.map((e) => e.id)).size).toBe(3);
  });

  it('3. inherits hero lineage (TK-19): increments generation, transfers skill, grows legacyPower by 1.25x, and retires parent', () => {
    const lineage = createInitialLineage(1);
    const founder = lineage[0];

    const result = inheritHeroLineage(lineage, founder.id, 'کیارش وارث', 24);

    expect(result.success).toBe(true);
    expect(result.updatedLineage).toHaveLength(2);
    expect(result.updatedLineage[0].active).toBe(false);
    expect(result.heir).toBeDefined();
    expect(result.heir?.generation).toBe(2);
    expect(result.heir?.parentId).toBe(founder.id);
    expect(result.heir?.inheritedSkillFa).toBe(founder.inheritedSkillFa);
    expect(result.heir?.legacyPower).toBe(Math.round(25 * 1.25));
    expect(result.heir?.bornYear).toBe(24);
    expect(result.heir?.active).toBe(true);
    expect(result.chronicleEntry?.category).toBe('lineage');
    // Original lineage remains untouched
    expect(lineage[0].active).toBe(true);
  });

  it('4. supports multi-generation TK-19 inheritance chains with compounding legacyPower', () => {
    const gen1 = createInitialLineage(1);
    const step1 = inheritHeroLineage(gen1, gen1[0].id, 'سهراب نسل دوم', 18);
    expect(step1.success).toBe(true);

    const step2 = inheritHeroLineage(step1.updatedLineage, step1.heir!.id, 'تهمینه نسل سوم', 42);
    expect(step2.success).toBe(true);
    expect(step2.updatedLineage).toHaveLength(3);
    expect(step2.heir?.generation).toBe(3);
    expect(step2.heir?.legacyPower).toBe(Math.round(Math.round(25 * 1.25) * 1.25));
    expect(step2.updatedLineage.filter((h) => h.active)).toHaveLength(1);
    expect(step2.updatedLineage.find((h) => h.active)?.nameFa).toBe('تهمینه نسل سوم');
  });

  it('5. rejects inheritance when parent is missing, already inactive, or heir name is blank', () => {
    const lineage = createInitialLineage(1);

    const missingParent = inheritHeroLineage(lineage, 'unknown-id', 'وارث جدید', 10);
    expect(missingParent.success).toBe(false);
    expect(missingParent.updatedLineage).toHaveLength(1);

    const blankName = inheritHeroLineage(lineage, lineage[0].id, '   ', 10);
    expect(blankName.success).toBe(false);

    const inherited = inheritHeroLineage(lineage, lineage[0].id, 'فریدون', 15);
    const inactiveParent = inheritHeroLineage(
      inherited.updatedLineage,
      lineage[0].id,
      'وارث نامعتبر',
      20
    );
    expect(inactiveParent.success).toBe(false);
    expect(inactiveParent.updatedLineage).toHaveLength(2);
  });

  it('6. builds an affordable monument, deducts resources, sets builtYear, and returns a monument chronicle entry', () => {
    const monuments = createInitialMonuments();
    const target = monuments[0];
    const resources = { materials: 200, gold: 150 };

    const result = buildMonument(monuments, target.id, resources, 33);

    expect(result.success).toBe(true);
    expect(result.updatedResources).toEqual({
      materials: 200 - target.cost.materials,
      gold: 150 - target.cost.gold,
    });
    const builtMonument = result.updatedMonuments.find((m) => m.id === target.id);
    expect(builtMonument?.built).toBe(true);
    expect(builtMonument?.builtYear).toBe(33);
    expect(result.chronicleEntry?.category).toBe('monument');
    expect(result.chronicleEntry?.year).toBe(33);
    // Input monuments remain unmutated
    expect(monuments[0].built).toBe(false);
  });

  it('7. rejects monument build when resources are insufficient without mutating state', () => {
    const monuments = createInitialMonuments();
    const result = buildMonument(monuments, monuments[1].id, { materials: 50, gold: 40 }, 15);

    expect(result.success).toBe(false);
    expect(result.updatedResources).toEqual({ materials: 50, gold: 40 });
    expect(result.updatedMonuments.every((m) => !m.built)).toBe(true);
    expect(result.chronicleEntry).toBeUndefined();
  });

  it('8. rejects duplicate monument builds and unknown monument IDs', () => {
    const monuments = createInitialMonuments();
    const firstBuild = buildMonument(monuments, monuments[0].id, { materials: 500, gold: 500 }, 20);
    expect(firstBuild.success).toBe(true);

    const duplicateBuild = buildMonument(
      firstBuild.updatedMonuments,
      monuments[0].id,
      firstBuild.updatedResources,
      25
    );
    expect(duplicateBuild.success).toBe(false);
    expect(duplicateBuild.updatedResources).toEqual(firstBuild.updatedResources);

    const unknownBuild = buildMonument(
      firstBuild.updatedMonuments,
      'nonexistent_monument',
      firstBuild.updatedResources,
      25
    );
    expect(unknownBuild.success).toBe(false);
  });

  it('9. aggregates totalPrestige, legacyPowerMultiplier, activeGenerations, and builtMonumentsCount accurately', () => {
    const baseLineage = createInitialLineage(1);
    const baseMonuments = createInitialMonuments();

    const baseBonuses = calculateLineageBonuses(baseLineage, baseMonuments);
    expect(baseBonuses.activeGenerations).toBe(1);
    expect(baseBonuses.builtMonumentsCount).toBe(0);
    expect(baseBonuses.legacyPowerMultiplier).toBe(1);
    expect(baseBonuses.totalPrestige).toBe(15);

    const gen2 = inheritHeroLineage(baseLineage, baseLineage[0].id, 'بهمن', 30);
    const built1 = buildMonument(baseMonuments, baseMonuments[0].id, { materials: 1000, gold: 1000 }, 31);
    const built2 = buildMonument(
      built1.updatedMonuments,
      baseMonuments[1].id,
      built1.updatedResources,
      35
    );

    const upgradedBonuses = calculateLineageBonuses(gen2.updatedLineage, built2.updatedMonuments);
    expect(upgradedBonuses.activeGenerations).toBe(2);
    expect(upgradedBonuses.builtMonumentsCount).toBe(2);
    // 2 * 15 (generations) + 50 + 90 (monuments) = 170
    expect(upgradedBonuses.totalPrestige).toBe(170);
    // 1.0 + 0.08 (1 inherited gen) + 0.10 + 0.18 (monuments) = 1.36
    expect(upgradedBonuses.legacyPowerMultiplier).toBe(1.36);
  });

  it('10. guards against NaN, Infinity, and negative inputs across all engine functions', () => {
    const initialChronicle = createInitialChronicle(Number.NaN);
    expect(initialChronicle[0].year).toBe(1);

    const appended = appendChronicleEntry(
      initialChronicle,
      { year: -99, category: 'war', titleFa: 'آزمون', summaryFa: 'خلاصه' },
      Number.POSITIVE_INFINITY
    );
    expect(appended[0].year).toBe(1);
    expect(appended).toHaveLength(2);

    const corruptLineage: HeroLineageRecord[] = [
      {
        id: 'corrupt-1',
        nameFa: 'قهرمان خراب',
        generation: Number.NaN,
        parentId: null,
        inheritedSkillFa: 'فن کهن',
        legacyPower: Number.NEGATIVE_INFINITY,
        bornYear: -10,
        active: true,
      },
    ];
    const inheritResult = inheritHeroLineage(corruptLineage, 'corrupt-1', 'وارث سالم', Number.POSITIVE_INFINITY);
    expect(inheritResult.success).toBe(true);
    expect(inheritResult.heir?.generation).toBe(2);
    expect(inheritResult.heir?.legacyPower).toBeGreaterThanOrEqual(1);
    expect(inheritResult.heir?.bornYear).toBe(1);

    const monuments = createInitialMonuments();
    const badResBuild = buildMonument(
      monuments,
      monuments[0].id,
      { materials: Number.NaN, gold: -500 },
      Number.NaN
    );
    expect(badResBuild.success).toBe(false);
    expect(badResBuild.updatedResources).toEqual({ materials: 0, gold: 0 });

    const corruptMonuments: MonumentState[] = [
      {
        ...monuments[0],
        built: true,
        builtYear: 10,
        prestigeBonus: Number.NaN,
        legacyPowerBonusPercent: Number.POSITIVE_INFINITY,
      },
    ];
    const safeBonuses = calculateLineageBonuses(corruptLineage, corruptMonuments);
    expect(Number.isFinite(safeBonuses.totalPrestige)).toBe(true);
    expect(Number.isFinite(safeBonuses.legacyPowerMultiplier)).toBe(true);
    expect(safeBonuses.totalPrestige).toBeGreaterThanOrEqual(0);
    expect(safeBonuses.legacyPowerMultiplier).toBeGreaterThanOrEqual(1);
  });
});
