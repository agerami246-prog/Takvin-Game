/**
 * @file IranShahrHeroCardsView.tsx
 * @description Lazy-loaded collectible Mythic Hero Cards view («کارت قهرمانان اسطوره‌ای»)
 * for Iran-Shahr Planet. Displays all 6 mythic heroes with rarity double-frames,
 * IranShahrPortraitBadge connected to designer PNGs with bespoke Persian SVG heraldic
 * emblems as fallback, stats, special skills, unlock/upgrade, and active 3-hero squad deployment.
 * RTL Persian, mobile-first (360px–430px), >= 44px touch targets, zero heavy backdrop-filter.
 */

import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  CheckCircle2,
  Coins,
  Shield,
  Sparkles,
  Star,
  Swords,
  Users,
  Zap,
  Lock,
  Heart,
} from 'lucide-react';
import type { IranShahrSaveData } from '../utils/iranShahrSaveEngine';
import {
  MYTHIC_HERO_LIST,
  MYTHIC_HERO_MAX_DEPLOYED,
  MYTHIC_HERO_MAX_LEVEL,
  computeMythicHeroEffectiveStats,
  computeMythicHeroUpgradeCost,
  computeMythicHeroesSnapshotInto,
  createEmptyMythicHeroesSnapshot,
  type MythicHeroDefinition,
  type MythicHeroEmblemId,
  type MythicHeroId,
  type MythicHeroRarity,
  type MythicHeroesOperationalState,
} from '../utils/iranShahrMythicHeroesEngine';
import type { IranShahrExtendedPortraitId } from '../utils/iranShahrAssetLoaderEngine';
import { IranShahrPortraitBadge } from './IranShahrPortraitBadge';

export interface IranShahrHeroCardsViewProps {
  readonly saveData: IranShahrSaveData;
  readonly mythicOp: MythicHeroesOperationalState;
  readonly onUnlockHero: (heroId: MythicHeroId) => void;
  readonly onUpgradeHero: (heroId: MythicHeroId) => void;
  readonly onToggleDeployHero: (heroId: MythicHeroId) => void;
}

type RarityFilter = 'all' | MythicHeroRarity;

const RARITY_FILTER_TABS: readonly { readonly id: RarityFilter; readonly labelFa: string }[] = [
  { id: 'all', labelFa: 'همه اسطوره‌ها' },
  { id: 'mythic', labelFa: 'اسطوره‌ای' },
  { id: 'legendary', labelFa: 'کیهانی' },
  { id: 'epic', labelFa: 'حماسی' },
];

interface RarityVisualTheme {
  readonly outerFrame: string;
  readonly innerSurface: string;
  readonly portraitFrame: string;
  readonly headerText: string;
  readonly rarityText: string;
  readonly starColor: string;
  readonly divider: string;
  readonly skillBox: string;
  readonly emblemBackdrop: string;
}

const RARITY_THEMES: Readonly<Record<MythicHeroRarity, RarityVisualTheme>> = {
  mythic: {
    outerFrame:
      'bg-gradient-to-br from-amber-300 via-teal-400 to-amber-500 shadow-[0_8px_24px_rgba(245,158,11,0.22)]',
    innerSurface: 'bg-gradient-to-b from-[#0b1f2e] via-[#081525] to-[#050b18]',
    portraitFrame:
      'bg-gradient-to-br from-amber-200 via-teal-300 to-amber-500 p-[2.5px] shadow-[0_4px_16px_rgba(20,184,166,0.3)]',
    headerText: 'text-amber-200',
    rarityText: 'text-teal-200',
    starColor: 'text-amber-300 fill-amber-300',
    divider: 'bg-gradient-to-l from-transparent via-amber-400/50 to-transparent',
    skillBox: 'border-amber-400/30 bg-[#0d1c2b]',
    emblemBackdrop: 'from-amber-900/60 via-teal-950/90 to-[#060f1e]',
  },
  legendary: {
    outerFrame:
      'bg-gradient-to-br from-purple-300 via-amber-300 to-fuchsia-500 shadow-[0_8px_24px_rgba(168,85,247,0.24)]',
    innerSurface: 'bg-gradient-to-b from-[#1d1236] via-[#0f0c26] to-[#070614]',
    portraitFrame:
      'bg-gradient-to-br from-amber-200 via-purple-300 to-fuchsia-400 p-[2.5px] shadow-[0_4px_16px_rgba(192,132,252,0.32)]',
    headerText: 'text-amber-100',
    rarityText: 'text-purple-200',
    starColor: 'text-amber-200 fill-amber-200',
    divider: 'bg-gradient-to-l from-transparent via-purple-300/50 to-transparent',
    skillBox: 'border-purple-400/30 bg-[#17102c]',
    emblemBackdrop: 'from-purple-900/65 via-indigo-950/90 to-[#0a0616]',
  },
  epic: {
    outerFrame:
      'bg-gradient-to-br from-sky-200 via-blue-500 to-slate-300 shadow-[0_8px_22px_rgba(56,189,248,0.18)]',
    innerSurface: 'bg-gradient-to-b from-[#0b1b3a] via-[#08132b] to-[#050b18]',
    portraitFrame:
      'bg-gradient-to-br from-slate-200 via-sky-300 to-blue-500 p-[2.5px] shadow-[0_4px_14px_rgba(59,130,246,0.28)]',
    headerText: 'text-sky-100',
    rarityText: 'text-slate-200',
    starColor: 'text-sky-300 fill-sky-300',
    divider: 'bg-gradient-to-l from-transparent via-sky-300/45 to-transparent',
    skillBox: 'border-sky-400/25 bg-[#0b1830]',
    emblemBackdrop: 'from-blue-900/60 via-slate-900/90 to-[#050b18]',
  },
};

const KNOWN_EXTENDED_PORTRAITS = new Set<string>([
  'simurgh',
  'rostam',
  'cyrus',
  'ferdowsi',
  'saadi',
  'rumi',
  'hafez',
  'khajeh_nasir',
  'master_architect',
  'gundishapur_sage',
  'white_demon',
  'siavash',
  'zal',
  'kaveh',
  'arash',
]);

function resolveBadgePortraitId(hero: MythicHeroDefinition): IranShahrExtendedPortraitId {
  if (KNOWN_EXTENDED_PORTRAITS.has(hero.portraitId)) {
    return hero.portraitId as IranShahrExtendedPortraitId;
  }
  return 'master_architect';
}

const stopBubble = (e: React.SyntheticEvent<HTMLElement>): void => {
  e.stopPropagation();
};

const PersianHeroEmblemArt: React.FC<{
  readonly emblemId: MythicHeroEmblemId;
  readonly rarity: MythicHeroRarity;
}> = ({ emblemId, rarity }) => {
  const theme = RARITY_THEMES[rarity];
  const gold = '#fde68a';
  const accent = rarity === 'legendary' ? '#d8b4fe' : rarity === 'epic' ? '#7dd3fc' : '#2dd4bf';
  const deep = rarity === 'legendary' ? '#581c87' : rarity === 'epic' ? '#1e3a8a' : '#0f766e';

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center bg-gradient-to-b ${theme.emblemBackdrop}`}
    >
      <svg
        viewBox="0 0 120 96"
        className="h-full w-full"
        aria-hidden="true"
        role="presentation"
      >
        {/* Persian Shamsa backdrop ring */}
        <g transform="translate(60 48)">
          <circle r="36" fill={deep} fillOpacity="0.35" stroke={gold} strokeOpacity="0.4" strokeWidth="1" />
          <polygon
            points="0,-39 10,-16 34,-20 18,-2 34,20 10,16 0,39 -10,16 -34,20 -18,2 -34,-20 -10,-16"
            fill="none"
            stroke={accent}
            strokeOpacity="0.32"
            strokeWidth="1"
          />
          <circle r="27" fill="none" stroke={gold} strokeOpacity="0.28" strokeDasharray="3 3" strokeWidth="1" />
        </g>

        {emblemId === 'mace_helm' && (
          <g transform="translate(60 50)">
            {/* Plumed hero helmet + ox-head mace */}
            <path
              d="M0,-33 C6,-29 8,-22 5,-14 L0,-18 L-5,-14 C-8,-22 -6,-29 0,-33 Z"
              fill="#f59e0b"
              stroke={gold}
              strokeWidth="1.2"
            />
            <path
              d="M-19,10 C-19,-10 -10,-20 0,-20 C10,-20 19,-10 19,10 L15,15 L-15,15 Z"
              fill="#1e293b"
              stroke={gold}
              strokeWidth="2"
            />
            <path d="M-14,4 L0,-3 L14,4" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" />
            <rect x="-2.2" y="-12" width="4.4" height="22" rx="1.5" fill={gold} />
            <path d="M-12,15 L12,15 L9,25 L-9,25 Z" fill="#0f766e" stroke={gold} strokeWidth="1.5" />
            {/* Side horns of ox-head mace */}
            <path d="M-26,-8 Q-34,-2 -28,10 Q-22,2 -19,2" fill="none" stroke={gold} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M26,-8 Q34,-2 28,10 Q22,2 19,2" fill="none" stroke={gold} strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="0" cy="-2" r="4" fill={accent} stroke={gold} strokeWidth="1.2" />
          </g>
        )}

        {emblemId === 'royal_crown' && (
          <g transform="translate(60 52)">
            {/* Winged solar disk behind crown */}
            <path
              d="M-42,-4 Q-24,-18 -10,-6 L10,-6 Q24,-18 42,-4 Q26,0 14,6 L-14,6 Q-26,0 -42,-4 Z"
              fill={accent}
              fillOpacity="0.45"
              stroke={gold}
              strokeWidth="1.2"
            />
            {/* Achaemenid stepped crown */}
            <path
              d="M-22,18 L-24,-4 L-16,-4 L-16,-14 L-8,-14 L-8,-22 L8,-22 L8,-14 L16,-14 L16,-4 L24,-4 L22,18 Z"
              fill="#b45309"
              stroke={gold}
              strokeWidth="2"
            />
            <rect x="-20" y="10" width="40" height="5" rx="2" fill={accent} />
            <circle cx="0" cy="-6" r="5" fill={gold} stroke="#78350f" strokeWidth="1.2" />
            <circle cx="-11" cy="2" r="2.2" fill={gold} />
            <circle cx="11" cy="2" r="2.2" fill={gold} />
            <path d="M-26,23 L26,23" stroke={gold} strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {emblemId === 'simurgh_wing' && (
          <g transform="translate(60 50)">
            {/* Sweeping cosmic Simurgh wings */}
            <path
              d="M0,18 Q-16,4 -38,-8 Q-30,6 -18,12 Q-28,14 -34,20 Q-14,22 0,18 Z"
              fill={accent}
              fillOpacity="0.7"
              stroke={gold}
              strokeWidth="1.4"
            />
            <path
              d="M0,18 Q16,4 38,-8 Q30,6 18,12 Q28,14 34,20 Q14,22 0,18 Z"
              fill={accent}
              fillOpacity="0.7"
              stroke={gold}
              strokeWidth="1.4"
            />
            <path
              d="M0,12 Q-12,-4 -28,-22 Q-14,-14 -6,-4 Q-4,-18 0,-28 Q4,-18 6,-4 Q14,-14 28,-22 Q12,-4 0,12 Z"
              fill={gold}
              stroke="#7e22ce"
              strokeWidth="1.2"
            />
            {/* Radiant feather crest */}
            <circle cx="0" cy="-6" r="6" fill="#fef3c7" stroke={accent} strokeWidth="1.5" />
            <circle cx="0" cy="-6" r="2.5" fill="#7c3aed" />
            <path d="M0,12 L-5,26 L0,22 L5,26 Z" fill={gold} />
          </g>
        )}

        {emblemId === 'banner_shield' && (
          <g transform="translate(60 49)">
            {/* Derafsh Kaviani spear + jewel star shield */}
            <line x1="0" y1="-34" x2="0" y2="30" stroke={gold} strokeWidth="2.4" strokeLinecap="round" />
            <polygon points="0,-38 4.5,-29 -4.5,-29" fill={gold} />
            <path
              d="M-20,-18 L20,-18 L20,8 C20,20 0,29 0,29 C0,29 -20,20 -20,8 Z"
              fill="#1e3a8a"
              stroke={gold}
              strokeWidth="2.2"
            />
            {/* Four-pointed star of Kavian banner */}
            <polygon
              points="0,-13 4,-3 14,1 4,5 0,15 -4,5 -14,1 -4,-3"
              fill={gold}
              stroke="#0284c7"
              strokeWidth="1"
            />
            <circle cx="0" cy="1" r="3" fill="#ef4444" stroke={gold} strokeWidth="1" />
            {/* Side ribbons */}
            <path d="M-20,-14 Q-29,-6 -26,8" fill="none" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
            <path d="M20,-14 Q29,-6 26,8" fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {emblemId === 'bow_arrow' && (
          <g transform="translate(60 49)">
            {/* Composite Persian bow arc */}
            <path
              d="M-16,-28 C-26,-16 -6,-10 -6,0 C-6,10 -26,16 -16,28"
              fill="none"
              stroke={gold}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <line x1="-16" y1="-28" x2="-16" y2="28" stroke={accent} strokeWidth="1.2" strokeOpacity="0.85" />
            {/* Soaring border-expanding arrow */}
            <line x1="-22" y1="0" x2="30" y2="0" stroke={gold} strokeWidth="2.4" strokeLinecap="round" />
            <polygon points="36,0 24,-6 27,0 24,6" fill={accent} stroke={gold} strokeWidth="1" />
            {/* Arrow fletching */}
            <path d="M-22,0 L-29,-6 M-22,0 L-29,6 M-17,0 L-22,-5 M-17,0 L-22,5" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
            {/* Star burst trail */}
            <polygon points="36,-10 38,-4 44,-2 38,0 36,6 34,0 28,-2 34,-4" fill={gold} fillOpacity="0.7" />
          </g>
        )}

        {emblemId === 'astrolabe' && (
          <g transform="translate(60 49)">
            {/* Maragheh celestial astrolabe */}
            <circle cx="0" cy="-29" r="4.5" fill="none" stroke={gold} strokeWidth="1.8" />
            <circle cx="0" cy="2" r="24" fill="#0c2038" fillOpacity="0.75" stroke={gold} strokeWidth="2.4" />
            <circle cx="0" cy="2" r="18" fill="none" stroke={accent} strokeWidth="1.2" />
            <circle cx="0" cy="-4" r="11" fill="none" stroke={gold} strokeWidth="1.3" strokeDasharray="3 2" />
            {/* Alidade pointer */}
            <line x1="-19" y1="15" x2="19" y2="-11" stroke={gold} strokeWidth="2" strokeLinecap="round" />
            <circle cx="0" cy="2" r="3.5" fill={gold} stroke="#0c4a6e" strokeWidth="1.2" />
            {/* Star dots */}
            <circle cx="-11" cy="-9" r="1.8" fill={accent} />
            <circle cx="11" cy="-7" r="1.8" fill={gold} />
            <circle cx="10" cy="12" r="1.6" fill={accent} />
            <circle cx="-8" cy="13" r="1.6" fill={gold} />
            {/* Crosshair axes */}
            <line x1="0" y1="-22" x2="0" y2="26" stroke={accent} strokeOpacity="0.45" strokeWidth="1" />
            <line x1="-24" y1="2" x2="24" y2="2" stroke={accent} strokeOpacity="0.45" strokeWidth="1" />
          </g>
        )}
      </svg>
    </div>
  );
};

export const IranShahrHeroCardsView: React.FC<IranShahrHeroCardsViewProps> = ({
  saveData,
  mythicOp,
  onUnlockHero,
  onUpgradeHero,
  onToggleDeployHero,
}) => {
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>('all');
  const snapshotScratchRef = useRef(createEmptyMythicHeroesSnapshot());

  // Zero-allocation snapshot computation into reusable ref struct
  const snapshot = useMemo(() => {
    const out = snapshotScratchRef.current;
    computeMythicHeroesSnapshotInto(mythicOp, out);
    return {
      totalAttackBonus: out.totalAttackBonus,
      totalDefenseBonus: out.totalDefenseBonus,
      totalWisdomBonus: out.totalWisdomBonus,
      totalHpBonus: out.totalHpBonus,
      deployedCount: out.deployedCount,
      unlockedCount: out.unlockedCount,
      totalTeamPower: out.totalTeamPower,
      combatPowerMultiplierPercent: out.combatPowerMultiplierPercent,
      dungeonWisdomBonus: out.dungeonWisdomBonus,
    };
  }, [mythicOp]);

  const filteredHeroes = useMemo(() => {
    if (rarityFilter === 'all') return MYTHIC_HERO_LIST;
    return MYTHIC_HERO_LIST.filter((h) => h.rarity === rarityFilter);
  }, [rarityFilter]);

  const treasuryGold = Math.max(
    0,
    Math.floor(Number.isFinite(saveData?.gatheredPlunder?.gold) ? saveData.gatheredPlunder.gold : 0),
  );
  const treasuryEnergy = Math.max(
    0,
    Math.floor(
      Number.isFinite(saveData?.gatheredPlunder?.energy) ? saveData.gatheredPlunder.energy : 0,
    ),
  );

  return (
    <section
      dir="rtl"
      data-testid="iranshahr-hero-cards-view"
      aria-label="کلکسیون کارت‌های قهرمان اسطوره‌ای ایران‌شهر"
      className="space-y-4 pt-1 pb-6 overflow-x-hidden"
      onClick={stopBubble}
    >
      {/* Active Deployed Team Summary Strip */}
      <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-l from-[#0a1d30] via-[#0d1430] to-[#081a29] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-300/50 bg-amber-500/15 text-amber-200">
              <Users className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <h3 className="text-sm sm:text-base font-extrabold text-amber-200 leading-normal">
                ترکیب فعال اسطوره‌های ایران‌شهر
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                تا {MYTHIC_HERO_MAX_DEPLOYED.toLocaleString('fa-IR')} قهرمان را هم‌زمان اعزام کنید تا قدرت ارتش، نبرد و سیاه‌چال تقویت شود.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200 shrink-0 tabular-nums">
            <span className="inline-flex items-center gap-1 rounded-xl border border-amber-400/30 bg-[#050b18] px-2.5 py-1.5 font-semibold">
              <Coins className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>{treasuryGold.toLocaleString('fa-IR')}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-xl border border-teal-400/30 bg-[#050b18] px-2.5 py-1.5 font-semibold">
              <Zap className="w-3.5 h-3.5 text-teal-300 shrink-0" aria-hidden="true" />
              <span>{treasuryEnergy.toLocaleString('fa-IR')}</span>
            </span>
          </div>
        </div>

        {/* Active Squad Metrics */}
        <div
          data-testid="mythic-team-bonuses"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1"
        >
          <div className="rounded-xl border border-slate-800 bg-[#050b18] px-3 py-2 text-center">
            <div className="text-[11px] text-slate-400">اعزام‌شده</div>
            <div className="text-sm font-black text-amber-200 tabular-nums">
              {snapshot.deployedCount.toLocaleString('fa-IR')} /{' '}
              {MYTHIC_HERO_MAX_DEPLOYED.toLocaleString('fa-IR')}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#050b18] px-3 py-2 text-center">
            <div className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
              <Swords className="w-3 h-3 text-rose-300" aria-hidden="true" />
              <span>حمله تیم</span>
            </div>
            <div className="text-sm font-black text-rose-200 tabular-nums">
              +{snapshot.totalAttackBonus.toLocaleString('fa-IR')}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#050b18] px-3 py-2 text-center">
            <div className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
              <Shield className="w-3 h-3 text-sky-300" aria-hidden="true" />
              <span>دفاع تیم</span>
            </div>
            <div className="text-sm font-black text-sky-200 tabular-nums">
              +{snapshot.totalDefenseBonus.toLocaleString('fa-IR')}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#050b18] px-3 py-2 text-center">
            <div className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
              <Sparkles className="w-3 h-3 text-teal-300" aria-hidden="true" />
              <span>خرد تیم</span>
            </div>
            <div className="text-sm font-black text-teal-200 tabular-nums">
              +{snapshot.totalWisdomBonus.toLocaleString('fa-IR')}
            </div>
          </div>
        </div>

        {/* Active 3-slot visual ribbon */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-slate-400 shrink-0">هم‌رزمان فعال:</span>
            {mythicOp.deployedHeroIds.length === 0 ? (
              <span className="text-amber-200/90 font-medium">هنوز قهرمانی اعزام نشده است</span>
            ) : (
              mythicOp.deployedHeroIds.map((id) => {
                const hero = MYTHIC_HERO_LIST.find((h) => h.id === id);
                if (!hero) return null;
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 text-teal-100 font-bold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                    <span>{hero.nameFa}</span>
                  </span>
                );
              })
            )}
          </div>
          <span className="text-emerald-200 font-bold tabular-nums shrink-0">
            قدرت کل نبرد: +{snapshot.combatPowerMultiplierPercent.toLocaleString('fa-IR')}٪
          </span>
        </div>
      </div>

      {/* Rarity Filter Tabs */}
      <div
        role="tablist"
        aria-label="فیلتر کمیابی قهرمانان اسطوره‌ای"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800 bg-[#050b18] p-2"
      >
        {RARITY_FILTER_TABS.map((tab) => {
          const isActive = rarityFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={(e) => {
                stopBubble(e);
                setRarityFilter(tab.id);
              }}
              className={`min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-amber-500/25 border border-amber-400/70 text-amber-100'
                  : 'bg-slate-900/90 border border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {tab.labelFa}
            </button>
          );
        })}
      </div>

      {/* Collectible Mythic Hero Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
        {filteredHeroes.map((hero) => {
          const progress = mythicOp.heroes[hero.id] ?? { unlocked: hero.freeStarter, level: 1 };
          const isUnlocked = hero.freeStarter || progress.unlocked;
          const level = progress.level;
          const isMaxLevel = level >= MYTHIC_HERO_MAX_LEVEL;
          const isDeployed = mythicOp.deployedHeroIds.includes(hero.id);
          const stats = computeMythicHeroEffectiveStats(hero.id, level);
          const upgradeCost = computeMythicHeroUpgradeCost(hero.id, level);
          const theme = RARITY_THEMES[hero.rarity];

          const canAffordUnlock =
            treasuryGold >= hero.unlockCost.gold && treasuryEnergy >= hero.unlockCost.energy;
          const canAffordUpgrade =
            treasuryGold >= upgradeCost.gold && treasuryEnergy >= upgradeCost.energy;
          const squadFull =
            !isDeployed && mythicOp.deployedHeroIds.length >= MYTHIC_HERO_MAX_DEPLOYED;

          return (
            <article
              key={hero.id}
              data-testid={`mythic-hero-card-${hero.id}`}
              className={`relative rounded-2xl p-[2px] flex flex-col ${theme.outerFrame} ${
                isUnlocked ? '' : 'opacity-90'
              }`}
            >
              <div
                className={`relative flex-1 rounded-[14px] ${theme.innerSurface} p-3 flex flex-col gap-3`}
              >
                {/* Top Card Header: Rarity + Stars + Level */}
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`font-bold ${theme.rarityText} whitespace-nowrap`}>
                      {hero.rarityLabelFa}
                    </span>
                    <span className="text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span className="flex items-center gap-0.5 shrink-0" aria-label={`${hero.stars} ستاره`}>
                      {Array.from({ length: hero.stars }).map((_, idx) => (
                        <Star
                          key={idx}
                          className={`w-3 h-3 ${theme.starColor}`}
                          aria-hidden="true"
                        />
                      ))}
                    </span>
                  </div>
                  <span className="font-extrabold text-slate-100 tabular-nums whitespace-nowrap shrink-0">
                    {isUnlocked ? `سطح ${level.toLocaleString('fa-IR')}` : 'فراخوانی‌نشده'}
                  </span>
                </div>

                {/* Large Collectible Portrait Frame connected to IranShahrPortraitBadge */}
                <div className="relative w-full">
                  <IranShahrPortraitBadge
                    portraitId={resolveBadgePortraitId(hero)}
                    assetPathOverride={hero.portraitAssetPath}
                    altFa={hero.nameFa}
                    size="card"
                    shape="arch"
                    className="w-full"
                    frameClassName={theme.portraitFrame}
                    fallbackEmblem={
                      <PersianHeroEmblemArt emblemId={hero.emblemId} rarity={hero.rarity} />
                    }
                  />
                  {isDeployed && (
                    <span
                      data-testid={`mythic-hero-deployed-badge-${hero.id}`}
                      className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-lg border border-emerald-300/70 bg-emerald-950/92 px-2 py-1 text-[10px] font-bold text-emerald-100"
                    >
                      <CheckCircle2 className="w-3 h-3 text-emerald-300 shrink-0" aria-hidden="true" />
                      <span>در ترکیب</span>
                    </span>
                  )}
                  {!isUnlocked && (
                    <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-lg border border-slate-500/60 bg-slate-950/90 px-2 py-1 text-[10px] font-bold text-slate-200">
                      <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>قفل</span>
                    </span>
                  )}
                </div>

                {/* Name, Epithet & Class */}
                <div className="space-y-1 text-center">
                  <h4 className={`text-base font-black leading-normal ${theme.headerText}`}>
                    {hero.nameFa}
                  </h4>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    {hero.epithetFa}
                    <span className="mx-1.5 text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-200 font-medium">{hero.roleLabelFa}</span>
                  </p>
                </div>

                <div className={`h-[1px] w-full ${theme.divider}`} aria-hidden="true" />

                {/* 3 Readable Stat Chips + HP */}
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded-xl border border-rose-500/25 bg-[#0a1122] px-1.5 py-2">
                    <div className="flex items-center justify-center gap-1 text-[10px] text-rose-200/90">
                      <Swords className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>حمله</span>
                    </div>
                    <div className="mt-0.5 text-sm font-black text-rose-100 tabular-nums">
                      {stats.attack.toLocaleString('fa-IR')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-sky-500/25 bg-[#0a1122] px-1.5 py-2">
                    <div className="flex items-center justify-center gap-1 text-[10px] text-sky-200/90">
                      <Shield className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>دفاع</span>
                    </div>
                    <div className="mt-0.5 text-sm font-black text-sky-100 tabular-nums">
                      {stats.defense.toLocaleString('fa-IR')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-teal-500/25 bg-[#0a1122] px-1.5 py-2">
                    <div className="flex items-center justify-center gap-1 text-[10px] text-teal-200/90">
                      <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>خرد</span>
                    </div>
                    <div className="mt-0.5 text-sm font-black text-teal-100 tabular-nums">
                      {stats.wisdom.toLocaleString('fa-IR')}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-1.5 text-[11px] text-emerald-200/95 tabular-nums">
                  <Heart className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span>پایداری جان: {stats.hp.toLocaleString('fa-IR')}</span>
                </div>

                {/* Special Active Skill Box */}
                <div className={`rounded-xl border p-2.5 space-y-1 flex-1 ${theme.skillBox}`}>
                  <div className="text-[11px] font-bold text-amber-200">
                    مهارت ویژه: {hero.skillNameFa}
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">{hero.skillDescFa}</p>
                </div>

                {/* Action Buttons (>= 44px touch targets) */}
                <div className="pt-1 flex flex-col gap-2">
                  {!isUnlocked ? (
                    <button
                      type="button"
                      data-testid={`mythic-hero-unlock-${hero.id}`}
                      disabled={!canAffordUnlock}
                      aria-disabled={!canAffordUnlock}
                      onClick={(e) => {
                        stopBubble(e);
                        onUnlockHero(hero.id);
                      }}
                      className={`w-full min-h-[44px] min-w-[44px] rounded-xl px-3 py-2 text-xs font-extrabold flex items-center justify-center gap-2 transition-colors ${
                        canAffordUnlock
                          ? 'bg-gradient-to-l from-amber-500 to-teal-500 text-slate-950 hover:from-amber-400 hover:to-teal-400 cursor-pointer'
                          : 'bg-slate-900 border border-slate-700 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="tabular-nums">
                        فراخوانی ({hero.unlockCost.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {hero.unlockCost.energy.toLocaleString('fa-IR')} انرژی)
                      </span>
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid={`mythic-hero-upgrade-${hero.id}`}
                        disabled={isMaxLevel || !canAffordUpgrade}
                        aria-disabled={isMaxLevel || !canAffordUpgrade}
                        onClick={(e) => {
                          stopBubble(e);
                          onUpgradeHero(hero.id);
                        }}
                        className={`min-h-[44px] min-w-[44px] rounded-xl px-2 py-2 text-[11px] font-bold flex flex-col items-center justify-center leading-tight transition-colors ${
                          isMaxLevel
                            ? 'bg-amber-500/15 border border-amber-400/40 text-amber-200 cursor-default'
                            : canAffordUpgrade
                              ? 'bg-amber-500/25 border border-amber-400/60 text-amber-100 hover:bg-amber-500/35 cursor-pointer'
                              : 'bg-slate-900 border border-slate-700 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{isMaxLevel ? 'اوج سطح' : 'ارتقا'}</span>
                        </span>
                        {!isMaxLevel && (
                          <span className="text-[10px] opacity-90 tabular-nums mt-0.5">
                            {upgradeCost.gold.toLocaleString('fa-IR')} طلا ·{' '}
                            {upgradeCost.energy.toLocaleString('fa-IR')} ان
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        data-testid={`mythic-hero-deploy-${hero.id}`}
                        disabled={squadFull}
                        aria-disabled={squadFull}
                        onClick={(e) => {
                          stopBubble(e);
                          onToggleDeployHero(hero.id);
                        }}
                        className={`min-h-[44px] min-w-[44px] rounded-xl px-2 py-2 text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                          isDeployed
                            ? 'bg-emerald-600/30 border border-emerald-400/70 text-emerald-100 hover:bg-emerald-600/40 cursor-pointer'
                            : squadFull
                              ? 'bg-slate-900 border border-slate-700 text-slate-400 cursor-not-allowed'
                              : 'bg-teal-500/25 border border-teal-400/65 text-teal-100 hover:bg-teal-500/35 cursor-pointer'
                        }`}
                      >
                        {isDeployed ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>در ترکیب فعال</span>
                          </>
                        ) : (
                          <>
                            <Swords className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{squadFull ? 'ترکیب پر است' : 'اعزام به نبرد'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};

export default IranShahrHeroCardsView;
