# پرتره‌های ایران‌شهر (`portraits/`)

این پوشه محل قرارگیری فایل‌های تصویر پرتره دوبعدی برای شخصیت‌های ادبی، تاریخی و اسطوره‌ای سیاره ایران‌شهر است.

> تمام پرتره‌ها با `object-cover object-top` و `loading="lazy"` رندر می‌شوند تا تاج، شاخ و کلاه‌خود در قاب موبایل بریده نشوند. کامپوننت `IranShahrPortraitBadge.tsx` قبل از ساخت `<img>` وضعیت موجودیت (`isAvailable`) را بررسی می‌کند تا برای فایل‌های آپلودنشده هیچ درخواست شبکه 404 ارسال نشود.

## وضعیت فایل‌های موجود روی دیسک (۱۰ فایل فعال — `isLoaded: true`)

### پرتره‌های اصلی ایران‌شهر (`src/utils/iranShahrAssetLoaderEngine.ts`)
- `cyrus.png` — کوروش بزرگ
- `rostam.png` — رستم دستان
- `khajeh_nasir.png` — خواجه نصیرالدین طوسی
- `ferdowsi.png` — حکیم فردوسی
- `saadi.png` — شیخ اجل سعدی
- `rumi.png` — مولانا جلال‌الدین
- `hafez.png` — لسان‌الغیب حافظ
- `simurgh.png` — سیمرغ
- `master_architect.png` — معمار شهر

### پرتره رویداد «دژ و دیو سپید» و نژاد `race_20`
- `white_demon.png` — دیو سپید مازندران (`white_demon_cave` و `race_20`)

## پرتره‌های ثبت‌شده و متصل‌شده با Fallback امن (هنوز روی دیسک نیستند — `isLoaded: false`)

به‌محض آپلود هر یک از فایل‌های زیر در این پوشه، کافی است `isAvailable` و `isLoaded` در `src/utils/iranShahrAssetLoaderEngine.ts` (و در `src/components/HeroAvatar.tsx` برای `siavash` و `zal`) روی `true` قرار گیرد:

### پرتره دانشگاه جندی‌شاپور و بحران‌های سلامت
- `gundishapur_sage.png` — حکیم و درمانگر جندی‌شاپور

### پرتره‌های قهرمانان اسطوره‌ای (شاهنامه / `HeroAvatar.tsx`)
- `siavash.png` — سیاوش
- `zal.png` — زال زر

### پرتره‌های قهرمانان اسطوره‌ای در `src/utils/iranShahrMythicHeroesEngine.ts`
- `kaveh.png` — کاوه آهنگر
- `arash.png` — آرش کمانگیر

> مسیر خوانده‌شده در کد: `/assets/iran_shahr/portraits/{filename}`
