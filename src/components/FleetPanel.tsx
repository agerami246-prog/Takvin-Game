import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Clock,
  Compass,
  Flag,
  Fuel,
  Gauge,
  Navigation,
  Package,
  Plus,
  Rocket,
  RotateCcw,
  Send,
  Shield,
  Swords,
  Trash2,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import {
  DEFAULT_FLEET_TICK_INTERVAL_SECONDS,
  LOW_FUEL_WARNING_THRESHOLD,
  calculateFleetArrivalEstimate,
  calculateFleetFuelRatio,
  calculateFleetStats,
  formatEtaDurationFa,
  type FleetMissionType,
  type FleetState,
  type FleetStatus,
} from '../utils/fleetEngine';
import {
  SPACESHIP_ENGINE_CONFIG,
  calculateTripFuelCost,
  type ShipClass,
  type SpaceshipState,
} from '../utils/spaceshipEngine';

export interface FleetDestinationOption {
  id: string;
  name: string;
  distance: number;
}

export interface FleetPanelProps {
  fleets: FleetState[];
  ships: SpaceshipState[];
  destinations: Array<FleetDestinationOption>;
  tickIntervalSeconds?: number;
  availableEnergy?: number;
  onCreateFleet: (name: string) => void;
  onAssignShip: (fleetId: string, shipId: string) => void;
  onRemoveShip: (fleetId: string, shipId: string) => void;
  onDispatchFleet: (
    fleetId: string,
    targetPlanetId: string,
    distance: number,
    mission: FleetMissionType,
  ) => void;
  onRecallFleet: (fleetId: string) => void;
  onRefuelFleet?: (fleetId: string, targetFillRatio?: number) => void;
}

type DispatchableMission = Exclude<FleetMissionType, 'idle'>;

const DISPATCHABLE_MISSIONS: readonly DispatchableMission[] = [
  'transport',
  'patrol',
  'expedition',
  'colonize',
] as const;

interface MissionMeta {
  labelFa: string;
  Icon: LucideIcon;
}

const MISSION_META: Record<FleetMissionType, MissionMeta> = {
  idle: { labelFa: 'آماده‌باش', Icon: Anchor },
  transport: { labelFa: 'حمل‌ونقل', Icon: Truck },
  patrol: { labelFa: 'گشت‌زنی', Icon: Shield },
  expedition: { labelFa: 'اکتشاف', Icon: Compass },
  colonize: { labelFa: 'استعمار', Icon: Flag },
};

interface FleetStatusMeta {
  labelFa: string;
  textClass: string;
  borderClass: string;
  bgClass: string;
  Icon: LucideIcon;
}

const FLEET_STATUS_META: Record<FleetStatus, FleetStatusMeta> = {
  docked: {
    labelFa: 'در پایگاه',
    textClass: 'text-emerald-200',
    borderClass: 'border-emerald-400/35',
    bgClass: 'bg-emerald-500/15',
    Icon: Anchor,
  },
  in_transit: {
    labelFa: 'در مسیر',
    textClass: 'text-sky-200',
    borderClass: 'border-sky-400/35',
    bgClass: 'bg-sky-500/15',
    Icon: Navigation,
  },
  on_mission: {
    labelFa: 'در مأموریت',
    textClass: 'text-amber-200',
    borderClass: 'border-amber-400/35',
    bgClass: 'bg-amber-500/15',
    Icon: Compass,
  },
  returning: {
    labelFa: 'در حال بازگشت',
    textClass: 'text-indigo-200',
    borderClass: 'border-indigo-400/35',
    bgClass: 'bg-indigo-500/15',
    Icon: RotateCcw,
  },
};

const SHIP_CLASS_LABELS_FA: Record<ShipClass, string> = {
  scout: 'پیشاهنگ',
  freighter: 'باری',
  corvette: 'ناوچه رزمی',
  colony_ship: 'استعمارگر',
  dreadnought: 'رزم‌ناو سنگین',
};

function formatNumberFa(value: number): string {
  if (!Number.isFinite(value)) return '۰';
  return Math.round(value).toLocaleString('fa-IR');
}

function getProgressPercent(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  return Math.max(0, Math.min(100, Math.round(progress * 100)));
}

function formatClockTimeFa(timestampMs: number | null): string {
  if (timestampMs === null || !Number.isFinite(timestampMs)) return '—';
  try {
    return new Date(timestampMs).toLocaleTimeString('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
}

interface FleetCardProps {
  fleet: FleetState;
  allShips: SpaceshipState[];
  shipById: ReadonlyMap<string, SpaceshipState>;
  unassignedDockedShips: SpaceshipState[];
  destinations: Array<FleetDestinationOption>;
  destinationNameById: ReadonlyMap<string, string>;
  tickIntervalSeconds: number;
  nowMs: number;
  availableEnergy: number;
  onAssignShip: (fleetId: string, shipId: string) => void;
  onRemoveShip: (fleetId: string, shipId: string) => void;
  onDispatchFleet: (
    fleetId: string,
    targetPlanetId: string,
    distance: number,
    mission: FleetMissionType,
  ) => void;
  onRecallFleet: (fleetId: string) => void;
  onRefuelFleet?: (fleetId: string, targetFillRatio?: number) => void;
}

const FleetCard: React.FC<FleetCardProps> = ({
  fleet,
  allShips,
  shipById,
  unassignedDockedShips,
  destinations,
  destinationNameById,
  tickIntervalSeconds,
  nowMs,
  availableEnergy,
  onAssignShip,
  onRemoveShip,
  onDispatchFleet,
  onRecallFleet,
  onRefuelFleet,
}) => {
  const [selectedShipId, setSelectedShipId] = useState<string>('');
  const [selectedDestinationId, setSelectedDestinationId] = useState<string>('');
  const [selectedMission, setSelectedMission] =
    useState<DispatchableMission>('expedition');

  const stats = useMemo(
    () => calculateFleetStats(fleet, allShips),
    [fleet, allShips],
  );

  const assignedShips = useMemo(() => {
    const list: SpaceshipState[] = [];
    for (const id of fleet.shipIds) {
      const ship = shipById.get(id);
      if (ship) list.push(ship);
    }
    return list;
  }, [fleet.shipIds, shipById]);

  const effectiveShipId = unassignedDockedShips.some(
    (ship) => ship.id === selectedShipId,
  )
    ? selectedShipId
    : (unassignedDockedShips[0]?.id ?? '');

  const effectiveDestination =
    destinations.find((dest) => dest.id === selectedDestinationId) ??
    destinations[0] ??
    null;

  const arrivalEstimate = useMemo(() => {
    if (!effectiveDestination) return null;
    return calculateFleetArrivalEstimate(
      fleet,
      allShips,
      effectiveDestination.distance,
      {
        tickIntervalSeconds,
        nowMs,
      },
    );
  }, [fleet, allShips, effectiveDestination, tickIntervalSeconds, nowMs]);

  const dispatchPreview = useMemo(() => {
    if (!effectiveDestination || assignedShips.length === 0) {
      return {
        totalRequiredFuel: 0,
        estimatedEta: 0,
        insufficientShipNames: [] as string[],
        nonDockedShipNames: [] as string[],
      };
    }

    let totalRequiredFuel = 0;
    const insufficientShipNames: string[] = [];
    const nonDockedShipNames: string[] = [];

    for (const ship of assignedShips) {
      if (ship.status !== 'docked') {
        nonDockedShipNames.push(ship.name);
      }
      const requiredFuel = calculateTripFuelCost(
        ship,
        effectiveDestination.distance,
      );
      totalRequiredFuel += requiredFuel;
      if (ship.currentFuel < requiredFuel) {
        insufficientShipNames.push(ship.name);
      }
    }

    return {
      totalRequiredFuel,
      estimatedEta: arrivalEstimate?.etaTicks ?? 0,
      insufficientShipNames,
      nonDockedShipNames,
    };
  }, [assignedShips, effectiveDestination, arrivalEstimate]);

  const statusMeta = FLEET_STATUS_META[fleet.status] ?? FLEET_STATUS_META.docked;
  const StatusIcon = statusMeta.Icon;
  const activeMissionMeta = MISSION_META[fleet.mission] ?? MISSION_META.idle;
  const isDocked = fleet.status === 'docked';
  const isMoving =
    fleet.status === 'in_transit' || fleet.status === 'returning';
  const canRecall =
    fleet.status === 'in_transit' || fleet.status === 'on_mission';
  const progressPercent = getProgressPercent(fleet.travelProgress);
  const fleetFuelRatio = calculateFleetFuelRatio(fleet, allShips);
  const fleetFuelPercent = Math.round(fleetFuelRatio * 100);
  const isReturningLowFuel =
    fleet.status === 'returning' &&
    stats.shipCount > 0 &&
    stats.maxFuel > 0 &&
    fleetFuelRatio < LOW_FUEL_WARNING_THRESHOLD;
  const missingFleetFuel = Math.max(0, stats.maxFuel - stats.totalFuel);
  const fullRefuelEnergyCost =
    missingFleetFuel * SPACESHIP_ENGINE_CONFIG.energyPerFuelUnit;
  const activeEtaSeconds = Math.round(fleet.etaTicks * tickIntervalSeconds);
  const activeArrivalTimestampMs =
    isMoving && fleet.etaTicks > 0 ? nowMs + activeEtaSeconds * 1000 : null;
  const remainingTransitDistance = Math.max(
    0,
    Math.round(fleet.distance * (1 - fleet.travelProgress)),
  );

  const canDispatch =
    isDocked &&
    stats.shipCount > 0 &&
    stats.minSpeed > 0 &&
    effectiveDestination !== null &&
    dispatchPreview.insufficientShipNames.length === 0 &&
    dispatchPreview.nonDockedShipNames.length === 0;

  const targetDisplayName = fleet.targetPlanetId
    ? (destinationNameById.get(fleet.targetPlanetId) ?? fleet.targetPlanetId)
    : null;

  const handleAssignSubmit = () => {
    if (!effectiveShipId) return;
    onAssignShip(fleet.id, effectiveShipId);
  };

  const handleDispatchClick = () => {
    if (!canDispatch || !effectiveDestination) return;
    onDispatchFleet(
      fleet.id,
      effectiveDestination.id,
      effectiveDestination.distance,
      selectedMission,
    );
  };

  const progressFillClass =
    fleet.status === 'returning' ? 'fill-indigo-400' : 'fill-sky-400';

  return (
    <article
      aria-label={`ناوگان ${fleet.name}`}
      className="rounded-2xl border border-white/15 bg-slate-950/85 p-4 flex flex-col justify-between gap-4"
    >
      {/* Top Section: Header, Transit Progress & Aggregate Stats */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h3 className="text-base font-bold text-white truncate">
              {fleet.name}
            </h3>
            <p className="text-xs text-slate-400 tabular-nums">
              {fleet.commanderName && (
                <>
                  <span>فرمانده: {fleet.commanderName}</span>
                  <span aria-hidden="true"> · </span>
                </>
              )}
              <span>مأموریت: {activeMissionMeta.labelFa}</span>
              {targetDisplayName && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="text-slate-300">
                    {fleet.status === 'returning' ? 'بازگشت به ' : 'مقصد: '}
                    {targetDisplayName}
                  </span>
                </>
              )}
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 ${statusMeta.bgClass} ${statusMeta.borderClass} ${statusMeta.textClass}`}
          >
            <StatusIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{statusMeta.labelFa}</span>
          </span>
        </div>

        {/* Transit / Returning Progress Bar + Live Automatic ETA */}
        {isMoving && (
          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
              <span className="text-slate-300 font-medium inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                <span>
                  {fleet.status === 'returning'
                    ? 'مسیر بازگشت به پایگاه'
                    : 'پیشرفت سفر فضایی'}
                </span>
              </span>
              <span className="font-bold text-sky-200 whitespace-nowrap">
                {formatNumberFa(progressPercent)}٪ · {formatNumberFa(fleet.etaTicks)}{' '}
                نوبت ({formatEtaDurationFa(activeEtaSeconds)})
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`پیشرفت سفر ناوگان ${fleet.name}`}
              aria-valuenow={progressPercent}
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
                  x={100 - progressPercent}
                  width={progressPercent}
                  height="8"
                  className={progressFillClass}
                />
              </svg>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 tabular-nums">
              <span>
                مسافت باقیمانده:{' '}
                <strong className="text-slate-200">
                  {formatNumberFa(remainingTransitDistance)}
                </strong>{' '}
                واحد نوری
              </span>
              <span>
                زمان تخمینی رسیدن:{' '}
                <strong className="text-sky-200">
                  {formatClockTimeFa(activeArrivalTimestampMs)}
                </strong>
              </span>
            </div>
          </div>
        )}

        {/* Returning Low-Fuel Alert Banner (< 30%) */}
        {isReturningLowFuel && (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/55 bg-rose-950/60 p-3 space-y-2 text-xs"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle
                className="w-4 h-4 text-rose-300 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-0.5 tabular-nums">
                <div className="font-extrabold text-rose-100">
                  سوخت ناوگان در حال بازگشت زیر ۳۰٪ است (
                  {formatNumberFa(Math.min(29, fleetFuelPercent))}٪)
                </div>
                <p className="text-[11px] text-rose-200/85">
                  برای جلوگیری از توقف یا تأخیر مأموریت بعدی، می‌توانید اکنون سوخت‌گیری اضطراری انجام دهید.
                </p>
              </div>
            </div>
            {onRefuelFleet && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={availableEnergy <= 0 || missingFleetFuel <= 0}
                  onClick={() => onRefuelFleet(fleet.id, 1)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <Fuel className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {availableEnergy >= fullRefuelEnergyCost
                      ? `سوخت‌گیری کامل (${formatNumberFa(fullRefuelEnergyCost)} انرژی)`
                      : availableEnergy > 0
                        ? `سوخت‌گیری با موجودی (${formatNumberFa(availableEnergy)})`
                        : 'انرژی ناکافی'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Aggregate Fleet Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-white/10 text-xs tabular-nums">
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] text-slate-400">تعداد سفینه</span>
            <span className="font-bold text-slate-100">
              {formatNumberFa(stats.shipCount)}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] text-slate-400">قدرت نبرد</span>
            <span className="font-bold text-amber-200 inline-flex items-center gap-1">
              <Swords className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
              <span>{formatNumberFa(stats.totalCombatPower)}</span>
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] text-slate-400">سرعت ناوگان</span>
            <span className="font-bold text-sky-200 inline-flex items-center gap-1">
              <Gauge className="w-3 h-3 text-sky-300 shrink-0" aria-hidden="true" />
              <span>{formatNumberFa(stats.minSpeed)}</span>
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] text-slate-400">ظرفیت بار</span>
            <span className="font-bold text-emerald-200 inline-flex items-center gap-1">
              <Package className="w-3 h-3 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>{formatNumberFa(stats.totalCargoCapacity)}</span>
            </span>
          </div>
          <div className="flex flex-col gap-0.5 col-span-2 sm:col-span-1">
            <span className="text-[11px] text-slate-400">سوخت کل</span>
            <span className="font-bold text-slate-100 inline-flex items-center gap-1">
              <Fuel className="w-3 h-3 text-sky-300 shrink-0" aria-hidden="true" />
              <span dir="ltr">
                {formatNumberFa(stats.totalFuel)}/{formatNumberFa(stats.maxFuel)}
              </span>
            </span>
          </div>
        </div>

        {/* Assigned Ships List & Assignment Controls */}
        <div className="space-y-2 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-200">
              سفینه‌های عضو ناوگان
            </span>
            {stats.shipCount > 0 && (
              <span className="text-[11px] text-slate-400 tabular-nums">
                سلامت میانگین {formatNumberFa(stats.averageHpRatio * 100)}٪
              </span>
            )}
          </div>

          {assignedShips.length === 0 ? (
            <p className="text-xs text-slate-400 py-1">
              هنوز سفینه‌ای به این ناوگان اختصاص داده نشده است.
            </p>
          ) : (
            <ul className="divide-y divide-white/10 rounded-xl border border-white/10 bg-slate-900/60">
              {assignedShips.map((ship) => (
                <li
                  key={ship.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100 truncate">
                      {ship.name}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      <span>{SHIP_CLASS_LABELS_FA[ship.shipClass] ?? ship.shipClass}</span>
                      <span aria-hidden="true"> · </span>
                      <span>سرعت {formatNumberFa(ship.speed)}</span>
                      <span aria-hidden="true"> · </span>
                      <span>
                        سوخت {formatNumberFa(ship.currentFuel)}/
                        {formatNumberFa(ship.maxFuel)}
                      </span>
                    </div>
                  </div>

                  {isDocked && (
                    <button
                      type="button"
                      onClick={() => onRemoveShip(fleet.id, ship.id)}
                      aria-label={`حذف سفینه ${ship.name} از ناوگان ${fleet.name}`}
                      title={`حذف ${ship.name}`}
                      className="min-h-[40px] min-w-[40px] px-2.5 py-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/80"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">حذف</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {/* Assign Unassigned Docked Ship (when docked) */}
          {isDocked && (
            <div className="pt-1">
              {unassignedDockedShips.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  سفینه لنگرگرفته و آزاد دیگری برای اختصاص موجود نیست.
                </p>
              ) : (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <label
                    htmlFor={`fleet-assign-${fleet.id}`}
                    className="sr-only"
                  >
                    انتخاب سفینه برای افزودن به ناوگان {fleet.name}
                  </label>
                  <select
                    id={`fleet-assign-${fleet.id}`}
                    value={effectiveShipId}
                    onChange={(event) => setSelectedShipId(event.target.value)}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-white/15 bg-slate-900/90 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80"
                  >
                    {unassignedDockedShips.map((ship) => (
                      <option key={ship.id} value={ship.id}>
                        {ship.name} ({SHIP_CLASS_LABELS_FA[ship.shipClass]} · سرعت{' '}
                        {formatNumberFa(ship.speed)} · سوخت{' '}
                        {formatNumberFa(ship.currentFuel)})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAssignSubmit}
                    disabled={!effectiveShipId}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>افزودن سفینه</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Controls: Dispatch (docked) or Recall (in_transit / on_mission) */}
      <div className="pt-3 border-t border-white/10 space-y-2.5">
        {isDocked && stats.shipCount > 0 && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="space-y-1">
                <label
                  htmlFor={`fleet-dest-${fleet.id}`}
                  className="block text-[11px] font-medium text-slate-400"
                >
                  مقصد
                </label>
                <select
                  id={`fleet-dest-${fleet.id}`}
                  value={effectiveDestination?.id ?? ''}
                  onChange={(event) =>
                    setSelectedDestinationId(event.target.value)
                  }
                  disabled={destinations.length === 0}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-white/15 bg-slate-900/90 text-xs text-slate-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80"
                >
                  {destinations.length === 0 ? (
                    <option value="">مقصدی در دسترس نیست</option>
                  ) : (
                    destinations.map((dest) => (
                      <option key={dest.id} value={dest.id}>
                        {dest.name} (فاصله {formatNumberFa(dest.distance)})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={`fleet-mission-${fleet.id}`}
                  className="block text-[11px] font-medium text-slate-400"
                >
                  مأموریت
                </label>
                <select
                  id={`fleet-mission-${fleet.id}`}
                  value={selectedMission}
                  onChange={(event) =>
                    setSelectedMission(event.target.value as DispatchableMission)
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-white/15 bg-slate-900/90 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80"
                >
                  {DISPATCHABLE_MISSIONS.map((mission) => (
                    <option key={mission} value={mission}>
                      {MISSION_META[mission].labelFa}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {effectiveDestination && arrivalEstimate && (
              <div
                aria-label="محاسبه خودکار زمان رسیدن ناوگان به مقصد"
                className="rounded-xl border border-sky-400/25 bg-slate-900/75 p-3 space-y-2 text-[11px] tabular-nums"
              >
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
                  <span className="inline-flex items-center gap-1.5 font-bold text-sky-200">
                    <Clock className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                    <span>محاسبه خودکار زمان رسیدن (ETA)</span>
                  </span>
                  <span className="text-slate-400">
                    مسافت هدف:{' '}
                    <strong className="text-slate-100">
                      {formatNumberFa(effectiveDestination.distance)} واحد نوری
                    </strong>
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="space-y-0.5">
                    <div className="text-slate-400">زمان رسیدن</div>
                    <div className="font-extrabold text-sky-200">
                      {formatNumberFa(arrivalEstimate.etaTicks)} نوبت
                    </div>
                    <div className="text-[10px] text-slate-300">
                      {formatEtaDurationFa(arrivalEstimate.etaSeconds)}
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="text-slate-400">ساعت تخمینی</div>
                    <div className="font-extrabold text-white">
                      {formatClockTimeFa(arrivalEstimate.estimatedArrivalTimestampMs)}
                    </div>
                    <div className="text-[10px] text-slate-400">رسیدن به مقصد</div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="text-slate-400">کل رفت‌وبرگشت</div>
                    <div className="font-bold text-slate-100">
                      {formatNumberFa(arrivalEstimate.roundTripTicks)} نوبت
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {formatEtaDurationFa(arrivalEstimate.roundTripSeconds)}
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="text-slate-400">مصرف سوخت</div>
                    <div className="font-bold text-amber-200">
                      {formatNumberFa(dispatchPreview.totalRequiredFuel)} واحد
                    </div>
                    <div className="text-[10px] text-slate-400">
                      باقیمانده:{' '}
                      {formatNumberFa(
                        arrivalEstimate.projectedFuelRatioAfterTrip * 100,
                      )}
                      ٪
                    </div>
                  </div>
                </div>

                {arrivalEstimate.limitingShipName && (
                  <div className="text-[10.5px] text-slate-400 pt-1 border-t border-white/10">
                    سرعت مبنا: {formatNumberFa(arrivalEstimate.fleetSpeed)} (بر اساس کندترین سفینه:{' '}
                    <span className="text-slate-200 font-semibold">
                      {arrivalEstimate.limitingShipName}
                    </span>
                    )
                  </div>
                )}

                {dispatchPreview.insufficientShipNames.length > 0 && (
                  <div className="text-rose-300 font-semibold">
                    سوخت ناکافی: {dispatchPreview.insufficientShipNames.join('، ')}
                  </div>
                )}
                {dispatchPreview.insufficientShipNames.length === 0 &&
                  dispatchPreview.nonDockedShipNames.length > 0 && (
                    <div className="text-amber-300 font-semibold">
                      سفینه آماده نیست:{' '}
                      {dispatchPreview.nonDockedShipNames.join('، ')}
                    </div>
                  )}
                {dispatchPreview.insufficientShipNames.length === 0 &&
                  arrivalEstimate.willDropBelowLowFuelThreshold && (
                    <div className="text-amber-300 font-semibold inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        توجه: پس از رسیدن، سوخت ناوگان زیر ۳۰٪ خواهد بود و در بازگشت نیاز به سوخت‌گیری دارد.
                      </span>
                    </div>
                  )}
              </div>
            )}

            <button
              type="button"
              onClick={handleDispatchClick}
              disabled={!canDispatch}
              aria-label={`اعزام ناوگان ${fleet.name}`}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>اعزام ناوگان</span>
            </button>
          </>
        )}

        {isDocked && stats.shipCount === 0 && (
          <p className="text-xs text-slate-400 text-center py-1">
            برای اعزام ناوگان، حداقل یک سفینه لنگرگرفته به آن اضافه کنید.
          </p>
        )}

        {canRecall && (
          <button
            type="button"
            onClick={() => onRecallFleet(fleet.id)}
            aria-label={`فراخوان ناوگان ${fleet.name}`}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-indigo-400/40 bg-indigo-500/20 hover:bg-indigo-500/30 active:scale-[0.99] text-indigo-100 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/80"
          >
            <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>فراخوان ناوگان</span>
          </button>
        )}

        {fleet.status === 'returning' && (
          <p className="text-xs text-indigo-200/90 text-center py-1 tabular-nums">
            ناوگان در حال بازگشت به پایگاه است (ETA:{' '}
            {formatNumberFa(fleet.etaTicks)} نوبت).
          </p>
        )}
      </div>
    </article>
  );
};

export const FleetPanel: React.FC<FleetPanelProps> = ({
  fleets,
  ships,
  destinations,
  tickIntervalSeconds = DEFAULT_FLEET_TICK_INTERVAL_SECONDS,
  availableEnergy = 0,
  onCreateFleet,
  onAssignShip,
  onRemoveShip,
  onDispatchFleet,
  onRecallFleet,
  onRefuelFleet,
}) => {
  const [newFleetName, setNewFleetName] = useState('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 5000);
    return () => window.clearInterval(intervalId);
  }, []);

  const shipById = useMemo(() => {
    const map = new Map<string, SpaceshipState>();
    for (const ship of ships) {
      map.set(ship.id, ship);
    }
    return map;
  }, [ships]);

  const destinationNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const dest of destinations) {
      map.set(dest.id, dest.name);
    }
    return map;
  }, [destinations]);

  const unassignedDockedShips = useMemo(() => {
    const assignedIds = new Set<string>();
    for (const fleet of fleets) {
      for (const shipId of fleet.shipIds) {
        assignedIds.add(shipId);
      }
    }
    return ships.filter(
      (ship) => ship.status === 'docked' && !assignedIds.has(ship.id),
    );
  }, [fleets, ships]);

  const overview = useMemo(() => {
    let dockedCount = 0;
    let activeTransitCount = 0;
    let onMissionCount = 0;

    for (const fleet of fleets) {
      if (fleet.status === 'docked') dockedCount += 1;
      else if (fleet.status === 'on_mission') onMissionCount += 1;
      else activeTransitCount += 1;
    }

    return {
      totalFleets: fleets.length,
      dockedCount,
      activeTransitCount,
      onMissionCount,
      freeDockedShips: unassignedDockedShips.length,
    };
  }, [fleets, unassignedDockedShips.length]);

  const handleCreateSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = newFleetName.trim();
    if (trimmed.length === 0) return;
    onCreateFleet(trimmed);
    setNewFleetName('');
  };

  return (
    <section
      dir="rtl"
      aria-label="مدیریت و اعزام ناوگان‌های فضایی"
      className="w-full max-w-6xl mx-auto space-y-4 text-slate-100"
    >
      {/* Top Header + Create New Fleet Bar */}
      <header className="rounded-2xl border border-amber-400/30 bg-slate-950/85 p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-amber-100 tracking-wide">
              فرماندهی ناوگان‌های فضایی
            </h2>
            <p className="text-xs text-slate-400 tabular-nums mt-0.5">
              <span>{formatNumberFa(overview.totalFleets)} ناوگان</span>
              <span aria-hidden="true"> · </span>
              <span>{formatNumberFa(overview.dockedCount)} در پایگاه</span>
              {overview.activeTransitCount > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="text-sky-300">
                    {formatNumberFa(overview.activeTransitCount)} در مسیر
                  </span>
                </>
              )}
              {overview.onMissionCount > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="text-amber-300">
                    {formatNumberFa(overview.onMissionCount)} در مأموریت
                  </span>
                </>
              )}
              <span aria-hidden="true"> · </span>
              <span>
                {formatNumberFa(overview.freeDockedShips)} سفینه آزاد در پایگاه
              </span>
            </p>
          </div>

          <form
            onSubmit={handleCreateSubmit}
            className="flex items-center gap-2 w-full md:w-auto"
          >
            <label htmlFor="fleet-create-name" className="sr-only">
              نام ناوگان جدید
            </label>
            <input
              id="fleet-create-name"
              type="text"
              maxLength={32}
              value={newFleetName}
              onChange={(event) => setNewFleetName(event.target.value)}
              placeholder="نام ناوگان جدید..."
              className="flex-1 md:w-56 min-h-[44px] px-3 py-2 rounded-xl border border-white/15 bg-slate-900/90 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 focus-visible:border-amber-400/60"
            />
            <button
              type="submit"
              disabled={newFleetName.trim().length === 0}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>تشکیل ناوگان</span>
            </button>
          </form>
        </div>
      </header>

      {/* Fleet Cards or Empty State */}
      {fleets.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-slate-950/75 px-5 py-10 text-center space-y-2.5">
          <Rocket
            className="w-9 h-9 text-slate-500 mx-auto"
            aria-hidden="true"
          />
          <h3 className="text-sm sm:text-base font-bold text-slate-200">
            هنوز هیچ ناوگانی تشکیل نشده است
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
            از نوار بالا نام دلخواه خود را وارد کرده و با دکمه «تشکیل ناوگان» اولین ناوگان فضایی را بسازید، سفینه‌های آماده را به آن اختصاص دهید و به سیارات دوردست اعزام کنید.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {fleets.map((fleet) => (
            <FleetCard
              key={fleet.id}
              fleet={fleet}
              allShips={ships}
              shipById={shipById}
              unassignedDockedShips={unassignedDockedShips}
              destinations={destinations}
              destinationNameById={destinationNameById}
              tickIntervalSeconds={tickIntervalSeconds}
              nowMs={nowMs}
              availableEnergy={availableEnergy}
              onAssignShip={onAssignShip}
              onRemoveShip={onRemoveShip}
              onDispatchFleet={onDispatchFleet}
              onRecallFleet={onRecallFleet}
              onRefuelFleet={onRefuelFleet}
            />
          ))}
        </div>
      )}
    </section>
  );
};

export default FleetPanel;
