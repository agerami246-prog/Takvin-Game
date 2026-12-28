/**
 * Pure Interplanetary Diplomacy & Factions Engine (Phase 7 · Module 7.1a).
 *
 * Pure, deterministic, side-effect-free simulation module for managing
 * alien factions, diplomatic stances, gift exchanges, treaties, war/peace
 * transitions, and yearly passive diplomatic ticks.
 */

export type DiplomaticStance =
  | 'war'
  | 'hostile'
  | 'neutral'
  | 'friendly'
  | 'allied';

export type TreatyType =
  | 'non_aggression'
  | 'trade_pact'
  | 'research_sharing'
  | 'mutual_defense';

export type FactionArchetype =
  | 'traders'
  | 'warriors'
  | 'scholars'
  | 'hive'
  | 'ancients';

export interface AlienFaction {
  id: string;
  nameFa: string;
  archetype: FactionArchetype;
  techTier: number; // 1–5
  relation: number; // -100 to 100
  trust: number; // 0 to 100
  stance: DiplomaticStance;
  treaties: TreatyType[];
  militaryPower: number;
  atWar: boolean;
}

export interface DiplomaticGift {
  gold?: number;
  energy?: number;
  materials?: number;
}

export interface DiplomaticGiftResult {
  success: boolean;
  updatedFaction: AlienFaction;
  relationDelta: number;
  trustDelta: number;
  reasonFa: string;
}

export interface TreatyProposalResult {
  accepted: boolean;
  updatedFaction: AlienFaction;
  reasonFa: string;
}

export interface PeaceProposalResult {
  accepted: boolean;
  updatedFaction: AlienFaction;
  requiredTribute: number;
  reasonFa: string;
}

export interface DiplomacyTickResult {
  updatedFactions: AlienFaction[];
  tradeGoldBonus: number;
  researchBonus: number;
}

export interface TreatyRequirement {
  minRelation: number;
  minTrust: number;
  relationBonusOnSign: number;
  trustBonusOnSign: number;
  revokeRelationPenalty: number;
  revokeTrustPenalty: number;
  yearlyRelationDrift: number;
  yearlyTrustDrift: number;
  labelFa: string;
}

export interface FactionArchetypeProfile {
  archetype: FactionArchetype;
  defaultRelation: number;
  baseTrustOffset: number;
  militaryMultiplier: number;
  giftWeights: {
    gold: number;
    energy: number;
    materials: number;
  };
  tradeBonusMultiplier: number;
  researchBonusMultiplier: number;
}

export const VALID_TREATY_TYPES: readonly TreatyType[] = [
  'non_aggression',
  'trade_pact',
  'research_sharing',
  'mutual_defense',
] as const;

export const VALID_ARCHETYPES: readonly FactionArchetype[] = [
  'traders',
  'warriors',
  'scholars',
  'hive',
  'ancients',
] as const;

export const DIPLOMACY_ENGINE_CONFIG = {
  minTechTier: 1,
  maxTechTier: 5,
  minRelation: -100,
  maxRelation: 100,
  minTrust: 0,
  maxTrust: 100,
  maxGiftRelationGain: 24,
  maxGiftTrustGain: 15,
  warRelationDrop: 50,
  warRelationCeiling: -50,
  warTrustDrop: 40,
  peaceRelationRecovery: 25,
  peaceTrustRecovery: 6,
  baseMilitaryPerTier: 180,
  baseTradeGoldPerTier: 15,
  baseResearchPerTier: 10,
  maxYearlyTreatyRelationDrift: 6,
  maxYearlyTreatyTrustDrift: 4,
} as const;

export const FACTION_ARCHETYPE_PROFILES: Readonly<
  Record<FactionArchetype, FactionArchetypeProfile>
> = {
  traders: {
    archetype: 'traders',
    defaultRelation: 15,
    baseTrustOffset: 8,
    militaryMultiplier: 0.85,
    giftWeights: { gold: 1.4, energy: 0.9, materials: 1.0 },
    tradeBonusMultiplier: 1.4,
    researchBonusMultiplier: 1.0,
  },
  warriors: {
    archetype: 'warriors',
    defaultRelation: -15,
    baseTrustOffset: -5,
    militaryMultiplier: 1.45,
    giftWeights: { gold: 0.85, energy: 1.05, materials: 1.35 },
    tradeBonusMultiplier: 0.9,
    researchBonusMultiplier: 0.85,
  },
  scholars: {
    archetype: 'scholars',
    defaultRelation: 10,
    baseTrustOffset: 5,
    militaryMultiplier: 0.9,
    giftWeights: { gold: 0.9, energy: 1.4, materials: 1.0 },
    tradeBonusMultiplier: 1.0,
    researchBonusMultiplier: 1.45,
  },
  hive: {
    archetype: 'hive',
    defaultRelation: -25,
    baseTrustOffset: -10,
    militaryMultiplier: 1.35,
    giftWeights: { gold: 0.7, energy: 1.25, materials: 1.3 },
    tradeBonusMultiplier: 0.8,
    researchBonusMultiplier: 1.0,
  },
  ancients: {
    archetype: 'ancients',
    defaultRelation: 0,
    baseTrustOffset: 0,
    militaryMultiplier: 1.5,
    giftWeights: { gold: 1.1, energy: 1.35, materials: 0.95 },
    tradeBonusMultiplier: 1.15,
    researchBonusMultiplier: 1.5,
  },
};

export const TREATY_REQUIREMENTS: Readonly<
  Record<TreatyType, TreatyRequirement>
> = {
  non_aggression: {
    minRelation: 0,
    minTrust: 25,
    relationBonusOnSign: 4,
    trustBonusOnSign: 4,
    revokeRelationPenalty: 15,
    revokeTrustPenalty: 12,
    yearlyRelationDrift: 1,
    yearlyTrustDrift: 1,
    labelFa: 'پیمان عدم تعرض',
  },
  trade_pact: {
    minRelation: 20,
    minTrust: 35,
    relationBonusOnSign: 5,
    trustBonusOnSign: 5,
    revokeRelationPenalty: 18,
    revokeTrustPenalty: 15,
    yearlyRelationDrift: 2,
    yearlyTrustDrift: 1,
    labelFa: 'پیمان بازرگانی',
  },
  research_sharing: {
    minRelation: 40,
    minTrust: 50,
    relationBonusOnSign: 6,
    trustBonusOnSign: 6,
    revokeRelationPenalty: 20,
    revokeTrustPenalty: 18,
    yearlyRelationDrift: 2,
    yearlyTrustDrift: 1,
    labelFa: 'پیمان اشتراک پژوهش',
  },
  mutual_defense: {
    minRelation: 70,
    minTrust: 65,
    relationBonusOnSign: 8,
    trustBonusOnSign: 8,
    revokeRelationPenalty: 28,
    revokeTrustPenalty: 25,
    yearlyRelationDrift: 3,
    yearlyTrustDrift: 2,
    labelFa: 'پیمان دفاع متقابل',
  },
};

function toSafeFinite(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
}

function toSafeNonNegative(value: unknown, fallback = 0): number {
  return Math.max(0, toSafeFinite(value, fallback));
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function isValidArchetype(value: unknown): value is FactionArchetype {
  return (
    typeof value === 'string' &&
    (VALID_ARCHETYPES as readonly string[]).includes(value)
  );
}

function isValidTreatyType(value: unknown): value is TreatyType {
  return (
    typeof value === 'string' &&
    (VALID_TREATY_TYPES as readonly string[]).includes(value)
  );
}

function sanitizeTreaties(treaties: unknown, atWar: boolean): TreatyType[] {
  if (atWar || !Array.isArray(treaties)) {
    return [];
  }
  const seen = new Set<TreatyType>();
  const cleaned: TreatyType[] = [];
  for (const item of treaties) {
    if (isValidTreatyType(item) && !seen.has(item)) {
      seen.add(item);
      cleaned.push(item);
    }
  }
  return cleaned;
}

function sanitizeFaction(faction: AlienFaction): AlienFaction {
  const id =
    typeof faction?.id === 'string' && faction.id.trim().length > 0
      ? faction.id.trim()
      : 'faction_unknown';
  const nameFa =
    typeof faction?.nameFa === 'string' && faction.nameFa.trim().length > 0
      ? faction.nameFa.trim()
      : 'جناح ناشناس';
  const archetype: FactionArchetype = isValidArchetype(faction?.archetype)
    ? faction.archetype
    : 'traders';
  const techTier = Math.round(
    clamp(
      toSafeFinite(faction?.techTier, DIPLOMACY_ENGINE_CONFIG.minTechTier),
      DIPLOMACY_ENGINE_CONFIG.minTechTier,
      DIPLOMACY_ENGINE_CONFIG.maxTechTier,
    ),
  );
  const relation = Math.round(
    clamp(
      toSafeFinite(faction?.relation, 0),
      DIPLOMACY_ENGINE_CONFIG.minRelation,
      DIPLOMACY_ENGINE_CONFIG.maxRelation,
    ),
  );
  const trust = Math.round(
    clamp(
      toSafeFinite(faction?.trust, 0),
      DIPLOMACY_ENGINE_CONFIG.minTrust,
      DIPLOMACY_ENGINE_CONFIG.maxTrust,
    ),
  );
  const atWar = Boolean(faction?.atWar);
  const militaryPower = Math.round(
    toSafeNonNegative(
      faction?.militaryPower,
      techTier * DIPLOMACY_ENGINE_CONFIG.baseMilitaryPerTier,
    ),
  );
  const treaties = sanitizeTreaties(faction?.treaties, atWar);
  const stance = deriveStanceFromRelation(relation, atWar);

  return {
    id,
    nameFa,
    archetype,
    techTier,
    relation,
    trust,
    stance,
    treaties,
    militaryPower,
    atWar,
  };
}

/**
 * Maps a numeric relation score (-100 to 100) and optional war flag to a
 * deterministic diplomatic stance.
 */
export function deriveStanceFromRelation(
  relation: number,
  atWar = false,
): DiplomaticStance {
  if (atWar) {
    return 'war';
  }
  const safeRelation = clamp(
    toSafeFinite(relation, 0),
    DIPLOMACY_ENGINE_CONFIG.minRelation,
    DIPLOMACY_ENGINE_CONFIG.maxRelation,
  );

  if (safeRelation <= -40) {
    return 'hostile';
  }
  if (safeRelation < 25) {
    return 'neutral';
  }
  if (safeRelation < 70) {
    return 'friendly';
  }
  return 'allied';
}

/**
 * Deterministically creates a sanitized alien faction with bounded tech tier,
 * relation, trust, military power, and derived initial stance.
 */
export function createAlienFaction(
  id: string,
  nameFa: string,
  archetype: FactionArchetype,
  techTier: number,
  initialRelation?: number,
): AlienFaction {
  const safeId =
    typeof id === 'string' && id.trim().length > 0
      ? id.trim()
      : 'faction_unknown';
  const safeNameFa =
    typeof nameFa === 'string' && nameFa.trim().length > 0
      ? nameFa.trim()
      : 'جناح ناشناس';
  const safeArchetype: FactionArchetype = isValidArchetype(archetype)
    ? archetype
    : 'traders';
  const profile = FACTION_ARCHETYPE_PROFILES[safeArchetype];

  const safeTechTier = Math.round(
    clamp(
      toSafeFinite(techTier, DIPLOMACY_ENGINE_CONFIG.minTechTier),
      DIPLOMACY_ENGINE_CONFIG.minTechTier,
      DIPLOMACY_ENGINE_CONFIG.maxTechTier,
    ),
  );

  const relationSource =
    initialRelation === undefined ? profile.defaultRelation : initialRelation;
  const safeRelation = Math.round(
    clamp(
      toSafeFinite(relationSource, profile.defaultRelation),
      DIPLOMACY_ENGINE_CONFIG.minRelation,
      DIPLOMACY_ENGINE_CONFIG.maxRelation,
    ),
  );

  const safeTrust = Math.round(
    clamp(
      35 + safeRelation * 0.35 + profile.baseTrustOffset,
      DIPLOMACY_ENGINE_CONFIG.minTrust,
      DIPLOMACY_ENGINE_CONFIG.maxTrust,
    ),
  );

  const militaryPower = Math.max(
    1,
    Math.round(
      safeTechTier *
        DIPLOMACY_ENGINE_CONFIG.baseMilitaryPerTier *
        profile.militaryMultiplier,
    ),
  );

  return {
    id: safeId,
    nameFa: safeNameFa,
    archetype: safeArchetype,
    techTier: safeTechTier,
    relation: safeRelation,
    trust: safeTrust,
    stance: deriveStanceFromRelation(safeRelation, false),
    treaties: [],
    militaryPower,
    atWar: false,
  };
}

/**
 * Sends a diplomatic gift of resources to an alien faction. Computes bounded
 * relation and trust gains with diminishing returns. Rejected if at war or if
 * the gift contains no positive resources.
 */
export function sendDiplomaticGift(
  faction: AlienFaction,
  gift: DiplomaticGift,
): DiplomaticGiftResult {
  const safeFaction = sanitizeFaction(faction);

  if (safeFaction.atWar) {
    return {
      success: false,
      updatedFaction: safeFaction,
      relationDelta: 0,
      trustDelta: 0,
      reasonFa:
        'در زمان جنگ نمی‌توان هدیه دیپلماتیک ارسال کرد؛ ابتدا باید صلح برقرار شود.',
    };
  }

  const gold = toSafeNonNegative(gift?.gold, 0);
  const energy = toSafeNonNegative(gift?.energy, 0);
  const materials = toSafeNonNegative(gift?.materials, 0);

  const profile = FACTION_ARCHETYPE_PROFILES[safeFaction.archetype];
  const weightedValue =
    gold * profile.giftWeights.gold +
    energy * profile.giftWeights.energy +
    materials * profile.giftWeights.materials;

  if (!Number.isFinite(weightedValue) || weightedValue <= 0) {
    return {
      success: false,
      updatedFaction: safeFaction,
      relationDelta: 0,
      trustDelta: 0,
      reasonFa: 'مقدار منابع هدیه باید بیشتر از صفر باشد.',
    };
  }

  // Diminishing returns scaled by faction tech tier and current relation saturation
  const tierScale = 1 + (safeFaction.techTier - 1) * 0.35;
  const normalizedValue = weightedValue / (100 * tierScale);
  const rawGain =
    DIPLOMACY_ENGINE_CONFIG.maxGiftRelationGain *
    (1 - Math.exp(-0.55 * Math.sqrt(normalizedValue)));

  const saturationFactor =
    safeFaction.relation >= 60 ? 0.6 : safeFaction.relation >= 25 ? 0.85 : 1;
  const proposedRelationGain = Math.max(
    1,
    Math.min(
      DIPLOMACY_ENGINE_CONFIG.maxGiftRelationGain,
      Math.round(rawGain * saturationFactor),
    ),
  );

  const proposedTrustGain = Math.max(
    1,
    Math.min(
      DIPLOMACY_ENGINE_CONFIG.maxGiftTrustGain,
      Math.round(proposedRelationGain * 0.6),
    ),
  );

  const nextRelation = Math.round(
    clamp(
      safeFaction.relation + proposedRelationGain,
      DIPLOMACY_ENGINE_CONFIG.minRelation,
      DIPLOMACY_ENGINE_CONFIG.maxRelation,
    ),
  );
  const nextTrust = Math.round(
    clamp(
      safeFaction.trust + proposedTrustGain,
      DIPLOMACY_ENGINE_CONFIG.minTrust,
      DIPLOMACY_ENGINE_CONFIG.maxTrust,
    ),
  );

  const relationDelta = nextRelation - safeFaction.relation;
  const trustDelta = nextTrust - safeFaction.trust;

  const updatedFaction: AlienFaction = {
    ...safeFaction,
    relation: nextRelation,
    trust: nextTrust,
    stance: deriveStanceFromRelation(nextRelation, false),
  };

  return {
    success: true,
    updatedFaction,
    relationDelta,
    trustDelta,
    reasonFa: `هدیه دیپلماتیک توسط ${safeFaction.nameFa} پذیرفته شد و روابط ${relationDelta} واحد بهبود یافت.`,
  };
}

/**
 * Proposes a treaty to an alien faction. Validates war status, duplicate
 * treaties, and minimum relation/trust thresholds for the requested treaty.
 */
export function proposeTreaty(
  faction: AlienFaction,
  treaty: TreatyType,
): TreatyProposalResult {
  const safeFaction = sanitizeFaction(faction);

  if (!isValidTreatyType(treaty)) {
    return {
      accepted: false,
      updatedFaction: safeFaction,
      reasonFa: 'نوع پیمان درخواستی معتبر نیست.',
    };
  }

  const req = TREATY_REQUIREMENTS[treaty];

  if (safeFaction.atWar) {
    return {
      accepted: false,
      updatedFaction: safeFaction,
      reasonFa: `امضای ${req.labelFa} در شرایط جنگ امکان‌پذیر نیست.`,
    };
  }

  if (safeFaction.treaties.includes(treaty)) {
    return {
      accepted: false,
      updatedFaction: safeFaction,
      reasonFa: `${req.labelFa} هم‌اکنون با ${safeFaction.nameFa} فعال است.`,
    };
  }

  if (
    safeFaction.relation < req.minRelation ||
    safeFaction.trust < req.minTrust
  ) {
    return {
      accepted: false,
      updatedFaction: safeFaction,
      reasonFa: `برای امضای ${req.labelFa} حداقل رابطه ${req.minRelation} و اعتماد ${req.minTrust} مورد نیاز است.`,
    };
  }

  const nextRelation = Math.round(
    clamp(
      safeFaction.relation + req.relationBonusOnSign,
      DIPLOMACY_ENGINE_CONFIG.minRelation,
      DIPLOMACY_ENGINE_CONFIG.maxRelation,
    ),
  );
  const nextTrust = Math.round(
    clamp(
      safeFaction.trust + req.trustBonusOnSign,
      DIPLOMACY_ENGINE_CONFIG.minTrust,
      DIPLOMACY_ENGINE_CONFIG.maxTrust,
    ),
  );

  const updatedFaction: AlienFaction = {
    ...safeFaction,
    relation: nextRelation,
    trust: nextTrust,
    stance: deriveStanceFromRelation(nextRelation, false),
    treaties: [...safeFaction.treaties, treaty],
  };

  return {
    accepted: true,
    updatedFaction,
    reasonFa: `${req.labelFa} با ${safeFaction.nameFa} با موفقیت امضا شد.`,
  };
}

/**
 * Revokes an active treaty with an alien faction and applies a bounded
 * relation and trust penalty. Returns the sanitized faction unchanged if the
 * treaty is not currently active.
 */
export function revokeTreaty(
  faction: AlienFaction,
  treaty: TreatyType,
): AlienFaction {
  const safeFaction = sanitizeFaction(faction);

  if (!isValidTreatyType(treaty) || !safeFaction.treaties.includes(treaty)) {
    return safeFaction;
  }

  const req = TREATY_REQUIREMENTS[treaty];
  const nextRelation = Math.round(
    clamp(
      safeFaction.relation - req.revokeRelationPenalty,
      DIPLOMACY_ENGINE_CONFIG.minRelation,
      DIPLOMACY_ENGINE_CONFIG.maxRelation,
    ),
  );
  const nextTrust = Math.round(
    clamp(
      safeFaction.trust - req.revokeTrustPenalty,
      DIPLOMACY_ENGINE_CONFIG.minTrust,
      DIPLOMACY_ENGINE_CONFIG.maxTrust,
    ),
  );

  return {
    ...safeFaction,
    relation: nextRelation,
    trust: nextTrust,
    stance: deriveStanceFromRelation(nextRelation, safeFaction.atWar),
    treaties: safeFaction.treaties.filter((item) => item !== treaty),
  };
}

/**
 * Declares war on an alien faction: sets `atWar: true`, clears all active
 * treaties, applies bounded relation and trust drops, and sets `stance: 'war'`.
 */
export function declareWar(faction: AlienFaction): AlienFaction {
  const safeFaction = sanitizeFaction(faction);

  const nextRelation = safeFaction.atWar
    ? Math.round(
        clamp(
          Math.min(
            safeFaction.relation,
            DIPLOMACY_ENGINE_CONFIG.warRelationCeiling,
          ),
          DIPLOMACY_ENGINE_CONFIG.minRelation,
          DIPLOMACY_ENGINE_CONFIG.maxRelation,
        ),
      )
    : Math.round(
        clamp(
          Math.min(
            DIPLOMACY_ENGINE_CONFIG.warRelationCeiling,
            safeFaction.relation - DIPLOMACY_ENGINE_CONFIG.warRelationDrop,
          ),
          DIPLOMACY_ENGINE_CONFIG.minRelation,
          DIPLOMACY_ENGINE_CONFIG.maxRelation,
        ),
      );

  const nextTrust = safeFaction.atWar
    ? safeFaction.trust
    : Math.round(
        clamp(
          safeFaction.trust - DIPLOMACY_ENGINE_CONFIG.warTrustDrop,
          DIPLOMACY_ENGINE_CONFIG.minTrust,
          DIPLOMACY_ENGINE_CONFIG.maxTrust,
        ),
      );

  return {
    ...safeFaction,
    relation: nextRelation,
    trust: nextTrust,
    stance: 'war',
    treaties: [],
    atWar: true,
  };
}

/**
 * Computes the deterministic gold tribute required to broker peace with a
 * faction based on its `techTier` and `militaryPower`.
 */
export function calculatePeaceTribute(faction: AlienFaction): number {
  const safeFaction = sanitizeFaction(faction);
  const raw =
    safeFaction.techTier * 150 + Math.round(safeFaction.militaryPower * 0.5);
  return Math.max(100, Math.round(toSafeNonNegative(raw, 100)));
}

/**
 * Proposes peace to a warring faction by offering gold tribute. Accepted if
 * `tributeGold` meets or exceeds the deterministic threshold scaled by
 * `techTier` and `militaryPower`.
 */
export function proposePeace(
  faction: AlienFaction,
  tributeGold: number,
): PeaceProposalResult {
  const safeFaction = sanitizeFaction(faction);

  if (!safeFaction.atWar) {
    return {
      accepted: false,
      updatedFaction: safeFaction,
      requiredTribute: 0,
      reasonFa: `${safeFaction.nameFa} در حال حاضر در جنگ با شما نیست.`,
    };
  }

  const requiredTribute = calculatePeaceTribute(safeFaction);
  const safeTribute = Math.floor(toSafeNonNegative(tributeGold, 0));

  if (safeTribute < requiredTribute) {
    return {
      accepted: false,
      updatedFaction: safeFaction,
      requiredTribute,
      reasonFa: `پیشنهاد صلح رد شد؛ حداقل ${requiredTribute} طلا برای آتش‌بس با ${safeFaction.nameFa} لازم است.`,
    };
  }

  const nextRelation = Math.round(
    clamp(
      safeFaction.relation + DIPLOMACY_ENGINE_CONFIG.peaceRelationRecovery,
      DIPLOMACY_ENGINE_CONFIG.minRelation,
      DIPLOMACY_ENGINE_CONFIG.maxRelation,
    ),
  );
  const nextTrust = Math.round(
    clamp(
      safeFaction.trust + DIPLOMACY_ENGINE_CONFIG.peaceTrustRecovery,
      DIPLOMACY_ENGINE_CONFIG.minTrust,
      DIPLOMACY_ENGINE_CONFIG.maxTrust,
    ),
  );

  const updatedFaction: AlienFaction = {
    ...safeFaction,
    relation: nextRelation,
    trust: nextTrust,
    atWar: false,
    stance: deriveStanceFromRelation(nextRelation, false),
  };

  return {
    accepted: true,
    updatedFaction,
    requiredTribute,
    reasonFa: `پیمان آتش‌بس و صلح با ${safeFaction.nameFa} برقرار شد.`,
  };
}

/**
 * Advances diplomacy by one yearly tick across all factions:
 * - Active treaties gently improve relation and trust each tick.
 * - Factions without treaties subtly drift toward neutral equilibrium.
 * - Warring factions suffer slight friction and grant no treaty bonuses.
 * - Aggregates passive `{ tradeGoldBonus, researchBonus }` from active
 *   `trade_pact` and `research_sharing` treaties.
 */
export function advanceDiplomacyTick(
  factions: readonly AlienFaction[],
): DiplomacyTickResult {
  const safeList = Array.isArray(factions) ? factions : [];

  let tradeGoldBonus = 0;
  let researchBonus = 0;

  const updatedFactions: AlienFaction[] = safeList.map((rawFaction) => {
    const safeFaction = sanitizeFaction(rawFaction);
    const profile = FACTION_ARCHETYPE_PROFILES[safeFaction.archetype];

    if (safeFaction.atWar) {
      const nextRelation = Math.round(
        clamp(
          safeFaction.relation - 1,
          DIPLOMACY_ENGINE_CONFIG.minRelation,
          DIPLOMACY_ENGINE_CONFIG.maxRelation,
        ),
      );
      const nextTrust = Math.round(
        clamp(
          safeFaction.trust - 1,
          DIPLOMACY_ENGINE_CONFIG.minTrust,
          DIPLOMACY_ENGINE_CONFIG.maxTrust,
        ),
      );
      return {
        ...safeFaction,
        relation: nextRelation,
        trust: nextTrust,
        stance: 'war',
        treaties: [],
      };
    }

    let relationDrift = 0;
    let trustDrift = 0;

    if (safeFaction.treaties.length > 0) {
      for (const treaty of safeFaction.treaties) {
        const req = TREATY_REQUIREMENTS[treaty];
        relationDrift += req.yearlyRelationDrift;
        trustDrift += req.yearlyTrustDrift;
      }
      relationDrift = Math.min(
        DIPLOMACY_ENGINE_CONFIG.maxYearlyTreatyRelationDrift,
        relationDrift,
      );
      trustDrift = Math.min(
        DIPLOMACY_ENGINE_CONFIG.maxYearlyTreatyTrustDrift,
        trustDrift,
      );

      if (safeFaction.treaties.includes('trade_pact')) {
        tradeGoldBonus += Math.round(
          safeFaction.techTier *
            DIPLOMACY_ENGINE_CONFIG.baseTradeGoldPerTier *
            profile.tradeBonusMultiplier,
        );
      }

      if (safeFaction.treaties.includes('research_sharing')) {
        researchBonus += Math.round(
          safeFaction.techTier *
            DIPLOMACY_ENGINE_CONFIG.baseResearchPerTier *
            profile.researchBonusMultiplier,
        );
      }
    } else if (safeFaction.relation > 10) {
      relationDrift = -1;
    } else if (safeFaction.relation < -10) {
      relationDrift = 1;
    }

    const nextRelation = Math.round(
      clamp(
        safeFaction.relation + relationDrift,
        DIPLOMACY_ENGINE_CONFIG.minRelation,
        DIPLOMACY_ENGINE_CONFIG.maxRelation,
      ),
    );
    const nextTrust = Math.round(
      clamp(
        safeFaction.trust + trustDrift,
        DIPLOMACY_ENGINE_CONFIG.minTrust,
        DIPLOMACY_ENGINE_CONFIG.maxTrust,
      ),
    );

    return {
      ...safeFaction,
      relation: nextRelation,
      trust: nextTrust,
      stance: deriveStanceFromRelation(nextRelation, false),
    };
  });

  return {
    updatedFactions,
    tradeGoldBonus,
    researchBonus,
  };
}
