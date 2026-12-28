# نقشه راه ۵ — فرماندهی تاکتیکی و محاصره شهرها (۲۰ فاز — ۴ موج اجرایی)

> **وضعیت مسیر:** تکمیل‌شده ✅ — **۲۰/۲۰ فاز انجام‌شده (۱۰۰٪ — پایان کل ۲۰۰/۲۰۰ فاز تکوین 🏆)**  
> **هدف عملکردی:** رندر روان **۵۰۰ یگان هم‌زمان** بدون لگ با `InstancedMesh` و معماری `Zero-Allocation` روی موبایل و دسکتاپ  
> **مرجع کلی:** [`docs/roadmaps/README.md`](./README.md)

## موج ۱: هسته نبرد (فاز ۱ تا ۵ — تکمیل‌شده ✅)

- ✅ **فاز ۱ (۱۸۱ کل) — موتور نقشه تاکتیکی شهر (`src/utils/tacticalSiege/tacticalSiegeMapEngine.ts`)**
- ✅ **فاز ۲ (۱۸۲ کل) — دسته‌بندی یگان‌ها و آرایش نظامی (`src/utils/tacticalSiege/armyFormationEngine.ts`)**
- ✅ **فاز ۳ (۱۸۳ کل) — مسیریابی Flow Field و برخورد (`src/utils/tacticalSiege/tacticalFlowFieldEngine.ts`)**
- ✅ **فاز ۴ (۱۸۴ کل) — محاسبه نبرد، ضدیت و روحیه (`src/utils/tacticalSiege/tacticalCombatResolverEngine.ts`)**
- ✅ **فاز ۵ (۱۸۵ کل) — استحکامات دروازه و برج‌های شهر (`src/utils/tacticalSiege/cityFortificationEngine.ts`)**

## موج ۲: فرماندهی و AI (فاز ۶ تا ۱۰ — تکمیل‌شده ✅)

- ✅ **فاز ۶ (۱۸۶ کل) — موتور دستورات زنده فرمانده (`src/utils/tacticalSiege/commanderOrderEngine.ts`)**
- ✅ **فاز ۷ (۱۸۷ کل) — انتخاب یگان‌ها موبایل و لپ‌تاپ (`src/utils/tacticalSiege/tacticalSelectionInputEngine.ts`)**
- ✅ **فاز ۸ (۱۸۸ کل) — موتور هوش مصنوعی مدافع شهر (`src/utils/tacticalSiege/cityDefenderAiEngine.ts`)**
- ✅ **فاز ۹ (۱۸۹ کل) — مهارت‌های تاکتیکی قهرمانان (`src/utils/tacticalSiege/tacticalHeroAbilityEngine.ts`)**
- ✅ **فاز ۱۰ (۱۹۰ کل) — ادوات محاصره و موجودات رام‌شده (`src/utils/tacticalSiege/siegeWeaponBeastEngine.ts`)**

## موج ۳: صحنه سه‌بعدی (فاز ۱۱ تا ۱۵ — تکمیل‌شده ✅)

- ✅ **فاز ۱۱ (۱۹۱ کل) — صحنه سه‌بعدی میدان محاصره (`src/components/TacticalSiege3D.tsx`)**
- ✅ **فاز ۱۲ (۱۹۲ کل) — رندرر جمعیتی ارتش (`src/utils/tacticalSiege/instancedArmyBattleRenderer.ts`)**
- ✅ **فاز ۱۳ (۱۹۳ کل) — استخر افکت‌های بصری نبرد (`src/utils/tacticalSiege/tacticalVfxPoolEngine.ts`)**
- ✅ **فاز ۱۴ (۱۹۴ کل) — رابط کاربری فرماندهی تاکتیکی (`src/components/TacticalCommandHud.tsx`)**
- ✅ **فاز ۱۵ (۱۹۵ کل) — دوربین تاکتیکی آزاد و زوم هوشمند (`src/utils/tacticalSiege/tacticalCameraRigEngine.ts`)**

## موج ۴: نقشه و تست (فاز ۱۶ تا ۲۰ — تکمیل‌شده ✅)

- ✅ **فاز ۱۶ (۱۹۶ کل) — چیدمان پیش‌نبرد و نقطه ورود (`src/utils/tacticalSiege/preBattleDeploymentEngine.ts`)**
- ✅ **فاز ۱۷ (۱۹۷ کل) — گزینه فرماندهی زنده و نبرد خودکار (`src/utils/tacticalSiege/siegeAutoResolveEngine.ts`)**
- ✅ **فاز ۱۸ (۱۹۸ کل) — پیامد فتح شهر، غنایم و تلفات (`src/utils/tacticalSiege/siegeOutcomeCampaignEngine.ts`)**
- ✅ **فاز ۱۹ (۱۹۹ کل) — گزارش جامع پایان نبرد (`src/utils/tacticalSiege/battleAfterActionReportEngine.ts`)**
- ✅ **فاز ۲۰ (۲۰۰ کل) — تست استرس ۵۰۰ یگان، مهر زرین ۲۰۰/۲۰۰ و اتصال منوی اصلی (`src/utils/tacticalSiege/tacticalSiegeFinalStressAudit.ts` + `src/components/TacticalSiegeModal.tsx`)**

## الزامات فنی ثابت این مسیر (تأییدشده ✅)

- تخصیص صفر حافظه (`Zero-Allocation`) در Flow Field، سیستم برخورد و حلقه‌های رندر ۵۰۰ یگان.
- حفظ کامل `schemaVersion: 2`، پاک‌سازی قطعی WebGL (`dispose()`) و پشتیبانی از `prefersReducedMotion` و پروفایل‌های حرارتی (`ultra_cool`).
