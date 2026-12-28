import { describe, it, expect } from 'vitest';
import {
  IRANSHAHR_MONUMENTS,
  IRANSHAHR_LITERARY_PIECES,
  getIranShahrMonuments,
  getIranShahrLiteraryPieces,
  getIranShahrMonumentById,
  getIranShahrLiteraryPieceById,
  getFestivalPriorityMonuments,
  getFestivalPriorityLiteraryPieces,
} from '../iranplanetRegistry';

describe('iranplanetRegistry (Roadmap 3, Phase 1)', () => {
  it('contains exactly 20 historical monuments', () => {
    const monuments = getIranShahrMonuments();
    expect(monuments).toHaveLength(20);
    expect(IRANSHAHR_MONUMENTS).toHaveLength(20);
  });

  it('contains exactly 20 literary and mythological pieces', () => {
    const pieces = getIranShahrLiteraryPieces();
    expect(pieces).toHaveLength(20);
    expect(IRANSHAHR_LITERARY_PIECES).toHaveLength(20);
  });

  it('validates monument lookup by id and non-finite / invalid input handling', () => {
    const monument = getIranShahrMonumentById('shushtar_watermills');
    expect(monument).toBeDefined();
    expect(monument?.name).toBe('سازه‌های آبی شوشتر');
    expect(monument?.festivalPriority).toBe(true);

    expect(getIranShahrMonumentById('non_existent')).toBeUndefined();
    expect(getIranShahrMonumentById('' as any)).toBeUndefined();
    expect(getIranShahrMonumentById(null as any)).toBeUndefined();
  });

  it('validates literary piece lookup by id and non-finite / invalid input handling', () => {
    const piece = getIranShahrLiteraryPieceById('nowruz_spring_festival');
    expect(piece).toBeDefined();
    expect(piece?.title).toContain('نوروز');
    expect(piece?.festivalPriority).toBe(true);

    expect(getIranShahrLiteraryPieceById('invalid')).toBeUndefined();
    expect(getIranShahrLiteraryPieceById('' as any)).toBeUndefined();
    expect(getIranShahrLiteraryPieceById(undefined as any)).toBeUndefined();
  });

  it('filters festival priority monuments and literary pieces correctly', () => {
    const priorityMonuments = getFestivalPriorityMonuments();
    expect(priorityMonuments.length).toBeGreaterThan(0);
    for (const m of priorityMonuments) {
      expect(m.festivalPriority).toBe(true);
    }

    const priorityPieces = getFestivalPriorityLiteraryPieces();
    expect(priorityPieces.length).toBeGreaterThan(0);
    for (const p of priorityPieces) {
      expect(p.festivalPriority).toBe(true);
    }

    const totalFestival = priorityMonuments.length + priorityPieces.length;
    expect(totalFestival).toBe(23);
  });

  it('ensures all monuments and pieces have required properties and valid costs', () => {
    for (const m of IRANSHAHR_MONUMENTS) {
      expect(typeof m.id).toBe('string');
      expect(m.id.length).toBeGreaterThan(0);
      expect(typeof m.name).toBe('string');
      expect(m.name.length).toBeGreaterThan(0);
      expect(typeof m.description).toBe('string');
      expect(typeof m.mechanicalEffect).toBe('string');
      expect(typeof m.baseCost.gold).toBe('number');
      expect(Number.isFinite(m.baseCost.gold)).toBe(true);
      expect(m.baseCost.gold).toBeGreaterThanOrEqual(0);
    }

    for (const p of IRANSHAHR_LITERARY_PIECES) {
      expect(typeof p.id).toBe('string');
      expect(p.id.length).toBeGreaterThan(0);
      expect(typeof p.title).toBe('string');
      expect(typeof p.snippet).toBe('string');
      expect(typeof p.gameplayChoice).toBe('string');
    }
  });
});
