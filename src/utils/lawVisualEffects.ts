export type LawParticleStyle = 'embers' | 'aether' | 'petals' | 'sparks' | 'cosmic';

export interface LawVisualProfile {
  hasActiveLaw: boolean;
  primaryHex: string;
  secondaryHex: string;
  skyTintHex: string;
  particleStyle: LawParticleStyle;
  auraIntensity: number;
  battleBurstHex: string;
}

const DEFAULT_PROFILE: Omit<LawVisualProfile, 'hasActiveLaw' | 'auraIntensity'> = {
  primaryHex: '#f59e0b',
  secondaryHex: '#fde68a',
  skyTintHex: '#78350f',
  particleStyle: 'aether',
  battleBurstHex: '#fbbf24',
};

const clampAura = (val: number): number => Math.min(0.65, Math.max(0.15, val));

export function getActiveLawVisualProfile(activeLawIds: string[]): LawVisualProfile {
  const validIds = (activeLawIds || []).filter((id) => typeof id === 'string' && id.trim().length > 0);
  if (validIds.length === 0) {
    return {
      hasActiveLaw: false,
      ...DEFAULT_PROFILE,
      auraIntensity: 0.15,
    };
  }

  const combined = validIds.join(' ').toLowerCase();
  const auraIntensity = clampAura(0.2 + validIds.length * 0.12);

  if (/(fire|flame|solar|sun|plasma|ash|inferno|pyro|magma|heat)/.test(combined)) {
    return {
      hasActiveLaw: true,
      primaryHex: '#f97316',
      secondaryHex: '#dc2626',
      skyTintHex: '#7c2d12',
      particleStyle: 'embers',
      auraIntensity,
      battleBurstHex: '#fb923c',
    };
  }

  if (/(nature|life|water|wood|bloom|verdant|forest|spring|ocean|tide|lotus|petal)/.test(combined)) {
    return {
      hasActiveLaw: true,
      primaryHex: '#10b981',
      secondaryHex: '#06b6d4',
      skyTintHex: '#064e3b',
      particleStyle: 'petals',
      auraIntensity,
      battleBurstHex: '#34d399',
    };
  }

  if (/(time|space|quantum|cosmic|void|star|astral|nebula|chrono|gravity|dimension)/.test(combined)) {
    return {
      hasActiveLaw: true,
      primaryHex: '#8b5cf6',
      secondaryHex: '#06b6d4',
      skyTintHex: '#2e1065',
      particleStyle: 'cosmic',
      auraIntensity,
      battleBurstHex: '#a78bfa',
    };
  }

  if (/(thunder|lightning|storm|spark|sword|metal|blade|war|slaughter|wrath)/.test(combined)) {
    return {
      hasActiveLaw: true,
      primaryHex: '#38bdf8',
      secondaryHex: '#e0f2fe',
      skyTintHex: '#0c4a6e',
      particleStyle: 'sparks',
      auraIntensity,
      battleBurstHex: '#7dd3fc',
    };
  }

  return {
    hasActiveLaw: true,
    ...DEFAULT_PROFILE,
    auraIntensity,
  };
}
