export type DungeonRoomType =
  | 'entrance'
  | 'corridor'
  | 'combat'
  | 'treasure'
  | 'trap'
  | 'rest'
  | 'boss'
  | 'secret_boss';

export type DungeonDirection = 'N' | 'S' | 'E' | 'W';

export type DungeonDangerRank = 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S';

export interface DungeonCreatureProfile {
  id: string;
  nameFa: string;
  elementFa: string;
  dangerRank: DungeonDangerRank;
  weaknessFa: string;
  biologyNoteFa: string;
  power: number;
  isBoss?: boolean;
  isSecretBoss?: boolean;
  possibleDropsFa: string[];
}

export interface DungeonRoomNode {
  id: string;
  index: number;
  gridX: number;
  gridY: number;
  type: DungeonRoomType;
  titleFa: string;
  connections: Partial<Record<DungeonDirection, string>>;
  isHiddenSecret?: boolean;
  discovered: boolean;
  visited: boolean;
  cleared: boolean;
  trapDisarmed?: boolean;
  treasureOpened?: boolean;
  creatures: DungeonCreatureProfile[];
}

export interface MultiRoomDungeonMap {
  seedKey: string;
  dungeonLevel: number;
  rooms: Record<string, DungeonRoomNode>;
  roomOrder: string[];
  currentRoomId: string;
  entranceRoomId: string;
  bossRoomId: string;
  secretBossRoomId: string | null;
}

export interface GenerateMultiRoomDungeonParams {
  seed: string | number;
  dungeonLevel: number;
  hasHotelRumor?: boolean;
}

export interface DungeonExplorationStats {
  totalRooms: number;
  discoveredRooms: number;
  visitedRooms: number;
  clearedRooms: number;
  secretFound: boolean;
  progressPct: number;
}

interface CreatureTemplate {
  nameFa: string;
  elementFa: string;
  weaknessFa: string;
  biologyNoteFa: string;
  powerFactor: number;
  possibleDropsFa: string[];
}

interface GridDraftNode {
  id: string;
  index: number;
  gridX: number;
  gridY: number;
  connections: Partial<Record<DungeonDirection, string>>;
}

const DIRECTIONS: readonly DungeonDirection[] = ['N', 'S', 'E', 'W'];

const DIRECTION_DELTAS: Record<DungeonDirection, { dx: number; dy: number }> = {
  N: { dx: 0, dy: -1 },
  S: { dx: 0, dy: 1 },
  E: { dx: 1, dy: 0 },
  W: { dx: -1, dy: 0 },
};

const OPPOSITE_DIRECTION: Record<DungeonDirection, DungeonDirection> = {
  N: 'S',
  S: 'N',
  E: 'W',
  W: 'E',
};

const DANGER_RANKS: readonly DungeonDangerRank[] = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];

const ROOM_TITLES_FA: Record<DungeonRoomType, readonly string[]> = {
  entrance: ['دروازه ورودی سیاه‌چال', 'تالار آغازین دخمه'],
  corridor: ['دالان سنگی خاموش', 'گذرگاه مه‌آلود', 'راهروی مشعل‌های خاموش', 'معبر زیرزمینی'],
  combat: ['میدان کمین نگهبانان', 'تالار شکارچیان سایه', 'محوطه نبرد خونین', 'قرارگاه هیولاهای خفته'],
  treasure: ['خزانه گمشده باستانی', 'انبار عتیقه‌های مهرشده', 'اتاق صندوقچه‌های زرین'],
  trap: ['دهلیز تیغ‌های پنهان', 'تالار تله‌های مکانیکی', 'گذرگاه سنگ‌فرش سمی'],
  rest: ['پناهگاه آتش آرام', 'چشمه نور ترمیم‌گر', 'خلوتگاه امن ماجراجویان'],
  boss: ['تختگاه فرمانروای سیاه‌چال', 'محراب نگهبان اعظم'],
  secret_boss: ['نهان‌خانه سایه فراموش‌شده', 'تالار مخفی عهد کهن'],
};

const COMBAT_CREATURES: readonly CreatureTemplate[] = [
  {
    nameFa: 'خزنده سایه‌رو',
    elementFa: 'تاریکی',
    weaknessFa: 'نور و آتش',
    biologyNoteFa: 'پوست این موجود در تاریکی مطلق استتار می‌کند و با حسگرهای لرزشی شکار را می‌یابد.',
    powerFactor: 1.0,
    possibleDropsFa: ['چنگال سایه', 'جوهر تاریک', 'سکه کهن'],
  },
  {
    nameFa: 'نگهبان زنگارپوش',
    elementFa: 'فلز',
    weaknessFa: 'صاعقه و اسید',
    biologyNoteFa: 'زره فرسوده‌ای که با هسته جادویی باستانی به حرکت درآمده و در برابر ضربه مستقیم مقاوم است.',
    powerFactor: 1.15,
    possibleDropsFa: ['تکه زره باستانی', 'هسته آهنین', 'سنگ تیزکننده'],
  },
  {
    nameFa: 'عنکبوت کریستالی',
    elementFa: 'زمین',
    weaknessFa: 'ضربه سنگین و آتش',
    biologyNoteFa: 'بدن بلورین آن تارهایی از جنس کوارتز تیز می‌تند که عبور از دالان‌ها را دشوار می‌کند.',
    powerFactor: 0.95,
    possibleDropsFa: ['بلور شفاف', 'تار کریستالی', 'سم بلورین'],
  },
  {
    nameFa: 'شبح خاکستر',
    elementFa: 'آتش',
    weaknessFa: 'یخ و آب',
    biologyNoteFa: 'از بقایای مشعل‌داران گمشده شکل گرفته و با هر حمله موجی از اخگر پراکنده می‌سازد.',
    powerFactor: 1.08,
    possibleDropsFa: ['خاکستر جادویی', 'اخگر پایدار', 'طلسم گرما'],
  },
  {
    nameFa: 'جادوگر استخوانی',
    elementFa: 'تاریکی',
    weaknessFa: 'نور مقدس',
    biologyNoteFa: 'با چوبدستی حکاکی‌شده ارواح سرگردان را فرا می‌خواند و از فاصله دور حمله می‌کند.',
    powerFactor: 1.2,
    possibleDropsFa: ['مهره استخوانی', 'طومار طلسم', 'گرد جادویی'],
  },
  {
    nameFa: 'گولم گوگردی',
    elementFa: 'سنگ و آتش',
    weaknessFa: 'آب و یخ',
    biologyNoteFa: 'توده‌ای متراکم از سنگ آتشفشانی که گرمای درونی آن فلزات معمولی را ذوب می‌کند.',
    powerFactor: 1.25,
    possibleDropsFa: ['سنگ گوگرد', 'قطعه آتشفشانی', 'پودر منفجره'],
  },
  {
    nameFa: 'خفاش مهتابی',
    elementFa: 'باد',
    weaknessFa: 'صاعقه و تور',
    biologyNoteFa: 'با امواج صوتی تیز تعادل شکار را بر هم می‌زند و در گروه‌های کوچک کمین می‌کند.',
    powerFactor: 0.88,
    possibleDropsFa: ['بال نقره‌ای', 'دندان تیز', 'معجون چابکی'],
  },
  {
    nameFa: 'افعی مرداب سنگی',
    elementFa: 'سم',
    weaknessFa: 'آتش و یخ',
    biologyNoteFa: 'در شکاف‌های مرطوب دخمه پنهان می‌شود و زهر آن سرعت بازیابی بدن را کاهش می‌دهد.',
    powerFactor: 1.05,
    possibleDropsFa: ['کیسه زهر', 'فلس سبز', 'پادزهر خام'],
  },
];

const BOSS_CREATURES: readonly CreatureTemplate[] = [
  {
    nameFa: 'تایتان ابسیدین',
    elementFa: 'سنگ و تاریکی',
    weaknessFa: 'نور و ضربه کوبنده',
    biologyNoteFa: 'پیکره عظیم شیشه‌سنگ آتشفشانی که سال‌ها نگهبان تالار پایانی سیاه‌چال بوده است.',
    powerFactor: 2.15,
    possibleDropsFa: ['قلب ابسیدین', 'تاج نگهبان', 'صندوقچه نایاب'],
  },
  {
    nameFa: 'ارباب زنگار و استخوان',
    elementFa: 'تاریکی و فلز',
    weaknessFa: 'نور مقدس و آتش',
    biologyNoteFa: 'فرمانده سقوط‌کرده لشکر زیرزمینی که تیغه‌اش با نفرین کهن آغشته شده است.',
    powerFactor: 2.05,
    possibleDropsFa: ['شمشیر نفرین‌شده', 'مهر فرمانروا', 'سنگ ارتقای نایاب'],
  },
  {
    nameFa: 'اژدهای خاکستر خفته',
    elementFa: 'آتش',
    weaknessFa: 'یخ مطلق و صاعقه',
    biologyNoteFa: 'نفس سوزان آن دالان‌های عمیق را به کوره بدل می‌کند و فلس‌هایش در برابر تیغ مقاوم است.',
    powerFactor: 2.25,
    possibleDropsFa: ['فلس اژدها', 'گوهر آتشین', 'کیسه زر سلطنتی'],
  },
];

const SECRET_BOSS_CREATURES: readonly CreatureTemplate[] = [
  {
    nameFa: 'سایه پادشاه فراموش‌شده',
    elementFa: 'خلأ و تاریکی',
    weaknessFa: 'نور خالص',
    biologyNoteFa: 'بازمانده‌ای از عهد کهن که تنها با شایعات مسافرخانه یا کشف کتیبه‌های مخفی ردپایش آشکار می‌شود.',
    powerFactor: 2.65,
    possibleDropsFa: ['تاج گمشده عهد کهن', 'جوهر خلأ', 'کلید خزانه اسرار'],
  },
  {
    nameFa: 'ملکه کریستال خاموش',
    elementFa: 'یخ و بلور',
    weaknessFa: 'آتش متمرکز و ارتعاش',
    biologyNoteFa: 'پشت دیوارهای مهرشده تالار مخفی می‌زید و با آینه‌های بلورین حملات را بازتاب می‌دهد.',
    powerFactor: 2.55,
    possibleDropsFa: ['قلب بلورین ابدی', 'آینه انعکاس', 'یاقوت یخی'],
  },
  {
    nameFa: 'کیمیاگر جاودان دخمه',
    elementFa: 'کیمیا و سم',
    weaknessFa: 'صاعقه و حمله سریع',
    biologyNoteFa: 'دانشمند مرموزی که برای یافتن اکسیر بقا خود را در اعماق سیاه‌چال حبس کرد.',
    powerFactor: 2.6,
    possibleDropsFa: ['اکسیر کیمیاگر', 'کتابچه فرمول مخفی', 'سنگ فلاسفه'],
  },
];

function safeFinite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clampInt(value: number, min: number, max: number): number {
  const safeMin = Math.floor(safeFinite(min, 0));
  const safeMax = Math.floor(safeFinite(max, safeMin));
  const low = Math.min(safeMin, safeMax);
  const high = Math.max(safeMin, safeMax);
  const normalized = Math.floor(safeFinite(value, low));
  return Math.max(low, Math.min(high, normalized));
}

function hashSeed(seedText: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createSeededRng(seedText: string): () => number {
  let state = hashSeed(seedText) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const out = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return Number.isFinite(out) ? out : 0.5;
  };
}

function pickOne<T>(items: readonly T[], rng: () => number): T {
  const idx = clampInt(Math.floor(rng() * items.length), 0, Math.max(0, items.length - 1));
  return items[idx];
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = clampInt(Math.floor(rng() * (i + 1)), 0, i);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function coordKey(x: number, y: number): string {
  return `${x},${y}`;
}

function computeDangerRank(dungeonLevel: number, tierOffset: number): DungeonDangerRank {
  const safeLevel = clampInt(dungeonLevel, 1, 999);
  const safeOffset = clampInt(tierOffset, -2, 4);
  const baseIdx = Math.floor((safeLevel - 1) / 3);
  const rankIdx = clampInt(baseIdx + safeOffset, 0, DANGER_RANKS.length - 1);
  return DANGER_RANKS[rankIdx];
}

function buildCreatureProfile(
  seedKey: string,
  roomIndex: number,
  creatureIndex: number,
  dungeonLevel: number,
  template: CreatureTemplate,
  rng: () => number,
  options: { isBoss?: boolean; isSecretBoss?: boolean } = {}
): DungeonCreatureProfile {
  const safeLevel = clampInt(dungeonLevel, 1, 999);
  const variance = 0.92 + rng() * 0.16;
  const rawPower = (18 + safeLevel * 14) * safeFinite(template.powerFactor, 1) * safeFinite(variance, 1);
  const power = Math.max(10, Math.round(safeFinite(rawPower, 20)));
  const rankOffset = options.isSecretBoss ? 2 : options.isBoss ? 1 : 0;

  return {
    id: `${seedKey}-r${roomIndex}-c${creatureIndex}`,
    nameFa: template.nameFa,
    elementFa: template.elementFa,
    dangerRank: computeDangerRank(safeLevel, rankOffset),
    weaknessFa: template.weaknessFa,
    biologyNoteFa: template.biologyNoteFa,
    power,
    ...(options.isBoss ? { isBoss: true } : {}),
    ...(options.isSecretBoss ? { isSecretBoss: true } : {}),
    possibleDropsFa: [...template.possibleDropsFa],
  };
}

function computeBfsDistances(
  drafts: Record<string, GridDraftNode>,
  startId: string
): Record<string, number> {
  const distances: Record<string, number> = { [startId]: 0 };
  const queue: string[] = [startId];
  let head = 0;

  while (head < queue.length) {
    const currentId = queue[head];
    head += 1;
    const current = drafts[currentId];
    if (!current) continue;
    const nextDist = distances[currentId] + 1;

    for (const dir of DIRECTIONS) {
      const neighborId = current.connections[dir];
      if (neighborId && distances[neighborId] === undefined) {
        distances[neighborId] = nextDist;
        queue.push(neighborId);
      }
    }
  }

  return distances;
}

function countDegree(node: GridDraftNode): number {
  let count = 0;
  for (const dir of DIRECTIONS) {
    if (node.connections[dir]) count += 1;
  }
  return count;
}

function buildConnectedGrid(
  targetRoomCount: number,
  rng: () => number
): {
  drafts: Record<string, GridDraftNode>;
  order: string[];
  entranceId: string;
  bossId: string;
  secretBossId: string | null;
} {
  const mainRoomCount = clampInt(targetRoomCount - 1, 9, 19);
  const drafts: Record<string, GridDraftNode> = {};
  const occupied = new Map<string, string>();
  const order: string[] = [];

  const createDraft = (index: number, x: number, y: number): GridDraftNode => {
    const id = `room-${index}`;
    const node: GridDraftNode = {
      id,
      index,
      gridX: x,
      gridY: y,
      connections: {},
    };
    drafts[id] = node;
    occupied.set(coordKey(x, y), id);
    order.push(id);
    return node;
  };

  const linkNodes = (a: GridDraftNode, b: GridDraftNode, dirFromA: DungeonDirection): void => {
    a.connections[dirFromA] = b.id;
    b.connections[OPPOSITE_DIRECTION[dirFromA]] = a.id;
  };

  const entrance = createDraft(0, 0, 0);
  const spineTarget = clampInt(Math.floor(mainRoomCount * 0.58), 5, mainRoomCount);
  const spineStack: GridDraftNode[] = [entrance];
  let nextIndex = 1;

  while (order.length < spineTarget && spineStack.length > 0) {
    const tip = spineStack[spineStack.length - 1];
    const freeDirs = shuffleWithRng(DIRECTIONS, rng).filter((dir) => {
      const { dx, dy } = DIRECTION_DELTAS[dir];
      return !occupied.has(coordKey(tip.gridX + dx, tip.gridY + dy));
    });

    if (freeDirs.length === 0) {
      spineStack.pop();
      continue;
    }

    // Prefer directions that move away from the origin so the spine stretches cleanly
    freeDirs.sort((dA, dB) => {
      const a = DIRECTION_DELTAS[dA];
      const b = DIRECTION_DELTAS[dB];
      const distA = Math.abs(tip.gridX + a.dx) + Math.abs(tip.gridY + a.dy);
      const distB = Math.abs(tip.gridX + b.dx) + Math.abs(tip.gridY + b.dy);
      return distB - distA;
    });

    const chosenDir = rng() < 0.72 ? freeDirs[0] : pickOne(freeDirs, rng);
    const { dx, dy } = DIRECTION_DELTAS[chosenDir];
    const nextNode = createDraft(nextIndex, tip.gridX + dx, tip.gridY + dy);
    nextIndex += 1;
    linkNodes(tip, nextNode, chosenDir);
    spineStack.push(nextNode);
  }

  // Grow side branches off existing rooms until we reach mainRoomCount
  let guard = 0;
  while (order.length < mainRoomCount && guard < 200) {
    guard += 1;
    const candidates = order
      .map((id) => drafts[id])
      .filter((node) => {
        if (!node) return false;
        return DIRECTIONS.some((dir) => {
          const { dx, dy } = DIRECTION_DELTAS[dir];
          return !occupied.has(coordKey(node.gridX + dx, node.gridY + dy));
        });
      });

    if (candidates.length === 0) break;

    // Prefer nodes with lower degree so branches stay clean and readable
    const lowDegree = candidates.filter((n) => countDegree(n) <= 2);
    const pool = lowDegree.length > 0 ? lowDegree : candidates;
    const parent = pickOne(pool, rng);
    const freeDirs = DIRECTIONS.filter((dir) => {
      const { dx, dy } = DIRECTION_DELTAS[dir];
      return !occupied.has(coordKey(parent.gridX + dx, parent.gridY + dy));
    });

    if (freeDirs.length === 0) continue;
    const dir = pickOne(freeDirs, rng);
    const { dx, dy } = DIRECTION_DELTAS[dir];
    const child = createDraft(nextIndex, parent.gridX + dx, parent.gridY + dy);
    nextIndex += 1;
    linkNodes(parent, child, dir);
  }

  // Determine Boss room as the farthest room from Entrance by BFS distance
  const distances = computeBfsDistances(drafts, entrance.id);
  const nonEntranceIds = order.filter((id) => id !== entrance.id);
  nonEntranceIds.sort((aId, bId) => {
    const distDiff = (distances[bId] ?? 0) - (distances[aId] ?? 0);
    if (distDiff !== 0) return distDiff;
    const a = drafts[aId];
    const b = drafts[bId];
    const manhattanDiff =
      Math.abs(b.gridX) + Math.abs(b.gridY) - (Math.abs(a.gridX) + Math.abs(a.gridY));
    if (manhattanDiff !== 0) return manhattanDiff;
    return b.index - a.index;
  });
  const bossId = nonEntranceIds[0] ?? entrance.id;

  // Attach hidden secret_boss room branching off a mid/late room (never entrance or boss if possible)
  const maxDist = Math.max(1, distances[bossId] ?? 1);
  const midLateHosts = order
    .filter((id) => id !== entrance.id && id !== bossId)
    .filter((id) => {
      const node = drafts[id];
      return DIRECTIONS.some((dir) => {
        const { dx, dy } = DIRECTION_DELTAS[dir];
        return !occupied.has(coordKey(node.gridX + dx, node.gridY + dy));
      });
    })
    .sort((aId, bId) => {
      const targetDist = Math.max(2, Math.round(maxDist * 0.65));
      const diffA = Math.abs((distances[aId] ?? 0) - targetDist);
      const diffB = Math.abs((distances[bId] ?? 0) - targetDist);
      if (diffA !== diffB) return diffA - diffB;
      return countDegree(drafts[aId]) - countDegree(drafts[bId]);
    });

  let secretBossId: string | null = null;
  const hostId = midLateHosts[0];
  if (hostId) {
    const host = drafts[hostId];
    const freeDirs = shuffleWithRng(DIRECTIONS, rng).filter((dir) => {
      const { dx, dy } = DIRECTION_DELTAS[dir];
      return !occupied.has(coordKey(host.gridX + dx, host.gridY + dy));
    });

    if (freeDirs.length > 0) {
      // Prefer a cell not adjacent to entrance
      freeDirs.sort((dA, dB) => {
        const a = DIRECTION_DELTAS[dA];
        const b = DIRECTION_DELTAS[dB];
        const distA = Math.abs(host.gridX + a.dx) + Math.abs(host.gridY + a.dy);
        const distB = Math.abs(host.gridX + b.dx) + Math.abs(host.gridY + b.dy);
        return distB - distA;
      });
      const dir = freeDirs[0];
      const { dx, dy } = DIRECTION_DELTAS[dir];
      const secretNode = createDraft(nextIndex, host.gridX + dx, host.gridY + dy);
      nextIndex += 1;
      linkNodes(host, secretNode, dir);
      secretBossId = secretNode.id;
    }
  }

  return {
    drafts,
    order,
    entranceId: entrance.id,
    bossId,
    secretBossId,
  };
}

function assignRoomTypes(
  drafts: Record<string, GridDraftNode>,
  order: string[],
  entranceId: string,
  bossId: string,
  secretBossId: string | null,
  rng: () => number
): Record<string, DungeonRoomType> {
  const types: Record<string, DungeonRoomType> = {
    [entranceId]: 'entrance',
    [bossId]: 'boss',
  };
  if (secretBossId) {
    types[secretBossId] = 'secret_boss';
  }

  const distances = computeBfsDistances(drafts, entranceId);
  const unassigned = order.filter((id) => !types[id]);
  const bossNeighbors = new Set(Object.values(drafts[bossId]?.connections ?? {}));

  // Place a rest room near the boss (predecessor of boss if available)
  const restCandidate =
    unassigned.find((id) => bossNeighbors.has(id)) ??
    [...unassigned].sort((a, b) => (distances[b] ?? 0) - (distances[a] ?? 0))[0];
  if (restCandidate) {
    types[restCandidate] = 'rest';
  }

  // Place a treasure room preferentially on a dead-end leaf (degree 1)
  const remainingAfterRest = unassigned.filter((id) => !types[id]);
  const leafCandidates = remainingAfterRest.filter((id) => countDegree(drafts[id]) === 1);
  const treasureCandidate =
    leafCandidates.length > 0 ? pickOne(leafCandidates, rng) : remainingAfterRest[0];
  if (treasureCandidate) {
    types[treasureCandidate] = 'treasure';
  }

  // Guarantee balanced mandatory core rooms: corridor, trap, and combat
  const remaining = shuffleWithRng(
    unassigned.filter((id) => !types[id]),
    rng
  );

  // Place first corridor closest to entrance if possible
  remaining.sort((a, b) => (distances[a] ?? 0) - (distances[b] ?? 0));
  const corridorFirst = remaining.shift();
  if (corridorFirst) {
    types[corridorFirst] = 'corridor';
  }

  const shuffledRest = shuffleWithRng(remaining, rng);
  const requiredTypes: DungeonRoomType[] = ['combat', 'trap', 'combat'];
  let restCount = restCandidate ? 1 : 0;
  let treasureCount = treasureCandidate ? 1 : 0;

  for (const id of shuffledRest) {
    if (requiredTypes.length > 0) {
      types[id] = requiredTypes.shift() as DungeonRoomType;
      continue;
    }

    const roll = rng();
    if (roll < 0.42) {
      types[id] = 'combat';
    } else if (roll < 0.64) {
      types[id] = 'corridor';
    } else if (roll < 0.80) {
      types[id] = 'trap';
    } else if (roll < 0.92 && treasureCount < 3) {
      types[id] = 'treasure';
      treasureCount += 1;
    } else if (restCount < 2) {
      types[id] = 'rest';
      restCount += 1;
    } else {
      types[id] = 'combat';
    }
  }

  return types;
}

export function generateMultiRoomDungeon(
  params: GenerateMultiRoomDungeonParams
): MultiRoomDungeonMap {
  const safeLevel = clampInt(params.dungeonLevel, 1, 999);
  const rawSeed = String(params.seed ?? 'dungeon').trim() || 'dungeon';
  const seedKey = `${rawSeed}-lv${safeLevel}`;
  const rng = createSeededRng(seedKey);
  const hasHotelRumor = Boolean(params.hasHotelRumor);

  // Smoothly scale total rooms between 10 and 20 based on dungeonLevel
  const scaledRooms = 10 + Math.floor((safeLevel - 1) * 0.9) + (rng() > 0.65 ? 1 : 0);
  const targetRoomCount = clampInt(scaledRooms, 10, 20);

  const { drafts, order, entranceId, bossId, secretBossId } = buildConnectedGrid(
    targetRoomCount,
    rng
  );
  const roomTypes = assignRoomTypes(drafts, order, entranceId, bossId, secretBossId, rng);
  const entranceAdjacent = new Set(Object.values(drafts[entranceId]?.connections ?? {}));

  const rooms: Record<string, DungeonRoomNode> = {};

  for (const id of order) {
    const draft = drafts[id];
    const type = roomTypes[id] ?? 'corridor';
    const titles = ROOM_TITLES_FA[type];
    const titleFa = pickOne(titles, rng);

    const isEntrance = id === entranceId;
    const isSecret = type === 'secret_boss';
    const isHiddenSecret = isSecret ? !hasHotelRumor : false;
    const discovered = isEntrance || (isSecret ? hasHotelRumor : entranceAdjacent.has(id));

    const creatures: DungeonCreatureProfile[] = [];
    if (type === 'combat') {
      const count = safeLevel >= 5 && rng() < 0.45 ? 2 : 1;
      for (let c = 0; c < count; c += 1) {
        const template = pickOne(COMBAT_CREATURES, rng);
        creatures.push(buildCreatureProfile(seedKey, draft.index, c, safeLevel, template, rng));
      }
    } else if (type === 'boss') {
      const template = pickOne(BOSS_CREATURES, rng);
      creatures.push(
        buildCreatureProfile(seedKey, draft.index, 0, safeLevel, template, rng, {
          isBoss: true,
        })
      );
    } else if (type === 'secret_boss') {
      const template = pickOne(SECRET_BOSS_CREATURES, rng);
      creatures.push(
        buildCreatureProfile(seedKey, draft.index, 0, safeLevel, template, rng, {
          isBoss: true,
          isSecretBoss: true,
        })
      );
    }

    rooms[id] = {
      id: draft.id,
      index: draft.index,
      gridX: draft.gridX,
      gridY: draft.gridY,
      type,
      titleFa,
      connections: { ...draft.connections },
      ...(isSecret ? { isHiddenSecret } : {}),
      discovered,
      visited: isEntrance,
      cleared: isEntrance,
      ...(type === 'trap' ? { trapDisarmed: false } : {}),
      ...(type === 'treasure' ? { treasureOpened: false } : {}),
      creatures,
    };
  }

  return {
    seedKey,
    dungeonLevel: safeLevel,
    rooms,
    roomOrder: order,
    currentRoomId: entranceId,
    entranceRoomId: entranceId,
    bossRoomId: bossId,
    secretBossRoomId: secretBossId,
  };
}

export function movePlayerToDungeonRoom(
  map: MultiRoomDungeonMap,
  targetRoomId: string
): MultiRoomDungeonMap {
  if (!map || !targetRoomId || targetRoomId === map.currentRoomId) {
    return map;
  }

  const currentRoom = map.rooms[map.currentRoomId];
  const targetRoom = map.rooms[targetRoomId];
  if (!currentRoom || !targetRoom) {
    return map;
  }

  const isAdjacent = Object.values(currentRoom.connections).includes(targetRoomId);
  if (!isAdjacent || targetRoom.isHiddenSecret) {
    return map;
  }

  const autoClearOnEnter =
    targetRoom.cleared ||
    targetRoom.type === 'entrance' ||
    targetRoom.type === 'corridor' ||
    targetRoom.type === 'rest';

  const nextRooms: Record<string, DungeonRoomNode> = {
    ...map.rooms,
    [targetRoomId]: {
      ...targetRoom,
      discovered: true,
      visited: true,
      cleared: autoClearOnEnter,
    },
  };

  for (const neighborId of Object.values(targetRoom.connections)) {
    if (!neighborId) continue;
    const neighbor = nextRooms[neighborId];
    if (neighbor && !neighbor.isHiddenSecret && !neighbor.discovered) {
      nextRooms[neighborId] = {
        ...neighbor,
        discovered: true,
      };
    }
  }

  return {
    ...map,
    currentRoomId: targetRoomId,
    rooms: nextRooms,
  };
}

export function revealSecretDungeonRoom(map: MultiRoomDungeonMap): MultiRoomDungeonMap {
  if (!map || !map.secretBossRoomId) {
    return map;
  }

  const secretRoom = map.rooms[map.secretBossRoomId];
  if (!secretRoom) {
    return map;
  }

  if (secretRoom.discovered && !secretRoom.isHiddenSecret) {
    return map;
  }

  return {
    ...map,
    rooms: {
      ...map.rooms,
      [secretRoom.id]: {
        ...secretRoom,
        discovered: true,
        isHiddenSecret: false,
      },
    },
  };
}

export function getDungeonExplorationStats(map: MultiRoomDungeonMap): DungeonExplorationStats {
  const order = Array.isArray(map?.roomOrder) ? map.roomOrder : [];
  const totalRooms = order.length;

  if (totalRooms <= 0) {
    return {
      totalRooms: 0,
      discoveredRooms: 0,
      visitedRooms: 0,
      clearedRooms: 0,
      secretFound: false,
      progressPct: 0,
    };
  }

  let discoveredRooms = 0;
  let visitedRooms = 0;
  let clearedRooms = 0;

  for (const id of order) {
    const room = map.rooms[id];
    if (!room) continue;
    if (room.discovered) discoveredRooms += 1;
    if (room.visited) visitedRooms += 1;
    if (room.cleared) clearedRooms += 1;
  }

  const secretRoom = map.secretBossRoomId ? map.rooms[map.secretBossRoomId] : undefined;
  const secretFound = Boolean(secretRoom && secretRoom.discovered && !secretRoom.isHiddenSecret);

  const rawProgress = ((visitedRooms + clearedRooms) / (totalRooms * 2)) * 100;
  const progressPct = clampInt(Math.round(safeFinite(rawProgress, 0)), 0, 100);

  return {
    totalRooms,
    discoveredRooms,
    visitedRooms,
    clearedRooms,
    secretFound,
    progressPct,
  };
}
