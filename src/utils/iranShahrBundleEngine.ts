/**
 * @file iranShahrBundleEngine.ts
 * @description Save-scoped migration, aggregation, sanitization, cleanup, and cloud-backup
 * hydration for all Iran-Shahr persisted states (schemaVersion: 2 backward-compatible).
 * Zero side effects on import, SSR-safe, and finite-clamped.
 */

import {
  IRANSHAHR_SAVE_STORAGE_KEY,
  IRANSHAHR_STATE_CHANGE_EVENT,
  deserializeIranShahrSave,
  getActiveIranShahrSaveId,
  getIranShahrSaveStorageKey,
  loadIranShahrSaveFromStorage,
  persistIranShahrSaveToStorage,
  sanitizeIranShahrSaveId,
  serializeIranShahrSave,
  type IranShahrSaveData,
} from './iranShahrSaveEngine';
import {
  SHUSHTAR_SLUICE_STORAGE_KEY,
  getShushtarStorageKey,
  loadShushtarOperationalState,
  sanitizeShushtarOperationalState,
  saveShushtarOperationalState,
  type ShushtarOperationalState,
} from './iranShahrShushtarEngine';
import {
  QANAT_STORAGE_KEY,
  getQanatStorageKey,
  loadQanatOperationalState,
  sanitizeQanatOperationalState,
  saveQanatOperationalState,
  type QanatOperationalState,
} from './iranShahrQanatEngine';
import {
  PASARGADAE_STORAGE_KEY,
  getPasargadaeStorageKey,
  loadPasargadaeOperationalState,
  sanitizePasargadaeOperationalState,
  savePasargadaeOperationalState,
  type PasargadaeOperationalState,
} from './iranShahrPasargadaeEngine';
import {
  WINDCATCHERS_STORAGE_KEY,
  getWindcatchersStorageKey,
  loadWindcatchersOperationalState,
  sanitizeWindcatchersOperationalState,
  saveWindcatchersOperationalState,
  type WindcatchersOperationalState,
} from './iranShahrWindcatchersEngine';
import {
  ICEHOUSE_STORAGE_KEY,
  getIcehouseStorageKey,
  loadIcehouseOperationalState,
  sanitizeIcehouseOperationalState,
  saveIcehouseOperationalState,
  type IcehouseOperationalState,
} from './iranShahrIcehouseEngine';
import {
  MARAGHEH_STORAGE_KEY,
  getMaraghehStorageKey,
  loadMaraghehOperationalState,
  sanitizeMaraghehOperationalState,
  saveMaraghehOperationalState,
  type MaraghehOperationalState,
} from './iranShahrMaraghehEngine';
import {
  GUNDISHAPUR_STORAGE_KEY,
  getGundishapurStorageKey,
  loadGundishapurOperationalState,
  sanitizeGundishapurOperationalState,
  saveGundishapurOperationalState,
  type GundishapurOperationalState,
} from './iranShahrGundishapurEngine';
import {
  PERSEPOLIS_STORAGE_KEY,
  getPersepolisStorageKey,
  loadPersepolisOperationalState,
  sanitizePersepolisOperationalState,
  savePersepolisOperationalState,
  type PersepolisOperationalState,
} from './iranShahrPersepolisEngine';
import {
  CHOGHA_ZANBIL_STORAGE_KEY,
  getChoghaZanbilStorageKey,
  loadChoghaZanbilOperationalState,
  sanitizeChoghaZanbilOperationalState,
  saveChoghaZanbilOperationalState,
  type ChoghaZanbilOperationalState,
} from './iranShahrChoghaZanbilEngine';
import {
  ARG_BAM_STORAGE_KEY,
  getArgBamStorageKey,
  loadArgBamOperationalState,
  sanitizeArgBamOperationalState,
  saveArgBamOperationalState,
  type ArgBamOperationalState,
} from './iranShahrArgBamEngine';
import {
  ALAMUT_STORAGE_KEY,
  getAlamutStorageKey,
  loadAlamutOperationalState,
  sanitizeAlamutOperationalState,
  saveAlamutOperationalState,
  type AlamutOperationalState,
} from './iranShahrAlamutEngine';
import {
  BAZAAR_TIMCHEH_STORAGE_KEY,
  getBazaarTimchehStorageKey,
  loadBazaarTimchehOperationalState,
  sanitizeBazaarTimchehOperationalState,
  saveBazaarTimchehOperationalState,
  type BazaarTimchehOperationalState,
} from './iranShahrBazaarTimchehEngine';
import {
  CARAVANSERAI_STORAGE_KEY,
  getCaravanseraiStorageKey,
  loadCaravanseraiOperationalState,
  sanitizeCaravanseraiOperationalState,
  saveCaravanseraiOperationalState,
  type CaravanseraiOperationalState,
} from './iranShahrCaravanseraiEngine';
import {
  KHAJU_BRIDGE_STORAGE_KEY,
  getKhajuBridgeStorageKey,
  loadKhajuBridgeOperationalState,
  sanitizeKhajuBridgeOperationalState,
  saveKhajuBridgeOperationalState,
  type KhajuBridgeOperationalState,
} from './iranShahrKhajuBridgeEngine';
import {
  ADUR_GUSHNASP_STORAGE_KEY,
  getAdurGushnaspStorageKey,
  loadAdurGushnaspOperationalState,
  sanitizeAdurGushnaspOperationalState,
  saveAdurGushnaspOperationalState,
  type AdurGushnaspOperationalState,
} from './iranShahrAdurGushnaspEngine';
import {
  CTESIPHON_ARCH_STORAGE_KEY,
  getCtesiphonArchStorageKey,
  loadCtesiphonOperationalState,
  sanitizeCtesiphonOperationalState,
  saveCtesiphonOperationalState,
  type CtesiphonArchOperationalState,
} from './iranShahrCtesiphonEngine';
import {
  BISTOON_STORAGE_KEY,
  getBistoonStorageKey,
  loadBistoonOperationalState,
  sanitizeBistoonOperationalState,
  saveBistoonOperationalState,
  type BistoonOperationalState,
} from './iranShahrBistoonEngine';
import {
  SOLTANIYEH_DOME_STORAGE_KEY,
  getSoltaniyehStorageKey,
  loadSoltaniyehOperationalState,
  sanitizeSoltaniyehOperationalState,
  saveSoltaniyehOperationalState,
  type SoltaniyehOperationalState,
} from './iranShahrSoltaniyehEngine';
import {
  HISTORIC_WATCHTOWERS_STORAGE_KEY,
  getHistoricWatchtowersStorageKey,
  loadHistoricWatchtowersOperationalState,
  sanitizeHistoricWatchtowersOperationalState,
  saveHistoricWatchtowersOperationalState,
  type HistoricWatchtowersOperationalState,
} from './iranShahrHistoricWatchtowersEngine';
import {
  ANCESTRAL_MAUSOLEUM_STORAGE_KEY,
  getAncestralMausoleumStorageKey,
  loadAncestralMausoleumOperationalState,
  sanitizeAncestralMausoleumOperationalState,
  saveAncestralMausoleumOperationalState,
  type AncestralMausoleumOperationalState,
} from './iranShahrAncestralMausoleumEngine';
import {
  LITERARY_OPERATIONAL_STORAGE_KEY,
  getLiteraryOperationalStorageKey,
  loadLiteraryOperationalState,
  sanitizeLiteraryOperationalState,
  saveLiteraryOperationalState,
  type LiteraryOperationalState,
} from './iranShahrLiteraryEngine';
import {
  IRANSHAHR_PROLOGUE_STORAGE_KEY,
  getIranShahrPrologueStorageKey,
  loadIranShahrPrologueState,
  sanitizeIranShahrPrologueState,
  saveIranShahrPrologueState,
  type IranShahrPrologueState,
} from './iranShahrPrologueEngine';
import {
  MYTHIC_HEROES_STORAGE_KEY,
  getMythicHeroesStorageKey,
  loadMythicHeroesState,
  sanitizeMythicHeroesState,
  saveMythicHeroesState,
  type MythicHeroesOperationalState,
} from './iranShahrMythicHeroesEngine';

export interface IranShahrGameSaveBundle {
  save: IranShahrSaveData;
  shushtar?: ShushtarOperationalState;
  qanat?: QanatOperationalState;
  pasargadae?: PasargadaeOperationalState;
  windcatchers?: WindcatchersOperationalState;
  icehouse?: IcehouseOperationalState;
  maragheh?: MaraghehOperationalState;
  gundishapur?: GundishapurOperationalState;
  persepolis?: PersepolisOperationalState;
  choghaZanbil?: ChoghaZanbilOperationalState;
  argBam?: ArgBamOperationalState;
  alamut?: AlamutOperationalState;
  bazaarTimcheh?: BazaarTimchehOperationalState;
  caravanserai?: CaravanseraiOperationalState;
  khajuBridge?: KhajuBridgeOperationalState;
  adurGushnasp?: AdurGushnaspOperationalState;
  ctesiphonArch?: CtesiphonArchOperationalState;
  bistoonInscription?: BistoonOperationalState;
  soltaniyehDome?: SoltaniyehOperationalState;
  historicWatchtowers?: HistoricWatchtowersOperationalState;
  ancestralMausoleum?: AncestralMausoleumOperationalState;
  literary?: LiteraryOperationalState;
  prologue?: IranShahrPrologueState;
  mythicHeroes?: MythicHeroesOperationalState;
}

export const IRANSHAHR_ALL_BASE_STORAGE_KEYS: readonly string[] = [
  IRANSHAHR_SAVE_STORAGE_KEY,
  SHUSHTAR_SLUICE_STORAGE_KEY,
  QANAT_STORAGE_KEY,
  PASARGADAE_STORAGE_KEY,
  WINDCATCHERS_STORAGE_KEY,
  ICEHOUSE_STORAGE_KEY,
  MARAGHEH_STORAGE_KEY,
  GUNDISHAPUR_STORAGE_KEY,
  PERSEPOLIS_STORAGE_KEY,
  CHOGHA_ZANBIL_STORAGE_KEY,
  ARG_BAM_STORAGE_KEY,
  ALAMUT_STORAGE_KEY,
  BAZAAR_TIMCHEH_STORAGE_KEY,
  CARAVANSERAI_STORAGE_KEY,
  KHAJU_BRIDGE_STORAGE_KEY,
  ADUR_GUSHNASP_STORAGE_KEY,
  CTESIPHON_ARCH_STORAGE_KEY,
  BISTOON_STORAGE_KEY,
  SOLTANIYEH_DOME_STORAGE_KEY,
  HISTORIC_WATCHTOWERS_STORAGE_KEY,
  ANCESTRAL_MAUSOLEUM_STORAGE_KEY,
  LITERARY_OPERATIONAL_STORAGE_KEY,
  IRANSHAHR_PROLOGUE_STORAGE_KEY,
  MYTHIC_HEROES_STORAGE_KEY,
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage environments
  }
  return null;
}

/**
 * Safely migrates legacy global Iran-Shahr keys (takvin_iran_shahr_save_v2 and
 * all 22 operational and narrative keys) into the specified `saveId` namespace if the scoped keys
 * do not already exist, then removes the legacy global keys so they cannot
 * bleed into other saves or newly created worlds.
 */
export function migrateLegacyIranShahrStorageToSaveId(saveId: string): boolean {
  const cleanSaveId = sanitizeIranShahrSaveId(saveId);
  const storage = getSafeLocalStorage();
  if (!cleanSaveId || !storage) {
    return false;
  }

  try {
    const scopedMainKey = getIranShahrSaveStorageKey(cleanSaveId);
    const hasScopedMain = storage.getItem(scopedMainKey) !== null;
    if (hasScopedMain) {
      return false;
    }

    let migratedAny = false;
    for (const baseKey of IRANSHAHR_ALL_BASE_STORAGE_KEYS) {
      const legacyVal = storage.getItem(baseKey);
      if (legacyVal !== null) {
        const scopedKey = `${baseKey}_${cleanSaveId}`;
        if (storage.getItem(scopedKey) === null) {
          storage.setItem(scopedKey, legacyVal);
          migratedAny = true;
        }
        storage.removeItem(baseKey);
      }
    }

    if (migratedAny && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT));
    }
    return migratedAny;
  } catch {
    return false;
  }
}

/**
 * Removes all saveId-scoped Iran-Shahr localStorage keys (used during world reset).
 */
export function clearIranShahrStorageForSaveId(saveId: string): void {
  const cleanSaveId = sanitizeIranShahrSaveId(saveId);
  const storage = getSafeLocalStorage();
  if (!cleanSaveId || !storage) {
    return;
  }
  try {
    for (const baseKey of IRANSHAHR_ALL_BASE_STORAGE_KEYS) {
      storage.removeItem(`${baseKey}_${cleanSaveId}`);
    }
  } catch {
    // Ignore storage cleanup errors
  }
}

/**
 * Sanitizes an untrusted Iran-Shahr bundle loaded from GameSave / cloud backup.
 */
export function sanitizeIranShahrGameSaveBundle(
  raw: unknown,
): IranShahrGameSaveBundle | undefined {
  if (!isPlainObject(raw)) {
    return undefined;
  }
  const hasAnySave = isPlainObject(raw.save);
  if (!hasAnySave) {
    return undefined;
  }

  const sanitizedSave = deserializeIranShahrSave(raw.save);
  const bundle: IranShahrGameSaveBundle = {
    save: sanitizedSave,
  };

  if (isPlainObject(raw.shushtar)) {
    bundle.shushtar = sanitizeShushtarOperationalState(raw.shushtar);
  }
  if (isPlainObject(raw.qanat)) {
    bundle.qanat = sanitizeQanatOperationalState(raw.qanat);
  }
  if (isPlainObject(raw.pasargadae)) {
    bundle.pasargadae = sanitizePasargadaeOperationalState(raw.pasargadae);
  }
  if (isPlainObject(raw.windcatchers)) {
    bundle.windcatchers = sanitizeWindcatchersOperationalState(raw.windcatchers);
  }
  if (isPlainObject(raw.icehouse)) {
    bundle.icehouse = sanitizeIcehouseOperationalState(raw.icehouse);
  }
  if (isPlainObject(raw.maragheh)) {
    bundle.maragheh = sanitizeMaraghehOperationalState(raw.maragheh);
  }
  if (isPlainObject(raw.gundishapur)) {
    bundle.gundishapur = sanitizeGundishapurOperationalState(raw.gundishapur);
  }
  if (isPlainObject(raw.persepolis)) {
    bundle.persepolis = sanitizePersepolisOperationalState(raw.persepolis);
  }
  if (isPlainObject(raw.choghaZanbil)) {
    bundle.choghaZanbil = sanitizeChoghaZanbilOperationalState(raw.choghaZanbil);
  }
  if (isPlainObject(raw.argBam)) {
    bundle.argBam = sanitizeArgBamOperationalState(raw.argBam);
  }
  if (isPlainObject(raw.alamut)) {
    bundle.alamut = sanitizeAlamutOperationalState(raw.alamut);
  }
  if (isPlainObject(raw.bazaarTimcheh)) {
    bundle.bazaarTimcheh = sanitizeBazaarTimchehOperationalState(raw.bazaarTimcheh);
  }
  if (isPlainObject(raw.caravanserai)) {
    bundle.caravanserai = sanitizeCaravanseraiOperationalState(raw.caravanserai);
  }
  if (isPlainObject(raw.khajuBridge)) {
    bundle.khajuBridge = sanitizeKhajuBridgeOperationalState(raw.khajuBridge);
  }
  if (isPlainObject(raw.adurGushnasp)) {
    bundle.adurGushnasp = sanitizeAdurGushnaspOperationalState(raw.adurGushnasp);
  }
  if (isPlainObject(raw.ctesiphonArch)) {
    bundle.ctesiphonArch = sanitizeCtesiphonOperationalState(raw.ctesiphonArch);
  }
  if (isPlainObject(raw.bistoonInscription)) {
    bundle.bistoonInscription = sanitizeBistoonOperationalState(raw.bistoonInscription);
  }
  if (isPlainObject(raw.soltaniyehDome)) {
    bundle.soltaniyehDome = sanitizeSoltaniyehOperationalState(raw.soltaniyehDome);
  }
  if (isPlainObject(raw.historicWatchtowers)) {
    bundle.historicWatchtowers = sanitizeHistoricWatchtowersOperationalState(raw.historicWatchtowers);
  }
  if (isPlainObject(raw.ancestralMausoleum)) {
    bundle.ancestralMausoleum = sanitizeAncestralMausoleumOperationalState(raw.ancestralMausoleum);
  }
  if (isPlainObject(raw.literary)) {
    bundle.literary = sanitizeLiteraryOperationalState(raw.literary);
  }
  if (isPlainObject(raw.prologue)) {
    bundle.prologue = sanitizeIranShahrPrologueState(raw.prologue);
  }
  if (isPlainObject(raw.mythicHeroes)) {
    bundle.mythicHeroes = sanitizeMythicHeroesState(raw.mythicHeroes);
  }

  return bundle;
}

/**
 * Collects the saveId-scoped Iran-Shahr state bundle from localStorage for inclusion
 * in `GameSave` and cloud backups. Returns `undefined` if no scoped Iran-Shahr data
 * exists yet for this saveId.
 */
export function collectIranShahrGameSaveBundle(
  saveId?: string | null,
): IranShahrGameSaveBundle | undefined {
  const effectiveSaveId =
    saveId === undefined ? getActiveIranShahrSaveId() : sanitizeIranShahrSaveId(saveId);
  const storage = getSafeLocalStorage();
  if (!effectiveSaveId || !storage) {
    return undefined;
  }

  try {
    const hasScopedData = IRANSHAHR_ALL_BASE_STORAGE_KEYS.some(
      (baseKey) => storage.getItem(`${baseKey}_${effectiveSaveId}`) !== null,
    );
    if (!hasScopedData) {
      return undefined;
    }

    return {
      save: loadIranShahrSaveFromStorage(effectiveSaveId),
      shushtar: loadShushtarOperationalState(effectiveSaveId),
      qanat: loadQanatOperationalState(effectiveSaveId),
      pasargadae: loadPasargadaeOperationalState(effectiveSaveId),
      windcatchers: loadWindcatchersOperationalState(effectiveSaveId),
      icehouse: loadIcehouseOperationalState(effectiveSaveId),
      maragheh: loadMaraghehOperationalState(effectiveSaveId),
      gundishapur: loadGundishapurOperationalState(effectiveSaveId),
      persepolis: loadPersepolisOperationalState(effectiveSaveId),
      choghaZanbil: loadChoghaZanbilOperationalState(effectiveSaveId),
      argBam: loadArgBamOperationalState(effectiveSaveId),
      alamut: loadAlamutOperationalState(effectiveSaveId),
      bazaarTimcheh: loadBazaarTimchehOperationalState(effectiveSaveId),
      caravanserai: loadCaravanseraiOperationalState(effectiveSaveId),
      khajuBridge: loadKhajuBridgeOperationalState(effectiveSaveId),
      adurGushnasp: loadAdurGushnaspOperationalState(effectiveSaveId),
      ctesiphonArch: loadCtesiphonOperationalState(effectiveSaveId),
      bistoonInscription: loadBistoonOperationalState(effectiveSaveId),
      soltaniyehDome: loadSoltaniyehOperationalState(effectiveSaveId),
      historicWatchtowers: loadHistoricWatchtowersOperationalState(effectiveSaveId),
      ancestralMausoleum: loadAncestralMausoleumOperationalState(effectiveSaveId),
      literary: loadLiteraryOperationalState(effectiveSaveId),
      prologue: loadIranShahrPrologueState(effectiveSaveId),
      mythicHeroes: loadMythicHeroesState(effectiveSaveId),
    };
  } catch {
    return undefined;
  }
}

/**
 * Hydrates saveId-scoped Iran-Shahr localStorage keys from a `GameSave.iranShahr` bundle
 * (used when loading or restoring from cloud backups).
 */
export function hydrateIranShahrStorageFromGameSave(
  saveId: string,
  bundle?: IranShahrGameSaveBundle | null,
  options?: { overwrite?: boolean },
): boolean {
  const cleanSaveId = sanitizeIranShahrSaveId(saveId);
  const storage = getSafeLocalStorage();
  const sanitized = sanitizeIranShahrGameSaveBundle(bundle);
  if (!cleanSaveId || !storage || !sanitized) {
    return false;
  }

  try {
    const mainKey = getIranShahrSaveStorageKey(cleanSaveId);
    const overwrite = Boolean(options?.overwrite);
    if (!overwrite && storage.getItem(mainKey) !== null) {
      return false;
    }

    storage.setItem(mainKey, serializeIranShahrSave(sanitized.save));
    if (sanitized.shushtar) {
      storage.setItem(getShushtarStorageKey(cleanSaveId), JSON.stringify(sanitized.shushtar));
    }
    if (sanitized.qanat) {
      storage.setItem(getQanatStorageKey(cleanSaveId), JSON.stringify(sanitized.qanat));
    }
    if (sanitized.pasargadae) {
      storage.setItem(
        getPasargadaeStorageKey(cleanSaveId),
        JSON.stringify(sanitized.pasargadae),
      );
    }
    if (sanitized.windcatchers) {
      storage.setItem(
        getWindcatchersStorageKey(cleanSaveId),
        JSON.stringify(sanitized.windcatchers),
      );
    }
    if (sanitized.icehouse) {
      storage.setItem(getIcehouseStorageKey(cleanSaveId), JSON.stringify(sanitized.icehouse));
    }
    if (sanitized.maragheh) {
      storage.setItem(getMaraghehStorageKey(cleanSaveId), JSON.stringify(sanitized.maragheh));
    }
    if (sanitized.gundishapur) {
      storage.setItem(
        getGundishapurStorageKey(cleanSaveId),
        JSON.stringify(sanitized.gundishapur),
      );
    }
    if (sanitized.persepolis) {
      storage.setItem(
        getPersepolisStorageKey(cleanSaveId),
        JSON.stringify(sanitized.persepolis),
      );
    }
    if (sanitized.choghaZanbil) {
      storage.setItem(
        getChoghaZanbilStorageKey(cleanSaveId),
        JSON.stringify(sanitized.choghaZanbil),
      );
    }
    if (sanitized.argBam) {
      storage.setItem(
        getArgBamStorageKey(cleanSaveId),
        JSON.stringify(sanitized.argBam),
      );
    }
    if (sanitized.alamut) {
      storage.setItem(
        getAlamutStorageKey(cleanSaveId),
        JSON.stringify(sanitized.alamut),
      );
    }
    if (sanitized.bazaarTimcheh) {
      storage.setItem(
        getBazaarTimchehStorageKey(cleanSaveId),
        JSON.stringify(sanitized.bazaarTimcheh),
      );
    }
    if (sanitized.caravanserai) {
      storage.setItem(
        getCaravanseraiStorageKey(cleanSaveId),
        JSON.stringify(sanitized.caravanserai),
      );
    }
    if (sanitized.khajuBridge) {
      storage.setItem(
        getKhajuBridgeStorageKey(cleanSaveId),
        JSON.stringify(sanitized.khajuBridge),
      );
    }
    if (sanitized.adurGushnasp) {
      storage.setItem(
        getAdurGushnaspStorageKey(cleanSaveId),
        JSON.stringify(sanitized.adurGushnasp),
      );
    }
    if (sanitized.ctesiphonArch) {
      storage.setItem(
        getCtesiphonArchStorageKey(cleanSaveId),
        JSON.stringify(sanitized.ctesiphonArch),
      );
    }
    if (sanitized.bistoonInscription) {
      storage.setItem(
        getBistoonStorageKey(cleanSaveId),
        JSON.stringify(sanitized.bistoonInscription),
      );
    }
    if (sanitized.soltaniyehDome) {
      storage.setItem(
        getSoltaniyehStorageKey(cleanSaveId),
        JSON.stringify(sanitized.soltaniyehDome),
      );
    }
    if (sanitized.historicWatchtowers) {
      storage.setItem(
        getHistoricWatchtowersStorageKey(cleanSaveId),
        JSON.stringify(sanitized.historicWatchtowers),
      );
    }
    if (sanitized.ancestralMausoleum) {
      storage.setItem(
        getAncestralMausoleumStorageKey(cleanSaveId),
        JSON.stringify(sanitized.ancestralMausoleum),
      );
    }
    if (sanitized.literary) {
      storage.setItem(
        getLiteraryOperationalStorageKey(cleanSaveId),
        JSON.stringify(sanitized.literary),
      );
    }
    if (sanitized.prologue) {
      storage.setItem(
        getIranShahrPrologueStorageKey(cleanSaveId),
        JSON.stringify(sanitized.prologue),
      );
    }
    if (sanitized.mythicHeroes) {
      storage.setItem(
        getMythicHeroesStorageKey(cleanSaveId),
        JSON.stringify(sanitized.mythicHeroes),
      );
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: sanitized.save }));
    }
    return true;
  } catch {
    return false;
  }
}

export function shouldRenderIranShahrMonument3D(
  isIranShahrActive: boolean,
  isConstructed: boolean,
): boolean {
  return Boolean(isIranShahrActive && isConstructed);
}

export function isIranShahrMonumentLocked(
  unlockedMonuments: Readonly<Record<string, boolean>> | null | undefined,
  monumentId: string,
): boolean {
  if (!unlockedMonuments || typeof monumentId !== 'string' || monumentId.trim().length === 0) {
    return false;
  }
  return Boolean(unlockedMonuments[monumentId]);
}

export {
  persistIranShahrSaveToStorage,
  saveShushtarOperationalState,
  saveQanatOperationalState,
  savePasargadaeOperationalState,
  saveWindcatchersOperationalState,
  saveIcehouseOperationalState,
  saveMaraghehOperationalState,
  saveGundishapurOperationalState,
  savePersepolisOperationalState,
  saveChoghaZanbilOperationalState,
  saveArgBamOperationalState,
  saveAlamutOperationalState,
  saveBazaarTimchehOperationalState,
  saveCaravanseraiOperationalState,
  saveKhajuBridgeOperationalState,
  saveAdurGushnaspOperationalState,
  saveCtesiphonOperationalState,
  saveBistoonOperationalState,
  saveSoltaniyehOperationalState,
  saveHistoricWatchtowersOperationalState,
  saveAncestralMausoleumOperationalState,
  saveLiteraryOperationalState,
  saveIranShahrPrologueState,
  saveMythicHeroesState,
};
