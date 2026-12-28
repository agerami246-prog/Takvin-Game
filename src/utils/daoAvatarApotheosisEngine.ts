import type {
  AvatarHaloStyle,
  DaoGeometryArchetype,
  DaoLawDefinition,
  SupremeDaoPillarId,
} from './threeThousandDaosEngine';

export interface DaoAvatarApotheosisProfile {
  isManifested: boolean;
  lawId: number | null;
  primaryPillar: SupremeDaoPillarId | null;
  haloStyle: AvatarHaloStyle | null;
  secondaryGeometry: DaoGeometryArchetype | null;
  primaryHex: string;
  secondaryHex: string;
  coreBodyHex: string;
  symmetryOrder: number;
  haloScale: number;
  orbitSpeed: number;
  hoverAmplitude: number;
  pulseFrequency: number;
  emissiveIntensity: number;
  afterimageCount: number;
  auraParticleCount: number;
  titleFa: string;
  titleEn: string;
}

export interface AvatarAnimationFrameState {
  hoverY: number;
  haloSpinRad: number;
  secondarySpinRad: number;
  wingFlapRad: number;
  pulseScale: number;
}

export interface ComputeDaoAvatarApotheosisInput {
  heroAvatarLaw?: DaoLawDefinition | null;
  totalAvatarsManifested?: number;
  heroPower?: number;
}

function clampFinite(value: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
}

function sanitizeHexColor(hex: string | undefined, fallback: string): string {
  if (typeof hex !== 'string') return fallback;
  const trimmed = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return fallback;
}

function blendBrightCoreHex(primaryHex: string, secondaryHex: string): string {
  const p = sanitizeHexColor(primaryHex, '#38bdf8');
  const s = sanitizeHexColor(secondaryHex, '#fde047');

  const pr = parseInt(p.slice(1, 3), 16);
  const pg = parseInt(p.slice(3, 5), 16);
  const pb = parseInt(p.slice(5, 7), 16);

  const sr = parseInt(s.slice(1, 3), 16);
  const sg = parseInt(s.slice(3, 5), 16);
  const sb = parseInt(s.slice(5, 7), 16);

  // Blend 50% primary, 30% secondary, 20% pure white for a luminous sovereign core
  const r = Math.min(255, Math.round(pr * 0.5 + sr * 0.3 + 255 * 0.2));
  const g = Math.min(255, Math.round(pg * 0.5 + sg * 0.3 + 255 * 0.2));
  const b = Math.min(255, Math.round(pb * 0.5 + sb * 0.3 + 255 * 0.2));

  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function resolveAfterimageCount(pillar: SupremeDaoPillarId): number {
  if (pillar === 'time') return 3;
  if (pillar === 'space' || pillar === 'lightning' || pillar === 'sword') return 2;
  if (pillar === 'chaos' || pillar === 'fate') return 1;
  return 0;
}

export function computeDaoAvatarApotheosisProfile(
  input: ComputeDaoAvatarApotheosisInput = {},
): DaoAvatarApotheosisProfile {
  const law = input?.heroAvatarLaw;
  if (!law || typeof law.id !== 'number' || !Number.isFinite(law.id) || law.id < 1 || !law.visualDna) {
    return {
      isManifested: false,
      lawId: null,
      primaryPillar: null,
      haloStyle: null,
      secondaryGeometry: null,
      primaryHex: '#94a3b8',
      secondaryHex: '#cbd5e1',
      coreBodyHex: '#e2e8f0',
      symmetryOrder: 6,
      haloScale: 1.0,
      orbitSpeed: 0.6,
      hoverAmplitude: 0.05,
      pulseFrequency: 1.0,
      emissiveIntensity: 0.8,
      afterimageCount: 0,
      auraParticleCount: 12,
      titleFa: 'بدون تجسد دائو',
      titleEn: 'Unmanifested Avatar',
    };
  }

  const dna = law.visualDna;
  const safeAvatarsCount = Math.max(
    0,
    Math.floor(clampFinite(input.totalAvatarsManifested, 0, 3000, 1)),
  );
  const safeHeroPower = Math.max(0, clampFinite(input.heroPower, 0, 1_000_000, 0));

  const primaryHex = sanitizeHexColor(dna.primaryHex, '#38bdf8');
  const secondaryHex = sanitizeHexColor(dna.secondaryHex, '#fde047');
  const coreBodyHex = blendBrightCoreHex(primaryHex, secondaryHex);

  const symmetryOrder = Math.round(clampFinite(dna.symmetryOrder, 3, 12, 6));

  // Scale smoothly from 1.0 to 2.2 with totalAvatarsManifested and heroPower
  const avatarBonus = Math.min(0.85, Math.log10(1 + safeAvatarsCount) * 0.36);
  const powerBonus = Math.min(0.35, Math.log10(1 + safeHeroPower / 100) * 0.12);
  const tierBonus = law.tier === 'supreme' ? 0.08 : law.tier === 'great' ? 0.04 : 0;
  const haloScale = Number(
    clampFinite(1.0 + avatarBonus + powerBonus + tierBonus, 1.0, 2.2, 1.0).toFixed(3),
  );

  const orbitSpeed = Number(clampFinite(dna.orbitSpeed, 0.3, 3.0, 1.0).toFixed(3));
  const pulseFrequency = Number(clampFinite(dna.pulseFrequency, 0.6, 4.0, 1.2).toFixed(3));
  const emissiveIntensity = Number(clampFinite(dna.emissiveIntensity, 0.8, 2.6, 1.6).toFixed(3));

  // Hover amplitude derived from orbitSpeed & tier within 0.04..0.18
  const rawHover = 0.06 + (orbitSpeed / 3.0) * 0.08 + (law.tier === 'supreme' ? 0.02 : 0);
  const hoverAmplitude = Number(clampFinite(rawHover, 0.04, 0.18, 0.08).toFixed(3));

  const afterimageCount = resolveAfterimageCount(law.primaryPillar);

  // Mobile-safe aura particle budget clamped within 12..48
  const rawParticles = Math.round((dna.particleCount || 32) * 0.68);
  const auraParticleCount = Math.round(clampFinite(rawParticles, 12, 48, 24));

  const secondaryGeometry: DaoGeometryArchetype | null =
    law.tier === 'supreme' && dna.secondaryGeometry === dna.primaryGeometry
      ? dna.primaryGeometry
      : dna.secondaryGeometry;

  const cleanNameFa = (law.nameFa || 'دائو').trim();
  const cleanNameEn = (law.nameEn || 'Dao').trim();

  return {
    isManifested: true,
    lawId: Math.floor(law.id),
    primaryPillar: law.primaryPillar,
    haloStyle: dna.avatarHaloStyle,
    secondaryGeometry,
    primaryHex,
    secondaryHex,
    coreBodyHex,
    symmetryOrder,
    haloScale,
    orbitSpeed,
    hoverAmplitude,
    pulseFrequency,
    emissiveIntensity,
    afterimageCount,
    auraParticleCount,
    titleFa: `مظهر زنده ${cleanNameFa}`,
    titleEn: `Living Avatar of ${cleanNameEn}`,
  };
}

export function evaluateAvatarAnimationFrame(
  profile: DaoAvatarApotheosisProfile,
  elapsedSeconds: number,
): AvatarAnimationFrameState {
  const safeElapsed =
    typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds)
      ? Math.max(0, elapsedSeconds)
      : 0;

  if (!profile || !profile.isManifested) {
    return {
      hoverY: 0,
      haloSpinRad: 0,
      secondarySpinRad: 0,
      wingFlapRad: 0,
      pulseScale: 1,
    };
  }

  const speed = clampFinite(profile.orbitSpeed, 0.3, 3.0, 1.0);
  const hoverAmp = clampFinite(profile.hoverAmplitude, 0.04, 0.18, 0.08);
  const pulseFreq = clampFinite(profile.pulseFrequency, 0.6, 4.0, 1.2);

  const hoverY = Math.sin(safeElapsed * (1.25 + speed * 0.25)) * hoverAmp;
  const haloSpinRad = (safeElapsed * speed * 0.65) % (Math.PI * 2);
  const secondarySpinRad = (-safeElapsed * speed * 0.42) % (Math.PI * 2);
  const wingFlapRad = Math.sin(safeElapsed * (1.8 + pulseFreq * 0.45)) * 0.28;
  const pulseScale = 1 + Math.sin(safeElapsed * pulseFreq) * 0.045;

  return {
    hoverY,
    haloSpinRad,
    secondarySpinRad,
    wingFlapRad,
    pulseScale,
  };
}
