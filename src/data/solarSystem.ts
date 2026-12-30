import type { ColonyBodyId } from '../types/game';

export interface SolarBodyConfig {
  id: ColonyBodyId;
  name: string;
  subtitle: string;
  description: string;
  requiredWisdom: number;
  requiredPower: number;
  energyRateBonus: number;
  populationRateBonus: number;
  energyCapBonus: number;
  populationCapBonus: number;
  orbitSizePercent: number;
  accentColor: string;
  surfaceGradient: string;
}

export const SOLAR_SYSTEM_BODIES: readonly SolarBodyConfig[] = [
  {
    id: 'moon',
    name: 'ماه',
    subtitle: 'قمر نقره‌ای مدار نخست',
    description: 'نخستین پایگاه مداری بشر؛ معادن هلیوم-۳ آن جریان انرژی سیاره مادری را دوچندان می‌کند.',
    requiredWisdom: 500,
    requiredPower: 500,
    energyRateBonus: 6,
    populationRateBonus: 4,
    energyCapBonus: 400,
    populationCapBonus: 300,
    orbitSizePercent: 46,
    accentColor: '#cbd5e1',
    surfaceGradient: 'radial-gradient(circle at 32% 28%, #f8fafc, #94a3b8 55%, #1e1b4b 100%)',
  },
  {
    id: 'mars',
    name: 'مریخ',
    subtitle: 'سیاره سرخ دژهای آهنی',
    description: 'سرزمین دره‌های سرخ و گنبدهای زراعی؛ پس از راه‌اندازی رآکتورها جمعیت و انرژی به‌سرعت اوج می‌گیرد.',
    requiredWisdom: 750,
    requiredPower: 750,
    energyRateBonus: 10,
    populationRateBonus: 7,
    energyCapBonus: 600,
    populationCapBonus: 500,
    orbitSizePercent: 70,
    accentColor: '#f97316',
    surfaceGradient: 'radial-gradient(circle at 32% 28%, #fdba74, #ea580c 54%, #450a0a 100%)',
  },
  {
    id: 'venus',
    name: 'زهره',
    subtitle: 'جهان ابرهای زرین و آذرخش',
    description: 'شهرهای معلق بر فراز ابرهای اسیدی که برق طوفان‌های دائمی را به انرژی خالص تبدیل می‌کنند.',
    requiredWisdom: 1000,
    requiredPower: 1000,
    energyRateBonus: 16,
    populationRateBonus: 11,
    energyCapBonus: 900,
    populationCapBonus: 800,
    orbitSizePercent: 94,
    accentColor: '#fbbf24',
    surfaceGradient: 'radial-gradient(circle at 32% 28%, #fef08a, #d97706 56%, #3b0764 100%)',
  },
] as const;

export function getSolarBodyConfig(id: ColonyBodyId): SolarBodyConfig | undefined {
  return SOLAR_SYSTEM_BODIES.find((body) => body.id === id);
}
