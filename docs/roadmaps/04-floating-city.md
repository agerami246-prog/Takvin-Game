# نقشه راه ۴ — بازطراحی شهر سه‌بعدی جزیره شناور Low-Poly (۵۰ فاز — ۱۰ موج اجرایی)

> **وضعیت مسیر:** تکمیل‌شده ✅ — **۵۰/۵۰ فاز (فاز ۱۸۰ از ۲۰۰ کل — ۹۰٫۰٪ — ۱۰۰٪ نقشه راه ۴ تکمیل شد)**  
> **مرجع کلی:** [`docs/roadmaps/README.md`](./README.md)

---

## موج ۱: بدنه جزیره (فاز ۱ تا ۵) ✅ تکمیل‌شده

- **فاز ۱ — مش پایه جزیره شناور / هسته و لنگرگاه اتر (`floatingIslandBaseMesh.ts` · `skyIslandCoreEngine.ts` + `SkyIslandCitadel3D.tsx` + `SkyIslandHubModal.tsx`) ✅:** صفحه دایره‌ای چمن‌زار با لبه‌های صخره‌ای لایه‌لایه و زیرساخت مخروطی سنگی شناور در آسمان، دو حلقه بلوری هم‌مرکز، مدیریت ۳حالته ارتفاع و پایداری اتر با ۲ Draw Call و ذخیره ایزوله `saveId`.
- **فاز ۲ — جزایر اقماری و صخره‌های معلق (`satelliteIsletsInstancer.ts` + `SkyIslandCitadel3D.tsx` + `SkyIslandHubModal.tsx`) ✅:** استقرار اتمیک جزایر کوچک خورشیدی، تندیس‌ها و صخره‌های معلق پیرامون سیتادل (+1 Draw Call فقط پس از ساخت)، دوراهی تاکتیکی ۳حالته با هم‌افزایی ×۱٫۳ با حالت ارتفاع فاز ۱۳۱، کف بازدهی `>= 0.6` و ذخیره ایزوله `saveId`.
- **فاز ۳ — نورپردازی روز روشن و گرم (`cityDaylightEngine.ts` + `SkyIslandCitadel3D.tsx` + `SkyIslandHubModal.tsx`) ✅:** ترکیب نور خورشید مایل، نور محیطی دوقطبی آسمان و بازتاب گرم زمین با سایه‌های نرم (+1 Draw Call سایبان هلیوستات فقط پس از ساخت)، پیش‌نیاز دوگانه فاز ۱۳۱ و ۱۳۲، دوراهی تاکتیکی ۳حالته با هم‌افزایی سه‌گانه (دوگانه ×۱٫۱۵ و سه‌گانه ×۱٫۳۵)، کف ضد Soft-Lock برابر `>= 0.6` و ذخیره ایزوله `saveId`.
- **فاز ۴ — ابرهای استایلیزه و پس‌زمینه افق (`stylizedSkyClouds.ts` + `SkyIslandCitadel3D.tsx` + `SkyIslandHubModal.tsx`) ✅:** ابرهای کم‌پولیگون نرم و گرادیان آسمان اطراف جزیره با حرکت آرام و هزینه GPU نزدیک به صفر (+1 Draw Call با `InstancedMesh` فقط پس از ساخت)، پیش‌نیاز سه‌گانه فازهای ۱۳۱ تا ۱۳۳، دوراهی تاکتیکی ۳حالته با هم‌افزایی چهارگانه (دوگانه ×۱٫۱۲، سه‌گانه ×۱٫۲۵ و چهارگانه ×۱٫۴)، کف ضد Soft-Lock برابر `>= 0.6` و ذخیره ایزوله `saveId`.
- **فاز ۵ — دوربین مداری هوشمند شهر (`cityOrbitalCamera.ts` + `SkyIslandCitadel3D.tsx` + `SkyIslandHubModal.tsx`) ✅:** چرخش روان ۳۶۰ درجه، زوم محدودشده از نمای کلی تا نزدیک سازه‌ها و فوکوس نرم روی سازه انتخابی (+1 Draw Call نشانگرهای مداری با `InstancedMesh` فقط پس از ساخت)، پیش‌نیاز چهارگانه فازهای ۱۳۱ تا ۱۳۴، دوراهی تاکتیکی ۳حالته با هم‌افزایی پنج‌گانه موج نخست (دوگانه ×۱٫۱، سه‌گانه ×۱٫۲، چهارگانه ×۱٫۳۲ و پنج‌گانه ×۱٫۴۵)، کف ضد Soft-Lock برابر `>= 0.6` و ذخیره ایزوله `saveId`.

---

## موج ۲: کانال و پل‌ها (فاز ۶ تا ۱۰) ✅ تکمیل‌شده

- **فاز ۶ — هندسه کانال حلقوی مرکزی (`centralCanalMesh.ts` + `SkyIslandCitadel3D.tsx` + `SkyIslandHubModal.tsx`) ✅:** حفر و شکل‌دهی کانال آب فیروزه‌ای دور میدان مرکزی با لبه‌های سنگی تراش‌خورده و ۴ دریچه برنزی تنظیم جریان (+1 Draw Call ادغام‌شده فقط پس از ساخت)، پیش‌نیاز پنج‌گانه موج نخست (فازهای ۱۳۱ تا ۱۳۵) + سطح ۴ عمارت اصلی، دوراهی تاکتیکی ۳حالته با هم‌افزایی شش‌گانه (دوگانه ×۱٫۱، سه‌گانه ×۱٫۲، چهارگانه ×۱٫۳، پنج‌گانه ×۱٫۴ و شش‌گانه ×۱٫۵۲)، نگهداری/ترمیم بندکشی سنگی با کف ضد Soft-Lock برابر `>= 0.6` و ذخیره ایزوله `saveId`.
- **فاز ۷ — شیدر آب استایلیزه سبک (`stylizedWaterShader.ts` + `SkyIslandCitadel3D.tsx` + `SkyIslandHubModal.tsx`) ✅:** امواج نرم، گرادیان عمق آبی-فیروزه‌ای و خط کف سفید در لبه‌های ساحل با شیدر GLSL سبک بدون فشار به GPU موبایل (+1 Draw Call فقط پس از ساخت و ۰ پیش از آن)، پیش‌نیاز شش‌گانه فازهای ۱۳۱ تا ۱۳۶ + سطح ۴ عمارت اصلی، دوراهی تاکتیکی ۳حالته با هم‌افزایی هفت‌گانه (دوگانه ×۱٫۰۸، سه‌گانه ×۱٫۱۸، چهارگانه ×۱٫۲۸، پنج‌گانه ×۱٫۳۸، شش‌گانه ×۱٫۴۸ و هفت‌گانه ×۱٫۶)، نگهداری/پالایش شفافیت سطح با کف ضد Soft-Lock برابر `>= 0.6` و ذخیره ایزوله `saveId`.
- **فاز ۸ — پل‌های قوسی روی کانال (`archedCanalBridges.ts` + `SkyIslandCitadel3D.tsx` + `SkyIslandHubModal.tsx`) ✅:** ساخت ۴ پل اصلی و ۴ پل فرعی با نرده‌های سنگی، طاق‌های زیرین و پله‌های ورودی متصل‌کننده مرکز به رینگ بیرونی (+1 Draw Call ادغام‌شده فقط پس از ساخت و ۰ پیش از آن)، پیش‌نیاز هفت‌گانه فازهای ۱۳۱ تا ۱۳۷ + سطح ۴ عمارت اصلی، دوراهی تاکتیکی ۳حالته با هم‌افزایی هشت‌گانه (دوگانه ×۱٫۰۷، سه‌گانه ×۱٫۱۶، چهارگانه ×۱٫۲۵، پنج‌گانه ×۱٫۳۵، شش‌گانه ×۱٫۴۵، هفت‌گانه ×۱٫۵۶ و هشت‌گانه ×۱٫۶۸)، نگهداری/مرمت مصالح سنگی با کف ضد Soft-Lock برابر `>= 0.6` و ذخیره ایزوله `saveId`.
- **فاز ۹ — پل‌های معلق جزایر اقماری (`skyBridgeConnectors.ts` + `SkyIslandCitadel3D.tsx` + `SkyIslandHubModal.tsx`) ✅:** پل‌های نورانی و سنگی با نرده فیروزه‌ای متصل‌کننده جزیره اصلی به ۶ جزیره اقماری اطراف (+1 Draw Call با `InstancedMesh` فقط پس از ساخت و ۰ پیش از آن)، پیش‌نیاز هشت‌گانه فازهای ۱۳۱ تا ۱۳۸ + سطح ۴ عمارت اصلی، دوراهی تاکتیکی ۳حالته با هم‌افزایی نه‌گانه (دوگانه ×۱٫۰۷، سه‌گانه ×۱٫۱۵، چهارگانه ×۱٫۲۴، پنج‌گانه ×۱٫۳۴، شش‌گانه ×۱٫۴۴، هفت‌گانه ×۱٫۵۵، هشت‌گانه ×۱٫۶۶ و نه‌گانه ×۱٫۷۸)، نگهداری/تنظیم کشش مهارها با کف ضد Soft-Lock برابر `>= 0.6` و ذخیره ایزوله `saveId`.
- **فاز ۱۰ — فواره‌ها و آبشارهای تزئینی (`waterFeatureParticles.ts` + `SkyIslandCitadel3D.tsx` + `SkyIslandHubModal.tsx`) ✅:** پایان موج دوم؛ ۴ فواره قوسی میدان مرکزی و ۴ آبشار پیرامونی لبه جزیره با سیستم ذرات سبک و استخر حافظه ثابت (`<points>` با بافر پیش‌تخصیص‌شده، +1 Draw Call فقط پس از ساخت و ۰ پیش از آن، توقف در `ultra_cool`/`prefersReducedMotion`)، پیش‌نیاز نه‌گانه فازهای ۱۳۱ تا ۱۳۹ + سطح ۴ عمارت اصلی، دوراهی تاکتیکی ۳حالته با هم‌افزایی ده‌گانه (دوگانه ×۱٫۰۷، سه‌گانه ×۱٫۱۴، چهارگانه ×۱٫۲۲، پنج‌گانه ×۱٫۳۱، شش‌گانه ×۱٫۴، هفت‌گانه ×۱٫۵، هشت‌گانه ×۱٫۶، نه‌گانه ×۱٫۷۲ و ده‌گانه ×۱٫۸۸)، پاک‌سازی نازل‌ها با کف ضد Soft-Lock برابر `>= 0.6` و ذخیره ایزوله `saveId`.

---

## موج ۳: خیابان و چیدمان (فاز ۱۱ تا ۱۵) ✅ تکمیل‌شده

- **فاز ۱۱ — مولد راه‌های شعاعی و حلقوی (`radialRoadNetwork.ts` + `skyIslandDistrictFactory.ts` + `SkyIslandWaves3To4Layer3D.tsx` + `SkyIslandWaves3To4Panel.tsx`) ✅:** «گذرگاه‌های آفتاب و رینگ مرمری» با ۲ حلقه هم‌مرکز و ۸ بلوار شعاعی روی لایه ضد Z-fighting (`y=0.048`)، ۲ حالت تاکتیکی + هم‌افزایی، +1 Draw Call فقط پس از ساخت، کف بازدهی `>= 0.6` و ذخیره ایزوله `saveId`.
- **فاز ۱۲ — سنگفرش میدان مرکزی و پلکان‌ها (`centralPlazaTerrace.ts` + `SkyIslandWaves3To4Layer3D.tsx` + `SkyIslandWaves3To4Panel.tsx`) ✅:** «ایوان مرمرین سیتادل» با ۳ پله هم‌مرکز و ۴ پلکان ورودی اصلی (`y=0.056`)، +1 Draw Call فقط پس از ساخت، کف بازدهی `>= 0.6` و ذخیره ایزوله `saveId`.
- **فاز ۱۳ — جدول‌بندی و جزئیات لبه مسیر (`roadCurbDetails.ts` + `SkyIslandWaves3To4Layer3D.tsx` + `SkyIslandWaves3To4Panel.tsx`) ✅:** «جدول‌های تراش‌خورده معابر» با `InstancedMesh` یکپارچه پیرامون حلقه‌ها و بلوارها (`y=0.062`)، +1 Draw Call فقط پس از ساخت و ذخیره ایزوله `saveId`.
- **فاز ۱۴ — شبکه هوشمند زمین‌های ساخت (`smartPlotAlignmentGrid.ts` + `SkyIslandWaves3To4Layer3D.tsx` + `SkyIslandWaves3To4Panel.tsx`) ✅:** «سامانه قطب‌نمای بناهای شهری» برای ۱۶ قطعه ساخت با محاسبه زاویه رو به نزدیک‌ترین حلقه خیابان و مسیر ورودی متصل به جاده، +1 Draw Call فقط پس از ساخت و ذخیره ایزوله `saveId`.
- **فاز ۱۵ — تردد زنده شهروندان در خیابان‌ها (`instancedCityCitizens.ts` + `SkyIslandWaves3To4Layer3D.tsx` + `SkyIslandWaves3To4Panel.tsx`) ✅:** «نبض گام‌های شهروندان» با `InstancedMesh` و `Zero-Allocation` کامل در `useFrame` (تا ۴۸ شهروند در کیفیت بالا، ۲۸ متوسط، ۱۴ متعادل، ۸ فوق‌خنک و توقف در `prefersReducedMotion`)، +1 Draw Call فقط پس از ساخت و ذخیره ایزوله `saveId`.

---

## موج ۴: مسکونی و طلایی (فاز ۱۶ تا ۲۰) ✅ تکمیل‌شده

- **فاز ۱۶ — عمارت اصلی شهر در مرکز جزیره (`grandTownHallMesh.ts` + `SkyIslandWaves3To4Layer3D.tsx` + `SkyIslandWaves3To4Panel.tsx`) ✅:** «دیوان‌خانه بزرگ آفتاب» با بدنه مرمری سفید، سقف شیروانی سرخ، ۶ ستون ورودی، ۵ پنجره قوسی و باغچه‌های پیرامونی، +1 Draw Call ادغام‌شده فقط پس از ساخت و ذخیره ایزوله `saveId`.
- **فاز ۱۷ — پک خانه‌های مسکونی Low-Poly (`residentialHousePack.ts` + `SkyIslandWaves3To4Layer3D.tsx` + `SkyIslandWaves3To4Panel.tsx`) ✅:** «محله‌های سقف‌سفالی» با ۴ تیپ خانه Low-Poly هم‌تراز با شبکه هوشمند زمین‌ها، +1 Draw Call فقط پس از ساخت و ذخیره ایزوله `saveId`.
- **فاز ۱۸ — تکامل بصری خانه‌ها سطح ۱ تا ۵ (`houseLevelVisuals.ts` + `SkyIslandWaves3To4Layer3D.tsx` + `SkyIslandWaves3To4Panel.tsx`) ✅:** «تکامل معماری از کلبه تا ویلای خورشیدی» با تغییر واقعی طبقات، ایوان، گل‌کاری و پنل خورشیدی بام از سطح ۱ تا ۵ همگام با سطح عمارت اصلی، +1 Draw Call فقط پس از ساخت و ذخیره ایزوله `saveId`.
- **فاز ۱۹ — بناهای فرهنگی و گنبدهای طلایی (`goldenDomeMonuments.ts` + `SkyIslandWaves3To4Layer3D.tsx` + `SkyIslandWaves3To4Panel.tsx`) ✅:** «تالارهای گنبد زرین جنوب» با ۳ بنای فرهنگی گنبد طلایی و رواق‌های قوسی متالیک گرم در نیمکره جنوبی جزیره، +1 Draw Call فقط پس از ساخت و ذخیره ایزوله `saveId`.
- **فاز ۲۰ — اجزای محله و حیاط (`neighborhoodPropsInstancer.ts` + `SkyIslandWaves3To4Layer3D.tsx` + `SkyIslandWaves3To4Panel.tsx`) ✅:** پایان موج چهارم؛ «آرایش معابر و چراغ‌های شب‌تاب» با `InstancedMesh` جمعیتی (چراغ خیابانی، نیمکت، باغچه و نرده چوبی تا ۶۴ نمونه با مقیاس‌دهی حرارتی)، +1 Draw Call فقط پس از ساخت و ثبت کامل ۱۰ کلید جدید در `unifiedSubsystemBackupEngine.ts`.

---

## موج ۵: علمی و دفاعی (فاز ۲۱ تا ۲۵) ✅ تکمیل‌شده

- **فاز ۲۱ — مرکز تحقیقات و رصدخانه کیهانی (`observatoryBuildingMesh.ts` + `SkyIslandWaves5To6Layer3D.tsx` + `SkyIslandWaves5To6Panel.tsx`) ✅:** گنبد سفید رصدخانه با شکاف تلسکوپ چرخان، دیش‌های ارتباطی و بالکن‌های مدور.
- **فاز ۲۲ — ماشین تولید انرژی کوانتومی (`quantumReactorMesh.ts` + `SkyIslandWaves5To6Layer3D.tsx` + `SkyIslandWaves5To6Panel.tsx`) ✅:** هسته آبی درخشان، حلقه‌های انرژی چرخان و لوله‌های انتقال توان با افکت نوسان نور.
- **فاز ۲۳ — کارخانه تسلیحات و سپر سیاره‌ای (`planetaryDefenseMesh.ts` + `SkyIslandWaves5To6Layer3D.tsx` + `SkyIslandWaves5To6Panel.tsx`) ✅:** برجک دفاعی زرهی، برج رادار و سکوی انرژی آبی‌رنگ در بخش غربی شهر.
- **فاز ۲۴ — مزارع خورشیدی جزایر اقماری (`solarIsletStructures.ts` + `SkyIslandWaves5To6Layer3D.tsx` + `SkyIslandWaves5To6Panel.tsx`) ✅:** پنل‌های خورشیدی آبی‌رنگ و رله‌های انتقال انرژی روی جزایر کوچک اطراف.
- **فاز ۲۵ — تکامل بصری کارگاه‌ها ۱ تا ۱۰ (`workshopLevelVisuals.ts` + `SkyIslandWaves5To6Layer3D.tsx` + `SkyIslandWaves5To6Panel.tsx`) ✅:** ارتقای تدریجی جزئیات و هاله‌های نورانی سازه‌های علمی تا رسیدن به شکوه حداکثر سطح ۱۰/۱۰.

---

## موج ۶: زیستگاه و فضا (فاز ۲۶ تا ۳۰) ✅ تکمیل‌شده

- **فاز ۲۶ — پوسته شیشه‌ای گنبد زیستگاه (`bioDomeShellMesh.ts` + `SkyIslandWaves5To6Layer3D.tsx` + `SkyIslandWaves5To6Panel.tsx`) ✅:** سازه ژئودزیک چندضلعی با قاب سفید و شیشه نیمه‌شفاف دارای بازتاب نرم آسمان.
- **فاز ۲۷ — اکوسیستم داخلی گنبد زیستگاه (`bioDomeInteriorWorld.ts` + `SkyIslandWaves5To6Layer3D.tsx` + `SkyIslandWaves5To6Panel.tsx`) ✅:** درختان مینیاتوری، صخره سبز و آبشار آبی درخشان در داخل گنبد شیشه‌ای.
- **فاز ۲۸ — سکوی پرتاب و برجک سفینه (`spaceportPadMesh.ts` + `SkyIslandWaves5To6Layer3D.tsx` + `SkyIslandWaves5To6Panel.tsx`) ✅:** سکوی بتنی با خطوط هشدار، برجک خرپایی فولادی و چراغ‌های راهنمای پرواز در بخش شرقی.
- **فاز ۲۹ — مدل سه‌بعدی سفینه کهکشانی (`galacticRocketMesh.ts` + `SkyIslandWaves5To6Layer3D.tsx` + `SkyIslandWaves5To6Panel.tsx`) ✅:** موشک چندمرحله‌ای سفید و خاکستری با بالک‌ها، بوسترها و بخار خنک‌کننده ملایم.
- **فاز ۳۰ — انیمیشن پرتاب و بازگشت سفینه (`rocketLaunchSequence.ts` + `SkyIslandWaves5To6Layer3D.tsx` + `SkyIslandWaves5To6Panel.tsx`) ✅:** افکت روشن شدن موتورها، ابر دود سبک و صعود سینمایی سفینه هنگام ارسال مأموریت کهکشانی.

---

## موج ۷: فضای سبز (فاز ۳۱ تا ۳۵) ✅ تکمیل‌شده

- **فاز ۳۱ — درختان و سروهای استایلیزه (`cityFoliageInstancer.ts` + `SkyIslandWaves7To8Layer3D.tsx` + `SkyIslandWaves7To8Panel.tsx`) ✅:** ترکیب درختان پهن‌برگ و سروهای بلند با سایه‌روشن چندطیفی سبز و تکان آرام در نسیم.
- **فاز ۳۲ — پرچین‌ها و گل‌کاری حاشیه کانال (`hedgesAndFlowerbeds.ts` + `SkyIslandWaves7To8Layer3D.tsx` + `SkyIslandWaves7To8Panel.tsx`) ✅:** بوته‌های هرس‌شده و گل‌های رنگی صورتی، زرد و بنفش در امتداد مسیرها و پل‌ها.
- **فاز ۳۳ — المان‌های تزئینی و جشن شهری (`cityDecorPropsPack.ts` + `SkyIslandWaves7To8Layer3D.tsx` + `SkyIslandWaves7To8Panel.tsx`) ✅:** مجسمه‌ها، ابلیسک سنگی، پرچم‌های عمودی، ریسه‌های پرچم رنگی و فواره‌های میدانی.
- **فاز ۳۴ — نگهبان پایداری فروشگاه تزئینی (`cosmeticStateGuard.ts` + `SkyIslandWaves7To8Layer3D.tsx` + `SkyIslandWaves7To8Panel.tsx`) ✅:** تضمین فنی اینکه خرید آیتم تزئینی فقط لایه بصری اضافه کند و هرگز ساختمان‌ها را پاک یا ریست نکند.
- **فاز ۳۵ — چیدمان و پیش‌نمایش تزئینات (`decorSnapPlacement.ts` + `SkyIslandWaves7To8Layer3D.tsx` + `SkyIslandWaves7To8Panel.tsx`) ✅:** اسنپ تمیز المان‌های تزئینی در پارک‌ها و حاشیه خیابان‌ها با هایلایت سبز.

---

## موج ۸: فصل و پویایی (فاز ۳۶ تا ۴۰) ✅ تکمیل‌شده

- **فاز ۳۶ — تغییر پالت رنگی فصل‌ها (`citySeasonPaletteEngine.ts` + `SkyIslandWaves7To8Layer3D.tsx` + `SkyIslandWaves7To8Panel.tsx`) ✅:** تغییر ملایم رنگ چمن، برگ درختان و نور محیط در بهار، تابستان، پاییز و زمستان.
- **فاز ۳۷ — روشنایی پنجره‌ها و چراغ‌های شب (`cityDuskGlowSystem.ts` + `SkyIslandWaves7To8Layer3D.tsx` + `SkyIslandWaves7To8Panel.tsx`) ✅:** روشن شدن تدریجی پنجره خانه‌ها، چراغ معابر و درخشش بیشتر راکتور کوانتومی در غروب.
- **فاز ۳۸ — هسته انرژی برای زنده نگه داشتن جزیره (`cityAmbientLifeEngine.ts` + `SkyIslandWaves7To8Layer3D.tsx` + `SkyIslandWaves7To8Panel.tsx`) ✅:** پرواز گاه‌به‌گاه پرندگان، چرخش آرام دیش رصدخانه و تپش حرکت‌های زنده محیطی.
- **فاز ۳۹ — افکت بصری ارتقا و ساخت‌وساز (`buildingUpgradeVfx.ts` + `SkyIslandWaves7To8Layer3D.tsx` + `SkyIslandWaves7To8Panel.tsx`) ✅:** انیمیشن فنری Pop-in، ستون نور طلایی و جرقه‌های کوتاه هنگام ارتقای سازه یا نصب تزئینات.
- **فاز ۴۰ — بازتاب شاخص زیبایی روی شهر (`cityBeautyVisualSync.ts` + `SkyIslandWaves7To8Layer3D.tsx` + `SkyIslandWaves7To8Panel.tsx`) ✅:** با افزایش ثبات و زیبایی شهر، گل‌کاری‌ها پرپشت‌تر، آب زلال‌تر و تحرک شهر بیشتر می‌شود.

---

## موج ۹: HUD شیشه‌ای (فاز ۴۱ تا ۴۵) ✅ تکمیل‌شده

- **فاز ۴۱ — نوار وضعیت شیشه‌ای بالا (`CityTopGlassHud.tsx` + `cityTopGlassHudEngine.ts` + `SkyIslandWaves9To10Panel.tsx`) ✅:** بازطراحی کپسول‌های منابع، فصل، تاریخ، سطح، فروشگاه و وضعیت آفلاین با چینش منظم بدون تداخل.
- **فاز ۴۲ — سیستم اعلان و بنر شیشه‌ای (`CityToastBanner.tsx` + `cityToastBannerEngine.ts` + `SkyIslandWaves9To10Panel.tsx`) ✅:** کارت اعلان شیشه‌ای تیره با آیکون تیک سبز بدون مسدود کردن لمس صفحه.
- **فاز ۴۳ — داک پایین دسته‌بندی‌شده (`CityBottomCategoryDock.tsx` + `cityBottomDockEngine.ts` + `SkyIslandWaves9To10Panel.tsx`) ✅:** گروه‌بندی شفاف شهر، ارتش و قهرمانان، قوانین دائو، جهش و مدال‌ها با برچسب واضح «حداکثر سطح».
- **فاز ۴۴ — پنل کشویی مأموریت و نقشه جهان (`CitySideWidgets.tsx` + `citySideWidgetsEngine.ts` + `SkyIslandWaves9To10Panel.tsx`) ✅:** جانمایی تمیز ویجت نقشه جهان در چپ و کارت راهنما در راست با قابلیت جمع شدن کامل.
- **فاز ۴۵ — چیدمان واکنش‌گرا موبایل و دسکتاپ (`cityHudResponsiveLayout.ts` + `SkyIslandWaves9To10Panel.tsx`) ✅:** هماهنگی کامل تمام دکمه‌ها با حاشیه امن اندروید و پنجره دسکتاپ Tauri.

---

## موج ۱۰: بهینه‌سازی (فاز ۴۶ تا ۵۰) ✅ تکمیل‌شده

- **فاز ۴۶ — ادغام متریال و Instanced Mesh کل شهر (`cityDrawCallBatcher.ts` + `SkyIslandWaves9To10Layer3D.tsx` + `SkyIslandWaves9To10Panel.tsx`) ✅:** تجمیع درختان، خانه‌ها، چراغ‌ها، سنگفرش‌ها و صخره‌ها برای پایین نگه داشتن Draw Call در سطح ۱۰.
- **فاز ۴۷ — اتصال به موتور حرارتی و LOD شهر (`cityThermalLodBridge.ts` + `SkyIslandWaves9To10Layer3D.tsx` + `SkyIslandWaves9To10Panel.tsx`) ✅:** هماهنگی کامل با `thermalPerformanceEngine`، کاهش ذرات و بازتاب آب در حالت فوق خنک.
- **فاز ۴۸ — لودر ترکیبی مدل‌های glb ساختمانی (`hybridGlbBuildingLoader.ts` + `SkyIslandWaves9To10Layer3D.tsx` + `SkyIslandWaves9To10Panel.tsx`) ✅:** قابلیت جایگزینی آنی هر سازه (عمارت، سفینه، گنبد) با فایل `.glb` بلندر بدون تغییر منطق بازی.
- **فاز ۴۹ — راستی‌آزمایی سیو آفلاین شهر (`cityVisualPersistenceTest.ts` + `waves9And10FloatingCity.test.ts`) ✅:** اطمینان از ذخیره و بازیابی ۱۰۰٪ دقیق تمام سازه‌ها، سطوح و تزئینات در `schemaVersion: 2`.
- **فاز ۵۰ — تست استرس شهر کامل و بیلد نهایی (`cityFinalStressCertification.ts` + `SkyIslandWaves9To10Layer3D.tsx` + `SkyIslandWaves9To10Panel.tsx`) ✅:** تست شهر حداکثر سطح با تمام تزئینات، بررسی Zero-Allocation و تأیید بیلد APK و Tauri Windows.

---

## الزامات فنی ثابت این مسیر

- ادغام غیراخلال‌گر آیتم‌های تزئینی؛ خرید تزئینات هرگز نباید سازه‌ها یا تم شهر را پاک یا ریست کند.
- حفظ کامل `schemaVersion: 2`، رندر `Zero-Allocation`، پاک‌سازی قطعی `dispose()` و پشتیبانی `prefersReducedMotion`.
