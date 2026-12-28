/**
 * @file IranShahrLiteraryView.tsx
 * @description Epic, stage-crafted lazy-loaded literary sanctuary («دفتر حکمت و اساطیر»)
 * for Iran-Shahr Planet. Features a 3-act golden-turquoise journey bar, live 3-advisor
 * alignment council, per-book Tazhib-themed literary cards with gilded portrait frames
 * (PNG-ready with crisp artistic fallback), prominent Persian couplet quote boxes,
 * transparent real-gameplay consequence tags beneath every choice, monument build status
 * with quick jump/build buttons, and victory seal celebrations.
 *
 * Strictly preserves all data-testids, RTL Persian, mobile 360px–430px zero overflow-x,
 * >= 44px touch targets, safe-area padding, and ZERO heavy backdrop-filter.
 */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Coins,
  Compass,
  Feather,
  Flame,
  Landmark,
  Lock,
  Shield,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import { getIranShahrMonumentById } from '../utils/iranplanetRegistry';
import {
  ADVISOR_ALIGNMENT_MAX,
  ADVISOR_ALIGNMENT_MIN,
  ADVISOR_META,
  ALL_ADVISOR_IDS,
  ALL_NARRATIVE_FLAG_IDS,
  ELEPHANT_IN_DARK_PIECE_ID,
  JAM_CUP_PIECE_ID,
  LITERARY_BOOK_META,
  LION_AND_OX_PIECE_ID,
  NARRATIVE_FLAG_LABELS_FA,
  NOWRUZ_SPRING_FESTIVAL_PIECE_ID,
  SEVEN_LABORS_PIECE_ID,
  SIMORGH_FEATHER_PIECE_ID,
  WHITE_DEMON_CAVE_PIECE_ID,
  computeLiterarySnapshot,
  getAdvisorReactionBarkFa,
  getAllLiteraryEncounters,
  type AdvisorId,
  type LiteraryBookId,
  type LiteraryChoiceDefinition,
  type LiteraryChoiceOutcome,
  type LiteraryEncounterDefinition,
  type LiteraryOperationalState,
  type NarrativeAct,
} from '../utils/iranShahrLiteraryEngine';
import type { IranShahrSaveData } from '../utils/iranShahrSaveEngine';
import { IranShahrPortraitBadge } from './IranShahrPortraitBadge';

export interface IranShahrLiteraryViewProps {
  readonly saveData: IranShahrSaveData;
  readonly literaryOp: LiteraryOperationalState;
  readonly onResolveChoice: (pieceId: string, choiceId: string) => void;
  /** Optional quick jump to the linked historical monument (view or build). */
  readonly onJumpToMonument?: (monumentId: string) => void;
}

type BookFilter = 'all' | LiteraryBookId;

interface BookTheme {
  readonly labelFa: string;
  readonly cardBg: string;
  readonly cardBorder: string;
  readonly solvedBorder: string;
  readonly portraitRing: string;
  readonly titleColor: string;
  readonly quoteBg: string;
  readonly quoteBorder: string;
  readonly quoteText: string;
  readonly accentRibbon: string;
  readonly filterActive: string;
}

const BOOK_THEMES: Readonly<Record<LiteraryBookId, BookTheme>> = {
  shahnameh: {
    labelFa: 'شاهنامه',
    cardBg: 'bg-gradient-to-b from-[#2b1016] via-[#17111a] to-[#0b0f19]',
    cardBorder: 'border-rose-500/50',
    solvedBorder: 'border-amber-400/70',
    portraitRing: 'border-amber-400/80 bg-gradient-to-br from-rose-900 via-amber-950 to-slate-950',
    titleColor: 'text-amber-200',
    quoteBg: 'bg-[#1f0d14]',
    quoteBorder: 'border-r-4 border-amber-400/80 border-y border-l border-amber-500/25',
    quoteText: 'text-amber-100',
    accentRibbon: 'from-rose-600 via-amber-500 to-rose-700',
    filterActive: 'bg-rose-950 border border-amber-400/75 text-amber-100',
  },
  saadi: {
    labelFa: 'سعدی',
    cardBg: 'bg-gradient-to-b from-[#0b261e] via-[#0e191b] to-[#0a0f18]',
    cardBorder: 'border-emerald-500/50',
    solvedBorder: 'border-emerald-300/70',
    portraitRing: 'border-emerald-400/80 bg-gradient-to-br from-emerald-900 via-teal-950 to-slate-950',
    titleColor: 'text-emerald-200',
    quoteBg: 'bg-[#091c17]',
    quoteBorder: 'border-r-4 border-emerald-400/80 border-y border-l border-emerald-500/25',
    quoteText: 'text-emerald-100',
    accentRibbon: 'from-emerald-600 via-teal-400 to-emerald-700',
    filterActive: 'bg-emerald-950 border border-emerald-400/75 text-emerald-100',
  },
  rumi: {
    labelFa: 'مولانا',
    cardBg: 'bg-gradient-to-b from-[#082430] via-[#0c1824] to-[#090e18]',
    cardBorder: 'border-cyan-400/50',
    solvedBorder: 'border-cyan-300/75',
    portraitRing: 'border-cyan-300/80 bg-gradient-to-br from-cyan-900 via-teal-950 to-slate-950',
    titleColor: 'text-cyan-200',
    quoteBg: 'bg-[#071a24]',
    quoteBorder: 'border-r-4 border-cyan-300/80 border-y border-l border-cyan-500/25',
    quoteText: 'text-cyan-100',
    accentRibbon: 'from-cyan-500 via-teal-300 to-sky-600',
    filterActive: 'bg-cyan-950 border border-cyan-300/75 text-cyan-100',
  },
  kalila: {
    labelFa: 'کلیله و دمنه',
    cardBg: 'bg-gradient-to-b from-[#1e1b35] via-[#131424] to-[#0a0f19]',
    cardBorder: 'border-indigo-400/50',
    solvedBorder: 'border-amber-300/65',
    portraitRing: 'border-indigo-300/80 bg-gradient-to-br from-indigo-900 via-slate-900 to-amber-950',
    titleColor: 'text-indigo-200',
    quoteBg: 'bg-[#151329]',
    quoteBorder: 'border-r-4 border-indigo-400/80 border-y border-l border-indigo-400/25',
    quoteText: 'text-indigo-100',
    accentRibbon: 'from-indigo-500 via-amber-400 to-teal-500',
    filterActive: 'bg-indigo-950 border border-indigo-300/75 text-indigo-100',
  },
  nowruz: {
    labelFa: 'آیین نوروز',
    cardBg: 'bg-gradient-to-b from-[#0d2244] via-[#0e1f30] to-[#0a101c]',
    cardBorder: 'border-amber-300/70',
    solvedBorder: 'border-amber-300/90',
    portraitRing: 'border-amber-300 bg-gradient-to-br from-blue-800 via-cyan-900 to-amber-900',
    titleColor: 'text-amber-100',
    quoteBg: 'bg-[#0b1b34]',
    quoteBorder: 'border-r-4 border-amber-300 border-y border-l border-sky-400/30',
    quoteText: 'text-amber-100',
    accentRibbon: 'from-blue-600 via-amber-300 to-teal-400',
    filterActive: 'bg-blue-950 border border-amber-300/80 text-amber-100',
  },
};

const BOOK_FILTER_TABS: readonly { readonly id: BookFilter; readonly labelFa: string }[] = [
  { id: 'all', labelFa: 'همه' },
  { id: 'shahnameh', labelFa: 'شاهنامه' },
  { id: 'saadi', labelFa: 'سعدی' },
  { id: 'rumi', labelFa: 'مولانا' },
  { id: 'kalila', labelFa: 'کلیله و دمنه' },
  { id: 'nowruz', labelFa: 'آیین نوروز' },
];

const ACT_META: Readonly<Record<NarrativeAct, { readonly shortFa: string; readonly titleFa: string }>> = {
  1: { shortFa: 'پرده ۱', titleFa: 'بیداری' },
  2: { shortFa: 'پرده ۲', titleFa: 'هفت‌خوان و آزمون' },
  3: { shortFa: 'پرده ۳', titleFa: 'شکوه نوروز' },
};

const stopBubble = (e: React.SyntheticEvent<HTMLElement>): void => {
  e.stopPropagation();
};

function getAdvisorScore(literaryOp: LiteraryOperationalState, advisorId: AdvisorId): number {
  const raw = literaryOp.advisorAlignment?.[advisorId];
  if (!Number.isFinite(raw)) return 0;
  return Math.max(ADVISOR_ALIGNMENT_MIN, Math.min(ADVISOR_ALIGNMENT_MAX, Math.trunc(raw)));
}

function formatSignedFa(num: number): string {
  if (num > 0) return `+${num.toLocaleString('fa-IR')}`;
  if (num < 0) return `−${Math.abs(num).toLocaleString('fa-IR')}`;
  return (0).toLocaleString('fa-IR');
}

function formatPctFa(ratio: number, signed = true): string {
  const pct = Math.round(ratio * 100);
  if (!signed) return `${Math.abs(pct).toLocaleString('fa-IR')}٪`;
  return `${formatSignedFa(pct)}٪`;
}

interface ConsequenceTag {
  readonly labelFa: string;
  readonly tone: 'positive' | 'warning' | 'advisor' | 'relic';
}

/**
 * Extracts crisp, real-gameplay consequence tags directly from `choice.outcome`
 * so players immediately see how every choice reshapes Iran-Shahr.
 */
function buildOutcomeConsequenceTags(outcome: LiteraryChoiceOutcome): ConsequenceTag[] {
  const tags: ConsequenceTag[] = [];
  const pushRatio = (ratio: number | undefined, posLabel: string, negLabel?: string) => {
    if (!ratio || !Number.isFinite(ratio)) return;
    if (ratio > 0) {
      tags.push({ labelFa: `${formatPctFa(ratio)} ${posLabel}`, tone: 'positive' });
    } else if (negLabel) {
      tags.push({ labelFa: `${formatPctFa(ratio)} ${negLabel}`, tone: 'warning' });
    }
  };

  if (outcome.rescueShieldCharges && outcome.rescueShieldCharges > 0) {
    tags.push({
      labelFa: `سپر نجات بحران (${outcome.rescueShieldCharges.toLocaleString('fa-IR')})`,
      tone: 'relic',
    });
  }
  pushRatio(outcome.nowruzFoodGrowthBonusRatio, 'رشد غذا');
  pushRatio(outcome.nowruzOriginEnergyBonusRatio, 'انرژی مبدأ');
  pushRatio(outcome.spiritAuraBonusRatio, 'هاله خرد');
  pushRatio(outcome.armyPowerBonusRatio, 'توان سپاه', 'افت سپاه');
  pushRatio(outcome.heroPowerBonusRatio, 'قدرت قهرمان');
  pushRatio(outcome.cityUnityBonusRatio, 'وحدت شهرها', 'کاهش وحدت');
  pushRatio(outcome.marketTradeBonusRatio, 'درآمد بازار', 'افت بازار');
  pushRatio(outcome.taxRevenueBonusRatio, 'مالیات', 'کاهش مالیات');
  pushRatio(outcome.researchSpeedBonusRatio, 'پژوهش', 'کندی پژوهش');
  pushRatio(outcome.productionSpeedBonusRatio, 'سرعت تولید', 'کاهش تولید');
  pushRatio(outcome.diplomacyReputationBonusRatio, 'اعتبار دیپلماسی', 'افت اعتبار');
  pushRatio(outcome.groupDefenseBonusRatio, 'دفاع گروهی');
  pushRatio(outcome.internalSecurityBonusRatio, 'امنیت دربار', 'ضعف امنیت');
  pushRatio(outcome.counterEspionageDefenseBonusRatio, 'ضدجاسوسی');
  pushRatio(outcome.miningEfficiencyBonusRatio, 'بهره‌وری معدن', 'افت معدن');
  pushRatio(outcome.climateStabilityBonusRatio, 'پایداری اقلیم');
  pushRatio(outcome.spaceAscensionBonusRatio, 'صعود فضایی');
  pushRatio(outcome.tacticalAdvantageBonusRatio, 'برتری تاکتیکی');
  pushRatio(outcome.reincarnationSpeedBonusRatio, 'احیای روح');
  pushRatio(outcome.soulEssenceBonusRatio, 'جوهر روح');
  pushRatio(outcome.daoTabletResearchBonusRatio, 'لوح دائو');
  pushRatio(outcome.daoHallGrowthBonusRatio, 'رشد تالار قوانین', 'افت تالار');
  pushRatio(outcome.specializedPowerBonusRatio, 'قدرت تخصصی');
  pushRatio(outcome.shortTermPrestigeBonusRatio, 'پرستیژ کوتاه‌مدت');
  pushRatio(outcome.armyMoraleModifierRatio, 'روحیه سپاه', 'افت روحیه');
  pushRatio(outcome.crisisMoraleShieldRatio, 'سپر روحیه');
  pushRatio(outcome.famineProtectionRatio, 'مهار قحطی');
  pushRatio(outcome.corruptionShieldRatio, 'ضدفساد');

  if (outcome.corruptionImmunityGranted) {
    tags.push({ labelFa: 'مصونیت از فساد', tone: 'positive' });
  }
  if (outcome.famineReliefGranted) {
    tags.push({ labelFa: 'نجات از قحطی', tone: 'positive' });
  }
  if (outcome.resetsDarknessAndUnrest) {
    tags.push({ labelFa: 'پاک‌سازی فساد و ناآرامی', tone: 'relic' });
  }
  if (outcome.unlocksMultiverseGate) {
    tags.push({ labelFa: 'گشودن دریچه چندجهانی', tone: 'relic' });
  }
  if (outcome.relicGranted) {
    tags.push({ labelFa: `یادگار: ${outcome.relicGranted}`, tone: 'relic' });
  }
  if (outcome.sevenLaborsAdvance && outcome.sevenLaborsAdvance > 0) {
    tags.push({
      labelFa: `پیشروی خوان +${outcome.sevenLaborsAdvance.toLocaleString('fa-IR')}`,
      tone: 'positive',
    });
  }
  if (outcome.goldDelta && outcome.goldDelta !== 0) {
    tags.push({
      labelFa: `${formatSignedFa(outcome.goldDelta)} طلا`,
      tone: outcome.goldDelta > 0 ? 'positive' : 'warning',
    });
  }
  if (outcome.goldPercentDelta && outcome.goldPercentDelta !== 0) {
    tags.push({
      labelFa: `${formatPctFa(outcome.goldPercentDelta)} طلا`,
      tone: outcome.goldPercentDelta > 0 ? 'positive' : 'warning',
    });
  }
  if (outcome.energyDelta && outcome.energyDelta !== 0) {
    tags.push({
      labelFa: `${formatSignedFa(outcome.energyDelta)} انرژی`,
      tone: outcome.energyDelta > 0 ? 'positive' : 'warning',
    });
  }
  if (outcome.energyPercentDelta && outcome.energyPercentDelta !== 0) {
    tags.push({
      labelFa: `${formatPctFa(outcome.energyPercentDelta)} انرژی`,
      tone: outcome.energyPercentDelta > 0 ? 'positive' : 'warning',
    });
  }
  if (outcome.defenseVulnerabilityRatio && outcome.defenseVulnerabilityRatio > 0) {
    tags.push({
      labelFa: `−${formatPctFa(outcome.defenseVulnerabilityRatio, false)} دفاع`,
      tone: 'warning',
    });
  }
  if (outcome.socialUnrestRatio && outcome.socialUnrestRatio > 0) {
    tags.push({
      labelFa: `+${formatPctFa(outcome.socialUnrestRatio, false)} تنش اجتماعی`,
      tone: 'warning',
    });
  }
  if (outcome.environmentalCorruptionRatio && outcome.environmentalCorruptionRatio > 0) {
    tags.push({
      labelFa: `+${formatPctFa(outcome.environmentalCorruptionRatio, false)} فساد محیطی`,
      tone: 'warning',
    });
  }
  if (outcome.internalDiscordRatio && outcome.internalDiscordRatio > 0) {
    tags.push({
      labelFa: `−${formatPctFa(outcome.internalDiscordRatio, false)} انسجام`,
      tone: 'warning',
    });
  }
  if (outcome.earthquakeShockRatio && outcome.earthquakeShockRatio > 0) {
    tags.push({
      labelFa: `لرزه −${formatPctFa(outcome.earthquakeShockRatio, false)}`,
      tone: 'warning',
    });
  }
  if (outcome.advisorDeltas) {
    ALL_ADVISOR_IDS.forEach((advId) => {
      const delta = outcome.advisorDeltas?.[advId];
      if (!delta || !Number.isFinite(delta)) return;
      tags.push({
        labelFa: `هم‌سویی ${ADVISOR_META[advId].nameFa} ${formatSignedFa(delta)}`,
        tone: delta > 0 ? 'advisor' : 'warning',
      });
    });
  }

  return tags.slice(0, 6);
}

function getChoiceRiskVisuals(choice: LiteraryChoiceDefinition): {
  readonly borderClass: string;
  readonly bgClass: string;
  readonly badgeClass: string;
  readonly badgeLabelFa: string;
  readonly icon: React.ReactNode;
} {
  switch (choice.riskTier) {
    case 'sacred':
      return {
        borderClass: 'border-amber-400/65 hover:border-amber-300',
        bgClass: 'bg-[#211a10] hover:bg-[#2d2314]',
        badgeClass: 'bg-amber-500/20 text-amber-200 border border-amber-400/45',
        badgeLabelFa: 'گزینش والا',
        icon: <Feather className="w-4 h-4 text-amber-300 shrink-0" />,
      };
    case 'measured':
      return {
        borderClass: 'border-teal-400/55 hover:border-teal-300',
        bgClass: 'bg-[#0c2023] hover:bg-[#112c30]',
        badgeClass: 'bg-teal-500/20 text-teal-200 border border-teal-400/45',
        badgeLabelFa: 'خردمندانه',
        icon: <Shield className="w-4 h-4 text-teal-300 shrink-0" />,
      };
    case 'reckless':
      return {
        borderClass: 'border-rose-500/55 hover:border-rose-400',
        bgClass: 'bg-[#241016] hover:bg-[#32151e]',
        badgeClass: 'bg-rose-500/20 text-rose-200 border border-rose-400/45',
        badgeLabelFa: 'ریسک پرخطر',
        icon: <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />,
      };
  }
}

function getTagToneClass(tone: ConsequenceTag['tone']): string {
  switch (tone) {
    case 'positive':
      return 'border-emerald-400/40 bg-emerald-950/90 text-emerald-200';
    case 'advisor':
      return 'border-cyan-400/40 bg-cyan-950/90 text-cyan-200';
    case 'relic':
      return 'border-amber-300/55 bg-amber-950/90 text-amber-100';
    case 'warning':
      return 'border-rose-400/45 bg-rose-950/90 text-rose-200';
  }
}

interface EncounterCardProps {
  readonly encounter: LiteraryEncounterDefinition;
  readonly saveData: IranShahrSaveData;
  readonly literaryOp: LiteraryOperationalState;
  readonly snapshot: ReturnType<typeof computeLiterarySnapshot>;
  readonly onResolveChoice: (pieceId: string, choiceId: string) => void;
  readonly onJumpToMonument?: (monumentId: string) => void;
}

const PlayableEncounterCard: React.FC<EncounterCardProps> = ({
  encounter,
  saveData,
  literaryOp,
  snapshot,
  onResolveChoice,
  onJumpToMonument,
}) => {
  const theme = BOOK_THEMES[encounter.book];
  const record = literaryOp.records[encounter.id];
  const isSolved = Boolean(saveData.solvedLiteraryPieces[encounter.id] || record?.solved);
  const isSimorgh = encounter.id === SIMORGH_FEATHER_PIECE_ID;
  const isSevenLabors = encounter.id === SEVEN_LABORS_PIECE_ID;
  const isWhiteDemon = encounter.id === WHITE_DEMON_CAVE_PIECE_ID;
  const isLionAndOx = encounter.id === LION_AND_OX_PIECE_ID;
  const isNowruzFestival = encounter.id === NOWRUZ_SPRING_FESTIVAL_PIECE_ID;
  const isGundishapurEncounter =
    encounter.id === ELEPHANT_IN_DARK_PIECE_ID ||
    encounter.triggerMonumentId === 'gundishapur_academy';
  const isJamCup = encounter.id === JAM_CUP_PIECE_ID;
  const companionPortraitId = isWhiteDemon
    ? ('white_demon' as const)
    : isGundishapurEncounter
      ? ('gundishapur_sage' as const)
      : isSimorgh
        ? ('zal' as const)
        : isJamCup
          ? ('siavash' as const)
          : encounter.secondaryPortraitId;

  const monument = encounter.triggerMonumentId
    ? getIranShahrMonumentById(encounter.triggerMonumentId)
    : undefined;
  const isMonumentBuilt = Boolean(
    encounter.triggerMonumentId && saveData.unlockedMonuments[encounter.triggerMonumentId],
  );

  const chosenChoice = useMemo(
    () => encounter.choices.find((c) => c.id === record?.chosenChoiceId),
    [encounter.choices, record?.chosenChoiceId],
  );
  const activeBlessingTags = useMemo(
    () => (chosenChoice ? buildOutcomeConsequenceTags(chosenChoice.outcome).filter((t) => t.tone !== 'warning') : []),
    [chosenChoice],
  );

  const laborPct = Math.round((snapshot.sevenLaborsProgress / 7) * 100);

  return (
    <article
      data-testid={isSimorgh ? 'simorgh-encounter-card' : `literary-card-${encounter.id}`}
      className={`overflow-hidden rounded-2xl border shadow-xl ${theme.cardBg} ${
        isSolved ? `${theme.solvedBorder} ring-1 ring-amber-300/25` : theme.cardBorder
      }`}
    >
      {/* نوار تذهیب فوقانی اختصاصی هر دفتر */}
      <div className={`h-1.5 w-full bg-gradient-to-l ${theme.accentRibbon}`} />

      <div className="p-3.5 sm:p-5 space-y-3.5">
        {/* بخش صحنه‌پردازانه: قاب پرتره تذهیب‌شده + عنوان + بیت حماسی */}
        <div className="flex flex-col sm:flex-row items-start gap-3.5">
          <div className="flex items-center gap-2 shrink-0">
            <div className={`relative rounded-2xl border-2 p-1.5 shadow-md ${theme.portraitRing}`}>
              <IranShahrPortraitBadge
                portraitId={encounter.portraitId}
                altFa={encounter.titleFa}
                size="md"
                shape="octagon"
              />
              {isSolved && (
                <span className="absolute -bottom-1.5 -left-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-amber-200 bg-emerald-600 text-white shadow">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
            {companionPortraitId && (
              <div className="rounded-full border border-amber-300/45 bg-slate-950 p-0.5">
                <IranShahrPortraitBadge
                  portraitId={companionPortraitId}
                  size="sm"
                  shape="circle"
                />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2.5 w-full">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                    دفتر {theme.labelFa}
                  </span>
                  {encounter.act && (
                    <span className="rounded-md border border-amber-400/35 bg-amber-950/80 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                      {ACT_META[encounter.act].shortFa}: {ACT_META[encounter.act].titleFa}
                    </span>
                  )}
                </div>
                <h4 className={`text-sm sm:text-base font-black leading-snug ${theme.titleColor}`}>
                  {encounter.titleFa}
                </h4>
              </div>

              {isSolved && (
                <span
                  data-testid={isSimorgh ? 'simorgh-solved-badge' : `literary-solved-${encounter.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/70 bg-emerald-950 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-200 whitespace-nowrap"
                >
                  <Award className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>مهر جاودانگی ثبت شد</span>
                </span>
              )}
            </div>

            {/* وضعیت بنای تاریخی ماشه‌زن + دکمه سریع پرش یا ساخت */}
            {monument && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2">
                <div className="flex items-center gap-2 text-[11px] min-w-0">
                  <Landmark className={`w-4 h-4 shrink-0 ${isMonumentBuilt ? 'text-emerald-300' : 'text-amber-300'}`} />
                  <span className="text-slate-300 truncate">
                    بنای مرتبط: <strong className="text-slate-100">{monument.name}</strong>
                  </span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                      isMonumentBuilt
                        ? 'bg-emerald-950 border border-emerald-400/50 text-emerald-200'
                        : 'bg-amber-950 border border-amber-400/50 text-amber-200'
                    }`}
                  >
                    {isMonumentBuilt ? 'برافراشته' : 'در انتظار ساخت'}
                  </span>
                </div>
                {onJumpToMonument && (
                  <button
                    type="button"
                    onClick={(e) => {
                      stopBubble(e);
                      onJumpToMonument(monument.id);
                    }}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl border border-amber-400/55 bg-amber-950/90 px-3 py-2 text-[11px] font-bold text-amber-100 hover:bg-amber-900 cursor-pointer whitespace-nowrap"
                  >
                    <span>{isMonumentBuilt ? 'مشاهده بنا' : 'پرش به ساخت بنا'}</span>
                    <ArrowUpLeft className="w-3.5 h-3.5 shrink-0" />
                  </button>
                )}
              </div>
            )}

            {/* کادر نقل‌قول حماسی بیت اصیل فارسی (جدا از روایت کوتاه) */}
            <blockquote className={`rounded-xl px-3.5 py-2.5 space-y-1 ${theme.quoteBg} ${theme.quoteBorder}`}>
              <p className={`text-xs sm:text-[13px] font-bold leading-relaxed ${theme.quoteText}`}>
                «{encounter.coupletLines[0]}
              </p>
              {encounter.coupletLines[1] && (
                <p className={`text-xs sm:text-[13px] font-bold leading-relaxed ${theme.quoteText}`}>
                  {encounter.coupletLines[1]}»
                </p>
              )}
              <footer className="text-[10px] font-medium text-slate-400 pt-0.5">
                — {encounter.authorOrSourceFa}
              </footer>
            </blockquote>

            <p className="text-xs text-slate-300 leading-relaxed">{encounter.introFa}</p>

            {/* نوار پیشرفت هفت‌خوان */}
            {isSevenLabors && (
              <div
                data-testid="seven-labors-progress-bar"
                className="rounded-xl border border-amber-500/35 bg-slate-950 p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-amber-200">
                    <Swords className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    پیشرفت هفت‌خوان رستم
                  </span>
                  <span className="font-bold text-teal-200 tabular-nums">
                    {snapshot.sevenLaborsProgress.toLocaleString('fa-IR')} از ۷
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-amber-400 via-teal-400 to-emerald-400 transition-all duration-300"
                    style={{ width: `${laborPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* نشان‌های خاص درگیر در منطق روایت و تست‌ها */}
            {isWhiteDemon && (snapshot.flagSimorghFeather || snapshot.flagCorruptVizier || snapshot.hasOxHeadMace) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                {snapshot.flagSimorghFeather && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-950 px-2 py-1 text-amber-200 font-semibold">
                    <Feather className="w-3 h-3" />
                    پر سیمرغ در دسترس است
                  </span>
                )}
                {snapshot.flagCorruptVizier && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-rose-400/45 bg-rose-950 px-2 py-1 text-rose-200 font-semibold">
                    <AlertTriangle className="w-3 h-3" />
                    خیانت وزیر: −۲۵٪ دفاع در این نبرد
                  </span>
                )}
                {snapshot.hasOxHeadMace && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-950 px-2 py-1 text-emerald-200 font-semibold">
                    <Award className="w-3 h-3" />
                    گرز گاوسر دریافت شده
                  </span>
                )}
              </div>
            )}

            {isLionAndOx && (snapshot.flagSardarTrusted || snapshot.flagSardarPurged) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {snapshot.flagSardarTrusted && (
                  <span
                    data-testid="lion-ox-sardar-trusted-badge"
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-950 px-2 py-1 font-semibold text-emerald-200"
                  >
                    <Shield className="w-3.5 h-3.5 shrink-0" />
                    سردار مورد اعتماد: −۵۰٪ آسیب خوان اول
                  </span>
                )}
                {snapshot.flagSardarPurged && (
                  <span
                    data-testid="lion-ox-sardar-purged-badge"
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-400/45 bg-rose-950 px-2 py-1 font-semibold text-rose-200"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    برکناری سردار: +۱۵٪ تلفات هفت‌خوان
                  </span>
                )}
              </div>
            )}

            {isNowruzFestival && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300/60 bg-amber-950 px-2 py-1 font-bold text-amber-100">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                  نقطه اوج پرده سوم
                </span>
                {snapshot.multiverseGateUnlocked && (
                  <span
                    data-testid="multiverse-gate-unlocked-badge"
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-300/65 bg-cyan-950 px-2 py-1 font-bold text-cyan-100"
                  >
                    <Compass className="w-3.5 h-3.5 shrink-0 text-cyan-200" />
                    دریچه چندجهانی گشوده شد
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* گزینه‌های تصمیم‌گیری همراه با برچسب شفاف پیامدهای واقعی روی گیم‌پلی */}
        <div className="grid grid-cols-1 gap-2.5">
          {encounter.choices.map((choice) => {
            const visuals = getChoiceRiskVisuals(choice);
            const isChosen = record?.chosenChoiceId === choice.id;
            const costGold = choice.cost?.gold ?? 0;
            const costEnergy = choice.cost?.energy ?? 0;
            const canAfford =
              saveData.gatheredPlunder.gold >= costGold &&
              saveData.gatheredPlunder.energy >= costEnergy;
            const flagMissing = Boolean(
              choice.requiredFlag && !literaryOp.narrativeFlags?.[choice.requiredFlag],
            );
            const isDisabled = isSolved || !canAfford || flagMissing;
            const consequenceTags = buildOutcomeConsequenceTags(choice.outcome);

            return (
              <button
                key={choice.id}
                type="button"
                data-testid={
                  isSimorgh
                    ? `simorgh-choice-${choice.id}`
                    : `literary-choice-${encounter.id}-${choice.id}`
                }
                disabled={isDisabled}
                aria-disabled={isDisabled}
                onClick={(e) => {
                  stopBubble(e);
                  if (!isDisabled) {
                    onResolveChoice(encounter.id, choice.id);
                  }
                }}
                className={`w-full min-h-[56px] rounded-xl border p-3 text-right transition-colors ${visuals.borderClass} ${visuals.bgClass} ${
                  isSolved
                    ? isChosen
                      ? 'ring-2 ring-amber-300/75 opacity-100 cursor-default'
                      : 'opacity-45 cursor-default'
                    : flagMissing || !canAfford
                      ? 'opacity-65 cursor-not-allowed'
                      : 'cursor-pointer active:scale-[0.99]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <span className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-slate-100">
                    {flagMissing ? (
                      <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      visuals.icon
                    )}
                    <span>{choice.labelFa}</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(costGold > 0 || costEnergy > 0) && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-950 border border-slate-700 px-2 py-0.5 text-[10px] font-bold text-amber-200 tabular-nums">
                        {costGold > 0 ? <Coins className="w-3 h-3 text-amber-300" /> : <Zap className="w-3 h-3 text-cyan-300" />}
                        {costGold > 0 ? `${costGold.toLocaleString('fa-IR')} طلا` : ''}
                        {costGold > 0 && costEnergy > 0 ? ' + ' : ''}
                        {costEnergy > 0 ? `${costEnergy.toLocaleString('fa-IR')} انرژی` : ''}
                      </span>
                    )}
                    <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${visuals.badgeClass}`}>
                      {isSolved && isChosen
                        ? 'مهر شده'
                        : flagMissing
                          ? 'قفل'
                          : visuals.badgeLabelFa}
                    </span>
                  </div>
                </div>

                <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
                  {choice.summaryFa}
                </p>

                {/* برچسب‌های شفاف پیامد واقعی روی گیم‌پلی */}
                {consequenceTags.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {consequenceTags.map((tag, idx) => (
                      <span
                        key={`${choice.id}_tag_${idx}`}
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold tabular-nums ${getTagToneClass(tag.tone)}`}
                      >
                        {tag.labelFa}
                      </span>
                    ))}
                  </div>
                )}

                {!isSolved && flagMissing && choice.lockedHintFa && (
                  <p className="mt-1.5 text-[11px] font-semibold text-amber-300">
                    {choice.lockedHintFa}
                  </p>
                )}
                {!isSolved && !flagMissing && !canAfford && (
                  <p className="mt-1.5 text-[11px] font-semibold text-amber-300">
                    برای اجرای این آیین به منابع بیشتری در خزانه نیاز دارید.
                  </p>
                )}
              </button>
            );
          })}
        </div>

        {/* جشن و مهر پیروزی پس از انتخاب */}
        {record?.lastOutcomeFa && (
          <div
            data-testid={isSimorgh ? 'simorgh-outcome-banner' : `literary-outcome-${encounter.id}`}
            role="status"
            className={`rounded-xl border p-3.5 text-xs leading-relaxed flex items-start gap-2.5 ${
              isSolved
                ? 'border-amber-300/65 bg-gradient-to-l from-emerald-950 via-[#0d2420] to-slate-950 text-emerald-100'
                : isSevenLabors && snapshot.sevenLaborsProgress > 0
                  ? 'border-amber-400/55 bg-amber-950 text-amber-100'
                  : 'border-rose-500/55 bg-rose-950 text-rose-100'
            }`}
          >
            {isSolved ? (
              <Award className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            ) : (
              <Flame className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1.5 min-w-0 flex-1">
              {isSolved && (
                <p className="text-[11px] font-black text-amber-200">
                  مهر جاودانگی ثبت شد — برکت این اسطوره در سیاره جاری است
                </p>
              )}
              <p className="font-semibold">{record.lastOutcomeFa}</p>
              {isSolved && activeBlessingTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {activeBlessingTags.slice(0, 4).map((tag, idx) => (
                    <span
                      key={`blessing_${idx}`}
                      className="rounded-md border border-amber-300/45 bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-amber-100 tabular-nums"
                    >
                      {tag.labelFa}
                    </span>
                  ))}
                </div>
              )}
              {!isSolved && !isSevenLabors && (
                <p className="text-[11px] text-rose-200/90">
                  می‌توانید دوباره تصمیم بگیرید و با تدبیر این آیین را به پایان برسانید.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
};

export const IranShahrLiteraryView: React.FC<IranShahrLiteraryViewProps> = ({
  saveData,
  literaryOp,
  onResolveChoice,
  onJumpToMonument,
}) => {
  const [bookFilter, setBookFilter] = useState<BookFilter>('all');

  const allEncounters = useMemo(() => getAllLiteraryEncounters(), []);
  const snapshot = useMemo(
    () => computeLiterarySnapshot(saveData, literaryOp),
    [saveData, literaryOp],
  );

  const visibleEncounters = useMemo(() => {
    if (bookFilter === 'all') return allEncounters;
    return allEncounters.filter((item) => item.book === bookFilter);
  }, [allEncounters, bookFilter]);

  const activePlayableEncounters = useMemo(
    () => visibleEncounters.filter((item) => item.isActivePlayable),
    [visibleEncounters],
  );

  const upcomingEncounters = useMemo(
    () => visibleEncounters.filter((item) => !item.isActivePlayable),
    [visibleEncounters],
  );

  const activeFlags = useMemo(
    () => ALL_NARRATIVE_FLAG_IDS.filter((flagId) => Boolean(literaryOp.narrativeFlags?.[flagId])),
    [literaryOp.narrativeFlags],
  );

  const actProgress = useMemo(() => {
    const calc = (act: NarrativeAct) => {
      const items = allEncounters.filter((e) => (e.act ?? 1) === act);
      const solved = items.filter(
        (e) => Boolean(saveData.solvedLiteraryPieces[e.id] || literaryOp.records[e.id]?.solved),
      ).length;
      return {
        act,
        total: items.length,
        solved,
        pct: items.length > 0 ? Math.round((solved / items.length) * 100) : 0,
      };
    };
    return [calc(1), calc(2), calc(3)] as const;
  }, [allEncounters, saveData.solvedLiteraryPieces, literaryOp.records]);

  const overallPct =
    snapshot.totalRegistryPieces > 0
      ? Math.round((snapshot.solvedCount / snapshot.totalRegistryPieces) * 100)
      : 0;

  return (
    <section
      dir="rtl"
      aria-label="دفتر حکمت و اساطیر ایران‌شهر"
      className="space-y-4 pt-2 pb-8 overflow-x-hidden"
      onClick={stopBubble}
    >
      {/* سربرگ حماسی و نوار پیشرفت سه‌پرده طلایی-فیروزه‌ای */}
      <div className="overflow-hidden rounded-2xl border border-amber-400/50 bg-gradient-to-b from-[#1a1830] via-[#0e1928] to-[#080d17] shadow-xl">
        <div className="h-1.5 w-full bg-gradient-to-l from-amber-300 via-teal-400 to-cyan-300" />
        <div className="p-3.5 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-amber-300/65 bg-gradient-to-br from-amber-900 to-teal-950 text-amber-200 shadow-md">
                <BookOpen className="w-6 h-6" />
              </div>
              <div className="min-w-0 space-y-1">
                <h3 className="text-base sm:text-lg font-black text-amber-100 leading-snug">
                  دفتر حکمت و اساطیر ایران‌شهر
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  هر تصمیم، سرنوشت ۵۰ شهر، سپاه و خزانه سیاره را رقم می‌زند.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 shrink-0 text-center">
              <div className="rounded-xl border border-amber-400/35 bg-slate-950 px-2.5 py-2">
                <div className="text-[10px] text-slate-400">اساطیر</div>
                <div className="text-sm font-black text-amber-200 tabular-nums">
                  {snapshot.solvedCount.toLocaleString('fa-IR')}/
                  {snapshot.totalRegistryPieces.toLocaleString('fa-IR')}
                </div>
              </div>
              <div className="rounded-xl border border-teal-400/35 bg-slate-950 px-2.5 py-2">
                <div className="text-[10px] text-slate-400">سپر نجات</div>
                <div className="text-sm font-black text-teal-300 tabular-nums">
                  {snapshot.simorghRescueShieldCharges.toLocaleString('fa-IR')}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-400/35 bg-slate-950 px-2.5 py-2">
                <div className="text-[10px] text-slate-400">هاله خرد</div>
                <div className="text-sm font-black text-emerald-300 tabular-nums">
                  +{snapshot.spiritAuraBonusPercent.toLocaleString('fa-IR')}٪
                </div>
              </div>
            </div>
          </div>

          {/* نوار پیشرفت سه‌پرده */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-amber-200">مسیر حماسی سه پرده</span>
              <span className="font-bold text-cyan-200 tabular-nums">
                {overallPct.toLocaleString('fa-IR')}٪ تکمیل
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900 border border-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-l from-amber-300 via-teal-400 to-cyan-300 transition-all duration-300"
                style={{ width: `${overallPct}%` }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              {actProgress.map((item) => {
                const isDone = item.total > 0 && item.solved >= item.total;
                return (
                  <div
                    key={item.act}
                    className={`rounded-xl border p-2 space-y-1 text-center ${
                      isDone
                        ? 'border-amber-300/60 bg-amber-950/60'
                        : item.solved > 0
                          ? 'border-teal-400/45 bg-teal-950/45'
                          : 'border-slate-800 bg-slate-950'
                    }`}
                  >
                    <div className="text-[10px] font-extrabold text-amber-200">
                      {ACT_META[item.act].shortFa}
                    </div>
                    <div className="text-[11px] font-bold text-slate-100 truncate">
                      {ACT_META[item.act].titleFa}
                    </div>
                    <div className="text-[10px] font-bold text-cyan-200 tabular-nums">
                      {item.solved.toLocaleString('fa-IR')}/{item.total.toLocaleString('fa-IR')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* نشان‌های پیشرفت دفترها (حفظ data-testidهای قبلی) */}
          <div className="flex flex-wrap items-center gap-1.5">
            {snapshot.shahnamehCompleted && (
              <span
                data-testid="shahnameh-complete-badge"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300/60 bg-rose-950 px-2.5 py-1 text-[11px] font-bold text-amber-100"
              >
                <Award className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                دفتر شاهنامه ({snapshot.shahnamehSolvedCount.toLocaleString('fa-IR')}/
                {snapshot.shahnamehTotalCount.toLocaleString('fa-IR')})
              </span>
            )}
            {(bookFilter === 'saadi' || snapshot.saadiSolvedCount > 0 || snapshot.saadiBookCompleted) && (
              <span
                data-testid="saadi-progress-badge"
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/55 bg-emerald-950 px-2.5 py-1 text-[11px] font-bold text-emerald-200 tabular-nums"
              >
                <Award className="w-3.5 h-3.5 shrink-0" />
                دفتر سعدی ({snapshot.saadiSolvedCount.toLocaleString('fa-IR')}/
                {snapshot.saadiTotalCount.toLocaleString('fa-IR')})
              </span>
            )}
            {(bookFilter === 'rumi' || snapshot.rumiSolvedCount > 0 || snapshot.rumiBookCompleted) && (
              <span
                data-testid="rumi-progress-badge"
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/55 bg-cyan-950 px-2.5 py-1 text-[11px] font-bold text-cyan-200 tabular-nums"
              >
                <Award className="w-3.5 h-3.5 shrink-0" />
                دفتر مولانا ({snapshot.rumiSolvedCount.toLocaleString('fa-IR')}/
                {snapshot.rumiTotalCount.toLocaleString('fa-IR')})
              </span>
            )}
            {(bookFilter === 'kalila' || snapshot.kalilaSolvedCount > 0 || snapshot.kalilaBookCompleted) && (
              <span
                data-testid="kalila-progress-badge"
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/55 bg-indigo-950 px-2.5 py-1 text-[11px] font-bold text-indigo-200 tabular-nums"
              >
                <Award className="w-3.5 h-3.5 shrink-0" />
                دفتر کلیله و دمنه ({snapshot.kalilaSolvedCount.toLocaleString('fa-IR')}/
                {snapshot.kalilaTotalCount.toLocaleString('fa-IR')})
              </span>
            )}
            {(bookFilter === 'nowruz' || snapshot.nowruzSolvedCount > 0 || snapshot.nowruzBookCompleted) && (
              <span
                data-testid="nowruz-progress-badge"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300/65 bg-blue-950 px-2.5 py-1 text-[11px] font-bold text-amber-100 tabular-nums"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                آیین نوروز ({snapshot.nowruzSolvedCount.toLocaleString('fa-IR')}/
                {snapshot.nowruzTotalCount.toLocaleString('fa-IR')})
              </span>
            )}
          </div>

          {activeFlags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800">
              <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 ml-1">
                <Compass className="w-3.5 h-3.5 text-amber-300" />
                نشان‌های فعال:
              </span>
              {activeFlags.map((flagId) => (
                <span
                  key={flagId}
                  className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${
                    flagId === 'CORRUPT_VIZIER' || flagId === 'SARDAR_PURGED'
                      ? 'border-rose-400/45 bg-rose-950 text-rose-200'
                      : 'border-amber-400/45 bg-amber-950 text-amber-200'
                  }`}
                >
                  {NARRATIVE_FLAG_LABELS_FA[flagId]}
                </span>
              ))}
            </div>
          )}

          {snapshot.flagCorruptVizier && (
            <div
              data-testid="corrupt-vizier-warning-banner"
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/55 bg-rose-950 px-3 py-2.5 text-xs text-rose-100 leading-relaxed"
            >
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <p className="min-w-0">
                سایه خیانت در دربار: گماردن وزیر سوداگر، دفاع شهر را در رویارویی دژ دیو سپید آسیب‌پذیر کرده است.
              </p>
            </div>
          )}

          {snapshot.allLiteraryPiecesCompleted && (
            <div
              data-testid="all-literary-complete-banner"
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-amber-300/75 bg-gradient-to-l from-amber-950 via-teal-950 to-emerald-950 px-3.5 py-3 text-xs text-amber-100 leading-relaxed"
            >
              <Award className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-0.5">
                <p className="font-extrabold text-amber-200">
                  تکمیل ۱۰۰٪ دفتر حکمت و اساطیر ایران‌شهر (۲۰/۲۰)
                </p>
                <p className="text-[11px] text-emerald-100">
                  برکت همه‌جانبه خرد، روحیه و آبادانی (+{snapshot.allLiteraryBlessingPercent.toLocaleString('fa-IR')}٪) در سراسر ۵۰ شهر جاری است.
                </p>
              </div>
            </div>
          )}

          {!snapshot.allLiteraryPiecesCompleted && snapshot.multiverseGateUnlocked && (
            <div
              data-testid="multiverse-gate-header-banner"
              role="status"
              className="flex items-center gap-2 rounded-xl border border-cyan-400/60 bg-cyan-950 px-3 py-2 text-xs font-bold text-cyan-100"
            >
              <Compass className="w-4 h-4 text-cyan-300 shrink-0" />
              <span>دریچه چندجهانی ستارگان به روی تمدن ایران‌شهر گشوده شد.</span>
            </div>
          )}
        </div>
      </div>

      {/* هم‌سویی زنده ۳ مشاور: کوروش، رستم، خواجه نصیر */}
      <div
        data-testid="advisor-alignment-bar"
        className="scroll-mt-6 rounded-2xl border border-indigo-400/35 bg-slate-950 p-3.5 sm:p-4 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs sm:text-sm font-black text-amber-200">
            شورای هم‌سویی ۳ مشاور
          </h4>
          <span className="text-[11px] text-slate-400">از −۳ تا +۳</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {ALL_ADVISOR_IDS.map((advisorId) => {
            const meta = ADVISOR_META[advisorId];
            const score = getAdvisorScore(literaryOp, advisorId);
            const isMax = score >= ADVISOR_ALIGNMENT_MAX;
            const isMin = score <= ADVISOR_ALIGNMENT_MIN;
            const barkFa = getAdvisorReactionBarkFa(advisorId, score);
            const barWidthPct =
              ((score - ADVISOR_ALIGNMENT_MIN) / (ADVISOR_ALIGNMENT_MAX - ADVISOR_ALIGNMENT_MIN)) *
              100;

            return (
              <div
                key={advisorId}
                data-testid={`advisor-card-${advisorId}`}
                className={`rounded-xl border p-2.5 space-y-2 min-w-0 ${
                  isMax
                    ? 'border-emerald-400/60 bg-[#0b231d]'
                    : isMin
                      ? 'border-rose-400/55 bg-[#261118]'
                      : 'border-slate-800 bg-[#0f1626]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="rounded-full border border-amber-300/50 p-0.5 shrink-0">
                    <IranShahrPortraitBadge
                      portraitId={meta.portraitId}
                      altFa={meta.nameFa}
                      size="sm"
                      shape="circle"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold text-slate-100 truncate">
                        {meta.nameFa}
                      </span>
                      <span
                        className={`text-xs font-black tabular-nums shrink-0 ${
                          isMax
                            ? 'text-emerald-300'
                            : isMin
                              ? 'text-rose-300'
                              : score > 0
                                ? 'text-teal-200'
                                : score < 0
                                  ? 'text-amber-300'
                                  : 'text-slate-300'
                        }`}
                      >
                        {formatSignedFa(score)}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">{meta.roleFa}</div>
                  </div>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isMax
                        ? 'bg-emerald-400'
                        : isMin
                          ? 'bg-rose-400'
                          : 'bg-gradient-to-l from-amber-300 to-teal-400'
                    }`}
                    style={{ width: `${barWidthPct}%` }}
                  />
                </div>

                {(isMax || isMin) && (
                  <p
                    className={`text-[10px] leading-relaxed font-semibold ${
                      isMax ? 'text-emerald-200' : 'text-rose-200'
                    }`}
                  >
                    «{barkFa}»
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* تب‌های فیلتر دفترها */}
      <div
        role="tablist"
        aria-label="فیلتر دفترهای ادبی"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800 bg-slate-950 p-2"
      >
        {BOOK_FILTER_TABS.map((tab) => {
          const isActive = bookFilter === tab.id;
          const activeClass =
            tab.id === 'all'
              ? 'bg-amber-950 border border-amber-400/75 text-amber-100'
              : BOOK_THEMES[tab.id].filterActive;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={(e) => {
                stopBubble(e);
                setBookFilter(tab.id);
              }}
              className={`min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? activeClass
                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {tab.labelFa}
            </button>
          );
        })}
      </div>

      {/* کارت‌های صحنه‌پردازانه تعاملی */}
      {activePlayableEncounters.length > 0 && (
        <div className="space-y-4">
          {activePlayableEncounters.map((encounter) => (
            <PlayableEncounterCard
              key={encounter.id}
              encounter={encounter}
              saveData={saveData}
              literaryOp={literaryOp}
              snapshot={snapshot}
              onResolveChoice={onResolveChoice}
              onJumpToMonument={onJumpToMonument}
            />
          ))}
        </div>
      )}

      {/* فهرست سایر برگ‌ها */}
      {upcomingEncounters.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <h4 className="text-xs sm:text-sm font-bold text-slate-200">
              {bookFilter === 'all'
                ? 'دیگر برگ‌های دفتر حکمت و اساطیر'
                : `برگ‌های دفتر ${LITERARY_BOOK_META[bookFilter].labelFa}`}
            </h4>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {upcomingEncounters.length.toLocaleString('fa-IR')} روایت
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {upcomingEncounters.map((item) => {
              const isSolved = Boolean(saveData.solvedLiteraryPieces[item.id]);
              const itemTheme = BOOK_THEMES[item.book];
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-3 flex items-start gap-3 min-w-0 ${itemTheme.cardBg} ${itemTheme.cardBorder}`}
                >
                  <div className={`rounded-full border p-0.5 shrink-0 ${itemTheme.portraitRing}`}>
                    <IranShahrPortraitBadge
                      portraitId={item.portraitId}
                      altFa={item.bookLabelFa}
                      size="sm"
                      shape="circle"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h5 className={`text-xs sm:text-sm font-extrabold truncate ${itemTheme.titleColor}`}>
                          {item.titleFa}
                        </h5>
                        <div className="text-[11px] text-slate-300 truncate">
                          {item.authorOrSourceFa}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                          isSolved
                            ? 'border border-emerald-400/45 bg-emerald-950 text-emerald-200'
                            : 'border border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        {isSolved ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            ثبت‌شده
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" />
                            به‌زودی
                          </>
                        )}
                      </span>
                    </div>
                    <p className={`text-[11px] leading-relaxed ${itemTheme.quoteText}`}>
                      {item.coupletLines[0]}
                      {item.coupletLines[1] ? ` / ${item.coupletLines[1]}` : ''}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};

export default IranShahrLiteraryView;
