import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  calculateTechEvolutionBonuses,
  getProjectedResourceGain,
  getTechUpgradeCost,
  isTechUnlocked,
  TechBranch,
  TechNodeState,
  TechRarity,
  TechResourceBag,
} from '../utils/techEvolutionEngine';
import { TechTreeVisualization } from './TechTreeVisualization';

export interface TechEvolutionPanelProps {
  nodes: TechNodeState[];
  resources: TechResourceBag;
  onResearchNode: (nodeId: string) => void;
}

export interface ResearchParticle {
  id: number;
  dx: number;
  dy: number;
  color: string;
  size: number;
}

type FilterTab = 'all' | TechBranch;

const RARITY_LABELS: Record<TechRarity, { label: string; badgeClass: string }> = {
  common: {
    label: 'معمولی',
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-600/60',
  },
  advanced: {
    label: 'پیشرفته',
    badgeClass: 'bg-cyan-950/70 text-cyan-300 border-cyan-500/40',
  },
  rare: {
    label: 'نادر',
    badgeClass: 'bg-purple-950/70 text-purple-300 border-purple-500/40',
  },
  mythic: {
    label: 'افسانه‌ای',
    badgeClass: 'bg-amber-950/80 text-amber-300 border-amber-500/50',
  },
};

const BRANCH_TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'همه' },
  { id: 'weapons', label: 'تسلیحات' },
  { id: 'armor', label: 'زره و دفاع' },
  { id: 'rare_tech', label: 'فناوری نادر' },
];

const PARTICLE_COLORS = ['#818cf8', '#34d399', '#fbbf24', '#38bdf8', '#c084fc', '#fb7185'];

/**
 * Triggers a gentle haptic feedback pattern on supported devices when a technology node is researched.
 */
export function triggerTechResearchHaptics(
  nav: { vibrate?: (pattern: number | number[]) => boolean } | undefined =
    typeof navigator !== 'undefined' ? navigator : undefined
): boolean {
  try {
    if (nav && typeof nav.vibrate === 'function') {
      return Boolean(nav.vibrate([30, 20, 50]));
    }
  } catch {
    // Ignore errors on browsers/environments where vibrate is restricted
  }
  return false;
}

/**
 * Generates deterministic radial particle vectors for the tech research celebration effect.
 */
export function createResearchParticleBurst(count = 10): ResearchParticle[] {
  const safeCount = Math.max(4, Math.min(24, Math.floor(count)));
  return Array.from({ length: safeCount }, (_, idx) => {
    const angle = (idx / safeCount) * Math.PI * 2;
    const distance = 22 + (idx % 3) * 10;
    return {
      id: idx,
      dx: Number((Math.cos(angle) * distance).toFixed(2)),
      dy: Number((Math.sin(angle) * distance).toFixed(2)),
      color: PARTICLE_COLORS[idx % PARTICLE_COLORS.length],
      size: idx % 2 === 0 ? 6 : 4,
    };
  });
}

export const TechEvolutionPanel: React.FC<TechEvolutionPanelProps> = ({
  nodes,
  resources,
  onResearchNode,
}) => {
  const [activeBranch, setActiveBranch] = useState<FilterTab>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [celebratingNodeId, setCelebratingNodeId] = useState<string | null>(null);
  const [celebrationTick, setCelebrationTick] = useState<number>(0);

  const prevLevelsRef = useRef<Record<string, number>>({});
  const lastCelebratedLevelRef = useRef<Record<string, number>>({});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const safeNodes = useMemo(() => (Array.isArray(nodes) ? nodes : []), [nodes]);
  const bonuses = useMemo(() => calculateTechEvolutionBonuses(safeNodes), [safeNodes]);
  const projectedGain = useMemo(() => getProjectedResourceGain(safeNodes), [safeNodes]);
  const particles = useMemo(() => createResearchParticleBurst(10), []);

  const triggerCelebration = useCallback((nodeId: string, newLevel?: number) => {
    if (newLevel !== undefined) {
      lastCelebratedLevelRef.current[nodeId] = newLevel;
    }
    triggerTechResearchHaptics();
    setCelebratingNodeId(nodeId);
    setCelebrationTick((prev) => prev + 1);

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setCelebratingNodeId(null);
    }, 950);
  }, []);

  // Detect external level increments on nodes and trigger subtle animation + haptics
  useEffect(() => {
    const prevLevels = prevLevelsRef.current;
    let upgradedId: string | null = null;
    let upgradedLevel = 0;

    for (const node of safeNodes) {
      if (!node) continue;
      const prevLevel = prevLevels[node.id];
      if (
        prevLevel !== undefined &&
        node.level > prevLevel &&
        lastCelebratedLevelRef.current[node.id] !== node.level
      ) {
        upgradedId = node.id;
        upgradedLevel = node.level;
      }
      prevLevels[node.id] = node.level;
    }

    if (upgradedId) {
      triggerCelebration(upgradedId, upgradedLevel);
    }
  }, [safeNodes, triggerCelebration]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleResearchClick = useCallback(
    (node: TechNodeState) => {
      const unlocked = isTechUnlocked(node, safeNodes);
      const isMaxed = node.level >= node.maxLevel;
      const cost = getTechUpgradeCost(node);
      const canAfford =
        (resources?.materials ?? 0) >= cost.materials &&
        (resources?.energy ?? 0) >= cost.energy &&
        (resources?.gold ?? 0) >= cost.gold;

      if (unlocked && !isMaxed && canAfford) {
        triggerCelebration(node.id, node.level + 1);
      }
      onResearchNode(node.id);
    },
    [safeNodes, resources, onResearchNode, triggerCelebration]
  );

  const filteredNodes = useMemo(() => {
    if (activeBranch === 'all') return safeNodes;
    return safeNodes.filter((node) => node.branch === activeBranch);
  }, [safeNodes, activeBranch]);

  const nodeNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const node of safeNodes) {
      map[node.id] = node.nameFa;
    }
    return map;
  }, [safeNodes]);

  return (
    <div dir="rtl" className="space-y-3 text-right text-slate-100">
      {/* خلاصه بونوس‌های فناوری */}
      <div className="rounded-xl border border-indigo-500/30 bg-slate-900/80 p-3 shadow-md">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-bold text-indigo-300">خلاصه بونوس‌های فناوری</h3>
          <span className="rounded-md bg-indigo-950/80 px-2 py-0.5 text-[11px] text-indigo-200 border border-indigo-500/30">
            فناوری‌های نادر: {bonuses.rareTechCount}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
          <div className="rounded-lg bg-slate-950/70 p-2 border border-slate-800">
            <div className="text-[11px] text-slate-400">ضریب قدرت تسلیحات</div>
            <div className="mt-0.5 font-bold text-rose-300">
              ×{bonuses.weaponPowerMultiplier.toFixed(2)}
            </div>
          </div>
          <div className="rounded-lg bg-slate-950/70 p-2 border border-slate-800">
            <div className="text-[11px] text-slate-400">کاهش آسیب زره</div>
            <div className="mt-0.5 font-bold text-emerald-300">
              %{Math.round(bonuses.armorMitigationBonus * 100)}
            </div>
          </div>
          <div className="rounded-lg bg-slate-950/70 p-2 border border-slate-800">
            <div className="text-[11px] text-slate-400">بهره‌وری سپر</div>
            <div className="mt-0.5 font-bold text-cyan-300">
              %{Math.round(bonuses.shieldEfficiencyBonus * 100)}
            </div>
          </div>
          <div className="rounded-lg bg-slate-950/70 p-2 border border-slate-800">
            <div className="text-[11px] text-slate-400">ضریب تولید منابع</div>
            <div className="mt-0.5 font-bold text-amber-300">
              ×{bonuses.resourceYieldMultiplier.toFixed(2)}
            </div>
          </div>
        </div>

        {/* پیش‌بینی افزایش تولید منابع بر اساس سطوح پژوهش‌شده */}
        <div
          data-testid="projected-resource-gain"
          className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-slate-950/60 px-3 py-1.5 text-[11px]"
        >
          <span className="font-medium text-slate-400">
            پیش‌بینی افزایش تولید منابع (در هر چرخه):
          </span>
          <div className="flex flex-wrap items-center gap-3 font-semibold">
            <span className="text-slate-200">مواد: +{projectedGain.materials}</span>
            <span className="text-cyan-300">انرژی: +{projectedGain.energy}</span>
            <span className="text-amber-300">طلا: +{projectedGain.gold}</span>
          </div>
        </div>
      </div>

      {/* نمودار تعاملی درخت فناوری با D3 */}
      <TechTreeVisualization
        nodes={safeNodes}
        resources={resources}
        selectedNodeId={selectedNodeId}
        onSelectNode={setSelectedNodeId}
        onResearchNode={(nodeId) => {
          const target = safeNodes.find((n) => n.id === nodeId);
          if (target) {
            handleResearchClick(target);
          } else {
            onResearchNode(nodeId);
          }
        }}
      />

      {/* فیلتر شاخه‌ها */}
      <div className="flex flex-wrap gap-1.5">
        {BRANCH_TABS.map((tab) => {
          const isActive = activeBranch === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveBranch(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors border ${
                isActive
                  ? 'bg-indigo-600 text-white border-indigo-400'
                  : 'bg-slate-900/70 text-slate-300 border-slate-700/70 hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* کارت‌های فناوری */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {filteredNodes.map((node) => {
          const unlocked = isTechUnlocked(node, safeNodes);
          const isMaxed = node.level >= node.maxLevel;
          const cost = getTechUpgradeCost(node);
          const canAfford =
            (resources?.materials ?? 0) >= cost.materials &&
            (resources?.energy ?? 0) >= cost.energy &&
            (resources?.gold ?? 0) >= cost.gold;
          const rarityMeta = RARITY_LABELS[node.rarity] ?? RARITY_LABELS.common;
          const prereqName = node.prerequisiteId ? nodeNameById[node.prerequisiteId] : undefined;
          const isCelebrating = celebratingNodeId === node.id;

          return (
            <div
              key={node.id}
              data-testid={`tech-node-card-${node.id}`}
              className={`relative overflow-hidden flex flex-col justify-between rounded-xl border p-3 transition-all duration-300 ${
                isCelebrating
                  ? 'border-emerald-400/90 bg-slate-900/95 shadow-lg shadow-emerald-500/20 scale-[1.01]'
                  : unlocked
                  ? 'border-slate-700/80 bg-slate-900/85'
                  : 'border-slate-800/70 bg-slate-950/60 opacity-80'
              }`}
            >
              {/* افکت ذرات و انیمیشن ظریف هنگام ارتقای موفق فناوری */}
              {isCelebrating && (
                <div
                  key={`burst-${celebrationTick}`}
                  data-testid="tech-research-particles"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                >
                  <div className="absolute inset-0 animate-pulse bg-gradient-to-r from-indigo-500/15 via-emerald-400/15 to-amber-400/15" />
                  {particles.map((p) => (
                    <span
                      key={p.id}
                      className="tech-particle-dot absolute left-1/2 top-1/2 rounded-full opacity-90 transition-transform duration-700 ease-out"
                      style={{
                        width: `${p.size}px`,
                        height: `${p.size}px`,
                        backgroundColor: p.color,
                        boxShadow: `0 0 8px ${p.color}`,
                        transform: `translate(calc(-50% + ${p.dx}px), calc(-50% + ${p.dy}px))`,
                      }}
                    />
                  ))}
                </div>
              )}

              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-sm font-bold text-slate-100">{node.nameFa}</h4>
                    {isCelebrating && (
                      <span
                        data-testid="tech-upgrade-sparkle"
                        className="inline-flex items-center rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 animate-bounce"
                      >
                        ✨ ارتقا یافت
                      </span>
                    )}
                  </div>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${rarityMeta.badgeClass}`}
                  >
                    {rarityMeta.label}
                  </span>
                </div>

                <p className="mt-1 text-xs leading-relaxed text-slate-400">{node.descriptionFa}</p>

                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-300">
                  <span>
                    سطح {node.level} از {node.maxLevel}
                  </span>
                  {!unlocked && prereqName && (
                    <span className="text-amber-400">پیش‌نیاز: {prereqName}</span>
                  )}
                </div>

                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all duration-500 ${
                      isCelebrating ? 'bg-emerald-400' : 'bg-indigo-500'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.round((node.level / Math.max(1, node.maxLevel)) * 100))}%`,
                    }}
                  />
                </div>
              </div>

              <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                {isMaxed ? (
                  <span className="text-xs font-semibold text-emerald-400">تکمیل شده</span>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                    <span>مواد: {cost.materials}</span>
                    <span>انرژی: {cost.energy}</span>
                    <span>طلا: {cost.gold}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!unlocked || isMaxed || !canAfford}
                  onClick={() => handleResearchClick(node)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                    !unlocked || isMaxed || !canAfford
                      ? 'cursor-not-allowed bg-slate-800 text-slate-500'
                      : 'bg-indigo-600 text-white hover:bg-indigo-500 active:scale-95'
                  }`}
                >
                  {isMaxed ? 'حداکثر سطح' : 'پژوهش / ارتقا'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TechEvolutionPanel;
