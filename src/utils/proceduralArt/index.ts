/**
 * نقطه ورود یکپارچه موتور مدلسازی انسانی و معماری رویه‌ای (نقشه‌راه ۷ — فازهای ۲۳۱ تا ۲۴۰ کل)
 */

export {
  MAX_PROCEDURAL_ART_DRAW_CALLS,
  resolveProceduralArtLod,
  type ProceduralArtLodTier,
  type ProceduralLodProfile,
} from './proceduralArtLodPolicy';

export {
  deriveHumanoidMorphologyFromAi,
  deriveArchitecturePaletteFromAi,
  type ArchitecturalRoofStyle,
  type TakvinPlanetArtGenes,
  type HumanoidMorphologyProfile,
  type ArchitectureCulturePalette,
} from './takvinAiMorphologyAdapter';

export {
  HUMANOID_ROLE_ATTIRE,
  getHumanoidRoleAttire,
  type HumanoidRoleKind,
  type HumanoidRoleAttireSpec,
} from './humanoidAttireAndRoleEngine';

export {
  buildArticulatedHumanoidGeometry,
  type ArticulatedHumanoidBuildOptions,
} from './articulatedHumanoidBuilder';

export {
  createHumanoidMotionPoolSoA,
  stepHumanoidMotionPoolInPlace,
  type HumanoidMotionMode,
  type HumanoidMotionPoolSoA,
} from './proceduralLimbAnimationEngine';

export { buildSculptedLandmarkGeometry } from './sculptedLandmarkArchitectureBuilder';
