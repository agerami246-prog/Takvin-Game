# Takvin: Architect of Planets — Repository Engineering Instructions

This repository implements **«تکوین: معمار سیارات» (Takvin: Architect of Planets)** — an offline-first 3D planet-building, civilization, and tactical strategy game targeting Android (Capacitor APK), Desktop (Tauri), and Web.

## Multi-Persona Agent Team (`.github/agents/`)
Every development phase is executed under the supervision of four specialized personas defined in `.github/agents/`:
1. **معمار گرافیک و عملکرد** — `.github/agents/graphics-performance-architect.agent.md`
2. **کارگردان هنری و تخصصی** — `.github/agents/art-lore-director.agent.md`
3. **متخصص UX موبایل و RTL** — `.github/agents/mobile-ux-rtl-specialist.agent.md`
4. **بازرس QA** — `.github/agents/qa-inspector.agent.md`

When executing a phase via `.github/prompts/run-phase.prompt.md`, load all four persona files first and report each persona's role and verification in the phase-end summary.

## Non-Negotiable Architecture Rules
- **Save Compatibility:** Preserve `schemaVersion: 2`. Every new persisted field must be optional with safe defaults on load.
- **Modular Pure Engines:** Put deterministic gameplay, math, hydrology, AI, combat, and layout engines in `src/utils/*.ts` with zero mandatory `window`/`document`/`WebGL` dependencies and `Number.isFinite` guards.
- **Performance & WebGL Hygiene:** Honor thermal presets (`ultra_cool` 30 FPS, `balanced` 45 FPS, `high_quality` 60 FPS), enforce zero per-frame allocations inside `requestAnimationFrame`/`useFrame`, and perform deterministic `.dispose()` cleanup. Do not rewrite `Planet3D.tsx` internals unless explicitly required.
- **Mobile Ergonomics & Persian RTL:** Use natural Persian (`fa-IR`) in RTL layout, `env(safe-area-inset-*)`, `min-w-[44px] min-h-[44px]` touch targets, `overscroll-behavior: contain`, pointer/wheel isolation from 3D canvases, `useHardwareBackDismiss`, and anti-overlap HUD layouts.
- **Offline-First Resilience:** Embedded local content must render and save immediately without blocking on Firebase/network calls.
- **Verification Gate:** Every phase must pass `npx tsc --noEmit`, `bun run test` (or `npx vitest run`), and `npm run build` with zero errors and zero skipped/weakened tests.
- **Roadmap Token Discipline:** Read `CURRENT_STATE.md` and ONLY the single active roadmap file linked there; do not load unrelated files from `docs/roadmaps/` at once.
