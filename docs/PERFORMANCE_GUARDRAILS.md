# قرارداد فنی و محافظت‌های پرفورمنس — «تکوین: معمار سیارات»

> **وضعیت:** قرارداد اجباری (Mandatory Contract)  
> **دامنه اجرا:** تمام فازهای آینده شامل **نقشه راه ۴ (جزیره شناور)**، **نقشه راه ۵ (محاصره ۵۰۰ یگانی)** و **نسخه ۳.۰**  
> **اهداف اجرایی:** اندروید موبایل (APK)، دسکتاپ (Tauri) و وب

این سند به‌عنوان گیت فنی و مرجع تصمیم‌گیری معماری برای تمام توسعه‌دهندگان و ماژول‌های جدید پروژه ثبت شده است. هر تغییر یا فیچری که یکی از بندهای زیر را نقض کند، نباید وارد شاخه اصلی شود.

---

## ۱. بودجه سخت موبایل (Hard Mobile Budget)

| شاخص | سقف مجاز (Hard Limit) | هدف مطلوب (Target) | مرجع پایش |
| --- | --- | --- | --- |
| **Draw Calls** | حداکثر **۱۰۰** | **۴۰ تا ۸۰** | `src/utils/devGpuBudgetMonitor.ts` (`MOBILE_DRAW_CALL_BUDGET = 100`) و `DevGpuBudgetPanel.tsx` |
| **Triangles** | حداکثر **۲۵۰K** (`250,000`) | زیر **۱۵۰K** در نمای استاندارد موبایل | `gl.info.render.triangles` درون `WebGLSceneLifecycleGuard.tsx` |
| **باندل اولیه (`index-*.js`)** | زیر **۱.۵MB** | حدود **۰.۵MB** با Code-Splitting | خروجی `npm run build` و `manualChunks` در `vite.config.ts` |
| **کانتکست WebGL فعال** | دقیقاً **۱** `<Canvas>` هم‌زمان | **۱** | `isSingleCanvasBlockedByOverlay` و `registerActiveWebGLCanvas` در `mobilePerformanceLockEngine.ts` |
| **نرخ فریم حرارتی** | `ultra_cool`: **30 FPS** / `balanced`: **45 FPS** / `high_quality`: **60 FPS** | پایداری بدون افت شدید حرارتی | `thermalPerformanceEngine.ts` و `framePacerEngine.ts` |

### قوانین الزامی تک‌کانتکست و پاک‌سازی (`dispose`)
- در کل اپلیکیشن، هنگام نمایش هر صحنه سه‌بعدی ثانویه (سیاه‌چال، جهنم، تالار قوانین، قبرستان، تناسخ، انجمن شکارچیان، هتل، تالار شورا، نبرد، ژنسیس یا معرفی کیهانی)، `<Canvas>` اصلی `Planet3D` یا بوم زیرین باید کاملاً unmount/suspend شود.
- تمام صحنه‌های مودال سه‌بعدی درون `World3DModalHost.tsx` باید به‌صورت انحصاری (Mutually Exclusive) رندر شوند تا هم‌زمان فقط یک صحنه فعال باشد.
- هر `<Canvas>` باید `<WebGLSceneLifecycleGuard sceneId="..." />` را درون خود مانت کند تا هنگام unmount:
  - تمام `BufferGeometry`، `Material` و تمام اسلات‌های `Texture` (و `uniforms` حاوی تکسچر، `scene.environment` و `scene.background`) از طریق `disposeThreeObjectGraph` به‌صورت یکتا و قطعی آزاد شوند.
  - `gl.renderLists?.dispose?.()` فراخوانی شود.
  - منابع اشتراکی صریحاً با `userData.sharedResource = true` علامت‌گذاری شوند تا توسط چرخه unmount تخریب نشوند.
- در پروفایل‌های `ultra_cool` و `balanced`، پایداری **Frame Time** اولویت بالاتری نسبت به رزولوشن، سایه و افکت‌های پس‌پردازش دارد.

---

## ۲. قانون نقشه راه ۴ — شهر سه‌بعدی جزیره شناور (Floating Island)

- **ادغام هندسه و تکسچر (اجباری):** تمام بناهای پرتکرار، خانه‌ها، برج‌ها، درختان، فانوس‌ها، ستون‌ها، حصارها و اجزای محیطی باید با **`InstancedMesh`** یا **`BatchedMesh`** همراه با **Texture Atlas** (یا Vertex Color / پالت یکپارچه) رندر شوند تا سقف ۱۰۰ Draw Call نقض نشود.
- **ممنوعیت Dynamic Shadow Map سنگین در هر فریم:**
  - به‌روزرسانی سایه‌های پویا برای انبوه بناها و اجزای ایستا در هر فریم مجاز نیست.
  - در پروفایل `ultra_cool` سایه‌ها خاموش می‌مانند؛ در حالت‌های بالاتر نیز ترجیح با سایه ایستا/Baked، Contact Shadow سبک یا به‌روزرسانی محدود نور اصلی است.
- **کنترل افکت شیشه‌ای HUD (`backdrop-filter`):**
  - بلور زنده (`backdrop-filter: blur(...)`) فقط زمانی مجاز است که هر سه شرط برقرار باشد:
    1. `thermalPresetId === 'high_quality'`
    2. `graphicsQuality === 'high'`
    3. `prefersReducedMotion === false`
  - در پروفایل‌های متوسط/پایین (`balanced`، `ultra_cool`، `graphicsQuality !== 'high'`) یا حالت `prefers-reduced-motion: reduce`، بلور زنده از طریق `resolveBackdropBlurMode` و ویژگی `data-hud-blur="off"` خاموش شده و با پس‌زمینه نیمه‌شفاف سبک `rgba(...)` در `src/index.css` جایگزین می‌شود.
- **استاندارد دارایی هیبرید (Hybrid 3D):** مدل‌های `.glb` اختیاری باید حداکثر `<= 500 KB` باشند و همیشه Fallback رویه‌ای (Procedural Low-Poly) سبک داشته باشند تا هیچ بنا یا موجودی نامرئی رندر نشود.
- **ایزوله‌سازی چیدمان موبایل:** قواعد فوق نباید چیدمان RTL موبایل (`360px–430px`)، نواحی امن (`env(safe-area-inset-*)`) یا اهداف لمسی حداقل `44x44px` را تغییر دهند.

---

## ۳. قانون نقشه راه ۵ — محاصره ۵۰۰ یگانی (Real-Time Tactical Siege)

- **ساختار داده مسطح (SoA با `Float32Array`):**
  - وضعیت یگان‌ها (مختصات، سرعت، جهت، جان، شناسه تیم/دسته، فاز انیمیشن، شعاع برخورد) باید به‌صورت **Structure of Arrays (SoA)** روی آرایه‌های تایپ‌شده (`Float32Array`، `Uint16Array`، `Uint8Array`) ذخیره شود.
  - استفاده از آرایه آبجکت‌های OOP سنگین در حلقه شبیه‌سازی و آپدیت فریم به‌فریم ممنوع است.
- **انتقال محاسبات سنگین به Web Worker:**
  - محاسبات **Flow Field**، یافتن مسیر، تصمیم‌گیری گروهی **AI** و تفکیک/برخورد (Steering / Separation) باید به **Web Worker** منتقل شوند.
  - تبادل داده بین Worker و Main Thread باید به‌صورت **دسته‌ای (Batch)** و با **`Transferable`** (`ArrayBuffer`) و **حداکثر ۱ بار در هر فریم** انجام شود (ممنوعیت `postMessage` مجزا به ازای هر یگان).
- **رندر و انیمیشن GPU-محور یگان‌ها:**
  - تمام یگان‌ها باید با **`InstancedMesh`** رندر شوند.
  - انیمیشن حرکت/حمله/توقف باید از طریق **Vertex Shader** یا **VAT (Vertex Animation Texture)** پیاده‌سازی شود.
  - **ممنوعیت قطعی:** ساخت ۵۰۰ نمونه مجزای `SkinnedMesh` یا اسکلت CPU-محور مجزا در صحنه کاملاً ممنوع است.
- **بودجه یکپارچه:** صحنه `TacticalSiege3D` نیز تحت همان سقف **Draw Calls <= 100** و **Triangles <= 250K** و تک‌کانتکست WebGL باقی می‌ماند.

---

## ۴. آستانه ورود به Rust/Wasm

- معماری پیش‌فرض پروژه تا زمان عبور از آستانه زیر، **TypeScript بهینه‌شده + Typed Arrays + Web Worker** است تا پیچیدگی build/APK/Tauri و overhead ارتباطی بی‌دلیل اضافه نشود.
- **تنها شرایط مجاز برای انتقال به Rust/Wasm:**
  1. عبور واقعی از **۲٬۰۰۰ یگان هم‌زمان** در شبیه‌سازی بلادرنگ، **یا**
  2. نیاز به **فیزیک برخورد متراکم (Dense Collision / Spatial Solver)** که پس از انتقال به Worker و SoA همچنان بودجه Frame Time موبایل را نقض کند.
- **قانون معماری در صورت ورود:**
  - صرفاً هسته محاسباتی خالص (Math / Spatial Grid / Flow Field / Solver) به ماژول Wasm منتقل شود؛ UI، WebGL، Three.js و State اصلی در React/TypeScript باقی می‌مانند.
  - ارتباط با Wasm باید فقط از طریق **Batch FFI** روی حافظه مشترک/خطی (`Float32Array` view روی `WebAssembly.Memory`) باشد؛ فراخوانی FFI تک‌یگانی در حلقه ممنوع است.

---

## ۵. قفل ذخیره، ایزوله‌سازی و Zero-Allocation

### قفل ذخیره‌سازی و سازگاری عقب‌رو
- **حفظ `schemaVersion: 2`:** هیچ فازی حق شکستن، ریست کردن یا مهاجرت تخریبی از `schemaVersion: 2` را ندارد. تمام فیلدهای جدید ذخیره‌سازی باید اختیاری (Optional) و دارای مقدار پیش‌فرض ایمن هنگام بارگذاری باشند.
- **مقیدسازی کلیدها (`saveId` / `realmId`):** تمام داده‌های ذخیره‌سازی و کش‌های محلی باید به `saveId` (و در صورت نیاز `realmId`) مقید شوند تا بین دنیاها/پروفایل‌ها نشت داده یا تداخل رخ ندهد.
- **لایه IndexedDB برای داده‌های حجیم:** کش‌های حجیم و داده‌های چندسیاره‌ای/میدان‌های نقشه باید از طریق لایه ناهم‌زمان `src/utils/takvinIndexedDbStorage.ts` (با Fallback ایمن حافظه‌ای برای Vitest و مرورگرهای فاقد IndexedDB) ذخیره شوند تا فشار نوشتن هم‌زمان از روی `localStorage` و رشته اصلی CPU موبایل برداشته شود.
- **پاک‌سازی کامل:** هر کش جدید باید به چرخه `clearSaveLocalCaches` / `clearSaveLocalCachesAsync` در `src/services/gameService.ts` متصل شود تا هنگام ریست دنیا هیچ داده یتیمی باقی نماند.
- **مرج غیرمخرب و آفلاین‌محور:** خریدهای تزئینی/آرایشی باید بدون حذف یا ریست کردن ساختارها و تم‌های فعلی شهر ادغام شوند، و محتوای محلی (داستان، آموزش، هتل، فروشگاه‌ها، گوی‌های قانون و ایران‌شهر) بدون انتظار برای شبکه/Firebase رندر و به‌صورت محلی ذخیره شوند.

### قانون Zero-Allocation در حلقه‌های انیمیشن
- درون **`useFrame`**، **`requestAnimationFrame`**، حلقه‌های ذرات، پرسه موجودات و محاسبات Flow Field:
  - تخصیص شیء جدید (`new THREE.Vector3()`, `new THREE.Matrix4()`, `new THREE.Color()`, `{}`, `[]`, closureهای جدید) **ممنوع** است؛ از متغیرها/ساختارهای scratch از پیش تخصیص‌داده‌شده، Object Pool و جهش درجا (`in-place`) استفاده شود.
  - فراخوانی **`React setState`** درون حلقه‌های انیمیشن **ممنوع** است؛ به‌روزرسانی ابزارهای پایش زنده (مانند `DevGpuBudgetPanel.tsx`) باید فقط از طریق ساختار تغییرپذیر و خوانش دوره‌ای کند (`setInterval`) مستقیم روی DOM ref انجام شود.
  - هر ورودی عددی در موتورهای خالص (`src/utils/*.ts`) باید با `Number.isFinite` محافظت و clamp شود تا `NaN`، `Infinity` یا اعداد منفی هرگز وضعیت بازی یا ماتریس‌های سه‌بعدی را خراب نکنند.

---

## چک‌لیست پذیرش فاز (Definition of Done)

- [ ] پایبندی به سقف `Draw Calls <= 100` (هدف ۴۰ تا ۸۰) و `Triangles <= 250K` در `DevGpuBudgetPanel`
- [ ] حجم باندل اولیه (`index-*.js`) زیر `1.5MB` و بدون هشدار `[INEFFECTIVE_DYNAMIC_IMPORT]`
- [ ] فقط ۱ `<Canvas>` فعال در هر لحظه و وجود `WebGLSceneLifecycleGuard` برای `dispose()` قطعی
- [ ] رعایت گیت حرارتی `backdrop-filter` (`data-hud-blur`) بدون تغییر در چیدمان RTL موبایل (`360px–430px`)
- [ ] عدم تخصیص شیء جدید و عدم فراخوانی `setState` درون `useFrame` / `requestAnimationFrame`
- [ ] حفظ سازگاری کامل `schemaVersion: 2`، قید `saveId`/`realmId` و اتصال پاک‌سازی به `clearSaveLocalCaches`
- [ ] اجرای موفق `npx tsc --noEmit`، `bun run test` (یا `npx vitest run`) و `npm run build` با **۰ خطا** و **۰ شکست**
