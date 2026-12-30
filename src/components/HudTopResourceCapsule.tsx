import React from 'react';
import { ContextTooltip } from './ContextTooltip';
import { HeroAvatar, type HeroClassKey, type HeroGender } from './HeroAvatar';
import type { CosmicTimeSpeedMultiplier } from '../utils/cosmicTimePacingEngine';
import type {
  EconomyHealthStatus,
  EconomyHealthSummary,
  EconomyResourceRates,
} from '../utils/economyEngine';
import { GAME_DAYS_PER_REAL_DAY } from '../utils/gameCalendarTimeEngine';
import {
  formatLocalizedNumber,
  pickLocalizedText,
  t,
  type AppLanguage,
} from '../utils/i18nEngine';
import {
  formatCompactResourceValue,
  formatResourceRateFa,
  type HudResourceSummaryItem,
} from '../utils/hudAntiOverlapLayoutEngine';
import { getLevelUpRewards } from '../data/playerLevel';
import { BATTLE_ENERGY_CONFIG, getBattleEnergyCost } from '../utils/rpgProgression';

export interface HudTopResourceTelemetry {
  readonly gold: number;
  readonly diamonds: number;
  readonly battleEnergy: number;
  readonly planetEnergy?: number;
  readonly planetEnergyCap?: number;
  readonly population?: number;
  readonly populationCap?: number;
  readonly power?: number;
  readonly powerCap?: number;
  readonly wisdom?: number;
  readonly wisdomCap?: number;
  readonly soldiers?: number;
  readonly soulEssence?: number;
  readonly cosmeticCrystals?: number;
  readonly level: number;
  readonly currentXp: number;
  readonly requiredXp: number;
  readonly progressPercent: number;
  readonly economyHealth: EconomyHealthSummary;
  readonly economyRates: EconomyResourceRates;
  readonly season: string;
  readonly seasonNameFa: string;
  readonly dayOfSeason: number;
  readonly planetYear: number;
  readonly seasonalSummaryFa: string;
}

export interface HudTopResourceCapsuleProps {
  readonly telemetry: HudTopResourceTelemetry;
  readonly primaryStrip?: ReadonlyArray<HudResourceSummaryItem>;
  readonly showCompactStatusChips?: boolean;
  readonly effectiveIsDaytime: boolean;
  readonly speedMultiplier: CosmicTimeSpeedMultiplier;
  readonly appLanguage: AppLanguage;
  readonly planetName: string;
  readonly heroGender: HeroGender;
  readonly heroClass: HeroClassKey;
  readonly seedPrimaryColor: string;
  readonly seedAccentColor: string;
  readonly raceVisualLabelFa: string;
  readonly raceVisualPrimaryHex: string;
  readonly cosmeticHudAccentStyle?: React.CSSProperties;
  readonly onOpenStoreHub: () => void;
  readonly onToggleDayNight: () => void;
  readonly onCycleTimeSpeed: () => void;
  readonly onOpenPlanetModal: () => void;
  /** When true, renders strictly a slim single-row strip with Gold, Energy, and Level (Lv). */
  readonly minimalVitalMode?: boolean;
}

const ECONOMY_HEALTH_BADGE_UI: Record<EconomyHealthStatus, { dot: string; text: string }> = {
  booming: {
    dot: 'bg-emerald-400',
    text: 'text-emerald-300',
  },
  stable: {
    dot: 'bg-sky-400',
    text: 'text-sky-300',
  },
  strained: {
    dot: 'bg-amber-400',
    text: 'text-amber-300',
  },
  crisis: {
    dot: 'bg-rose-400 animate-pulse',
    text: 'text-rose-300',
  },
};

function formatSignedEconomyRateFa(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(safe);
  const formatted = Math.abs(rounded).toLocaleString('fa-IR');
  if (rounded > 0) return `+${formatted}`;
  if (rounded < 0) return `-${formatted}`;
  return '۰';
}

const HudTopResourceCapsuleComponent: React.FC<HudTopResourceCapsuleProps> = ({
  telemetry,
  primaryStrip,
  showCompactStatusChips = false,
  effectiveIsDaytime,
  speedMultiplier,
  appLanguage,
  planetName,
  heroGender,
  heroClass,
  seedPrimaryColor,
  seedAccentColor,
  raceVisualLabelFa,
  raceVisualPrimaryHex,
  cosmeticHudAccentStyle,
  onOpenStoreHub,
  onToggleDayNight,
  onCycleTimeSpeed,
  onOpenPlanetModal,
  minimalVitalMode = false,
}) => {
  const {
    gold,
    diamonds,
    battleEnergy,
    level,
    currentXp,
    requiredXp,
    progressPercent,
    economyHealth,
    economyRates,
    season,
    seasonNameFa,
    dayOfSeason,
    planetYear,
    seasonalSummaryFa,
  } = telemetry;

  const nextLevelRewards = getLevelUpRewards(level + 1);
  const visibleIds = primaryStrip ? new Set(primaryStrip.map((item) => item.id)) : null;
  const showGold = visibleIds ? visibleIds.has('gold') : true;
  const showDiamonds = visibleIds ? visibleIds.has('diamonds') : true;
  const showBattleEnergy = visibleIds ? visibleIds.has('battle_energy') : true;
  const extraPrimaryItems = primaryStrip
    ? primaryStrip.filter(
        (item) => item.id !== 'gold' && item.id !== 'diamonds' && item.id !== 'battle_energy',
      )
    : [];

  if (minimalVitalMode) {
    return (
      <div
        style={cosmeticHudAccentStyle}
        className="pointer-events-auto min-w-0 max-w-full h-[40px] sm:h-[42px] px-2 sm:px-3 rounded-2xl bg-[#070d1c]/95 border border-white/15 shadow-lg sm:backdrop-blur-md flex flex-nowrap items-center justify-center gap-x-2 sm:gap-x-3 overflow-hidden transition-colors duration-300"
      >
        <div
          aria-label={t('res_gold', appLanguage)}
          className={`inline-flex items-center gap-1 text-[11px] sm:text-xs font-extrabold tabular-nums whitespace-nowrap shrink-0 ${
            gold < 100 ? 'text-rose-300' : 'text-amber-200'
          }`}
        >
          <span aria-hidden="true">🪙</span>
          <span dir="ltr">{formatCompactResourceValue(gold)}</span>
        </div>

        <span aria-hidden="true" className="text-white/20 text-xs shrink-0">
          ·
        </span>

        <div
          aria-label={appLanguage === 'en' ? 'Battle Energy' : 'انرژی نبرد'}
          title={appLanguage === 'en' ? 'Battle Energy' : 'انرژی نبرد'}
          className={`inline-flex items-center gap-1 text-[11px] sm:text-xs font-extrabold tabular-nums whitespace-nowrap shrink-0 ${
            battleEnergy <= BATTLE_ENERGY_CONFIG.lowEnergyThreshold
              ? 'text-rose-300'
              : 'text-amber-200'
          }`}
        >
          <span aria-hidden="true">⚡</span>
          <span dir="ltr">
            {formatCompactResourceValue(battleEnergy)}/{BATTLE_ENERGY_CONFIG.maxEnergy}
          </span>
        </div>

        <span aria-hidden="true" className="text-white/20 text-xs shrink-0">
          ·
        </span>

        <div
          aria-label={t('level_label', appLanguage, {
            level: formatLocalizedNumber(level, appLanguage),
          })}
          className="inline-flex items-center gap-1 shrink-0"
        >
          <span
            dir="ltr"
            className="text-[11px] sm:text-xs font-black text-amber-300 tabular-nums leading-none whitespace-nowrap"
          >
            Lv.{level}
          </span>
          <div
            role="progressbar"
            aria-label={t('level_label', appLanguage, {
              level: formatLocalizedNumber(level, appLanguage),
            })}
            aria-valuenow={Math.min(currentXp, requiredXp)}
            aria-valuemin={0}
            aria-valuemax={requiredXp}
            className="hidden sm:block h-1.5 w-10 rounded-full bg-slate-900 border border-white/10 overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-400 to-amber-400 transition-[width] duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={cosmeticHudAccentStyle}
      className="pointer-events-auto flex-1 sm:flex-initial min-w-0 max-w-full min-h-[44px] md:min-h-[40px] md:h-[40px] px-2.5 sm:px-3 py-1 md:py-0.5 rounded-2xl bg-[#070d1c]/92 border border-white/15 shadow-lg backdrop-blur-md flex flex-wrap md:flex-nowrap md:overflow-x-auto no-scrollbar items-center gap-x-2 md:gap-x-1.5 gap-y-1 transition-colors duration-300"
    >
      {showGold && (
        <ContextTooltip
          title={t('res_gold', appLanguage)}
          costText={`${t('res_gold', appLanguage)}: 🪙 ${formatLocalizedNumber(gold, appLanguage)}`}
          benefitText="برای ساخت خانه، سربازخانه، آزمایشگاه، نانوایی و مزرعه (تولید غذا و انرژی سیاره) مصرف می‌شود."
          detailText={`تراز خالص سالانه: ${formatSignedEconomyRateFa(economyRates.netRate.gold)} ${t('res_gold', appLanguage)}/${t('hud_year', appLanguage)}`}
          placement="bottom"
          align="start"
        >
          <div
            tabIndex={0}
            aria-label={t('res_gold', appLanguage)}
            className={`inline-flex items-center gap-1 text-[11px] sm:text-xs font-extrabold tabular-nums whitespace-nowrap shrink-0 cursor-help ${
              gold < 100 ? 'text-rose-300' : 'text-amber-200'
            }`}
          >
            <span aria-hidden="true">🪙</span>
            <span dir="ltr">{formatCompactResourceValue(gold)}</span>
          </div>
        </ContextTooltip>
      )}

      {showGold && showDiamonds && (
        <span aria-hidden="true" className="text-white/20 text-xs shrink-0">
          ·
        </span>
      )}

      {showDiamonds && (
        <div className="inline-flex items-center gap-1 shrink-0">
          <ContextTooltip
            title="الماس کهکشانی (Diamonds)"
            costText={`موجودی: 💎 ${formatLocalizedNumber(diamonds, appLanguage)}`}
            benefitText="ارز ویژه برای ارتقای سریع قهرمانان، کارگاه و ساخت سفینه کهکشانی."
            placement="bottom"
            align="start"
          >
            <div
              tabIndex={0}
              className={`inline-flex items-center gap-1 text-[11px] sm:text-xs font-extrabold tabular-nums whitespace-nowrap shrink-0 cursor-help ${
                diamonds < 10 ? 'text-rose-300' : 'text-cyan-200'
              }`}
            >
              <span aria-hidden="true">💎</span>
              <span dir="ltr">{formatCompactResourceValue(diamonds)}</span>
            </div>
          </ContextTooltip>
          <button
            type="button"
            onClick={onOpenStoreHub}
            aria-label={pickLocalizedText(
              'خرید الماس از فروشگاه کیهانی',
              'Buy Diamonds in Cosmic Shop',
              appLanguage,
            )}
            title={pickLocalizedText('خرید الماس', 'Buy Diamonds', appLanguage)}
            className="inline-flex items-center justify-center w-6 h-6 sm:w-5 sm:h-5 rounded-full border border-cyan-400/50 bg-cyan-500/20 hover:bg-cyan-400/35 text-cyan-200 text-xs font-black leading-none transition active:scale-95 cursor-pointer shrink-0"
          >
            +
          </button>
        </div>
      )}

      {showBattleEnergy && (showGold || showDiamonds) && (
        <span aria-hidden="true" className="text-white/20 text-xs shrink-0">
          ·
        </span>
      )}

      {showBattleEnergy && (
        <div className="inline-flex items-center gap-1 shrink-0">
          <ContextTooltip
            title={appLanguage === 'en' ? 'Battle Energy' : 'انرژی نبرد'}
            costText={`${formatLocalizedNumber(battleEnergy, appLanguage)} / ${formatLocalizedNumber(BATTLE_ENERGY_CONFIG.maxEnergy, appLanguage)}`}
            benefitText={`برای ورود به میدان نبرد سه‌بعدی مصرف می‌شود (${formatLocalizedNumber(getBattleEnergyCost('arena'), appLanguage)} انرژی نبرد).`}
            detailText={`شارژ خودکار: ${formatLocalizedNumber(BATTLE_ENERGY_CONFIG.regenAmountPerInterval, appLanguage)} / ${formatLocalizedNumber(BATTLE_ENERGY_CONFIG.regenIntervalMinutes, appLanguage)}m`}
            placement="bottom"
            align="start"
          >
            <div
              tabIndex={0}
              aria-label={appLanguage === 'en' ? 'Battle Energy' : 'انرژی نبرد'}
              className={`inline-flex items-center gap-1 text-[11px] sm:text-xs font-extrabold tabular-nums whitespace-nowrap shrink-0 cursor-help ${
                battleEnergy <= BATTLE_ENERGY_CONFIG.lowEnergyThreshold
                  ? 'text-rose-300'
                  : 'text-amber-200'
              }`}
            >
              <span aria-hidden="true">⚡</span>
              <span dir="ltr">
                {formatCompactResourceValue(battleEnergy)}/{BATTLE_ENERGY_CONFIG.maxEnergy}
              </span>
            </div>
          </ContextTooltip>
          <button
            type="button"
            onClick={onOpenStoreHub}
            aria-label={pickLocalizedText(
              'شارژ انرژی از فروشگاه کیهانی',
              'Refill Energy in Cosmic Shop',
              appLanguage,
            )}
            title={pickLocalizedText(
              'شارژ انرژی (تبلیغ جایزه‌دار)',
              'Refill Energy (Rewarded Ad)',
              appLanguage,
            )}
            className="inline-flex items-center justify-center w-6 h-6 sm:w-5 sm:h-5 rounded-full border border-amber-400/50 bg-amber-500/20 hover:bg-amber-400/35 text-amber-200 text-xs font-black leading-none transition active:scale-95 cursor-pointer shrink-0"
          >
            +
          </button>
        </div>
      )}

      {extraPrimaryItems.map((item) => (
        <React.Fragment key={item.id}>
          <span aria-hidden="true" className="text-white/20 text-xs shrink-0">
            ·
          </span>
          <ContextTooltip
            title={item.labelFa}
            costText={
              typeof item.capacity === 'number' && Number.isFinite(item.capacity) && item.capacity > 0
                ? `${formatLocalizedNumber(Math.round(item.amount), appLanguage)} / ${formatLocalizedNumber(Math.round(item.capacity), appLanguage)}`
                : formatLocalizedNumber(Math.round(item.amount), appLanguage)
            }
            benefitText={`نرخ تولید چرخه‌ای: ${formatResourceRateFa(item.ratePerCycle)}`}
            placement="bottom"
            align="start"
          >
            <div
              tabIndex={0}
              aria-label={item.labelFa}
              className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-extrabold tabular-nums whitespace-nowrap shrink-0 text-sky-200 cursor-help"
            >
              {item.icon && <span aria-hidden="true">{item.icon}</span>}
              <span dir="ltr">{formatCompactResourceValue(item.amount)}</span>
            </div>
          </ContextTooltip>
        </React.Fragment>
      ))}

      <span aria-hidden="true" className="hidden sm:inline text-white/20 text-xs shrink-0">
        ·
      </span>

      <ContextTooltip
        title={t('level_label', appLanguage, {
          level: formatLocalizedNumber(level, appLanguage),
        })}
        costText={`${formatLocalizedNumber(currentXp, appLanguage)} / ${formatLocalizedNumber(requiredXp, appLanguage)} XP`}
        benefitText="با کشیدن کارت، ساخت ساختمان و پیروزی در نبرد سطح شما افزایش می‌یابد."
        detailText={`جایزه سطح بعدی: +${formatLocalizedNumber(nextLevelRewards.gold, appLanguage)}🪙 / +${formatLocalizedNumber(nextLevelRewards.diamonds, appLanguage)}💎`}
        placement="bottom"
        align="end"
      >
        <div tabIndex={0} className="inline-flex items-center gap-1.5 cursor-help shrink-0">
          {!showCompactStatusChips && (
            <div className="w-6 h-6 rounded-full overflow-hidden border border-amber-400/70 bg-[#120924] shrink-0 hidden md:block">
              <HeroAvatar
                gender={heroGender}
                heroClass={heroClass}
                raceColor={seedPrimaryColor}
                accentColor={seedAccentColor}
                className="w-full h-full"
                title={`آواتار فرمانده ${planetName}`}
              />
            </div>
          )}
          <div className="flex flex-col gap-0.5 min-w-[40px]">
            <span
              dir="ltr"
              className="text-[11px] font-black text-amber-300 tabular-nums leading-none whitespace-nowrap"
            >
              Lv.{level}
            </span>
            <div
              role="progressbar"
              aria-label={t('level_label', appLanguage, {
                level: formatLocalizedNumber(level, appLanguage),
              })}
              aria-valuenow={Math.min(currentXp, requiredXp)}
              aria-valuemin={0}
              aria-valuemax={requiredXp}
              className="h-1.5 w-10 sm:w-12 rounded-full bg-slate-900 border border-white/10 overflow-hidden"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-400 to-amber-400 transition-[width] duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </ContextTooltip>

      {!showCompactStatusChips && (
        <>
          <span aria-hidden="true" className="hidden md:inline text-white/20 text-xs shrink-0">
            ·
          </span>

          <button
            type="button"
            onClick={onToggleDayNight}
            title={pickLocalizedText(
              `تقویم کیهانی (۱ روز واقعی = ${formatLocalizedNumber(GAME_DAYS_PER_REAL_DAY, appLanguage)} روز بازی) · ${seasonalSummaryFa} · کلیک برای پیش‌نمایش روز/شب`,
              `Cosmic Calendar (1 real day = ${GAME_DAYS_PER_REAL_DAY} game days) · Click to toggle Day/Night preview`,
              appLanguage,
            )}
            className="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg hover:bg-white/10 text-[11px] font-extrabold text-slate-200 tabular-nums whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <span aria-hidden="true">{effectiveIsDaytime ? '☀️' : '🌙'}</span>
            <span className="hidden xl:inline">
              {appLanguage === 'en'
                ? `${season} • Day ${formatLocalizedNumber(dayOfSeason, appLanguage)} • ${t('year_label', appLanguage, { year: formatLocalizedNumber(planetYear, appLanguage) })}`
                : `${seasonNameFa} • روز ${formatLocalizedNumber(dayOfSeason, appLanguage)} • ${t('year_label', appLanguage, { year: formatLocalizedNumber(planetYear, appLanguage) })}`}
            </span>
          </button>
        </>
      )}

      <button
        type="button"
        onClick={onCycleTimeSpeed}
        title={pickLocalizedText(
          `سرعت گذر زمان کیهانی: ${
            speedMultiplier === 5 ? '۵x' : speedMultiplier === 2 ? '۲x' : '۱x'
          } (کلیک برای تغییر چرخه ۱x ← ۲x ← ۵x)`,
          `Cosmic Time Speed: ${speedMultiplier}x (Click to cycle 1x -> 2x -> 5x)`,
          appLanguage,
        )}
        aria-label={pickLocalizedText(
          `سرعت زمان کیهانی: ${
            speedMultiplier === 5 ? '۵x' : speedMultiplier === 2 ? '۲x' : '۱x'
          }`,
          `Cosmic Time Speed: ${speedMultiplier}x`,
          appLanguage,
        )}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums whitespace-nowrap shrink-0 cursor-pointer transition-all border ${
          speedMultiplier === 5
            ? 'bg-amber-500/25 border-amber-400/70 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.45)]'
            : speedMultiplier === 2
              ? 'bg-cyan-500/25 border-cyan-400/70 text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.4)]'
              : 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200 hover:bg-indigo-500/30 shadow-[0_0_8px_rgba(99,102,241,0.25)]'
        }`}
      >
        <span>
          {appLanguage === 'en'
            ? `⏱️ ${speedMultiplier}x`
            : `⏱️ ${speedMultiplier === 5 ? '۵x' : speedMultiplier === 2 ? '۲x' : '۱x'}`}
        </span>
      </button>

      <ContextTooltip
        title={economyHealth.labelFa}
        costText={`بهره‌وری زنجیره: ${formatLocalizedNumber(economyHealth.overallEfficiencyPercent, appLanguage)}%`}
        benefitText={economyHealth.descriptionFa}
        detailText={`${t('res_energy', appLanguage)}: ${formatSignedEconomyRateFa(economyRates.netRate.energy)} | ${t('res_population', appLanguage)}: ${formatSignedEconomyRateFa(economyRates.netRate.population)} | ${t('res_gold', appLanguage)}: ${formatSignedEconomyRateFa(economyRates.netRate.gold)}`}
        placement="bottom"
        align="end"
      >
        <button
          type="button"
          onClick={onOpenPlanetModal}
          aria-label={`${t('res_population', appLanguage)}: ${economyHealth.labelFa}`}
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-[10.5px] sm:text-[11px] font-extrabold tabular-nums whitespace-nowrap shrink-0 cursor-pointer hover:bg-white/10 transition-colors ${ECONOMY_HEALTH_BADGE_UI[economyHealth.status].text}`}
        >
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full shrink-0 ${ECONOMY_HEALTH_BADGE_UI[economyHealth.status].dot}`}
          />
          {!showCompactStatusChips && (
            <span className="hidden sm:inline">{economyHealth.shortLabelFa}</span>
          )}
        </button>
      </ContextTooltip>

      {!showCompactStatusChips && (
        <>
          <span aria-hidden="true" className="hidden xl:inline text-white/20 text-xs shrink-0">
            ·
          </span>

          <span
            dir="rtl"
            title={`الگوی ظاهری نژاد: ${raceVisualLabelFa}`}
            aria-label={`الگوی ظاهری نژاد ${raceVisualLabelFa}`}
            className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-lg bg-white/5 border border-white/10 text-[10.5px] sm:text-[11px] font-bold text-slate-100 whitespace-nowrap shrink-0 leading-none"
          >
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/30"
              style={{ backgroundColor: raceVisualPrimaryHex }}
            />
            <span className="hidden xl:inline max-w-[96px] truncate">{raceVisualLabelFa}</span>
          </span>
        </>
      )}
    </div>
  );
};

export const HudTopResourceCapsule = React.memo(HudTopResourceCapsuleComponent);
HudTopResourceCapsule.displayName = 'HudTopResourceCapsule';
