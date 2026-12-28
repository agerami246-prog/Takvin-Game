import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Check,
  Compass,
  DoorOpen,
  Flame,
  Gem,
  Skull,
  Sparkles,
  Swords,
} from 'lucide-react';
import {
  getDungeonExplorationStats,
  type DungeonDirection,
  type DungeonRoomNode,
  type DungeonRoomType,
  type MultiRoomDungeonMap,
} from '../utils/multiRoomDungeonGenerator';

export interface DungeonMinimapHudProps {
  map: MultiRoomDungeonMap;
  onSelectAdjacentRoom: (roomId: string) => void;
  compact?: boolean;
}

interface RoomVisualConfig {
  labelFa: string;
  tileClass: string;
  dotClass: string;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

const ROOM_VISUALS: Record<DungeonRoomType, RoomVisualConfig> = {
  entrance: {
    labelFa: 'ورودی',
    tileClass: 'bg-emerald-950/90 border-emerald-400/80 text-emerald-200',
    dotClass: 'bg-emerald-400',
  },
  corridor: {
    labelFa: 'دالان',
    tileClass: 'bg-slate-800/90 border-slate-500/80 text-slate-300',
    dotClass: 'bg-slate-400',
  },
  combat: {
    labelFa: 'نبرد',
    tileClass: 'bg-rose-950/90 border-rose-500/85 text-rose-200',
    dotClass: 'bg-rose-500',
  },
  treasure: {
    labelFa: 'خزانه',
    tileClass: 'bg-amber-950/90 border-amber-400/85 text-amber-200',
    dotClass: 'bg-amber-400',
  },
  trap: {
    labelFa: 'تله',
    tileClass: 'bg-orange-950/90 border-orange-500/85 text-orange-200',
    dotClass: 'bg-orange-400',
  },
  rest: {
    labelFa: 'پناهگاه',
    tileClass: 'bg-sky-950/90 border-sky-400/85 text-sky-200',
    dotClass: 'bg-sky-400',
  },
  boss: {
    labelFa: 'باس',
    tileClass: 'bg-red-950/95 border-red-400 text-red-100',
    dotClass: 'bg-red-500',
  },
  secret_boss: {
    labelFa: 'باس مخفی',
    tileClass:
      'bg-fuchsia-950/95 border-fuchsia-400 text-fuchsia-100 shadow-[0_0_10px_rgba(232,121,249,0.55)]',
    dotClass: 'bg-fuchsia-400',
  },
};

const LEGEND_TYPES: readonly DungeonRoomType[] = [
  'entrance',
  'combat',
  'treasure',
  'trap',
  'rest',
  'boss',
];

function toFaDigits(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return String(safe).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

function isRoomVisibleOnMap(room: DungeonRoomNode | undefined): room is DungeonRoomNode {
  return Boolean(room && room.discovered && !room.isHiddenSecret);
}

function renderRoomIcon(type: DungeonRoomType, compact: boolean): React.ReactNode {
  const iconClass = compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0';
  switch (type) {
    case 'entrance':
      return <DoorOpen className={iconClass} />;
    case 'combat':
      return <Swords className={iconClass} />;
    case 'treasure':
      return <Gem className={iconClass} />;
    case 'trap':
      return <AlertTriangle className={iconClass} />;
    case 'rest':
      return <Flame className={iconClass} />;
    case 'boss':
      return <Skull className={iconClass} />;
    case 'secret_boss':
      return <Sparkles className={iconClass} />;
    case 'corridor':
    default:
      return <span className="w-1.5 h-1.5 rounded-full bg-slate-300/80" />;
  }
}

export const DungeonMinimapHud: React.FC<DungeonMinimapHudProps> = ({
  map,
  onSelectAdjacentRoom,
  compact = false,
}) => {
  const stats = useMemo(() => getDungeonExplorationStats(map), [map]);
  const currentRoom = map.rooms[map.currentRoomId];

  const {
    rows,
    cols,
    visibleByCoord,
    adjacentRoomIds,
    visibleRoomIds,
  } = useMemo(() => {
    const visibleRooms: DungeonRoomNode[] = [];
    const visibleIds = new Set<string>();
    const coordLookup = new Map<string, DungeonRoomNode>();

    for (const roomId of map.roomOrder) {
      const room = map.rooms[roomId];
      if (!isRoomVisibleOnMap(room)) continue;
      if (!Number.isFinite(room.gridX) || !Number.isFinite(room.gridY)) continue;
      visibleRooms.push(room);
      visibleIds.add(room.id);
      coordLookup.set(`${room.gridX},${room.gridY}`, room);
    }

    if (
      currentRoom &&
      !visibleIds.has(currentRoom.id) &&
      Number.isFinite(currentRoom.gridX) &&
      Number.isFinite(currentRoom.gridY)
    ) {
      visibleRooms.push(currentRoom);
      visibleIds.add(currentRoom.id);
      coordLookup.set(`${currentRoom.gridX},${currentRoom.gridY}`, currentRoom);
    }

    const adjIds = new Set<string>();
    if (currentRoom) {
      for (const neighborId of Object.values(currentRoom.connections)) {
        if (!neighborId) continue;
        const neighbor = map.rooms[neighborId];
        if (neighbor && !neighbor.isHiddenSecret) {
          adjIds.add(neighbor.id);
        }
      }
    }

    if (visibleRooms.length === 0) {
      return {
        rows: [] as number[],
        cols: [] as number[],
        visibleByCoord: coordLookup,
        adjacentRoomIds: adjIds,
        visibleRoomIds: visibleIds,
      };
    }

    let minX = visibleRooms[0].gridX;
    let maxX = visibleRooms[0].gridX;
    let minY = visibleRooms[0].gridY;
    let maxY = visibleRooms[0].gridY;

    for (const room of visibleRooms) {
      if (room.gridX < minX) minX = room.gridX;
      if (room.gridX > maxX) maxX = room.gridX;
      if (room.gridY < minY) minY = room.gridY;
      if (room.gridY > maxY) maxY = room.gridY;
    }

    const rowList: number[] = [];
    for (let y = minY; y <= maxY; y += 1) {
      rowList.push(y);
    }

    const colList: number[] = [];
    for (let x = minX; x <= maxX; x += 1) {
      colList.push(x);
    }

    return {
      rows: rowList,
      cols: colList,
      visibleByCoord: coordLookup,
      adjacentRoomIds: adjIds,
      visibleRoomIds: visibleIds,
    };
  }, [map, currentRoom]);

  const hasVisibleConnection = (room: DungeonRoomNode, dir: DungeonDirection): boolean => {
    const targetId = room.connections[dir];
    return Boolean(targetId && visibleRoomIds.has(targetId));
  };

  const isActiveCorridor = (room: DungeonRoomNode, dir: DungeonDirection): boolean => {
    const targetId = room.connections[dir];
    if (!targetId) return false;
    return room.id === map.currentRoomId || targetId === map.currentRoomId;
  };

  const cellSizeClass = compact ? 'w-7 h-7' : 'w-9 h-9';
  const nodeSizeClass = compact ? 'w-5 h-5 rounded-md' : 'w-6 h-6 rounded-md';

  return (
    <section
      dir="rtl"
      aria-label="نقشه کوچک سیاه‌چال"
      className={`w-full select-none rounded-xl border border-slate-700/80 bg-slate-950/95 text-slate-100 shadow-lg ${
        compact ? 'max-w-[248px] p-2' : 'max-w-[310px] p-2.5'
      }`}
    >
      {/* Compact 1-line RTL header */}
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-800/90 pb-1.5">
        <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-slate-200">
          <Compass className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <span className="truncate">
            اکتشاف: {toFaDigits(stats.discoveredRooms)} / {toFaDigits(stats.totalRooms)} اتاق
          </span>
        </div>

        {stats.secretFound ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-fuchsia-400/70 bg-fuchsia-950/80 px-1.5 py-0.5 text-[10px] font-bold text-fuchsia-200 shadow-[0_0_8px_rgba(232,121,249,0.45)]">
            <Sparkles className="h-2.5 w-2.5 text-fuchsia-300" />
            <span>باس مخفی</span>
          </span>
        ) : (
          <span className="shrink-0 text-[10px] font-medium text-slate-400">
            {toFaDigits(stats.progressPct)}٪
          </span>
        )}
      </div>

      {/* Fog-of-War 2D connected room grid (LTR spatial orientation: E=right, W=left, N=up, S=down) */}
      <div
        dir="ltr"
        className={`overflow-auto rounded-lg border border-slate-800/80 bg-slate-900/75 p-2 ${
          compact ? 'max-h-[156px]' : 'max-h-[212px]'
        }`}
      >
        <div className="mx-auto flex w-max flex-col items-center justify-center">
          {rows.map((y) => (
            <div key={y} className="flex items-center">
              {cols.map((x) => {
                const room = visibleByCoord.get(`${x},${y}`);
                if (!room) {
                  return <div key={`${x},${y}`} className={`${cellSizeClass} shrink-0`} />;
                }

                const isCurrent = room.id === map.currentRoomId;
                const isAdjacent = !isCurrent && adjacentRoomIds.has(room.id);
                const visual = ROOM_VISUALS[room.type];
                const showClearedBadge =
                  room.cleared &&
                  !isCurrent &&
                  (room.type === 'combat' ||
                    room.type === 'trap' ||
                    room.type === 'treasure' ||
                    room.type === 'boss' ||
                    room.type === 'secret_boss');

                const showN = hasVisibleConnection(room, 'N');
                const showS = hasVisibleConnection(room, 'S');
                const showE = hasVisibleConnection(room, 'E');
                const showW = hasVisibleConnection(room, 'W');

                const corridorColor = (dir: DungeonDirection) =>
                  isActiveCorridor(room, dir) ? 'bg-cyan-400/85' : 'bg-slate-600/85';

                const nodeBaseClass = `relative z-10 flex items-center justify-center border transition-transform ${nodeSizeClass} ${visual.tileClass} ${
                  isCurrent
                    ? 'scale-110 ring-2 ring-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.85)]'
                    : isAdjacent
                    ? 'cursor-pointer ring-1 ring-amber-300/85 hover:scale-110 active:scale-95'
                    : room.visited
                    ? 'opacity-90'
                    : 'opacity-70'
                }`;

                return (
                  <div
                    key={room.id}
                    className={`relative flex shrink-0 items-center justify-center ${cellSizeClass}`}
                  >
                    {/* Static corridor lines connecting discovered rooms */}
                    {showN && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute top-0 left-1/2 h-1/2 w-0.5 -translate-x-1/2 ${corridorColor(
                          'N'
                        )}`}
                      />
                    )}
                    {showS && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute bottom-0 left-1/2 h-1/2 w-0.5 -translate-x-1/2 ${corridorColor(
                          'S'
                        )}`}
                      />
                    )}
                    {showE && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute right-0 top-1/2 h-0.5 w-1/2 -translate-y-1/2 ${corridorColor(
                          'E'
                        )}`}
                      />
                    )}
                    {showW && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute left-0 top-1/2 h-0.5 w-1/2 -translate-y-1/2 ${corridorColor(
                          'W'
                        )}`}
                      />
                    )}

                    {isAdjacent ? (
                      <button
                        type="button"
                        onClick={() => onSelectAdjacentRoom(room.id)}
                        title={`${room.titleFa} (${visual.labelFa})`}
                        aria-label={`حرکت به ${room.titleFa}`}
                        className={nodeBaseClass}
                      >
                        {renderRoomIcon(room.type, compact)}
                        {showClearedBadge && (
                          <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-emerald-500 text-slate-950">
                            <Check className="h-2 w-2 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    ) : (
                      <div
                        role="img"
                        title={`${room.titleFa} (${visual.labelFa})`}
                        aria-label={
                          isCurrent ? `موقعیت فعلی: ${room.titleFa}` : `${room.titleFa}`
                        }
                        className={nodeBaseClass}
                      >
                        {renderRoomIcon(room.type, compact)}
                        {isCurrent && (
                          <span
                            aria-hidden="true"
                            className="absolute -top-1 -right-1 h-2 w-2 rounded-full border border-slate-950 bg-cyan-300"
                          />
                        )}
                        {showClearedBadge && (
                          <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-emerald-500 text-slate-950">
                            <Check className="h-2 w-2 stroke-[3]" />
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Compact room indicator & legend */}
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-300">
        <span className="truncate font-medium text-cyan-200">
          {currentRoom ? currentRoom.titleFa : 'اتاق نامشخص'}
        </span>
        {adjacentRoomIds.size > 0 && (
          <span className="shrink-0 text-amber-300/90">اتاق مجاور را لمس کنید</span>
        )}
      </div>

      {!compact && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-slate-800/80 pt-1.5 text-[10px] text-slate-400">
          {LEGEND_TYPES.map((type) => (
            <span key={type} className="inline-flex items-center gap-1">
              <span className={`h-2 w-2 rounded-full ${ROOM_VISUALS[type].dotClass}`} />
              <span>{ROOM_VISUALS[type].labelFa}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
};

export default DungeonMinimapHud;
