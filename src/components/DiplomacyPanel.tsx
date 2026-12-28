import React, { useMemo } from 'react';
import {
  Check,
  Coins,
  Cpu,
  Crown,
  Flame,
  FlaskConical,
  Gift,
  Globe2,
  Handshake,
  Lock,
  Scale,
  Shield,
  ShieldCheck,
  Swords,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  DIPLOMACY_ENGINE_CONFIG,
  TREATY_REQUIREMENTS,
  VALID_TREATY_TYPES,
  advanceDiplomacyTick,
  calculatePeaceTribute,
  deriveStanceFromRelation,
  sendDiplomaticGift,
  type AlienFaction,
  type DiplomaticStance,
  type FactionArchetype,
  type TreatyType,
} from '../utils/diplomacyEngine';

export interface DiplomacyPanelProps {
  factions: AlienFaction[];
  resources: { gold: number; energy: number; materials: number };
  onSendGift: (
    factionId: string,
    gift: { gold?: number; energy?: number; materials?: number },
  ) => void;
  onProposeTreaty: (factionId: string, treaty: TreatyType) => void;
  onRevokeTreaty: (factionId: string, treaty: TreatyType) => void;
  onDeclareWar: (factionId: string) => void;
  onProposePeace: (factionId: string, tributeGold: number) => void;
}

const QUICK_GIFT_GOLD = 100;

interface ArchetypeMeta {
  labelFa: string;
  badgeClass: string;
}

const ARCHETYPE_META: Readonly<Record<FactionArchetype, ArchetypeMeta>> = {
  traders: {
    labelFa: 'تاجران',
    badgeClass: 'border-amber-400/35 bg-amber-950/40 text-amber-200',
  },
  warriors: {
    labelFa: 'جنگجویان',
    badgeClass: 'border-rose-400/35 bg-rose-950/40 text-rose-200',
  },
  scholars: {
    labelFa: 'دانشمندان',
    badgeClass: 'border-sky-400/35 bg-sky-950/40 text-sky-200',
  },
  hive: {
    labelFa: 'کندو',
    badgeClass: 'border-lime-400/35 bg-lime-950/40 text-lime-200',
  },
  ancients: {
    labelFa: 'باستانی‌ها',
    badgeClass: 'border-indigo-400/35 bg-indigo-950/40 text-indigo-200',
  },
};

interface StanceMeta {
  labelFa: string;
  badgeClass: string;
  Icon: LucideIcon;
}

const STANCE_META: Readonly<Record<DiplomaticStance, StanceMeta>> = {
  war: {
    labelFa: 'در جنگ',
    badgeClass: 'border-rose-400/45 bg-rose-950/60 text-rose-200',
    Icon: Swords,
  },
  hostile: {
    labelFa: 'خصمانه',
    badgeClass: 'border-orange-400/40 bg-orange-950/50 text-orange-200',
    Icon: Flame,
  },
  neutral: {
    labelFa: 'بی‌طرف',
    badgeClass: 'border-slate-500/40 bg-slate-900/70 text-slate-200',
    Icon: Scale,
  },
  friendly: {
    labelFa: 'دوستانه',
    badgeClass: 'border-sky-400/40 bg-sky-950/50 text-sky-200',
    Icon: Handshake,
  },
  allied: {
    labelFa: 'متحد',
    badgeClass: 'border-emerald-400/45 bg-emerald-950/55 text-emerald-200',
    Icon: Crown,
  },
};

interface TreatyMeta {
  type: TreatyType;
  labelFa: string;
  Icon: LucideIcon;
}

const TREATY_OPTIONS: readonly TreatyMeta[] = [
  {
    type: 'non_aggression',
    labelFa: 'عدم تعرض',
    Icon: Shield,
  },
  {
    type: 'trade_pact',
    labelFa: 'پیمان تجارت',
    Icon: Coins,
  },
  {
    type: 'research_sharing',
    labelFa: 'تبادل پژوهش',
    Icon: FlaskConical,
  },
  {
    type: 'mutual_defense',
    labelFa: 'دفاع مشترک',
    Icon: ShieldCheck,
  },
] as const;

function toSafeNumber(value: number, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function formatNumberFa(value: number): string {
  const safe = toSafeNumber(value, 0);
  return Math.round(safe).toLocaleString('fa-IR');
}

function formatSignedNumberFa(value: number): string {
  const rounded = Math.round(toSafeNumber(value, 0));
  const absFormatted = Math.abs(rounded).toLocaleString('fa-IR');
  if (rounded > 0) return `+${absFormatted}`;
  if (rounded < 0) return `-${absFormatted}`;
  return '۰';
}

function getRelationColorClass(relation: number, atWar: boolean): {
  textClass: string;
  barClass: string;
} {
  if (atWar || relation <= -40) {
    return { textClass: 'text-rose-300', barClass: 'bg-rose-500' };
  }
  if (relation < 0) {
    return { textClass: 'text-orange-300', barClass: 'bg-orange-400' };
  }
  if (relation < 25) {
    return { textClass: 'text-slate-200', barClass: 'bg-slate-400' };
  }
  if (relation < 70) {
    return { textClass: 'text-sky-300', barClass: 'bg-sky-400' };
  }
  return { textClass: 'text-emerald-300', barClass: 'bg-emerald-400' };
}

function getTrustColorClass(trust: number): {
  textClass: string;
  barClass: string;
} {
  if (trust < 25) {
    return { textClass: 'text-rose-300', barClass: 'bg-rose-400' };
  }
  if (trust < 55) {
    return { textClass: 'text-amber-300', barClass: 'bg-amber-400' };
  }
  return { textClass: 'text-emerald-300', barClass: 'bg-emerald-400' };
}

export const DiplomacyPanel: React.FC<DiplomacyPanelProps> = ({
  factions,
  resources,
  onSendGift,
  onProposeTreaty,
  onRevokeTreaty,
  onDeclareWar,
  onProposePeace,
}) => {
  const safeFactions = useMemo(
    () => (Array.isArray(factions) ? factions : []),
    [factions],
  );

  const availableGold = Math.max(0, Math.floor(toSafeNumber(resources?.gold, 0)));

  const summary = useMemo(() => {
    const tickPreview = advanceDiplomacyTick(safeFactions);
    let alliesCount = 0;
    let warsCount = 0;

    for (const faction of safeFactions) {
      const effectiveStance = deriveStanceFromRelation(
        faction.relation,
        faction.atWar,
      );
      if (faction.atWar || effectiveStance === 'war') {
        warsCount += 1;
      } else if (effectiveStance === 'allied') {
        alliesCount += 1;
      }
    }

    return {
      totalCount: safeFactions.length,
      alliesCount,
      warsCount,
      tradeGoldBonus: tickPreview.tradeGoldBonus,
      researchBonus: tickPreview.researchBonus,
    };
  }, [safeFactions]);

  return (
    <section
      dir="rtl"
      aria-label="پنل دیپلماسی و روابط بین‌سیاره‌ای"
      className="w-full max-w-6xl mx-auto space-y-4 text-slate-100"
    >
      {/* Diplomatic Summary Bar */}
      <header className="rounded-2xl border border-amber-400/30 bg-slate-950/85 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-amber-100 tracking-wide">
              دیپلماسی و جناح‌های کهکشانی
            </h2>
            <p className="text-xs text-slate-400 tabular-nums mt-0.5">
              <span>{formatNumberFa(summary.totalCount)} جناح شناخته‌شده</span>
              <span aria-hidden="true"> · </span>
              <span className="text-emerald-300">
                {formatNumberFa(summary.alliesCount)} متحد فعال
              </span>
              <span aria-hidden="true"> · </span>
              <span
                className={
                  summary.warsCount > 0 ? 'text-rose-300' : 'text-slate-400'
                }
              >
                {formatNumberFa(summary.warsCount)} جنگ فعال
              </span>
            </p>
          </div>

          <div className="flex items-center gap-1.5 text-xs sm:text-sm tabular-nums text-amber-200 shrink-0">
            <Coins className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="text-slate-400 text-xs">طلای خزانه:</span>
            <span className="font-bold text-amber-100">
              {formatNumberFa(availableGold)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-white/10 text-xs tabular-nums">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>جناح‌ها</span>
            </span>
            <span className="font-bold text-white">
              {formatNumberFa(summary.totalCount)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <Crown className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>متحدان / جنگ‌ها</span>
            </span>
            <span className="font-bold" dir="ltr">
              <span className="text-emerald-300">
                {formatNumberFa(summary.alliesCount)}
              </span>
              <span className="text-slate-600"> / </span>
              <span
                className={
                  summary.warsCount > 0 ? 'text-rose-300' : 'text-slate-400'
                }
              >
                {formatNumberFa(summary.warsCount)}
              </span>
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <Coins className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>پاداش تجارت سالانه</span>
            </span>
            <span
              className={`font-bold ${
                summary.tradeGoldBonus > 0 ? 'text-amber-300' : 'text-slate-500'
              }`}
              dir="ltr"
            >
              {formatSignedNumberFa(summary.tradeGoldBonus)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <FlaskConical
                className="w-3.5 h-3.5 text-sky-300 shrink-0"
                aria-hidden="true"
              />
              <span>پاداش پژوهش سالانه</span>
            </span>
            <span
              className={`font-bold ${
                summary.researchBonus > 0 ? 'text-sky-300' : 'text-slate-500'
              }`}
              dir="ltr"
            >
              {formatSignedNumberFa(summary.researchBonus)}
            </span>
          </div>
        </div>
      </header>

      {/* Empty State or Faction Cards */}
      {safeFactions.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-slate-950/75 px-5 py-10 text-center space-y-2.5">
          <Globe2
            className="w-9 h-9 text-slate-500 mx-auto"
            aria-hidden="true"
          />
          <h3 className="text-sm sm:text-base font-bold text-slate-200">
            هنوز با هیچ جناح بیگانه‌ای تماس برقرار نشده است
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
            پس از اکتشاف منظومه‌های همسایه و برقراری نخستین ارتباط میان‌ستاره‌ای، ارسال هدیه، امضای پیمان‌های تجاری و پژوهشی و مدیریت جنگ یا صلح در این بخش فعال خواهد شد.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {safeFactions.map((faction) => {
            const relation = Math.round(
              clamp(
                toSafeNumber(faction.relation, 0),
                DIPLOMACY_ENGINE_CONFIG.minRelation,
                DIPLOMACY_ENGINE_CONFIG.maxRelation,
              ),
            );
            const trust = Math.round(
              clamp(
                toSafeNumber(faction.trust, 0),
                DIPLOMACY_ENGINE_CONFIG.minTrust,
                DIPLOMACY_ENGINE_CONFIG.maxTrust,
              ),
            );
            const isAtWar = Boolean(faction.atWar);
            const stance = deriveStanceFromRelation(relation, isAtWar);
            const stanceMeta = STANCE_META[stance];
            const StanceIcon = stanceMeta.Icon;

            const archetypeMeta =
              ARCHETYPE_META[faction.archetype] ?? ARCHETYPE_META.traders;

            const relationColors = getRelationColorClass(relation, isAtWar);
            const trustColors = getTrustColorClass(trust);

            // Relation bar spans [-100, +100] anchored at center (50%)
            const halfWidthPct = Math.abs(relation) / 2;
            const barLeftPct = relation >= 0 ? 50 : 50 - halfWidthPct;

            const activeTreaties = new Set<TreatyType>(
              Array.isArray(faction.treaties)
                ? faction.treaties.filter((t): t is TreatyType =>
                    (VALID_TREATY_TYPES as readonly string[]).includes(t),
                  )
                : [],
            );

            const canAffordGift = availableGold >= QUICK_GIFT_GOLD;
            const giftPreview = !isAtWar
              ? sendDiplomaticGift(faction, { gold: QUICK_GIFT_GOLD })
              : null;

            const peaceTribute = isAtWar ? calculatePeaceTribute(faction) : 0;
            const canAffordPeace = availableGold >= peaceTribute;

            return (
              <article
                key={faction.id}
                aria-label={`جناح ${faction.nameFa}`}
                className={`rounded-2xl border bg-slate-950/85 p-4 flex flex-col justify-between gap-4 ${
                  isAtWar
                    ? 'border-rose-500/40'
                    : stance === 'allied'
                      ? 'border-emerald-400/35'
                      : 'border-white/15'
                }`}
              >
                {/* Top Info: Name, Archetype, Tech, Military, Stance */}
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-white truncate">
                          {faction.nameFa}
                        </h3>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap shrink-0 ${archetypeMeta.badgeClass}`}
                        >
                          {archetypeMeta.labelFa}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400 tabular-nums">
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <Cpu className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                          <span>سطح فناوری {formatNumberFa(faction.techTier)}</span>
                        </span>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <Swords
                            className="w-3.5 h-3.5 text-amber-300 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            قدرت نظامی {formatNumberFa(faction.militaryPower)}
                          </span>
                        </span>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 ${stanceMeta.badgeClass}`}
                    >
                      <StanceIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{stanceMeta.labelFa}</span>
                    </span>
                  </div>

                  {/* Relation (-100 to +100) & Trust (0 to 100) Indicators */}
                  <div className="space-y-2.5 pt-2.5 border-t border-white/10">
                    {/* Relation Meter */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="text-slate-400">روابط دیپلماتیک</span>
                        <span
                          className={`font-bold ${relationColors.textClass}`}
                          dir="ltr"
                        >
                          {formatSignedNumberFa(relation)} / ۱۰۰
                        </span>
                      </div>
                      <div
                        dir="ltr"
                        role="progressbar"
                        aria-label={`روابط با ${faction.nameFa}`}
                        aria-valuemin={DIPLOMACY_ENGINE_CONFIG.minRelation}
                        aria-valuemax={DIPLOMACY_ENGINE_CONFIG.maxRelation}
                        aria-valuenow={relation}
                        className="relative h-2 w-full rounded-full bg-slate-800 overflow-hidden"
                      >
                        <div
                          aria-hidden="true"
                          className="absolute top-0 bottom-0 left-1/2 w-px bg-slate-500/70 z-10"
                        />
                        {halfWidthPct > 0 && (
                          <div
                            className={`absolute top-0 bottom-0 rounded-full ${relationColors.barClass}`}
                            style={{
                              left: `${barLeftPct}%`,
                              width: `${halfWidthPct}%`,
                            }}
                          />
                        )}
                      </div>
                    </div>

                    {/* Trust Meter */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="text-slate-400">سطح اعتماد</span>
                        <span className={`font-bold ${trustColors.textClass}`}>
                          {formatNumberFa(trust)}٪
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`اعتماد ${faction.nameFa}`}
                        aria-valuemin={DIPLOMACY_ENGINE_CONFIG.minTrust}
                        aria-valuemax={DIPLOMACY_ENGINE_CONFIG.maxTrust}
                        aria-valuenow={trust}
                        className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden"
                      >
                        <div
                          className={`h-full rounded-full ${trustColors.barClass}`}
                          style={{ width: `${trust}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action Section */}
                <div className="space-y-2.5 pt-3 border-t border-white/10">
                  {isAtWar ? (
                    <div className="space-y-2.5">
                      <p className="text-xs text-rose-200/90 leading-relaxed">
                        در وضعیت جنگ تمام پیمان‌ها لغو شده‌اند. برای پایان مخاصمه می‌توانید با پرداخت غرامت، پیشنهاد صلح ارسال کنید.
                      </p>

                      <button
                        type="button"
                        onClick={() => onProposePeace(faction.id, peaceTribute)}
                        disabled={!canAffordPeace}
                        aria-label={`پیشنهاد صلح به ${faction.nameFa} با پرداخت ${formatNumberFa(peaceTribute)} طلا`}
                        className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 active:scale-[0.99] text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                      >
                        <Handshake className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>پیشنهاد صلح</span>
                        <span className="text-xs font-semibold opacity-85 tabular-nums">
                          ({formatNumberFa(peaceTribute)} طلا)
                        </span>
                      </button>

                      {!canAffordPeace && (
                        <p className="text-[11px] text-slate-400 text-center tabular-nums">
                          کمبود طلا برای آتش‌بس:{' '}
                          <span className="text-amber-300 font-semibold">
                            {formatNumberFa(peaceTribute - availableGold)} طلا
                          </span>
                        </p>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Quick Gift + Declare War Row */}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onSendGift(faction.id, { gold: QUICK_GIFT_GOLD })
                          }
                          disabled={!canAffordGift}
                          title={
                            giftPreview?.success
                              ? `ارسال ${formatNumberFa(QUICK_GIFT_GOLD)} طلا (بهبود تقریبی رابطه: ${formatSignedNumberFa(giftPreview.relationDelta)})`
                              : `نیازمند ${formatNumberFa(QUICK_GIFT_GOLD)} طلا`
                          }
                          aria-label={`ارسال هدیه دیپلماتیک به ${faction.nameFa} به ارزش ${formatNumberFa(QUICK_GIFT_GOLD)} طلا`}
                          className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                        >
                          <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>ارسال هدیه دیپلماتیک</span>
                          <span className="text-xs font-semibold opacity-85 tabular-nums">
                            ({formatNumberFa(QUICK_GIFT_GOLD)} طلا)
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeclareWar(faction.id)}
                          aria-label={`اعلان جنگ علیه ${faction.nameFa}`}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-rose-500/40 bg-rose-950/35 hover:bg-rose-900/55 hover:border-rose-400/70 text-rose-200 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/80"
                        >
                          <Swords className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>اعلان جنگ</span>
                        </button>
                      </div>

                      {/* 4 Compact Treaty Toggles */}
                      <div
                        role="group"
                        aria-label={`پیمان‌ها با ${faction.nameFa}`}
                        className="grid grid-cols-2 gap-2"
                      >
                        {TREATY_OPTIONS.map(({ type, labelFa, Icon }) => {
                          const isActive = activeTreaties.has(type);
                          const req = TREATY_REQUIREMENTS[type];
                          const meetsThresholds =
                            relation >= req.minRelation && trust >= req.minTrust;

                          return (
                            <button
                              key={type}
                              type="button"
                              aria-pressed={isActive}
                              onClick={() =>
                                isActive
                                  ? onRevokeTreaty(faction.id, type)
                                  : onProposeTreaty(faction.id, type)
                              }
                              title={
                                isActive
                                  ? `لغو ${req.labelFa} (کاهش رابطه ${formatNumberFa(req.revokeRelationPenalty)})`
                                  : meetsThresholds
                                    ? `پیشنهاد ${req.labelFa}`
                                    : `نیازمند حداقل رابطه ${formatNumberFa(req.minRelation)} و اعتماد ${formatNumberFa(req.minTrust)}`
                              }
                              className={`min-h-[46px] px-3 py-2 rounded-xl border text-right transition-colors flex flex-col justify-center gap-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 ${
                                isActive
                                  ? 'border-emerald-400/55 bg-emerald-950/45 hover:bg-emerald-950/70 text-emerald-100'
                                  : meetsThresholds
                                    ? 'border-white/15 bg-slate-900/90 hover:bg-slate-800 hover:border-amber-400/60 text-slate-100'
                                    : 'border-white/10 bg-slate-900/45 hover:bg-slate-900/75 text-slate-400'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5 w-full">
                                <span className="inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap truncate">
                                  <Icon
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      isActive
                                        ? 'text-emerald-300'
                                        : meetsThresholds
                                          ? 'text-amber-300'
                                          : 'text-slate-500'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{labelFa}</span>
                                </span>

                                {isActive ? (
                                  <Check
                                    className="w-3.5 h-3.5 text-emerald-300 shrink-0"
                                    aria-hidden="true"
                                  />
                                ) : !meetsThresholds ? (
                                  <Lock
                                    className="w-3 h-3 text-slate-500 shrink-0"
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </div>

                              <span
                                className={`text-[11px] tabular-nums truncate w-full ${
                                  isActive
                                    ? 'text-emerald-300/90'
                                    : meetsThresholds
                                      ? 'text-slate-300'
                                      : 'text-slate-500'
                                }`}
                              >
                                {isActive
                                  ? 'فعال · برای لغو کلیک کنید'
                                  : meetsThresholds
                                    ? 'آماده امضا'
                                    : `رابطه ${formatNumberFa(req.minRelation)}+ · اعتماد ${formatNumberFa(req.minTrust)}+`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default DiplomacyPanel;
