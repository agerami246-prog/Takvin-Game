import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  ArrowUpCircle,
  Boxes,
  Coins,
  Compass,
  Crosshair,
  Fuel,
  Gauge,
  Heart,
  Navigation,
  Package,
  Plus,
  Rocket,
  Shield,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  SHIP_CLASSES,
  SHIP_COMPONENT_TYPES,
  SPACESHIP_BLUEPRINTS,
  SPACESHIP_ENGINE_CONFIG,
  calculateShipStats,
  getComponentUpgradeCost,
  getShipBuildCost,
  type ShipClass,
  type ShipComponentType,
  type ShipResources,
  type ShipStatus,
  type SpaceshipState,
} from '../utils/spaceshipEngine';

export interface ShipyardPanelProps {
  ships: SpaceshipState[];
  resources: { materials: number; energy: number; gold: number };
  onBuildShip: (shipClass: ShipClass, customName?: string) => void;
  onUpgradeComponent: (shipId: string, component: ShipComponentType) => void;
  onRefuelShip: (shipId: string) => void;
  onRepairShip: (shipId: string) => void;
}

type ShipResourceKey = keyof ShipResources;

const SHIP_RESOURCE_KEYS: readonly ShipResourceKey[] = [
  'materials',
  'energy',
  'gold',
] as const;

const RESOURCE_LABELS_FA: Record<ShipResourceKey, string> = {
  materials: 'مصالح',
  energy: 'انرژی',
  gold: 'طلا',
};

const RESOURCE_ACCENT_CLASS: Record<ShipResourceKey, string> = {
  materials: 'text-orange-300',
  energy: 'text-sky-300',
  gold: 'text-amber-300',
};

interface ShipClassMeta {
  labelFa: string;
  roleFa: string;
  badgeClass: string;
}

const SHIP_CLASS_META: Record<ShipClass, ShipClassMeta> = {
  scout: {
    labelFa: 'پیشاهنگ',
    roleFa: 'سریع و کم‌مصرف برای اکتشاف',
    badgeClass: 'bg-sky-500/15 text-sky-200 border-sky-400/30',
  },
  freighter: {
    labelFa: 'باری',
    roleFa: 'انتقال انبوه منابع و کالا',
    badgeClass: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30',
  },
  corvette: {
    labelFa: 'ناوچه رزمی',
    roleFa: 'چابک و مسلح برای اسکورت و نبرد',
    badgeClass: 'bg-amber-500/15 text-amber-200 border-amber-400/30',
  },
  colony_ship: {
    labelFa: 'استعمارگر',
    roleFa: 'بنیان‌گذاری مستعمرات دوردست',
    badgeClass: 'bg-indigo-500/15 text-indigo-200 border-indigo-400/30',
  },
  dreadnought: {
    labelFa: 'رزم‌ناو سنگین',
    roleFa: 'قدرت آتش و زره حداکثری ناوگان',
    badgeClass: 'bg-rose-500/15 text-rose-200 border-rose-400/30',
  },
};

interface ShipStatusMeta {
  labelFa: string;
  textClass: string;
  Icon: LucideIcon;
}

const SHIP_STATUS_META: Record<ShipStatus, ShipStatusMeta> = {
  docked: {
    labelFa: 'لنگرگرفته',
    textClass: 'text-emerald-300',
    Icon: Anchor,
  },
  in_transit: {
    labelFa: 'در مسیر',
    textClass: 'text-sky-300',
    Icon: Navigation,
  },
  exploring: {
    labelFa: 'در حال اکتشاف',
    textClass: 'text-amber-300',
    Icon: Compass,
  },
  damaged: {
    labelFa: 'آسیب‌دیده',
    textClass: 'text-rose-300',
    Icon: AlertTriangle,
  },
};

interface ComponentMeta {
  labelFa: string;
  Icon: LucideIcon;
}

const COMPONENT_META: Record<ShipComponentType, ComponentMeta> = {
  hull: { labelFa: 'بدنه', Icon: Heart },
  engine: { labelFa: 'موتور', Icon: Gauge },
  fuel_tank: { labelFa: 'مخزن سوخت', Icon: Fuel },
  armor: { labelFa: 'زره', Icon: Shield },
  weapons: { labelFa: 'سلاح', Icon: Crosshair },
  cargo_bay: { labelFa: 'انبار بار', Icon: Package },
};

function formatNumberFa(value: number): string {
  if (!Number.isFinite(value)) return '۰';
  return Math.round(value).toLocaleString('fa-IR');
}

function canAffordCost(
  available: ShipResources,
  cost: ShipResources,
): boolean {
  return (
    (available.materials ?? 0) >= cost.materials &&
    (available.energy ?? 0) >= cost.energy &&
    (available.gold ?? 0) >= cost.gold
  );
}

function formatCostSummaryFa(cost: ShipResources): string {
  const parts: string[] = [];
  for (const key of SHIP_RESOURCE_KEYS) {
    if (cost[key] > 0) {
      parts.push(`${formatNumberFa(cost[key])} ${RESOURCE_LABELS_FA[key]}`);
    }
  }
  return parts.join(' · ');
}

function getPercent(current: number, max: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(max) || max <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((current / max) * 100)));
}

export const ShipyardPanel: React.FC<ShipyardPanelProps> = ({
  ships,
  resources,
  onBuildShip,
  onUpgradeComponent,
  onRefuelShip,
  onRepairShip,
}) => {
  const [customShipName, setCustomShipName] = useState('');

  const fleetSummary = useMemo(() => {
    let totalCombatPower = 0;
    let totalCargoCapacity = 0;
    let dockedCount = 0;
    let damagedCount = 0;

    for (const ship of ships) {
      const stats = calculateShipStats(ship);
      totalCombatPower += stats.combatPower;
      totalCargoCapacity += stats.cargoCapacity;
      if (ship.status === 'docked') dockedCount += 1;
      if (ship.status === 'damaged') damagedCount += 1;
    }

    return {
      shipCount: ships.length,
      totalCombatPower,
      totalCargoCapacity,
      dockedCount,
      damagedCount,
    };
  }, [ships]);

  const handleBuildShip = (shipClass: ShipClass) => {
    const trimmed = customShipName.trim();
    onBuildShip(shipClass, trimmed.length > 0 ? trimmed : undefined);
    if (trimmed.length > 0) {
      setCustomShipName('');
    }
  };

  return (
    <section
      dir="rtl"
      aria-label="کارخانه کشتی‌سازی فضایی و مدیریت ناوگان"
      className="w-full max-w-6xl mx-auto space-y-4 text-slate-100"
    >
      {/* Top Shipyard & Resources Summary */}
      <header className="rounded-2xl border border-amber-400/30 bg-slate-950/85 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-amber-100 tracking-wide">
              کارخانه کشتی‌سازی فضایی
            </h2>
            <p className="text-xs text-slate-400 tabular-nums mt-0.5">
              <span>{formatNumberFa(fleetSummary.shipCount)} سفینه فعال</span>
              {fleetSummary.shipCount > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>
                    قدرت ناوگان {formatNumberFa(fleetSummary.totalCombatPower)}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span>
                    ظرفیت بار کل {formatNumberFa(fleetSummary.totalCargoCapacity)}
                  </span>
                </>
              )}
              {fleetSummary.damagedCount > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="text-rose-300">
                    {formatNumberFa(fleetSummary.damagedCount)} آسیب‌دیده
                  </span>
                </>
              )}
            </p>
          </div>

          <div
            aria-label="منابع در دسترس"
            className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm tabular-nums"
          >
            <div className="inline-flex items-center gap-1.5">
              <Boxes
                className="w-3.5 h-3.5 text-orange-300 shrink-0"
                aria-hidden="true"
              />
              <span className="text-slate-400 text-xs">مصالح:</span>
              <span className="font-bold text-orange-200">
                {formatNumberFa(resources.materials)}
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <Zap
                className="w-3.5 h-3.5 text-sky-300 shrink-0"
                aria-hidden="true"
              />
              <span className="text-slate-400 text-xs">انرژی:</span>
              <span className="font-bold text-sky-200">
                {formatNumberFa(resources.energy)}
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <Coins
                className="w-3.5 h-3.5 text-amber-300 shrink-0"
                aria-hidden="true"
              />
              <span className="text-slate-400 text-xs">طلا:</span>
              <span className="font-bold text-amber-200">
                {formatNumberFa(resources.gold)}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Build New Ship Section */}
      <section
        aria-label="ساخت سفینه جدید"
        className="rounded-2xl border border-white/15 bg-slate-950/85 p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white">
              ساخت سفینه جدید
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              کلاس مورد نظر را انتخاب کرده و سفینه جدیدی به ناوگان اضافه کنید.
            </p>
          </div>

          <div className="w-full sm:w-64 shrink-0">
            <label htmlFor="shipyard-custom-name" className="sr-only">
              نام سفارشی سفینه (اختیاری)
            </label>
            <input
              id="shipyard-custom-name"
              type="text"
              maxLength={32}
              value={customShipName}
              onChange={(event) => setCustomShipName(event.target.value)}
              placeholder="نام سفارشی سفینه (اختیاری)..."
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-white/15 bg-slate-900/90 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 focus-visible:border-amber-400/60"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {SHIP_CLASSES.map((shipClass) => {
            const blueprint = SPACESHIP_BLUEPRINTS[shipClass];
            const meta = SHIP_CLASS_META[shipClass];
            const cost = getShipBuildCost(shipClass);
            const affordable = canAffordCost(resources, cost);
            const costSummary = formatCostSummaryFa(cost);

            return (
              <div
                key={shipClass}
                className="rounded-xl border border-white/10 bg-slate-900/75 p-3 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-white truncate">
                        {meta.labelFa}
                      </h4>
                      <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                        {meta.roleFa}
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                      رده {formatNumberFa(blueprint.tier)}
                    </span>
                  </div>

                  {/* Compact Base Stats Preview */}
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-2 border-t border-white/10 text-[11px] tabular-nums">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-slate-400">HP</span>
                      <span className="font-semibold text-slate-200">
                        {formatNumberFa(blueprint.baseStats.maxHp)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-slate-400">سرعت</span>
                      <span className="font-semibold text-slate-200">
                        {formatNumberFa(blueprint.baseStats.speed)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-slate-400">آتش</span>
                      <span className="font-semibold text-slate-200">
                        {formatNumberFa(blueprint.baseStats.firepower)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-slate-400">بار</span>
                      <span className="font-semibold text-slate-200">
                        {formatNumberFa(blueprint.baseStats.cargoCapacity)}
                      </span>
                    </div>
                  </div>

                  {/* Build Cost Breakdown */}
                  <div className="pt-2 border-t border-white/10 space-y-1 text-[11px] tabular-nums">
                    {SHIP_RESOURCE_KEYS.map((key) => {
                      const hasEnough = (resources[key] ?? 0) >= cost[key];
                      return (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="text-slate-400">
                            {RESOURCE_LABELS_FA[key]}
                          </span>
                          <span
                            className={`font-semibold ${
                              hasEnough
                                ? RESOURCE_ACCENT_CLASS[key]
                                : 'text-rose-300'
                            }`}
                          >
                            {formatNumberFa(cost[key])}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleBuildShip(shipClass)}
                  disabled={!affordable}
                  aria-label={`ساخت سفینه ${meta.labelFa} با هزینه ${costSummary}`}
                  title={
                    affordable
                      ? `ساخت سفینه ${meta.labelFa} — هزینه: ${costSummary}`
                      : `منابع کافی نیست — هزینه: ${costSummary}`
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>ساخت سفینه</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Fleet / Docked Ships List */}
      <section aria-label="ناوگان فعال و سفینه‌های لنگرگرفته" className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h3 className="text-sm sm:text-base font-bold text-slate-100">
            ناوگان فعال و سفینه‌های لنگرگرفته
          </h3>
          {ships.length > 0 && (
            <span className="text-xs text-slate-400 tabular-nums">
              {formatNumberFa(fleetSummary.dockedCount)} لنگرگرفته از{' '}
              {formatNumberFa(fleetSummary.shipCount)}
            </span>
          )}
        </div>

        {ships.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-slate-950/75 px-5 py-10 text-center space-y-2.5">
            <Rocket
              className="w-9 h-9 text-slate-500 mx-auto"
              aria-hidden="true"
            />
            <h4 className="text-sm sm:text-base font-bold text-slate-200">
              هنوز هیچ سفینه‌ای در ناوگان ساخته نشده است
            </h4>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
              از بخش ساخت سفینه جدید در بالا یک کلاس انتخاب کنید تا اولین شناور فضایی خود را به کارخانه اضافه کرده و قطعات آن را ارتقا دهید.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ships.map((ship) => {
              const stats = calculateShipStats(ship);
              const classMeta = SHIP_CLASS_META[ship.shipClass] ?? SHIP_CLASS_META.scout;
              const statusMeta = SHIP_STATUS_META[ship.status] ?? SHIP_STATUS_META.docked;
              const StatusIcon = statusMeta.Icon;

              const currentHp = Math.min(stats.maxHp, Math.max(0, Math.round(ship.currentHp)));
              const currentFuel = Math.min(
                stats.maxFuel,
                Math.max(0, Math.round(ship.currentFuel)),
              );
              const hpPercent = getPercent(currentHp, stats.maxHp);
              const fuelPercent = getPercent(currentFuel, stats.maxFuel);

              const missingHp = Math.max(0, stats.maxHp - currentHp);
              const missingFuel = Math.max(0, stats.maxFuel - currentFuel);

              const canRefuel =
                missingFuel > 0 &&
                resources.energy >= SPACESHIP_ENGINE_CONFIG.energyPerFuelUnit;
              const canRepair =
                missingHp > 0 &&
                resources.materials >= SPACESHIP_ENGINE_CONFIG.materialsPerHpUnit;

              const hpFillClass =
                hpPercent <= 30
                  ? 'fill-rose-500'
                  : hpPercent <= 65
                    ? 'fill-amber-400'
                    : 'fill-emerald-400';

              const fuelFillClass =
                fuelPercent <= 25 ? 'fill-amber-400' : 'fill-sky-400';

              return (
                <article
                  key={ship.id}
                  aria-label={`سفینه ${ship.name}`}
                  className="rounded-2xl border border-white/15 bg-slate-950/85 p-4 flex flex-col justify-between gap-4"
                >
                  {/* Ship Header + Bars + Stats */}
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-base font-bold text-white truncate">
                            {ship.name}
                          </h4>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${classMeta.badgeClass}`}
                          >
                            {classMeta.labelFa}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 tabular-nums">
                          <span>رده {formatNumberFa(ship.tier)}</span>
                          <span aria-hidden="true"> · </span>
                          <span>زره {formatNumberFa(stats.armorRating)}</span>
                          <span aria-hidden="true"> · </span>
                          <span>آتش {formatNumberFa(stats.firepower)}</span>
                        </p>
                      </div>

                      <div
                        className={`inline-flex items-center gap-1 text-xs font-bold whitespace-nowrap shrink-0 ${statusMeta.textClass}`}
                      >
                        <StatusIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{statusMeta.labelFa}</span>
                      </div>
                    </div>

                    {/* HP & Fuel Progress Bars */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                      {/* HP */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="text-slate-400">HP</span>
                          <span className="font-bold text-slate-100" dir="ltr">
                            {formatNumberFa(currentHp)} / {formatNumberFa(stats.maxHp)}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={`سلامت بدنه ${ship.name}`}
                          aria-valuenow={currentHp}
                          aria-valuemin={0}
                          aria-valuemax={stats.maxHp}
                          className="w-full h-1.5 rounded-full overflow-hidden bg-slate-800"
                        >
                          <svg
                            viewBox="0 0 100 6"
                            preserveAspectRatio="none"
                            className="w-full h-full block"
                            aria-hidden="true"
                          >
                            <rect width="100" height="6" className="fill-slate-800" />
                            <rect
                              x={100 - hpPercent}
                              width={hpPercent}
                              height="6"
                              className={hpFillClass}
                            />
                          </svg>
                        </div>
                      </div>

                      {/* Fuel */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="text-slate-400">سوخت</span>
                          <span className="font-bold text-slate-100" dir="ltr">
                            {formatNumberFa(currentFuel)} / {formatNumberFa(stats.maxFuel)}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={`سوخت ${ship.name}`}
                          aria-valuenow={currentFuel}
                          aria-valuemin={0}
                          aria-valuemax={stats.maxFuel}
                          className="w-full h-1.5 rounded-full overflow-hidden bg-slate-800"
                        >
                          <svg
                            viewBox="0 0 100 6"
                            preserveAspectRatio="none"
                            className="w-full h-full block"
                            aria-hidden="true"
                          >
                            <rect width="100" height="6" className="fill-slate-800" />
                            <rect
                              x={100 - fuelPercent}
                              width={fuelPercent}
                              height="6"
                              className={fuelFillClass}
                            />
                          </svg>
                        </div>
                      </div>
                    </div>

                    {/* Key Stats Row */}
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-xs tabular-nums">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[11px] text-slate-400">سرعت</span>
                        <span className="font-bold text-sky-200">
                          {formatNumberFa(stats.speed)}
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[11px] text-slate-400">قدرت نبرد</span>
                        <span className="font-bold text-amber-200">
                          {formatNumberFa(stats.combatPower)}
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[11px] text-slate-400">ظرفیت بار</span>
                        <span className="font-bold text-emerald-200">
                          {formatNumberFa(stats.cargoCapacity)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Quick Actions: Refuel & Repair */}
                  <div className="space-y-3 pt-3 border-t border-white/10">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onRefuelShip(ship.id)}
                        disabled={!canRefuel}
                        aria-label={`سوختگیری سفینه ${ship.name}`}
                        title={
                          missingFuel <= 0
                            ? 'مخزن سوخت کامل است'
                            : `سوختگیری (نیاز: ${formatNumberFa(
                                missingFuel * SPACESHIP_ENGINE_CONFIG.energyPerFuelUnit,
                              )} انرژی)`
                        }
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-sky-400/35 bg-sky-500/15 hover:bg-sky-500/25 text-sky-100 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors disabled:border-white/10 disabled:bg-slate-900/50 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
                      >
                        <Fuel className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>سوختگیری</span>
                        {missingFuel > 0 && (
                          <span className="text-[11px] font-medium opacity-80 tabular-nums">
                            ({formatNumberFa(missingFuel)})
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onRepairShip(ship.id)}
                        disabled={!canRepair}
                        aria-label={`تعمیر سفینه ${ship.name}`}
                        title={
                          missingHp <= 0
                            ? 'بدنه سفینه سالم است'
                            : `تعمیر بدنه (نیاز: ${formatNumberFa(
                                missingHp * SPACESHIP_ENGINE_CONFIG.materialsPerHpUnit,
                              )} مصالح)`
                        }
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors disabled:border-white/10 disabled:bg-slate-900/50 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80"
                      >
                        <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>تعمیر</span>
                        {missingHp > 0 && (
                          <span className="text-[11px] font-medium opacity-80 tabular-nums">
                            ({formatNumberFa(missingHp)})
                          </span>
                        )}
                      </button>
                    </div>

                    {/* 6 Compact Component Upgrade Buttons */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {SHIP_COMPONENT_TYPES.map((component) => {
                        const { labelFa, Icon } = COMPONENT_META[component];
                        const level = ship.components[component] ?? 1;
                        const maxLevel = SPACESHIP_ENGINE_CONFIG.maxComponentLevel;
                        const isMaxLevel = level >= maxLevel;
                        const cost = getComponentUpgradeCost(ship, component);
                        const affordable = !isMaxLevel && canAffordCost(resources, cost);
                        const costText = isMaxLevel
                          ? 'حداکثر سطح'
                          : formatCostSummaryFa(cost);

                        return (
                          <button
                            key={component}
                            type="button"
                            onClick={() => onUpgradeComponent(ship.id, component)}
                            disabled={!affordable}
                            title={
                              isMaxLevel
                                ? `${labelFa} در حداکثر سطح قرار دارد`
                                : `ارتقای ${labelFa} (Lv.${level}/${maxLevel}) — هزینه: ${costText}`
                            }
                            aria-label={
                              isMaxLevel
                                ? `${labelFa} سفینه ${ship.name} در حداکثر سطح`
                                : `ارتقای ${labelFa} سفینه ${ship.name}، سطح ${level} از ${maxLevel}، هزینه ${costText}`
                            }
                            className={`min-h-[52px] px-2.5 py-2 rounded-xl border text-right transition-colors flex flex-col justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 ${
                              affordable
                                ? 'border-white/15 bg-slate-900/90 hover:bg-slate-800 hover:border-amber-400/60 text-slate-100 cursor-pointer'
                                : 'border-white/10 bg-slate-900/40 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 w-full">
                              <span className="inline-flex items-center gap-1 text-xs font-bold truncate">
                                <Icon
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isMaxLevel
                                      ? 'text-emerald-400'
                                      : affordable
                                        ? 'text-amber-300'
                                        : 'text-slate-600'
                                  }`}
                                  aria-hidden="true"
                                />
                                <span className="truncate">{labelFa}</span>
                              </span>
                              <span
                                dir="ltr"
                                className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                                  isMaxLevel ? 'text-emerald-300' : 'text-slate-300'
                                }`}
                              >
                                {!isMaxLevel && (
                                  <ArrowUpCircle
                                    className={`w-3 h-3 shrink-0 ${
                                      affordable ? 'text-emerald-300' : 'text-slate-600'
                                    }`}
                                    aria-hidden="true"
                                  />
                                )}
                                <span>
                                  Lv.{level}/{maxLevel}
                                </span>
                              </span>
                            </div>

                            <span
                              className={`text-[10px] leading-tight tabular-nums truncate w-full ${
                                isMaxLevel
                                  ? 'text-emerald-300/80'
                                  : affordable
                                    ? 'text-slate-300'
                                    : 'text-slate-500'
                              }`}
                            >
                              {costText}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
};

export default ShipyardPanel;
