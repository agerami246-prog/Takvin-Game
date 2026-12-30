import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  CloudLightning,
  Crown,
  Flame,
  KeyRound,
  Lock,
  Mountain,
  ShieldAlert,
  Skull,
  Swords,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  HELL_LAYERS,
  getHellLayerByNumber,
  type HellEnvironmentalHazardType,
  type HellLayerSpec,
} from '../data/hellLayers';

export interface HellLayersModalProps {
  isOpen: boolean;
  /** آیا بازیکن هم‌اکنون در فضای سه‌بعدی دنیای جهنم حضور دارد؟ */
  isHellModeActive: boolean;
  /** آیا بذر فعلی سیاره ذاتاً بذر جهنمی است؟ */
  isNativeHellSeed: boolean;
  /** طبقه فعال فعلی بازیکن */
  activeLayerNumber: number;
  /** طبقه پیشنهادی اولیه هنگام باز شدن مودال */
  initialPreviewLayerNumber?: number;
  /** بالاترین طبقه بازشده (۱ تا ۸) */
  unlockedHellLayer: number;
  /** فهرست طبقات فتح‌شده */
  clearedHellLayers: number[];
  /** ورود به طبقه انتخاب‌شده در نقشه سه‌بعدی */
  onEnterLayer: (layer: HellLayerSpec) => void;
  /** شروع مستقیم نبرد با فرمانروای طبقه انتخاب‌شده */
  onChallengeLayer: (layer: HellLayerSpec) => void;
  /** بازگشت از دنیای جهنم به سطح سیاره (برای بذرهای غیرجهنمی) */
  onExitHell?: () => void;
  onClose: () => void;
}

function getHazardIcon(hazardType: HellEnvironmentalHazardType): React.ReactNode {
  switch (hazardType) {
    case 'ash_rain':
      return <Wind className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'molten_geysers':
    case 'molten_river':
      return <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'whispering_cinders':
      return <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'searing_chains':
      return <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'shadow_storm':
    case 'obsidian_eclipse':
      return <CloudLightning className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'fiery_throne':
      return <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

export const HellLayersModal: React.FC<HellLayersModalProps> = ({
  isOpen,
  isHellModeActive,
  isNativeHellSeed,
  activeLayerNumber,
  initialPreviewLayerNumber,
  unlockedHellLayer,
  clearedHellLayers,
  onEnterLayer,
  onChallengeLayer,
  onExitHell,
  onClose,
}) => {
  const clampedUnlocked = Math.max(1, Math.min(8, unlockedHellLayer));
  const [previewLayerNumber, setPreviewLayerNumber] = useState<number>(
    initialPreviewLayerNumber ?? activeLayerNumber,
  );

  useEffect(() => {
    if (!isOpen) return;
    setPreviewLayerNumber(initialPreviewLayerNumber ?? activeLayerNumber);
  }, [isOpen, initialPreviewLayerNumber, activeLayerNumber]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const selectedLayer = useMemo(
    () => getHellLayerByNumber(previewLayerNumber),
    [previewLayerNumber],
  );

  if (!isOpen) return null;

  const isSelectedUnlocked = selectedLayer.layerNumber <= clampedUnlocked;
  const isSelectedCleared = clearedHellLayers.includes(selectedLayer.layerNumber);
  const isAlreadyInsideSelected =
    isHellModeActive && selectedLayer.layerNumber === activeLayerNumber;
  const env = selectedLayer.environmentConfig;
  const boss = selectedLayer.demonBoss;

  const clearedCount = clearedHellLayers.length;

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hell-layers-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#0e070c] border border-white/12 shadow-[0_28px_80px_rgba(0,0,0,0.92)] overflow-hidden text-right"
      >
        {/* نوار عنوان مودال */}
        <header className="flex items-start sm:items-center justify-between gap-3 px-4 sm:px-5 py-3 sm:py-3.5 border-b border-white/10 bg-[#140910] shrink-0">
          <div className="min-w-0">
            <h2
              id="hell-layers-modal-title"
              className="text-base sm:text-lg font-black text-amber-100 leading-tight truncate"
            >
              قلمرو هشت‌گانه جهنم
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 tabular-nums leading-relaxed">
              <span>{clampedUnlocked.toLocaleString('fa-IR')} از ۸ طبقه باز</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>{clearedCount.toLocaleString('fa-IR')} طبقه فتح‌شده</span>
              <span className="hidden sm:inline mx-1.5" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline">برای آشنایی با داستان و شیاطین، هر طبقه را انتخاب کنید</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره طبقات جهنم"
            className="relative z-50 w-10 h-10 min-h-9 min-w-9 rounded-xl bg-white/5 hover:bg-white/12 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* بدنه دو ستونه: فهرست طبقات در راست و کتابچه داستان و شیاطین در چپ */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* ستون انتخاب طبقات ۱ تا ۸ */}
          <aside
            aria-label="فهرست طبقات جهنم"
            className="lg:col-span-4 border-b lg:border-b-0 lg:border-l border-white/10 bg-[#11080e] flex flex-col min-h-0 max-h-[28dvh] lg:max-h-none"
          >
            <div className="px-4 py-2.5 border-b border-white/8 text-xs font-bold text-slate-400 shrink-0">
              انتخاب طبقه برای پیش‌نمایش
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-white/6">
              {HELL_LAYERS.map((layer) => {
                const unlocked = layer.layerNumber <= clampedUnlocked;
                const cleared = clearedHellLayers.includes(layer.layerNumber);
                const selected = layer.layerNumber === selectedLayer.layerNumber;
                const isCurrentActive =
                  isHellModeActive && layer.layerNumber === activeLayerNumber;

                return (
                  <button
                    key={layer.layerNumber}
                    type="button"
                    onClick={() => setPreviewLayerNumber(layer.layerNumber)}
                    aria-current={selected ? 'true' : undefined}
                    className={`w-full text-right px-4 py-3 flex items-center gap-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-300 ${
                      selected
                        ? 'bg-white/[0.08] text-white'
                        : 'hover:bg-white/[0.04] text-slate-300'
                    }`}
                  >
                    {/* شماره طبقه با رنگ محیطی اختصاصی همان طبقه */}
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm font-black tabular-nums shrink-0 border transition-transform ${
                        selected ? 'scale-105' : ''
                      }`}
                      style={{
                        backgroundColor: unlocked
                          ? layer.environmentConfig.skyColor
                          : '#18181b',
                        borderColor: selected
                          ? layer.fireColor
                          : unlocked
                            ? `${layer.fireColor}66`
                            : 'rgba(255,255,255,0.1)',
                        color: unlocked ? layer.accentColor : '#71717a',
                      }}
                    >
                      {unlocked ? (
                        layer.layerNumber.toLocaleString('fa-IR')
                      ) : (
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs sm:text-[13px] font-bold truncate ${
                            selected
                              ? 'text-amber-100'
                              : unlocked
                                ? 'text-slate-100'
                                : 'text-slate-400'
                          }`}
                        >
                          {layer.name}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400 truncate">
                        <span className="truncate">{layer.demonBoss.name}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            cleared
                              ? 'text-emerald-300 font-semibold whitespace-nowrap'
                              : isCurrentActive
                                ? 'text-amber-300 font-semibold whitespace-nowrap'
                                : unlocked
                                  ? 'text-rose-300 whitespace-nowrap'
                                  : 'text-slate-500 whitespace-nowrap'
                          }
                        >
                          {cleared
                            ? 'فتح‌شده'
                            : isCurrentActive
                              ? 'طبقه فعال'
                              : unlocked
                                ? 'قابل ورود'
                                : 'قفل'}
                        </span>
                      </div>
                    </div>

                    {cleared && (
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </aside>

          {/* ستون پیش‌نمایش داستان، محیط و شیاطین نگهبان طبقه انتخاب‌شده */}
          <section
            aria-label="جزئیات و داستان طبقه انتخاب‌شده"
            className="lg:col-span-8 flex flex-col min-h-0 overflow-hidden bg-[#0c060a]"
          >
            <div className="flex-1 overflow-y-auto">
              {/* هدر جوی طبقه با طیف رنگی آسمان و زمین آن دنیا */}
              <div
                className="relative px-5 sm:px-6 pt-5 pb-5 border-b border-white/10"
                style={{
                  background: `radial-gradient(circle at 18% 18%, ${selectedLayer.fireColor}28 0%, transparent 56%), linear-gradient(150deg, ${env.skyColor} 0%, ${env.groundColor} 100%)`,
                }}
              >
                <div className="relative z-10 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-300">
                    <span style={{ color: selectedLayer.accentColor }} className="font-bold">
                      {selectedLayer.subtitle}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isSelectedCleared
                        ? 'فتح‌شده'
                        : isSelectedUnlocked
                          ? 'دروازه باز است'
                          : `نیازمند کلید طبقه ${(selectedLayer.layerNumber - 1).toLocaleString('fa-IR')}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      قدرت فرمانروا: {boss.power.toLocaleString('fa-IR')}
                    </span>
                  </div>

                  <h3 className="text-xl sm:text-2xl font-black text-white leading-snug [text-wrap:balance]">
                    {selectedLayer.name}
                  </h3>

                  <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed max-w-2xl">
                    {selectedLayer.description}
                  </p>
                </div>
              </div>

              {/* بخش‌های محتوایی کتابچه طبقه */}
              <div className="p-5 sm:p-6 space-y-6">
                {/* ۱. داستان و سرگذشت طبقه */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-200/90">
                    <BookOpen className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                    <span>داستان پیدایش و راز این طبقه</span>
                  </div>

                  <p className="text-sm text-slate-200 leading-8 font-normal">
                    {selectedLayer.storyLore}
                  </p>

                  <div className="pt-2 border-t border-white/8 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block mb-0.5">زندانیان این طبقه</span>
                      <span className="text-slate-200 leading-6">
                        {selectedLayer.imprisonedSouls}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block mb-0.5">حال‌وهوای سرزمین</span>
                      <span className="text-slate-200 leading-6">{env.atmosphereNote}</span>
                    </div>
                  </div>
                </div>

                <hr className="border-white/10" />

                {/* ۲. پیکربندی محیط و خطرات این طبقه */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-200/90">
                    <Mountain className="w-4 h-4 text-orange-300 shrink-0" aria-hidden="true" />
                    <span>اقلیم، رنگ جهان و خطر محیطی</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* پالت آسمان و زمین */}
                    <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3.5 space-y-3">
                      <div className="flex items-center gap-3">
                        <span
                          className="w-8 h-8 rounded-lg border border-white/20 shrink-0"
                          style={{ backgroundColor: env.skyColor }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] text-slate-400">رنگ و آسمان</div>
                          <div className="text-xs font-semibold text-slate-100 leading-snug">
                            {env.skyLabel}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 pt-2.5 border-t border-white/6">
                        <span
                          className="w-8 h-8 rounded-lg border border-white/20 shrink-0"
                          style={{
                            background: `linear-gradient(135deg, ${env.groundColor} 0%, ${env.groundAccentColor} 100%)`,
                          }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] text-slate-400">بافت و رنگ زمین</div>
                          <div className="text-xs font-semibold text-slate-100 leading-snug">
                            {env.groundLabel}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* خطر محیطی ویژه طبقه */}
                    <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3.5 space-y-2">
                      <div
                        className="flex items-center gap-2 text-xs font-black"
                        style={{ color: selectedLayer.accentColor }}
                      >
                        {getHazardIcon(env.hazardType)}
                        <span>خطر محیطی: {env.hazardName}</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-6">
                        {env.hazardDescription}
                      </p>
                    </div>
                  </div>
                </div>

                <hr className="border-white/10" />

                {/* ۳. فرمانروا و شیاطین نگهبان طبقه */}
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-200/90">
                      <Skull className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                      <span>فرمانروا و شیاطین نگهبان</span>
                    </div>
                    <div className="text-xs text-slate-400 tabular-nums">
                      <span>{selectedLayer.demonLabel}</span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>
                        لشکر نگهبان: {selectedLayer.minionCount.toLocaleString('fa-IR')} شیطان
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-3.5">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <h4 className="text-base font-black text-white leading-snug">
                          {boss.name}
                        </h4>
                        <div className="text-xs text-slate-400 mt-0.5">
                          <span>{boss.title}</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span style={{ color: selectedLayer.accentColor }}>{boss.race}</span>
                        </div>
                      </div>

                      <div className="text-left tabular-nums">
                        <div className="text-[11px] text-slate-400">قدرت نبرد</div>
                        <div
                          className="text-base font-black"
                          style={{ color: selectedLayer.fireColor }}
                        >
                          {boss.power.toLocaleString('fa-IR')}
                        </div>
                      </div>
                    </div>

                    <p className="text-xs sm:text-[13px] text-slate-200/95 leading-7">
                      {boss.lore}
                    </p>

                    {/* قدرت ویژه فرمانروا */}
                    <div className="pt-3 border-t border-white/8 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-black text-amber-200">
                        <Zap className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                        <span>قدرت ویژه: {boss.specialPowerName}</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-6">
                        {boss.specialPowerDescription}
                      </p>
                    </div>

                    {/* شرح نگهبانان زیر فرمان */}
                    <div className="pt-3 border-t border-white/8 text-xs text-slate-300 leading-6">
                      <span className="text-slate-400 font-semibold ml-1.5">
                        نگهبانان طبقه:
                      </span>
                      <span>{boss.guardianLegionLore}</span>
                    </div>
                  </div>
                </div>

                {/* ۴. پاداش فتح و کلید طبقه بعد */}
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 tabular-nums">
                  <div className="flex items-center gap-1.5 text-amber-200 font-semibold">
                    <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>غنیمت کلیدی: {selectedLayer.reward.keyName}</span>
                  </div>
                  <div className="text-slate-300">
                    <span>+{selectedLayer.reward.gold.toLocaleString('fa-IR')} طلا</span>
                    <span className="mx-1.5 text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span>+{selectedLayer.reward.diamonds.toLocaleString('fa-IR')} الماس</span>
                    <span className="mx-1.5 text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span>+{selectedLayer.reward.energy.toLocaleString('fa-IR')} انرژی</span>
                    <span className="mx-1.5 text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      +{selectedLayer.reward.heroPowerBonus.toLocaleString('fa-IR')} قدرت قهرمانان
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* نوار دکمه‌های اقدام پایین مودال */}
            <footer className="px-5 py-3.5 border-t border-white/10 bg-[#140910] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              {isSelectedUnlocked ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onEnterLayer(selectedLayer)}
                      className="min-h-[42px] px-4 py-2 rounded-xl font-black text-xs sm:text-sm text-slate-950 inline-flex items-center gap-2 transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
                      style={{
                        backgroundColor: selectedLayer.fireColor,
                      }}
                    >
                      <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {isAlreadyInsideSelected
                          ? `مشاهده طبقه ${selectedLayer.layerNumber.toLocaleString('fa-IR')} روی نقشه`
                          : `ورود به طبقه ${selectedLayer.layerNumber.toLocaleString('fa-IR')}`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onChallengeLayer(selectedLayer)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-amber-100 font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                    >
                      <Swords className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {isSelectedCleared
                          ? 'نبرد مجدد با فرمانروا'
                          : selectedLayer.layerNumber < 8
                            ? `نبرد برای کلید طبقه ${(selectedLayer.layerNumber + 1).toLocaleString('fa-IR')}`
                            : 'نبرد نهایی با ارباب تاریکی'}
                      </span>
                    </button>
                  </div>

                  {isHellModeActive && !isNativeHellSeed && onExitHell && (
                    <button
                      type="button"
                      onClick={onExitHell}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-transparent hover:bg-white/8 border border-white/12 text-slate-300 hover:text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      بازگشت به سطح سیاره
                    </button>
                  )}
                </>
              ) : (
                <div className="w-full flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-amber-200/90">
                    <Lock className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                    <span>
                      این طبقه قفل است. ابتدا فرمانروای طبقه{' '}
                      {(selectedLayer.layerNumber - 1).toLocaleString('fa-IR')} را شکست دهید تا
                      کلید آن را به دست آورید.
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPreviewLayerNumber(clampedUnlocked)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-amber-100 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    رفتن به طبقه {clampedUnlocked.toLocaleString('fa-IR')}
                  </button>
                </div>
              )}
            </footer>
          </section>
        </div>
      </div>
    </div>
  );
};
