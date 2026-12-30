/**
 * TakvinGenesisAI Studio Tooling — LiveOps Ed25519 Directive Signer & Keygen CLI (Pack 4-C)
 *
 * Isolated studio administration tool (NEVER imported by src/ runtime).
 * - Default mode: safe Dry-Run preview (translates Persian -> draft without signing).
 * - `--sign`: reads PKCS#8 private key ONLY from `TAKVIN_AI_PRIVATE_KEY` env var or `--key-file <path>`,
 *   signs with `signDirectiveEd25519`, outputs final `AiDirective` JSON (or writes `--out <path>`).
 * - `--keygen --out-dir <dir>`: generates Ed25519 key pair, saves private key with `0o600` mode,
 *   and prints ONLY the Public Key in terminal.
 * - Security guarantee: NEVER logs, prints, or embeds the Ed25519 private key anywhere.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  generateEd25519KeyPair,
  signDirectiveEd25519,
} from '../../src/utils/takvinAi/ed25519DirectiveCrypto';
import type { AiDirective } from '../../src/utils/takvinAi/types';
import {
  translatePersianDirective,
  type PersianTranslationResult,
} from './persianDirectiveTranslator';

export const DEFAULT_KEY_OUT_DIR = '.takvin-ai-keys' as const;
export const PRIVATE_KEY_FILENAME = 'takvin-ai-studio.ed25519.key' as const;
export const PUBLIC_KEY_FILENAME = 'takvin-ai-studio.ed25519.pub' as const;

export interface ParsedSignerCliArgs {
  readonly mode: 'dry-run' | 'sign' | 'keygen';
  readonly text: string;
  readonly keyFile: string | null;
  readonly outFile: string | null;
  readonly outDir: string;
  readonly nowMs?: number;
}

export interface SignerCliRunResult {
  readonly exitCode: number;
  readonly mode: 'dry-run' | 'sign' | 'keygen';
  readonly stdout: string;
  readonly stderr: string;
  readonly signedDirective?: AiDirective;
  readonly publicKeyBase64?: string;
  readonly privateKeyPath?: string;
  readonly publicKeyPath?: string;
}

export interface SignerCliDependencies {
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly nowMs?: number;
  readonly cwd?: string;
}

export function redactPrivateKeyMaterial(text: string, secretKey?: string): string {
  if (!secretKey || secretKey.trim().length === 0) return text;
  return text.split(secretKey.trim()).join('[REDACTED_PRIVATE_KEY]');
}

export function parseDirectiveSignerArgs(argv: readonly string[]): ParsedSignerCliArgs {
  let sign = false;
  let keygen = false;
  let text = '';
  let keyFile: string | null = null;
  let outFile: string | null = null;
  let outDir: string = DEFAULT_KEY_OUT_DIR;
  let nowMs: number | undefined;
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--sign') {
      sign = true;
    } else if (arg === '--keygen') {
      keygen = true;
    } else if (arg === '--text' && i + 1 < argv.length) {
      text = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--text=')) {
      text = arg.slice('--text='.length);
    } else if (arg === '--key-file' && i + 1 < argv.length) {
      keyFile = argv[i + 1]?.trim() || null;
      i += 1;
    } else if (arg.startsWith('--key-file=')) {
      keyFile = arg.slice('--key-file='.length).trim() || null;
    } else if (arg === '--out' && i + 1 < argv.length) {
      outFile = argv[i + 1]?.trim() || null;
      i += 1;
    } else if (arg.startsWith('--out=')) {
      outFile = arg.slice('--out='.length).trim() || null;
    } else if (arg === '--out-dir' && i + 1 < argv.length) {
      outDir = argv[i + 1]?.trim() || DEFAULT_KEY_OUT_DIR;
      i += 1;
    } else if (arg.startsWith('--out-dir=')) {
      outDir = arg.slice('--out-dir='.length).trim() || DEFAULT_KEY_OUT_DIR;
    } else if (arg === '--now-ms' && i + 1 < argv.length) {
      const parsed = Number(argv[i + 1]);
      if (Number.isFinite(parsed) && parsed >= 0) {
        nowMs = Math.floor(parsed);
      }
      i += 1;
    } else if (!arg.startsWith('--')) {
      positional.push(arg);
    }
  }

  const finalText = text.trim().length > 0 ? text.trim() : positional.join(' ').trim();
  const mode: ParsedSignerCliArgs['mode'] = keygen ? 'keygen' : sign ? 'sign' : 'dry-run';

  return {
    mode,
    text: finalText,
    keyFile,
    outFile,
    outDir,
    nowMs,
  };
}

export function resolvePrivateKeyFromEnvOrFile(
  keyFile: string | null,
  env: Readonly<Record<string, string | undefined>>,
  cwd: string,
): { readonly ok: true; readonly privateKeyBase64: string } | { readonly ok: false; readonly error: string } {
  if (keyFile) {
    const resolved = path.resolve(cwd, keyFile);
    if (!fs.existsSync(resolved)) {
      return {
        ok: false,
        error: `فایل کلید خصوصی در مسیر مشخص‌شده یافت نشد: ${resolved}`,
      };
    }
    const content = fs.readFileSync(resolved, 'utf8').trim();
    if (content.length === 0) {
      return {
        ok: false,
        error: 'فایل کلید خصوصی خالی است.',
      };
    }
    return { ok: true, privateKeyBase64: content };
  }

  const envKey = env.TAKVIN_AI_PRIVATE_KEY?.trim();
  if (envKey && envKey.length > 0) {
    return { ok: true, privateKeyBase64: envKey };
  }

  return {
    ok: false,
    error:
      'کلید خصوصی یافت نشد. برای امضا باید متغیر محیطی TAKVIN_AI_PRIVATE_KEY یا پرچم --key-file <path> تنظیم شود.',
  };
}

export function formatDryRunPreview(
  translation: Extract<PersianTranslationResult, { readonly ok: true }>,
): string {
  const d = translation.directive;
  const lines = [
    '=== Takvin Studio Directive Dry-Run Preview (بدون امضا) ===',
    `  summary       : ${translation.summaryFa}`,
    `  directiveId   : ${d.directiveId}`,
    `  type          : ${d.type}`,
    `  targetRealmId : ${d.targetRealmId ?? '*'}`,
    `  value         : ${JSON.stringify(d.value)}`,
    `  payload       : ${JSON.stringify(d.payload)}`,
    `  issuedAtMs    : ${d.issuedAtMs}`,
    `  expiresAtMs   : ${d.expiresAtMs}`,
    '  status        : DRY_RUN_ONLY (برای امضای واقعی پرچم --sign را اضافه کنید)',
  ];
  return lines.join('\n');
}

export async function runDirectiveSignerCli(
  argv: readonly string[],
  deps?: SignerCliDependencies,
): Promise<SignerCliRunResult> {
  const args = parseDirectiveSignerArgs(argv);
  const env = deps?.env ?? process.env;
  const cwd = deps?.cwd ?? process.cwd();

  if (args.mode === 'keygen') {
    const pair = await generateEd25519KeyPair();
    const outDirAbs = path.resolve(cwd, args.outDir);
    fs.mkdirSync(outDirAbs, { recursive: true });

    const privPath = path.join(outDirAbs, PRIVATE_KEY_FILENAME);
    const pubPath = path.join(outDirAbs, PUBLIC_KEY_FILENAME);

    fs.writeFileSync(privPath, `${pair.privateKeyBase64}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    });
    fs.chmodSync(privPath, 0o600);

    fs.writeFileSync(pubPath, `${pair.publicKeyBase64}\n`, {
      encoding: 'utf8',
      mode: 0o644,
    });

    const stdoutLines = [
      '=== Takvin Ed25519 Key Pair Generated ===',
      `  Private Key Saved (mode 0600, NOT printed): ${privPath}`,
      `  Public Key Saved                          : ${pubPath}`,
      `  Public Key (Base64 SPKI for Client Config): ${pair.publicKeyBase64}`,
    ];

    const safeStdout = redactPrivateKeyMaterial(stdoutLines.join('\n'), pair.privateKeyBase64);
    return {
      exitCode: 0,
      mode: 'keygen',
      stdout: safeStdout,
      stderr: '',
      publicKeyBase64: pair.publicKeyBase64,
      privateKeyPath: privPath,
      publicKeyPath: pubPath,
    };
  }

  const nowMs = args.nowMs ?? deps?.nowMs;
  const translation = translatePersianDirective(args.text, { nowMs });

  if (!translation.ok) {
    const errLines = [
      `خطا در ترجمه فرمان (${translation.reasonCode}): ${translation.reason}`,
      'نمونه فرمان‌های معتبر:',
      ...translation.suggestions.map((s) => `  - ${s}`),
    ];
    return {
      exitCode: 1,
      mode: args.mode,
      stdout: '',
      stderr: errLines.join('\n'),
    };
  }

  if (args.mode === 'dry-run') {
    return {
      exitCode: 0,
      mode: 'dry-run',
      stdout: formatDryRunPreview(translation),
      stderr: '',
    };
  }

  // `--sign` mode
  const keyRes = resolvePrivateKeyFromEnvOrFile(args.keyFile, env, cwd);
  if (!keyRes.ok) {
    return {
      exitCode: 1,
      mode: 'sign',
      stdout: '',
      stderr: keyRes.error,
    };
  }

  let signature: string;
  try {
    signature = await signDirectiveEd25519(translation.directive, keyRes.privateKeyBase64);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Ed25519 signing failed';
    return {
      exitCode: 1,
      mode: 'sign',
      stdout: '',
      stderr: redactPrivateKeyMaterial(`خطا در امضای Ed25519: ${rawMsg}`, keyRes.privateKeyBase64),
    };
  }

  const signedDirective: AiDirective = {
    ...translation.directive,
    signature,
  };

  const jsonOutput = redactPrivateKeyMaterial(
    `${JSON.stringify(signedDirective, null, 2)}\n`,
    keyRes.privateKeyBase64,
  );

  if (args.outFile) {
    const outPath = path.resolve(cwd, args.outFile);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, jsonOutput, 'utf8');
  }

  return {
    exitCode: 0,
    mode: 'sign',
    stdout: jsonOutput.trimEnd(),
    stderr: '',
    signedDirective,
  };
}

function isCliEntrypoint(): boolean {
  if (typeof process === 'undefined' || !Array.isArray(process.argv)) return false;
  const entry = process.argv[1] ?? '';
  return entry.replace(/\\/g, '/').endsWith('directiveSignerCli.ts');
}

if (isCliEntrypoint()) {
  runDirectiveSignerCli(process.argv.slice(2))
    .then((res) => {
      if (res.stdout) console.log(res.stdout);
      if (res.stderr) console.error(res.stderr);
      if (res.exitCode !== 0) {
        process.exitCode = res.exitCode;
      }
    })
    .catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`خطای غیرمنتظره در ابزار امضا: ${msg}`);
      process.exitCode = 1;
    });
}
