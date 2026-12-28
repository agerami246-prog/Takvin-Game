/**
 * سازنده پوشاک، سرپوش و تجهیزات متمایز بر اساس نقش (فاز ۱۲ از نقشه‌راه ۷ — فاز ۲۳۲ کل)
 *
 * هر نقش انسانی (کشاورز، معمار، سرباز، پژوهشگر، تاجر، شکارچی، فرمانده)
 * رنگ‌بندی، سرپوش، شنل و ابزار دست منحصربه‌فرد خودش را دارد.
 */

export type HumanoidRoleKind =
  | 'farmer'
  | 'builder'
  | 'soldier'
  | 'scholar'
  | 'merchant'
  | 'hunter'
  | 'commander';

export interface HumanoidRoleAttireSpec {
  readonly role: HumanoidRoleKind;
  readonly tunicOverrideHex?: string;
  readonly cloakOverrideHex?: string;
  readonly headgear: 'straw_hat' | 'turban' | 'crested_helm' | 'scholar_hat' | 'hood' | 'plumed_helm';
  readonly hasCape: boolean;
  readonly hasPauldrons: boolean;
  readonly hasShield: boolean;
  readonly toolKind: 'staff' | 'hammer' | 'spear' | 'scroll' | 'pack' | 'bow' | 'banner_blade';
  readonly toolHex: string;
}

export const HUMANOID_ROLE_ATTIRE: Readonly<Record<HumanoidRoleKind, HumanoidRoleAttireSpec>> = {
  farmer: {
    role: 'farmer',
    tunicOverrideHex: '#65a30d',
    headgear: 'straw_hat',
    hasCape: false,
    hasPauldrons: false,
    hasShield: false,
    toolKind: 'staff',
    toolHex: '#92400e',
  },
  builder: {
    role: 'builder',
    tunicOverrideHex: '#b45309',
    headgear: 'turban',
    hasCape: false,
    hasPauldrons: false,
    hasShield: false,
    toolKind: 'hammer',
    toolHex: '#64748b',
  },
  soldier: {
    role: 'soldier',
    tunicOverrideHex: '#991b1b',
    cloakOverrideHex: '#7f1d1d',
    headgear: 'crested_helm',
    hasCape: true,
    hasPauldrons: true,
    hasShield: true,
    toolKind: 'spear',
    toolHex: '#cbd5e1',
  },
  scholar: {
    role: 'scholar',
    tunicOverrideHex: '#4338ca',
    cloakOverrideHex: '#312e81',
    headgear: 'scholar_hat',
    hasCape: true,
    hasPauldrons: false,
    hasShield: false,
    toolKind: 'scroll',
    toolHex: '#fde68a',
  },
  merchant: {
    role: 'merchant',
    tunicOverrideHex: '#0f766e',
    cloakOverrideHex: '#d97706',
    headgear: 'turban',
    hasCape: true,
    hasPauldrons: false,
    hasShield: false,
    toolKind: 'pack',
    toolHex: '#78350f',
  },
  hunter: {
    role: 'hunter',
    tunicOverrideHex: '#1e3a5f',
    cloakOverrideHex: '#0f172a',
    headgear: 'hood',
    hasCape: true,
    hasPauldrons: true,
    hasShield: false,
    toolKind: 'bow',
    toolHex: '#a16207',
  },
  commander: {
    role: 'commander',
    tunicOverrideHex: '#7c2d12',
    cloakOverrideHex: '#dc2626',
    headgear: 'plumed_helm',
    hasCape: true,
    hasPauldrons: true,
    hasShield: true,
    toolKind: 'banner_blade',
    toolHex: '#fbbf24',
  },
};

export function getHumanoidRoleAttire(role: HumanoidRoleKind): HumanoidRoleAttireSpec {
  return HUMANOID_ROLE_ATTIRE[role] ?? HUMANOID_ROLE_ATTIRE.farmer;
}
