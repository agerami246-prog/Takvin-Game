/**
 * نقطه ورود یکپارچه موتور متریال رویه‌ای PBR و نورپردازی سینمایی (نقشه‌راه ۷ — فازهای ۲۴۱ تا ۲۵۰ کل)
 */

export {
  resolvePbrResolutionForPreset,
  synthesizeProceduralPbrMaps,
  type ProceduralPbrMaterialFamily,
  type ProceduralPbrMapSet,
} from './proceduralPbrAtlasEngine';

export {
  resolveClimateTintFromTempAndMoisture,
  getOrCreateCachedPbrMapSet,
  getProceduralPbrCacheSize,
  disposeProceduralPbrCache,
  type ClimateTintPreset,
} from './pbrTextureCacheEngine';

export {
  computeCinematicLightingDirective,
  type TakvinSensoryMood,
  type CinematicLightingInput,
  type CinematicLightingDirective,
} from './cinematicLightingDirector';

export {
  runRoadmap7UnifiedAudit,
  type Roadmap7AuditReport,
} from './roadmap7AuditEngine';
