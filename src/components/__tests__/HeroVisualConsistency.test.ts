import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Hero } from '../../types/game';
import { createHeroVisualProfile } from '../../utils/heroVisualProfile';
import { HeroCard } from '../HeroCard';
import { HeroTraining3DViewport } from '../HeroTraining3DViewport';

const legacyHero: Hero = {
  id: 'hero-visual-consistency',
  name: 'آذر',
  title: 'نگهبان سپیده',
  race: 'الف سپیده‌دم',
  heroClass: 'mage',
  power: 120,
  age: 24,
  ability: 'آذرخش',
  rarity: 'rare',
  seedId: 'eden' as Hero['seedId'],
  knowledgeLevelAtCreation: 1,
  xp: 240,
  unlockedSkills: [],
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('hero visual profile renderer consistency', () => {
  it.each(['common', 'rare', 'epic', 'legendary', 'mythic'] as const)(
    'renders matching appearance tokens on the %s card and 3D viewport',
    (rarity) => {
    const hero = { ...legacyHero, rarity };
    const profile = createHeroVisualProfile(hero);
    const cardMarkup = renderToStaticMarkup(React.createElement(HeroCard, { hero }));
    const viewportMarkup = renderToStaticMarkup(
      React.createElement(HeroTraining3DViewport, { heroName: hero.name, visualProfile: profile }),
    );
    const sharedAttributes = [
      'data-hero-visual-profile',
      'data-head-model',
      'data-headgear',
      'data-weapon',
      'data-rarity',
      'data-concept',
      'data-armor-style',
      'data-cloak-style',
      'data-aura-style',
      'data-skin-color',
      'data-armor-color',
      'data-cloak-color',
      'data-accent-color',
      'data-headgear-color',
      'data-weapon-color',
      'data-shield-color',
      'data-armor-trim-color',
      'data-aura-color',
      'data-role',
    ];

    for (const attribute of sharedAttributes) {
      const expectedValues: Record<string, string> = {
        'data-hero-visual-profile': profile.identityKey,
        'data-head-model': profile.headModel,
        'data-headgear': profile.headgear,
        'data-weapon': profile.weapon,
        'data-rarity': profile.rarity,
        'data-concept': profile.concept,
        'data-armor-style': profile.armorStyle,
        'data-cloak-style': profile.cloakStyle,
        'data-aura-style': profile.auraStyle,
        'data-skin-color': profile.skinColor,
        'data-armor-color': profile.armorColor,
        'data-cloak-color': profile.cloakColor,
        'data-accent-color': profile.accentColor,
        'data-headgear-color': profile.headgearColor,
        'data-weapon-color': profile.weaponColor,
        'data-shield-color': profile.shieldColor,
        'data-armor-trim-color': profile.armorTrimColor,
        'data-aura-color': profile.auraColor,
        'data-role': profile.role,
      };
      const expectedValue = expectedValues[attribute];
      const serializedAttribute = `${attribute}="${expectedValue}"`;

      expect(cardMarkup).toContain(serializedAttribute);
      expect(viewportMarkup).toContain(serializedAttribute);
    }

    expect(cardMarkup).toContain('data-visual-part="cloak"');
    expect(cardMarkup).toContain('data-visual-part="armor"');
    expect(cardMarkup).toContain('data-visual-part="headgear"');
    expect(cardMarkup).toContain('data-visual-part="weapon"');
    expect(cardMarkup).toContain(`data-visual-part="profile" data-concept="${profile.concept}"`);
    if (rarity === 'common') {
      expect(cardMarkup).toContain('data-visual-part="common-shield"');
    } else {
      expect(cardMarkup).not.toContain('data-visual-part="common-shield"');
    }
    },
  );
});