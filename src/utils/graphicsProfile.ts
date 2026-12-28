export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface GraphicsProfile {
  dpr: [number, number];
  shadows: boolean;
  shadowMapSize: number;
  antialias: boolean;
  terrainSegments: number;
  maxWeatherParticles: number;
}

const GRAPHICS_PROFILES: Record<GraphicsQuality, GraphicsProfile> = {
  low: {
    dpr: [1, 1],
    shadows: false,
    shadowMapSize: 512,
    antialias: false,
    terrainSegments: 64,
    maxWeatherParticles: 400,
  },
  medium: {
    dpr: [1, 1.25],
    shadows: true,
    shadowMapSize: 1024,
    antialias: false,
    terrainSegments: 112,
    maxWeatherParticles: 1000,
  },
  high: {
    dpr: [1, 1.5],
    shadows: true,
    shadowMapSize: 2048,
    antialias: true,
    terrainSegments: 192,
    maxWeatherParticles: 2500,
  },
};

export function getGraphicsProfile(quality: GraphicsQuality): GraphicsProfile {
  const profile = GRAPHICS_PROFILES[quality] ?? GRAPHICS_PROFILES.high;
  return {
    ...profile,
    dpr: [profile.dpr[0], profile.dpr[1]],
  };
}

interface NavigatorWithDeviceMemory extends Navigator {
  deviceMemory?: number;
}

const MOBILE_VIEWPORT_MAX_WIDTH = 768;
const CONSTRAINED_CPU_CORES_THRESHOLD = 4;
const CONSTRAINED_DEVICE_MEMORY_GB_THRESHOLD = 2;

export function detectDefaultGraphicsQuality(): GraphicsQuality {
  if (typeof window === 'undefined') {
    return 'high';
  }

  let hasCoarsePointer = false;
  try {
    if (typeof window.matchMedia === 'function') {
      hasCoarsePointer = Boolean(window.matchMedia('(pointer: coarse)')?.matches);
    }
  } catch {
    hasCoarsePointer = false;
  }

  const nav: NavigatorWithDeviceMemory | undefined =
    typeof navigator !== 'undefined' ? (navigator as NavigatorWithDeviceMemory) : undefined;

  const hasTouchPoints =
    typeof nav?.maxTouchPoints === 'number' && nav.maxTouchPoints > 0;

  const isNarrowViewport =
    typeof window.innerWidth === 'number' &&
    window.innerWidth > 0 &&
    window.innerWidth <= MOBILE_VIEWPORT_MAX_WIDTH;

  const isMobileOrTouch = hasCoarsePointer || hasTouchPoints || isNarrowViewport;

  if (!isMobileOrTouch) {
    return 'high';
  }

  const hardwareConcurrency =
    typeof nav?.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0
      ? nav.hardwareConcurrency
      : undefined;

  const deviceMemory =
    typeof nav?.deviceMemory === 'number' && nav.deviceMemory > 0
      ? nav.deviceMemory
      : undefined;

  const isConstrainedCpu =
    hardwareConcurrency !== undefined &&
    hardwareConcurrency <= CONSTRAINED_CPU_CORES_THRESHOLD;

  const isConstrainedMemory =
    deviceMemory !== undefined &&
    deviceMemory <= CONSTRAINED_DEVICE_MEMORY_GB_THRESHOLD;

  if (isConstrainedCpu || isConstrainedMemory) {
    return 'low';
  }

  return 'medium';
}
