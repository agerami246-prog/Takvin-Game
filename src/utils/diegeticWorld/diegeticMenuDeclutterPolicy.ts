/**
 * سیاست تصفیه منوی سه‌خطی و تفکیک سیستمی از گیم‌پلی (فاز ۲ از نقشه‌راه ۶ — فاز ۲۰۲ کل)
 *
 * طبق تصمیم میزگرد استودیو بازی‌سازی:
 * - منوی سه‌خطی (GameMainMenuModal) صرفاً باید شامل تنظیمات سیستمی، مدیریت دنیاها، ذخیره،
 *   امنیت، راهنما، معرفی و تیتراژ باشد.
 * - ورود به سیستم‌های گیم‌پلی (جزیره شناور، محاصره ۵۰۰ یگانی، شکل‌دهی زمین، فروشگاه و ...)
 *   باید از طریق کلیک روی بناهای سه‌بعدی روی سیاره انجام شود.
 */

import type { DiegeticLandmarkId } from './diegeticLandmarkRegistry';

export type MainMenuEntryId =
  | 'world_manager'
  | 'settings'
  | 'cloud_save'
  | 'save_security'
  | 'apk_diagnostics'
  | 'notifications'
  | 'profile'
  | 'guide'
  | 'replay_start_guide'
  | 'about'
  | 'credits'
  | 'privacy'
  | 'tactical_siege'
  | 'sky_island'
  | 'terraforming'
  | 'shop'
  | 'world_map';

export type MenuEntryClassification = 'system_meta' | 'diegetic_world_landmark';

export interface MenuDeclutterRule {
  readonly entryId: MainMenuEntryId;
  readonly classification: MenuEntryClassification;
  readonly allowedInMainMenu: boolean;
  readonly targetLandmarkId: DiegeticLandmarkId | null;
  readonly reasonFa: string;
}

export const MAIN_MENU_DECLUTTER_POLICY: readonly MenuDeclutterRule[] = [
  {
    entryId: 'world_manager',
    classification: 'system_meta',
    allowedInMainMenu: true,
    targetLandmarkId: null,
    reasonFa: 'مدیریت فایل‌های ذخیره و جابه‌جایی سیاره‌ها جزء تنظیمات سیستمی است.',
  },
  {
    entryId: 'settings',
    classification: 'system_meta',
    allowedInMainMenu: true,
    targetLandmarkId: null,
    reasonFa: 'تنظیمات صدا، گرافیک، زبان و حالت حرارتی سیستمی هستند.',
  },
  {
    entryId: 'cloud_save',
    classification: 'system_meta',
    allowedInMainMenu: true,
    targetLandmarkId: null,
    reasonFa: 'همگام‌سازی ابری و پشتیبان‌گیری جزء عملیات سیستمی است.',
  },
  {
    entryId: 'save_security',
    classification: 'system_meta',
    allowedInMainMenu: true,
    targetLandmarkId: null,
    reasonFa: 'بررسی سلامت امضای ذخیره جزء ابزارهای سیستمی است.',
  },
  {
    entryId: 'apk_diagnostics',
    classification: 'system_meta',
    allowedInMainMenu: true,
    targetLandmarkId: null,
    reasonFa: 'عیب‌یابی موبایل و خروجی APK ابزار فنی است.',
  },
  {
    entryId: 'notifications',
    classification: 'system_meta',
    allowedInMainMenu: true,
    targetLandmarkId: null,
    reasonFa: 'صندوق اعلان‌ها گزارش متمرکز رویدادهاست.',
  },
  {
    entryId: 'profile',
    classification: 'system_meta',
    allowedInMainMenu: true,
    targetLandmarkId: null,
    reasonFa: 'پروفایل معمار و آمار حساب کاربری سیستمی است.',
  },
  {
    entryId: 'guide',
    classification: 'system_meta',
    allowedInMainMenu: true,
    targetLandmarkId: null,
    reasonFa: 'راهنمای تعاملی جزء اسناد کمکی سیستمی است.',
  },
  {
    entryId: 'replay_start_guide',
    classification: 'system_meta',
    allowedInMainMenu: true,
    targetLandmarkId: null,
    reasonFa: 'مرور مجدد راهنمای شروع ۴ گام.',
  },
  {
    entryId: 'about',
    classification: 'system_meta',
    allowedInMainMenu: true,
    targetLandmarkId: null,
    reasonFa: 'معرفی بازی جزء اطلاعات ثابت است.',
  },
  {
    entryId: 'credits',
    classification: 'system_meta',
    allowedInMainMenu: true,
    targetLandmarkId: null,
    reasonFa: 'تیتراژ سازندگان جزء بخش ثابت است.',
  },
  {
    entryId: 'privacy',
    classification: 'system_meta',
    allowedInMainMenu: true,
    targetLandmarkId: null,
    reasonFa: 'سیاست حریم خصوصی الزام قانونی و سیستمی است.',
  },
  {
    entryId: 'tactical_siege',
    classification: 'diegetic_world_landmark',
    allowedInMainMenu: false,
    targetLandmarkId: 'tactical_siege_camp',
    reasonFa: 'منتقل شده به لشکرگاه محاصره و دژ مرزی روی سطح سه‌بعدی سیاره.',
  },
  {
    entryId: 'sky_island',
    classification: 'diegetic_world_landmark',
    allowedInMainMenu: false,
    targetLandmarkId: 'sky_island_anchor',
    reasonFa: 'منتقل شده به لنگرگاه اتر و جزیره شناور در آسمان سیاره.',
  },
  {
    entryId: 'terraforming',
    classification: 'diegetic_world_landmark',
    allowedInMainMenu: false,
    targetLandmarkId: 'terraforming_monolith',
    reasonFa: 'منتقل شده به محراب شکل‌دهی اقلیم روی سطح سیاره.',
  },
  {
    entryId: 'shop',
    classification: 'diegetic_world_landmark',
    allowedInMainMenu: false,
    targetLandmarkId: 'bazaar_pavilion',
    reasonFa: 'منتقل شده به بازارچه و کاروانسرای زنده روی سطح سیاره.',
  },
  {
    entryId: 'world_map',
    classification: 'diegetic_world_landmark',
    allowedInMainMenu: false,
    targetLandmarkId: 'orbital_shipyard_ring',
    reasonFa: 'منتقل شده به بندرگاه مداری و نمای کهکشانی روی سیاره.',
  },
] as const;

const RULE_MAP: Readonly<Record<MainMenuEntryId, MenuDeclutterRule>> =
  MAIN_MENU_DECLUTTER_POLICY.reduce(
    (acc, rule) => {
      acc[rule.entryId] = rule;
      return acc;
    },
    {} as Record<MainMenuEntryId, MenuDeclutterRule>,
  );

export function isEntryAllowedInMainMenu(entryId: MainMenuEntryId): boolean {
  return RULE_MAP[entryId].allowedInMainMenu;
}

export function resolveMenuEntryLandmarkRedirect(
  entryId: MainMenuEntryId,
): DiegeticLandmarkId | null {
  return RULE_MAP[entryId].targetLandmarkId;
}

export interface MainMenuDeclutterAudit {
  readonly totalEntriesChecked: number;
  readonly allowedSystemCount: number;
  readonly forbiddenGameplayEntriesPresent: MainMenuEntryId[];
  readonly isClean: boolean;
}

export function auditMainMenuDeclutter(
  renderedEntryIds: readonly MainMenuEntryId[],
): MainMenuDeclutterAudit {
  const forbidden: MainMenuEntryId[] = [];
  let allowedCount = 0;
  for (let i = 0; i < renderedEntryIds.length; i += 1) {
    const id = renderedEntryIds[i];
    if (isEntryAllowedInMainMenu(id)) {
      allowedCount += 1;
    } else {
      forbidden.push(id);
    }
  }
  return {
    totalEntriesChecked: renderedEntryIds.length,
    allowedSystemCount: allowedCount,
    forbiddenGameplayEntriesPresent: forbidden,
    isClean: forbidden.length === 0,
  };
}
