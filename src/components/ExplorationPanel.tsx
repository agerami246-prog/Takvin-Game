import React, { useEffect, useMemo, useRef, useState } from 'react';
import { axisLeft, easeCubicOut, scaleBand, scaleLinear, select } from 'd3';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Flag,
  Globe2,
  MapPin,
  Radar,
  Rocket,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  EXPLORATION_RISK_PROFILES,
  EXPLORATION_SECTOR_RISKS,
  createExplorationLogSummary,
  estimateExpeditionSuccessRate,
  type CivilizationDisposition,
  type DiscoveredPlanet,
  type DiscoveryType,
  type ExplorationOutcome,
  type ExplorationRewards,
  type ExplorationSectorRisk,
} from '../utils/explorationEngine';
import {
  calculateFleetStats,
  type FleetAggregateStats,
  type FleetState,
} from '../utils/fleetEngine';
import {
  type ShipClass,
  type SpaceshipState,
} from '../utils/spaceshipEngine';

export interface ExplorationPanelProps {
  fleets: FleetState[];
  ships: SpaceshipState[];
  outcomes: ExplorationOutcome[];
  discoveredPlanets: DiscoveredPlanet[];
  onLaunchExploration: (fleetId: string, risk: ExplorationSectorRisk) => void;
  onColonizeDiscoveredPlanet?: (planetId: string) => void;
}

type RewardKey = keyof ExplorationRewards;

const REWARD_KEYS: readonly RewardKey[] = [
  'food',
  'materials',
  'energy',
  'gold',
  'knowledge',
] as const;

interface RewardMeta {
  labelFa: string;
  chipClass: string;
  valueClass: string;
}

const REWARD_META: Record<RewardKey, RewardMeta> = {
  food: {
    labelFa: 'غذا',
    chipClass: 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200',
    valueClass: 'text-emerald-300',
  },
  materials: {
    labelFa: 'مصالح',
    chipClass: 'border-orange-400/25 bg-orange-500/10 text-orange-200',
    valueClass: 'text-orange-300',
  },
  energy: {
    labelFa: 'انرژی',
    chipClass: 'border-sky-400/25 bg-sky-500/10 text-sky-200',
    valueClass: 'text-sky-300',
  },
  gold: {
    labelFa: 'طلا',
    chipClass: 'border-amber-400/25 bg-amber-500/10 text-amber-200',
    valueClass: 'text-amber-300',
  },
  knowledge: {
    labelFa: 'دانش',
    chipClass: 'border-indigo-400/25 bg-indigo-500/10 text-indigo-200',
    valueClass: 'text-indigo-300',
  },
};

interface RiskMeta {
  labelFa: string;
  descriptionFa: string;
  activeClass: string;
  textClass: string;
  barColor: string;
}

const SECTOR_RISK_META: Record<ExplorationSectorRisk, RiskMeta> = {
  low: {
    labelFa: 'کم‌خطر',
    descriptionFa: 'مناطق نزدیک و ایمن',
    activeClass: 'border-emerald-400/70 bg-emerald-500/15 text-emerald-100',
    textClass: 'text-emerald-300',
    barColor: '#34d399',
  },
  medium: {
    labelFa: 'متوسط',
    descriptionFa: 'تعادل خطر و پاداش',
    activeClass: 'border-sky-400/70 bg-sky-500/15 text-sky-100',
    textClass: 'text-sky-300',
    barColor: '#38bdf8',
  },
  high: {
    labelFa: 'پرخطر',
    descriptionFa: 'مناطق ناشناخته با منابع غنی',
    activeClass: 'border-amber-400/70 bg-amber-500/15 text-amber-100',
    textClass: 'text-amber-300',
    barColor: '#fbbf24',
  },
  extreme: {
    labelFa: 'مرگبار',
    descriptionFa: 'اعماق فضا با بیشترین پاداش',
    activeClass: 'border-rose-400/70 bg-rose-500/15 text-rose-100',
    textClass: 'text-rose-300',
    barColor: '#fb7185',
  },
};

interface DiscoveryTypeMeta {
  labelFa: string;
  textClass: string;
  Icon: LucideIcon;
}

const DISCOVERY_TYPE_META: Record<DiscoveryType, DiscoveryTypeMeta> = {
  habitable_planet: {
    labelFa: 'سیاره زیست‌پذیر',
    textClass: 'text-emerald-300',
    Icon: Globe2,
  },
  resource_anomaly: {
    labelFa: 'ناهنجاری منابع',
    textClass: 'text-sky-300',
    Icon: Radar,
  },
  ancient_relic: {
    labelFa: 'یادگار باستانی',
    textClass: 'text-indigo-300',
    Icon: Sparkles,
  },
  independent_civilization: {
    labelFa: 'تمدن مستقل',
    textClass: 'text-amber-300',
    Icon: Users,
  },
  cosmic_hazard: {
    labelFa: 'خطر کیهانی',
    textClass: 'text-rose-300',
    Icon: AlertTriangle,
  },
};

const DISPOSITION_META: Record<
  CivilizationDisposition,
  { labelFa: string; textClass: string }
> = {
  friendly: { labelFa: 'دوستانه', textClass: 'text-emerald-300' },
  neutral: { labelFa: 'بی‌طرف', textClass: 'text-slate-300' },
  hostile: { labelFa: 'خصمانه', textClass: 'text-rose-300' },
};

const BIOME_LABELS_FA: Record<string, string> = {
  temperate: 'معتدل',
  forest: 'جنگلی',
  ocean: 'اقیانوسی',
  oceanic: 'اقیانوسی',
  polar: 'قطبی',
  tundra: 'قطبی',
  icy: 'قطبی',
  volcanic: 'آتشفشانی',
  desert: 'بیابانی',
  mountain: 'کوهستانی',
  alpine: 'کوهستانی',
  exotic: 'شگفت‌انگیز',
};

const SHIP_CLASS_LABELS_FA: Record<ShipClass, string> = {
  scout: 'پیشاهنگ',
  freighter: 'باری',
  corvette: 'ناوچه رزمی',
  colony_ship: 'استعمارگر',
  dreadnought: 'رزم‌ناو سنگین',
};

const DEFAULT_VISIBLE_LOG_COUNT = 6;

interface RiskSuccessDatum {
  risk: ExplorationSectorRisk;
  labelFa: string;
  total: number;
  successful: number;
  successRate: number;
  avgHullDamagePercent: number;
}

interface FleetPlanetRecommendation {
  planet: DiscoveredPlanet;
  suitabilityScore: number;
  matchedRisk: ExplorationSectorRisk;
  safeHazardCap: number;
  reasonFa: string;
}

function formatNumberFa(value: number): string {
  if (!Number.isFinite(value)) return '۰';
  return Math.round(value).toLocaleString('fa-IR');
}

function formatMultiplierFa(value: number): string {
  if (!Number.isFinite(value)) return '×۱';
  return `×${value.toLocaleString('fa-IR', { maximumFractionDigits: 2 })}`;
}

function getBiomeLabelFa(biome: string): string {
  const key = typeof biome === 'string' ? biome.trim().toLowerCase() : '';
  return BIOME_LABELS_FA[key] ?? (biome || 'ناشناخته');
}

function getSuccessRateMeta(percent: number): {
  labelFa: string;
  badgeClass: string;
  barFillClass: string;
} {
  if (percent >= 75) {
    return {
      labelFa: 'مطلوب',
      badgeClass: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
      barFillClass: 'fill-emerald-400',
    };
  }
  if (percent >= 50) {
    return {
      labelFa: 'متعادل',
      badgeClass: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
      barFillClass: 'fill-amber-400',
    };
  }
  return {
    labelFa: 'پرریسک',
    badgeClass: 'border-rose-400/45 bg-rose-500/15 text-rose-200',
    barFillClass: 'fill-rose-400',
  };
}

function getHazardLevelMeta(hazardLevel: number): {
  labelFa: string;
  textClass: string;
} {
  if (hazardLevel >= 65) {
    return { labelFa: 'زیاد', textClass: 'text-rose-300' };
  }
  if (hazardLevel >= 35) {
    return { labelFa: 'متوسط', textClass: 'text-amber-300' };
  }
  return { labelFa: 'کم', textClass: 'text-emerald-300' };
}

function getPositiveRewardEntries(
  rewards: ExplorationRewards | undefined,
): Array<{ key: RewardKey; amount: number }> {
  if (!rewards) return [];
  const entries: Array<{ key: RewardKey; amount: number }> = [];
  for (const key of REWARD_KEYS) {
    const raw = rewards[key];
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
      entries.push({ key, amount: Math.floor(raw) });
    }
  }
  return entries;
}

function isOutcomeSuccessful(outcome: ExplorationOutcome): boolean {
  if (outcome.discoveryType === 'cosmic_hazard') {
    return false;
  }
  if (
    outcome.discoveryType === 'independent_civilization' &&
    outcome.civilizationContact?.disposition === 'hostile'
  ) {
    return false;
  }
  return true;
}

function buildRiskSuccessData(
  outcomes: readonly ExplorationOutcome[],
): RiskSuccessDatum[] {
  const buckets = new Map<
    ExplorationSectorRisk,
    { total: number; successful: number; damageSum: number }
  >();

  for (const risk of EXPLORATION_SECTOR_RISKS) {
    buckets.set(risk, { total: 0, successful: 0, damageSum: 0 });
  }

  for (const outcome of outcomes) {
    const bucket = buckets.get(outcome.sectorRisk);
    if (!bucket) continue;
    bucket.total += 1;
    if (isOutcomeSuccessful(outcome)) {
      bucket.successful += 1;
    }
    const safeDamage =
      typeof outcome.hullDamageRatio === 'number' &&
      Number.isFinite(outcome.hullDamageRatio)
        ? Math.max(0, outcome.hullDamageRatio)
        : 0;
    bucket.damageSum += safeDamage;
  }

  return EXPLORATION_SECTOR_RISKS.map((risk) => {
    const stats = buckets.get(risk) ?? {
      total: 0,
      successful: 0,
      damageSum: 0,
    };
    const successRate =
      stats.total > 0
        ? Math.round((stats.successful / stats.total) * 100)
        : 0;
    const avgHullDamagePercent =
      stats.total > 0
        ? Math.round((stats.damageSum / stats.total) * 100)
        : 0;

    return {
      risk,
      labelFa: SECTOR_RISK_META[risk].labelFa,
      total: stats.total,
      successful: stats.successful,
      successRate,
      avgHullDamagePercent,
    };
  });
}

function mapHazardToSectorRisk(hazardLevel: number): ExplorationSectorRisk {
  if (hazardLevel < 30) return 'low';
  if (hazardLevel < 55) return 'medium';
  if (hazardLevel < 80) return 'high';
  return 'extreme';
}

function recommendOptimalPlanetForFleet(
  stats: FleetAggregateStats,
  fleetShips: readonly SpaceshipState[],
  discoveredPlanets: readonly DiscoveredPlanet[],
): FleetPlanetRecommendation | null {
  const candidates = discoveredPlanets.filter((planet) => !planet.colonized);
  if (candidates.length === 0 || stats.shipCount <= 0) {
    return null;
  }

  const avgArmor =
    fleetShips.length > 0
      ? fleetShips.reduce(
          (sum, ship) =>
            sum +
            (typeof ship.armorRating === 'number' &&
            Number.isFinite(ship.armorRating)
              ? Math.max(0, ship.armorRating)
              : 0),
          0,
        ) / fleetShips.length
      : 0;

  const hpMultiplier = 0.45 + 0.55 * Math.max(0, Math.min(1, stats.averageHpRatio));
  const effectivePower =
    Math.max(0, stats.totalCombatPower) * hpMultiplier + avgArmor * 1.5;

  // Calibrated hazard handling threshold (0..100) aligned with exploration risk power tiers
  const safeHazardCap = Math.min(
    100,
    Math.round(100 * (effectivePower / (effectivePower + 260))),
  );

  let best: FleetPlanetRecommendation | null = null;

  for (const planet of candidates) {
    const richness = Math.max(
      0,
      Math.min(100, Number.isFinite(planet.richness) ? planet.richness : 0),
    );
    const hazard = Math.max(
      0,
      Math.min(100, Number.isFinite(planet.hazardLevel) ? planet.hazardLevel : 0),
    );
    const distance = Math.max(
      0,
      Number.isFinite(planet.distance) ? planet.distance : 0,
    );

    const excessHazard = Math.max(0, hazard - safeHazardCap);
    const safetyScore =
      excessHazard === 0
        ? Math.max(20, 100 - hazard * 0.28)
        : Math.max(4, 100 - hazard * 0.28 - excessHazard * 1.65);

    const distanceScore = Math.max(0, 100 - distance * 0.25);

    const suitabilityScore = Math.max(
      0,
      Math.min(
        100,
        Math.round(richness * 0.52 + safetyScore * 0.4 + distanceScore * 0.08),
      ),
    );

    const matchedRisk = mapHazardToSectorRisk(hazard);

    let reasonFa: string;
    if (excessHazard === 0 && richness >= 70) {
      reasonFa = `غنای منابع بالا (${formatNumberFa(richness)}٪) با سطح خطر مهارپذیر (${formatNumberFa(hazard)}٪) کاملاً متناسب با قدرت این ناوگان است.`;
    } else if (excessHazard === 0) {
      reasonFa = `تعادل بهینه میان غنای منابع (${formatNumberFa(richness)}٪) و ریسک کم (${formatNumberFa(hazard)}٪) برای توان فعلی ناوگان.`;
    } else {
      reasonFa = `بهترین نسبت منابع (${formatNumberFa(richness)}٪) به خطر (${formatNumberFa(hazard)}٪) در میان مقاصد موجود؛ تعمیر یا تقویت ناوگان ایمنی را افزایش می‌دهد.`;
    }

    if (
      best === null ||
      suitabilityScore > best.suitabilityScore ||
      (suitabilityScore === best.suitabilityScore &&
        (richness > best.planet.richness ||
          (richness === best.planet.richness &&
            hazard < best.planet.hazardLevel)))
    ) {
      best = {
        planet,
        suitabilityScore,
        matchedRisk,
        safeHazardCap,
        reasonFa,
      };
    }
  }

  return best;
}

interface RiskSuccessBarChartProps {
  outcomes: readonly ExplorationOutcome[];
}

const RiskSuccessBarChart: React.FC<RiskSuccessBarChartProps> = ({
  outcomes,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [hoveredRisk, setHoveredRisk] = useState<ExplorationSectorRisk | null>(
    null,
  );

  const chartData = useMemo(() => buildRiskSuccessData(outcomes), [outcomes]);
  const totalMissions = outcomes.length;

  const activeDatum = useMemo(() => {
    if (!hoveredRisk) return null;
    return chartData.find((d) => d.risk === hoveredRisk) ?? null;
  }, [chartData, hoveredRisk]);

  useEffect(() => {
    const svgElement = svgRef.current;
    if (!svgElement) return;

    const svg = select(svgElement);
    svg.selectAll('*').remove();

    const width = 560;
    const height = 216;
    const margin = { top: 26, right: 18, bottom: 44, left: 46 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const root = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = scaleBand<ExplorationSectorRisk>()
      .domain([...EXPLORATION_SECTOR_RISKS])
      .range([0, innerWidth])
      .padding(0.36);

    const yScale = scaleLinear().domain([0, 100]).range([innerHeight, 0]);

    // Horizontal gridlines
    const yTicks = [0, 25, 50, 75, 100];
    root
      .append('g')
      .attr('class', 'grid-lines')
      .selectAll('line')
      .data(yTicks)
      .join('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', 'rgba(148, 163, 184, 0.14)')
      .attr('stroke-dasharray', (d) => (d === 0 ? 'none' : '3,3'));

    // Y-axis
    const yAxis = axisLeft(yScale)
      .tickValues(yTicks)
      .tickSize(0)
      .tickPadding(8)
      .tickFormat((val) => `${formatNumberFa(Number(val))}٪`);

    const yAxisGroup = root.append('g').call(yAxis);
    yAxisGroup.select('.domain').remove();
    yAxisGroup
      .selectAll('text')
      .attr('fill', '#94a3b8')
      .attr('font-size', '11px')
      .style('font-variant-numeric', 'tabular-nums');

    // Background track bars
    root
      .selectAll('rect.bar-track')
      .data(chartData)
      .join('rect')
      .attr('class', 'bar-track')
      .attr('x', (d) => xScale(d.risk) ?? 0)
      .attr('y', 0)
      .attr('width', xScale.bandwidth())
      .attr('height', innerHeight)
      .attr('rx', 6)
      .attr('fill', 'rgba(30, 41, 59, 0.55)');

    // Foreground data bars
    const bars = root
      .selectAll<SVGRectElement, RiskSuccessDatum>('rect.bar-value')
      .data(chartData, (d) => d.risk)
      .join('rect')
      .attr('class', 'bar-value')
      .attr('x', (d) => xScale(d.risk) ?? 0)
      .attr('width', xScale.bandwidth())
      .attr('rx', 6)
      .attr('fill', (d) =>
        d.total > 0 ? SECTOR_RISK_META[d.risk].barColor : '#475569',
      )
      .attr('fill-opacity', (d) => (d.total > 0 ? 0.88 : 0.25))
      .style('cursor', 'pointer')
      .on('mouseenter', (_event, d) => {
        setHoveredRisk(d.risk);
      })
      .on('mouseleave', () => {
        setHoveredRisk(null);
      });

    if (prefersReducedMotion) {
      bars
        .attr('y', (d) => yScale(d.total > 0 ? d.successRate : 0))
        .attr('height', (d) =>
          Math.max(0, innerHeight - yScale(d.total > 0 ? d.successRate : 0)),
        );
    } else {
      bars
        .attr('y', innerHeight)
        .attr('height', 0)
        .transition()
        .duration(520)
        .ease(easeCubicOut)
        .attr('y', (d) => yScale(d.total > 0 ? d.successRate : 0))
        .attr('height', (d) =>
          Math.max(0, innerHeight - yScale(d.total > 0 ? d.successRate : 0)),
        );
    }

    // Percentage labels above each bar
    root
      .selectAll<SVGTextElement, RiskSuccessDatum>('text.bar-label')
      .data(chartData)
      .join('text')
      .attr('class', 'bar-label')
      .attr('x', (d) => (xScale(d.risk) ?? 0) + xScale.bandwidth() / 2)
      .attr('y', (d) =>
        d.total > 0
          ? Math.max(12, yScale(d.successRate) - 7)
          : innerHeight - 8,
      )
      .attr('text-anchor', 'middle')
      .attr('fill', (d) => (d.total > 0 ? '#f8fafc' : '#64748b'))
      .attr('font-size', '12px')
      .attr('font-weight', '700')
      .style('font-variant-numeric', 'tabular-nums')
      .style('pointer-events', 'none')
      .text((d) =>
        d.total > 0 ? `${formatNumberFa(d.successRate)}٪` : '—',
      );

    // X-axis category labels + mission count sub-labels
    const xLabels = root
      .selectAll<SVGGElement, RiskSuccessDatum>('g.x-label')
      .data(chartData)
      .join('g')
      .attr('class', 'x-label')
      .attr(
        'transform',
        (d) =>
          `translate(${(xScale(d.risk) ?? 0) + xScale.bandwidth() / 2},${innerHeight + 18})`,
      );

    xLabels
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('fill', '#e2e8f0')
      .attr('font-size', '12px')
      .attr('font-weight', '600')
      .text((d) => d.labelFa);

    xLabels
      .append('text')
      .attr('y', 16)
      .attr('text-anchor', 'middle')
      .attr('fill', '#94a3b8')
      .attr('font-size', '10.5px')
      .style('font-variant-numeric', 'tabular-nums')
      .text((d) =>
        d.total > 0
          ? `${formatNumberFa(d.successful)} از ${formatNumberFa(d.total)}`
          : 'بدون مأموریت',
      );

    // Invisible full-column hit targets for easier hover/touch inspection
    root
      .selectAll<SVGRectElement, RiskSuccessDatum>('rect.bar-hit')
      .data(chartData)
      .join('rect')
      .attr('class', 'bar-hit')
      .attr('x', (d) => xScale(d.risk) ?? 0)
      .attr('y', 0)
      .attr('width', xScale.bandwidth())
      .attr('height', innerHeight)
      .attr('fill', 'transparent')
      .style('cursor', 'pointer')
      .on('mouseenter', (_event, d) => {
        setHoveredRisk(d.risk);
      })
      .on('mouseleave', () => {
        setHoveredRisk(null);
      });
  }, [chartData, prefersReducedMotion]);

  return (
    <div
      aria-label="نمودار نرخ موفقیت مأموریت‌ها بر اساس سطح خطر"
      className="pt-3 border-t border-white/10 space-y-2.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs">
        <div className="inline-flex items-center gap-1.5 font-bold text-slate-200">
          <BarChart3
            className="w-4 h-4 text-amber-300 shrink-0"
            aria-hidden="true"
          />
          <span>نرخ موفقیت مأموریت‌های انجام‌شده بر اساس سطح خطر</span>
        </div>

        <div className="text-[11px] text-slate-400 tabular-nums min-h-[18px]">
          {activeDatum ? (
            activeDatum.total > 0 ? (
              <span className="text-slate-200">
                بخش{' '}
                <strong className={SECTOR_RISK_META[activeDatum.risk].textClass}>
                  {activeDatum.labelFa}
                </strong>
                : {formatNumberFa(activeDatum.successRate)}٪ موفقیت (
                {formatNumberFa(activeDatum.successful)} از{' '}
                {formatNumberFa(activeDatum.total)} مأموریت) · میانگین آسیب{' '}
                {formatNumberFa(activeDatum.avgHullDamagePercent)}٪
              </span>
            ) : (
              <span>
                در بخش {activeDatum.labelFa} هنوز مأموریتی انجام نشده است
              </span>
            )
          ) : totalMissions > 0 ? (
            <span>
              بر اساس {formatNumberFa(totalMissions)} مأموریت ثبت‌شده (برای جزئیات روی ستون‌ها بروید)
            </span>
          ) : (
            <span>
              با انجام نخستین مأموریت‌ها، نرخ موفقیت هر سطح خطر اینجا ترسیم می‌شود
            </span>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-slate-900/60 px-2 py-2 sm:px-3">
        <svg
          ref={svgRef}
          viewBox="0 0 560 216"
          role="img"
          aria-label="نمودار ستونی نرخ موفقیت مأموریت‌های اکتشافی در سطوح کم‌خطر، متوسط، پرخطر و مرگبار"
          className="w-full max-h-[220px] h-auto block"
        />
      </div>
    </div>
  );
};

export const ExplorationPanel: React.FC<ExplorationPanelProps> = ({
  fleets,
  ships,
  outcomes,
  discoveredPlanets,
  onLaunchExploration,
  onColonizeDiscoveredPlanet,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [selectedFleetId, setSelectedFleetId] = useState<string>('');
  const [selectedRisk, setSelectedRisk] =
    useState<ExplorationSectorRisk>('low');
  const [showAllOutcomes, setShowAllOutcomes] = useState<boolean>(false);

  const summary = useMemo(
    () => createExplorationLogSummary(outcomes),
    [outcomes],
  );

  const shipById = useMemo(() => {
    const map = new Map<string, SpaceshipState>();
    for (const ship of ships) {
      map.set(ship.id, ship);
    }
    return map;
  }, [ships]);

  const fleetNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const fleet of fleets) {
      map.set(fleet.id, fleet.name);
    }
    return map;
  }, [fleets]);

  const readyFleets = useMemo(() => {
    return fleets
      .map((fleet) => ({
        fleet,
        stats: calculateFleetStats(fleet, ships),
      }))
      .filter(
        ({ fleet, stats }) =>
          fleet.status === 'docked' && stats.shipCount > 0,
      );
  }, [fleets, ships]);

  const selectedFleetEntry = useMemo(() => {
    if (readyFleets.length === 0) return null;
    return (
      readyFleets.find((entry) => entry.fleet.id === selectedFleetId) ??
      readyFleets[0]
    );
  }, [readyFleets, selectedFleetId]);

  const selectedFleetShips = useMemo(() => {
    if (!selectedFleetEntry) return [];
    const list: SpaceshipState[] = [];
    for (const shipId of selectedFleetEntry.fleet.shipIds) {
      const ship = shipById.get(shipId);
      if (ship) list.push(ship);
    }
    return list;
  }, [selectedFleetEntry, shipById]);

  const selectedFleetDamagedCount = useMemo(
    () => selectedFleetShips.filter((ship) => ship.status === 'damaged').length,
    [selectedFleetShips],
  );

  const selectedFleetCompositionFa = useMemo(() => {
    if (selectedFleetShips.length === 0) return '';
    const counts = new Map<ShipClass, number>();
    for (const ship of selectedFleetShips) {
      counts.set(ship.shipClass, (counts.get(ship.shipClass) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(
        ([shipClass, count]) =>
          `${formatNumberFa(count)} ${SHIP_CLASS_LABELS_FA[shipClass] ?? shipClass}`,
      )
      .join(' · ');
  }, [selectedFleetShips]);

  const optimalPlanetRecommendation = useMemo(() => {
    if (!selectedFleetEntry) return null;
    return recommendOptimalPlanetForFleet(
      selectedFleetEntry.stats,
      selectedFleetShips,
      discoveredPlanets,
    );
  }, [selectedFleetEntry, selectedFleetShips, discoveredPlanets]);

  const estimatedSuccessRate = useMemo(() => {
    if (!selectedFleetEntry) return 0;
    return estimateExpeditionSuccessRate(
      selectedFleetEntry.fleet,
      ships,
      selectedRisk,
    );
  }, [selectedFleetEntry, ships, selectedRisk]);

  const successPercent = Math.max(
    0,
    Math.min(100, Math.round(estimatedSuccessRate * 100)),
  );
  const successMeta = getSuccessRateMeta(successPercent);
  const activeRiskProfile = EXPLORATION_RISK_PROFILES[selectedRisk];

  const uncolonizedPlanetsCount = useMemo(
    () => discoveredPlanets.filter((planet) => !planet.colonized).length,
    [discoveredPlanets],
  );

  const visibleOutcomes = showAllOutcomes
    ? outcomes
    : outcomes.slice(0, DEFAULT_VISIBLE_LOG_COUNT);

  const totalRewardsEarnedSum = REWARD_KEYS.reduce(
    (acc, key) => acc + summary.totalRewards[key],
    0,
  );

  const handleLaunchClick = () => {
    if (!selectedFleetEntry) return;
    onLaunchExploration(selectedFleetEntry.fleet.id, selectedRisk);
  };

  return (
    <section
      dir="rtl"
      aria-label="مرکز اکتشافات فضایی"
      className="w-full max-w-6xl mx-auto space-y-4 text-slate-100"
    >
      {/* Top Exploration Summary Bar + D3 Success Rate Bar Chart */}
      <header className="rounded-2xl border border-amber-400/30 bg-slate-950/85 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-amber-100 tracking-wide">
              مرکز اکتشافات فضایی
            </h2>
            <p className="text-xs text-slate-400 tabular-nums mt-0.5">
              <span>{formatNumberFa(readyFleets.length)} ناوگان آماده اعزام</span>
              {summary.totalDiscoveries > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>
                    میانگین آسیب بدنه{' '}
                    {formatNumberFa(summary.averageHullDamageRatio * 100)}٪
                  </span>
                </>
              )}
              {summary.hazardsEncountered > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="text-rose-300">
                    {formatNumberFa(summary.hazardsEncountered)} برخورد با خطر کیهانی
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-5 text-xs tabular-nums shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/10">
            <div className="space-y-0.5">
              <div className="text-[11px] text-slate-400">کل اکتشافات</div>
              <div className="text-sm sm:text-base font-bold text-white">
                {formatNumberFa(summary.totalDiscoveries)}
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="text-[11px] text-slate-400">سیارات کشف‌شده</div>
              <div className="text-sm sm:text-base font-bold text-emerald-300">
                {formatNumberFa(summary.planetsFound)}
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="text-[11px] text-slate-400">تماس تمدن‌ها</div>
              <div className="text-sm sm:text-base font-bold text-amber-300">
                {formatNumberFa(summary.civilizationsContacted)}
              </div>
            </div>
          </div>
        </div>

        {/* Cumulative Rewards Earned Strip */}
        <div className="pt-3 border-t border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-400 font-medium">
              مجموع پاداش‌های اکتشافی
            </span>
            {totalRewardsEarnedSum === 0 && (
              <span className="text-[11px] text-slate-500">
                هنوز پاداشی ثبت نشده است
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs tabular-nums">
            {REWARD_KEYS.map((key) => {
              const amount = summary.totalRewards[key];
              const meta = REWARD_META[key];
              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2"
                >
                  <span className="text-slate-400">{meta.labelFa}</span>
                  <span
                    className={`font-bold ${
                      amount > 0 ? meta.valueClass : 'text-slate-500'
                    }`}
                    dir="ltr"
                  >
                    {amount > 0 ? `+${formatNumberFa(amount)}` : '۰'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* D3 Bar Chart: Mission Success Rates across Risk Levels (low -> extreme) */}
        <RiskSuccessBarChart outcomes={outcomes} />
      </header>

      {/* Launch Expedition Card */}
      <article
        aria-label="اعزام مأموریت اکتشافی"
        className="rounded-2xl border border-white/15 bg-slate-950/85 p-4 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Compass
                className="w-4 h-4 text-amber-300 shrink-0"
                aria-hidden="true"
              />
              <span>برنامه‌ریزی و اعزام مأموریت اکتشافی</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              ناوگان آماده و سطح خطر بخش فضایی را انتخاب کنید تا شانس موفقیت و مقصد بهینه برآورد شود.
            </p>
          </div>

          {selectedFleetEntry && (
            <div
              aria-live="polite"
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${successMeta.badgeClass}`}
            >
              <span>احتمال موفقیت: {formatNumberFa(successPercent)}٪</span>
              <span aria-hidden="true">·</span>
              <span>{successMeta.labelFa}</span>
            </div>
          )}
        </div>

        {readyFleets.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-slate-900/60 px-4 py-6 text-center space-y-2">
            <Rocket
              className="w-8 h-8 text-slate-500 mx-auto"
              aria-hidden="true"
            />
            <h4 className="text-sm font-bold text-slate-200">
              هیچ ناوگان آماده‌ای در پایگاه وجود ندارد
            </h4>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              برای اعزام مأموریت اکتشافی، حداقل یک ناوگان با وضعیت «در پایگاه» و دارای دست‌کم یک سفینه فعال لازم است.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Fleet Selector & Selected Fleet Readiness */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
              <div className="lg:col-span-5 space-y-1.5">
                <label
                  htmlFor="exploration-fleet-select"
                  className="block text-xs font-medium text-slate-300"
                >
                  انتخاب ناوگان آماده (در پایگاه)
                </label>
                <select
                  id="exploration-fleet-select"
                  value={selectedFleetEntry?.fleet.id ?? ''}
                  onChange={(event) => setSelectedFleetId(event.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-white/15 bg-slate-900/90 text-xs sm:text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80"
                >
                  {readyFleets.map(({ fleet, stats }) => (
                    <option key={fleet.id} value={fleet.id}>
                      {fleet.name} ({formatNumberFa(stats.shipCount)} سفینه · قدرت{' '}
                      {formatNumberFa(stats.totalCombatPower)})
                    </option>
                  ))}
                </select>
              </div>

              {selectedFleetEntry && (
                <div className="lg:col-span-7 rounded-xl border border-white/10 bg-slate-900/60 p-3 space-y-2 text-xs tabular-nums">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-0.5">
                      <span className="text-[11px] text-slate-400 block">
                        تعداد سفینه
                      </span>
                      <span className="font-bold text-slate-100">
                        {formatNumberFa(selectedFleetEntry.stats.shipCount)}
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[11px] text-slate-400 block">
                        قدرت نبرد
                      </span>
                      <span className="font-bold text-amber-200 inline-flex items-center gap-1">
                        <Swords
                          className="w-3.5 h-3.5 text-amber-300 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {formatNumberFa(
                            selectedFleetEntry.stats.totalCombatPower,
                          )}
                        </span>
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[11px] text-slate-400 block">
                        سلامت بدنه
                      </span>
                      <span className="font-bold text-emerald-200 inline-flex items-center gap-1">
                        <Shield
                          className="w-3.5 h-3.5 text-emerald-300 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {formatNumberFa(
                            selectedFleetEntry.stats.averageHpRatio * 100,
                          )}
                          ٪
                        </span>
                      </span>
                    </div>
                  </div>

                  {selectedFleetCompositionFa && (
                    <div className="text-[11px] text-slate-400 pt-1.5 border-t border-white/10 truncate">
                      ترکیب ناوگان: {selectedFleetCompositionFa}
                    </div>
                  )}

                  {selectedFleetDamagedCount > 0 && (
                    <div className="text-[11px] text-amber-300 font-medium inline-flex items-center gap-1.5">
                      <AlertTriangle
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        {formatNumberFa(selectedFleetDamagedCount)} سفینه آسیب‌دیده در این ناوگان وجود دارد و نرخ موفقیت را کاهش می‌دهد.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Automatic Optimal Uncolonized Planet Recommendation for Selected Fleet */}
            {selectedFleetEntry && (
              <div
                aria-label="پیشنهاد خودکار بهینه‌ترین مقصد سیاره‌ای"
                className="rounded-xl border border-amber-400/30 bg-slate-900/75 p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-200">
                    <Target
                      className="w-4 h-4 text-amber-300 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      پیشنهاد بهینه‌ترین مقصد برای ناوگان{' '}
                      {selectedFleetEntry.fleet.name}
                    </span>
                  </div>

                  {optimalPlanetRecommendation && (
                    <span className="text-xs font-bold text-emerald-300 tabular-nums whitespace-nowrap">
                      امتیاز تناسب:{' '}
                      {formatNumberFa(
                        optimalPlanetRecommendation.suitabilityScore,
                      )}
                      ٪
                    </span>
                  )}
                </div>

                {optimalPlanetRecommendation ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="text-sm font-bold text-white flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>{optimalPlanetRecommendation.planet.name}</span>
                          <span
                            aria-hidden="true"
                            className="text-slate-600 font-normal"
                          >
                            ·
                          </span>
                          <span className="text-xs font-medium text-slate-300">
                            اقلیم{' '}
                            {getBiomeLabelFa(
                              optimalPlanetRecommendation.planet.biome,
                            )}
                          </span>
                        </div>

                        <p className="text-xs text-slate-300 tabular-nums">
                          <span>
                            غنای منابع:{' '}
                            <strong className="text-amber-300">
                              {formatNumberFa(
                                optimalPlanetRecommendation.planet.richness,
                              )}
                              ٪
                            </strong>
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>
                            سطح خطر:{' '}
                            <strong
                              className={
                                getHazardLevelMeta(
                                  optimalPlanetRecommendation.planet
                                    .hazardLevel,
                                ).textClass
                              }
                            >
                              {formatNumberFa(
                                optimalPlanetRecommendation.planet.hazardLevel,
                              )}
                              ٪ (
                              {
                                getHazardLevelMeta(
                                  optimalPlanetRecommendation.planet
                                    .hazardLevel,
                                ).labelFa
                              }
                              )
                            </strong>
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>
                            فاصله:{' '}
                            <strong className="text-slate-100">
                              {formatNumberFa(
                                optimalPlanetRecommendation.planet.distance,
                              )}{' '}
                              واحد
                            </strong>
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedRisk(
                              optimalPlanetRecommendation.matchedRisk,
                            )
                          }
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-100 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80"
                        >
                          تنظیم سطح خطر (
                          {
                            SECTOR_RISK_META[
                              optimalPlanetRecommendation.matchedRisk
                            ].labelFa
                          }
                          )
                        </button>

                        {onColonizeDiscoveredPlanet && (
                          <button
                            type="button"
                            onClick={() =>
                              onColonizeDiscoveredPlanet(
                                optimalPlanetRecommendation.planet.id,
                              )
                            }
                            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80"
                          >
                            <Flag
                              className="w-3.5 h-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>تأسیس مستعمره</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed">
                      {optimalPlanetRecommendation.reasonFa}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 leading-relaxed">
                    در حال حاضر سیاره استعمارنشده‌ای در فهرست کشفیات وجود ندارد؛ با اعزام مأموریت‌های جدید، بهترین مقصد برای این ناوگان به صورت خودکار پیشنهاد می‌شود.
                  </p>
                )}
              </div>
            )}

            {/* Sector Risk Selector */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-300">
                  سطح خطر بخش فضایی
                </span>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  قدرت پیشنهادی:{' '}
                  <strong className="text-slate-200">
                    {formatNumberFa(activeRiskProfile.requiredPower)}
                  </strong>
                  <span aria-hidden="true"> · </span>
                  ضریب پاداش:{' '}
                  <strong className="text-amber-300">
                    {formatMultiplierFa(activeRiskProfile.rewardMultiplier)}
                  </strong>
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label="انتخاب سطح خطر بخش فضایی"
                className="grid grid-cols-2 sm:grid-cols-4 gap-2"
              >
                {EXPLORATION_SECTOR_RISKS.map((risk) => {
                  const meta = SECTOR_RISK_META[risk];
                  const profile = EXPLORATION_RISK_PROFILES[risk];
                  const isSelected = selectedRisk === risk;

                  return (
                    <button
                      key={risk}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setSelectedRisk(risk)}
                      className={`min-h-[54px] px-3 py-2 rounded-xl border text-right transition-colors flex flex-col justify-center gap-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 ${
                        isSelected
                          ? meta.activeClass
                          : 'border-white/10 bg-slate-900/70 hover:bg-slate-800/80 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="text-xs sm:text-sm font-bold whitespace-nowrap">
                          {meta.labelFa}
                        </span>
                        <span className="text-[11px] font-semibold tabular-nums opacity-85 whitespace-nowrap">
                          {formatMultiplierFa(profile.rewardMultiplier)}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 truncate w-full">
                        {meta.descriptionFa}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Success Rate Bar + Launch CTA */}
            <div className="pt-2 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1 space-y-1.5 min-w-0">
                <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                  <span className="text-slate-300 font-medium">
                    برآورد شانس موفقیت مأموریت
                  </span>
                  <span className="font-bold text-white">
                    {formatNumberFa(successPercent)}٪ ({successMeta.labelFa})
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="نرخ تخمینی موفقیت مأموریت"
                  aria-valuenow={successPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="w-full h-2 rounded-full overflow-hidden bg-slate-800"
                >
                  <svg
                    viewBox="0 0 100 8"
                    preserveAspectRatio="none"
                    className="w-full h-full block"
                    aria-hidden="true"
                  >
                    <rect width="100" height="8" className="fill-slate-800" />
                    <rect
                      x={100 - successPercent}
                      width={successPercent}
                      height="8"
                      className={successMeta.barFillClass}
                    />
                  </svg>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLaunchClick}
                disabled={!selectedFleetEntry}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>اعزام مأموریت اکتشافی</span>
              </button>
            </div>
          </div>
        )}
      </article>

      {/* Bottom Split: Discovered Planets & Recent Exploration Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Discovered Planets List */}
        <section
          aria-label="فهرست سیارات کشف‌شده"
          className="rounded-2xl border border-white/15 bg-slate-950/85 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Globe2
                className="w-4 h-4 text-emerald-300 shrink-0"
                aria-hidden="true"
              />
              <span>سیارات کشف‌شده</span>
            </h3>
            <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap">
              {formatNumberFa(discoveredPlanets.length)} سیاره
              {uncolonizedPlanetsCount > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="text-emerald-300">
                    {formatNumberFa(uncolonizedPlanetsCount)} آماده استعمار
                  </span>
                </>
              )}
            </span>
          </div>

          {discoveredPlanets.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-slate-900/50 px-4 py-8 text-center space-y-2">
              <Globe2
                className="w-8 h-8 text-slate-600 mx-auto"
                aria-hidden="true"
              />
              <h4 className="text-xs sm:text-sm font-bold text-slate-300">
                هنوز سیاره زیست‌پذیری کشف نشده است
              </h4>
              <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
                با اعزام ناوگان‌های اکتشافی به بخش‌های فضایی، سیارات جدید برای بنیان‌گذاری مستعمره در این فهرست ثبت می‌شوند.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {discoveredPlanets.map((planet) => {
                const hazardMeta = getHazardLevelMeta(planet.hazardLevel);
                const isRecommended =
                  optimalPlanetRecommendation?.planet.id === planet.id;

                return (
                  <article
                    key={planet.id}
                    aria-label={`سیاره ${planet.name}`}
                    className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
                      isRecommended
                        ? 'border-amber-400/50 bg-slate-900/80'
                        : 'border-white/10 bg-slate-900/65'
                    }`}
                  >
                    {isRecommended && selectedFleetEntry && (
                      <div className="text-[11px] font-semibold text-amber-300 flex items-center gap-1.5 tabular-nums">
                        <Target
                          className="w-3.5 h-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          پیشنهاد بهینه برای ناوگان{' '}
                          {selectedFleetEntry.fleet.name} (تناسب{' '}
                          {formatNumberFa(
                            optimalPlanetRecommendation.suitabilityScore,
                          )}
                          ٪)
                        </span>
                      </div>
                    )}

                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <h4 className="text-sm font-bold text-white truncate">
                          {planet.name}
                        </h4>
                        <p className="text-xs text-slate-400 tabular-nums">
                          <span>اقلیم {getBiomeLabelFa(planet.biome)}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin
                              className="w-3 h-3 text-slate-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              فاصله {formatNumberFa(planet.distance)} واحد
                            </span>
                          </span>
                        </p>
                      </div>

                      {planet.colonized ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 whitespace-nowrap shrink-0">
                          <CheckCircle2
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>مستعمره فعال</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onColonizeDiscoveredPlanet?.(planet.id)
                          }
                          disabled={!onColonizeDiscoveredPlanet}
                          aria-label={`تأسیس مستعمره در سیاره ${planet.name}`}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80"
                        >
                          <Flag
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>تأسیس مستعمره</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-xs tabular-nums">
                      <div className="space-y-0.5">
                        <span className="text-[11px] text-slate-400 block">
                          فاصله
                        </span>
                        <span className="font-bold text-slate-100">
                          {formatNumberFa(planet.distance)} واحد
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        <span className="text-[11px] text-slate-400 block">
                          غنای منابع
                        </span>
                        <span className="font-bold text-amber-300">
                          {formatNumberFa(planet.richness)}٪
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        <span className="text-[11px] text-slate-400 block">
                          سطح خطر
                        </span>
                        <span className={`font-bold ${hazardMeta.textClass}`}>
                          {formatNumberFa(planet.hazardLevel)}٪ (
                          {hazardMeta.labelFa})
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Exploration Log with Motion Slide-In & Background Color Transition */}
        <section
          aria-label="گزارش اکتشافات اخیر"
          className="rounded-2xl border border-white/15 bg-slate-950/85 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <ScrollText
                className="w-4 h-4 text-sky-300 shrink-0"
                aria-hidden="true"
              />
              <span>گزارش اکتشافات اخیر</span>
            </h3>

            {outcomes.length > DEFAULT_VISIBLE_LOG_COUNT ? (
              <button
                type="button"
                onClick={() => setShowAllOutcomes((prev) => !prev)}
                className="min-h-[36px] inline-flex items-center gap-1 px-2 text-xs font-medium text-amber-200 hover:text-amber-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80"
              >
                <span>
                  {showAllOutcomes
                    ? 'نمایش کمتر'
                    : `مشاهده همه (${formatNumberFa(outcomes.length)})`}
                </span>
                {showAllOutcomes ? (
                  <ChevronUp
                    className="w-3.5 h-3.5 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronDown
                    className="w-3.5 h-3.5 shrink-0"
                    aria-hidden="true"
                  />
                )}
              </button>
            ) : (
              <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap">
                {formatNumberFa(outcomes.length)} گزارش
              </span>
            )}
          </div>

          {outcomes.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-slate-900/50 px-4 py-8 text-center space-y-2">
              <ScrollText
                className="w-8 h-8 text-slate-600 mx-auto"
                aria-hidden="true"
              />
              <h4 className="text-xs sm:text-sm font-bold text-slate-300">
                هنوز مأموریت اکتشافی ثبت نشده است
              </h4>
              <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
                پس از نخستین اعزام ناوگان، شرح کشفیات، پاداش‌های دریافتی و گزارش آسیب بدنه در اینجا نمایش داده می‌شود.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5 overflow-x-hidden">
              <AnimatePresence initial={false}>
                {visibleOutcomes.map((outcome) => {
                  const discoveryMeta =
                    DISCOVERY_TYPE_META[outcome.discoveryType] ??
                    DISCOVERY_TYPE_META.resource_anomaly;
                  const DiscoveryIcon = discoveryMeta.Icon;
                  const riskMeta =
                    SECTOR_RISK_META[outcome.sectorRisk] ??
                    SECTOR_RISK_META.medium;
                  const fleetLabel =
                    fleetNameById.get(outcome.fleetId) ?? outcome.fleetId;
                  const rewardEntries = getPositiveRewardEntries(
                    outcome.rewards,
                  );
                  const damagePercent = Math.round(
                    Math.max(0, outcome.hullDamageRatio) * 100,
                  );
                  const isHazardHighlight =
                    damagePercent > 0 ||
                    outcome.discoveryType === 'cosmic_hazard';
                  const highlightBg = isHazardHighlight
                    ? 'rgba(244, 63, 94, 0.24)'
                    : 'rgba(251, 191, 36, 0.22)';
                  const restingBg = 'rgba(15, 23, 42, 0.65)';

                  return (
                    <motion.li
                      key={outcome.id}
                      layout={!prefersReducedMotion}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0, backgroundColor: highlightBg }
                          : {
                              opacity: 0,
                              x: 28,
                              y: -6,
                              backgroundColor: highlightBg,
                            }
                      }
                      animate={{
                        opacity: 1,
                        x: 0,
                        y: 0,
                        backgroundColor: [highlightBg, highlightBg, restingBg],
                      }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, x: -20 }
                      }
                      transition={{
                        opacity: { duration: 0.35, ease: [0.16, 1, 0.3, 1] },
                        x: { duration: 0.42, ease: [0.16, 1, 0.3, 1] },
                        y: { duration: 0.42, ease: [0.16, 1, 0.3, 1] },
                        backgroundColor: {
                          duration: 1.4,
                          times: [0, 0.25, 1],
                          ease: 'easeOut',
                        },
                      }}
                      className="rounded-xl border border-white/10 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <h4 className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
                            <DiscoveryIcon
                              className={`w-3.5 h-3.5 shrink-0 ${discoveryMeta.textClass}`}
                              aria-hidden="true"
                            />
                            <span className="truncate">{outcome.titleFa}</span>
                          </h4>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            <span className={discoveryMeta.textClass}>
                              {discoveryMeta.labelFa}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span>بخش {riskMeta.labelFa}</span>
                            <span aria-hidden="true"> · </span>
                            <span>ناوگان {fleetLabel}</span>
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">
                        {outcome.summaryFa}
                      </p>

                      {outcome.civilizationContact && (
                        <div className="text-[11px] text-slate-300 tabular-nums">
                          <span>
                            تمدن: {outcome.civilizationContact.nameFa}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span
                            className={
                              DISPOSITION_META[
                                outcome.civilizationContact.disposition
                              ]?.textClass ?? 'text-slate-300'
                            }
                          >
                            رویکرد{' '}
                            {DISPOSITION_META[
                              outcome.civilizationContact.disposition
                            ]?.labelFa ??
                              outcome.civilizationContact.disposition}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>
                            سطح فناوری{' '}
                            {formatNumberFa(
                              outcome.civilizationContact.techTier,
                            )}
                          </span>
                        </div>
                      )}

                      {/* Rewards Chips */}
                      {rewardEntries.length > 0 && (
                        <div
                          aria-label="پاداش‌های مأموریت"
                          className="flex flex-wrap items-center gap-1.5 pt-1 tabular-nums"
                        >
                          {rewardEntries.map(({ key, amount }) => {
                            const meta = REWARD_META[key];
                            return (
                              <span
                                key={key}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap ${meta.chipClass}`}
                              >
                                <span dir="ltr">+{formatNumberFa(amount)}</span>
                                <span>{meta.labelFa}</span>
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {/* Hull Damage Warning */}
                      {damagePercent > 0 && (
                        <div
                          role="status"
                          className="rounded-lg border border-rose-400/35 bg-rose-950/45 px-2.5 py-1.5 text-[11px] text-rose-200 font-semibold flex items-center gap-1.5 tabular-nums"
                        >
                          <AlertTriangle
                            className="w-3.5 h-3.5 text-rose-300 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            هشدار آسیب بدنه ناوگان:{' '}
                            {formatNumberFa(damagePercent)}٪
                          </span>
                        </div>
                      )}
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}
        </section>
      </div>
    </section>
  );
};

export default ExplorationPanel;
