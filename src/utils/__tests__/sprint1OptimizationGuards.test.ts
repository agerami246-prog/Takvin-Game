import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(__dirname, '../../..');

describe('Sprint 1 Optimization & Asset Hygiene Guards', () => {
  it('keeps public/models free of Blender (.blend) source files while preserving .glb assets', () => {
    const modelsDir = path.join(REPO_ROOT, 'public/models');
    const files = fs.readdirSync(modelsDir);
    const blendFiles = files.filter((f) => f.endsWith('.blend'));
    const glbFiles = files.filter((f) => f.endsWith('.glb'));

    expect(blendFiles).toEqual([]);
    expect(glbFiles.length).toBeGreaterThanOrEqual(29);
  });

  it('uses modular tree-shakeable d3 imports instead of wildcard namespace imports', () => {
    const panels = [
      'src/components/ExplorationPanel.tsx',
      'src/components/TechTreeVisualization.tsx',
    ];
    for (const relPath of panels) {
      const src = fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf-8');
      expect(src).not.toMatch(/import\s+\*\s+as\s+d3\s+from\s+['"]d3['"]/);
    }
  });

  it('avoids per-selection/frame Vector3 heap allocations for selectedCreaturePosRef in LivingWorldLayers3D', () => {
    const src = fs.readFileSync(
      path.join(REPO_ROOT, 'src/components/LivingWorldLayers3D.tsx'),
      'utf-8',
    );
    expect(src).toContain('writeSelectedCreaturePos');
    expect(src).not.toMatch(/selectedCreaturePosRef\.current\s*=\s*new\s+THREE\.Vector3\(/);
  });

  it('avoids per-call THREE.Color heap allocations inside BattleArena3D tintColor helper', () => {
    const src = fs.readFileSync(
      path.join(REPO_ROOT, 'src/components/BattleArena3D.tsx'),
      'utf-8',
    );
    expect(src).toContain('_tintColorScratchA');
    expect(src).not.toMatch(/new\s+THREE\.Color\(hex\)\.lerp\(new\s+THREE\.Color\(targetHex\)/);
  });
});
