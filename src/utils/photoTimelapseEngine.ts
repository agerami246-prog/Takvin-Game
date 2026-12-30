export type PhotoFilterId =
  | 'none'
  | 'cinematic_gold'
  | 'astral_noir'
  | 'neon_nebula'
  | 'warm_vintage'
  | 'emerald_dao';

export type CameraPresetId =
  | 'orbital_wide'
  | 'equator_close'
  | 'polar_crown'
  | 'free_fly';

export type TimelapseSpeedMs = 250 | 500 | 1000;

export interface PhotoFilterSpec {
  id: PhotoFilterId;
  nameFa: string;
  nameEn: string;
  cssFilter: string;
  vignetteOpacity: number;
}

export interface CameraPresetSpec {
  id: CameraPresetId;
  nameFa: string;
  nameEn: string;
  fov: number;
  distanceMultiplier: number;
}

export interface TimelapseFrame {
  id: string;
  year: number;
  labelFa: string;
  labelEn: string;
  population: number;
  empirePower: number;
  filterId: PhotoFilterId;
  cameraPreset: CameraPresetId;
  capturedManual: boolean;
}

export interface PhotoTimelapseState {
  photoModeActive: boolean;
  activeFilterId: PhotoFilterId;
  activeCameraPreset: CameraPresetId;
  exposurePercent: number;
  bloomIntensity: number;
  autoRecordEnabled: boolean;
  autoRecordIntervalYears: number;
  playbackActive: boolean;
  playbackIndex: number;
  playbackSpeedMs: TimelapseSpeedMs;
  frames: TimelapseFrame[];
  totalSnapshotsTaken: number;
}

export interface PhotoTimelapseSummary {
  totalFrames: number;
  earliestYear: number;
  latestYear: number;
  spanYears: number;
  activeFilterNameFa: string;
  activeFilterNameEn: string;
  combinedCssFilter: string;
  canPlayTimelapse: boolean;
}

export const MAX_TIMELAPSE_FRAMES = 60;
export const MIN_EXPOSURE_PERCENT = 50;
export const MAX_EXPOSURE_PERCENT = 150;
export const MIN_BLOOM_INTENSITY = 0;
export const MAX_BLOOM_INTENSITY = 100;

export const PHOTO_FILTERS: PhotoFilterSpec[] = [
  {
    id: 'none',
    nameFa: 'طبیعی',
    nameEn: 'Natural',
    cssFilter: 'none',
    vignetteOpacity: 0,
  },
  {
    id: 'cinematic_gold',
    nameFa: 'طلایی سینمایی',
    nameEn: 'Cinematic Gold',
    cssFilter: 'sepia(0.28) saturate(1.25) contrast(1.08)',
    vignetteOpacity: 0.35,
  },
  {
    id: 'astral_noir',
    nameFa: 'نوار اختری',
    nameEn: 'Astral Noir',
    cssFilter: 'grayscale(0.85) contrast(1.28) brightness(0.94)',
    vignetteOpacity: 0.55,
  },
  {
    id: 'neon_nebula',
    nameFa: 'سحابی نئون',
    nameEn: 'Neon Nebula',
    cssFilter: 'saturate(1.45) hue-rotate(15deg) contrast(1.12)',
    vignetteOpacity: 0.3,
  },
  {
    id: 'warm_vintage',
    nameFa: 'کلاسیک گرم',
    nameEn: 'Warm Vintage',
    cssFilter: 'sepia(0.45) contrast(0.96) saturate(1.1)',
    vignetteOpacity: 0.45,
  },
  {
    id: 'emerald_dao',
    nameFa: 'زمرد دائو',
    nameEn: 'Emerald Dao',
    cssFilter: 'hue-rotate(-25deg) saturate(1.3) contrast(1.06)',
    vignetteOpacity: 0.25,
  },
];

export const CAMERA_PRESETS: CameraPresetSpec[] = [
  {
    id: 'orbital_wide',
    nameFa: 'نمای باز مداری',
    nameEn: 'Orbital Wide',
    fov: 45,
    distanceMultiplier: 1.4,
  },
  {
    id: 'equator_close',
    nameFa: 'کلوزآپ استوا',
    nameEn: 'Equator Close-Up',
    fov: 35,
    distanceMultiplier: 0.85,
  },
  {
    id: 'polar_crown',
    nameFa: 'تاج قطبی',
    nameEn: 'Polar Crown',
    fov: 40,
    distanceMultiplier: 1.1,
  },
  {
    id: 'free_fly',
    nameFa: 'پرواز آزاد',
    nameEn: 'Free Fly',
    fov: 55,
    distanceMultiplier: 1.0,
  },
];

function sanitizeFiniteNumber(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Object.is(value, -0) ? 0 : value;
}

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const num = sanitizeFiniteNumber(value, fallback);
  return Math.max(min, Math.min(max, num));
}

function resolveFilterSpec(filterId: unknown): PhotoFilterSpec {
  return (
    PHOTO_FILTERS.find((item) => item.id === filterId) ?? PHOTO_FILTERS[0]
  );
}

function resolveCameraPresetSpec(presetId: unknown): CameraPresetSpec {
  return (
    CAMERA_PRESETS.find((item) => item.id === presetId) ?? CAMERA_PRESETS[0]
  );
}

export function createInitialPhotoTimelapseState(): PhotoTimelapseState {
  return {
    photoModeActive: false,
    activeFilterId: 'none',
    activeCameraPreset: 'orbital_wide',
    exposurePercent: 100,
    bloomIntensity: 35,
    autoRecordEnabled: true,
    autoRecordIntervalYears: 2,
    playbackActive: false,
    playbackIndex: 0,
    playbackSpeedMs: 500,
    frames: [],
    totalSnapshotsTaken: 0,
  };
}

export function togglePhotoMode(
  state: PhotoTimelapseState,
  forceValue?: boolean,
): PhotoTimelapseState {
  const nextActive =
    typeof forceValue === 'boolean' ? forceValue : !state.photoModeActive;
  return {
    ...state,
    photoModeActive: nextActive,
  };
}

export function selectPhotoFilter(
  state: PhotoTimelapseState,
  filterId: PhotoFilterId,
): {
  success: boolean;
  updatedState: PhotoTimelapseState;
  filter: PhotoFilterSpec | null;
} {
  const matched = PHOTO_FILTERS.find((item) => item.id === filterId) ?? null;
  if (!matched) {
    return {
      success: false,
      updatedState: state,
      filter: null,
    };
  }
  return {
    success: true,
    updatedState: {
      ...state,
      activeFilterId: matched.id,
    },
    filter: matched,
  };
}

export function selectCameraPreset(
  state: PhotoTimelapseState,
  presetId: CameraPresetId,
): {
  success: boolean;
  updatedState: PhotoTimelapseState;
  preset: CameraPresetSpec | null;
} {
  const matched = CAMERA_PRESETS.find((item) => item.id === presetId) ?? null;
  if (!matched) {
    return {
      success: false,
      updatedState: state,
      preset: null,
    };
  }
  return {
    success: true,
    updatedState: {
      ...state,
      activeCameraPreset: matched.id,
    },
    preset: matched,
  };
}

export function adjustPhotoLighting(
  state: PhotoTimelapseState,
  adjustment: { exposurePercent?: number; bloomIntensity?: number },
): PhotoTimelapseState {
  if (!adjustment || typeof adjustment !== 'object') {
    return state;
  }

  const currentExposure = clampNumber(
    state.exposurePercent,
    MIN_EXPOSURE_PERCENT,
    MAX_EXPOSURE_PERCENT,
    100,
  );
  const currentBloom = clampNumber(
    state.bloomIntensity,
    MIN_BLOOM_INTENSITY,
    MAX_BLOOM_INTENSITY,
    35,
  );

  const nextExposure =
    adjustment.exposurePercent === undefined
      ? currentExposure
      : clampNumber(
          adjustment.exposurePercent,
          MIN_EXPOSURE_PERCENT,
          MAX_EXPOSURE_PERCENT,
          currentExposure,
        );

  const nextBloom =
    adjustment.bloomIntensity === undefined
      ? currentBloom
      : clampNumber(
          adjustment.bloomIntensity,
          MIN_BLOOM_INTENSITY,
          MAX_BLOOM_INTENSITY,
          currentBloom,
        );

  return {
    ...state,
    exposurePercent: Math.round(nextExposure),
    bloomIntensity: Math.round(nextBloom),
  };
}

export function buildCombinedCssFilter(state: PhotoTimelapseState): string {
  const filter = resolveFilterSpec(state.activeFilterId);
  const exposure = clampNumber(
    state.exposurePercent,
    MIN_EXPOSURE_PERCENT,
    MAX_EXPOSURE_PERCENT,
    100,
  );
  const bloom = clampNumber(
    state.bloomIntensity,
    MIN_BLOOM_INTENSITY,
    MAX_BLOOM_INTENSITY,
    0,
  );

  if (filter.id === 'none' && exposure === 100 && bloom === 0) {
    return 'none';
  }

  const parts: string[] = [];
  if (filter.cssFilter !== 'none') {
    parts.push(filter.cssFilter);
  }
  if (exposure !== 100) {
    parts.push(`brightness(${(exposure / 100).toFixed(2)})`);
  }
  if (bloom > 0) {
    const contrastBoost = (1 + bloom * 0.002).toFixed(3);
    const saturateBoost = (1 + bloom * 0.003).toFixed(3);
    parts.push(`contrast(${contrastBoost}) saturate(${saturateBoost})`);
  }

  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function captureTimelapseFrame(
  state: PhotoTimelapseState,
  snapshot: {
    year: number;
    population: number;
    empirePower: number;
    labelFa?: string;
    labelEn?: string;
    capturedManual?: boolean;
  },
): {
  updatedState: PhotoTimelapseState;
  capturedFrame: TimelapseFrame;
} {
  const safeYear = Math.max(
    0,
    Math.floor(sanitizeFiniteNumber(snapshot?.year, 0)),
  );
  const safePopulation = Math.max(
    0,
    sanitizeFiniteNumber(snapshot?.population, 0),
  );
  const safeEmpirePower = Math.max(
    0,
    sanitizeFiniteNumber(snapshot?.empirePower, 0),
  );
  const capturedManual =
    typeof snapshot?.capturedManual === 'boolean'
      ? snapshot.capturedManual
      : true;

  const trimmedFa =
    typeof snapshot?.labelFa === 'string' ? snapshot.labelFa.trim() : '';
  const trimmedEn =
    typeof snapshot?.labelEn === 'string' ? snapshot.labelEn.trim() : '';

  const labelFa = trimmedFa.length > 0 ? trimmedFa : `ثبت سال ${safeYear}`;
  const labelEn =
    trimmedEn.length > 0 ? trimmedEn : `Year ${safeYear} Snapshot`;

  const prevTotal = Math.max(
    0,
    Math.floor(sanitizeFiniteNumber(state.totalSnapshotsTaken, 0)),
  );
  const nextTotal = prevTotal + 1;

  const validFilter = resolveFilterSpec(state.activeFilterId);
  const validPreset = resolveCameraPresetSpec(state.activeCameraPreset);

  const capturedFrame: TimelapseFrame = {
    id: `frame_${nextTotal}_y${safeYear}`,
    year: safeYear,
    labelFa,
    labelEn,
    population: safePopulation,
    empirePower: safeEmpirePower,
    filterId: validFilter.id,
    cameraPreset: validPreset.id,
    capturedManual,
  };

  const existingFrames = Array.isArray(state.frames) ? state.frames : [];
  let nextFrames = [...existingFrames, capturedFrame];

  if (nextFrames.length > MAX_TIMELAPSE_FRAMES) {
    const originFrame = nextFrames[0];
    const recentTail = nextFrames.slice(
      nextFrames.length - (MAX_TIMELAPSE_FRAMES - 1),
    );
    nextFrames = [originFrame, ...recentTail];
  }

  const safeCurrentIndex = clampNumber(
    state.playbackIndex,
    0,
    Math.max(0, nextFrames.length - 1),
    0,
  );

  const nextPlaybackIndex = state.playbackActive
    ? safeCurrentIndex
    : nextFrames.length - 1;

  return {
    updatedState: {
      ...state,
      frames: nextFrames,
      totalSnapshotsTaken: nextTotal,
      playbackIndex: nextPlaybackIndex,
    },
    capturedFrame,
  };
}

export function toggleAutoTimelapseRecord(
  state: PhotoTimelapseState,
  intervalYears?: 1 | 2 | 5,
): PhotoTimelapseState {
  if (intervalYears !== undefined) {
    if (intervalYears !== 1 && intervalYears !== 2 && intervalYears !== 5) {
      return state;
    }
    return {
      ...state,
      autoRecordIntervalYears: intervalYears,
    };
  }
  return {
    ...state,
    autoRecordEnabled: !state.autoRecordEnabled,
  };
}

export function toggleTimelapsePlayback(
  state: PhotoTimelapseState,
): PhotoTimelapseState {
  const frames = Array.isArray(state.frames) ? state.frames : [];
  if (frames.length < 2) {
    return {
      ...state,
      playbackActive: false,
    };
  }
  return {
    ...state,
    playbackActive: !state.playbackActive,
  };
}

export function setTimelapsePlaybackSpeed(
  state: PhotoTimelapseState,
  speedMs: TimelapseSpeedMs,
): PhotoTimelapseState {
  if (speedMs !== 250 && speedMs !== 500 && speedMs !== 1000) {
    return state;
  }
  return {
    ...state,
    playbackSpeedMs: speedMs,
  };
}

export function stepTimelapsePlayback(
  state: PhotoTimelapseState,
  direction: 'next' | 'prev' | 'reset',
): PhotoTimelapseState {
  const frames = Array.isArray(state.frames) ? state.frames : [];
  if (frames.length === 0) {
    return {
      ...state,
      playbackIndex: 0,
      playbackActive: false,
    };
  }

  const len = frames.length;
  const currentIdx = Math.floor(
    clampNumber(state.playbackIndex, 0, len - 1, 0),
  );

  let nextIdx = currentIdx;
  if (direction === 'reset') {
    nextIdx = 0;
  } else if (direction === 'next') {
    nextIdx = (currentIdx + 1) % len;
  } else if (direction === 'prev') {
    nextIdx = (currentIdx - 1 + len) % len;
  }

  return {
    ...state,
    playbackIndex: nextIdx,
  };
}

export function evaluatePhotoTimelapseSummary(
  state: PhotoTimelapseState,
): PhotoTimelapseSummary {
  const frames = Array.isArray(state.frames) ? state.frames : [];
  const totalFrames = frames.length;

  let earliestYear = 0;
  let latestYear = 0;

  if (totalFrames > 0) {
    const years = frames.map((frame) =>
      Math.max(0, Math.floor(sanitizeFiniteNumber(frame?.year, 0))),
    );
    earliestYear = Math.min(...years);
    latestYear = Math.max(...years);
  }

  const spanYears = Math.max(0, latestYear - earliestYear);
  const activeFilter = resolveFilterSpec(state.activeFilterId);

  return {
    totalFrames,
    earliestYear,
    latestYear,
    spanYears,
    activeFilterNameFa: activeFilter.nameFa,
    activeFilterNameEn: activeFilter.nameEn,
    combinedCssFilter: buildCombinedCssFilter(state),
    canPlayTimelapse: totalFrames >= 2,
  };
}

export function advanceTimelapseTick(
  state: PhotoTimelapseState,
  snapshot: { year: number; population: number; empirePower: number },
): {
  updatedState: PhotoTimelapseState;
  recordedFrame: TimelapseFrame | null;
  summary: PhotoTimelapseSummary;
} {
  const frames = Array.isArray(state.frames) ? state.frames : [];
  const interval =
    state.autoRecordIntervalYears === 1 ||
    state.autoRecordIntervalYears === 2 ||
    state.autoRecordIntervalYears === 5
      ? state.autoRecordIntervalYears
      : 2;

  if (!state.autoRecordEnabled) {
    return {
      updatedState: state,
      recordedFrame: null,
      summary: evaluatePhotoTimelapseSummary(state),
    };
  }

  const sanitizedYear = Math.max(
    0,
    Math.floor(sanitizeFiniteNumber(snapshot?.year, 0)),
  );
  const lastFrameYear =
    frames.length > 0
      ? Math.max(
          0,
          Math.floor(sanitizeFiniteNumber(frames[frames.length - 1]?.year, 0)),
        )
      : -1;

  const shouldRecord =
    frames.length === 0 ||
    (sanitizedYear > lastFrameYear && sanitizedYear % interval === 0);

  if (!shouldRecord) {
    return {
      updatedState: state,
      recordedFrame: null,
      summary: evaluatePhotoTimelapseSummary(state),
    };
  }

  const { updatedState, capturedFrame } = captureTimelapseFrame(state, {
    year: sanitizedYear,
    population: snapshot?.population,
    empirePower: snapshot?.empirePower,
    labelFa: `ثبت خودکار سال ${sanitizedYear}`,
    labelEn: `Auto Capture Year ${sanitizedYear}`,
    capturedManual: false,
  });

  return {
    updatedState,
    recordedFrame: capturedFrame,
    summary: evaluatePhotoTimelapseSummary(updatedState),
  };
}
