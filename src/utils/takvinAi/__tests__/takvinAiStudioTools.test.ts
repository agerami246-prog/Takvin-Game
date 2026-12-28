import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  runDirectiveSignerCli,
} from '../../../../scripts/takvinAiStudio/directiveSignerCli';
import {
  formatFunEvalSummaryTable,
  runFunEvalSuite,
} from '../../../../scripts/takvinAiStudio/funEvalLab';
import {
  DEFAULT_DIRECTIVE_TTL_MS,
  translatePersianDirective,
  translatePersianDirectiveWithOptionalHook,
  type OptionalLlmTranslatorHook,
} from '../../../../scripts/takvinAiStudio/persianDirectiveTranslator';
import {
  generateEd25519KeyPair,
  signDirectiveEd25519,
} from '../ed25519DirectiveCrypto';
import { TakvinGenesisAI } from '../takvinAiCoreEngine';
import type { AiDirective } from '../types';

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takvin-studio-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('TakvinGenesisAI Package 4-C — Studio AI Evaluation & Persian Ed25519 Tooling', () => {
  it('1. translates Persian commands with Persian/Arabic/English digits into all 5 DirectiveTypes and target realms', () => {
    const now = 1_700_000_000_000;

    // 1) KILL_SWITCH on Iran-Shahr with Persian digits (۲۴ ساعت)
    const killRes = translatePersianDirective(
      'توقف اضطراری هوش مصنوعی در ایران‌شهر تا ۲۴ ساعت',
      { nowMs: now },
    );
    expect(killRes.ok).toBe(true);
    if (killRes.ok) {
      expect(killRes.directive.type).toBe('KILL_SWITCH');
      expect(killRes.directive.targetRealmId).toBe('seed_23');
      expect(killRes.directive.payload).toEqual({ active: true });
      expect(killRes.directive.expiresAtMs).toBe(now + 24 * 60 * 60 * 1000);
    }

    // 2) PAUSE_EVOLUTION on all planets with default 48h TTL (proves active '*' match even with non-'*' default)
    const pauseRes = translatePersianDirective(
      'توقف تکامل در همه سیاره‌ها',
      { nowMs: now, defaultRealmId: 'seed_99' },
    );
    expect(pauseRes.ok).toBe(true);
    if (pauseRes.ok) {
      expect(pauseRes.directive.type).toBe('PAUSE_EVOLUTION');
      expect(pauseRes.directive.targetRealmId).toBe('*');
      expect(pauseRes.directive.payload).toEqual({ paused: true });
      expect(pauseRes.directive.expiresAtMs).toBe(now + DEFAULT_DIRECTIVE_TTL_MS);
    }

    // Resume evolution
    const resumeRes = translatePersianDirective(
      'ادامه تکامل سراسری تا ۱۲ ساعت',
      { nowMs: now, defaultRealmId: 'seed_99' },
    );
    expect(resumeRes.ok).toBe(true);
    if (resumeRes.ok) {
      expect(resumeRes.directive.type).toBe('PAUSE_EVOLUTION');
      expect(resumeRes.directive.targetRealmId).toBe('*');
      expect(resumeRes.directive.payload).toEqual({ paused: false });
    }

    // 3) SHIFT_EVOLUTION_RATE with relative Persian percentage and Arabic-Indic digits
    const shiftDownRes = translatePersianDirective(
      'سرعت تکامل را ۲۵ درصد کم کن در ایران‌شهر',
      { nowMs: now, currentEvolutionRate: 1.0 },
    );
    expect(shiftDownRes.ok).toBe(true);
    if (shiftDownRes.ok) {
      expect(shiftDownRes.directive.type).toBe('SHIFT_EVOLUTION_RATE');
      expect(shiftDownRes.directive.targetRealmId).toBe('seed_23');
      expect(shiftDownRes.directive.payload).toEqual({ evolutionRate: 0.75 });
    }

    const shiftDirectRes = translatePersianDirective(
      'نرخ تکامل روی ٠.٢ در seed_42 تا ۷ روز',
      { nowMs: now },
    );
    expect(shiftDirectRes.ok).toBe(true);
    if (shiftDirectRes.ok) {
      expect(shiftDirectRes.directive.type).toBe('SHIFT_EVOLUTION_RATE');
      expect(shiftDirectRes.directive.targetRealmId).toBe('seed_42');
      expect(shiftDirectRes.directive.payload).toEqual({ evolutionRate: 0.2 });
      expect(shiftDirectRes.directive.expiresAtMs).toBe(now + 7 * 24 * 60 * 60 * 1000);
    }

    // 4) SET_BIAS with named schools + numbers
    const biasRes = translatePersianDirective(
      'سوگیری هوش مصنوعی را روی علم ۰.۵ و اسطوره -۰.۳ در ایران‌شهر تنظیم کن',
      { nowMs: now },
    );
    expect(biasRes.ok).toBe(true);
    if (biasRes.ok) {
      expect(biasRes.directive.type).toBe('SET_BIAS');
      expect(biasRes.directive.targetRealmId).toBe('seed_23');
      expect(biasRes.directive.payload).toEqual({ biasVector: [0.5, -0.3, 0, 0] });
    }

    // 5) RESET_GENOME with seed
    const resetRes = translatePersianDirective(
      'بازنشانی ژنوم در seed_19 با بذر ۷۷۷',
      { nowMs: now },
    );
    expect(resetRes.ok).toBe(true);
    if (resetRes.ok) {
      expect(resetRes.directive.type).toBe('RESET_GENOME');
      expect(resetRes.directive.targetRealmId).toBe('seed_19');
      expect(resetRes.directive.payload).toEqual({ newSeed: 777 });
    }
  });

  it('2. safely rejects ambiguous, empty, unknown, missing-value, and contradictory Persian commands without partial output', () => {
    const invalidInputs = [
      '',
      '   ',
      'سلام خوبی وضعیت هوا چطوره',
      'توقف تکامل و ادامه تکامل در ایران‌شهر',
      'کیل‌سوئیچ بزن و سرعت تکامل را ۲۰ درصد زیاد کن',
      'سرعت تکامل را هم کم کن هم زیاد کن',
      'سرعت تکامل را تغییر بده',
      'سوگیری هوش مصنوعی را عوض کن',
      'توقف تکامل در ایران‌شهر و همه سیاره‌ها',
    ];

    for (const input of invalidInputs) {
      const res = translatePersianDirective(input, { nowMs: 1_700_000_000_000 });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.reason.length).toBeGreaterThan(5);
        expect(res.suggestions.length).toBeGreaterThan(0);
        expect('directive' in res).toBe(false);
      }
    }
  });

  it('3. completes full Studio -> Ed25519 Sign -> TakvinGenesisAI.applySignedDirectiveAsync roundtrip for specific and wildcard realms', async () => {
    const keys = await generateEd25519KeyPair();
    const now = 1_700_000_000_000;

    // A) Iran-Shahr targeted directive (`seed_23`)
    const draftIran = translatePersianDirective(
      'سرعت تکامل را ۵۰ درصد زیاد کن در ایران‌شهر تا ۲۴ ساعت',
      { nowMs: now },
    );
    expect(draftIran.ok).toBe(true);
    if (!draftIran.ok) throw new Error('Expected valid Iran-Shahr translation');

    const sigIran = await signDirectiveEd25519(draftIran.directive, keys.privateKeyBase64);
    const signedIran: AiDirective = { ...draftIran.directive, signature: sigIran };

    const brainIran = new TakvinGenesisAI({
      saveId: 'studio_roundtrip',
      realmId: 'seed_23',
      seed: 23,
      createdAtMs: now,
    });

    const applyIran = await brainIran.applySignedDirectiveAsync(
      signedIran,
      now + 1000,
      keys.publicKeyBase64,
      { allowLocalGm: false },
    );
    expect(applyIran.ok).toBe(true);
    expect(applyIran.appliedType).toBe('SHIFT_EVOLUTION_RATE');
    expect(brainIran.getDevInspectorSnapshot().evolutionRate).toBe(1.5);

    // B) Global wildcard directive (`*`) applied cleanly to another realm (`seed_77`)
    const draftGlobal = translatePersianDirective(
      'توقف اضطراری هوش مصنوعی در همه سیاره‌ها تا ۴۸ ساعت',
      { nowMs: now },
    );
    expect(draftGlobal.ok).toBe(true);
    if (!draftGlobal.ok) throw new Error('Expected valid global translation');

    const sigGlobal = await signDirectiveEd25519(draftGlobal.directive, keys.privateKeyBase64);
    const signedGlobal: AiDirective = { ...draftGlobal.directive, signature: sigGlobal };

    const brainOther = new TakvinGenesisAI({
      saveId: 'studio_roundtrip',
      realmId: 'seed_77',
      seed: 77,
      createdAtMs: now,
    });
    const applyGlobal = await brainOther.applySignedDirectiveAsync(
      signedGlobal,
      now + 1000,
      keys.publicKeyBase64,
      { allowLocalGm: false },
    );
    expect(applyGlobal.ok).toBe(true);
    expect(brainOther.isKillSwitchActive()).toBe(true);
  });

  it('4. rejects a signed Persian directive if tampered after signing and leaves AI state untouched', async () => {
    const keys = await generateEd25519KeyPair();
    const now = 1_700_000_000_000;

    const draft = translatePersianDirective(
      'نرخ تکامل روی ۲.۴ در ایران‌شهر تا ۲۴ ساعت',
      { nowMs: now },
    );
    expect(draft.ok).toBe(true);
    if (!draft.ok) throw new Error('Expected valid translation');

    const sig = await signDirectiveEd25519(draft.directive, keys.privateKeyBase64);
    const tampered: AiDirective = {
      ...draft.directive,
      value: 2.5,
      payload: { evolutionRate: 2.5 },
      signature: sig,
    };

    const brain = new TakvinGenesisAI({
      saveId: 'tamper_test',
      realmId: 'seed_23',
      seed: 23,
      createdAtMs: now,
    });
    const res = await brain.applySignedDirectiveAsync(
      tampered,
      now + 500,
      keys.publicKeyBase64,
      { allowLocalGm: false },
    );

    expect(res.ok).toBe(false);
    expect(res.reason).toBe('INVALID_SIGNATURE');
    expect(brain.getDevInspectorSnapshot().evolutionRate).toBe(1.0);
  });

  it('5. ensures signer CLI Dry-Run, --keygen (0o600), and --sign JSON/logs NEVER expose the private key', async () => {
    const tmp = createTempDir();
    const now = 1_700_000_000_000;

    // 1. Keygen
    const keygenRes = await runDirectiveSignerCli(['--keygen', '--out-dir', tmp], { cwd: tmp });
    expect(keygenRes.exitCode).toBe(0);
    expect(keygenRes.publicKeyBase64).toBeTruthy();
    expect(keygenRes.privateKeyPath).toBeTruthy();
    expect(keygenRes.publicKeyPath).toBeTruthy();

    const privKeyContent = fs.readFileSync(keygenRes.privateKeyPath!, 'utf8').trim();
    const pubKeyContent = fs.readFileSync(keygenRes.publicKeyPath!, 'utf8').trim();
    expect(privKeyContent.length).toBeGreaterThan(20);
    expect(pubKeyContent).toBe(keygenRes.publicKeyBase64);

    // Verify private key is NEVER in stdout/stderr
    expect(keygenRes.stdout).not.toContain(privKeyContent);
    expect(keygenRes.stderr).not.toContain(privKeyContent);
    expect(keygenRes.stdout).toContain(pubKeyContent);

    // Check 0o600 permissions on POSIX
    if (process.platform !== 'win32') {
      const mode = fs.statSync(keygenRes.privateKeyPath!).mode & 0o777;
      expect(mode).toBe(0o600);
    }

    // 2. Dry-Run (default without --sign)
    const dryRes = await runDirectiveSignerCli(
      ['--text', 'توقف تکامل در ایران‌شهر تا ۲۴ ساعت', '--now-ms', String(now)],
      { cwd: tmp, env: {} },
    );
    expect(dryRes.exitCode).toBe(0);
    expect(dryRes.mode).toBe('dry-run');
    expect(dryRes.signedDirective).toBeUndefined();
    expect(dryRes.stdout).toContain('PAUSE_EVOLUTION');
    expect(dryRes.stdout).toContain('seed_23');
    expect(dryRes.stdout).not.toContain(privKeyContent);

    // 3. --sign via --key-file and --out
    const outJsonPath = path.join(tmp, 'signed-directive.json');
    const signRes = await runDirectiveSignerCli(
      [
        '--sign',
        '--key-file',
        keygenRes.privateKeyPath!,
        '--out',
        outJsonPath,
        '--now-ms',
        String(now),
        '--text',
        'سوگیری هوش مصنوعی را روی عرفان ۰.۷ در ایران‌شهر تنظیم کن',
      ],
      { cwd: tmp, env: {} },
    );
    expect(signRes.exitCode).toBe(0);
    expect(signRes.mode).toBe('sign');
    expect(signRes.signedDirective).toBeDefined();
    expect(signRes.stdout).not.toContain(privKeyContent);
    expect(signRes.stderr).not.toContain(privKeyContent);

    const writtenJson = fs.readFileSync(outJsonPath, 'utf8');
    expect(writtenJson).not.toContain(privKeyContent);

    // Verify the CLI output actually passes TakvinGenesisAI
    const brain = new TakvinGenesisAI({
      saveId: 'cli_verify',
      realmId: 'seed_23',
      seed: 23,
      createdAtMs: now,
    });
    const applyRes = await brain.applySignedDirectiveAsync(
      signRes.signedDirective!,
      now + 100,
      pubKeyContent,
      { allowLocalGm: false },
    );
    expect(applyRes.ok).toBe(true);
    expect(brain.getDevInspectorSnapshot().biasVector).toEqual([0, 0, 0.7, 0]);
  });

  it('6. runs Fun-Eval Lab (1,000 ticks) with passed=true, 0 soft-locks, and 100% deterministic repeatability for the same seed', () => {
    const reportA = runFunEvalSuite({ totalTicks: 1000, seed: 0x55aa1234 });
    const reportB = runFunEvalSuite({ totalTicks: 1000, seed: 0x55aa1234 });

    expect(reportA.totalTicksExecuted).toBe(1000);
    expect(reportA.planets).toHaveLength(3);
    expect(reportA.planets.some((p) => p.planetId === 'seed_23' && p.category === 'iran_shahr')).toBe(true);
    expect(reportA.planets.some((p) => p.category === 'high_gravity')).toBe(true);
    expect(reportA.planets.some((p) => p.category === 'volcanic_magma')).toBe(true);
    expect(reportA.scenarios).toHaveLength(15); // 5 bots x 3 planets

    expect(reportA.passed).toBe(true);
    expect(reportA.gates.softLockViolations).toBe(0);
    expect(reportA.gates.minDiversityScore).toBeGreaterThanOrEqual(0.15);
    expect(reportA.gates.maxCrisesIn24h).toBeLessThanOrEqual(4);
    expect(reportA.gates.climateStabilityOk).toBe(true);
    expect(reportA.gates.avgTickMs).toBeLessThan(16.6);

    // 100% deterministic repeatability
    expect(reportA.deterministicDigest).toBe(reportB.deterministicDigest);
    expect(reportA.gates.softLockViolations).toBe(reportB.gates.softLockViolations);
    expect(reportA.gates.minDiversityScore).toBe(reportB.gates.minDiversityScore);
    expect(reportA.gates.maxCrisesIn24h).toBe(reportB.gates.maxCrisesIn24h);
    expect(reportA.gates.climateStabilityOk).toBe(reportB.gates.climateStabilityOk);
    expect(reportA.scenarios).toEqual(reportB.scenarios);

    const table = formatFunEvalSummaryTable(reportA);
    expect(table).toContain('OVERALL GATE RESULT: PASSED');
  });

  it('7. clamps out-of-range Persian numeric inputs safely and supports OptionalLlmTranslatorHook fallback', async () => {
    const now = 1_700_000_000_000;

    const extremeRate = translatePersianDirective('نرخ تکامل روی ۹۹ در ایران‌شهر', { nowMs: now });
    expect(extremeRate.ok).toBe(true);
    if (extremeRate.ok) {
      expect(extremeRate.directive.payload.evolutionRate).toBe(3);
    }

    const extremeBias = translatePersianDirective('سوگیری هوش مصنوعی روی علم ۹.۵ و جادو -۴.۲', {
      nowMs: now,
    });
    expect(extremeBias.ok).toBe(true);
    if (extremeBias.ok) {
      expect(extremeBias.directive.payload.biasVector).toEqual([1, 0, 0, -1]);
    }

    let hookCallCount = 0;
    const mockHook: OptionalLlmTranslatorHook = {
      name: 'test_hook',
      async translate(_text, ctx) {
        hookCallCount += 1;
        return {
          ok: true,
          normalizedText: 'hooked',
          summaryFa: 'حالت آزمایشی هوک',
          directive: {
            directiveId: 'hook_dir_1',
            type: 'PAUSE_EVOLUTION',
            issuedAtMs: ctx.nowMs,
            expiresAtMs: ctx.nowMs + 3_600_000,
            targetRealmId: ctx.defaultRealmId,
            source: 'remote_signed',
            payload: { paused: true },
            value: true,
          },
        };
      },
    };

    // Offline success MUST NOT invoke hook
    const offlineFirst = await translatePersianDirectiveWithOptionalHook(
      'توقف تکامل در ایران‌شهر',
      { nowMs: now },
      mockHook,
    );
    expect(offlineFirst.ok).toBe(true);
    expect(hookCallCount).toBe(0);

    // Unrecognized command delegates to optional hook
    const hookFallback = await translatePersianDirectiveWithOptionalHook(
      'فرمان نامشخص برای هوک آزمایشی',
      { nowMs: now, defaultRealmId: 'seed_23' },
      mockHook,
    );
    expect(hookFallback.ok).toBe(true);
    expect(hookCallCount).toBe(1);
  });

  it('8. enforces strict security isolation: no non-test file in src/ imports scripts/takvinAiStudio or references TAKVIN_AI_PRIVATE_KEY', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const offendingFiles: string[] = [];

    function walk(dir: string): void {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === '__tests__') continue;
          walk(full);
        } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) {
          const content = fs.readFileSync(full, 'utf8');
          if (
            content.includes('takvinAiStudio') ||
            content.includes('TAKVIN_AI_PRIVATE_KEY')
          ) {
            offendingFiles.push(full);
          }
        }
      }
    }

    walk(srcRoot);
    expect(offendingFiles).toEqual([]);
  });
});
