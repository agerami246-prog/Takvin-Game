import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Compass,
  Globe,
  Handshake,
  Lock,
  Orbit,
  Rocket,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';
import {
  computeEmpireProgression,
  GALACTIC_TIER_PLANETS,
  GALAXY_CONQUEST_PLANETS,
  HOME_PLANET_ID,
  INTERSTELLAR_HOME_ANCHOR,
  INTERSTELLAR_ORBIT_PLANETS,
  isStandalonePlanetId,
  PLANET_CONTINENT_NODES,
  sanitizeConqueredPlanets,
  type ConquestTier,
  type GalaxyPlanetNode,
} from '../data/galaxyConquest';
import { getPlanetEcosystem } from '../data/planetLore';
import {
  SPACESHIP_DIAMOND_COST,
  SPACESHIP_ENERGY_COST,
  SPACESHIP_REQUIRED_WISDOM,
} from '../data/planetUpgrades';
import type { OwnedPlanetState, PlanetState, SeedSkin } from '../types/game';

interface GalaxyMapProps {
  planet: PlanetState;
  seedSkin: SeedSkin;
  activePlanetId?: string;
  ownedPlanets?: Record<string, OwnedPlanetState>;
  gold?: number;
  diamonds?: number;
  hasSpaceship?: boolean;
  conqueredPlanets?: string[];
  onAttackPlanet: (targetPlanet: GalaxyPlanetNode) => void;
  onUnifyOrAnnexNode?: (targetNode: GalaxyPlanetNode) => void;
  onSelectActivePlanet?: (planetId: string) => void;
  onBuildSpaceship?: () => void;
  onClose: () => void;
}

const ORBIT_COORDS_PCT: Record<string, { xPct: number; yPct: number; radiusPct: number }> = {
  moon: { xPct: 64.1, yPct: 35.9, radiusPct: 20 },
  mars: { xPct: 18.1, yPct: 52.8, radiusPct: 32 },
  venus: { xPct: 82.0, yPct: 78.8, radiusPct: 43 },
};

function buildCurvedSegmentPath(
  from: { xPct: number; yPct: number },
  to: { xPct: number; yPct: number },
  index: number,
): string {
  const dx = to.xPct - from.xPct;
  const dy = to.yPct - from.yPct;
  const curveOffset = index % 2 === 0 ? 10 : -10;
  const cx1 = from.xPct + dx * 0.18 + curveOffset;
  const cy1 = from.yPct + dy * 0.42;
  const cx2 = from.xPct + dx * 0.82 - curveOffset;
  const cy2 = from.yPct + dy * 0.58;
  return `M ${from.xPct} ${from.yPct} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${to.xPct} ${to.yPct}`;
}

export const GalaxyMap: React.FC<GalaxyMapProps> = ({
  planet,
  seedSkin,
  activePlanetId = HOME_PLANET_ID,
  ownedPlanets,
  gold = 0,
  diamonds = 0,
  hasSpaceship = false,
  conqueredPlanets,
  onAttackPlanet,
  onUnifyOrAnnexNode,
  onSelectActivePlanet,
  onBuildSpaceship,
  onClose,
}) => {
  const conqueredSet = useMemo(
    () => new Set(sanitizeConqueredPlanets(conqueredPlanets)),
    [conqueredPlanets],
  );

  const progression = useMemo(
    () => computeEmpireProgression(conqueredPlanets),
    [conqueredPlanets],
  );

  const defaultTab: ConquestTier = progression.isSolarSystemConquered
    ? 'galactic'
    : progression.isPlanetUnified
      ? 'interstellar'
      : 'planet';

  const [activeTab, setActiveTab] = useState<ConquestTier>(defaultTab);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const playerPower = planet.resources.power;
  const playerWisdom = planet.resources.wisdom;
  const playerEnergy = planet.resources.energy;
  const powerLabel = seedSkin.variables.power.name;
  const wisdomLabel = seedSkin.variables.wisdom.name;
  const energyLabel = seedSkin.variables.energy.name;
  const popLabel = seedSkin.variables.population.name;

  const selectedNode = useMemo(
    () => GALAXY_CONQUEST_PLANETS.find((p) => p.id === selectedNodeId) ?? null,
    [selectedNodeId],
  );

  useEffect(() => {
    if (!selectedNodeId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedNodeId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedNodeId]);

  const canBuildSpaceshipNow =
    !hasSpaceship &&
    playerWisdom >= SPACESHIP_REQUIRED_WISDOM &&
    playerEnergy >= SPACESHIP_ENERGY_COST &&
    diamonds >= SPACESHIP_DIAMOND_COST;

  const tabs: ReadonlyArray<{
    id: ConquestTier;
    label: string;
    shortLabel: string;
    isLocked: boolean;
    countLabel: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'planet',
      label: 'اتحاد سیاره',
      shortLabel: 'اتحاد سیاره',
      isLocked: false,
      countLabel: `${progression.conqueredContinentsCount.toLocaleString('fa-IR')}/${progression.totalContinentsCount.toLocaleString('fa-IR')}`,
      icon: <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'interstellar',
      label: 'گسترش بین‌سیاره‌ای',
      shortLabel: 'بین‌سیاره‌ای',
      isLocked: !progression.isPlanetUnified,
      countLabel: `${progression.conqueredSolarCount.toLocaleString('fa-IR')}/${progression.totalSolarCount.toLocaleString('fa-IR')}`,
      icon: !progression.isPlanetUnified ? (
        <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
      ) : (
        <Orbit className="w-4 h-4 shrink-0" aria-hidden="true" />
      ),
    },
    {
      id: 'galactic',
      label: 'فتح کهکشان',
      shortLabel: 'فتح کهکشان',
      isLocked: !progression.isSolarSystemConquered,
      countLabel: `${progression.conqueredGalacticCount.toLocaleString('fa-IR')}/${progression.totalGalacticCount.toLocaleString('fa-IR')}`,
      icon: !progression.isSolarSystemConquered ? (
        <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
      ) : (
        <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
      ),
    },
  ];

  const getPreviousNodeInTier = (node: GalaxyPlanetNode): GalaxyPlanetNode | null => {
    if (node.tier === 'planet') {
      const idx = PLANET_CONTINENT_NODES.findIndex((c) => c.id === node.id);
      return idx > 0 ? PLANET_CONTINENT_NODES[idx - 1] : null;
    }
    if (node.tier === 'galactic') {
      const idx = GALACTIC_TIER_PLANETS.findIndex((g) => g.id === node.id);
      return idx > 0 ? GALACTIC_TIER_PLANETS[idx - 1] : null;
    }
    return null;
  };

  return (
    <div
      className="min-h-[calc(100vh-5rem)] pb-28 text-slate-100"
      style={{
        backgroundImage: [
          'radial-gradient(rgba(255, 255, 255, 0.12) 1px, transparent 1px)',
          'radial-gradient(circle at 22% 18%, rgba(56, 189, 248, 0.14), transparent 46%)',
          'radial-gradient(circle at 78% 72%, rgba(249, 115, 22, 0.12), transparent 50%)',
          'linear-gradient(180deg, #060916 0%, #0b1024 55%, #050711 100%)',
        ].join(', '),
        backgroundSize: '26px 26px, 100% 100%, 100% 100%, 100% 100%',
      }}
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
        {/* نوار بالای نقشه فتح */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-700/70">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>نقشه فتح مرحله‌ای · {planet.name}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white">
              گسترش امپراتوری ({progression.conqueredTotalCount.toLocaleString('fa-IR')} از{' '}
              {progression.totalStagesCount.toLocaleString('fa-IR')})
            </h1>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-extrabold text-amber-100 bg-[#131c31] hover:bg-[#1c2845] border border-amber-400/50 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
            <span>بازگشت به سیاره</span>
          </button>
        </header>

        {/* نوار پیشرفت کلی امپراتوری */}
        <section
          aria-label="نوار پیشرفت کلی امپراتوری"
          className="p-4 rounded-2xl bg-[#10182d] border border-slate-700/85 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <span className="font-black text-white tabular-nums">
              پیشرفت امپراتوری: {progression.overallProgressPct.toLocaleString('fa-IR')}٪ (
              {progression.currentPhaseLabel})
            </span>
            <div className="flex items-center gap-3 text-xs text-slate-300 font-bold tabular-nums">
              <span>⚔️ {playerPower.toLocaleString('fa-IR')}</span>
              <span aria-hidden="true">·</span>
              <span>🧠 {playerWisdom.toLocaleString('fa-IR')}</span>
              <span aria-hidden="true">·</span>
              <span>⚡ {playerEnergy.toLocaleString('fa-IR')}</span>
              <span aria-hidden="true">·</span>
              <span>🪙 {gold.toLocaleString('fa-IR')}</span>
            </div>
          </div>

          <div
            role="progressbar"
            aria-label="پیشرفت امپراتوری"
            aria-valuenow={progression.overallProgressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full rounded-full bg-[#060a17] border border-slate-700/80 overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 via-sky-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${progression.overallProgressPct}%` }}
            />
          </div>
        </section>

        {/* تب‌بندی سه‌مرحله‌ای نقشه */}
        <nav
          role="tablist"
          aria-label="مراحل نقشه فتح"
          className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-[#0c1326] border border-slate-700/80"
        >
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setActiveTab(tab.id);
                  setSelectedNodeId(null);
                }}
                className={`min-h-[46px] px-2.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                  isSelected
                    ? tab.isLocked
                      ? 'bg-slate-800 text-amber-200 border border-amber-500/50'
                      : 'bg-amber-400 text-slate-950 shadow-sm'
                    : tab.isLocked
                      ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                      : 'text-slate-200 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                {tab.icon}
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span
                  className={`text-[10px] sm:text-xs font-bold tabular-nums opacity-85 ${
                    isSelected && !tab.isLocked ? 'text-slate-900' : 'text-slate-400'
                  }`}
                >
                  {tab.countLabel}
                </span>
              </button>
            );
          })}
        </nav>

        {/* ==================== تب ۱: اتحاد سیاره (۵ قاره) ==================== */}
        {activeTab === 'planet' && (
          <section
            role="tabpanel"
            aria-label="اتحاد قاره‌های سیاره"
            className="relative w-full rounded-2xl border border-slate-700/80 bg-[#071120] shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-800 bg-[#0a1629] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-sky-200">
                مرحله ۱ · اتحاد ۵ قاره روی سیاره {planet.name}
              </span>
              <span className="text-slate-300 tabular-nums">
                {progression.isPlanetUnified
                  ? 'تمام سیاره متحد شد · مرحله بین‌سیاره‌ای باز است'
                  : `با ${powerLabel} بجنگید یا با منابع متحد شوید (${progression.conqueredContinentsCount.toLocaleString('fa-IR')}/۵)`}
              </span>
            </div>

            <div className="relative w-full h-[500px] sm:h-[560px]">
              {/* پس‌زمینه اقیانوس و خشکی قاره‌های سیاره + مسیر اتصال قبایل */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <defs>
                  <radialGradient id="planet-ocean-bg" cx="50%" cy="50%" r="70%">
                    <stop offset="0%" stopColor="#0e2a47" />
                    <stop offset="70%" stopColor="#081a30" />
                    <stop offset="100%" stopColor="#050d1a" />
                  </radialGradient>
                </defs>
                <rect x="0" y="0" width="100" height="100" fill="url(#planet-ocean-bg)" />

                {/* توده‌های خشکی قاره‌ها */}
                <path
                  d="M 8 64 Q 18 54 34 62 Q 40 76 28 88 Q 10 86 8 64 Z"
                  fill="#17384d"
                  stroke="#275a78"
                  strokeWidth="0.4"
                />
                <path
                  d="M 60 66 Q 76 58 90 70 Q 92 88 72 90 Q 58 82 60 66 Z"
                  fill="#1f2d3d"
                  stroke="#3b536e"
                  strokeWidth="0.4"
                />
                <path
                  d="M 64 28 Q 82 22 92 38 Q 88 54 68 50 Q 60 40 64 28 Z"
                  fill="#133a4a"
                  stroke="#266a85"
                  strokeWidth="0.4"
                />
                <path
                  d="M 10 26 Q 26 20 38 34 Q 34 50 14 48 Q 6 38 10 26 Z"
                  fill="#18324a"
                  stroke="#2d5b82"
                  strokeWidth="0.4"
                />
                <path
                  d="M 38 10 Q 52 5 64 16 Q 58 32 42 30 Q 34 20 38 10 Z"
                  fill="#2d1e2f"
                  stroke="#633b56"
                  strokeWidth="0.4"
                />

                {/* خطوط مسیر اتحاد قاره‌ها */}
                {PLANET_CONTINENT_NODES.slice(0, -1).map((fromNode, idx) => {
                  const toNode = PLANET_CONTINENT_NODES[idx + 1];
                  const pathD = buildCurvedSegmentPath(fromNode.position, toNode.position, idx);
                  const bothConquered =
                    conqueredSet.has(fromNode.id) && conqueredSet.has(toNode.id);
                  const nextReady = conqueredSet.has(fromNode.id) && !conqueredSet.has(toNode.id);

                  return (
                    <path
                      key={`${fromNode.id}_${toNode.id}`}
                      d={pathD}
                      fill="none"
                      stroke={bothConquered ? '#34d399' : nextReady ? '#fbbf24' : '#475569'}
                      strokeWidth={bothConquered ? 0.9 : 0.6}
                      strokeDasharray={bothConquered ? undefined : '2 1.6'}
                      strokeOpacity={bothConquered ? 0.9 : nextReady ? 0.85 : 0.55}
                      strokeLinecap="round"
                    />
                  );
                })}
              </svg>

              {/* گره‌های ۵ قاره روی نقشه سیاره */}
              {PLANET_CONTINENT_NODES.map((node, idx) => {
                const isConquered = conqueredSet.has(node.id);
                const prevNode = idx > 0 ? PLANET_CONTINENT_NODES[idx - 1] : null;
                const isPrevConquered = !prevNode || conqueredSet.has(prevNode.id);
                const canFight =
                  !isConquered &&
                  isPrevConquered &&
                  playerPower >= node.requiredPower &&
                  playerWisdom >= node.requiredWisdom;
                const canPeaceUnify =
                  !isConquered &&
                  isPrevConquered &&
                  playerEnergy >= (node.unifyEnergyCost ?? 0) &&
                  gold >= (node.unifyGoldCost ?? 0);
                const isReady = canFight || canPeaceUnify;
                const isSelected = selectedNodeId === node.id;

                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setSelectedNodeId(node.id)}
                    aria-label={`${node.name} - ${isConquered ? 'متحد شده' : isReady ? 'آماده فتح یا اتحاد' : 'قفل'}`}
                    className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5 cursor-pointer focus-visible:outline-none"
                    style={{
                      left: `${node.position.xPct}%`,
                      top: `${node.position.yPct}%`,
                      zIndex: isSelected ? 30 : 20,
                    }}
                  >
                    <div
                      className={`relative rounded-full flex items-center justify-center transition-transform duration-200 group-hover:scale-105 group-focus-visible:ring-2 group-focus-visible:ring-amber-300 ${
                        isConquered
                          ? 'border-2 border-emerald-300'
                          : isReady
                            ? 'border-2 border-amber-400'
                            : 'border-2 border-slate-600 grayscale opacity-75'
                      }`}
                      style={{
                        width: `${node.visual.sizePx}px`,
                        height: `${node.visual.sizePx}px`,
                        background: node.visual.surfaceGradient,
                        boxShadow: isConquered
                          ? `0 0 22px rgba(52, 211, 153, 0.45), inset -8px -8px 14px rgba(0,0,0,0.6)`
                          : isReady
                            ? '0 0 18px rgba(251, 191, 36, 0.4), inset -8px -8px 14px rgba(0,0,0,0.75)'
                            : 'inset -8px -8px 14px rgba(0,0,0,0.85)',
                      }}
                    >
                      {!isConquered && (
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center border ${
                            isReady
                              ? 'bg-amber-400 text-slate-950 border-slate-950'
                              : 'bg-slate-900/90 text-slate-300 border-slate-600'
                          }`}
                        >
                          {isReady ? (
                            <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </div>
                      )}

                      {isConquered && (
                        <div className="w-6 h-6 rounded-full bg-emerald-400 text-slate-950 border-2 border-slate-950 flex items-center justify-center absolute -top-1 -right-1 shadow-md">
                          <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="text-center bg-[#060916]/92 border border-slate-700/80 px-2.5 py-1 rounded-lg shadow-md">
                      <div className="text-[11px] sm:text-xs font-extrabold text-white whitespace-nowrap">
                        {node.name}
                      </div>
                      <div
                        className={`text-[10px] font-bold whitespace-nowrap tabular-nums ${
                          isConquered
                            ? 'text-emerald-300'
                            : isReady
                              ? 'text-amber-300'
                              : 'text-slate-400'
                        }`}
                      >
                        {isConquered
                          ? 'متحد شده'
                          : isReady
                            ? 'آماده فتح / اتحاد'
                            : `نیازمند ${node.requiredPower.toLocaleString('fa-IR')} قدرت`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* ==================== تب ۲: گسترش بین‌سیاره‌ای (مدار ماه، مریخ، زهره) ==================== */}
        {activeTab === 'interstellar' && (
          <section
            role="tabpanel"
            aria-label="گسترش بین‌سیاره‌ای"
            className="relative w-full rounded-2xl border border-slate-700/80 bg-[#070b18]/95 shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden"
          >
            {!progression.isPlanetUnified ? (
              <div className="p-8 sm:p-12 flex flex-col items-center justify-center text-center gap-4 min-h-[420px]">
                <div className="w-16 h-16 rounded-full bg-slate-800/90 border border-amber-400/50 flex items-center justify-center text-amber-300">
                  <Lock className="w-7 h-7" aria-hidden="true" />
                </div>
                <div className="space-y-2 max-w-md">
                  <h2 className="text-lg sm:text-xl font-black text-white">
                    ابتدا باید تمام سیاره را متحد کنید
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed tabular-nums">
                    برای دسترسی به مدار سیارات و آغاز گسترش بین‌سیاره‌ای، ابتدا هر ۵ قاره سیاره{' '}
                    {planet.name} را فتح یا متحد کنید (اکنون{' '}
                    {progression.conqueredContinentsCount.toLocaleString('fa-IR')} از ۵ قاره متحد
                    شده است).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('planet')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-black transition-colors cursor-pointer"
                >
                  بازگشت به اتحاد سیاره
                </button>
              </div>
            ) : (
              <div>
                {/* نوار وضعیت سفینه / دانش */}
                <div className="px-4 py-3 border-b border-slate-800 bg-[#0b1224] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-extrabold text-sky-200">
                    <Rocket className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                    <span>
                      {hasSpaceship
                        ? 'سفینه مداری فعال است · امکان ضمیمه‌کردن سیارات منظومه برقرار است'
                        : `با ساخت سفینه یا رسیدن به ${wisdomLabel} کافی، ماه، مریخ و زهره را ضمیمه کنید`}
                    </span>
                  </div>

                  {!hasSpaceship && onBuildSpaceship && (
                    <button
                      type="button"
                      disabled={!canBuildSpaceshipNow}
                      onClick={onBuildSpaceship}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-black inline-flex items-center gap-1.5 whitespace-nowrap transition-colors tabular-nums ${
                        canBuildSpaceshipNow
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                          : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                      }`}
                    >
                      <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {canBuildSpaceshipNow
                          ? 'ساخت سفینه مداری'
                          : `سفینه (${SPACESHIP_REQUIRED_WISDOM.toLocaleString('fa-IR')} دانش / ${SPACESHIP_ENERGY_COST.toLocaleString('fa-IR')} انرژی / ${SPACESHIP_DIAMOND_COST.toLocaleString('fa-IR')} 💎)`}
                      </span>
                    </button>
                  )}
                </div>

                {/* نقشه مداری با سیاره مادری در مرکز */}
                <div className="relative w-full h-[500px] sm:h-[560px] flex items-center justify-center p-4">
                  <div className="relative w-[320px] h-[320px] sm:w-[460px] sm:h-[460px] shrink-0">
                    {/* مدارهای دایره‌ای هم‌مرکز */}
                    {[20, 32, 43].map((radiusPct, i) => (
                      <div
                        key={`orbit_ring_${i}`}
                        aria-hidden="true"
                        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-sky-400/35 pointer-events-none"
                        style={{
                          width: `${radiusPct * 2}%`,
                          height: `${radiusPct * 2}%`,
                        }}
                      />
                    ))}

                    {/* سیاره مادری در مرکز منظومه */}
                    <button
                      type="button"
                      onClick={() => setSelectedNodeId('home')}
                      aria-label={`سیاره مادری (${planet.name})`}
                      className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5 cursor-pointer z-20 focus-visible:outline-none"
                    >
                      <div
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-amber-300 flex items-center justify-center shadow-[0_0_28px_rgba(56,189,248,0.45)]"
                        style={{
                          background: `radial-gradient(circle at 30% 28%, ${seedSkin.accentColor}, ${seedSkin.primaryColor} 58%, #070b18 100%)`,
                        }}
                      >
                        <Check className="w-5 h-5 text-white drop-shadow" aria-hidden="true" />
                      </div>
                      <div className="bg-[#060916]/90 border border-amber-400/50 px-2 py-0.5 rounded-lg text-[10px] sm:text-xs font-extrabold text-amber-200 whitespace-nowrap">
                        {planet.name} {activePlanetId === HOME_PLANET_ID ? '· فعال ★' : '(مرکز)'}
                      </div>
                    </button>

                    {/* ماه، مریخ و زهره روی مدارهای اطراف */}
                    {INTERSTELLAR_ORBIT_PLANETS.map((node) => {
                      const coords = ORBIT_COORDS_PCT[node.id] ?? {
                        xPct: node.position.xPct,
                        yPct: node.position.yPct,
                      };
                      const isConquered = conqueredSet.has(node.id);
                      const isActiveHere = activePlanetId === node.id;
                      const hasTechAccess = hasSpaceship || playerWisdom >= node.requiredWisdom;
                      const canFight = hasTechAccess && playerPower >= node.requiredPower;
                      const canAnnex =
                        hasTechAccess && playerEnergy >= (node.unifyEnergyCost ?? 0);
                      const isReady = !isConquered && (canFight || canAnnex);
                      const isSelected = selectedNodeId === node.id;

                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => setSelectedNodeId(node.id)}
                          aria-label={`${node.name} - ${
                            isConquered
                              ? 'ضمیمه‌شده'
                              : isReady
                                ? 'آماده ضمیمه یا فتح'
                                : 'قفل'
                          }`}
                          className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 cursor-pointer focus-visible:outline-none"
                          style={{
                            left: `${coords.xPct}%`,
                            top: `${coords.yPct}%`,
                            zIndex: isSelected ? 30 : 25,
                          }}
                        >
                          <div
                            className={`relative rounded-full flex items-center justify-center transition-transform duration-200 group-hover:scale-105 group-focus-visible:ring-2 group-focus-visible:ring-amber-300 ${
                              isActiveHere
                                ? 'border-2 border-amber-300 ring-2 ring-amber-400/70'
                                : isConquered
                                  ? 'border-2 border-emerald-300'
                                  : isReady
                                    ? 'border-2 border-amber-400'
                                    : 'border-2 border-slate-600 grayscale opacity-75'
                            }`}
                            style={{
                              width: `${node.visual.sizePx}px`,
                              height: `${node.visual.sizePx}px`,
                              background: node.visual.surfaceGradient,
                              boxShadow: isConquered
                                ? `0 0 22px ${node.visual.primaryColor}88`
                                : isReady
                                  ? '0 0 18px rgba(251, 191, 36, 0.45)'
                                  : 'inset -8px -8px 14px rgba(0,0,0,0.85)',
                            }}
                          >
                            {!isConquered && (
                              <div
                                className={`w-7 h-7 rounded-full flex items-center justify-center border ${
                                  isReady
                                    ? 'bg-amber-400 text-slate-950 border-slate-950'
                                    : 'bg-slate-900/90 text-slate-300 border-slate-600'
                                }`}
                              >
                                {isReady ? (
                                  <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </div>
                            )}

                            {isConquered && (
                              <div className="w-5 h-5 rounded-full bg-emerald-400 text-slate-950 border-2 border-slate-950 flex items-center justify-center absolute -top-1 -right-1 shadow-md">
                                <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                              </div>
                            )}
                          </div>

                          <div className="text-center bg-[#060916]/92 border border-slate-700/80 px-2 py-0.5 rounded-lg shadow-md">
                            <div className="text-[11px] sm:text-xs font-extrabold text-white whitespace-nowrap">
                              {node.name}
                            </div>
                            <div
                              className={`text-[10px] font-bold whitespace-nowrap tabular-nums ${
                                isActiveHere
                                  ? 'text-amber-300'
                                  : isConquered
                                    ? 'text-emerald-300'
                                    : isReady
                                      ? 'text-amber-300'
                                      : 'text-slate-400'
                              }`}
                            >
                              {isActiveHere
                                ? 'سیاره فعال ★'
                                : isConquered
                                  ? 'ضمیمه شده (کلیک برای ورود)'
                                  : isReady
                                    ? 'آماده ضمیمه / فتح'
                                    : hasTechAccess
                                      ? `نیازمند ${node.requiredPower.toLocaleString('fa-IR')} قدرت`
                                      : `سفینه یا ${node.requiredWisdom.toLocaleString('fa-IR')} دانش`}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ==================== تب ۳: فتح کهکشان (آلفا قنطورس و سیارات ناشناخته) ==================== */}
        {activeTab === 'galactic' && (
          <section
            role="tabpanel"
            aria-label="فتح کهکشان"
            className="relative w-full rounded-2xl border border-slate-700/80 bg-[#070b18]/95 shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden"
          >
            {!progression.isSolarSystemConquered ? (
              <div className="p-8 sm:p-12 flex flex-col items-center justify-center text-center gap-4 min-h-[420px]">
                <div className="w-16 h-16 rounded-full bg-slate-800/90 border border-purple-400/50 flex items-center justify-center text-purple-300">
                  <Lock className="w-7 h-7" aria-hidden="true" />
                </div>
                <div className="space-y-2 max-w-md">
                  <h2 className="text-lg sm:text-xl font-black text-white">
                    {!progression.isPlanetUnified
                      ? 'ابتدا باید تمام سیاره را متحد کنید'
                      : 'ابتدا باید تمام سیارات منظومه شمسی را فتح کنید'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed tabular-nums">
                    {!progression.isPlanetUnified
                      ? 'برای سفر به ستارگان دوردست، ابتدا ۵ قاره سیاره خود و سپس ماه، مریخ و زهره را ضمیمه امپراتوری کنید.'
                      : `برای باز شدن مسیر آلفا قنطورس و سیارات ناشناخته، ابتدا ماه، مریخ و زهره را فتح یا ضمیمه کنید (${progression.conqueredSolarCount.toLocaleString('fa-IR')} از ۳ تکمیل شده).`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setActiveTab(progression.isPlanetUnified ? 'interstellar' : 'planet')
                  }
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-black transition-colors cursor-pointer"
                >
                  {progression.isPlanetUnified ? 'رفتن به گسترش بین‌سیاره‌ای' : 'رفتن به اتحاد سیاره'}
                </button>
              </div>
            ) : (
              <div>
                <div className="px-4 py-3 border-b border-slate-800 bg-[#0a0f24] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-purple-200">
                    مرحله ۳ · ستارگان دوردست، سیارات ناشناخته و هسته کهکشان
                  </span>
                  <span className="text-slate-300 tabular-nums">
                    {progression.conqueredGalacticCount.toLocaleString('fa-IR')} از{' '}
                    {progression.totalGalacticCount.toLocaleString('fa-IR')} فتح‌شده
                  </span>
                </div>

                <div className="relative w-full h-[500px] sm:h-[560px]">
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    <defs>
                      <linearGradient id="galactic-beam" x1="0%" y1="100%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#fbbf24" />
                        <stop offset="50%" stopColor="#14b8a6" />
                        <stop offset="100%" stopColor="#c084fc" />
                      </linearGradient>
                    </defs>

                    {GALACTIC_TIER_PLANETS.slice(0, -1).map((fromNode, idx) => {
                      const toNode = GALACTIC_TIER_PLANETS[idx + 1];
                      const pathD = buildCurvedSegmentPath(
                        fromNode.position,
                        toNode.position,
                        idx,
                      );
                      const bothConquered =
                        conqueredSet.has(fromNode.id) && conqueredSet.has(toNode.id);
                      const nextReady =
                        conqueredSet.has(fromNode.id) &&
                        !conqueredSet.has(toNode.id) &&
                        playerPower >= toNode.requiredPower &&
                        playerWisdom >= toNode.requiredWisdom;

                      return (
                        <path
                          key={`${fromNode.id}_${toNode.id}`}
                          d={pathD}
                          fill="none"
                          stroke={
                            bothConquered
                              ? 'url(#galactic-beam)'
                              : nextReady
                                ? '#fbbf24'
                                : '#334155'
                          }
                          strokeWidth={bothConquered ? 1.0 : 0.65}
                          strokeDasharray={bothConquered ? undefined : '2.2 1.8'}
                          strokeOpacity={bothConquered ? 0.95 : nextReady ? 0.85 : 0.6}
                          strokeLinecap="round"
                        />
                      );
                    })}
                  </svg>

                  {GALACTIC_TIER_PLANETS.map((node, idx) => {
                    const isConquered = conqueredSet.has(node.id);
                    const isActiveHere = activePlanetId === node.id;
                    const prevNode = idx > 0 ? GALACTIC_TIER_PLANETS[idx - 1] : null;
                    const isPrevConquered = !prevNode || conqueredSet.has(prevNode.id);
                    const meetsStats =
                      playerPower >= node.requiredPower && playerWisdom >= node.requiredWisdom;
                    const isReadyToAttack = !isConquered && isPrevConquered && meetsStats;
                    const isSelected = selectedNodeId === node.id;

                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedNodeId(node.id)}
                        aria-label={`${node.name} - ${
                          isConquered
                            ? 'فتح‌شده'
                            : isReadyToAttack
                              ? 'آماده حمله برای فتح'
                              : 'قفل'
                        }`}
                        className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5 cursor-pointer focus-visible:outline-none"
                        style={{
                          left: `${node.position.xPct}%`,
                          top: `${node.position.yPct}%`,
                          zIndex: isSelected ? 30 : 20,
                        }}
                      >
                        <div className="relative flex items-center justify-center">
                          {isConquered && node.visual.ringColor && (
                            <span
                              aria-hidden="true"
                              className="absolute -inset-2.5 rounded-full border border-white/25"
                              style={{
                                transform: 'rotate(-18deg) scaleY(0.45)',
                                borderColor: node.visual.ringColor,
                              }}
                            />
                          )}
                          <div
                            className={`relative rounded-full flex items-center justify-center transition-transform duration-200 group-hover:scale-105 group-focus-visible:ring-2 group-focus-visible:ring-amber-300 ${
                              isActiveHere
                                ? 'border-2 border-amber-300 ring-2 ring-amber-400/70'
                                : isConquered
                                  ? 'border-2 border-amber-300/90'
                                  : isReadyToAttack
                                    ? 'border-2 border-amber-400/90'
                                    : 'border-2 border-slate-600 grayscale opacity-75'
                            }`}
                            style={{
                              width: `${node.visual.sizePx}px`,
                              height: `${node.visual.sizePx}px`,
                              background: node.visual.surfaceGradient,
                              boxShadow: isConquered
                                ? `0 0 26px ${node.visual.primaryColor}88, inset -10px -10px 18px rgba(0,0,0,0.65)`
                                : isReadyToAttack
                                  ? '0 0 18px rgba(251, 191, 36, 0.45), inset -8px -8px 16px rgba(0,0,0,0.75)'
                                  : 'inset -8px -8px 16px rgba(0,0,0,0.85)',
                            }}
                          >
                            {!isConquered && (
                              <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center border ${
                                  isReadyToAttack
                                    ? 'bg-amber-400 text-slate-950 border-slate-950'
                                    : 'bg-slate-900/90 text-slate-300 border-slate-600'
                                }`}
                              >
                                <Lock className="w-4 h-4" aria-hidden="true" />
                              </div>
                            )}

                            {isConquered && (
                              <div className="w-6 h-6 rounded-full bg-emerald-400 text-slate-950 border-2 border-slate-950 flex items-center justify-center absolute -top-1 -right-1 shadow-md">
                                <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="text-center bg-[#060916]/90 border border-slate-700/80 px-2.5 py-1 rounded-lg shadow-md">
                          <div className="text-xs sm:text-sm font-extrabold text-white whitespace-nowrap">
                            {node.name}
                          </div>
                          <div
                            className={`text-[10px] font-bold whitespace-nowrap tabular-nums ${
                              isActiveHere
                                ? 'text-amber-300'
                                : isConquered
                                  ? 'text-emerald-300'
                                  : isReadyToAttack
                                    ? 'text-amber-300'
                                    : 'text-slate-400'
                            }`}
                          >
                            {isActiveHere
                              ? 'سیاره فعال ★'
                              : isConquered
                                ? 'فتح‌شده (کلیک برای ورود)'
                                : isReadyToAttack
                                  ? 'آماده حمله برای فتح'
                                  : `نیازمند ${node.requiredPower.toLocaleString('fa-IR')} قدرت`}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      {/* پنل جزئیات و عملیات برای گره انتخاب‌شده */}
      {selectedNode && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="galaxy-planet-panel-title"
          onClick={() => setSelectedNodeId(null)}
        >
          {(() => {
            const isConquered = conqueredSet.has(selectedNode.id);
            const prevNode = getPreviousNodeInTier(selectedNode);
            const isPrevConquered = !prevNode || conqueredSet.has(prevNode.id);

            const hasPower = playerPower >= selectedNode.requiredPower;
            const hasWisdom = playerWisdom >= selectedNode.requiredWisdom;

            const hasInterstellarTech =
              selectedNode.tier !== 'interstellar' || hasSpaceship || hasWisdom;

            const canAttack =
              !selectedNode.isHome &&
              !isConquered &&
              isPrevConquered &&
              hasPower &&
              (selectedNode.tier === 'interstellar' ? hasInterstellarTech : hasWisdom);

            const energyCost = selectedNode.unifyEnergyCost ?? 0;
            const goldCost = selectedNode.unifyGoldCost ?? 0;
            const hasUnifyResources = playerEnergy >= energyCost && gold >= goldCost;

            const canUnifyOrAnnex =
              Boolean(onUnifyOrAnnexNode) &&
              !selectedNode.isHome &&
              !isConquered &&
              (selectedNode.tier === 'planet'
                ? isPrevConquered && hasUnifyResources
                : selectedNode.tier === 'interstellar'
                  ? hasInterstellarTech && playerEnergy >= energyCost
                  : false);

            const powerPct =
              selectedNode.requiredPower > 0
                ? Math.min(100, Math.round((playerPower / selectedNode.requiredPower) * 100))
                : 100;
            const wisdomPct =
              selectedNode.requiredWisdom > 0
                ? Math.min(100, Math.round((playerWisdom / selectedNode.requiredWisdom) * 100))
                : 100;

            return (
              <div
                className="w-full sm:max-w-lg max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-2xl sm:rounded-2xl border border-slate-700 bg-[#0d1428] shadow-[0_24px_70px_rgba(0,0,0,0.85)] p-5 sm:p-6 space-y-5"
                onClick={(e) => e.stopPropagation()}
              >
                {/* هدر پنل */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-14 h-14 rounded-full border-2 shrink-0 flex items-center justify-center ${
                        isConquered ? 'border-emerald-300' : 'border-slate-600'
                      }`}
                      style={{
                        background: selectedNode.isHome
                          ? `radial-gradient(circle at 30% 28%, ${seedSkin.accentColor}, ${seedSkin.primaryColor} 58%, #070b18 100%)`
                          : selectedNode.visual.surfaceGradient,
                      }}
                    >
                      {!isConquered && <Lock className="w-5 h-5 text-white" aria-hidden="true" />}
                      {isConquered && <Check className="w-6 h-6 text-white" aria-hidden="true" />}
                    </div>

                    <div className="min-w-0">
                      <div className="text-xs font-bold text-amber-300">
                        {selectedNode.subtitle}
                      </div>
                      <h2
                        id="galaxy-planet-panel-title"
                        className="text-lg sm:text-xl font-black text-white truncate"
                      >
                        {selectedNode.isHome
                          ? `سیاره مادری (${planet.name})`
                          : selectedNode.name}
                      </h2>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(null)}
                    aria-label="بستن پنل"
                    className="relative z-50 w-10 h-10 min-h-9 min-w-9 inline-flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 shrink-0 cursor-pointer"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>

                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {selectedNode.description}
                </p>

                {/* مدافع */}
                {!selectedNode.isHome && (
                  <div className="p-3.5 rounded-xl bg-[#080d1c] border border-slate-800 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 text-rose-200 font-bold min-w-0">
                      <Shield className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        مدافع: {selectedNode.enemy.guardianName} (نژاد{' '}
                        {selectedNode.enemy.race})
                      </span>
                    </div>
                    <span className="font-black text-rose-300 tabular-nums shrink-0">
                      HP {selectedNode.enemy.baseHp.toLocaleString('fa-IR')}
                    </span>
                  </div>
                )}

                {/* شرایط فتح */}
                {!selectedNode.isHome && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs sm:text-sm font-extrabold text-amber-300">
                      شرایط فتح یا اتحاد
                    </h3>

                    {!isPrevConquered && prevNode && (
                      <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/60 text-xs font-bold text-rose-200">
                        ابتدا باید مرحله قبلی یعنی «{prevNode.name}» را فتح یا متحد کنید.
                      </div>
                    )}

                    {selectedNode.tier === 'interstellar' && (
                      <div
                        className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
                          hasInterstellarTech
                            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                            : 'bg-[#080d1c] border-amber-500/40 text-amber-200'
                        }`}
                      >
                        <span>دسترسی فضایی: ساخت سفینه یا {selectedNode.requiredWisdom.toLocaleString('fa-IR')} {wisdomLabel}</span>
                        <span>{hasInterstellarTech ? '✓ محیا' : 'قفل'}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs tabular-nums">
                      <div
                        className={`p-3 rounded-xl border space-y-1.5 ${
                          hasPower
                            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-100'
                            : 'bg-[#080d1c] border-slate-700 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span>{powerLabel} نبرد</span>
                          <span className="font-black">
                            {playerPower.toLocaleString('fa-IR')} /{' '}
                            {selectedNode.requiredPower.toLocaleString('fa-IR')}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              hasPower ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                            style={{ width: `${powerPct}%` }}
                          />
                        </div>
                      </div>

                      {selectedNode.requiredWisdom > 0 && (
                        <div
                          className={`p-3 rounded-xl border space-y-1.5 ${
                            hasWisdom
                              ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-100'
                              : 'bg-[#080d1c] border-slate-700 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span>{wisdomLabel}</span>
                            <span className="font-black">
                              {playerWisdom.toLocaleString('fa-IR')} /{' '}
                              {selectedNode.requiredWisdom.toLocaleString('fa-IR')}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                hasWisdom ? 'bg-emerald-400' : 'bg-cyan-400'
                              }`}
                              style={{ width: `${wisdomPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* پاداش */}
                {!selectedNode.isHome && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs sm:text-sm font-extrabold text-emerald-300 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>پاداش فتح / ضمیمه</span>
                    </h3>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-extrabold tabular-nums">
                      <div className="p-2.5 rounded-xl bg-emerald-950/45 border border-emerald-500/45 text-emerald-200 text-center">
                        <div className="flex items-center justify-center gap-1 text-[11px] opacity-85">
                          <Users className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{popLabel}</span>
                        </div>
                        <div className="text-sm font-black mt-0.5">
                          +{selectedNode.rewards.population.toLocaleString('fa-IR')}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-[#080d1c] border border-slate-700 text-sky-200 text-center">
                        <div className="text-[11px] opacity-85">{energyLabel}</div>
                        <div className="text-sm font-black mt-0.5">
                          +{selectedNode.rewards.energy.toLocaleString('fa-IR')}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-[#080d1c] border border-slate-700 text-yellow-200 text-center">
                        <div className="text-[11px] opacity-85">سکه طلا</div>
                        <div className="text-sm font-black mt-0.5">
                          +{selectedNode.rewards.gold.toLocaleString('fa-IR')}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-[#080d1c] border border-slate-700 text-cyan-200 text-center">
                        <div className="text-[11px] opacity-85">الماس</div>
                        <div className="text-sm font-black mt-0.5">
                          +{selectedNode.rewards.diamonds.toLocaleString('fa-IR')} 💎
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* اکوسیستم اختصاصی سیاره در صورت فتح/استعمار */}
                {(() => {
                  const targetPlanetId = selectedNode.isHome ? HOME_PLANET_ID : selectedNode.id;
                  const ownedData = ownedPlanets?.[targetPlanetId];
                  if (!ownedData) return null;
                  const eco = getPlanetEcosystem(ownedData.seedId);
                  return (
                    <div className="p-3.5 rounded-xl bg-sky-950/45 border border-sky-400/45 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-sky-200">
                          {eco.landmark.icon} اکوسیستم اختصاصی: {eco.themeTitle}
                        </span>
                        <span className="text-[10px] font-bold text-amber-300">
                          {eco.landmark.name}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        {eco.landmark.description}
                      </p>
                    </div>
                  );
                })()}

                {/* دکمه‌های عملیات */}
                <div className="space-y-2.5 pt-1">
                  {selectedNode.isHome ? (
                    <div className="space-y-2.5">
                      <div className="min-h-[44px] w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-sky-950/60 border border-sky-400/50 text-xs sm:text-sm font-extrabold text-sky-200">
                        <Check className="w-4 h-4" aria-hidden="true" />
                        <span>سیاره مادری پایگاه مرکزی امپراتوری شماست</span>
                      </div>
                      {onSelectActivePlanet && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectActivePlanet(HOME_PLANET_ID);
                            setSelectedNodeId(null);
                            onClose();
                          }}
                          className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-black transition-colors cursor-pointer"
                        >
                          <Rocket className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {activePlanetId === HOME_PLANET_ID
                              ? 'مشاهده دنیای سه‌بعدی سیاره مادری'
                              : 'سفر و مدیریت سیاره مادری'}
                          </span>
                        </button>
                      )}
                    </div>
                  ) : isConquered ? (
                    <div className="space-y-2.5">
                      <div className="min-h-[44px] w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-950/70 border border-emerald-400/60 text-xs sm:text-sm font-extrabold text-emerald-200">
                        <Check className="w-4 h-4" aria-hidden="true" />
                        <span>این منطقه به امپراتوری شما پیوسته و پاداش آن دریافت شده است</span>
                      </div>
                      {isStandalonePlanetId(selectedNode.id) && onSelectActivePlanet && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectActivePlanet(selectedNode.id);
                            setSelectedNodeId(null);
                            onClose();
                          }}
                          className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-400 to-cyan-300 hover:from-sky-300 hover:to-cyan-200 text-slate-950 text-sm font-black transition-all cursor-pointer shadow-[0_0_24px_rgba(56,189,248,0.3)]"
                        >
                          <Rocket className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {activePlanetId === selectedNode.id
                              ? `در حال حاضر در ${selectedNode.name} هستید · ورود به نقشه ۳بعدی`
                              : `سفر و مدیریت دنیای سه‌بعدی ${selectedNode.name}`}
                          </span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* دکمه نبرد */}
                      <button
                        type="button"
                        disabled={!canAttack}
                        onClick={() => {
                          setSelectedNodeId(null);
                          onAttackPlanet(selectedNode);
                        }}
                        className={`min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-black transition-all ${
                          canAttack
                            ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.3)] cursor-pointer'
                            : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                        }`}
                      >
                        {canAttack ? (
                          <>
                            <Swords className="w-4 h-4" aria-hidden="true" />
                            <span>حمله برای فتح</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-4 h-4" aria-hidden="true" />
                            <span className="tabular-nums">
                              {!isPrevConquered
                                ? 'ابتدا مرحله قبلی را تکمیل کنید'
                                : !hasInterstellarTech
                                  ? `نیازمند سفینه یا ${selectedNode.requiredWisdom.toLocaleString('fa-IR')} دانش`
                                  : !hasPower
                                    ? `نیازمند ${selectedNode.requiredPower.toLocaleString('fa-IR')} قدرت برای نبرد`
                                    : `نیازمند ${selectedNode.requiredWisdom.toLocaleString('fa-IR')} دانش`}
                            </span>
                          </>
                        )}
                      </button>

                      {/* دکمه اتحاد مسالمت‌آمیز با منابع (تب ۱) یا ضمیمه‌سازی مداری (تب ۲) */}
                      {(selectedNode.tier === 'planet' || selectedNode.tier === 'interstellar') &&
                        onUnifyOrAnnexNode && (
                          <button
                            type="button"
                            disabled={!canUnifyOrAnnex}
                            onClick={() => {
                              setSelectedNodeId(null);
                              onUnifyOrAnnexNode(selectedNode);
                            }}
                            className={`min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-black transition-all tabular-nums ${
                              canUnifyOrAnnex
                                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                                : 'bg-slate-900 text-slate-400 border border-slate-700 cursor-not-allowed'
                            }`}
                          >
                            {selectedNode.tier === 'planet' ? (
                              <Handshake className="w-4 h-4 shrink-0" aria-hidden="true" />
                            ) : (
                              <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
                            )}
                            <span>
                              {selectedNode.tier === 'planet'
                                ? `اتحاد مسالمت‌آمیز (${energyCost.toLocaleString('fa-IR')} ${energyLabel} + ${goldCost.toLocaleString('fa-IR')} طلا)`
                                : `ضمیمه به امپراتوری (${energyCost.toLocaleString('fa-IR')} ${energyLabel})`}
                            </span>
                          </button>
                        )}
                    </>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
