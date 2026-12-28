export type DiagnosticSeverity = 'info' | 'warning' | 'critical';

export type DiagnosticSubsystem =
  | 'core_sim'
  | 'economy_macro'
  | 'combat_pvp'
  | 'online_sync'
  | 'rendering_ui'
  | 'localization';

export type ReleaseGateId =
  | 'phases_40_parity'
  | 'zero_critical_errors'
  | 'tests_600_green'
  | 'zero_p2w_verified'
  | 'global_i18n_ready'
  | 'mobile_ux_verified';

export type BalancePillarId =
  | 'economy'
  | 'combat'
  | 'online'
  | 'fair_play'
  | 'localization'
  | 'stability';

export type BalancePillarStatus = 'optimal' | 'watch' | 'critical';

export interface RuntimeDiagnosticEntry {
  id: string;
  subsystem: DiagnosticSubsystem;
  severity: DiagnosticSeverity;
  messageFa: string;
  messageEn: string;
  year: number;
  resolved: boolean;
}

export interface BalancePillarScore {
  id: BalancePillarId;
  labelFa: string;
  labelEn: string;
  score: number;
  status: BalancePillarStatus;
}

export interface ReleaseGateCheck {
  id: ReleaseGateId;
  titleFa: string;
  titleEn: string;
  passed: boolean;
}

export interface GoldMasterAuditInput {
  gold: number;
  population: number;
  empirePower: number;
  localizationCoveragePercent: number;
  payToWinPowerDelta: number;
  automatedTestsCount: number;
  onlineModulesActiveCount: number;
}

export interface GoldMasterState {
  targetVersion: '2.0.0';
  completedPhasesCount: number;
  diagnostics: RuntimeDiagnosticEntry[];
  gates: ReleaseGateCheck[];
  lastBalancePillars: BalancePillarScore[];
  lastAuditYear: number;
  monitoredYears: number;
  certified: boolean;
  buildSignature: string;
  certifiedYear: number;
}

export interface GoldMasterSummaryReport {
  statusFa: string;
  statusEn: string;
  readinessPercent: number;
  harmonyScore: number;
  crashFreeRatePercent: number;
  openCriticalCount: number;
  openWarningCount: number;
  passedGatesCount: number;
  totalGatesCount: number;
  canCertify: boolean;
}

export interface RecordDiagnosticInput {
  subsystem: DiagnosticSubsystem;
  severity: DiagnosticSeverity;
  messageFa: string;
  messageEn: string;
  year: number;
}

export interface RecordDiagnosticResult {
  success: boolean;
  updatedState: GoldMasterState;
  createdEntry: RuntimeDiagnosticEntry | null;
}

export interface ResolveDiagnosticResult {
  success: boolean;
  updatedState: GoldMasterState;
}

export interface ClearResolvedResult {
  updatedState: GoldMasterState;
  removedCount: number;
}

export interface ToggleGateResult {
  success: boolean;
  updatedState: GoldMasterState;
  reasonFa: string;
  reasonEn: string;
}

export interface BalanceAuditResult {
  updatedState: GoldMasterState;
  pillars: BalancePillarScore[];
  harmonyScore: number;
}

export interface CertifyReleaseResult {
  success: boolean;
  updatedState: GoldMasterState;
  buildSignature: string;
  reasonFa: string;
  reasonEn: string;
}

export interface AdvanceTickResult {
  updatedState: GoldMasterState;
  summary: GoldMasterSummaryReport;
}

export const MAX_DIAGNOSTICS_LOG = 20;
export const TARGET_ROADMAP_PHASES = 40;
export const MIN_CERTIFICATION_HARMONY = 80;

const VALID_SUBSYSTEMS: ReadonlySet<DiagnosticSubsystem> = new Set([
  'core_sim',
  'economy_macro',
  'combat_pvp',
  'online_sync',
  'rendering_ui',
  'localization',
]);

const VALID_SEVERITIES: ReadonlySet<DiagnosticSeverity> = new Set([
  'info',
  'warning',
  'critical',
]);

export const INITIAL_RELEASE_GATES: ReleaseGateCheck[] = [
  {
    id: 'phases_40_parity',
    titleFa: 'تکمیل ۴۰ فاز نقشه راه',
    titleEn: '40-Phase Roadmap Parity',
    passed: true,
  },
  {
    id: 'zero_critical_errors',
    titleFa: 'صفر خطای بحرانی',
    titleEn: 'Zero Critical Runtime Errors',
    passed: false,
  },
  {
    id: 'tests_600_green',
    titleFa: '۶۰۰+ تست خودکار سبز',
    titleEn: '600+ Automated Tests Green',
    passed: true,
  },
  {
    id: 'zero_p2w_verified',
    titleFa: 'تضمین بدون Pay-to-Win',
    titleEn: 'Zero Pay-to-Win Verified',
    passed: true,
  },
  {
    id: 'global_i18n_ready',
    titleFa: 'پشتیبانی ۷ زبان RTL/LTR',
    titleEn: '7-Language RTL/LTR Ready',
    passed: true,
  },
  {
    id: 'mobile_ux_verified',
    titleFa: 'رابط موبایل و بهینهسازی',
    titleEn: 'Mobile-First UI Verified',
    passed: false,
  },
];

function sanitizeNonNegative(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Object.is(value, -0) ? 0 : value;
}

function clamp(value: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, value));
}

function getPillarStatus(score: number): BalancePillarStatus {
  if (score >= 80) return 'optimal';
  if (score >= 50) return 'watch';
  return 'critical';
}

function makePillar(
  id: BalancePillarId,
  labelFa: string,
  labelEn: string,
  rawScore: number,
): BalancePillarScore {
  const score = Math.round(clamp(rawScore, 0, 100));
  return {
    id,
    labelFa,
    labelEn,
    score,
    status: getPillarStatus(score),
  };
}

function createDefaultBalancePillars(): BalancePillarScore[] {
  return [
    makePillar('economy', 'اقتصاد و منابع', 'Economy & Resources', 86),
    makePillar('combat', 'نبرد و قدرت نظامی', 'Combat & Fleet Power', 85),
    makePillar('online', 'سرویس‌های آنلاین', 'Online Systems', 88),
    makePillar('fair_play', 'بازی منصفانه (بدون P2W)', 'Fair Play (Zero P2W)', 100),
    makePillar('localization', 'بومی‌سازی جهانی', 'Global Localization', 94),
    makePillar('stability', 'پایداری و تست خودکار', 'Stability & Tests', 92),
  ];
}

function hashString32(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function computeDeterministicDiagnosticId(
  existing: RuntimeDiagnosticEntry[],
  subsystem: DiagnosticSubsystem,
  severity: DiagnosticSeverity,
  messageFa: string,
  messageEn: string,
  year: number,
): string {
  const signature = `${year}|${subsystem}|${severity}|${messageFa}|${messageEn}`;
  const hashHex = (hashString32(signature) & 0xffff)
    .toString(16)
    .padStart(4, '0');
  const prefix = `diag-${year}-${hashHex}`;

  let nextSeq = 1;
  for (const item of existing) {
    if (item.id.startsWith(`${prefix}-`)) {
      const parsed = Number(item.id.slice(prefix.length + 1));
      if (Number.isFinite(parsed) && parsed >= nextSeq) {
        nextSeq = Math.floor(parsed) + 1;
      }
    }
  }

  return `${prefix}-${nextSeq}`;
}

function computeBuildSignature(seed: number, year: number): string {
  const safeSeed = Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) : 0;
  const safeYear = Math.floor(sanitizeNonNegative(year, 0));
  let h = (safeSeed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ ((safeYear + 0x85ebca6b) >>> 0), 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  const hex = (h & 0xffff).toString(16).toUpperCase().padStart(4, '0');
  return `v2.0.0-GM-${hex}`;
}

function countOpenBySeverity(
  diagnostics: RuntimeDiagnosticEntry[],
  severity: DiagnosticSeverity,
): number {
  if (!Array.isArray(diagnostics)) {
    return 0;
  }
  let count = 0;
  for (const item of diagnostics) {
    if (item && item.severity === severity && !item.resolved) {
      count += 1;
    }
  }
  return count;
}

function updateGateStatus(
  gates: ReleaseGateCheck[],
  gateId: ReleaseGateId,
  passed: boolean,
): ReleaseGateCheck[] {
  return gates.map((gate) =>
    gate.id === gateId ? { ...gate, passed } : { ...gate },
  );
}

/**
 * Initializes the canonical Gold Master 2.0 release monitoring & audit state.
 */
export function createInitialGoldMasterState(): GoldMasterState {
  return {
    targetVersion: '2.0.0',
    completedPhasesCount: TARGET_ROADMAP_PHASES,
    diagnostics: [],
    gates: INITIAL_RELEASE_GATES.map((gate) => ({ ...gate })),
    lastBalancePillars: createDefaultBalancePillars(),
    lastAuditYear: 0,
    monitoredYears: 0,
    certified: false,
    buildSignature: '',
    certifiedYear: 0,
  };
}

/**
 * Records a runtime diagnostic entry deterministically and enforces the 20-entry cap.
 * Critical entries automatically fail `zero_critical_errors` and revoke certification.
 */
export function recordRuntimeDiagnostic(
  state: GoldMasterState,
  entry: RecordDiagnosticInput,
): RecordDiagnosticResult {
  if (!entry || typeof entry !== 'object') {
    return { success: false, updatedState: state, createdEntry: null };
  }

  const messageFa =
    typeof entry.messageFa === 'string' ? entry.messageFa.trim() : '';
  const messageEn =
    typeof entry.messageEn === 'string' ? entry.messageEn.trim() : '';

  if (
    !messageFa ||
    !messageEn ||
    !VALID_SUBSYSTEMS.has(entry.subsystem) ||
    !VALID_SEVERITIES.has(entry.severity)
  ) {
    return { success: false, updatedState: state, createdEntry: null };
  }

  const safeYear = Math.floor(sanitizeNonNegative(entry.year, 0));
  const existingDiagnostics = Array.isArray(state.diagnostics)
    ? state.diagnostics
    : [];

  const createdEntry: RuntimeDiagnosticEntry = {
    id: computeDeterministicDiagnosticId(
      existingDiagnostics,
      entry.subsystem,
      entry.severity,
      messageFa,
      messageEn,
      safeYear,
    ),
    subsystem: entry.subsystem,
    severity: entry.severity,
    messageFa,
    messageEn,
    year: safeYear,
    resolved: false,
  };

  const nextDiagnostics = [createdEntry, ...existingDiagnostics].slice(
    0,
    MAX_DIAGNOSTICS_LOG,
  );

  const isCritical = entry.severity === 'critical';
  const nextGates = isCritical
    ? updateGateStatus(state.gates, 'zero_critical_errors', false)
    : state.gates.map((gate) => ({ ...gate }));

  const updatedState: GoldMasterState = {
    ...state,
    diagnostics: nextDiagnostics,
    gates: nextGates,
    certified: isCritical ? false : state.certified,
    buildSignature: isCritical ? '' : state.buildSignature,
    certifiedYear: isCritical ? 0 : state.certifiedYear,
  };

  return {
    success: true,
    updatedState,
    createdEntry,
  };
}

/**
 * Resolves a runtime diagnostic entry by ID.
 * If no unresolved critical diagnostics remain, automatically marks `zero_critical_errors` as passed.
 */
export function resolveDiagnosticEntry(
  state: GoldMasterState,
  diagnosticId: string,
): ResolveDiagnosticResult {
  const safeId = typeof diagnosticId === 'string' ? diagnosticId.trim() : '';
  if (!safeId || !Array.isArray(state.diagnostics)) {
    return { success: false, updatedState: state };
  }

  const targetIndex = state.diagnostics.findIndex((item) => item.id === safeId);
  if (targetIndex === -1 || state.diagnostics[targetIndex].resolved) {
    return { success: false, updatedState: state };
  }

  const nextDiagnostics = state.diagnostics.map((item, idx) =>
    idx === targetIndex ? { ...item, resolved: true } : { ...item },
  );

  const remainingCriticals = countOpenBySeverity(nextDiagnostics, 'critical');
  const nextGates =
    remainingCriticals === 0
      ? updateGateStatus(state.gates, 'zero_critical_errors', true)
      : state.gates.map((gate) => ({ ...gate }));

  return {
    success: true,
    updatedState: {
      ...state,
      diagnostics: nextDiagnostics,
      gates: nextGates,
    },
  };
}

/**
 * Removes all resolved diagnostics from the monitoring console.
 */
export function clearResolvedDiagnostics(
  state: GoldMasterState,
): ClearResolvedResult {
  const existing = Array.isArray(state.diagnostics) ? state.diagnostics : [];
  const unresolved = existing.filter((item) => !item.resolved);
  const removedCount = existing.length - unresolved.length;

  return {
    updatedState: {
      ...state,
      diagnostics: unresolved,
    },
    removedCount,
  };
}

/**
 * Toggles a release quality gate immutably.
 * Prevents forcing `zero_critical_errors` to passed while unresolved critical diagnostics exist.
 */
export function toggleReleaseGateCheck(
  state: GoldMasterState,
  gateId: ReleaseGateId,
): ToggleGateResult {
  const targetGate = state.gates.find((gate) => gate.id === gateId);
  if (!targetGate) {
    return {
      success: false,
      updatedState: state,
      reasonFa: 'دروازه کیفی مورد نظر یافت نشد.',
      reasonEn: 'Requested release quality gate was not found.',
    };
  }

  const nextPassed = !targetGate.passed;
  const openCriticals = countOpenBySeverity(state.diagnostics, 'critical');

  if (gateId === 'zero_critical_errors' && nextPassed && openCriticals > 0) {
    return {
      success: false,
      updatedState: state,
      reasonFa:
        'تا زمان وجود خطای بحرانی باز، امکان تأیید دروازه صفر خطای بحرانی نیست.',
      reasonEn:
        'Cannot pass Zero Critical Runtime Errors while unresolved critical diagnostics exist.',
    };
  }

  const nextGates = updateGateStatus(state.gates, gateId, nextPassed);
  const revokeCertification = !nextPassed;

  return {
    success: true,
    updatedState: {
      ...state,
      gates: nextGates,
      certified: revokeCertification ? false : state.certified,
      buildSignature: revokeCertification ? '' : state.buildSignature,
      certifiedYear: revokeCertification ? 0 : state.certifiedYear,
    },
    reasonFa: nextPassed
      ? `دروازه «${targetGate.titleFa}» تأیید شد.`
      : `وضعیت دروازه «${targetGate.titleFa}» به در انتظار بررسی تغییر یافت.`,
    reasonEn: nextPassed
      ? `Gate "${targetGate.titleEn}" marked as passed.`
      : `Gate "${targetGate.titleEn}" marked as pending.`,
  };
}

/**
 * Executes a deterministic 40-phase global balance audit across all 6 core pillars
 * and updates live quality gates accordingly.
 */
export function runGlobalBalanceAudit(
  state: GoldMasterState,
  input: GoldMasterAuditInput,
  currentYear: number,
): BalanceAuditResult {
  const gold = sanitizeNonNegative(input?.gold, 0);
  const population = sanitizeNonNegative(input?.population, 0);
  const empirePower = sanitizeNonNegative(input?.empirePower, 0);
  const localizationCoverage = clamp(
    sanitizeNonNegative(input?.localizationCoveragePercent, 0),
    0,
    100,
  );
  const payToWinPowerDelta = sanitizeNonNegative(input?.payToWinPowerDelta, 0);
  const automatedTestsCount = Math.floor(
    sanitizeNonNegative(input?.automatedTestsCount, 0),
  );
  const onlineModulesActiveCount = Math.floor(
    sanitizeNonNegative(input?.onlineModulesActiveCount, 0),
  );
  const safeYear = Math.floor(
    sanitizeNonNegative(currentYear, sanitizeNonNegative(state.lastAuditYear, 0)),
  );

  // 1. Economy pillar (40..100, healthy >= 80 when gold >= 100 && population >= 20)
  let economyScore: number;
  if (gold >= 100 && population >= 20) {
    const goldBonus = Math.min(10, ((gold - 100) / 900) * 10);
    const popBonus = Math.min(10, ((population - 20) / 180) * 10);
    economyScore = 80 + goldBonus + popBonus;
  } else {
    const goldRatio = Math.min(1, gold / 100);
    const popRatio = Math.min(1, population / 20);
    economyScore = 40 + (goldRatio * 0.5 + popRatio * 0.5) * 39;
  }

  // 2. Combat pillar (>= 200 -> 85..100, < 200 -> 40..84)
  let combatScore: number;
  if (empirePower >= 200) {
    combatScore = 85 + Math.min(15, ((empirePower - 200) / 800) * 15);
  } else {
    combatScore = 40 + (empirePower / 200) * 44;
  }

  // 3. Online pillar (>= 5 modules -> 100)
  const onlineScore = clamp((onlineModulesActiveCount / 5) * 100, 0, 100);

  // 4. Fair Play pillar (strictly 100 when payToWinPowerDelta === 0, 0 if > 0)
  const fairPlayScore = payToWinPowerDelta === 0 ? 100 : 0;

  // 5. Localization pillar (clamped 0..100)
  const localizationScore = localizationCoverage;

  // 6. Stability pillar (100 - 35*critical - 10*warning, plus test count penalty if < 600)
  const openCriticals = countOpenBySeverity(state.diagnostics, 'critical');
  const openWarnings = countOpenBySeverity(state.diagnostics, 'warning');
  const testPenalty =
    automatedTestsCount >= 600
      ? 0
      : Math.min(30, ((600 - automatedTestsCount) / 600) * 30);
  const stabilityScore = clamp(
    100 - openCriticals * 35 - openWarnings * 10 - testPenalty,
    0,
    100,
  );

  const pillars: BalancePillarScore[] = [
    makePillar('economy', 'اقتصاد و منابع', 'Economy & Resources', economyScore),
    makePillar('combat', 'نبرد و قدرت نظامی', 'Combat & Fleet Power', combatScore),
    makePillar('online', 'سرویس‌های آنلاین', 'Online Systems', onlineScore),
    makePillar(
      'fair_play',
      'بازی منصفانه (بدون P2W)',
      'Fair Play (Zero P2W)',
      fairPlayScore,
    ),
    makePillar(
      'localization',
      'بومی‌سازی جهانی',
      'Global Localization',
      localizationScore,
    ),
    makePillar(
      'stability',
      'پایداری و تست خودکار',
      'Stability & Tests',
      stabilityScore,
    ),
  ];

  const harmonyScore = Math.round(
    pillars.reduce((sum, p) => sum + p.score, 0) / pillars.length,
  );

  const gateUpdates: Partial<Record<ReleaseGateId, boolean>> = {
    tests_600_green: automatedTestsCount >= 600,
    zero_p2w_verified: payToWinPowerDelta === 0,
    global_i18n_ready: localizationCoverage >= 90,
    zero_critical_errors: openCriticals === 0,
  };

  const nextGates = state.gates.map((gate) => {
    const override = gateUpdates[gate.id];
    return override === undefined ? { ...gate } : { ...gate, passed: override };
  });

  const allGatesPass = nextGates.every((gate) => gate.passed);
  const stillCertifiable =
    openCriticals === 0 && allGatesPass && harmonyScore >= MIN_CERTIFICATION_HARMONY;

  const updatedState: GoldMasterState = {
    ...state,
    gates: nextGates,
    lastBalancePillars: pillars,
    lastAuditYear: safeYear,
    certified: state.certified && stillCertifiable,
    buildSignature: state.certified && stillCertifiable ? state.buildSignature : '',
    certifiedYear: state.certified && stillCertifiable ? state.certifiedYear : 0,
  };

  return {
    updatedState,
    pillars,
    harmonyScore,
  };
}

/**
 * Evaluates live release readiness, harmony score, crash-free rate, and bilingual status.
 */
export function evaluateGoldMasterSummary(
  state: GoldMasterState,
): GoldMasterSummaryReport {
  const diagnostics = Array.isArray(state.diagnostics) ? state.diagnostics : [];
  const gates = Array.isArray(state.gates) ? state.gates : [];
  const pillars = Array.isArray(state.lastBalancePillars)
    ? state.lastBalancePillars
    : [];

  const openCriticalCount = countOpenBySeverity(diagnostics, 'critical');
  const openWarningCount = countOpenBySeverity(diagnostics, 'warning');

  const crashFreeRatePercent = Math.max(
    0,
    Math.min(
      100,
      Number((100 - openCriticalCount * 4.5 - openWarningCount * 0.8).toFixed(1)),
    ),
  );

  const harmonyScore =
    pillars.length === 0
      ? 0
      : Math.round(
          clamp(
            pillars.reduce(
              (acc, pillar) => acc + clamp(sanitizeNonNegative(pillar.score, 0), 0, 100),
              0,
            ) / pillars.length,
            0,
            100,
          ),
        );

  const totalGatesCount = gates.length;
  const passedGatesCount = gates.filter((gate) => gate.passed).length;
  const gatesPercent =
    totalGatesCount > 0 ? (passedGatesCount / totalGatesCount) * 100 : 0;

  const readinessPercent = Math.round(
    clamp(gatesPercent * 0.6 + harmonyScore * 0.4, 0, 100),
  );

  const canCertify =
    openCriticalCount === 0 &&
    totalGatesCount > 0 &&
    passedGatesCount === totalGatesCount &&
    harmonyScore >= MIN_CERTIFICATION_HARMONY;

  let statusFa: string;
  let statusEn: string;
  if (state.certified && canCertify) {
    statusFa = 'نسخه طلایی ۲.۰ تأیید شد';
    statusEn = 'Gold Master 2.0 Certified';
  } else if (canCertify) {
    statusFa = 'آماده تأیید نهایی';
    statusEn = 'Ready for Certification';
  } else {
    statusFa = 'نیازمند تعادلبخشی';
    statusEn = 'Calibration Needed';
  }

  return {
    statusFa,
    statusEn,
    readinessPercent,
    harmonyScore,
    crashFreeRatePercent,
    openCriticalCount,
    openWarningCount,
    passedGatesCount,
    totalGatesCount,
    canCertify,
  };
}

/**
 * Certifies Gold Master 2.0 release with a deterministic `v2.0.0-GM-XXXX` build signature
 * when all quality gates pass, zero critical errors exist, and harmony score >= 80.
 */
export function certifyGoldMasterRelease(
  state: GoldMasterState,
  currentYear: number,
  seed: number,
): CertifyReleaseResult {
  const summary = evaluateGoldMasterSummary(state);

  if (summary.openCriticalCount > 0) {
    return {
      success: false,
      updatedState: state,
      buildSignature: '',
      reasonFa:
        'پیش از صدور گواهی نسخه طلایی ۲.۰، باید تمامی خطاهای بحرانی برطرف شوند.',
      reasonEn:
        'All unresolved critical diagnostics must be resolved before certifying Gold Master 2.0.',
    };
  }

  if (summary.passedGatesCount < summary.totalGatesCount) {
    return {
      success: false,
      updatedState: state,
      buildSignature: '',
      reasonFa: 'تمامی ۶ دروازه کیفی انتشار باید پیش از صدور گواهی تأیید شوند.',
      reasonEn:
        'All 6 release quality gates must pass before certifying Gold Master 2.0.',
    };
  }

  if (summary.harmonyScore < MIN_CERTIFICATION_HARMONY) {
    return {
      success: false,
      updatedState: state,
      buildSignature: '',
      reasonFa: 'امتیاز هماهنگی تعادل باید دست‌کم ۸۰ از ۱۰۰ باشد.',
      reasonEn:
        'Global balance harmony score must be at least 80/100 to certify.',
    };
  }

  const certifiedYear = Math.floor(sanitizeNonNegative(currentYear, 0));
  const buildSignature = computeBuildSignature(seed, certifiedYear);

  const updatedState: GoldMasterState = {
    ...state,
    certified: true,
    buildSignature,
    certifiedYear,
  };

  return {
    success: true,
    updatedState,
    buildSignature,
    reasonFa: `نسخه طلایی ۲.۰ با امضای ساخت ${buildSignature} با موفقیت تأیید شد.`,
    reasonEn: `Gold Master 2.0 successfully certified with build signature ${buildSignature}.`,
  };
}

/**
 * Advances Gold Master telemetry monitoring by one simulated year.
 */
export function advanceGoldMasterTick(
  state: GoldMasterState,
): AdvanceTickResult {
  const nextMonitoredYears =
    Math.floor(sanitizeNonNegative(state.monitoredYears, 0)) + 1;
  const updatedState: GoldMasterState = {
    ...state,
    monitoredYears: nextMonitoredYears,
  };
  return {
    updatedState,
    summary: evaluateGoldMasterSummary(updatedState),
  };
}
