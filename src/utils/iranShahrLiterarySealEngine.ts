export type LiteraryPoet = 'فردوسی' | 'سعدی' | 'مولانا';

export type LiterarySealTrigger =
  | 'victory'
  | 'milestone_build'
  | 'major_decision'
  | 'discovery'
  | 'haft_khan';

export interface LiteraryCouplet {
  readonly id: string;
  readonly poet: LiteraryPoet;
  readonly work: string;
  readonly misra1: string;
  readonly misra2: string;
  readonly triggers: readonly LiterarySealTrigger[];
}

export interface LiterarySealPayload {
  readonly couplet: LiteraryCouplet;
  readonly trigger: LiterarySealTrigger;
  readonly contextLabel: string;
  readonly durationMs: number;
  readonly reducedMotion: boolean;
}

export interface CreateLiterarySealParams {
  readonly trigger: LiterarySealTrigger;
  readonly contextLabel?: string;
  readonly recentCoupletIds?: readonly string[];
  readonly seedIndex?: number;
  readonly prefersReducedMotion?: boolean;
}

export const MIN_LITERARY_SEAL_DURATION_MS = 9000;
export const MAX_LITERARY_SEAL_DURATION_MS = 12000;
export const DEFAULT_SEAL_DURATION_MS = MIN_LITERARY_SEAL_DURATION_MS;
export const REDUCED_MOTION_SEAL_DURATION_MS = MAX_LITERARY_SEAL_DURATION_MS;

export const IRANSHAHR_LITERARY_COUPLETS: readonly LiteraryCouplet[] = [
  {
    id: 'ferdowsi-iran-1',
    poet: 'فردوسی',
    work: 'شاهنامه',
    misra1: 'چو ایران نباشد تن من مباد',
    misra2: 'بدین بوم و بر زنده یک تن مباد',
    triggers: ['victory', 'haft_khan'],
  },
  {
    id: 'ferdowsi-danesh-2',
    poet: 'فردوسی',
    work: 'شاهنامه',
    misra1: 'توانا بود هر که دانا بود',
    misra2: 'ز دانش دل پیر برنا بود',
    triggers: ['discovery', 'milestone_build'],
  },
  {
    id: 'ferdowsi-kherad-3',
    poet: 'فردوسی',
    work: 'شاهنامه',
    misra1: 'به نام خداوند جان و خرد',
    misra2: 'کزین برتر اندیشه برنگذرد',
    triggers: ['major_decision', 'milestone_build'],
  },
  {
    id: 'ferdowsi-mardomi-4',
    poet: 'فردوسی',
    work: 'شاهنامه',
    misra1: 'جهان یادگار است و ما رفتنی',
    misra2: 'به گیتی نماند به جز مردمی',
    triggers: ['major_decision', 'haft_khan'],
  },
  {
    id: 'saadi-baniadam-1',
    poet: 'سعدی',
    work: 'گلستان',
    misra1: 'بنی‌آدم اعضای یک پیکرند',
    misra2: 'که در آفرینش ز یک گوهرند',
    triggers: ['major_decision', 'victory'],
  },
  {
    id: 'saadi-nekoonam-2',
    poet: 'سعدی',
    work: 'گلستان',
    misra1: 'سعدیا مرد نکونام نمیرد هرگز',
    misra2: 'مرده آن است که نامش به نکویی نبرند',
    triggers: ['milestone_build', 'victory'],
  },
  {
    id: 'saadi-ranj-3',
    poet: 'سعدی',
    work: 'دیوان اشعار',
    misra1: 'نابرده رنج گنج میسر نمی‌شود',
    misra2: 'مزد آن گرفت جان برادر که کار کرد',
    triggers: ['haft_khan', 'milestone_build'],
  },
  {
    id: 'saadi-khedmat-4',
    poet: 'سعدی',
    work: 'بوستان',
    misra1: 'عبادت به جز خدمت خلق نیست',
    misra2: 'به تسبیح و سجاده و دلق نیست',
    triggers: ['major_decision'],
  },
  {
    id: 'molana-darya-1',
    poet: 'مولانا',
    work: 'مثنوی معنوی',
    misra1: 'آب دریا را اگر نتوان کشید',
    misra2: 'هم به قدر تشنگی باید چشید',
    triggers: ['discovery'],
  },
  {
    id: 'molana-mohabbat-2',
    poet: 'مولانا',
    work: 'مثنوی معنوی',
    misra1: 'از محبت تلخ‌ها شیرین شود',
    misra2: 'از محبت مس‌ها زرین شود',
    triggers: ['victory', 'major_decision'],
  },
  {
    id: 'molana-andisheh-3',
    poet: 'مولانا',
    work: 'مثنوی معنوی',
    misra1: 'ای برادر تو همه اندیشه‌ای',
    misra2: 'مابقی تو استخوان و ریشه‌ای',
    triggers: ['discovery', 'haft_khan'],
  },
  {
    id: 'molana-sokhan-4',
    poet: 'مولانا',
    work: 'مثنوی معنوی',
    misra1: 'در نیابد حال پخته هیچ خام',
    misra2: 'پس سخن کوتاه باید والسلام',
    triggers: ['milestone_build', 'haft_khan'],
  },
] as const;

const DEFAULT_TRIGGER_LABELS: Readonly<Record<LiterarySealTrigger, string>> = {
  victory: 'مهر پیروزی',
  milestone_build: 'مهر آبادانی',
  major_decision: 'مهر فرمانروایی',
  discovery: 'مهر دانایی',
  haft_khan: 'مهر هفت‌خوان',
};

const ALL_TRIGGERS: readonly LiterarySealTrigger[] = [
  'victory',
  'milestone_build',
  'major_decision',
  'discovery',
  'haft_khan',
];

function buildCoupletsByTrigger(): Readonly<
  Record<LiterarySealTrigger, readonly LiteraryCouplet[]>
> {
  const buckets: Record<LiterarySealTrigger, LiteraryCouplet[]> = {
    victory: [],
    milestone_build: [],
    major_decision: [],
    discovery: [],
    haft_khan: [],
  };
  for (let i = 0; i < IRANSHAHR_LITERARY_COUPLETS.length; i += 1) {
    const item = IRANSHAHR_LITERARY_COUPLETS[i];
    for (let j = 0; j < ALL_TRIGGERS.length; j += 1) {
      const trig = ALL_TRIGGERS[j];
      if (item.triggers.includes(trig)) {
        buckets[trig].push(item);
      }
    }
  }
  return buckets;
}

/**
 * Precomputed once at module load so runtime lookups are Zero-Allocation.
 */
const COUPLETS_BY_TRIGGER = buildCoupletsByTrigger();

function normalizeSeedIndex(seedIndex: number | undefined): number {
  if (typeof seedIndex !== 'number' || !Number.isFinite(seedIndex)) {
    return 0;
  }
  return Math.abs(Math.trunc(seedIndex));
}

export function isIranShahrPlanetActive(
  planet?: {
    readonly seedId?: string | null;
    readonly name?: string | null;
    readonly id?: string | null;
  } | null,
): boolean {
  if (!planet || typeof planet !== 'object') {
    return false;
  }
  const seed = typeof planet.seedId === 'string' ? planet.seedId.trim().toLowerCase() : '';
  if (
    seed === 'seed_23' ||
    seed === 'iran_shahr' ||
    seed === 'iranshahr' ||
    seed.includes('iran') ||
    seed.includes('ایران‌شهر') ||
    seed.includes('ایرانشهر') ||
    seed.includes('اهورایی')
  ) {
    return true;
  }
  const id = typeof planet.id === 'string' ? planet.id.trim().toLowerCase() : '';
  if (id === 'iran_shahr' || id === 'iranshahr' || id.includes('iranshahr')) {
    return true;
  }
  const name = typeof planet.name === 'string' ? planet.name.trim().toLowerCase() : '';
  return (
    name.includes('ایران‌شهر') ||
    name.includes('ایرانشهر') ||
    name.includes('iranshahr') ||
    name.includes('iran-shahr')
  );
}

export function pushRecentSealCoupletId(
  recentIds: readonly string[],
  coupletId: string,
  maxHistory = 6,
): readonly string[] {
  const safeMax = Number.isFinite(maxHistory) && maxHistory > 0 ? Math.trunc(maxHistory) : 6;
  if (!coupletId || typeof coupletId !== 'string') {
    return recentIds.slice(-safeMax);
  }
  const next: string[] = [];
  for (let i = 0; i < recentIds.length; i += 1) {
    const item = recentIds[i];
    if (item && item !== coupletId) {
      next.push(item);
    }
  }
  next.push(coupletId);
  if (next.length > safeMax) {
    return next.slice(next.length - safeMax);
  }
  return next;
}

export function getCoupletsForTrigger(
  trigger: LiterarySealTrigger,
): readonly LiteraryCouplet[] {
  const matched = COUPLETS_BY_TRIGGER[trigger];
  return matched && matched.length > 0 ? matched : IRANSHAHR_LITERARY_COUPLETS;
}

export function selectLiterarySealCouplet(
  trigger: LiterarySealTrigger,
  recentCoupletIds: readonly string[] = [],
  seedIndex = 0,
): LiteraryCouplet {
  const candidates = getCoupletsForTrigger(trigger);
  const safeSeed = normalizeSeedIndex(seedIndex);
  const hasRecent = Array.isArray(recentCoupletIds) && recentCoupletIds.length > 0;

  if (!hasRecent) {
    return candidates[safeSeed % candidates.length];
  }

  let freshCount = 0;
  for (let i = 0; i < candidates.length; i += 1) {
    if (!recentCoupletIds.includes(candidates[i].id)) {
      freshCount += 1;
    }
  }

  if (freshCount === 0) {
    return candidates[safeSeed % candidates.length];
  }

  const targetFreshOffset = safeSeed % freshCount;
  let seenFresh = 0;
  for (let i = 0; i < candidates.length; i += 1) {
    if (!recentCoupletIds.includes(candidates[i].id)) {
      if (seenFresh === targetFreshOffset) {
        return candidates[i];
      }
      seenFresh += 1;
    }
  }

  return candidates[safeSeed % candidates.length];
}

export function createLiterarySealPayload(
  params: CreateLiterarySealParams,
): LiterarySealPayload {
  const {
    trigger,
    contextLabel,
    recentCoupletIds = [],
    seedIndex = 0,
    prefersReducedMotion = false,
  } = params;

  const couplet = selectLiterarySealCouplet(
    trigger,
    recentCoupletIds,
    seedIndex,
  );
  const trimmedLabel = contextLabel?.trim();
  const safeReducedMotion = Boolean(prefersReducedMotion);

  return {
    couplet,
    trigger,
    contextLabel:
      trimmedLabel && trimmedLabel.length > 0
        ? trimmedLabel
        : DEFAULT_TRIGGER_LABELS[trigger] ?? DEFAULT_TRIGGER_LABELS.victory,
    durationMs: safeReducedMotion
      ? REDUCED_MOTION_SEAL_DURATION_MS
      : DEFAULT_SEAL_DURATION_MS,
    reducedMotion: safeReducedMotion,
  };
}

export function formatCoupletSingleLine(couplet: LiteraryCouplet): string {
  return `${couplet.misra1} / ${couplet.misra2}`;
}

/**
 * Adaptive reading duration in [9000, 12000] ms scaled by text length.
 * Guards empty, non-string, and non-finite inputs safely.
 */
export function calculateLiteraryToastDurationMs(
  text: string | null | undefined,
  prefersReducedMotion = false,
): number {
  if (prefersReducedMotion) {
    return MAX_LITERARY_SEAL_DURATION_MS;
  }
  const safeText = typeof text === 'string' ? text.trim() : '';
  const charCount = safeText.length;
  const minChars = 40;
  const maxChars = 110;
  if (charCount <= minChars) {
    return MIN_LITERARY_SEAL_DURATION_MS;
  }
  if (charCount >= maxChars) {
    return MAX_LITERARY_SEAL_DURATION_MS;
  }
  const ratio = (charCount - minChars) / (maxChars - minChars);
  const rawMs =
    MIN_LITERARY_SEAL_DURATION_MS +
    ratio * (MAX_LITERARY_SEAL_DURATION_MS - MIN_LITERARY_SEAL_DURATION_MS);
  return Math.round(
    Math.min(
      MAX_LITERARY_SEAL_DURATION_MS,
      Math.max(MIN_LITERARY_SEAL_DURATION_MS, rawMs),
    ),
  );
}

/**
 * Computes effective reading duration (9–12s) for a LiterarySealPayload.
 */
export function resolveLiterarySealDurationMs(
  seal: LiterarySealPayload | null | undefined,
): number {
  if (!seal) {
    return DEFAULT_SEAL_DURATION_MS;
  }
  const fullText = `${seal.contextLabel ?? ''} ${seal.couplet?.misra1 ?? ''} ${seal.couplet?.misra2 ?? ''}`;
  const computed = calculateLiteraryToastDurationMs(fullText, Boolean(seal.reducedMotion));
  if (Number.isFinite(seal.durationMs) && seal.durationMs > computed) {
    return Math.min(MAX_LITERARY_SEAL_DURATION_MS, Math.round(seal.durationMs));
  }
  return computed;
}

/**
 * Enqueues a literary seal into a bounded FIFO queue so no unread couplet is overwritten.
 */
export function enqueueLiterarySeal(
  queue: readonly LiterarySealPayload[],
  nextSeal: LiterarySealPayload | null | undefined,
  maxQueueSize = 10,
): readonly LiterarySealPayload[] {
  const safeQueue = Array.isArray(queue) ? queue : [];
  if (!nextSeal) {
    return safeQueue;
  }
  const safeMax =
    typeof maxQueueSize === 'number' && Number.isFinite(maxQueueSize) && maxQueueSize >= 1
      ? Math.floor(maxQueueSize)
      : 10;
  const next = [...safeQueue, nextSeal];
  return next.length > safeMax ? next.slice(next.length - safeMax) : next;
}

/**
 * Dequeues the head of the FIFO literary seal queue.
 */
export function dequeueLiterarySeal(
  queue: readonly LiterarySealPayload[],
): {
  readonly active: LiterarySealPayload | null;
  readonly rest: readonly LiterarySealPayload[];
} {
  if (!Array.isArray(queue) || queue.length === 0) {
    return { active: null, rest: [] };
  }
  return { active: queue[0] ?? null, rest: queue.slice(1) };
}

export interface ToastCountdownState {
  readonly totalMs: number;
  readonly remainingMs: number;
  readonly paused: boolean;
  readonly lastTickMs: number;
}

export function createToastCountdownState(
  totalMs: number,
  nowMs: number,
): ToastCountdownState {
  const safeTotal =
    typeof totalMs === 'number' && Number.isFinite(totalMs) && totalMs > 0
      ? Math.round(totalMs)
      : DEFAULT_SEAL_DURATION_MS;
  const safeNow = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : 0;
  return {
    totalMs: safeTotal,
    remainingMs: safeTotal,
    paused: false,
    lastTickMs: safeNow,
  };
}

export function getToastRemainingMs(
  state: ToastCountdownState,
  nowMs: number,
): number {
  const safeNow = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : state.lastTickMs;
  if (state.paused) {
    return Math.max(0, state.remainingMs);
  }
  const elapsed = Math.max(0, safeNow - state.lastTickMs);
  return Math.max(0, state.remainingMs - elapsed);
}

export function pauseToastCountdown(
  state: ToastCountdownState,
  nowMs: number,
): ToastCountdownState {
  if (state.paused) return state;
  const safeNow = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : state.lastTickMs;
  return {
    ...state,
    remainingMs: getToastRemainingMs(state, safeNow),
    paused: true,
    lastTickMs: safeNow,
  };
}

export function resumeToastCountdown(
  state: ToastCountdownState,
  nowMs: number,
): ToastCountdownState {
  if (!state.paused) return state;
  const safeNow = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : state.lastTickMs;
  return {
    ...state,
    paused: false,
    lastTickMs: safeNow,
  };
}

export function getToastProgressRatio(
  state: ToastCountdownState,
  nowMs: number,
): number {
  if (!Number.isFinite(state.totalMs) || state.totalMs <= 0) {
    return 0;
  }
  const remaining = getToastRemainingMs(state, nowMs);
  return Math.min(1, Math.max(0, remaining / state.totalMs));
}

