/**
 * کش هوشمند بافت‌های رویه‌ای PBR با پاک‌سازی قطعی .dispose() (فاز ۲۲ از نقشه‌راه ۷ — فاز ۲۴۲ کل)
 *
 * پالت بافت‌ها را به اقلیم سیاره در TakvinGenesisAI وصل می‌کند و از تولید تکراری بافت جلوگیری می‌کند.
 */

import {
  resolvePbrResolutionForPreset,
  synthesizeProceduralPbrMaps,
  type ProceduralPbrMapSet,
  type ProceduralPbrMaterialFamily,
} from './proceduralPbrAtlasEngine';

export type ClimateTintPreset = 'temperate' | 'arid' | 'polar' | 'volcanic';

const CLIMATE_TINT_HEX: Readonly<Record<ClimateTintPreset, string>> = {
  temperate: '#ffffff',
  arid: '#f6e3c5',
  polar: '#dceeff',
  volcanic: '#e6cfc2',
};

const pbrCache = new Map<string, ProceduralPbrMapSet>();

export function resolveClimateTintFromTempAndMoisture(
  avgTempC: number,
  moisture: number,
): ClimateTintPreset {
  if (avgTempC > 55) return 'volcanic';
  if (avgTempC < 6) return 'polar';
  if (avgTempC > 27 && moisture < 0.45) return 'arid';
  return 'temperate';
}

export function getOrCreateCachedPbrMapSet(
  family: ProceduralPbrMaterialFamily,
  options?: {
    graphicsQuality?: string;
    thermalPresetId?: string;
    climateTint?: ClimateTintPreset;
  },
): ProceduralPbrMapSet {
  const resolution = resolvePbrResolutionForPreset(
    options?.graphicsQuality,
    options?.thermalPresetId,
  );
  const tintPreset = options?.climateTint ?? 'temperate';
  const key = `${family}:${resolution}:${tintPreset}`;

  const existing = pbrCache.get(key);
  if (existing) {
    return existing;
  }

  const created = synthesizeProceduralPbrMaps(
    family,
    resolution,
    CLIMATE_TINT_HEX[tintPreset],
  );
  pbrCache.set(key, created);
  return created;
}

export function getProceduralPbrCacheSize(): number {
  return pbrCache.size;
}

export function disposeProceduralPbrCache(): void {
  for (const entry of pbrCache.values()) {
    entry.dispose();
  }
  pbrCache.clear();
}
