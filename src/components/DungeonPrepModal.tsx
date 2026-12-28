import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Minus,
  Plus,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import type { DungeonSpec } from '../data/planetLore';
import type {
  DungeonDeploymentConfig,
  DungeonFormationCounts,
  DungeonFormationRow,
  Hero,
} from '../types/game';
import {
  adjustFormationRowCount,
  autoFillDungeonSquadFormation,
  buildDungeonDeploymentFromPrep,
  clampFormationCountsToAvailable,
  DUNGEON_FORMATION_ROWS,
  evaluateDungeonSquadReadiness,
  FORMATION_ROW_META,
  getActiveRestingHeroIds,
  loadDungeonSquadPrepState,
  MAX_DUNGEON_SQUAD_HEROES,
  resolveDefaultHeroFormationRow,
  saveDungeonSquadPrepState,
} from '../utils/dungeonSquadPrepEngine';

export interface DungeonPrepModalProps {
  readonly isOpen: boolean;
  readonly saveId: string;
  readonly dungeon: DungeonSpec;
  readonly heroes: readonly Hero[];
  readonly availableSoldiers: number;
  readonly villageSoldiers: number;
  readonly nativeSoldiersTotal: number;
  readonly currentBattleEnergy: number;
  readonly maxBattleEnergy: number;
  readonly currentStoredEnergy: number;
  readonly onConfirmEnter: (dungeon: DungeonSpec, deployment: DungeonDeploymentConfig) => void;
  readonly onOpenBarracks: () => void;
  readonly onClose: () => void;
}

const ROW_STYLE: Readonly<
  Record<
    DungeonFormationRow,
    {
      borderCls: string;
      bgCls: string;
      badgeCls: string;
      textCls: string;
    }
  >
> = {
  frontline: {
    borderCls: 'border-rose-400/50',
    bgCls: 'bg-rose-950/35',
    badgeCls: 'bg-rose-500/20 border-rose-400/60 text-rose-200',
    textCls: 'text-rose-200',
  },
  midline: {
    borderCls: 'border-amber-400/50',
    bgCls: 'bg-amber-950/30',
    badgeCls: 'bg-amber-500/20 border-amber-400/60 text-amber-200',
    textCls: 'text-amber-200',
  },
  backline: {
    borderCls: 'border-sky-400/50',
    bgCls: 'bg-sky-950/35',
    badgeCls: 'bg-sky-500/20 border-sky-400/60 text-sky-200',
    textCls: 'text-sky-200',
  },
};

export const DungeonPrepModal: React.FC<DungeonPrepModalProps> = ({
  isOpen,
  saveId,
  dungeon,
  heroes,
  availableSoldiers,
  villageSoldiers,
  nativeSoldiersTotal,
  currentBattleEnergy,
  maxBattleEnergy,
  currentStoredEnergy,
  onConfirmEnter,
  onOpenBarracks,
  onClose,
}) => {
  const submitLockRef = useRef(false);

  const [restingHeroesUntilMs, setRestingHeroesUntilMs] = useState<Record<string, number>>({});
  const [selectedHeroIds, setSelectedHeroIds] = useState<string[]>([]);
  const [heroFormationRows, setHeroFormationRows] = useState<Record<string, DungeonFormationRow>>(
    {},
  );
  const [formationCounts, setFormationCounts] = useState<DungeonFormationCounts>({
    frontline: 0,
    midline: 0,
    backline: 0,
  });

  useHardwareBackDismiss(isOpen, onClose, { priority: 88 });

  // Hydrate last preferred formation isolated strictly per saveId whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    submitLockRef.current = false;

    const nowMs = Date.now();
    const persisted = loadDungeonSquadPrepState(saveId);
    const activeRestingMap: Record<string, number> = {};
    if (persisted?.restingHeroesUntilMs) {
      for (const [id, until] of Object.entries(persisted.restingHeroesUntilMs)) {
        if (until > nowMs) activeRestingMap[id] = until;
      }
    }
    const restingIds = getActiveRestingHeroIds(activeRestingMap, nowMs);
    setRestingHeroesUntilMs(activeRestingMap);

    const validHeroIdSet = new Set(heroes.map((h) => h.id));
    const savedValidHeroes = (persisted?.selectedHeroIds ?? []).filter((id) =>
      validHeroIdSet.has(id),
    );

    if (savedValidHeroes.length > 0) {
      const nextRows: Record<string, DungeonFormationRow> = {};
      for (const h of heroes) {
        nextRows[h.id] =
          persisted?.heroFormationRows?.[h.id] ?? resolveDefaultHeroFormationRow(h);
      }
      setSelectedHeroIds(savedValidHeroes.slice(0, MAX_DUNGEON_SQUAD_HEROES));
      setHeroFormationRows(nextRows);
      setFormationCounts(
        clampFormationCountsToAvailable(persisted?.formationCounts, availableSoldiers),
      );
      return;
    }

    const auto = autoFillDungeonSquadFormation({
      heroes,
      availableSoldiers,
      restingHeroIds: restingIds,
    });
    const nextRows: Record<string, DungeonFormationRow> = {};
    for (const h of heroes) {
      nextRows[h.id] = auto.heroFormationRows[h.id] ?? resolveDefaultHeroFormationRow(h);
    }
    setSelectedHeroIds(auto.selectedHeroIds);
    setHeroFormationRows(nextRows);
    setFormationCounts(auto.formationCounts);
  }, [isOpen, saveId, dungeon.id, heroes, availableSoldiers]);

  const restingHeroIds = useMemo(
    () => getActiveRestingHeroIds(restingHeroesUntilMs, Date.now()),
    [restingHeroesUntilMs],
  );
  const restingHeroIdSet = useMemo(() => new Set(restingHeroIds), [restingHeroIds]);

  const readiness = useMemo(
    () =>
      evaluateDungeonSquadReadiness({
        dungeonRecommendedLevel: dungeon.recommendedLevel,
        heroes,
        selectedHeroIds,
        heroFormationRows,
        formationCounts,
        availableSoldiers,
        currentBattleEnergy,
        currentStoredEnergy,
        restingHeroIds,
      }),
    [
      dungeon.recommendedLevel,
      heroes,
      selectedHeroIds,
      heroFormationRows,
      formationCounts,
      availableSoldiers,
      currentBattleEnergy,
      currentStoredEnergy,
      restingHeroIds,
    ],
  );

  const remainingUnassignedSoldiers = Math.max(0, availableSoldiers - readiness.totalSoldiersSent);

  const handleAutoFill = useCallback(() => {
    const auto = autoFillDungeonSquadFormation({
      heroes,
      availableSoldiers,
      restingHeroIds,
    });
    const nextRows: Record<string, DungeonFormationRow> = {};
    for (const h of heroes) {
      nextRows[h.id] = auto.heroFormationRows[h.id] ?? resolveDefaultHeroFormationRow(h);
    }
    setSelectedHeroIds(auto.selectedHeroIds);
    setHeroFormationRows(nextRows);
    setFormationCounts(auto.formationCounts);
  }, [heroes, availableSoldiers, restingHeroIds]);

  const handleToggleHero = useCallback((hero: Hero) => {
    setSelectedHeroIds((prev) => {
      if (prev.includes(hero.id)) {
        return prev.filter((id) => id !== hero.id);
      }
      if (prev.length >= MAX_DUNGEON_SQUAD_HEROES) {
        return prev;
      }
      return [...prev, hero.id];
    });
    setHeroFormationRows((prev) =>
      prev[hero.id] ? prev : { ...prev, [hero.id]: resolveDefaultHeroFormationRow(hero) },
    );
  }, []);

  const handleCycleHeroRow = useCallback((hero: Hero, row: DungeonFormationRow) => {
    setHeroFormationRows((prev) => ({
      ...prev,
      [hero.id]: row,
    }));
  }, []);

  const handleAdjustRowSoldiers = useCallback(
    (row: DungeonFormationRow, delta: number) => {
      setFormationCounts((prev) =>
        adjustFormationRowCount(prev, row, delta, availableSoldiers),
      );
    },
    [availableSoldiers],
  );

  const handleConfirm = useCallback(() => {
    if (!readiness.canAffordDispatch || submitLockRef.current) return;
    submitLockRef.current = true;

    saveDungeonSquadPrepState(saveId, {
      selectedHeroIds: readiness.selectedHeroIds,
      heroFormationRows: readiness.heroFormationRows,
      formationCounts: readiness.formationCounts,
      restingHeroesUntilMs,
    });

    const deployment = buildDungeonDeploymentFromPrep(readiness, 1);
    onConfirmEnter(dungeon, deployment);
  }, [dungeon, onConfirmEnter, readiness, restingHeroesUntilMs, saveId]);

  if (!isOpen) return null;

  const powerPct = Math.max(
    0,
    Math.min(100, Math.round((readiness.totalSquadPower / Math.max(1, readiness.recommendedPower)) * 100)),
  );
  const riskBadgeClass =
    readiness.riskLevel === 'low'
      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
      : readiness.riskLevel === 'balanced'
        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
        : 'bg-rose-500/20 border-rose-400/60 text-rose-200';
  const powerBarClass =
    readiness.riskLevel === 'low'
      ? 'bg-emerald-400'
      : readiness.riskLevel === 'balanced'
        ? 'bg-amber-400'
        : 'bg-rose-500';

  const selectedHeroSet = new Set(readiness.selectedHeroIds);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`آماده‌سازی تیم برای ${dungeon.name}`}
      dir="rtl"
      className="fixed inset-0 z-[88] flex items-end sm:items-center justify-center bg-black/80 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-4 overflow-hidden"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#0e1322] border border-amber-400/45 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-start justify-between gap-2.5 border-b border-white/10 bg-[#141b2f] px-3.5 py-3 sm:px-5">
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-300 flex items-center justify-center">
              <Swords className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-white truncate">
                {dungeon.name}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                سطح پیشنهادی {dungeon.recommendedLevel.toLocaleString('fa-IR')} · باس: {dungeon.bossName}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="بستن"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] shrink-0 inline-flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 py-3 sm:px-5 space-y-3.5">
          {/* Live Power vs Dungeon Recommended Power */}
          <div className="rounded-xl bg-[#131a2e] border border-white/10 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-extrabold text-slate-200">
                  مقایسه قدرت تیم و دانجن
                </span>
                <span
                  data-testid="prep-risk-badge"
                  className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] font-black ${riskBadgeClass}`}
                >
                  {readiness.riskLabelFa}
                </span>
              </div>
              <button
                type="button"
                onClick={handleAutoFill}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/55 px-3 text-xs font-black text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>⚡ چیدمان خودکار</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center tabular-nums">
              <div className="rounded-lg bg-[#0b101d] border border-white/10 px-2.5 py-2">
                <div className="text-[10px] text-slate-400">قدرت تیم انتخاب‌شده</div>
                <div className="text-sm sm:text-base font-black text-emerald-300">
                  {readiness.totalSquadPower.toLocaleString('fa-IR')}
                </div>
                {readiness.formationSynergyPower > 0 && (
                  <div className="text-[10px] text-cyan-300 font-bold">
                    +{readiness.formationSynergyPower.toLocaleString('fa-IR')} هماهنگی آرایش
                  </div>
                )}
              </div>
              <div className="rounded-lg bg-[#0b101d] border border-white/10 px-2.5 py-2">
                <div className="text-[10px] text-slate-400">قدرت پیشنهادی دانجن</div>
                <div className="text-sm sm:text-base font-black text-amber-200">
                  {readiness.recommendedPower.toLocaleString('fa-IR')}
                </div>
                {readiness.powerDeficitMultiplier > 1 && (
                  <div className="text-[10px] text-rose-300 font-bold">
                    ضریب فشار دشمن: ×{readiness.powerDeficitMultiplier.toLocaleString('fa-IR')}
                  </div>
                )}
              </div>
            </div>

            <div className="h-2.5 w-full rounded-full bg-slate-950 border border-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-[width] duration-200 ${powerBarClass}`}
                style={{ width: `${powerPct}%` }}
              />
            </div>
          </div>

          {/* 3-Row Tactical Soldier Formation */}
          <div className="rounded-xl bg-[#131a2e] border border-white/10 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Users className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                <h3 className="text-xs sm:text-sm font-black text-white">
                  آرایش ۳خطه سربازان
                </h3>
              </div>
              <div className="text-[11px] font-bold text-slate-300 tabular-nums">
                موجودی ارتش: {availableSoldiers.toLocaleString('fa-IR')} (
                {villageSoldiers.toLocaleString('fa-IR')} شهر
                {nativeSoldiersTotal > 0
                  ? ` + ${nativeSoldiersTotal.toLocaleString('fa-IR')} بومی`
                  : ''}
                ) · آزاد: {remainingUnassignedSoldiers.toLocaleString('fa-IR')}
              </div>
            </div>

            <div className="space-y-2">
              {DUNGEON_FORMATION_ROWS.map((rowId) => {
                const meta = FORMATION_ROW_META[rowId];
                const style = ROW_STYLE[rowId];
                const count = readiness.formationCounts[rowId];
                return (
                  <div
                    key={rowId}
                    className={`rounded-xl border p-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${style.borderCls} ${style.bgCls}`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-black ${style.textCls}`}>
                          {meta.labelFa}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-300 leading-snug">{meta.hintFa}</p>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 shrink-0 tabular-nums">
                      <button
                        type="button"
                        aria-label={`کاهش سرباز ${meta.shortLabelFa}`}
                        disabled={count <= 0}
                        onClick={() => handleAdjustRowSoldiers(rowId, -1)}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl bg-slate-900 border border-white/15 text-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Minus className="w-4 h-4" aria-hidden="true" />
                      </button>

                      <div className="min-w-[48px] text-center">
                        <span className="text-sm font-black text-white">
                          {count.toLocaleString('fa-IR')}
                        </span>
                      </div>

                      <button
                        type="button"
                        aria-label={`افزایش سرباز ${meta.shortLabelFa}`}
                        disabled={remainingUnassignedSoldiers <= 0}
                        onClick={() => handleAdjustRowSoldiers(rowId, 1)}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl bg-slate-900 border border-white/15 text-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Hero Selection & Row Placement */}
          <div className="rounded-xl bg-[#131a2e] border border-white/10 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-black text-white">
                قهرمانان فعال ({readiness.selectedHeroIds.length.toLocaleString('fa-IR')}/
                {MAX_DUNGEON_SQUAD_HEROES.toLocaleString('fa-IR')})
              </h3>
              <span className="text-[10px] text-slate-400">
                انتخاب قهرمان و ردیف استقرار
              </span>
            </div>

            {heroes.length === 0 ? (
              <p className="text-xs text-rose-300 font-bold">
                هنوز قهرمانی در شهر ندارید.
              </p>
            ) : (
              <div className="space-y-2">
                {heroes.map((hero) => {
                  const isSelected = selectedHeroSet.has(hero.id);
                  const isResting = restingHeroIdSet.has(hero.id);
                  const assignedRow =
                    readiness.heroFormationRows[hero.id] ??
                    heroFormationRows[hero.id] ??
                    resolveDefaultHeroFormationRow(hero);

                  return (
                    <div
                      key={hero.id}
                      className={`rounded-xl border p-2.5 transition-colors ${
                        isSelected
                          ? 'bg-[#1a2440] border-emerald-400/55'
                          : 'bg-[#0b101d] border-white/10 opacity-85'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleHero(hero)}
                          className="min-h-[44px] flex-1 min-w-0 flex items-center justify-between gap-2 text-right cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-black text-white truncate">
                                {hero.name}
                              </span>
                              {isResting && (
                                <span className="shrink-0 rounded bg-amber-500/20 border border-amber-400/50 px-1.5 py-0.5 text-[9px] font-black text-amber-200">
                                  استراحت
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-300 truncate tabular-nums">
                              {hero.heroClass} · قدرت {Math.round(hero.power).toLocaleString('fa-IR')}
                            </div>
                          </div>

                          <span
                            className={`shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-black border ${
                              isSelected
                                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                                : 'bg-white/5 border-white/15 text-slate-300'
                            }`}
                          >
                            {isSelected ? 'فعال' : 'انتخاب'}
                          </span>
                        </button>
                      </div>

                      {isSelected && (
                        <div className="mt-2 grid grid-cols-3 gap-1.5">
                          {DUNGEON_FORMATION_ROWS.map((rowId) => {
                            const active = assignedRow === rowId;
                            return (
                              <button
                                key={`${hero.id}_${rowId}`}
                                type="button"
                                onClick={() => handleCycleHeroRow(hero, rowId)}
                                className={`min-h-[44px] rounded-lg border text-[11px] font-black transition-colors cursor-pointer ${
                                  active
                                    ? ROW_STYLE[rowId].badgeCls
                                    : 'bg-slate-900 border-white/10 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {FORMATION_ROW_META[rowId].shortLabelFa}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dispatch Energy Cost (Transparent Split) */}
          <div className="rounded-xl bg-[#131a2e] border border-white/10 p-3 space-y-2">
            <div className="text-xs font-black text-white">هزینه انرژی اعزام</div>
            <div className="grid grid-cols-2 gap-2 text-center tabular-nums">
              <div
                className={`rounded-lg border px-2.5 py-2 ${
                  readiness.canAffordBattleEnergy
                    ? 'bg-[#0b101d] border-amber-400/35'
                    : 'bg-rose-950/50 border-rose-500/60'
                }`}
              >
                <div className="flex items-center justify-center gap-1 text-[10px] text-amber-200 font-bold">
                  <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{readiness.battleEnergyLabelFa}</span>
                </div>
                <div className="text-xs sm:text-sm font-black text-white mt-0.5">
                  {readiness.battleEnergyCost.toLocaleString('fa-IR')} /{' '}
                  {Math.floor(currentBattleEnergy).toLocaleString('fa-IR')}{' '}
                  <span className="text-[10px] text-slate-400">
                    (سقف {Math.floor(maxBattleEnergy).toLocaleString('fa-IR')})
                  </span>
                </div>
              </div>

              <div
                className={`rounded-lg border px-2.5 py-2 ${
                  readiness.canAffordStoredEnergy
                    ? 'bg-[#0b101d] border-sky-400/35'
                    : 'bg-rose-950/50 border-rose-500/60'
                }`}
              >
                <div className="flex items-center justify-center gap-1 text-[10px] text-sky-200 font-bold">
                  <BatteryCharging className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{readiness.storedEnergyLabelFa}</span>
                </div>
                <div className="text-xs sm:text-sm font-black text-white mt-0.5">
                  {readiness.storedEnergyCost.toLocaleString('fa-IR')} /{' '}
                  {Math.floor(currentStoredEnergy).toLocaleString('fa-IR')}
                </div>
              </div>
            </div>
          </div>

          {/* Warnings */}
          {readiness.warningsFa.length > 0 && (
            <div className="rounded-xl bg-amber-950/40 border border-amber-400/45 p-3 space-y-1">
              {readiness.warningsFa.map((warning, idx) => (
                <div
                  key={`warn_${idx}`}
                  className="flex items-start gap-2 text-[11px] font-bold text-amber-100 leading-relaxed"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{warning}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer CTAs */}
        <div className="shrink-0 border-t border-white/10 bg-[#141b2f] px-3.5 py-3 sm:px-5 flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={onOpenBarracks}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/55 px-4 py-2.5 text-xs sm:text-sm font-black text-rose-100 transition-colors cursor-pointer"
          >
            <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>🛡️ ساخت سرباز تازه</span>
          </button>

          <button
            type="button"
            disabled={!readiness.canAffordDispatch}
            onClick={handleConfirm}
            className={`flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-black transition-colors ${
              readiness.canAffordDispatch
                ? 'bg-gradient-to-l from-amber-400 via-yellow-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 cursor-pointer'
                : 'bg-slate-800 text-slate-400 border border-white/10 cursor-not-allowed'
            }`}
          >
            <Swords className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>⚔️ ورود به سیاه‌چال</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default DungeonPrepModal;
