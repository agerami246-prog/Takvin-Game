/**
 * آداپتور مربی هوشمند آفلاین متصل به TakvinGenesisAI (فاز ۲ و ۸ از نقشه‌راه ۷ — فازهای ۲۲۲ و ۲۲۸ کل)
 *
 * بدون هیچ پاراگراف متنی، وضعیت منابع، مکث بازیکن و فشار اقلیمی/تمدنی را می‌خواند
 * و در هر لحظه حداکثر یک هدف بصری روشن (ستون نور + یک خط حداکثر ۷ کلمه) پیشنهاد می‌دهد.
 */

import type { VisualBeaconTargetKind } from './visualStepGraphEngine';

export type OfflineAiNudgeReason =
  | 'low_energy'
  | 'low_power'
  | 'low_wisdom'
  | 'low_population'
  | 'idle_exploration'
  | 'siege_alert';

export interface OfflineAiGuidanceInput {
  readonly energy: number;
  readonly power: number;
  readonly wisdom: number;
  readonly population: number;
  readonly townHallLevel: number;
  readonly idleSeconds: number;
  readonly isOnboardingCompleted: boolean;
  readonly isUnderThreat?: boolean;
  readonly sensoryTension?: number; // 0..1 از TakvinGenesisAI sensorySignal
}

export interface VisualAiNudge {
  readonly reason: OfflineAiNudgeReason;
  readonly icon: string;
  readonly shortCueFa: string;
  readonly shortCueEn: string;
  readonly target: VisualBeaconTargetKind;
  readonly beaconColorHex: string;
  readonly urgency: 'gentle' | 'alert';
}

export const IDLE_NUDGE_THRESHOLD_SECONDS = 22 as const;

export function computeOfflineAiVisualNudge(
  input: OfflineAiGuidanceInput,
): VisualAiNudge | null {
  // فقط پس از اتمام مراحل پایه یا در بحران واقعی، مربی هوشمند پالس می‌دهد
  if (!input.isOnboardingCompleted) {
    return null;
  }

  if (input.isUnderThreat || (input.sensoryTension ?? 0) >= 0.78) {
    return {
      reason: 'siege_alert',
      icon: '🛡️',
      shortCueFa: 'لشکرگاه را برای دفاع آماده کن',
      shortCueEn: 'Ready defense at the war camp',
      target: 'tactical_siege_camp',
      beaconColorHex: '#ef4444',
      urgency: 'alert',
    };
  }

  if (input.energy < 22) {
    return {
      reason: 'low_energy',
      icon: '🌾',
      shortCueFa: 'انرژی کم است؛ بازار را ببین',
      shortCueEn: 'Energy low; check the bazaar',
      target: 'bazaar_pavilion',
      beaconColorHex: '#f59e0b',
      urgency: 'alert',
    };
  }

  if (input.power < 18) {
    return {
      reason: 'low_power',
      icon: '⚒️',
      shortCueFa: 'توان کم است؛ مرکز شهر را تقویت کن',
      shortCueEn: 'Power low; boost your town center',
      target: 'village_center',
      beaconColorHex: '#fb923c',
      urgency: 'gentle',
    };
  }

  if (input.wisdom < 14 && input.townHallLevel >= 2) {
    return {
      reason: 'low_wisdom',
      icon: '🔭',
      shortCueFa: 'دانش تازه در اسطرلاب منتظر است',
      shortCueEn: 'New wisdom awaits at the astrolabe',
      target: 'dao_astrolabe_hub',
      beaconColorHex: '#a78bfa',
      urgency: 'gentle',
    };
  }

  if (input.population < 10) {
    return {
      reason: 'low_population',
      icon: '🏘️',
      shortCueFa: 'برای رشد جمعیت مسکن بساز',
      shortCueEn: 'Build housing to grow your people',
      target: 'village_center',
      beaconColorHex: '#34d399',
      urgency: 'gentle',
    };
  }

  if (input.idleSeconds >= IDLE_NUDGE_THRESHOLD_SECONDS) {
    const target: VisualBeaconTargetKind =
      input.townHallLevel >= 3
        ? 'sky_island_anchor'
        : 'council_guild_precinct';
    return {
      reason: 'idle_exploration',
      icon: '✨',
      shortCueFa: 'این بنای زنده را روی سیاره ببین',
      shortCueEn: 'Explore this living landmark nearby',
      target,
      beaconColorHex: '#38bdf8',
      urgency: 'gentle',
    };
  }

  return null;
}
