---
mode: 'agent'
description: 'Execute one complete game development phase using the 5-stage Multi-Persona Agent Workshop protocol (with Mandatory Persona Loading & Pre-Flight Audit).'
---

You are running inside the **Agent Workshop**. Follow `.github/copilot-instructions.md`, `.github/agents/*.agent.md`, `CURRENT_STATE.md` (and `AGENTS.md` if present) strictly, and execute this phase sequentially without skipping any gate.

> **قانون خواندن نقشه راه (تمرکز و کاهش مصرف توکن):** در هر اجرا **فقط فایل نقشه راهِ مسیر فعال فعلی** را که در `CURRENT_STATE.md` ثبت شده بخوان (مثلاً `docs/roadmaps/02-terraforming-remaining.md`). هرگز همه‌ی فایل‌های پوشه‌ی `docs/roadmaps/` را هم‌زمان نخوان؛ تنها در صورت تغییر مسیر فعال پس از پایان کامل یک نقشه راه، به `docs/roadmaps/README.md` مراجعه کن.

### مرحله‌ی الزامی اول — بارگذاری و فعال‌سازی شخصیت‌های تیم (Mandatory Persona Loading)
**پیش از هرگونه کدنویسی یا حتی Pre-Flight Audit، عامل موظف است همه‌ی فایل‌های شخصیت زیر را بخواند و نقش هر ۴ شخصیت را تا پایان فاز هم‌زمان بر عهده بگیرد:**
1. **معمار گرافیک و عملکرد:** `.github/agents/graphics-performance-architect.agent.md`
2. **کارگردان هنری و تخصصی:** `.github/agents/art-lore-director.agent.md`
3. **متخصص UX موبایل و RTL:** `.github/agents/mobile-ux-rtl-specialist.agent.md`
4. **بازرس QA:** `.github/agents/qa-inspector.agent.md`
*(همچنین `.github/copilot-instructions.md` را برای قواعد مرجع مخزن مرور کن.)*

هیچ فازی نباید بدون خواندن این ۴ فایل و اعمال چک‌لیست هر شخصیت آغاز شود.

### Stage 0 — Pre-Flight Audit (Targeted Health Check)
Before writing new feature code, audit ONLY the components, stores, scenes, and modals directly touched by this phase and the immediate next phase in `CURRENT_STATE.md`:
1. **UI / Input Safety (متخصص UX موبایل و RTL):** Check for modal/backdrop click bubbling (`stopPropagation`), `z-index` clashes with HUD/bottom bars, RTL alignment, `44px` touch targets, and mobile viewport overlap.
2. **3D / WebGL Hygiene (معمار گرافیک و عملکرد):** Check for missing `dispose()` calls (geometries, materials, textures, RAF/observers), thermal preset compliance, `Zero-Allocation` loops, and any React state updates inside render loops.
3. **Art & Lore Consistency (کارگردان هنری و تخصصی):** Verify Low-Poly palette, lighting continuity, Persian literary/historical authenticity, and non-destructive cosmetics.
4. **Save & Upcoming-Phase Readiness (بازرس QA):** Verify `schemaVersion: 2` backward compatibility, `Number.isFinite` guards, and ensure shared interfaces/types won't block the next planned phase.
5. Fix any real pre-existing bug found in this touched slice before building the new feature; do NOT refactor unrelated files.

### Stage 1 — Architect (Plan & Branch)
1. Read `.github/copilot-instructions.md`, the 4 files in `.github/agents/`, `CURRENT_STATE.md`, and **ONLY the active roadmap file** linked in `CURRENT_STATE.md` (do NOT read other files in `docs/roadmaps/`).
2. Sync `main` (`git status`, preserve intentional untracked workshop files) and create a dedicated phase branch: `git checkout -b phase/<number>-<short-kebab-name>`. NEVER commit to `main`.
3. Write a concise 5-bullet implementation plan (including any Stage 0 fixes) mapped to the 4 agent personas.

### Stage 2 — Builder (Implementation)
1. Implement all requirements for the phase cleanly and modularly (`src/utils/*.ts` pure engines + thin React components).
2. Strictly preserve `schemaVersion: 2` backward compatibility, zero `NaN` (`Number.isFinite` + clamp), zero per-frame allocations / React state updates inside 3D render loops, and complete WebGL `dispose()` cleanup.
3. Add or update unit tests (`src/utils/__tests__/*.test.ts` / `src/components/__tests__/*.test.ts`) covering the new logic, edge cases, non-finite inputs, modal/click safety, and cleanup guarantees.

### Stage 3 — QA Reviewer (Mandatory Gate — بازرس QA)
Run ALL applicable checks and fix every single error before proceeding:
1. `npx tsc --noEmit` (0 errors)
2. `bun run test` / `npx vitest run` (all existing + new tests green, zero skipped/weakened tests)
3. `npm run build` (clean production build)

### Stage 4 — Archivist (Memory, Persona Report & Push)
1. Update `CURRENT_STATE.md` (keep under 40 lines) to reflect the completed phase, exact passing test file/test counts, and the exact next phase.
2. Commit and push the phase branch:
   `git add . && git commit -m "feat(phase-<number>): <short summary>" && git push -u origin HEAD`
3. NEVER merge into `main`. End with a short Persian summary including:
   - نام شاخه (`branch name`)، یافته‌ها/رفع باگ‌های Stage 0، فایل‌های تغییریافته، آمار دقیق تست‌ها/بیلد و موارد تست بصری در مرورگر.
   - **گزارش نقش شخصیت‌ها (الزامی):** در پایان گزارش، نقش، بررسی‌ها و تأیید هر ۴ شخصیت را به صورت صریح و مجزا ذکر کن:
     - **معمار گرافیک و عملکرد:** (وضعیت Zero-Allocation، پروفایل حرارتی، `dispose()` و FPS)
     - **کارگردان هنری و تخصصی:** (هماهنگی Low-Poly، نورپردازی/پالت، اصالت ادبی/تاریخی و فارسی‌سازی)
     - **متخصص UX موبایل و RTL:** (ایمنی لمسی `44px`، بدون `overflow-x`، مهار `stopPropagation`، `Back/Escape` و تراز RTL)
     - **بازرس QA:** (سازگاری `schemaVersion: 2`، نتیجه `npx tsc --noEmit`، تعداد فایل‌ها و تست‌های پاس‌شده، و نتیجه `npm run build`)

**گیت اجباری بررسی و اصلاح UI/UX (فقط در محدوده‌ی این فاز و نقاط اتصالش):**
- **موبایل و واکنش‌گرایی (360px تا 430px):** هیچ دکمه، کارت یا داکی از عرض صفحه بیرون نزند (`overflow-x` نداشته باشد)، روی عناصر دیگر نیفتد و حاشیه‌ی امن (`safe-area-inset`) رعایت شود.
- **خلوتی HUD و دید صحنه:** اگر دکمه یا ویجت جدیدی اضافه می‌شود، ردیف جدیدی روی HUD نسازد؛ در منو/دراور یا پنل جمع‌شونده (Collapsible) قرار بگیرد تا مرکز صفحه برای بازی باز بماند.
- **مودال‌ها و تعامل لمسی:** ارتفاع حداکثر `90dvh` با اسکرول داخلی روان، دکمه‌ی بستن واضح و اندازه‌ی لمسی مناسب (حداقل `44px`)، مهار `stopPropagation` روی پنل و پشتیبانی از دکمه‌ی Back / Escape.
- **تضاد رنگ، متن و جهت‌چین:** خوانایی متن روی پس‌زمینه، عدم شکستگی یا بریدگی برچسب‌ها، و تراز دقیق RTL (فارسی) و LTR (انگلیسی) بررسی و در صورت وجود ایراد، همان‌جا اصلاح شود.
- در گزارش پایان کار، یک خط کوتاه با عنوان «ممیزی UI/UX» بنویس که چه مواردی چک یا اصلاح شد.

**اصل سبک گیمیفیکیشن و «نگو، نشان بده» در فازهای عادی (`.github/agents/gamification-squad.md` و `.github/agents/show-dont-tell-squad.md`):**
- تمام پیام‌ها و برچسب‌های HUD باید خلاصه و حداکثر **۱ خط کوتاه** (و دکمه‌ها/کارت‌ها نهایتاً ۲ تا ۴ کلمه) باقی بمانند؛ از افزودن توضیح چندجمله‌ای روی صحنه یا شلوغ کردن نمایشگر موبایل خودداری شود و هر تغییر وضعیت مهم دست‌کم یک نشانه‌ی بصری (تغییر نور/شکل/حرکت/Pop-in با رعایت `Zero-Allocation`) یا افکت صوتی کوتاه داشته باشد (برای ممیزی عمیق‌تر از `.github/prompts/gamification-visual-audit.prompt.md` استفاده شود).

