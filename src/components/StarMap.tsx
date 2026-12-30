import React from 'react';
import { ArrowRight, CheckCircle2, Lock, Orbit, Rocket, Sparkles } from 'lucide-react';
import { SOLAR_SYSTEM_BODIES, type SolarBodyConfig } from '../data/solarSystem';
import type { Colony, PlanetState, SeedSkin } from '../types/game';

interface StarMapProps {
  planet: PlanetState;
  seedSkin: SeedSkin;
  colonies: Colony[];
  isSaving: boolean;
  onColonize: (body: SolarBodyConfig) => void;
  onClose: () => void;
}

const ORBIT_ANGLES = [-36, 22, 148] as const;

export const StarMap: React.FC<StarMapProps> = ({
  planet,
  seedSkin,
  colonies,
  isSaving,
  onColonize,
  onClose,
}) => {
  const wisdom = planet.resources.wisdom;
  const power = planet.resources.power;
  const wisdomLabel = seedSkin.variables.wisdom.name;
  const powerLabel = seedSkin.variables.power.name;
  const energyLabel = seedSkin.variables.energy.name;
  const popLabel = seedSkin.variables.population.name;

  const totalColonyEnergy = colonies.reduce((sum, c) => sum + c.energyRateBonus, 0);
  const totalColonyPop = colonies.reduce((sum, c) => sum + c.populationRateBonus, 0);

  return (
    <div
      className="min-h-[calc(100vh-5rem)] pb-24 text-slate-100"
      style={{
        backgroundImage: [
          'radial-gradient(rgba(251, 191, 36, 0.08) 1px, transparent 1px)',
          'radial-gradient(circle at 50% 25%, rgba(126, 34, 206, 0.34), transparent 52%)',
          'radial-gradient(circle at 80% 78%, rgba(234, 88, 12, 0.2), transparent 50%)',
          'linear-gradient(180deg, #06030d 0%, #0e051d 100%)',
        ].join(', '),
        backgroundSize: '14px 14px, 100% 100%, 100% 100%, 100% 100%',
      }}
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* نوار بالای نقشه منظومه */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b-2 border-amber-400/35">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Orbit className="w-4 h-4" aria-hidden="true" />
              <span>نقشه منظومه شمسی و مستعمرات</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white drop-shadow-[1px_2px_0_#05030a]">
              منظومه «{planet.name}» ({1 + colonies.length} جرم تحت فرمان)
            </h1>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-extrabold text-amber-100 bg-[#1a0b33] hover:bg-[#2a1352] border-2 border-amber-400/65 rounded-xl shadow-[3px_3px_0px_#05030a] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
            <span>بازگشت به سیاره</span>
          </button>
        </div>

        {/* خلاصه تولید و شرایط استعمار */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-[#120724] border-2 border-[#05030a] ring-1 ring-purple-500/40 shadow-[4px_4px_0px_#05030a]">
            <div className="text-[11px] text-purple-300/80">{wisdomLabel} و {powerLabel} کنونی</div>
            <div className="text-sm sm:text-base font-extrabold text-amber-300 mt-1 tabular-nums">
              دانش {wisdom} · قدرت {power}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#120724] border-2 border-[#05030a] ring-1 ring-purple-500/40 shadow-[4px_4px_0px_#05030a]">
            <div className="text-[11px] text-purple-300/80">تولید خودکار مستعمرات (هر سال)</div>
            <div className="text-sm sm:text-base font-extrabold text-emerald-300 mt-1 tabular-nums">
              +{totalColonyEnergy} {energyLabel} · +{totalColonyPop} {popLabel}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#120724] border-2 border-[#05030a] ring-1 ring-purple-500/40 shadow-[4px_4px_0px_#05030a]">
            <div className="text-[11px] text-purple-300/80">مستعمرات فعال</div>
            <div className="text-sm sm:text-base font-extrabold text-white mt-1 truncate">
              {colonies.length === 0
                ? 'فقط سیاره مادری'
                : `${planet.name}، ${colonies.map((c) => c.name).join('، ')}`}
            </div>
          </div>
        </div>

        {/* نمایش مداری منظومه شمسی */}
        <section
          aria-label="مدار سیارات منظومه"
          className="relative overflow-hidden rounded-2xl bg-[#090313] border-[3px] border-[#05030a] ring-2 ring-purple-500/45 shadow-[8px_8px_0px_#05030a,0_22px_54px_rgba(126,34,206,0.45)] p-4 sm:p-6"
        >
          <div className="relative mx-auto w-full max-w-[440px] aspect-square flex items-center justify-center">
            {/* مدارهای هم‌مرکز */}
            {SOLAR_SYSTEM_BODIES.map((body, idx) => {
              const isColonized = colonies.some((c) => c.id === body.id);
              const isUnlocked = wisdom >= body.requiredWisdom && power >= body.requiredPower;
              const angleDeg = ORBIT_ANGLES[idx] ?? idx * 110;
              const angleRad = (angleDeg * Math.PI) / 180;
              const radiusPct = body.orbitSizePercent / 2;
              const leftPct = 50 + Math.cos(angleRad) * radiusPct;
              const topPct = 50 + Math.sin(angleRad) * radiusPct;

              return (
                <React.Fragment key={body.id}>
                  <div
                    aria-hidden="true"
                    className={`absolute rounded-full border border-dashed pointer-events-none ${
                      isColonized
                        ? 'border-amber-400/55'
                        : isUnlocked
                          ? 'border-purple-400/60'
                          : 'border-purple-500/25'
                    }`}
                    style={{
                      width: `${body.orbitSizePercent}%`,
                      height: `${body.orbitSizePercent}%`,
                    }}
                  />

                  {/* آیکون سیاره در مدار */}
                  <div
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-1"
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                    }}
                  >
                    <div
                      className={`relative w-11 h-11 sm:w-14 sm:h-14 rounded-full border-2 flex items-center justify-center transition-transform ${
                        isColonized
                          ? 'border-amber-300 scale-105'
                          : isUnlocked
                            ? 'border-purple-300'
                            : 'border-slate-700 opacity-75'
                      }`}
                      style={{
                        background: body.surfaceGradient,
                        boxShadow: isColonized
                          ? `0 0 22px ${body.accentColor}99`
                          : isUnlocked
                            ? `0 0 16px rgba(168, 85, 247, 0.7)`
                            : 'inset 0 0 14px rgba(0, 0, 0, 0.75)',
                      }}
                    >
                      {!isColonized && !isUnlocked && (
                        <Lock
                          className="w-4 h-4 text-slate-950 bg-amber-300/90 rounded-full p-0.5"
                          aria-hidden="true"
                        />
                      )}
                      {isColonized && (
                        <CheckCircle2
                          className="w-4 h-4 text-[#05030a] bg-emerald-400 rounded-full p-0.5 absolute -top-1 -right-1"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#05030a]/90 border border-purple-500/40 text-[10px] sm:text-xs font-extrabold text-amber-100 whitespace-nowrap shadow-[2px_2px_0px_#05030a]">
                      {body.name}
                    </span>
                  </div>
                </React.Fragment>
              );
            })}

            {/* سیاره اصلی در مرکز مدار */}
            <div className="relative z-10 flex flex-col items-center gap-1.5">
              <div
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border-[3px] border-amber-400 shadow-[0_0_32px_rgba(147,51,234,0.8),0_0_52px_rgba(249,115,22,0.45)]"
                style={{
                  background: `radial-gradient(circle at 30% 28%, ${seedSkin.accentColor}, ${seedSkin.primaryColor} 58%, #05030a 100%)`,
                }}
              />
              <span className="px-2.5 py-0.5 rounded bg-amber-400 text-[#05030a] border-2 border-[#05030a] text-[11px] sm:text-xs font-black whitespace-nowrap shadow-[2px_2px_0px_#05030a]">
                {planet.name} (مادری)
              </span>
            </div>
          </div>
        </section>

        {/* کارت‌های عملیات استعمار سیارات */}
        <section aria-label="عملیات سفر فضایی و استعمار" className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {SOLAR_SYSTEM_BODIES.map((body) => {
            const colonyRecord = colonies.find((c) => c.id === body.id);
            const isColonized = Boolean(colonyRecord);
            const hasWisdom = wisdom >= body.requiredWisdom;
            const hasPower = power >= body.requiredPower;
            const canColonize = !isColonized && hasWisdom && hasPower;

            return (
              <article
                key={body.id}
                className={`p-4 sm:p-5 rounded-2xl border-[3px] border-[#05030a] flex flex-col justify-between gap-4 shadow-[6px_6px_0px_#05030a] ${
                  isColonized
                    ? 'bg-[#170b2e] ring-2 ring-emerald-400/65'
                    : canColonize
                      ? 'bg-[#1e0b38] ring-2 ring-amber-400/80'
                      : 'bg-[#0e061b] ring-1 ring-purple-500/35'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-full border-2 border-[#05030a] shrink-0"
                        style={{ background: body.surfaceGradient }}
                      />
                      <div className="min-w-0">
                        <h2 className="text-base sm:text-lg font-black text-white truncate">
                          {body.name}
                        </h2>
                        <div className="text-[11px] font-semibold text-amber-300 truncate">
                          {body.subtitle}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-extrabold whitespace-nowrap shrink-0 ${
                        isColonized
                          ? 'bg-emerald-950 border-emerald-400 text-emerald-200'
                          : canColonize
                            ? 'bg-amber-950 border-amber-400 text-amber-200'
                            : 'bg-slate-900 border-slate-600 text-slate-300'
                      }`}
                    >
                      {isColonized ? 'استعمار شده' : canColonize ? 'آماده سفر' : 'قفل'}
                    </span>
                  </div>

                  <p className="text-xs text-purple-100/85 leading-relaxed">
                    {body.description}
                  </p>

                  <div className="p-3 rounded-xl bg-[#07030e] border border-purple-500/35 space-y-1.5 text-xs">
                    <div className="font-bold text-amber-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>بهره تولید خودکار مستعمره:</span>
                    </div>
                    <div className="text-emerald-300 font-bold tabular-nums">
                      +{body.energyRateBonus} {energyLabel} / سال · +{body.populationRateBonus} {popLabel} / سال
                    </div>
                    <div className="text-[11px] text-purple-300/75 tabular-nums">
                      ظرفیت اضافه: +{body.energyCapBonus} {energyLabel} · +{body.populationCapBonus} {popLabel}
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-purple-500/30">
                  <div className="grid grid-cols-2 gap-2 text-[11px] tabular-nums">
                    <div
                      className={`p-2 rounded-lg border ${
                        hasWisdom
                          ? 'bg-emerald-950/45 border-emerald-500/50 text-emerald-200'
                          : 'bg-[#090412] border-purple-500/35 text-purple-200/80'
                      }`}
                    >
                      <div>حد نصاب دانش</div>
                      <div className="font-extrabold mt-0.5">
                        {Math.min(wisdom, body.requiredWisdom)} / {body.requiredWisdom}
                      </div>
                    </div>
                    <div
                      className={`p-2 rounded-lg border ${
                        hasPower
                          ? 'bg-emerald-950/45 border-emerald-500/50 text-emerald-200'
                          : 'bg-[#090412] border-purple-500/35 text-purple-200/80'
                      }`}
                    >
                      <div>حد نصاب قدرت</div>
                      <div className="font-extrabold mt-0.5">
                        {Math.min(power, body.requiredPower)} / {body.requiredPower}
                      </div>
                    </div>
                  </div>

                  {isColonized ? (
                    <div className="min-h-[44px] w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-950/70 border-2 border-emerald-400/60 text-xs font-extrabold text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>مستعمره فعال و در حال تولید منابع</span>
                    </div>
                  ) : canColonize ? (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => onColonize(body)}
                      className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-black text-[#05030a] bg-amber-400 hover:bg-amber-300 border-2 border-[#05030a] rounded-xl shadow-[4px_4px_0px_#05030a] transition-colors whitespace-nowrap disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{isSaving ? 'در حال اعزام ناوگان...' : 'سفر فضایی و استعمار'}</span>
                    </button>
                  ) : (
                    <div className="min-h-[44px] w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#090412] border-2 border-purple-500/30 text-xs font-bold text-purple-300/70">
                      <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>نیازمند دانش و قدرت {body.requiredWisdom}</span>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </div>
  );
};
