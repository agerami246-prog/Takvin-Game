import { describe, expect, it } from 'vitest';
import {
  createHeroVisualProfile,
  toHero3DVisualTokens,
  toHeroAvatarVisualTokens,
} from '../heroVisualProfile';

const heroIdentity = {
  id: 'hero-visual-17',
  race: 'الف سپیده‌دم',
  heroClass: 'mage',
};

describe('hero visual profile', () => {
  it('derives the same complete appearance for 2D and 3D renderers', () => {
    const profile = createHeroVisualProfile(heroIdentity);

    expect(toHeroAvatarVisualTokens(profile)).toEqual(toHero3DVisualTokens(profile));
    expect(profile.headModel).toBe('humanoid');
    expect(profile.weapon).toBe('staff');
    expect(profile.skinColor).toMatch(/^#[\da-f]{6}$/i);
    expect(profile.armorColor).toMatch(/^#[\da-f]{6}$/i);
    expect(profile.cloakColor).toMatch(/^#[\da-f]{6}$/i);
  });

  it('is deterministic and changes when any stable identity input changes', () => {
    const initial = createHeroVisualProfile(heroIdentity);

    expect(createHeroVisualProfile(heroIdentity)).toEqual(initial);
    expect(createHeroVisualProfile({ ...heroIdentity, id: 'hero-visual-18' })).not.toEqual(initial);
    expect(createHeroVisualProfile({ ...heroIdentity, race: 'سایبورگ' })).not.toEqual(initial);
    expect(createHeroVisualProfile({ ...heroIdentity, heroClass: 'guardian' })).not.toEqual(initial);
    expect(createHeroVisualProfile({ ...heroIdentity, role: 'guardian' })).not.toEqual(initial);
  });

  it('derives identity without requiring a saved visual-profile field', () => {
    const legacyHeroIdentity = { id: 'legacy-hero', race: 'انسان', heroClass: 'warrior' };

    expect(createHeroVisualProfile(legacyHeroIdentity).identityKey).toBe(
      'legacy-hero|انسان|warrior|warrior|common',
    );
  });

  it('keeps every common hero on the knight concept while varying details by race and class', () => {
    const first = createHeroVisualProfile({ ...heroIdentity, rarity: 'common' });
    const differentRace = createHeroVisualProfile({ ...heroIdentity, race: 'سایبورگ', rarity: 'common' });
    const differentClass = createHeroVisualProfile({ ...heroIdentity, heroClass: 'guardian', rarity: 'common' });
    const anotherId = createHeroVisualProfile({ ...heroIdentity, id: 'another-id', rarity: 'common' });

    expect(first.concept).toBe('knight');
    expect(first.armorStyle).toBe('knight_plate');
    expect(first.headgear).toBe('knight_helm');
    expect(anotherId.concept).toBe(first.concept);
    expect(anotherId.armorColor).toBe(first.armorColor);
    expect(differentRace.headModel).toBe(first.headModel);
    expect(differentRace.shieldColor).not.toBe(first.shieldColor);
    expect(differentClass.armorTrimColor).not.toBe(first.armorTrimColor);
  });

  it('assigns deterministic, visually distinct concepts to Rare, Epic, Legendary and Mythic heroes', () => {
    const rarities = ['rare', 'epic', 'legendary', 'mythic'] as const;
    const profiles = rarities.map((rarity) =>
      createHeroVisualProfile({ ...heroIdentity, rarity }),
    );

    expect(new Set(profiles.map((profile) => profile.concept)).size).toBe(rarities.length);
    expect(new Set(profiles.map((profile) => profile.armorStyle)).size).toBe(rarities.length);
    expect(new Set(profiles.map((profile) => profile.cloakStyle)).size).toBe(rarities.length);
    expect(new Set(profiles.map((profile) => profile.auraStyle)).size).toBe(rarities.length);
    expect(new Set(profiles.map((profile) => profile.headgear)).size).toBe(rarities.length);
    expect(createHeroVisualProfile({ ...heroIdentity, rarity: 'legendary' })).toEqual(profiles[2]);
    const alternateLegendary = createHeroVisualProfile({
      ...heroIdentity,
      id: 'different-hero',
      rarity: 'legendary',
    });
    expect({ ...alternateLegendary, identityKey: '', seed: 0 }).not.toEqual({
      ...profiles[2],
      identityKey: '',
      seed: 0,
    });
  });
});