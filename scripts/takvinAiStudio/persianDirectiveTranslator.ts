/**
 * TakvinGenesisAI Studio Tooling — Offline Deterministic Persian Directive Translator (Pack 4-C)
 *
 * - 100% offline, deterministic, zero API/network calls, zero window/localStorage dependencies.
 * - Converts natural Persian LiveOps commands (with Persian/Arabic/English digits)
 *   into safe `Omit<AiDirective, 'signature'>` drafts.
 * - Rejects ambiguous, empty, unknown, or contradictory sentences cleanly with
 *   structured `{ ok: false, reason, suggestions }` without partial directives.
 * - Exposes `OptionalLlmTranslatorHook` for optional future studio LLM integration.
 */

import { clampFinite, fnv1a64, sanitizeNonNegativeInt } from '../../src/utils/takvinAi/prngAndSecurity';
import type {
  AiDirective,
  AiDirectivePayload,
  AiDirectiveType,
} from '../../src/utils/takvinAi/types';

export const DEFAULT_DIRECTIVE_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours
export const MIN_DIRECTIVE_TTL_MS = 60 * 1000; // 1 minute
export const MAX_DIRECTIVE_TTL_MS = 365 * 24 * 60 * 60 * 1000; // 365 days

export type TranslationErrorCode =
  | 'EMPTY_INPUT'
  | 'UNKNOWN_COMMAND'
  | 'AMBIGUOUS_COMMAND'
  | 'CONFLICTING_COMMANDS'
  | 'CONFLICTING_TARGET'
  | 'MISSING_VALUE';

export type PersianTranslationResult =
  | {
      readonly ok: true;
      readonly directive: Omit<AiDirective, 'signature'>;
      readonly normalizedText: string;
      readonly summaryFa: string;
    }
  | {
      readonly ok: false;
      readonly reason: string;
      readonly reasonCode: TranslationErrorCode;
      readonly suggestions: readonly string[];
    };

export interface PersianTranslatorOptions {
  readonly nowMs?: number;
  readonly defaultRealmId?: string;
  readonly currentEvolutionRate?: number;
  readonly directiveId?: string;
  readonly issuer?: string;
}

export interface OptionalLlmTranslatorHook {
  readonly name: string;
  translate(
    persianText: string,
    context: {
      readonly nowMs: number;
      readonly defaultRealmId: string;
    },
  ): Promise<PersianTranslationResult>;
}

const DEFAULT_SUGGESTIONS: readonly string[] = Object.freeze([
  '«توقف اضطراری هوش مصنوعی در ایران‌شهر تا ۲۴ ساعت»',
  '«توقف تکامل در همه سیاره‌ها تا ۴۸ ساعت»',
  '«سرعت تکامل را ۲۵ درصد کم کن در ایران‌شهر»',
  '«سوگیری هوش مصنوعی را به سمت اسطوره ۰.۶ و علم -۰.۲ تنظیم کن»',
  '«بازنشانی ژنوم در seed_42 با بذر ۷۷۷ تا ۷ روز»',
]);

/**
 * Normalizes Persian (`۰-۹`), Arabic-Indic (`٠-٩`), Arabic letters (`ي`/`ك`),
 * decimal separators, ZWNJ, and whitespace deterministically.
 */
export function normalizePersianDirectiveText(raw: unknown): string {
  if (typeof raw !== 'string') return '';

  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    // Persian digits ۰-۹ (\u06F0-\u06F9)
    if (code >= 0x06f0 && code <= 0x06f9) {
      out += String.fromCharCode(0x30 + (code - 0x06f0));
      continue;
    }
    // Arabic-Indic digits ٠-٩ (\u0660-\u0669)
    if (code >= 0x0660 && code <= 0x0669) {
      out += String.fromCharCode(0x30 + (code - 0x0660));
      continue;
    }
    // Arabic Kaf -> Persian Ke
    if (code === 0x0643) {
      out += 'ک';
      continue;
    }
    // Arabic Yeh / Alef Maksura -> Persian Ye
    if (code === 0x064a || code === 0x0649) {
      out += 'ی';
      continue;
    }
    // Arabic Teh Marbuta -> He
    if (code === 0x0629) {
      out += 'ه';
      continue;
    }
    // Persian decimal separator ٫ -> .
    if (code === 0x066b) {
      out += '.';
      continue;
    }
    // ZWNJ -> space so compound words match consistently
    if (code === 0x200c) {
      out += ' ';
      continue;
    }
    // Strip Arabic diacritics
    if ((code >= 0x064b && code <= 0x065f) || code === 0x0670) {
      continue;
    }
    out += raw[i];
  }

  return out
    .replace(/[،؛]/g, ' , ')
    .replace(/\s+/g, ' ')
    .trim();
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function extractTargetRealm(
  normalized: string,
  defaultRealmId: string,
): { readonly ok: true; readonly targetRealmId: string; readonly stripped: string } | { readonly ok: false } {
  const found = new Set<string>();
  let stripped = normalized;

  const iranShahrRegex = /(?:ایران\s*شهر|iran[_\s-]*shahr)/gi;
  if (iranShahrRegex.test(stripped)) {
    found.add('seed_23');
    stripped = stripped.replace(iranShahrRegex, ' ');
  }

  const globalRegex = /(?:(?:همه|تمامی|کل)\s*سیاره?\s*ها|سراسری|کل\s*کیهان|همه\s*عوالم)/gi;
  if (globalRegex.test(stripped)) {
    found.add('*');
    stripped = stripped.replace(globalRegex, ' ');
  }

  const seedRegex = /\bseed_(\d{1,3})\b/gi;
  let m: RegExpExecArray | null;
  while ((m = seedRegex.exec(normalized)) !== null) {
    const idx = Number(m[1]);
    if (Number.isFinite(idx) && idx >= 0 && idx < 100) {
      found.add(`seed_${Math.floor(idx)}`);
    } else {
      found.add(`seed_${m[1]}`);
    }
  }
  stripped = stripped.replace(seedRegex, ' ');

  const persianPlanetNumRegex = /سیاره\s*(?:شماره\s*)?(\d{1,2})\b/gi;
  while ((m = persianPlanetNumRegex.exec(stripped)) !== null) {
    const idx = Number(m[1]);
    if (Number.isFinite(idx) && idx >= 0 && idx < 100) {
      found.add(`seed_${Math.floor(idx)}`);
    }
  }
  stripped = stripped.replace(persianPlanetNumRegex, ' ');

  if (/\bhome\b/i.test(stripped)) {
    found.add('home');
    stripped = stripped.replace(/\bhome\b/gi, ' ');
  }

  if (found.size > 1) {
    return { ok: false };
  }

  const resolved = found.size === 1 ? [...found][0] : defaultRealmId;
  return {
    ok: true,
    targetRealmId: resolved,
    stripped: stripped.replace(/\s+/g, ' ').trim(),
  };
}

function extractTtlMs(normalized: string): {
  readonly ttlMs: number;
  readonly stripped: string;
} {
  let ttlMs = DEFAULT_DIRECTIVE_TTL_MS;
  let stripped = normalized;

  const durationRegex =
    /(?:(?:تا|برای|به\s*مدت|مدت)\s*)?(\d+(?:\.\d+)?)\s*(ساعت|روز|دقیقه)/gi;
  let matched = false;
  let m: RegExpExecArray | null;
  while ((m = durationRegex.exec(normalized)) !== null) {
    const amount = Number(m[1]);
    const unit = m[2];
    if (Number.isFinite(amount) && amount > 0 && !matched) {
      const unitMs =
        unit === 'روز'
          ? 24 * 60 * 60 * 1000
          : unit === 'ساعت'
            ? 60 * 60 * 1000
            : 60 * 1000;
      ttlMs = clampFinite(amount * unitMs, MIN_DIRECTIVE_TTL_MS, MAX_DIRECTIVE_TTL_MS, DEFAULT_DIRECTIVE_TTL_MS);
      matched = true;
    }
  }

  if (matched) {
    stripped = stripped.replace(durationRegex, ' ').replace(/\s+/g, ' ').trim();
  }

  return { ttlMs, stripped };
}

function extractAllNumbers(text: string): number[] {
  const matches = text.match(/[-+]?\d+(?:\.\d+)?/g);
  if (!matches) return [];
  const nums: number[] = [];
  for (let i = 0; i < matches.length; i += 1) {
    const parsed = Number(matches[i]);
    if (Number.isFinite(parsed)) {
      nums.push(parsed);
    }
  }
  return nums;
}

interface IntentDetection {
  readonly matchedTypes: readonly AiDirectiveType[];
  readonly killActivate: boolean;
  readonly killDeactivate: boolean;
  readonly pauseSet: boolean;
  readonly pauseResume: boolean;
}

function detectCommandIntents(text: string): IntentDetection {
  const matched: AiDirectiveType[] = [];

  // 1. KILL_SWITCH detection (distinct from PAUSE_EVOLUTION)
  const killActivateRegex =
    /(?:فعال\s*کردن\s*کیل\s*سوئیچ|کیل\s*سوئیچ\s*(?:را\s*)?(?:فعال|روشن|بزن)|توقف\s*اضطراری|خاموش\s*کردن\s*هوش\s*مصنوعی|خاموشی\s*اضطراری|قطع\s*اضطراری|غیر\s*فعال\s*کردن\s*هوش\s*مصنوعی|هوش\s*مصنوعی\s*(?:را\s*)?(?:خاموش|متوقف\s*اضطراری))/i;
  const killDeactivateRegex =
    /(?:لغو\s*کیل\s*سوئیچ|خاموش\s*کردن\s*کیل\s*سوئیچ|غیر\s*فعال\s*کردن\s*کیل\s*سوئیچ|لغو\s*توقف\s*اضطراری|رفع\s*توقف\s*اضطراری|خروج\s*از\s*توقف\s*اضطراری|روشن\s*کردن\s*هوش\s*مصنوعی|فعال\s*کردن\s*هوش\s*مصنوعی|بازگردانی\s*هوش\s*مصنوعی)/i;
  const bareKillSwitchRegex = /\bکیل\s*سوئیچ\b|\bkill[\s_]*switch\b/i;

  const killDeactivate = killDeactivateRegex.test(text);
  // Prevent "خاموش کردن کیل سوئیچ" from triggering killActivate via "کیل سوئیچ"
  const textWithoutDeactivate = text.replace(killDeactivateRegex, ' ');
  const killActivate =
    killActivateRegex.test(textWithoutDeactivate) ||
    (!killDeactivate && bareKillSwitchRegex.test(textWithoutDeactivate));

  if (killActivate || killDeactivate) {
    matched.push('KILL_SWITCH');
  }

  // 2. PAUSE_EVOLUTION detection (requires تکامل/evolution and pause/resume verbs, NOT rate words)
  const pauseResumeRegex =
    /(?:ادامه\s*(?:دادن\s*)?تکامل|تکامل\s*(?:را\s*)?ادامه|از\s*سر\s*گیری\s*تکامل|شروع\s*مجدد\s*تکامل|لغو\s*(?:توقف|مکث)\s*تکامل|رفع\s*(?:توقف|مکث)\s*تکامل|فعال\s*کردن\s*تکامل)/i;
  const textWithoutResume = text.replace(pauseResumeRegex, ' ');
  const pauseSetRegex =
    /(?:توقف\s*تکامل|مکث\s*تکامل|متوقف\s*کردن\s*تکامل|تکامل\s*(?:را\s*)?(?:متوقف|مکث|ایست)|ایست\s*تکامل|توقف\s*چرخ[ه]?\s*تکامل)/i;

  const pauseResume = pauseResumeRegex.test(text);
  const pauseSet = pauseSetRegex.test(textWithoutResume);
  if (pauseResume || pauseSet) {
    matched.push('PAUSE_EVOLUTION');
  }

  // 3. SHIFT_EVOLUTION_RATE detection
  const evoRateRegex = /(?:سرعت\s*تکامل|نرخ\s*تکامل|ضریب\s*تکامل|شتاب\s*تکامل)/i;
  if (evoRateRegex.test(text)) {
    matched.push('SHIFT_EVOLUTION_RATE');
  }

  // 4. SET_BIAS detection
  const biasRegex = /(?:سو\s*گیری|فشار\s*هوش\s*مصنوعی|تمایل\s*هوش\s*مصنوعی|بایاس|بردار\s*سو\s*گیری)/i;
  if (biasRegex.test(text)) {
    matched.push('SET_BIAS');
  }

  // 5. RESET_GENOME detection
  const resetRegex =
    /(?:باز\s*نشانی\s*(?:ژنوم|مغز)|ریست\s*(?:ژنوم|مغز)|پاک\s*سازی\s*ژنوم|تولید\s*مجدد\s*ژنوم|نوسازی\s*ژنوم)/i;
  if (resetRegex.test(text)) {
    matched.push('RESET_GENOME');
  }

  return {
    matchedTypes: matched,
    killActivate,
    killDeactivate,
    pauseSet,
    pauseResume,
  };
}

function parseBiasVectorFromText(
  text: string,
): { readonly ok: true; readonly biasVector: [number, number, number, number] } | { readonly ok: false; readonly reason: string } {
  // Format A: Explicit 4-number vector e.g. [0.4, -0.2, 0.7, 0.1] or "0.4 -0.2 0.7 0.1"
  const bracketMatch = /\[\s*([^\]]+)\s*\]/.exec(text);
  const candidateNumbers = extractAllNumbers(bracketMatch ? bracketMatch[1] : text);

  // Check named schools: 0: علم, 1: اسطوره, 2: عرفان, 3: جادو
  const schoolSpecs: readonly { readonly index: 0 | 1 | 2 | 3; readonly pattern: RegExp }[] = [
    { index: 0, pattern: /(?:علم|دانش|فناوری)/i },
    { index: 1, pattern: /(?:اسطوره|حماسه)/i },
    { index: 2, pattern: /(?:عرفان|معنویت)/i },
    { index: 3, pattern: /(?:جادو|سحر|آرکانا|ارکانا)/i },
  ];

  let anySchoolNamed = false;
  for (let i = 0; i < schoolSpecs.length; i += 1) {
    if (schoolSpecs[i].pattern.test(text)) {
      anySchoolNamed = true;
      break;
    }
  }

  if (!anySchoolNamed && candidateNumbers.length === 4) {
    return {
      ok: true,
      biasVector: [
        round4(clampFinite(candidateNumbers[0], -1, 1, 0)),
        round4(clampFinite(candidateNumbers[1], -1, 1, 0)),
        round4(clampFinite(candidateNumbers[2], -1, 1, 0)),
        round4(clampFinite(candidateNumbers[3], -1, 1, 0)),
      ],
    };
  }

  if (!anySchoolNamed) {
    return {
      ok: false,
      reason: 'برای تغییر سوگیری هوش مصنوعی باید بردار ۴ عددی یا نام مکتب هدف (علم، اسطوره، عرفان، جادو) و مقدار آن مشخص شود.',
    };
  }

  const vec: [number, number, number, number] = [0, 0, 0, 0];
  let assignedAny = false;

  // Match "<school> ... <number>" or "<number> ... <school>"
  const schoolValueRegex =
    /(علم|دانش|فناوری|اسطوره|حماسه|عرفان|معنویت|جادو|سحر|آرکانا|ارکانا)\s*(?:را\s*)?(?:با\s*شدت\s*|روی\s*|به\s*میزان\s*|=\s*|:\s*)?([-+]?\d+(?:\.\d+)?)/gi;

  let m: RegExpExecArray | null;
  while ((m = schoolValueRegex.exec(text)) !== null) {
    const schoolWord = m[1];
    const num = Number(m[2]);
    if (!Number.isFinite(num)) continue;
    const idx = schoolSpecs.findIndex((s) => s.pattern.test(schoolWord));
    if (idx >= 0) {
      vec[idx] = round4(clampFinite(num, -1, 1, 0));
      assignedAny = true;
    }
  }

  // Also support qualitative single/multi-school direction if no numbers given
  if (!assignedAny) {
    const hasPositive = /(?:زیاد|افزایش|تقویت|به\s*سمت|مثبت)/i.test(text);
    const hasNegative = /(?:کم|کاهش|تضعیف|ضد|منفی)/i.test(text);
    if (hasPositive && hasNegative && candidateNumbers.length === 0) {
      return {
        ok: false,
        reason: 'جهت سوگیری مبهم یا متناقض است (هم افزایش و هم کاهش ذکر شده بدون مقدار عددی).',
      };
    }

    if (candidateNumbers.length === 1) {
      const mag = round4(clampFinite(candidateNumbers[0], -1, 1, 0.5));
      for (let i = 0; i < schoolSpecs.length; i += 1) {
        if (schoolSpecs[i].pattern.test(text)) {
          vec[i] = mag;
          assignedAny = true;
        }
      }
    } else if (hasPositive || hasNegative) {
      const signedVal = hasNegative ? -0.5 : 0.5;
      for (let i = 0; i < schoolSpecs.length; i += 1) {
        if (schoolSpecs[i].pattern.test(text)) {
          vec[i] = signedVal;
          assignedAny = true;
        }
      }
    }
  }

  if (!assignedAny) {
    return {
      ok: false,
      reason: 'مقدار عددی یا جهت سوگیری برای مکتب‌های نام‌برده مشخص نیست.',
    };
  }

  return { ok: true, biasVector: vec };
}

/**
 * 100% offline, deterministic Persian -> AiDirective draft parser.
 */
export function translatePersianDirective(
  persianText: string,
  options?: PersianTranslatorOptions,
): PersianTranslationResult {
  const normalized = normalizePersianDirectiveText(persianText);
  if (normalized.length === 0) {
    return {
      ok: false,
      reason: 'متن فرمان خالی است. لطفاً یک دستور روشن به فارسی وارد کنید.',
      reasonCode: 'EMPTY_INPUT',
      suggestions: DEFAULT_SUGGESTIONS,
    };
  }

  const defaultRealmId =
    typeof options?.defaultRealmId === 'string' && options.defaultRealmId.trim().length > 0
      ? options.defaultRealmId.trim()
      : '*';

  const targetRes = extractTargetRealm(normalized, defaultRealmId);
  if (!targetRes.ok) {
    return {
      ok: false,
      reason: 'بیش از یک سیاره هدف متناقض در یک فرمان ذکر شده است.',
      reasonCode: 'CONFLICTING_TARGET',
      suggestions: DEFAULT_SUGGESTIONS,
    };
  }

  const ttlRes = extractTtlMs(targetRes.stripped);
  const coreText = ttlRes.stripped;
  const intents = detectCommandIntents(coreText);

  if (intents.matchedTypes.length === 0) {
    return {
      ok: false,
      reason: 'فرمان معتبری در جمله تشخیص داده نشد.',
      reasonCode: 'UNKNOWN_COMMAND',
      suggestions: DEFAULT_SUGGESTIONS,
    };
  }

  if (intents.matchedTypes.length > 1) {
    return {
      ok: false,
      reason: `جمله شامل چند فرمان هم‌زمان یا متناقض است (${intents.matchedTypes.join(' و ')}). در هر فرمان فقط یک دستور صادر کنید.`,
      reasonCode: 'CONFLICTING_COMMANDS',
      suggestions: DEFAULT_SUGGESTIONS,
    };
  }

  const directiveType = intents.matchedTypes[0];
  let payload: AiDirectivePayload;
  let value: unknown;
  let summaryFa = '';

  switch (directiveType) {
    case 'KILL_SWITCH': {
      if (intents.killActivate && intents.killDeactivate) {
        return {
          ok: false,
          reason: 'فرمان کیل‌سوئیچ متناقض است (هم فعال‌سازی و هم لغو هم‌زمان درخواست شده است).',
          reasonCode: 'CONFLICTING_COMMANDS',
          suggestions: DEFAULT_SUGGESTIONS,
        };
      }
      const active = intents.killDeactivate ? false : true;
      payload = { active };
      value = active;
      summaryFa = active ? 'فعال‌سازی توقف اضطراری (Kill-Switch)' : 'لغو توقف اضطراری هوش مصنوعی';
      break;
    }

    case 'PAUSE_EVOLUTION': {
      if (intents.pauseSet && intents.pauseResume) {
        return {
          ok: false,
          reason: 'فرمان تکامل متناقض است (هم توقف و هم ادامه تکامل هم‌زمان ذکر شده است).',
          reasonCode: 'CONFLICTING_COMMANDS',
          suggestions: DEFAULT_SUGGESTIONS,
        };
      }
      const paused = intents.pauseResume ? false : true;
      payload = { paused };
      value = paused;
      summaryFa = paused ? 'توقف موقت تکامل هوش مصنوعی' : 'ادامه چرخه تکامل هوش مصنوعی';
      break;
    }

    case 'SHIFT_EVOLUTION_RATE': {
      const hasIncrease = /(?:زیاد|افزایش|بیشتر|بالا\s*ببر)/i.test(coreText);
      const hasDecrease = /(?:کم|کاهش|کمتر|پایین\s*بیاور)/i.test(coreText);
      if (hasIncrease && hasDecrease) {
        return {
          ok: false,
          reason: 'فرمان سرعت تکامل متناقض است (هم افزایش و هم کاهش ذکر شده است).',
          reasonCode: 'CONFLICTING_COMMANDS',
          suggestions: DEFAULT_SUGGESTIONS,
        };
      }

      const isPercent = /(?:درصد|%)/i.test(coreText);
      const numbers = extractAllNumbers(coreText);
      if (numbers.length === 0) {
        return {
          ok: false,
          reason: 'مقدار عددی یا درصد تغییر سرعت تکامل مشخص نشده است.',
          reasonCode: 'MISSING_VALUE',
          suggestions: DEFAULT_SUGGESTIONS,
        };
      }

      const baselineRate = clampFinite(options?.currentEvolutionRate, 0.05, 3, 1.0);
      let rawRate: number;
      if (isPercent) {
        if (!hasIncrease && !hasDecrease) {
          return {
            ok: false,
            reason: 'برای تغییر درصدی سرعت تکامل باید جهت تغییر (کم یا زیاد) مشخص شود.',
            reasonCode: 'AMBIGUOUS_COMMAND',
            suggestions: DEFAULT_SUGGESTIONS,
          };
        }
        const pct = clampFinite(Math.abs(numbers[0]), 0, 300, 0);
        rawRate = hasDecrease
          ? baselineRate * (1 - pct / 100)
          : baselineRate * (1 + pct / 100);
      } else {
        rawRate = numbers[0];
      }

      const evolutionRate = round4(clampFinite(rawRate, 0, 3, 1.0));
      payload = { evolutionRate };
      value = evolutionRate;
      summaryFa = `تنظیم نرخ تکامل روی ${evolutionRate}`;
      break;
    }

    case 'SET_BIAS': {
      const biasRes = parseBiasVectorFromText(coreText);
      if (!biasRes.ok) {
        return {
          ok: false,
          reason: biasRes.reason,
          reasonCode: 'AMBIGUOUS_COMMAND',
          suggestions: DEFAULT_SUGGESTIONS,
        };
      }
      payload = { biasVector: biasRes.biasVector };
      value = biasRes.biasVector;
      summaryFa = `تنظیم بردار سوگیری مکاتب روی [${biasRes.biasVector.join(', ')}]`;
      break;
    }

    case 'RESET_GENOME': {
      const nums = extractAllNumbers(coreText);
      if (nums.length > 0) {
        const newSeed = sanitizeNonNegativeInt(nums[0], 0xffffffff, 1337);
        payload = { newSeed };
        value = newSeed;
        summaryFa = `بازنشانی ژنوم هوش مصنوعی با بذر ${newSeed}`;
      } else {
        payload = {};
        value = null;
        summaryFa = 'بازنشانی ژنوم هوش مصنوعی';
      }
      break;
    }
  }

  const nowMs = sanitizeNonNegativeInt(options?.nowMs, Number.MAX_SAFE_INTEGER, Date.now());
  const expiresAtMs = nowMs + ttlRes.ttlMs;
  const issuer =
    typeof options?.issuer === 'string' && options.issuer.trim().length > 0
      ? options.issuer.trim()
      : 'takvin_studio_cli';

  const directiveId =
    typeof options?.directiveId === 'string' && options.directiveId.trim().length > 0
      ? options.directiveId.trim()
      : `dir_${directiveType.toLowerCase()}_${fnv1a64(
          `${normalized}|${targetRes.targetRealmId}|${nowMs}|${expiresAtMs}`,
        ).slice(0, 12)}`;

  const directive: Omit<AiDirective, 'signature'> = {
    directiveId,
    type: directiveType,
    issuedAtMs: nowMs,
    expiresAtMs,
    targetRealmId: targetRes.targetRealmId,
    source: 'remote_signed',
    issuer,
    payload,
    value,
  };

  return {
    ok: true,
    directive,
    normalizedText: normalized,
    summaryFa,
  };
}

/**
 * Optional async translation pipeline that runs the deterministic offline parser first
 * and only delegates to an optional studio LLM hook if the offline parser cannot parse it.
 */
export async function translatePersianDirectiveWithOptionalHook(
  persianText: string,
  options?: PersianTranslatorOptions,
  hook?: OptionalLlmTranslatorHook,
): Promise<PersianTranslationResult> {
  const offlineResult = translatePersianDirective(persianText, options);
  if (offlineResult.ok || !hook) {
    return offlineResult;
  }

  const nowMs = sanitizeNonNegativeInt(options?.nowMs, Number.MAX_SAFE_INTEGER, Date.now());
  const defaultRealmId =
    typeof options?.defaultRealmId === 'string' && options.defaultRealmId.trim().length > 0
      ? options.defaultRealmId.trim()
      : '*';

  return hook.translate(persianText, { nowMs, defaultRealmId });
}
