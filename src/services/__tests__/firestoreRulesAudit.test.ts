import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CURRENT_GAME_SAVE_SCHEMA_VERSION,
  MAX_SUPPORTED_SCHEMA_VERSION,
} from '../saveMigration';

const CURRENT_FILE_PATH = fileURLToPath(import.meta.url);
const PROJECT_ROOT = path.resolve(path.dirname(CURRENT_FILE_PATH), '../../..');
const FIRESTORE_RULES_PATH = path.join(PROJECT_ROOT, 'firestore.rules');
const SRC_DIR = path.join(PROJECT_ROOT, 'src');
const COMPONENTS_DIR = path.join(SRC_DIR, 'components');

function collectFilesRecursively(dirPath: string): string[] {
  const entries = readdirSync(dirPath, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFilesRecursively(fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }

  return files;
}

describe('Firestore security rules and codebase safety audit', () => {
  const rulesContent = readFileSync(FIRESTORE_RULES_PATH, 'utf8');

  it('preserves global default-deny and strict ownership rules for gameSaves/{saveId}', () => {
    expect(rulesContent).toContain("rules_version = '2';");
    expect(rulesContent).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);

    // Deterministic saveId ownership helper
    expect(rulesContent).toMatch(
      /function isOwnerBySaveId\(saveId\)\s*\{\s*return isSignedIn\(\) && saveId == 'save_' \+ request\.auth\.uid;/,
    );

    // gameSaves/{saveId} block with ownership checks across CRUD operations
    const gameSavesStart = rulesContent.indexOf('match /gameSaves/{saveId}');
    const couponsStart = rulesContent.indexOf('match /coupons/{couponId}');
    expect(gameSavesStart).toBeGreaterThan(-1);
    expect(couponsStart).toBeGreaterThan(gameSavesStart);

    const gameSavesSection = rulesContent.slice(gameSavesStart, couponsStart);
    expect(gameSavesSection).toMatch(/allow get:[\s\S]*isOwnerBySaveId\(saveId\)/);
    expect(gameSavesSection).toMatch(/allow list:[\s\S]*isOwnerBySaveId\(saveId\)/);
    expect(gameSavesSection).toMatch(
      /allow create:[\s\S]*isOwnerBySaveId\(saveId\)[\s\S]*incoming\(\)\.ownerId == request\.auth\.uid/,
    );
    expect(gameSavesSection).toMatch(
      /allow update:[\s\S]*isOwnerBySaveId\(saveId\)[\s\S]*existing\(\)\.ownerId == request\.auth\.uid[\s\S]*incoming\(\)\.ownerId == existing\(\)\.ownerId/,
    );
    expect(gameSavesSection).toMatch(
      /allow delete:[\s\S]*isOwnerBySaveId\(saveId\)[\s\S]*existing\(\)\.ownerId == request\.auth\.uid/,
    );
  });

  it('preserves monotonic saveRevision guard on gameSaves/{saveId} updates', () => {
    expect(rulesContent).toMatch(
      /\(!\('saveRevision' in data\) \|\| \(data\.saveRevision is int && data\.saveRevision >= 0\)\)/,
    );
    expect(rulesContent).toMatch(
      /\(!\('saveRevision' in existing\(\)\) \|\| !\('saveRevision' in incoming\(\)\) \|\| incoming\(\)\.saveRevision >= existing\(\)\.saveRevision\)/,
    );
  });

  it('preserves publicPlanets/{userId} collection rules and owner write restrictions', () => {
    expect(rulesContent).toMatch(/function isValidPublicPlanet\(userId\)/);
    expect(rulesContent).toMatch(
      /match \/publicPlanets\/\{userId\}\s*\{[\s\S]*allow read: if isSignedIn\(\);[\s\S]*allow create, update: if isSignedIn\(\)[\s\S]*request\.auth\.uid == userId[\s\S]*isValidPublicPlanet\(userId\);[\s\S]*allow delete: if isSignedIn\(\)[\s\S]*request\.auth\.uid == userId;/,
    );
  });

  it('preserves deterministic GAME-PRIZE-50- coupon ID restriction and immutability', () => {
    const couponsStart = rulesContent.indexOf('match /coupons/{couponId}');
    expect(couponsStart).toBeGreaterThan(-1);
    const couponsSection = rulesContent.slice(couponsStart);

    expect(couponsSection).toContain("couponId == 'GAME-PRIZE-50-' + request.auth.uid");
    expect(couponsSection).toMatch(
      /allow create: if isSignedIn\(\)\s*&& couponId == 'GAME-PRIZE-50-' \+ request\.auth\.uid\s*&& isValidCoupon\(couponId\);/,
    );
    expect(couponsSection).toMatch(/allow update, delete: if false;/);
  });

  it('preserves numeric ceiling of 1000000000000 on power fields', () => {
    expect(rulesContent).toContain('data.totalPower <= 1000000000000');
    expect(rulesContent).toContain('data.power <= 1000000000000');
    expect(rulesContent).toContain('data.heroesPower <= 1000000000000');
  });

  it('keeps schemaVersion: 2 compatible with schemaVersion <= 1000 in firestore.rules', () => {
    const schemaMatch = rulesContent.match(
      /data\.schemaVersion is int && data\.schemaVersion >= (\d+) && data\.schemaVersion <= (\d+)/,
    );
    expect(schemaMatch).not.toBeNull();

    const rulesMinSchemaVersion = Number(schemaMatch![1]);
    const rulesMaxSchemaVersion = Number(schemaMatch![2]);

    expect(rulesMinSchemaVersion).toBe(1);
    expect(rulesMaxSchemaVersion).toBe(1000);
    expect(CURRENT_GAME_SAVE_SCHEMA_VERSION).toBe(2);
    expect(CURRENT_GAME_SAVE_SCHEMA_VERSION).toBeGreaterThanOrEqual(rulesMinSchemaVersion);
    expect(CURRENT_GAME_SAVE_SCHEMA_VERSION).toBeLessThanOrEqual(rulesMaxSchemaVersion);
    expect(MAX_SUPPORTED_SCHEMA_VERSION).toBe(rulesMaxSchemaVersion);
  });

  it('ensures removed unsafe symbol plunderRealPlayerPlanet does not exist anywhere in src/', () => {
    const forbiddenSymbol = ['plunder', 'RealPlayerPlanet'].join('');
    const allSrcFiles = collectFilesRecursively(SRC_DIR).filter(
      (filePath) => path.resolve(filePath) !== path.resolve(CURRENT_FILE_PATH),
    );
    expect(allSrcFiles.length).toBeGreaterThan(0);

    const offendingFiles: string[] = [];
    for (const filePath of allSrcFiles) {
      const content = readFileSync(filePath, 'utf8');
      if (content.includes(forbiddenSymbol)) {
        offendingFiles.push(path.relative(PROJECT_ROOT, filePath));
      }
    }

    expect(offendingFiles).toEqual([]);
  });

  it('ensures no direct firebase/firestore imports exist inside src/components/', () => {
    const componentFiles = collectFilesRecursively(COMPONENTS_DIR);
    expect(componentFiles.length).toBeGreaterThan(0);

    const directFirestoreImportPattern =
      /(?:from\s+['"]firebase\/firestore(?:\/[^'"]*)?['"]|import\s*\(\s*['"]firebase\/firestore(?:\/[^'"]*)?['"]\s*\)|import\s+['"]firebase\/firestore(?:\/[^'"]*)?['"])/;

    const offendingFiles: string[] = [];
    for (const filePath of componentFiles) {
      const content = readFileSync(filePath, 'utf8');
      if (directFirestoreImportPattern.test(content)) {
        offendingFiles.push(path.relative(PROJECT_ROOT, filePath));
      }
    }

    expect(offendingFiles).toEqual([]);
  });
});
