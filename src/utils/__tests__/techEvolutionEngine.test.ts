import { describe, expect, it, vi } from 'vitest';
import {
  calculateTechEvolutionBonuses,
  createInitialTechTree,
  getProjectedResourceGain,
  getTechUpgradeCost,
  isTechUnlocked,
  researchTechNode,
  TechNodeState,
} from '../techEvolutionEngine';
import { buildTechTreeGraphLayout } from '../../components/TechTreeVisualization';
import {
  createResearchParticleBurst,
  triggerTechResearchHaptics,
} from '../../components/TechEvolutionPanel';

describe('techEvolutionEngine', () => {
  it('creates the canonical 6-node tech tree with 2 weapons, 2 armor, and 2 rare_tech nodes at level 0', () => {
    const tree = createInitialTechTree();
    expect(tree).toHaveLength(6);
    expect(tree.filter((n) => n.branch === 'weapons')).toHaveLength(2);
    expect(tree.filter((n) => n.branch === 'armor')).toHaveLength(2);
    expect(tree.filter((n) => n.branch === 'rare_tech')).toHaveLength(2);
    expect(tree.every((n) => n.level === 0 && n.maxLevel >= 3)).toBe(true);
  });

  it('correctly evaluates prerequisite lock and unlock states', () => {
    const tree = createInitialTechTree();
    const plasma = tree.find((n) => n.id === 'plasma_artillery')!;
    const quantum = tree.find((n) => n.id === 'quantum_disruptor_beam')!;

    expect(isTechUnlocked(plasma, tree)).toBe(true);
    expect(isTechUnlocked(quantum, tree)).toBe(false);

    const unlockedTree = tree.map((n) =>
      n.id === 'plasma_artillery' ? { ...n, level: 1 } : n
    );
    expect(isTechUnlocked(quantum, unlockedTree)).toBe(true);
  });

  it('scales upgrade cost with node level and returns zeros at maxLevel', () => {
    const tree = createInitialTechTree();
    const plasma0 = tree.find((n) => n.id === 'plasma_artillery')!;
    const cost0 = getTechUpgradeCost(plasma0);
    const cost2 = getTechUpgradeCost({ ...plasma0, level: 2 });
    const costMax = getTechUpgradeCost({ ...plasma0, level: plasma0.maxLevel });

    expect(cost0.materials).toBe(120);
    expect(cost2.materials).toBeGreaterThan(cost0.materials);
    expect(cost2.energy).toBeGreaterThan(cost0.energy);
    expect(costMax).toEqual({ materials: 0, energy: 0, gold: 0 });
  });

  it('researches an unlocked node when affordable and deducts exact resources', () => {
    const tree = createInitialTechTree();
    const initialBag = { materials: 500, energy: 400, gold: 300 };

    const result = researchTechNode(tree, 'plasma_artillery', initialBag);
    expect(result.success).toBe(true);
    expect(result.costPaid).toEqual({ materials: 120, energy: 90, gold: 60 });
    expect(result.updatedResources).toEqual({ materials: 380, energy: 310, gold: 240 });
    expect(result.updatedNodes.find((n) => n.id === 'plasma_artillery')?.level).toBe(1);
  });

  it('rejects researching a node whose prerequisite is still at level 0', () => {
    const tree = createInitialTechTree();
    const richBag = { materials: 5000, energy: 5000, gold: 5000 };

    const result = researchTechNode(tree, 'quantum_disruptor_beam', richBag);
    expect(result.success).toBe(false);
    expect(result.costPaid).toEqual({ materials: 0, energy: 0, gold: 0 });
    expect(result.updatedResources).toEqual(richBag);
    expect(result.updatedNodes.find((n) => n.id === 'quantum_disruptor_beam')?.level).toBe(0);
  });

  it('rejects researching a node when resources are insufficient', () => {
    const tree = createInitialTechTree();
    const poorBag = { materials: 50, energy: 20, gold: 10 };

    const result = researchTechNode(tree, 'nanocomposite_armor', poorBag);
    expect(result.success).toBe(false);
    expect(result.updatedResources).toEqual(poorBag);
    expect(result.updatedNodes.find((n) => n.id === 'nanocomposite_armor')?.level).toBe(0);
  });

  it('rejects researching a node that has already reached maxLevel', () => {
    const tree = createInitialTechTree().map((n) =>
      n.id === 'singularity_engine' ? { ...n, level: n.maxLevel } : n
    );
    const richBag = { materials: 5000, energy: 5000, gold: 5000 };

    const result = researchTechNode(tree, 'singularity_engine', richBag);
    expect(result.success).toBe(false);
    expect(result.costPaid).toEqual({ materials: 0, energy: 0, gold: 0 });
  });

  it('returns baseline bonuses when all tech nodes are unresearched', () => {
    const tree = createInitialTechTree();
    const bonuses = calculateTechEvolutionBonuses(tree);

    expect(bonuses).toEqual({
      weaponPowerMultiplier: 1,
      armorMitigationBonus: 0,
      shieldEfficiencyBonus: 0,
      resourceYieldMultiplier: 1,
      rareTechCount: 0,
    });
  });

  it('aggregates bonuses across weapon, armor, and rare_tech branches and counts rareTechCount', () => {
    const tree = createInitialTechTree().map((node) => {
      if (node.id === 'plasma_artillery') return { ...node, level: 2 };
      if (node.id === 'nanocomposite_armor') return { ...node, level: 2 };
      if (node.id === 'singularity_engine') return { ...node, level: 1 };
      if (node.id === 'dao_law_alignment') return { ...node, level: 2 };
      return node;
    });

    const bonuses = calculateTechEvolutionBonuses(tree);
    expect(bonuses.weaponPowerMultiplier).toBeGreaterThan(1.2);
    expect(bonuses.armorMitigationBonus).toBeGreaterThan(0.1);
    expect(bonuses.shieldEfficiencyBonus).toBeGreaterThan(0.1);
    expect(bonuses.resourceYieldMultiplier).toBeGreaterThan(1.3);
    expect(bonuses.rareTechCount).toBe(2);
  });

  it('clamps mitigation/shield bonuses at 0.5 and guards against NaN or negative values', () => {
    const extremeNodes: TechNodeState[] = createInitialTechTree().map((node) => ({
      ...node,
      level: 999,
      maxLevel: 100,
      baseCost: { materials: -50, energy: Number.NaN, gold: Number.POSITIVE_INFINITY },
    }));

    const bonuses = calculateTechEvolutionBonuses(extremeNodes);
    expect(bonuses.armorMitigationBonus).toBeLessThanOrEqual(0.5);
    expect(bonuses.shieldEfficiencyBonus).toBeLessThanOrEqual(0.5);

    const nanCost = getTechUpgradeCost({
      ...extremeNodes[0],
      level: -4,
      maxLevel: 5,
    });
    expect(nanCost).toEqual({ materials: 0, energy: 0, gold: 0 });
  });

  it('calculates getProjectedResourceGain accurately across unresearched and upgraded tech nodes', () => {
    const initialTree = createInitialTechTree();
    expect(getProjectedResourceGain(initialTree)).toEqual({
      materials: 0,
      energy: 0,
      gold: 0,
    });

    const levelOneTree = initialTree.map((n) =>
      n.id === 'plasma_artillery' ? { ...n, level: 1 } : n
    );
    const gainLvl1 = getProjectedResourceGain(levelOneTree);
    expect(gainLvl1.materials).toBeGreaterThan(0);
    expect(gainLvl1.energy).toBeGreaterThan(0);
    expect(gainLvl1.gold).toBeGreaterThan(0);

    const higherTree = initialTree.map((n) => {
      if (n.id === 'plasma_artillery') return { ...n, level: 3 };
      if (n.id === 'singularity_engine') return { ...n, level: 2 };
      return n;
    });
    const gainHigher = getProjectedResourceGain(higherTree);
    expect(gainHigher.materials).toBeGreaterThan(gainLvl1.materials);
    expect(gainHigher.energy).toBeGreaterThan(gainLvl1.energy);
    expect(gainHigher.gold).toBeGreaterThan(gainLvl1.gold);
  });

  it('builds a D3 hierarchical graph layout for TechTreeVisualization with nodes and prerequisite links', () => {
    const tree = createInitialTechTree().map((n) =>
      n.id === 'plasma_artillery' ? { ...n, level: 1 } : n
    );
    const layout = buildTechTreeGraphLayout(tree, 720, 360);

    expect(layout.nodes).toHaveLength(6);
    expect(layout.links).toHaveLength(3);

    const weaponLink = layout.links.find(
      (l) => l.sourceId === 'plasma_artillery' && l.targetId === 'quantum_disruptor_beam'
    );
    expect(weaponLink).toBeDefined();
    expect(weaponLink?.unlocked).toBe(true);
    expect(weaponLink?.pathD).toContain('M');
    expect(weaponLink?.pathD).toContain('C');
  });

  it('triggers haptic feedback when supported and generates radial research particles', () => {
    const vibrateMock = vi.fn().mockReturnValue(true);
    expect(triggerTechResearchHaptics({ vibrate: vibrateMock })).toBe(true);
    expect(vibrateMock).toHaveBeenCalledWith([30, 20, 50]);

    expect(triggerTechResearchHaptics(undefined)).toBe(false);

    const particles = createResearchParticleBurst(10);
    expect(particles).toHaveLength(10);
    expect(particles.every((p) => Number.isFinite(p.dx) && Number.isFinite(p.dy))).toBe(true);
  });
});

