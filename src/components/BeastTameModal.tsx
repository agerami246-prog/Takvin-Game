import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Flame, Shield, Sparkles, Swords, X } from 'lucide-react';
import type { Hero, SeedSkin, TamedBeastItem } from '../types/game';
import type { TameableBeastTarget } from '../data/wildlifeEconomy';
import { resolveHeroDisplayRaceProfile } from '../utils/heroRaceSyncEngine';

export interface BeastTameModalProps {
  target: TameableBeastTarget | null;
  seedSkin: SeedSkin;
  heroes: Hero[];
  gold: number;
  energy: number;
  diamonds: number;
  tamedBeasts: TamedBeastItem[];
  onTameBeast: (
    target: TameableBeastTarget,
    heroId: string,
  ) => { ok: boolean; error?: string };
  onClose: () => void;
}

export const BeastTameModal: React.FC<BeastTameModalProps> = ({
  target,
  seedSkin,
  heroes,
  gold,
  energy,
  diamonds,
  tamedBeasts,
  onTameBeast,
  onClose,
}) => {
  const sortedHeroes = useMemo(
    () => [...heroes].sort((a, b) => b.power - a.power),
    [heroes],
  );
  const [selectedHeroId, setSelectedHeroId] = useState<string>('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!target) {
      setFeedback(null);
      return;
    }
    setFeedback(null);
    if (sortedHeroes.length > 0) {
      setSelectedHeroId((prev) =>
        sortedHeroes.some((h) => h.id === prev) ? prev : sortedHeroes[0].id,
      );
    } else {
      setSelectedHeroId('');
    }
  }, [target, sortedHeroes]);

  useEffect(() => {
    if (!target) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [target, onClose]);

  if (!target) return null;

  const existingTame = tamedBeasts.find((item) => item.beastKey === target.beastKey);
  const selectedHero = sortedHeroes.find((h) => h.id === selectedHeroId) ?? sortedHeroes[0] ?? null;

  const hasGold = gold >= target.goldCost;
  const hasEnergy = energy >= target.energyCost;
  const hasDiamonds = diamonds >= target.diamondCost;
  const canAfford = hasGold && hasEnergy && hasDiamonds;
  const canTame = Boolean(selectedHero) && !existingTame && canAfford;

  const isMythic = Boolean(target.isMythicSpecial);

  const handleConfirmTame = () => {
    if (!selectedHero || existingTame) return;
    const result = onTameBeast(target, selectedHero.id);
    if (result.ok) {
      setFeedback({
        ok: true,
        text: `${target.emoji} ${target.name} با موفقیت رام شد و به عنوان همراه به «${selectedHero.name}» (+${target.powerBonus.toLocaleString('fa-IR')} قدرت) پیوست!`,
      });
    } else {
      setFeedback({
        ok: false,
        text: result.error || 'امکان رام کردن این موجود در حال حاضر وجود ندارد.',
      });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`رام کردن ${target.name}`}
      dir="rtl"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md max-h-[88dvh] overflow-y-auto overscroll-contain rounded-2xl border-2 p-4 sm:p-5 space-y-4 shadow-[0_24px_60px_rgba(0,0,0,0.9)] text-right ${
          isMythic
            ? 'bg-[#170907] border-orange-400/75'
            : 'bg-[#0c1424] border-emerald-400/65'
        }`}
      >
        {/* سرصفحه موجود */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-12 h-12 rounded-2xl border flex items-center justify-center text-2xl shrink-0 ${
                isMythic
                  ? 'bg-orange-500/20 border-orange-400/70 shadow-[0_0_20px_rgba(249,115,22,0.35)]'
                  : 'bg-emerald-500/20 border-emerald-400/60 shadow-[0_0_16px_rgba(16,185,129,0.28)]'
              }`}
            >
              <span aria-hidden="true">{target.emoji}</span>
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 text-[10px] font-extrabold text-amber-300">
                {isMythic ? (
                  <>
                    <Flame className="w-3 h-3 text-orange-400" aria-hidden="true" />
                    <span>موجود خاص و افسانه‌ای سیاره</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                    <span>حیوان وحشی زیست‌بوم</span>
                  </>
                )}
              </div>
              <h3 className="text-base font-black text-white truncate">
                {target.name}
              </h3>
              <p className="text-xs text-slate-300/90 leading-relaxed">
                {target.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="بستن"
            onClick={onClose}
            className="relative z-50 w-10 h-10 min-h-9 min-w-9 inline-flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* پاداش قدرت همراه */}
        <div
          className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
            isMythic
              ? 'bg-[#220d08] border-orange-500/45'
              : 'bg-[#08101c] border-emerald-500/40'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-extrabold text-amber-200">
            <Swords className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>افزایش دائمی قدرت قهرمان همراه:</span>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-400/60 text-sm font-black text-amber-300 tabular-nums shrink-0">
            +{target.powerBonus.toLocaleString('fa-IR')} ⚔️
          </span>
        </div>

        {existingTame ? (
          <div className="rounded-xl bg-emerald-950/75 border border-emerald-400/65 p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-black text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>این موجود قبلاً رام شده است!</span>
            </div>
            <p className="text-xs text-emerald-100/90 leading-relaxed">
              {target.emoji} {target.name} هم‌اکنون به عنوان همراه وفادار کنار قهرمان{' '}
              <strong className="text-amber-200">«{existingTame.heroName}»</strong> می‌جنگد و{' '}
              <strong className="text-amber-300">+{existingTame.powerBonus.toLocaleString('fa-IR')}</strong> قدرت رزمی به او بخشیده است.
            </p>
          </div>
        ) : (
          <>
            {/* هزینه منابع مورد نیاز */}
            <div className="rounded-xl bg-black/40 border border-white/15 p-3.5 space-y-2 text-xs tabular-nums">
              <div className="font-extrabold text-slate-200">
                منابع مورد نیاز برای رام کردن و ایجاد پیوند:
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div
                  className={`rounded-lg border px-2.5 py-2 flex flex-col gap-0.5 ${
                    hasGold
                      ? 'bg-amber-950/40 border-amber-400/40 text-amber-200'
                      : 'bg-rose-950/55 border-rose-500/60 text-rose-200'
                  }`}
                >
                  <span className="text-[10px] opacity-80">سکه طلا</span>
                  <span className="font-black">
                    🪙 {target.goldCost.toLocaleString('fa-IR')}
                  </span>
                </div>

                <div
                  className={`rounded-lg border px-2.5 py-2 flex flex-col gap-0.5 ${
                    hasEnergy
                      ? 'bg-emerald-950/40 border-emerald-400/40 text-emerald-200'
                      : 'bg-rose-950/55 border-rose-500/60 text-rose-200'
                  }`}
                >
                  <span className="text-[10px] opacity-80 truncate">
                    {seedSkin.variables.energy.name}
                  </span>
                  <span className="font-black">
                    ⚡ {target.energyCost.toLocaleString('fa-IR')}
                  </span>
                </div>

                {target.diamondCost > 0 && (
                  <div
                    className={`rounded-lg border px-2.5 py-2 flex flex-col gap-0.5 ${
                      hasDiamonds
                        ? 'bg-cyan-950/40 border-cyan-400/40 text-cyan-200'
                        : 'bg-rose-950/55 border-rose-500/60 text-rose-200'
                    }`}
                  >
                    <span className="text-[10px] opacity-80">الماس کهکشانی</span>
                    <span className="font-black">
                      💎 {target.diamondCost.toLocaleString('fa-IR')}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* انتخاب قهرمان میزبان همراه */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-white flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                  <span>انتخاب قهرمان دریافت‌کننده همراه:</span>
                </span>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {sortedHeroes.length.toLocaleString('fa-IR')} قهرمان
                </span>
              </div>

              {sortedHeroes.length === 0 ? (
                <div className="rounded-xl bg-rose-950/50 border border-rose-500/50 p-3 text-xs text-rose-100 leading-relaxed">
                  هنوز هیچ قهرمانی در ارتش شما حضور ندارد! ابتدا از طریق کارت‌های رویداد یا استخدام قهرمان، یک قهرمان به دست آورید تا بتوانید حیوانات را به عنوان همراه به او بسپارید.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
                  {sortedHeroes.map((hero) => {
                    const isPicked = selectedHero?.id === hero.id;
                    const companionCount = tamedBeasts.filter((b) => b.heroId === hero.id).length;
                    return (
                      <button
                        key={hero.id}
                        type="button"
                        onClick={() => setSelectedHeroId(hero.id)}
                        className={`w-full rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-right transition-all cursor-pointer ${
                          isPicked
                            ? 'bg-amber-400/18 border-amber-400 text-white shadow-[0_0_12px_rgba(251,191,36,0.25)]'
                            : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate flex items-center gap-1.5">
                            <span>{hero.name}</span>
                            {companionCount > 0 && (
                              <span className="text-[10px] font-bold text-emerald-300 bg-emerald-950/80 border border-emerald-500/40 px-1.5 py-0.2 rounded-md">
                                🐾 {companionCount.toLocaleString('fa-IR')} همراه
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {hero.heroClass} · {resolveHeroDisplayRaceProfile(hero).persianName}
                          </div>
                        </div>
                        <div className="text-xs font-black text-amber-300 tabular-nums shrink-0">
                          ⚔️ {hero.power.toLocaleString('fa-IR')}
                          {isPicked && (
                            <span className="text-emerald-300 mr-1">
                              ← {(hero.power + target.powerBonus).toLocaleString('fa-IR')}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {feedback && (
          <div
            role="status"
            className={`rounded-xl border px-3 py-2 text-xs font-bold leading-relaxed ${
              feedback.ok
                ? 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200'
                : 'bg-rose-950/80 border-rose-400/60 text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {!existingTame && (
          <button
            type="button"
            disabled={!canTame}
            onClick={handleConfirmTame}
            className={`min-h-[46px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-black text-sm transition-all ${
              canTame
                ? isMythic
                  ? 'bg-gradient-to-r from-orange-400 via-amber-400 to-yellow-300 hover:from-orange-300 hover:to-yellow-200 text-slate-950 shadow-lg cursor-pointer active:scale-95'
                  : 'bg-gradient-to-r from-emerald-400 to-cyan-300 hover:from-emerald-300 hover:to-cyan-200 text-slate-950 shadow-lg cursor-pointer active:scale-95'
                : 'bg-slate-800 text-slate-400 cursor-not-allowed'
            }`}
          >
            <span aria-hidden="true">🐾</span>
            <span>
              {!selectedHero
                ? 'ابتدا یک قهرمان آزاد کنید'
                : !canAfford
                  ? 'منابع کافی برای رام کردن نیست'
                  : 'رام کردن به عنوان همراه قهرمان'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
