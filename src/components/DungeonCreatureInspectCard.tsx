import React from 'react';
import {
  Crown,
  Flame,
  ShieldAlert,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import type {
  DungeonCreatureProfile,
  DungeonDangerRank,
} from '../utils/multiRoomDungeonGenerator';

export interface DungeonCreatureInspectCardProps {
  creature: DungeonCreatureProfile;
  playerPower?: number;
  isScanned?: boolean;
  onMarkScanned?: (creatureId: string) => void;
  onClose: () => void;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

const DANGER_RANK_STYLES: Record<DungeonDangerRank, string> = {
  F: 'border-slate-500/70 bg-slate-800/90 text-slate-200',
  E: 'border-emerald-500/70 bg-emerald-950/90 text-emerald-200',
  D: 'border-sky-500/70 bg-sky-950/90 text-sky-200',
  C: 'border-amber-400/80 bg-amber-950/90 text-amber-200',
  B: 'border-orange-400/80 bg-orange-950/90 text-orange-200',
  A: 'border-rose-400/85 bg-rose-950/90 text-rose-200',
  S: 'border-fuchsia-400/85 bg-fuchsia-950/90 text-fuchsia-100',
};

interface TacticalComparison {
  labelFa: string;
  toneClass: string;
}

function toFaDigits(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return String(safe).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

function getTacticalComparison(
  creaturePower: number,
  playerPower?: number
): TacticalComparison | null {
  if (typeof playerPower !== 'number' || !Number.isFinite(playerPower) || playerPower < 0) {
    return null;
  }

  const ratio = playerPower / Math.max(1, creaturePower);
  if (ratio >= 1.15) {
    return {
      labelFa: 'برتری با شماست',
      toneClass: 'border-emerald-500/45 bg-emerald-950/75 text-emerald-200',
    };
  }
  if (ratio >= 0.85) {
    return {
      labelFa: 'نبرد برابر',
      toneClass: 'border-amber-500/45 bg-amber-950/75 text-amber-200',
    };
  }
  return {
    labelFa: 'خطر بالا',
    toneClass: 'border-rose-500/50 bg-rose-950/80 text-rose-200',
  };
}

export const DungeonCreatureInspectCard: React.FC<DungeonCreatureInspectCardProps> = ({
  creature,
  playerPower,
  isScanned = false,
  onMarkScanned,
  onClose,
}) => {
  const safeCreaturePower = Number.isFinite(creature.power)
    ? Math.max(0, Math.round(creature.power))
    : 0;
  const hasPlayerPower =
    typeof playerPower === 'number' && Number.isFinite(playerPower) && playerPower >= 0;
  const tactical = getTacticalComparison(safeCreaturePower, playerPower);
  const rankStyle = DANGER_RANK_STYLES[creature.dangerRank] ?? DANGER_RANK_STYLES.C;
  const drops = Array.isArray(creature.possibleDropsFa)
    ? creature.possibleDropsFa.filter((item) => typeof item === 'string' && item.trim().length > 0)
    : [];

  return (
    <section
      dir="rtl"
      role="dialog"
      aria-label={`بررسی موجود: ${creature.nameFa}`}
      className="w-full max-w-md select-none rounded-t-2xl border border-slate-700/85 bg-slate-950/94 p-3.5 text-slate-100 shadow-2xl backdrop-blur-md sm:rounded-2xl sm:p-4"
    >
      {/* Mobile bottom-sheet drag indicator */}
      <div
        aria-hidden="true"
        className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-slate-700/90 sm:hidden"
      />

      {/* Header: Creature Name, Danger Rank, Boss Badge, Close Button */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-800/90 pb-2.5">
        <div className="min-w-0 flex-1 space-y-1.5">
          <h3 className="truncate text-sm font-bold tracking-wide text-slate-50 sm:text-base">
            {creature.nameFa}
          </h3>

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold leading-none whitespace-nowrap ${rankStyle}`}
            >
              رده خطر: {creature.dangerRank}
            </span>

            {creature.isSecretBoss ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-fuchsia-400/75 bg-fuchsia-950/85 px-2 py-0.5 text-[11px] font-bold leading-none text-fuchsia-100 whitespace-nowrap">
                <Sparkles className="h-3 w-3 shrink-0 text-fuchsia-300" />
                <span>باس مخفی</span>
              </span>
            ) : creature.isBoss ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-red-400/75 bg-red-950/85 px-2 py-0.5 text-[11px] font-bold leading-none text-red-100 whitespace-nowrap">
                <Crown className="h-3 w-3 shrink-0 text-amber-300" />
                <span>باس اتاق</span>
              </span>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="بستن کارت بررسی موجود"
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          <X className="h-3.5 w-3.5 shrink-0" />
          <span>بستن</span>
        </button>
      </div>

      {/* Compact 2-Column Stat Strip */}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div className="flex min-w-0 items-center gap-1.5 rounded-xl border border-slate-800/90 bg-slate-900/75 px-2.5 py-2 text-xs">
          <Flame className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <p className="truncate text-slate-300">
            <span className="text-slate-400">عنصر: </span>
            <span className="font-semibold text-slate-100">{creature.elementFa}</span>
          </p>
        </div>

        <div className="flex min-w-0 items-center gap-1.5 rounded-xl border border-slate-800/90 bg-slate-900/75 px-2.5 py-2 text-xs">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <p className="truncate text-cyan-100">
            <span className="text-slate-400">نقطه ضعف: </span>
            <span className="font-semibold text-cyan-200">{creature.weaknessFa}</span>
          </p>
        </div>

        <div className="col-span-2 flex items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-900/75 px-2.5 py-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs tabular-nums">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-100">
              <Swords className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span>قدرت موجود: {toFaDigits(safeCreaturePower)}</span>
            </span>
            {hasPlayerPower && (
              <span className="text-[11px] font-medium text-slate-400">
                در برابر قدرت شما: {toFaDigits(playerPower)}
              </span>
            )}
          </div>

          {tactical && (
            <span
              className={`shrink-0 rounded-lg border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${tactical.toneClass}`}
            >
              {tactical.labelFa}
            </span>
          )}
        </div>
      </div>

      {/* 1-Line Biology Note */}
      {creature.biologyNoteFa && (
        <p
          title={creature.biologyNoteFa}
          className="mt-2.5 truncate border-b border-slate-800/80 pb-2 text-[11px] leading-relaxed text-slate-300"
        >
          {creature.biologyNoteFa}
        </p>
      )}

      {/* Possible Drops Chips */}
      {drops.length > 0 && (
        <div className="mt-2">
          <div className="mb-1.5 text-[10px] font-medium text-slate-400">غنائم احتمالی</div>
          <div className="flex flex-wrap items-center gap-1.5">
            {drops.map((drop) => (
              <span
                key={drop}
                className="rounded-lg border border-amber-500/30 bg-amber-950/35 px-2 py-0.5 text-[11px] font-medium text-amber-200"
              >
                {drop}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Scan Action / Scanned Status */}
      <div className="mt-3">
        {isScanned ? (
          <div
            role="status"
            className="flex min-h-[42px] w-full items-center justify-center rounded-xl border border-emerald-500/45 bg-emerald-950/60 px-3 py-2 text-xs font-semibold text-emerald-200"
          >
            ✓ نقطه ضعف ثبت شد
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onMarkScanned?.(creature.id)}
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-cyan-400/50 bg-cyan-600/90 px-3 py-2 text-xs font-bold text-slate-950 shadow-sm transition-all hover:bg-cyan-500 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            🔍 ثبت اسکن و کشف نقطه ضعف (+۱۰٪ شناخت تاکتیکی)
          </button>
        )}
      </div>
    </section>
  );
};

export default DungeonCreatureInspectCard;
