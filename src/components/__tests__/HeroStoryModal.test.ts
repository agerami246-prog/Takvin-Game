import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Hero } from '../../types/game';
import { HeroStoryModal } from '../HeroStoryModal';

const testHero: Hero = {
  id: 'hero-story-test-1',
  name: 'آرتین',
  title: 'شاهزاده ستاره‌ها',
  race: 'ستاره‌زاد',
  heroClass: 'mage',
  power: 150,
  age: 28,
  ability: 'باران اختر',
  rarity: 'legendary',
  seedId: 'eden' as Hero['seedId'],
  knowledgeLevelAtCreation: 2,
  xp: 350,
  unlockedSkills: [],
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('HeroStoryModal', () => {
  it('renders nothing when closed or hero is null', () => {
    const markupClosed = renderToStaticMarkup(
      React.createElement(HeroStoryModal, {
        isOpen: false,
        hero: testHero,
        onClose: vi.fn(),
      }),
    );
    expect(markupClosed).toBe('');

    const markupNullHero = renderToStaticMarkup(
      React.createElement(HeroStoryModal, {
        isOpen: true,
        hero: null,
        onClose: vi.fn(),
      }),
    );
    expect(markupNullHero).toBe('');
  });

  it('renders the hero story modal with dialog attributes, hero name, race, and lore chapters', () => {
    const markup = renderToStaticMarkup(
      React.createElement(HeroStoryModal, {
        isOpen: true,
        hero: testHero,
        onClose: vi.fn(),
      }),
    );

    expect(markup).toContain('role="dialog"');
    expect(markup).toContain('aria-modal="true"');
    expect(markup).toContain('آرتین');
    expect(markup).toContain('طومار تبار و سرآغاز');
    expect(markup).toContain('فصل‌های سرگذشت');
    expect(markup).toContain('بستن');
  });
});
