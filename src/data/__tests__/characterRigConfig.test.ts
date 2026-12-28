import { describe, expect, it } from 'vitest';
import {
  AGE_STAGE_MODIFIERS,
  CHARACTER_SLOT_SOCKETS,
  CHARACTER_SOCKETS,
  DEFAULT_CHARACTER_RECIPE,
  buildCharacterRecipe,
  getAgeStageModifiers,
  mapRaceToCharacterRecipe,
  resolveCharacterAssetPath,
  type CharacterAgeStage,
} from '../characterRigConfig';

describe('characterRigConfig', () => {
  describe('CHARACTER_SOCKETS', () => {
    it('defines all 8 canonical Blender-to-Three.js socket names', () => {
      const expectedSockets = [
        'socket_head',
        'socket_hair',
        'socket_horns',
        'socket_back',
        'socket_chest',
        'socket_hand_r',
        'socket_hand_l',
        'socket_tail',
      ];

      const values = Object.values(CHARACTER_SOCKETS);
      expect(values).toHaveLength(expectedSockets.length);
      expect(new Set(values).size).toBe(expectedSockets.length);

      for (const socketName of expectedSockets) {
        expect(values).toContain(socketName);
      }
    });

    it('follows consistent lowercase socket_* naming and maps attachable slots to valid sockets', () => {
      for (const socketName of Object.values(CHARACTER_SOCKETS)) {
        expect(socketName).toMatch(/^socket_[a-z]+(?:_[a-z]+)*$/);
      }

      const validSocketSet = new Set<string>(Object.values(CHARACTER_SOCKETS));
      for (const mappedSocket of Object.values(CHARACTER_SLOT_SOCKETS)) {
        expect(validSocketSet.has(mappedSocket)).toBe(true);
      }
    });
  });

  describe('resolveCharacterAssetPath', () => {
    it('formats category and assetId into /models/characters/<category>/<assetId>.glb', () => {
      expect(resolveCharacterAssetPath('base', 'human_v1')).toBe(
        '/models/characters/base/human_v1.glb',
      );
      expect(resolveCharacterAssetPath('hair', 'elven_long')).toBe(
        '/models/characters/hair/elven_long.glb',
      );
      expect(resolveCharacterAssetPath('weapon', 'star_blade')).toBe(
        '/models/characters/weapon/star_blade.glb',
      );
    });

    it('sanitizes accidental slashes, whitespace, and duplicate .glb extensions', () => {
      expect(resolveCharacterAssetPath(' /headgear/ ', ' /royal_crown.glb ')).toBe(
        '/models/characters/headgear/royal_crown.glb',
      );
      expect(resolveCharacterAssetPath('cape', 'phoenix_cloak.GLB')).toBe(
        '/models/characters/cape/phoenix_cloak.glb',
      );
    });
  });

  describe('getAgeStageModifiers', () => {
    it('returns expected morphological proportions for child, adult, and elder', () => {
      const child = getAgeStageModifiers('child');
      const adult = getAgeStageModifiers('adult');
      const elder = getAgeStageModifiers('elder');

      expect(child.bodyScale).toBeLessThan(adult.bodyScale);
      expect(child.headScale).toBeGreaterThan(adult.headScale);
      expect(child.postureTilt).toBe(0);
      expect(child.hairGrayFactor).toBe(0);

      expect(adult).toEqual({
        bodyScale: 1.0,
        headScale: 1.0,
        postureTilt: 0,
        hairGrayFactor: 0,
      });

      expect(elder.bodyScale).toBeLessThan(adult.bodyScale);
      expect(elder.postureTilt).toBeGreaterThan(0);
      expect(elder.hairGrayFactor).toBeGreaterThan(0);
      expect(elder.hairGrayFactor).toBeLessThanOrEqual(1);
    });

    it('falls back safely to adult modifiers for unknown runtime inputs and returns non-mutating copies', () => {
      const fallback = getAgeStageModifiers('unknown_stage' as CharacterAgeStage);
      expect(fallback).toEqual(AGE_STAGE_MODIFIERS.adult);

      fallback.bodyScale = 999;
      expect(AGE_STAGE_MODIFIERS.adult.bodyScale).toBe(1.0);
    });
  });

  describe('buildCharacterRecipe', () => {
    it('builds a complete recipe with safe defaults when called with no arguments', () => {
      const recipe = buildCharacterRecipe();

      expect(recipe).toEqual({
        raceId: DEFAULT_CHARACTER_RECIPE.raceId,
        jobId: DEFAULT_CHARACTER_RECIPE.jobId,
        ageStage: DEFAULT_CHARACTER_RECIPE.ageStage,
        skinColor: DEFAULT_CHARACTER_RECIPE.skinColor,
        outfitColor: DEFAULT_CHARACTER_RECIPE.outfitColor,
        emissiveColor: DEFAULT_CHARACTER_RECIPE.emissiveColor,
        emissiveIntensity: DEFAULT_CHARACTER_RECIPE.emissiveIntensity,
      });
      expect(recipe.slots).toBeUndefined();
    });

    it('preserves custom overrides and cleans slot entries', () => {
      const recipe = buildCharacterRecipe({
        raceId: ' race_2 ',
        jobId: ' archmage ',
        ageStage: 'elder',
        skinColor: '#f1d4c2',
        outfitColor: '#4c1d95',
        emissiveColor: '#a855f7',
        emissiveIntensity: 1.25,
        slots: {
          base: ' elf_base ',
          hair: 'silver_braid',
          headgear: '   ',
          weapon: 'arcane_staff',
        },
      });

      expect(recipe).toEqual({
        raceId: 'race_2',
        jobId: 'archmage',
        ageStage: 'elder',
        skinColor: '#f1d4c2',
        outfitColor: '#4c1d95',
        emissiveColor: '#a855f7',
        emissiveIntensity: 1.25,
        slots: {
          base: 'elf_base',
          hair: 'silver_braid',
          weapon: 'arcane_staff',
        },
      });
    });

    it('clamps out-of-range emissiveIntensity and normalizes invalid ageStage or blank strings', () => {
      const negativeIntensity = buildCharacterRecipe({
        raceId: '   ',
        ageStage: 'ancient' as CharacterAgeStage,
        emissiveIntensity: -2,
        slots: { cape: '  ' },
      });

      expect(negativeIntensity.raceId).toBe(DEFAULT_CHARACTER_RECIPE.raceId);
      expect(negativeIntensity.ageStage).toBe('adult');
      expect(negativeIntensity.emissiveIntensity).toBe(0);
      expect(negativeIntensity.slots).toBeUndefined();

      const excessiveIntensity = buildCharacterRecipe({
        emissiveIntensity: 42,
      });
      expect(excessiveIntensity.emissiveIntensity).toBe(5);

      const nanIntensity = buildCharacterRecipe({
        emissiveIntensity: Number.NaN,
      });
      expect(nanIntensity.emissiveIntensity).toBe(
        DEFAULT_CHARACTER_RECIPE.emissiveIntensity,
      );
    });
  });

  describe('mapRaceToCharacterRecipe', () => {
    it('maps standard races by canonical ID and Persian name with distinct palettes and base slots', () => {
      const human = mapRaceToCharacterRecipe({ race: 'انسان' });
      expect(human.raceId).toBe('race_1');
      expect(human.skinColor).toBe(DEFAULT_CHARACTER_RECIPE.skinColor);
      expect(human.outfitColor).toBe(DEFAULT_CHARACTER_RECIPE.outfitColor);
      expect(human.emissiveIntensity).toBe(DEFAULT_CHARACTER_RECIPE.emissiveIntensity);
      expect(human.slots?.base).toBe('human_base');

      const elf = mapRaceToCharacterRecipe({ raceId: 'race_2', heroClassKey: 'mage' });
      expect(elf.raceId).toBe('race_2');
      expect(elf.jobId).toBe('mage');
      expect(elf.slots?.base).toBe('elf_base');
      expect(elf.slots?.weapon).toBe('staff');
      expect(elf.slots?.cape).toBe('royal_cape');

      const orc = mapRaceToCharacterRecipe({
        race: 'اورک جنگجو',
        primaryColor: '#b91c1c',
        secondaryColor: '#facc15',
      });
      expect(orc.raceId).toBe('race_3');
      expect(orc.outfitColor).toBe('#b91c1c');
      expect(orc.emissiveColor).toBe('#facc15');
      expect(orc.slots?.base).toBe('orc_base');
    });

    it('maps volcanic and high-emissive races with volcanic base slot and elevated glow', () => {
      const lavaGiant = mapRaceToCharacterRecipe({ race: 'غول‌های گدازه‌پوست' });
      expect(lavaGiant.raceId).toBe('race_48');
      expect(lavaGiant.slots?.base).toBe('volcanic_base');
      expect(lavaGiant.emissiveColor).toBe('#f97316');
      expect(lavaGiant.emissiveIntensity).toBeGreaterThanOrEqual(1.2);

      const englishVolcanic = mapRaceToCharacterRecipe({ raceId: 'volcanic_warden' });
      expect(englishVolcanic.raceId).toBe('volcanic_warden');
      expect(englishVolcanic.slots?.base).toBe('volcanic_base');
      expect(englishVolcanic.emissiveIntensity).toBeGreaterThan(
        DEFAULT_CHARACTER_RECIPE.emissiveIntensity,
      );

      const hellLord = mapRaceToCharacterRecipe({
        race: 'ارباب تاریکی',
        isHellLord: true,
        accentColor: '#fb7185',
      });
      expect(hellLord.jobId).toBe('hell_lord');
      expect(hellLord.emissiveColor).toBe('#fb7185');
      expect(hellLord.emissiveIntensity).toBeGreaterThanOrEqual(1.5);
      expect(hellLord.slots?.weapon).toBe('infernal_scythe');
      expect(hellLord.slots?.cape).toBe('infernal_cape');
    });

    it('applies safe age/job defaults without letting world scale distort ageStage', () => {
      const defaults = mapRaceToCharacterRecipe({ scale: 0.34 });
      expect(defaults.raceId).toBe(DEFAULT_CHARACTER_RECIPE.raceId);
      expect(defaults.ageStage).toBe('adult');
      expect(defaults.jobId).toBe('citizen');
      expect(defaults.slots?.weapon).toBeUndefined();

      const childByYears = mapRaceToCharacterRecipe({ raceId: 'race_1', age: 10 });
      expect(childByYears.ageStage).toBe('child');

      const elderByStage = mapRaceToCharacterRecipe({
        raceId: 'race_2',
        ageStage: 'elder',
        role: 'archmage',
      });
      expect(elderByStage.ageStage).toBe('elder');
      expect(elderByStage.jobId).toBe('archmage');
      expect(elderByStage.slots?.weapon).toBe('staff');

      const hunterFromActivity = mapRaceToCharacterRecipe({
        raceId: 'race_1',
        activityMode: 'hunt',
        slots: { headgear: 'scout_hood' },
      });
      expect(hunterFromActivity.jobId).toBe('hunter');
      expect(hunterFromActivity.slots?.weapon).toBe('bow');
      expect(hunterFromActivity.slots?.headgear).toBe('scout_hood');

      const heroWithRarity = mapRaceToCharacterRecipe({
        raceId: 'race_21',
        isHero: true,
        rarityColor: '#e879f9',
        heroClassKey: 'guardian',
      });
      expect(heroWithRarity.jobId).toBe('guardian');
      expect(heroWithRarity.emissiveColor).toBe('#e879f9');
      expect(heroWithRarity.slots?.base).toBe('cyborg_base');
      expect(heroWithRarity.slots?.cape).toBe('royal_cape');
    });
  });
});
