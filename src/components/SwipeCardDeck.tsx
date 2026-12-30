import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Compass, Shield, Sparkles, Swords, Users, Zap } from 'lucide-react';
import { playCardSwipeSfx } from '../services/soundEffects';
import type { EventCard, EventChoice, ResourceKey, SeedSkin } from '../types/game';

interface SwipeCardDeckProps {
  card: EventCard;
  cardNumber: number;
  era: number;
  seedSkin: SeedSkin;
  disabled?: boolean;
  onChoose: (choice: EventChoice, direction: 'left' | 'right', decisionElapsedMs?: number) => void;
}

const RESOURCE_KEYS: ResourceKey[] = ['energy', 'population', 'power', 'wisdom'];
const RESOURCE_ICONS: Record<ResourceKey, string> = {
  energy: '⚡',
  population: '👥',
  power: '⚔️',
  wisdom: '🧠',
};

type EventCategoryKey = 'war' | 'wisdom' | 'energy' | 'civic';

interface EventCategoryMeta {
  key: EventCategoryKey;
  label: string;
  accentText: string;
  iconBg: string;
  iconBorder: string;
  iconColor: string;
}

function resolveEventCategory(card: EventCard): EventCategoryMeta {
  const combined = `${card.title} ${card.text}`.toLowerCase();
  const powerDelta =
    Math.abs(card.rightChoice.effects.power ?? 0) + Math.abs(card.leftChoice.effects.power ?? 0);
  const wisdomDelta =
    Math.abs(card.rightChoice.effects.wisdom ?? 0) + Math.abs(card.leftChoice.effects.wisdom ?? 0);
  const energyDelta =
    Math.abs(card.rightChoice.effects.energy ?? 0) + Math.abs(card.leftChoice.effects.energy ?? 0);
  const popDelta =
    Math.abs(card.rightChoice.effects.population ?? 0) +
    Math.abs(card.leftChoice.effects.population ?? 0);

  if (
    /نبرد|حمله|جنگ|یورش|سپاه|قلعه|اژدها|شمشیر|لشکر|دشمن/.test(combined) ||
    (powerDelta >= wisdomDelta && powerDelta >= energyDelta && powerDelta > popDelta)
  ) {
    return {
      key: 'war',
      label: 'رویداد راهبردی و نبرد',
      accentText: 'text-amber-200',
      iconBg: 'bg-amber-500/15',
      iconBorder: 'border-amber-400/45',
      iconColor: 'text-amber-300',
    };
  }

  if (
    /حکمت|دائو|آیین|معبد|طلسم|کوانتوم|پژوهش|اسرار|ستاره|اشراق/.test(combined) ||
    (wisdomDelta >= energyDelta && wisdomDelta >= popDelta)
  ) {
    return {
      key: 'wisdom',
      label: 'کشف کیهانی و حکمت',
      accentText: 'text-cyan-200',
      iconBg: 'bg-cyan-500/15',
      iconBorder: 'border-cyan-400/45',
      iconColor: 'text-cyan-300',
    };
  }

  if (
    /انرژی|راکتور|رآکتور|چشمه|مانا|پلاسما|طوفان|توربین|خورشید/.test(combined) ||
    energyDelta >= popDelta
  ) {
    return {
      key: 'energy',
      label: 'جریان انرژی و اقلیم',
      accentText: 'text-amber-200',
      iconBg: 'bg-amber-400/15',
      iconBorder: 'border-amber-300/45',
      iconColor: 'text-amber-300',
    };
  }

  return {
    key: 'civic',
    label: 'تکامل تمدن و جامعه',
    accentText: 'text-cyan-200',
    iconBg: 'bg-sky-500/15',
    iconBorder: 'border-cyan-400/40',
    iconColor: 'text-cyan-300',
  };
}

function renderCategoryIcon(key: EventCategoryKey, className: string) {
  switch (key) {
    case 'war':
      return <Swords className={className} aria-hidden="true" />;
    case 'wisdom':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'energy':
      return <Zap className={className} aria-hidden="true" />;
    case 'civic':
    default:
      return <Users className={className} aria-hidden="true" />;
  }
}

export const SwipeCardDeck: React.FC<SwipeCardDeckProps> = ({
  card,
  cardNumber,
  era,
  seedSkin,
  disabled = false,
  onChoose,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [swipingDir, setSwipingDir] = useState<'left' | 'right' | null>(null);
  const [dragStartX, setDragStartX] = useState<number | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);

  const activeCard = card;
  const categoryMeta = useMemo(() => resolveEventCategory(activeCard), [activeCard]);
  const cardShownAtRef = useRef<number>(Date.now());

  useEffect(() => {
    cardShownAtRef.current = Date.now();
  }, [activeCard.id]);

  const triggerChoice = (choice: EventChoice, direction: 'left' | 'right') => {
    if (disabled || swipingDir || !activeCard) return;
    const elapsedMs = Math.max(0, Date.now() - cardShownAtRef.current);
    playCardSwipeSfx(direction);
    setSwipingDir(direction);
    setDragOffsetX(0);
    setDragStartX(null);

    window.setTimeout(() => {
      onChoose(choice, direction, elapsedMs);
      setSwipingDir(null);
    }, 160);
  };

  const keyDownHandlerRef = useRef<(event: KeyboardEvent) => void>(() => {});
  keyDownHandlerRef.current = (event: KeyboardEvent) => {
    if (disabled || !activeCard || swipingDir) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      triggerChoice(activeCard.rightChoice, 'right');
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      triggerChoice(activeCard.leftChoice, 'left');
    }
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      keyDownHandlerRef.current(event);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || !activeCard || swipingDir) return;
    setDragStartX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartX === null || !activeCard || swipingDir) return;
    const delta = e.clientX - dragStartX;
    setDragOffsetX(Math.max(-140, Math.min(140, delta)));
  };

  const handlePointerUp = () => {
    if (dragStartX === null || !activeCard || swipingDir) return;
    if (dragOffsetX > 70) {
      triggerChoice(activeCard.rightChoice, 'right');
    } else if (dragOffsetX < -70) {
      triggerChoice(activeCard.leftChoice, 'left');
    } else {
      setDragOffsetX(0);
      setDragStartX(null);
    }
  };

  const renderCompactEffects = (choice: EventChoice) => {
    const entries = RESOURCE_KEYS.filter(
      (key) => typeof choice.effects[key] === 'number' && choice.effects[key] !== 0,
    );
    const hasStability =
      typeof choice.stabilityDelta === 'number' && choice.stabilityDelta !== 0;
    const hasRiskLabel =
      choice.riskLevel === 'blunder' || choice.riskLevel === 'reckless' || choice.isReckless;

    if (entries.length === 0 && !hasStability && !hasRiskLabel) return null;

    return (
      <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-bold tabular-nums">
        {entries.map((key) => {
          const delta = choice.effects[key] ?? 0;
          const sign = delta > 0 ? `+${delta.toLocaleString('fa-IR')}` : delta.toLocaleString('fa-IR');
          return (
            <span
              key={key}
              dir="ltr"
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border ${
                delta > 0
                  ? 'bg-emerald-950/65 border-emerald-400/30 text-emerald-200'
                  : 'bg-rose-950/65 border-rose-400/30 text-rose-200'
              }`}
            >
              <span>{sign}</span>
              <span aria-hidden="true">{RESOURCE_ICONS[key]}</span>
            </span>
          );
        })}
        {hasStability && (
          <span
            dir="ltr"
            title="تأثیر بر ثبات حکومت"
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border ${
              (choice.stabilityDelta ?? 0) > 0
                ? 'bg-cyan-950/65 border-cyan-400/35 text-cyan-200'
                : 'bg-amber-950/70 border-amber-400/40 text-amber-200'
            }`}
          >
            <span>
              {(choice.stabilityDelta ?? 0) > 0
                ? `+${(choice.stabilityDelta ?? 0).toLocaleString('fa-IR')}٪`
                : `${(choice.stabilityDelta ?? 0).toLocaleString('fa-IR')}٪`}
            </span>
            <span aria-hidden="true">🏛️</span>
          </span>
        )}
        {hasRiskLabel && (
          <span
            className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] ${
              choice.riskLevel === 'blunder'
                ? 'bg-rose-950/85 border-rose-400/50 text-rose-200'
                : 'bg-amber-950/80 border-amber-400/40 text-amber-200'
            }`}
          >
            {choice.riskLevel === 'blunder' ? 'خطرناک' : 'پرریسک'}
          </span>
        )}
      </div>
    );
  };

  const translateX =
    swipingDir === 'right' ? 92 : swipingDir === 'left' ? -92 : dragOffsetX;
  const rotateDeg = translateX * 0.045;
  const cardOpacity = swipingDir ? 0 : 1;

  return (
    <div className="w-full max-w-2xl mx-auto select-none">
      <AnimatePresence mode="wait" initial={true}>
        <motion.div
          key={activeCard.id}
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, y: 14, scale: 0.965 }
          }
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, y: -8, scale: 0.97 }
          }
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        >
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{
              transform: `translate3d(${translateX}px, 0, 0) rotate(${rotateDeg}deg)`,
              opacity: cardOpacity,
              transition:
                dragStartX !== null && !swipingDir
                  ? 'none'
                  : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1), opacity 160ms ease-out',
              backgroundImage:
                'radial-gradient(circle at 14% 0%, rgba(251, 191, 36, 0.14), transparent 44%), radial-gradient(circle at 88% 100%, rgba(56, 189, 248, 0.14), transparent 46%), linear-gradient(160deg, rgba(13, 21, 42, 0.95) 0%, rgba(8, 13, 28, 0.97) 58%, rgba(16, 15, 24, 0.96) 100%)',
              boxShadow:
                '0 18px 42px rgba(2, 6, 23, 0.65), 0 0 0 1px rgba(251, 191, 36, 0.16), inset 0 1px 0 rgba(254, 243, 199, 0.14)',
            }}
            dir="rtl"
            className="relative overflow-hidden rounded-2xl border border-amber-400/35 p-4 sm:p-5 touch-pan-y cursor-grab active:cursor-grabbing"
          >
            {/* خط ظریف نورانی طلایی-فیروزه‌ای در لبه بالای کارت */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-l from-amber-300/80 via-cyan-300/65 to-amber-400/40"
            />

            {/* نوار فراداده بالای کارت: نشان دسته‌بندی با آیکون + شماره رویداد و عصر */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-amber-300/15">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-7 h-7 rounded-lg border ${categoryMeta.iconBg} ${categoryMeta.iconBorder} ${categoryMeta.iconColor} flex items-center justify-center shrink-0`}
                >
                  {renderCategoryIcon(categoryMeta.key, 'w-3.5 h-3.5')}
                </span>
                <div className="min-w-0 flex items-center gap-1.5 text-xs font-bold">
                  <span className={`${categoryMeta.accentText} truncate`}>
                    {categoryMeta.label}
                  </span>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[11px] font-medium text-slate-400 truncate">
                    {seedSkin.title}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 tabular-nums shrink-0">
                <span>رویداد {cardNumber.toLocaleString('fa-IR')}</span>
                <span className="text-amber-400/50" aria-hidden="true">
                  ·
                </span>
                <span className="text-cyan-200/90">عصر {era.toLocaleString('fa-IR')}</span>
              </div>
            </div>

            {/* عنوان و شرح رویداد با سلسله‌مراتب تایپوگرافی خوانا */}
            <div className="text-center space-y-2 mb-4 px-1">
              <h3 className="text-base sm:text-xl font-black text-amber-50 leading-snug tracking-tight [text-wrap:balance]">
                {activeCard.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed max-w-xl mx-auto">
                {activeCard.text}
              </p>
            </div>

            {/* دو کارت تصمیم (راست: رویکرد تهاجمی/قاطع · چپ: رویکرد تدبیری/دفاعی) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
              {/* گزینه راست */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => triggerChoice(activeCard.rightChoice, 'right')}
                disabled={disabled || Boolean(swipingDir)}
                aria-label={`انتخاب قاطع: ${activeCard.rightChoice.label}`}
                className={`group min-h-[88px] rounded-xl border p-3 flex flex-col items-center justify-between gap-2 text-center transition-all duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                  dragOffsetX > 30
                    ? 'bg-amber-950/65 border-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.28)]'
                    : 'bg-[#090f20]/85 hover:bg-amber-950/35 border-amber-400/35 hover:border-amber-300/75'
                }`}
              >
                <div className="flex items-center justify-center gap-1.5 text-amber-300">
                  <Swords className="w-4 h-4 shrink-0 transition-transform duration-150 group-hover:scale-110" aria-hidden="true" />
                  <span className="text-[11px] font-extrabold tracking-wide">فرمان قاطع</span>
                </div>
                <span className="text-xs sm:text-sm font-extrabold text-amber-50 leading-snug [text-wrap:balance]">
                  {activeCard.rightChoice.label}
                </span>
                {renderCompactEffects(activeCard.rightChoice)}
              </button>

              {/* گزینه چپ */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => triggerChoice(activeCard.leftChoice, 'left')}
                disabled={disabled || Boolean(swipingDir)}
                aria-label={`انتخاب تدبیری: ${activeCard.leftChoice.label}`}
                className={`group min-h-[88px] rounded-xl border p-3 flex flex-col items-center justify-between gap-2 text-center transition-all duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
                  dragOffsetX < -30
                    ? 'bg-cyan-950/65 border-cyan-300 shadow-[0_0_22px_rgba(56,189,248,0.28)]'
                    : 'bg-[#090f20]/85 hover:bg-cyan-950/35 border-cyan-400/35 hover:border-cyan-300/75'
                }`}
              >
                <div className="flex items-center justify-center gap-1.5 text-cyan-300">
                  <Shield className="w-4 h-4 shrink-0 transition-transform duration-150 group-hover:scale-110" aria-hidden="true" />
                  <span className="text-[11px] font-extrabold tracking-wide">تدبیر و محافظت</span>
                </div>
                <span className="text-xs sm:text-sm font-extrabold text-slate-50 leading-snug [text-wrap:balance]">
                  {activeCard.leftChoice.label}
                </span>
                {renderCompactEffects(activeCard.leftChoice)}
              </button>
            </div>

            {/* راهنمای ظریف تعامل لمسی و صفحه‌کلید */}
            <div className="mt-3 pt-2 border-t border-white/5 flex items-center justify-center gap-1.5 text-[10px] font-medium text-slate-400">
              <Compass className="w-3 h-3 text-amber-300/70 shrink-0" aria-hidden="true" />
              <span>برای تصمیم‌گیری کارت را بکشید یا یکی از دو فرمان را انتخاب کنید</span>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

