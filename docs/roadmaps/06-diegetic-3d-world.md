# نقشه‌راه ۶: یکپارچه‌سازی دنیای زنده سه‌بعدی و حذف منومحوری (۲۰ فاز — فازهای ۲۰۱ تا ۲۲۰ کل)

وضعیت فعلی: **۲۰ از ۲۰ فاز تکمیل شده (۱۰۰٪ ✅)** | کل پروژه: **۲۲۰ از ۲۲۰ فاز**

## دسته اول (فازهای ۱ تا ۱۰ — فازهای ۲۰۱ تا ۲۱۰ کل) ✅
- [x] **فاز ۱ (۲۰۱):** رجیستری واحد مکان‌های زنده سه‌بعدی سیاره (`src/utils/diegeticWorld/diegeticLandmarkRegistry.ts`) با `schemaVersion: 2` و ایزوله‌سازی `saveId`
- [x] **فاز ۲ (۲۰۲):** سیاست تصفیه منوی سه‌خطی (`src/utils/diegeticWorld/diegeticMenuDeclutterPolicy.ts`)
- [x] **فاز ۳ (۲۰۳):** موتور پرواز نرم دوربین سه‌بعدی (`src/utils/diegeticWorld/diegeticCameraFlyToEngine.ts`)
- [x] **فاز ۴ (۲۰۴):** موتور لنگرگاه اتر و حضور دائمی جزیره شناور روی سیاره (`src/utils/diegeticWorld/skyIslandWorldAnchor3D.ts`)
- [x] **فاز ۵ (۲۰۵):** موتور لشکرگاه محاصره و دژ مرزی ۵۰۰ یگانی (`src/utils/diegeticWorld/tacticalSiegeCampWorld3D.ts`)
- [x] **فاز ۶ (۲۰۶):** موتور حلقه اکشن بافتی بدون رندر مجدد `Planet3D` (`src/utils/diegeticWorld/diegeticInteractionRingEngine.ts`)
- [x] **فاز ۷ (۲۰۷):** لایه سه‌بعدی یکپارچه `InstancedMesh` با `.dispose()` قطعی (`src/components/DiegeticWorldLandmarks3D.tsx`)
- [x] **فاز ۸ (۲۰۸):** رابط لمسی راست‌به‌چپ `DiegeticLandmarkActionRing.tsx` با دکمه‌های `>= 44px`
- [x] **فاز ۹ (۲۰۹):** اتصال به `WorldLandmarks3D`، `Planet3D`، `GamePage`، تصفیه `GameMainMenuModal` و ثبت در `unifiedSubsystemBackupEngine.ts`
- [x] **فاز ۱۰ (۲۱۰):** تست‌های جامع دسته اول (`diegeticWorldBatch1.test.ts`) و عبور از ۴ گیت کنترل کیفیت

## دسته دوم (فازهای ۱۱ تا ۲۰ — فازهای ۲۱۱ تا ۲۲۰ کل) ✅
- [x] **فاز ۱۱ (۲۱۱):** محراب شکل‌دهی اقلیم (`Terraforming Monolith 3D`) روی سیاره
- [x] **فاز ۱۲ (۲۱۲):** بازارچه و کاروانسرای زنده (`Bazaar & Trade Pavilion 3D`) روی سیاره
- [x] **فاز ۱۳ (۲۱۳):** بندرگاه مداری ناوگان و ابرسازه‌ها (`Orbital Shipyard & Fleet Ring 3D`) در مدار بالای سیاره
- [x] **فاز ۱۴ (۲۱۴):** اسطرلاب دائو و آزمایشگاه یکپارچه (`Dao Astrolabe & Lab Hub 3D`) روی سیاره
- [x] **فاز ۱۵ (۲۱۵):** تالار شورا و ۵۰ شهر + انجمن شکارچیان (`Council & Guild Precinct 3D`) روی سیاره
- [x] **فاز ۱۶ (۲۱۶):** باغ آرامستان و محراب تناسخ (`Ancestral Cemetery & Reincarnation Shrine 3D`) روی سیاره
- [x] **فاز ۱۷ (۲۱۷):** قطب‌نمای سریع پرواز دوربین (`DiegeticWorldCompass.tsx` + `diegeticWorldCompassEngine.ts`)
- [x] **فاز ۱۸ (۲۱۸):** تضمین >۷۵٪ فضای آزاد سیاره در موبایل ۳۶۰px و دسکتاپ + تصفیه نهایی منوی سه‌خطی
- [x] **فاز ۱۹ (۲۱۹):** ممیزی عملکرد Draw Call زیر ۱۰۰، `ultra_cool` و Zero-Allocation (`diegeticWorldAuditEngine.ts`)
- [x] **فاز ۲۰ (۲۲۰):** تست‌های نهایی دسته دوم (`diegeticWorldBatch2.test.ts`)، عبور از ۴ گیت QA و تحویل فایل زیپ نهایی `Takvin_game_diegetic_world_complete.zip`
