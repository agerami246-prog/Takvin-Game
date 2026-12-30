import React, { useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Download,
  Flame,
  Globe2,
  Heart,
  Play,
  PlusCircle,
  Send,
  ShieldAlert,
  Sparkles,
  Swords,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  CUSTOM_BIOMES,
  CUSTOM_RACE_ARCHETYPES,
  MAX_SAVED_SCENARIOS,
  classifyScenarioDifficulty,
  evaluateScenarioEditorSummary,
  type CustomPlanetBiome,
  type CustomRaceArchetype,
  type CustomScenarioRuleset,
  type ScenarioDifficultyTag,
  type ScenarioEditorDraft,
  type ScenarioEditorState,
} from '../utils/scenarioEditorEngine';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  normalizeLanguage,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';

export interface ScenarioEditorPanelProps {
  editorState: ScenarioEditorState;
  language?: AppLanguage;
  onUpdateDraft: (
    patch: Partial<Omit<ScenarioEditorDraft, 'rules'>> & {
      rulesPatch?: Partial<CustomScenarioRuleset>;
    },
  ) => void;
  onSaveDraft: () => void;
  onPublishScenario: (scenarioId: string) => void;
  onImportShareCode: (shareCode: string) => void;
  onLikeCommunity: (scenarioId: string) => void;
  onActivateScenario: (scenarioId: string | null) => void;
  onDeleteScenario: (scenarioId: string) => void;
}

function getDifficultyMeta(
  difficulty: ScenarioDifficultyTag,
  lang: AppLanguage,
): { label: string; badgeClass: string } {
  switch (difficulty) {
    case 'relaxed':
      return {
        label: pickLocalizedText('آرامش‌بخش', 'Relaxed', lang),
        badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
      };
    case 'balanced':
      return {
        label: pickLocalizedText('متعادل', 'Balanced', lang),
        badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
      };
    case 'hardcore':
      return {
        label: pickLocalizedText('سخت و بی‌رحم', 'Hardcore', lang),
        badgeClass: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
      };
    case 'cataclysm':
      return {
        label: pickLocalizedText('فاجعه آخرالزمانی', 'Cataclysm', lang),
        badgeClass: 'border-rose-400/45 bg-rose-500/15 text-rose-200',
      };
  }
}

function getBiomeLabel(biome: CustomPlanetBiome, lang: AppLanguage): string {
  const match = CUSTOM_BIOMES.find((b) => b.id === biome);
  if (!match) return biome;
  return pickLocalizedText(match.nameFa, match.nameEn, lang);
}

function getArchetypeLabel(
  archetype: CustomRaceArchetype,
  lang: AppLanguage,
): string {
  const match = CUSTOM_RACE_ARCHETYPES.find((r) => r.id === archetype);
  if (!match) return archetype;
  return pickLocalizedText(match.nameFa, match.nameEn, lang);
}

export const ScenarioEditorPanel: React.FC<ScenarioEditorPanelProps> = ({
  editorState,
  language = 'fa',
  onUpdateDraft,
  onSaveDraft,
  onPublishScenario,
  onImportShareCode,
  onLikeCommunity,
  onActivateScenario,
  onDeleteScenario,
}) => {
  const activeLanguage = normalizeLanguage(language);
  const direction = getLanguageDirection(activeLanguage);
  const [shareCodeInput, setShareCodeInput] = useState('');

  const { draft, savedScenarios, communityScenarios, activeScenarioId } =
    editorState;
  const summary = evaluateScenarioEditorSummary(editorState);
  const liveDifficulty = classifyScenarioDifficulty(draft.rules);
  const liveDiffMeta = getDifficultyMeta(liveDifficulty, activeLanguage);

  const canSaveDraft =
    draft.title.trim().length >= 2 &&
    draft.planetName.trim().length >= 2 &&
    draft.raceName.trim().length >= 2 &&
    savedScenarios.length < MAX_SAVED_SCENARIOS;

  const handleImportSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = shareCodeInput.trim().toUpperCase();
    if (!trimmed) return;
    onImportShareCode(trimmed);
    setShareCodeInput('');
  };

  return (
    <section
      dir={direction}
      aria-label={pickLocalizedText(
        'کارگاه ساخت سناریو و سیاره سفارشی',
        'Custom Scenario & Planet Editor Studio',
        activeLanguage,
      )}
      className="w-full rounded-2xl border border-amber-400/30 bg-[#070d1c]/95 p-3.5 sm:p-4 text-slate-100 shadow-2xl space-y-4"
    >
      {/* 1. Worldwright Studio Header */}
      <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5 text-amber-300" aria-hidden={true} />
            </div>
            <div>
              <h2 className="text-sm font-black text-white leading-tight">
                {pickLocalizedText(
                  'کارگاه آفرینش جهان‌ها (سناریو و کد اشتراک)',
                  'Worldwright Studio (Custom Scenarios & Share Codes)',
                  activeLanguage,
                )}
              </h2>
              <p className="text-[11px] text-amber-200/90 font-semibold">
                {pickLocalizedText(summary.rankFa, summary.rankEn, activeLanguage)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-cyan-400/35 bg-cyan-500/15 text-[11px] font-bold text-cyan-200">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden={true} />
              {pickLocalizedText(
                summary.activeScenarioTitleFa,
                summary.activeScenarioTitleEn,
                activeLanguage,
              )}
            </span>
            {activeScenarioId !== null && (
              <button
                type="button"
                onClick={() => onActivateScenario(null)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 text-[11px] font-bold text-rose-200 transition"
              >
                <XCircle className="w-3.5 h-3.5" aria-hidden={true} />
                {pickLocalizedText('لغو سناریو', 'Clear Active', activeLanguage)}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-center">
            <div className="text-[10px] text-slate-400">
              {pickLocalizedText('ذخیره‌شده', 'Saved', activeLanguage)}
            </div>
            <div className="text-sm font-black text-amber-300">
              {formatLocalizedNumber(summary.savedCount, activeLanguage)} /{' '}
              {formatLocalizedNumber(MAX_SAVED_SCENARIOS, activeLanguage)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-center">
            <div className="text-[10px] text-slate-400">
              {pickLocalizedText('منتشرشده', 'Published', activeLanguage)}
            </div>
            <div className="text-sm font-black text-emerald-300">
              {formatLocalizedNumber(summary.publishedCount, activeLanguage)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-center">
            <div className="text-[10px] text-slate-400">
              {pickLocalizedText('دانلود جامعه', 'Downloads', activeLanguage)}
            </div>
            <div className="text-sm font-black text-cyan-300">
              {formatLocalizedNumber(summary.totalCommunityDownloads, activeLanguage)}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Planet, Race & Ruleset Builder */}
      <div className="rounded-xl border border-indigo-400/25 bg-slate-900/75 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-indigo-300" aria-hidden={true} />
            <h3 className="text-xs font-bold text-indigo-200">
              {pickLocalizedText(
                'طراحی سیاره، نژاد و قوانین سفارشی',
                'Planet, Race & Ruleset Builder',
                activeLanguage,
              )}
            </h3>
          </div>
          <span
            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${liveDiffMeta.badgeClass}`}
          >
            {pickLocalizedText('سطح چالش: ', 'Difficulty: ', activeLanguage)}
            {liveDiffMeta.label}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label className="space-y-1 text-[11px]">
            <span className="text-slate-300 block">
              {pickLocalizedText('عنوان سناریو', 'Scenario Title', activeLanguage)}
            </span>
            <input
              type="text"
              maxLength={32}
              value={draft.title}
              onChange={(e) => onUpdateDraft({ title: e.target.value })}
              placeholder={pickLocalizedText('مثلاً: عصر کیهان', 'e.g. Cosmic Dawn', activeLanguage)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-[11px]">
            <span className="text-slate-300 block">
              {pickLocalizedText('نام سیاره', 'Planet Name', activeLanguage)}
            </span>
            <input
              type="text"
              maxLength={24}
              value={draft.planetName}
              onChange={(e) => onUpdateDraft({ planetName: e.target.value })}
              placeholder={pickLocalizedText('مثلاً: نگین آبی', 'e.g. Azure Core', activeLanguage)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-[11px]">
            <span className="text-slate-300 block">
              {pickLocalizedText('نام نژاد آغازین', 'Starting Race Name', activeLanguage)}
            </span>
            <input
              type="text"
              maxLength={24}
              value={draft.raceName}
              onChange={(e) => onUpdateDraft({ raceName: e.target.value })}
              placeholder={pickLocalizedText('مثلاً: اخترجویان', 'e.g. Starborn', activeLanguage)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
            />
          </label>
        </div>

        {/* Biome Pills */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-300 flex items-center gap-1">
            <Globe2 className="w-3.5 h-3.5 text-emerald-300" aria-hidden={true} />
            {pickLocalizedText('زیست‌بوم سیاره', 'Planet Biome', activeLanguage)}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CUSTOM_BIOMES.map((biome) => {
              const selected = draft.biome === biome.id;
              return (
                <button
                  key={biome.id}
                  type="button"
                  onClick={() => onUpdateDraft({ biome: biome.id })}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                    selected
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-700/80 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {pickLocalizedText(biome.nameFa, biome.nameEn, activeLanguage)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Race Archetype Pills */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-300 flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-purple-300" aria-hidden={true} />
            {pickLocalizedText('کهن‌الگوی نژاد', 'Race Archetype', activeLanguage)}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CUSTOM_RACE_ARCHETYPES.map((arch) => {
              const selected = draft.raceArchetype === arch.id;
              return (
                <button
                  key={arch.id}
                  type="button"
                  onClick={() => onUpdateDraft({ raceArchetype: arch.id })}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                    selected
                      ? 'border-purple-400 bg-purple-500/20 text-purple-200'
                      : 'border-slate-700/80 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {pickLocalizedText(arch.nameFa, arch.nameEn, activeLanguage)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Ruleset Sliders & Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <label className="space-y-1 text-[11px]">
            <div className="flex items-center justify-between text-slate-300">
              <span>
                {pickLocalizedText('ضریب منابع', 'Resource Multiplier', activeLanguage)}
              </span>
              <span className="font-bold text-amber-300">
                {formatLocalizedNumber(draft.rules.resourceMultiplier, activeLanguage)}x
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={3.0}
              step={0.1}
              value={draft.rules.resourceMultiplier}
              onChange={(e) =>
                onUpdateDraft({
                  rulesPatch: { resourceMultiplier: Number(e.target.value) },
                })
              }
              className="w-full accent-amber-400"
            />
          </label>

          <label className="space-y-1 text-[11px]">
            <div className="flex items-center justify-between text-slate-300">
              <span className="inline-flex items-center gap-1">
                <Flame className="w-3 h-3 text-rose-400" aria-hidden={true} />
                {pickLocalizedText('بسآمد بلایا', 'Disaster Frequency', activeLanguage)}
              </span>
              <span className="font-bold text-rose-300">
                {formatLocalizedNumber(draft.rules.disasterFrequencyPercent, activeLanguage)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={draft.rules.disasterFrequencyPercent}
              onChange={(e) =>
                onUpdateDraft({
                  rulesPatch: { disasterFrequencyPercent: Number(e.target.value) },
                })
              }
              className="w-full accent-rose-400"
            />
          </label>

          <label className="space-y-1 text-[11px]">
            <div className="flex items-center justify-between text-slate-300">
              <span>
                {pickLocalizedText('طلای آغازین', 'Starting Gold', activeLanguage)}
              </span>
              <span className="font-bold text-yellow-300">
                {formatLocalizedNumber(draft.rules.startingGold, activeLanguage)}
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={5000}
              step={50}
              value={draft.rules.startingGold}
              onChange={(e) =>
                onUpdateDraft({
                  rulesPatch: { startingGold: Number(e.target.value) },
                })
              }
              className="w-full accent-yellow-400"
            />
          </label>

          <label className="space-y-1 text-[11px]">
            <div className="flex items-center justify-between text-slate-300">
              <span>
                {pickLocalizedText('سرعت رشد دائو', 'Dao Growth Rate', activeLanguage)}
              </span>
              <span className="font-bold text-cyan-300">
                {formatLocalizedNumber(draft.rules.daoGrowthRate, activeLanguage)}x
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={3.0}
              step={0.1}
              value={draft.rules.daoGrowthRate}
              onChange={(e) =>
                onUpdateDraft({
                  rulesPatch: { daoGrowthRate: Number(e.target.value) },
                })
              }
              className="w-full accent-cyan-400"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
          <button
            type="button"
            onClick={() =>
              onUpdateDraft({
                rulesPatch: { pvpEnabled: !draft.rules.pvpEnabled },
              })
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
              draft.rules.pvpEnabled
                ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                : 'border-slate-700 bg-slate-950/60 text-slate-300'
            }`}
          >
            <Swords className="w-3.5 h-3.5" aria-hidden={true} />
            {pickLocalizedText(
              draft.rules.pvpEnabled ? 'نبرد PvP: فعال' : 'نبرد PvP: غیرفعال',
              draft.rules.pvpEnabled ? 'PvP Combat: Enabled' : 'PvP Combat: Disabled',
              activeLanguage,
            )}
          </button>

          <button
            type="button"
            disabled={!canSaveDraft}
            onClick={onSaveDraft}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              canSaveDraft
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" aria-hidden={true} />
            {pickLocalizedText('ذخیره سناریو', 'Save Scenario', activeLanguage)}
          </button>
        </div>
      </div>

      {/* 3. My Saved Scenarios */}
      <div className="rounded-xl border border-slate-700/70 bg-slate-900/75 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-200">
            {pickLocalizedText('سناریوهای ذخیره‌شده من', 'My Saved Scenarios', activeLanguage)}
          </h3>
          <span className="text-[11px] text-slate-400">
            {formatLocalizedNumber(savedScenarios.length, activeLanguage)} /{' '}
            {formatLocalizedNumber(MAX_SAVED_SCENARIOS, activeLanguage)}
          </span>
        </div>

        {savedScenarios.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 p-3 text-center text-xs text-slate-400">
            {pickLocalizedText(
              'هنوز سناریویی ذخیره نکرده‌اید. از سازنده بالا استفاده کنید یا یک کد اشتراک وارد کنید.',
              'No saved scenarios yet. Build one above or import a share code below.',
              activeLanguage,
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {savedScenarios.map((scenario) => {
              const isActive = activeScenarioId === scenario.id;
              const diffMeta = getDifficultyMeta(scenario.difficulty, activeLanguage);
              return (
                <div
                  key={scenario.id}
                  className={`rounded-lg border p-2.5 space-y-2 transition ${
                    isActive
                      ? 'border-cyan-400/60 bg-cyan-950/25'
                      : 'border-slate-800 bg-slate-950/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-white">
                        {pickLocalizedText(scenario.titleFa, scenario.titleEn, activeLanguage)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {scenario.planetName} ({getBiomeLabel(scenario.biome, activeLanguage)}) •{' '}
                        {scenario.raceName} ({getArchetypeLabel(scenario.raceArchetype, activeLanguage)})
                      </div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${diffMeta.badgeClass}`}
                    >
                      {diffMeta.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] bg-slate-900/90 rounded px-2 py-1 border border-slate-800">
                    <span className="text-slate-400">
                      {pickLocalizedText('کد اشتراک:', 'Share Code:', activeLanguage)}
                    </span>
                    <code className="font-mono font-bold text-amber-300" dir="ltr">
                      {scenario.shareCode}
                    </code>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onActivateScenario(scenario.id)}
                      className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] font-bold transition ${
                        isActive
                          ? 'bg-cyan-600/40 text-cyan-200 border border-cyan-400/50'
                          : 'bg-cyan-600 hover:bg-cyan-500 text-white'
                      }`}
                    >
                      <Play className="w-3 h-3" aria-hidden={true} />
                      {pickLocalizedText('فعال‌سازی', 'Activate', activeLanguage)}
                    </button>

                    <button
                      type="button"
                      disabled={scenario.publishedToCommunity}
                      onClick={() => onPublishScenario(scenario.id)}
                      className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] font-bold transition ${
                        scenario.publishedToCommunity
                          ? 'bg-emerald-900/40 text-emerald-300 cursor-default border border-emerald-500/30'
                          : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                      }`}
                    >
                      <Send className="w-3 h-3" aria-hidden={true} />
                      {scenario.publishedToCommunity
                        ? pickLocalizedText('منتشرشده', 'Published', activeLanguage)
                        : pickLocalizedText('انتشار', 'Publish', activeLanguage)}
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteScenario(scenario.id)}
                      aria-label={pickLocalizedText('حذف', 'Delete', activeLanguage)}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded bg-rose-600/20 hover:bg-rose-600/40 text-rose-300 border border-rose-500/30 text-[11px] font-bold transition"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden={true} />
                      {pickLocalizedText('حذف', 'Delete', activeLanguage)}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Community Showcase & Share-Code Import */}
      <div className="rounded-xl border border-emerald-400/25 bg-slate-900/75 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-emerald-300" aria-hidden={true} />
            <h3 className="text-xs font-bold text-emerald-200">
              {pickLocalizedText(
                'ویترین جامعه و دریافت با کد اشتراک',
                'Community Showcase & Share-Code Import',
                activeLanguage,
              )}
            </h3>
          </div>
        </div>

        <form onSubmit={handleImportSubmit} className="flex gap-2">
          <input
            type="text"
            dir="ltr"
            value={shareCodeInput}
            onChange={(e) => setShareCodeInput(e.target.value)}
            placeholder="TKV-XXXX-XXXX"
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-1.5 font-mono text-xs text-amber-200 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 transition"
          >
            <Download className="w-3.5 h-3.5" aria-hidden={true} />
            {pickLocalizedText('وارد کردن کد', 'Import Code', activeLanguage)}
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {communityScenarios.map((scenario) => {
            const diffMeta = getDifficultyMeta(scenario.difficulty, activeLanguage);
            const isActive = activeScenarioId === scenario.id;
            return (
              <div
                key={scenario.id}
                className={`rounded-lg border p-2.5 flex flex-col justify-between space-y-2.5 ${
                  isActive
                    ? 'border-cyan-400/60 bg-cyan-950/25'
                    : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="text-xs font-bold text-white">
                      {pickLocalizedText(scenario.titleFa, scenario.titleEn, activeLanguage)}
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${diffMeta.badgeClass}`}
                    >
                      {diffMeta.label}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {pickLocalizedText('سازنده:', 'Author:', activeLanguage)}{' '}
                    <span className="text-slate-200">{scenario.authorName}</span>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {scenario.planetName} • {getBiomeLabel(scenario.biome, activeLanguage)}
                  </div>
                  <div className="text-[10px] font-mono text-amber-300/90" dir="ltr">
                    {scenario.shareCode}
                  </div>
                </div>

                <div className="space-y-2 pt-1.5 border-t border-slate-800/80">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Download className="w-3 h-3 text-cyan-300" aria-hidden={true} />
                      {formatLocalizedNumber(scenario.downloads, activeLanguage)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Heart className="w-3 h-3 text-rose-400" aria-hidden={true} />
                      {formatLocalizedNumber(scenario.likes, activeLanguage)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onLikeCommunity(scenario.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/30 text-rose-200 text-[11px] font-bold transition"
                    >
                      <Heart className="w-3 h-3" aria-hidden={true} />
                      {pickLocalizedText('پسند', 'Like', activeLanguage)}
                    </button>
                    <button
                      type="button"
                      onClick={() => onActivateScenario(scenario.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition"
                    >
                      <Play className="w-3 h-3" aria-hidden={true} />
                      {pickLocalizedText('اجرا', 'Play', activeLanguage)}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default ScenarioEditorPanel;
