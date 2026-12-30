/**
 * @file siegeOutcomeCampaignEngine.ts
 * @description Roadmap 5 — Wave 4, Phase 18 (Global Phase 198/200):
 * Campaign persistence for conquered cities, real army casualties (non-negative,
 * zero hero permadeath), resource loot, and hero XP gain in `schemaVersion: 2`
 * with strict `saveId` isolation.
 */

export const TACTICAL_SIEGE_CAMPAIGN_STORAGE_PREFIX =
  'takvin_tactical_siege_campaign_v1_' as const;

export interface SiegeLootGrant {
  readonly gold: number;
  readonly manaStones: number;
  readonly wood: number;
  readonly iron: number;
  readonly heroXpEach: number;
}

export interface ConqueredCityRecord {
  readonly cityId: string;
  readonly cityNameFa: string;
  readonly cityTier: number;
  readonly conqueredAtMs: number;
  readonly commandMode: 'live_command' | 'auto_resolve';
  readonly attackerCasualties: number;
  readonly loot: SiegeLootGrant;
}

export interface SiegeCampaignPersistenceState {
  readonly schemaVersion: 2;
  readonly conqueredCities: ConqueredCityRecord[];
  totalSiegesWon: number;
  totalSiegesAttempted: number;
  totalCasualtiesSustained: number;
  totalGoldPlundered: number;
  updatedAtMs: number;
}

export function createInitialSiegeCampaignState(nowMs = Date.now()): SiegeCampaignPersistenceState {
  return {
    schemaVersion: 2,
    conqueredCities: [],
    totalSiegesWon: 0,
    totalSiegesAttempted: 0,
    totalCasualtiesSustained: 0,
    totalGoldPlundered: 0,
    updatedAtMs: Number.isFinite(nowMs) ? nowMs : 0,
  };
}

export function calculateSiegeLoot(
  cityTier: number,
  victory: boolean,
  wasLiveCommand: boolean,
): SiegeLootGrant {
  const tier = Math.max(1, Math.min(10, Math.round(cityTier)));
  if (!victory) {
    return {
      gold: tier * 35,
      manaStones: 0,
      wood: tier * 20,
      iron: tier * 10,
      heroXpEach: tier * 40,
    };
  }
  const liveBonus = wasLiveCommand ? 1.2 : 1.0;
  return {
    gold: Math.round((280 + tier * 145) * liveBonus),
    manaStones: Math.round((6 + tier * 3) * liveBonus),
    wood: Math.round((150 + tier * 70) * liveBonus),
    iron: Math.round((110 + tier * 55) * liveBonus),
    heroXpEach: Math.round((120 + tier * 65) * liveBonus),
  };
}

export function recordSiegeCampaignOutcome(
  state: SiegeCampaignPersistenceState,
  input: {
    readonly cityId: string;
    readonly cityNameFa: string;
    readonly cityTier: number;
    readonly victory: boolean;
    readonly commandMode: 'live_command' | 'auto_resolve';
    readonly startingArmyCount: number;
    readonly rawCasualties: number;
    readonly nowMs?: number;
  },
): {
  readonly survivingArmyCount: number;
  readonly appliedCasualties: number;
  readonly loot: SiegeLootGrant;
  readonly newlyConquered: boolean;
} {
  const safeStart = Math.max(0, Math.floor(input.startingArmyCount));
  const appliedCasualties = Math.max(0, Math.min(safeStart, Math.floor(input.rawCasualties)));
  const survivingArmyCount = safeStart - appliedCasualties;
  const nowMs = Number.isFinite(input.nowMs) ? (input.nowMs as number) : Date.now();
  const loot = calculateSiegeLoot(
    input.cityTier,
    input.victory,
    input.commandMode === 'live_command',
  );

  state.totalSiegesAttempted += 1;
  state.totalCasualtiesSustained += appliedCasualties;
  state.totalGoldPlundered += loot.gold;
  state.updatedAtMs = nowMs;

  let newlyConquered = false;
  if (input.victory) {
    state.totalSiegesWon += 1;
    const alreadyExists = state.conqueredCities.some((c) => c.cityId === input.cityId);
    if (!alreadyExists) {
      newlyConquered = true;
      state.conqueredCities.push({
        cityId: input.cityId,
        cityNameFa: input.cityNameFa,
        cityTier: input.cityTier,
        conqueredAtMs: nowMs,
        commandMode: input.commandMode,
        attackerCasualties: appliedCasualties,
        loot,
      });
    }
  }

  return {
    survivingArmyCount,
    appliedCasualties,
    loot,
    newlyConquered,
  };
}

export function buildTacticalCampaignStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_CAMPAIGN_STORAGE_PREFIX}${safeId}`;
}
