import type { DaoLawDefinition, SupremeDaoPillarId } from './threeThousandDaosEngine';

export type DaoFusionPhenomenonId =
  | 'spacetime_wormhole'
  | 'samsara_yinyang'
  | 'plasma_tempest'
  | 'destiny_loom'
  | 'graviton_sword_storm'
  | 'astral_void_nebula'
  | 'harmonic_resonance';

export interface AvatarDomainProfile {
  active: boolean;
  lawId: number | null;
  domeRadiusScale: number;
  wireframeDetail: 1 | 2;
  primaryHex: string;
  secondaryHex: string;
  runeRingCount: number;
  rotationSpeed: number;
  pulseFrequency: number;
  domeOpacity: number;
}

export interface DaoFusionProfile {
  active: boolean;
  phenomenonId: DaoFusionPhenomenonId | null;
  pairLawIds: [number, number] | null;
  titleFa: string;
  titleEn: string;
  primaryHex: string;
  secondaryHex: string;
  arcCount: number;
  spinSpeed: number;
  intensity: number;
  resonanceScore: number;
}

export interface DomainFusionFrameState {
  domainSpinRad: number;
  domainPulseScale: number;
  fusionSpinRad: number;
  fusionPulseOpacity: number;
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

function hashPairSeed(idA: number, idB: number, salt: number): number {
  const low = Math.min(idA, idB);
  const high = Math.max(idA, idB);
  let x = (Math.imul(low ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(high + salt * 31, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
}

function isValidDaoLaw(law: DaoLawDefinition | null | undefined): law is DaoLawDefinition {
  return Boolean(
    law &&
      typeof law === 'object' &&
      typeof law.id === 'number' &&
      Number.isFinite(law.id) &&
      law.id >= 1 &&
      law.visualDna &&
      typeof law.visualDna === 'object',
  );
}

interface IconicFusionSpec {
  pillars: [SupremeDaoPillarId, SupremeDaoPillarId];
  phenomenonId: DaoFusionPhenomenonId;
  titleFa: string;
  titleEn: string;
  resonanceScore: number;
}

const ICONIC_FUSION_SPECS: readonly IconicFusionSpec[] = [
  {
    pillars: ['time', 'space'],
    phenomenonId: 'spacetime_wormhole',
    titleFa: 'تکینگی زمان-مکان',
    titleEn: 'Spacetime Wormhole',
    resonanceScore: 100,
  },
  {
    pillars: ['life', 'death'],
    phenomenonId: 'samsara_yinyang',
    titleFa: 'چرخه یین-یانگ حیات و مرگ',
    titleEn: 'Samsara Yin-Yang Cycle',
    resonanceScore: 98,
  },
  {
    pillars: ['flame', 'lightning'],
    phenomenonId: 'plasma_tempest',
    titleFa: 'طوفان پلاسمای کیهانی',
    titleEn: 'Cosmic Plasma Tempest',
    resonanceScore: 95,
  },
  {
    pillars: ['fate', 'karma'],
    phenomenonId: 'destiny_loom',
    titleFa: 'بافنده تقدیر و کارما',
    titleEn: 'Loom of Fate & Karma',
    resonanceScore: 96,
  },
  {
    pillars: ['sword', 'gravity'],
    phenomenonId: 'graviton_sword_storm',
    titleFa: 'میدان تیغه‌های جاذبه',
    titleEn: 'Graviton Blade Storm',
    resonanceScore: 92,
  },
  {
    pillars: ['soul', 'chaos'],
    phenomenonId: 'astral_void_nebula',
    titleFa: 'سحابی روح و خلأ',
    titleEn: 'Astral Void Nebula',
    resonanceScore: 94,
  },
];

function matchIconicFusion(
  pillarA: SupremeDaoPillarId,
  pillarB: SupremeDaoPillarId,
): IconicFusionSpec | null {
  for (let i = 0; i < ICONIC_FUSION_SPECS.length; i += 1) {
    const spec = ICONIC_FUSION_SPECS[i];
    const [p1, p2] = spec.pillars;
    if ((pillarA === p1 && pillarB === p2) || (pillarA === p2 && pillarB === p1)) {
      return spec;
    }
  }
  return null;
}

export function computeAvatarDomainProfile(
  heroAvatarLaw?: DaoLawDefinition | null,
  totalAvatarsManifested?: number,
): AvatarDomainProfile {
  if (!isValidDaoLaw(heroAvatarLaw)) {
    return {
      active: false,
      lawId: null,
      domeRadiusScale: 0.38,
      wireframeDetail: 1,
      primaryHex: '#94a3b8',
      secondaryHex: '#cbd5e1',
      runeRingCount: 1,
      rotationSpeed: 0.4,
      pulseFrequency: 1.0,
      domeOpacity: 0.14,
    };
  }

  const dna = heroAvatarLaw.visualDna;
  const safeAvatarsCount = Math.max(
    0,
    Math.floor(clampFinite(totalAvatarsManifested, 0, 3000, 1)),
  );

  // Normalize dna.domainRadiusScale (typically 1.0..2.4) into 0..1
  const safeDnaScale = clampFinite(dna.domainRadiusScale, 1.0, 2.4, 1.8);
  const dnaRatio = (safeDnaScale - 1.0) / 1.4;
  const avatarBonus = Math.min(0.14, Math.log10(1 + safeAvatarsCount) * 0.065);
  const rawDomeScale = 0.38 + dnaRatio * 0.2 + avatarBonus;
  const domeRadiusScale = Number(clampFinite(rawDomeScale, 0.38, 0.72, 0.48).toFixed(3));

  const wireframeDetail: 1 | 2 = heroAvatarLaw.tier === 'supreme' || safeAvatarsCount >= 5 ? 2 : 1;
  const primaryHex = sanitizeHexColor(dna.primaryHex, '#38bdf8');
  const secondaryHex = sanitizeHexColor(dna.secondaryHex, '#fde047');

  const baseRings = Math.round(clampFinite(dna.ringCount, 1, 6, 3) / 2);
  const runeRingCount = Math.round(clampFinite(baseRings, 1, 3, 2));

  const rotationSpeed = Number(
    clampFinite((dna.orbitSpeed || 1.0) * 0.6, 0.2, 1.8, 0.65).toFixed(3),
  );
  const pulseFrequency = Number(
    clampFinite(dna.pulseFrequency, 0.6, 3.5, 1.2).toFixed(3),
  );

  const safeEmissive = clampFinite(dna.emissiveIntensity, 0.7, 2.6, 1.8);
  const rawOpacity = 0.12 + ((safeEmissive - 0.7) / 1.9) * 0.12 + (heroAvatarLaw.tier === 'supreme' ? 0.03 : 0);
  const domeOpacity = Number(clampFinite(rawOpacity, 0.12, 0.28, 0.18).toFixed(3));

  return {
    active: true,
    lawId: Math.floor(heroAvatarLaw.id),
    domeRadiusScale,
    wireframeDetail,
    primaryHex,
    secondaryHex,
    runeRingCount,
    rotationSpeed,
    pulseFrequency,
    domeOpacity,
  };
}

export function resolveDaoFusionProfile(activeLaws: DaoLawDefinition[]): DaoFusionProfile {
  const validLaws = Array.isArray(activeLaws) ? activeLaws.filter(isValidDaoLaw) : [];

  if (validLaws.length < 2) {
    return {
      active: false,
      phenomenonId: null,
      pairLawIds: null,
      titleFa: 'بدون همجوشی دائو',
      titleEn: 'No Dao Fusion',
      primaryHex: '#94a3b8',
      secondaryHex: '#cbd5e1',
      arcCount: 4,
      spinSpeed: 0.4,
      intensity: 0.5,
      resonanceScore: 0,
    };
  }

  const lawA = validLaws[0];
  const lawB = validLaws[1];
  const dnaA = lawA.visualDna;
  const dnaB = lawB.visualDna;

  const iconic = matchIconicFusion(lawA.primaryPillar, lawB.primaryPillar);

  let phenomenonId: DaoFusionPhenomenonId = 'harmonic_resonance';
  let titleFa = 'تشدید هماهنگ دائو';
  let titleEn = 'Harmonic Dao Resonance';
  let resonanceScore = 75;

  if (iconic) {
    phenomenonId = iconic.phenomenonId;
    titleFa = iconic.titleFa;
    titleEn = iconic.titleEn;
    resonanceScore = iconic.resonanceScore;
  } else {
    const symA = clampFinite(dnaA.symmetryOrder, 3, 12, 6);
    const symB = clampFinite(dnaB.symmetryOrder, 3, 12, 6);
    const symBonus = Math.max(0, 6 - Math.abs(symA - symB));
    const seedVal = hashPairSeed(Math.floor(lawA.id), Math.floor(lawB.id), 19) % 15;
    resonanceScore = Math.round(clampFinite(70 + symBonus + seedVal, 70, 90, 78));
  }

  const primaryHex = sanitizeHexColor(dnaA.primaryHex, '#38bdf8');
  const secondaryHex = sanitizeHexColor(dnaB.primaryHex || dnaB.secondaryHex, '#fde047');

  const avgSymmetry =
    (clampFinite(dnaA.symmetryOrder, 3, 12, 6) + clampFinite(dnaB.symmetryOrder, 3, 12, 6)) / 2;
  const arcCount = Math.round(clampFinite(avgSymmetry, 4, 12, 6));

  const avgOrbit =
    (clampFinite(dnaA.orbitSpeed, 0.2, 3.0, 1.0) + clampFinite(dnaB.orbitSpeed, 0.2, 3.0, 1.0)) / 2;
  const spinSpeed = Number(clampFinite(avgOrbit, 0.4, 2.8, 1.1).toFixed(3));

  const avgEmissive =
    (clampFinite(dnaA.emissiveIntensity, 0.7, 2.6, 1.6) +
      clampFinite(dnaB.emissiveIntensity, 0.7, 2.6, 1.6)) /
    2;
  const rawIntensity = 0.5 + ((avgEmissive - 0.7) / 1.9) * 1.15 + (iconic ? 0.12 : 0);
  const intensity = Number(clampFinite(rawIntensity, 0.5, 1.8, 1.1).toFixed(3));

  return {
    active: true,
    phenomenonId,
    pairLawIds: [Math.floor(lawA.id), Math.floor(lawB.id)],
    titleFa,
    titleEn,
    primaryHex,
    secondaryHex,
    arcCount,
    spinSpeed,
    intensity,
    resonanceScore,
  };
}

export function evaluateDomainFusionFrame(
  domain: AvatarDomainProfile,
  fusion: DaoFusionProfile,
  elapsedSeconds: number,
): DomainFusionFrameState {
  const safeElapsed =
    typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds)
      ? Math.max(0, elapsedSeconds)
      : 0;

  let domainSpinRad = 0;
  let domainPulseScale = 1;

  if (domain && domain.active) {
    const rotSpeed = clampFinite(domain.rotationSpeed, 0.2, 1.8, 0.65);
    const pulseFreq = clampFinite(domain.pulseFrequency, 0.6, 3.5, 1.2);
    domainSpinRad = (safeElapsed * rotSpeed) % (Math.PI * 2);
    domainPulseScale = Number((1 + Math.sin(safeElapsed * pulseFreq) * 0.045).toFixed(4));
  }

  let fusionSpinRad = 0;
  let fusionPulseOpacity = 1;

  if (fusion && fusion.active) {
    const spinSpeed = clampFinite(fusion.spinSpeed, 0.4, 2.8, 1.0);
    const intensity = clampFinite(fusion.intensity, 0.5, 1.8, 1.0);
    fusionSpinRad = (safeElapsed * spinSpeed * 0.55) % (Math.PI * 2);
    fusionPulseOpacity = Number(
      clampFinite(0.84 + Math.sin(safeElapsed * (1.2 + intensity * 0.45)) * 0.16, 0.65, 1.0, 0.88).toFixed(4),
    );
  }

  return {
    domainSpinRad,
    domainPulseScale,
    fusionSpinRad,
    fusionPulseOpacity,
  };
}
