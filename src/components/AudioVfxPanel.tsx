import React from 'react';
import {
  AudioEraTheme,
  AudioVfxSettings,
  getVfxPerformanceProfile,
  selectEraMusicTheme,
  SfxCueType,
  updateAudioVolumes,
  VfxIntensity,
} from '../utils/audioVfxEngine';

export interface AudioVfxPanelProps {
  settings: AudioVfxSettings;
  onUpdateSettings: (next: AudioVfxSettings) => void;
  onTestCue: (cue: SfxCueType) => void;
}

const ERA_ORDER: AudioEraTheme[] = ['genesis', 'medieval', 'industrial', 'galactic', 'ascended'];

const SFX_BUTTONS: { cue: SfxCueType; labelFa: string }[] = [
  { cue: 'city_ambient', labelFa: 'محیط شهر' },
  { cue: 'forge_hammer', labelFa: 'چکش آهنگری' },
  { cue: 'market_chime', labelFa: 'بازار' },
  { cue: 'war_horn', labelFa: 'شیپور جنگ' },
  { cue: 'dao_resonance', labelFa: 'طنین دائو' },
  { cue: 'ui_click', labelFa: 'کلیک رابط' },
];

const VFX_LEVELS: { intensity: VfxIntensity; labelFa: string }[] = [
  { intensity: 'off', labelFa: 'خاموش' },
  { intensity: 'low', labelFa: 'پایین' },
  { intensity: 'medium', labelFa: 'متوسط' },
  { intensity: 'high', labelFa: 'بالا' },
];

export const AudioVfxPanel: React.FC<AudioVfxPanelProps> = ({
  settings,
  onUpdateSettings,
  onTestCue,
}) => {
  const activeEraProfile = selectEraMusicTheme(settings.activeEraTheme);
  const activeVfxProfile = getVfxPerformanceProfile(settings.vfxIntensity);

  const handleVolumeChange = (
    key: 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'ambientVolume',
    value: number
  ) => {
    onUpdateSettings(updateAudioVolumes(settings, { [key]: value }));
  };

  const handleToggleMute = () => {
    onUpdateSettings(updateAudioVolumes(settings, { muted: !settings.muted }));
  };

  const handleSelectEra = (era: AudioEraTheme) => {
    onUpdateSettings({ ...settings, activeEraTheme: era });
  };

  const handleSelectVfx = (intensity: VfxIntensity) => {
    onUpdateSettings({ ...settings, vfxIntensity: intensity });
  };

  return (
    <div
      dir="rtl"
      className="rounded-xl border border-amber-500/30 bg-slate-900/90 p-3 text-slate-100 shadow-lg space-y-4 text-xs"
    >
      {/* 1. Audio Mixer */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-amber-300 text-sm">میکسر صدا و قطع/وصل</h3>
          <button
            type="button"
            onClick={handleToggleMute}
            className={`px-2.5 py-1 rounded-md font-semibold transition ${
              settings.muted
                ? 'bg-rose-600/80 text-white hover:bg-rose-500'
                : 'bg-emerald-600/80 text-white hover:bg-emerald-500'
            }`}
          >
            {settings.muted ? 'بی‌صدا (فعال)' : 'صدا روشن'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {[
            { key: 'masterVolume' as const, label: 'صدای کل', val: settings.masterVolume },
            { key: 'musicVolume' as const, label: 'موسیقی عصر', val: settings.musicVolume },
            { key: 'sfxVolume' as const, label: 'افکتهای صوتی', val: settings.sfxVolume },
            { key: 'ambientVolume' as const, label: 'صدای محیط شهر', val: settings.ambientVolume },
          ].map((item) => (
            <label
              key={item.key}
              className="flex flex-col gap-1 rounded-lg bg-slate-800/70 p-2 border border-slate-700/60"
            >
              <div className="flex items-center justify-between text-slate-200">
                <span>{item.label}</span>
                <span className="font-mono text-amber-300">{item.val}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={item.val}
                onChange={(e) => handleVolumeChange(item.key, Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>
          ))}
        </div>
      </section>

      {/* 2. Era Music Theme */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-amber-300 text-sm">موسیقی متناسب با عصر</h3>
          <span className="text-[11px] text-slate-300">
            {activeEraProfile.titleFa} • {activeEraProfile.moodFa} ({activeEraProfile.tempoBpm} BPM)
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ERA_ORDER.map((era) => {
            const profile = selectEraMusicTheme(era);
            const isSelected = settings.activeEraTheme === era;
            return (
              <button
                key={era}
                type="button"
                onClick={() => handleSelectEra(era)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs transition ${
                  isSelected
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200 font-bold'
                    : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {profile.titleFa}
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. SFX Soundboard */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-amber-300 text-sm">آزمایش افکتهای صوتی و دائو</h3>
          <span className="text-[11px] text-slate-400">
            تعداد پخش: {settings.cuePlayCount}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {SFX_BUTTONS.map((btn) => (
            <button
              key={btn.cue}
              type="button"
              onClick={() => onTestCue(btn.cue)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs transition ${
                settings.lastPlayedCue === btn.cue
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200 font-semibold'
                  : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-amber-400/50'
              }`}
            >
              {btn.labelFa}
            </button>
          ))}
        </div>
      </section>

      {/* 4. VFX Quality */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-amber-300 text-sm">تنظیمات افکتهای بصری</h3>
          <span className="text-[11px] text-slate-300">
            ذرات: {activeVfxProfile.maxParticles} | Bloom:{' '}
            {activeVfxProfile.bloomEnabled ? 'فعال' : 'غیرفعال'} | هاله دائو:{' '}
            {activeVfxProfile.daoAuraEnabled ? 'فعال' : 'غیرفعال'}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {VFX_LEVELS.map((lvl) => {
            const isSelected = settings.vfxIntensity === lvl.intensity;
            return (
              <button
                key={lvl.intensity}
                type="button"
                onClick={() => handleSelectVfx(lvl.intensity)}
                className={`py-1.5 rounded-lg border text-xs transition ${
                  isSelected
                    ? 'border-purple-400 bg-purple-500/25 text-purple-200 font-bold'
                    : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {lvl.labelFa}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default AudioVfxPanel;
