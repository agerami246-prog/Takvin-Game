import React, { useCallback, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Droplets,
  Flame,
  MoonStar,
  Mountain,
  Minus,
  Palmtree,
  RotateCcw,
  Shovel,
  Snowflake,
  Sparkles,
  Sun,
  Sunset,
  Trees,
  Waves,
  Wind,
} from 'lucide-react';
import {
  getAllToolbarItemSpecs,
  MinimalToolbarToolId,
  SculptToolId,
} from '../utils/terraformingMinimalToolbarEngine';
import type { DayNightStageId } from '../utils/livingDayNightPaletteEngine';
import {
  BIOME_BRUSH_SIZES,
  BIOME_SCULPT_CATEGORIES,
  BIOME_SCULPT_TOOLS,
  getBiomeToolsForCategory,
  type BiomeBrushSizeId,
  type BiomeSculptCategoryId,
  type BiomeSculptToolId,
} from '../utils/terraformingBiomeSculptEngine';

export interface TerraformingBiomeToolbarKitProps {
  activeBiomeTool: BiomeSculptToolId;
  activeBrushSize: BiomeBrushSizeId;
  undoCount: number;
  currentClimateLabelFa: string;
  onSelectBiomeTool: (tool: BiomeSculptToolId) => void;
  onSelectBrushSize: (size: BiomeBrushSizeId) => void;
  onUndo: () => void;
  onAdvanceDayNight?: () => void;
  onBackToGame?: () => void;
}

export interface TerraformingMinimalToolbarProps {
  activeSculptTool: SculptToolId;
  currentDayNightStage: DayNightStageId;
  onSelectSculptTool: (tool: SculptToolId) => void;
  onAdvanceDayNight: () => void;
  onBackToGame: () => void;
  isDrawerOpen?: boolean;
  onToggleDrawer?: () => void;
  drawerToggleLabel?: string;
  prefersReducedMotion?: boolean;
  /** Optional 11-tool «آفرینش اقلیم از صفر» mode; omits to keep legacy 5-icon toolbar. */
  biomeKit?: TerraformingBiomeToolbarKitProps;
}

const stopEvent = (event: React.SyntheticEvent | Event) => {
  event.stopPropagation();
};

function renderBiomeToolIcon(toolId: BiomeSculptToolId) {
  switch (toolId) {
    case 'mountain':
      return <Mountain className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />;
    case 'canyon':
      return <Shovel className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />;
    case 'flatten_plain':
      return <Minus className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />;
    case 'lake_river':
      return <Waves className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />;
    case 'hydraulic_erosion':
      return <CloudRain className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />;
    case 'spring':
      return <Droplets className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />;
    case 'forest':
      return <Trees className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />;
    case 'tropical':
      return <Palmtree className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />;
    case 'desert':
      return <Wind className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />;
    case 'volcano':
      return <Flame className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />;
    case 'snow':
      return <Snowflake className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />;
    case 'origin_crystal':
      return <Sparkles className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />;
  }
}

export const TerraformingMinimalToolbar: React.FC<TerraformingMinimalToolbarProps> = ({
  activeSculptTool,
  currentDayNightStage,
  onSelectSculptTool,
  onAdvanceDayNight,
  onBackToGame,
  isDrawerOpen = false,
  onToggleDrawer,
  drawerToggleLabel,
  prefersReducedMotion = false,
  biomeKit,
}) => {
  const initialCategory: BiomeSculptCategoryId = biomeKit
    ? (BIOME_SCULPT_TOOLS[biomeKit.activeBiomeTool]?.category ?? 'terrain')
    : 'terrain';
  const [selectedCategory, setSelectedCategory] = useState<BiomeSculptCategoryId>(initialCategory);

  const items = useMemo(
    () => getAllToolbarItemSpecs(currentDayNightStage),
    [currentDayNightStage],
  );

  const categoryTools = useMemo(
    () => getBiomeToolsForCategory(selectedCategory),
    [selectedCategory],
  );

  const handleItemClick = useCallback(
    (id: MinimalToolbarToolId, event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      if (id === 'raise' || id === 'dig' || id === 'spring') {
        onSelectSculptTool(id);
      } else if (id === 'day_night') {
        onAdvanceDayNight();
      } else if (id === 'back') {
        onBackToGame();
      }
    },
    [onAdvanceDayNight, onBackToGame, onSelectSculptTool],
  );

  const renderItemIcon = (
    iconKind: MinimalToolbarToolId,
    dayNightVariant?: 'sun' | 'sunset' | 'moon' | 'snow',
  ) => {
    switch (iconKind) {
      case 'raise':
        return <Mountain className="h-5 w-5 shrink-0" aria-hidden="true" />;
      case 'dig':
        return <Shovel className="h-5 w-5 shrink-0" aria-hidden="true" />;
      case 'spring':
        return <Droplets className="h-5 w-5 shrink-0" aria-hidden="true" />;
      case 'day_night':
        if (dayNightVariant === 'sun') {
          return <Sun className="h-5 w-5 shrink-0" aria-hidden="true" />;
        }
        if (dayNightVariant === 'sunset') {
          return <Sunset className="h-5 w-5 shrink-0" aria-hidden="true" />;
        }
        if (dayNightVariant === 'snow') {
          return <Snowflake className="h-5 w-5 shrink-0" aria-hidden="true" />;
        }
        return <MoonStar className="h-5 w-5 shrink-0" aria-hidden="true" />;
      case 'back':
        return <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />;
    }
  };

  // New compact 2-row «آفرینش اقلیم از صفر» Kit (360px–430px safe, zero overflow-x, zero backdrop-blur)
  if (biomeKit) {
    const motionCls = prefersReducedMotion ? 'transition-none' : 'transition-colors duration-150';
    return (
      <div
        dir="rtl"
        role="region"
        aria-label="نوار ابزار آفرینش اقلیم از صفر"
        onPointerDown={stopEvent}
        onPointerMove={stopEvent}
        onTouchStart={stopEvent}
        onTouchMove={stopEvent}
        onWheel={stopEvent}
        className="pointer-events-auto flex w-[min(416px,calc(100vw-8px))] max-w-full flex-col gap-1 overflow-hidden rounded-2xl border border-white/20 bg-[#0b1418]/94 p-1 shadow-2xl"
      >
        {/* Ultra-slim top row: 3 categories + brush size (ک/م/ب) + Undo */}
        <div className="flex w-full items-center justify-between gap-1">
          <div
            role="tablist"
            aria-label="دسته‌های ابزار شکل‌دهی"
            className="flex shrink-0 items-center gap-0.5 rounded-xl bg-white/5 p-0.5"
          >
            {BIOME_SCULPT_CATEGORIES.map((cat) => {
              const isActiveCat = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isActiveCat}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedCategory(cat.id);
                    const currentToolCat = BIOME_SCULPT_TOOLS[biomeKit.activeBiomeTool]?.category;
                    if (currentToolCat !== cat.id && cat.toolIds[0]) {
                      biomeKit.onSelectBiomeTool(cat.toolIds[0]);
                    }
                  }}
                  className={`flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-lg px-0.5 text-[11px] font-bold whitespace-nowrap ${motionCls} ${
                    isActiveCat
                      ? 'bg-[#17363a] text-[#9df2e7] border border-[#2dd4bf]/60'
                      : 'border border-transparent text-[#c3d9d3] hover:bg-white/10'
                  }`}
                >
                  {cat.labelFa}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="اندازه قلم‌مو"
            className="flex shrink-0 items-center gap-0.5 rounded-xl bg-white/5 p-0.5"
          >
            {BIOME_BRUSH_SIZES.map((sz) => {
              const isActiveSz = biomeKit.activeBrushSize === sz.id;
              return (
                <button
                  key={sz.id}
                  type="button"
                  aria-pressed={isActiveSz}
                  aria-label={`اندازه قلم‌مو ${sz.labelFa}`}
                  title={sz.labelFa}
                  onClick={(e) => {
                    e.stopPropagation();
                    biomeKit.onSelectBrushSize(sz.id);
                  }}
                  className={`flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-lg text-[11px] font-extrabold ${motionCls} ${
                    isActiveSz
                      ? 'border border-amber-300/75 bg-amber-500/25 text-amber-100'
                      : 'border border-transparent text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {sz.shortLabelFa}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-label="بازگشت یک مرحله"
            title="بازگشت"
            disabled={biomeKit.undoCount <= 0}
            onClick={(e) => {
              e.stopPropagation();
              biomeKit.onUndo();
            }}
            className={`flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-100 hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40 ${motionCls}`}
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </div>

        {/* Tiny live Persian climate badge under brush */}
        <div className="flex items-center justify-between px-1.5 text-[10px] font-bold text-[#a8dad2]">
          <span className="truncate">اقلیم زیر قلم‌مو: {biomeKit.currentClimateLabelFa}</span>
          {biomeKit.undoCount > 0 && (
            <span className="shrink-0 text-amber-200 tabular-nums">
              {biomeKit.undoCount.toLocaleString('fa-IR')} گام
            </span>
          )}
        </div>

        {/* Bottom row: max 4 large touch-safe buttons for selected category */}
        <nav
          role="toolbar"
          aria-label="ابزارهای دسته انتخاب‌شده"
          className="grid w-full grid-flow-col auto-cols-fr items-center gap-1"
        >
          {categoryTools.map((tool) => {
            const isActive = biomeKit.activeBiomeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                aria-label={tool.ariaLabelFa}
                aria-pressed={isActive}
                title={tool.labelFa}
                onClick={(e) => {
                  e.stopPropagation();
                  biomeKit.onSelectBiomeTool(tool.id);
                }}
                style={{
                  borderColor: isActive ? tool.primaryHex : undefined,
                  color: isActive ? tool.primaryHex : undefined,
                }}
                className={`flex min-h-[44px] min-w-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-[10px] font-bold leading-tight ${motionCls} ${
                  isActive
                    ? 'border-2 bg-white/12 shadow-md'
                    : 'border-white/12 bg-white/5 text-[#d8e8e4] hover:border-white/30 hover:bg-white/10'
                }`}
              >
                {renderBiomeToolIcon(tool.id)}
                <span className="max-w-full truncate whitespace-nowrap text-slate-100">
                  {tool.shortLabelFa}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      role="region"
      aria-label="نوار ابزار شکل‌دهی زمین و اقلیم"
      onPointerDown={stopEvent}
      onPointerMove={stopEvent}
      onTouchStart={stopEvent}
      onTouchMove={stopEvent}
      onWheel={stopEvent}
      className="pointer-events-none flex flex-col items-center gap-1.5"
    >
      {/* Optional Drawer Toggle Pill above the 5 circular icons */}
      {onToggleDrawer && (
        <button
          type="button"
          aria-expanded={isDrawerOpen}
          onClick={(event) => {
            event.stopPropagation();
            onToggleDrawer();
          }}
          className="pointer-events-auto flex min-h-[44px] max-w-[min(480px,calc(100vw-32px))] items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[#0b1415]/92 px-3.5 py-1.5 text-[11px] font-medium text-[#edf4f0] shadow-md transition-colors hover:border-[#7adfd5]/50 hover:bg-[#142527] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
        >
          <span className="truncate whitespace-nowrap">
            {drawerToggleLabel ?? 'اقلیم و زمین‌ساخت'}
          </span>
          {isDrawerOpen ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#9dc7c1]" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#9dc7c1]" aria-hidden="true" />
          )}
        </button>
      )}

      {/* Floating 5 Circular Icons Toolbar */}
      <nav
        role="toolbar"
        aria-label="ابزارهای سریع شکل‌دهی زمین"
        className="pointer-events-auto flex items-center justify-center gap-2 sm:gap-3 rounded-full border border-white/20 bg-[#0b1415]/94 px-3 sm:px-4 py-2 shadow-2xl"
      >
        {items.map((item) => {
          const isActive = item.isSculptTool && activeSculptTool === item.id;
          return (
            <div key={item.id} className="flex flex-col items-center gap-0.5">
              <button
                type="button"
                aria-label={item.ariaLabelFa}
                aria-pressed={item.isSculptTool ? isActive : undefined}
                title={item.labelFa}
                onClick={(e) => handleItemClick(item.id, e)}
                style={{
                  borderColor: isActive ? item.primaryHex : undefined,
                  boxShadow: isActive
                    ? `0 0 14px ${item.glowHex}88, inset 0 0 6px ${item.primaryHex}44`
                    : undefined,
                }}
                className={`flex h-11 w-11 sm:h-12 sm:w-12 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border text-sm font-semibold transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  isActive
                    ? 'border-2 bg-white/15 text-white scale-105'
                    : 'border-white/15 bg-white/5 text-[#d5e5e0] hover:border-white/35 hover:bg-white/10 hover:text-white active:scale-95'
                } ${prefersReducedMotion ? 'transition-none' : 'duration-150'}`}
              >
                <span
                  style={{
                    color: isActive ? item.primaryHex : undefined,
                  }}
                  className="flex items-center justify-center"
                >
                  {renderItemIcon(item.iconKind, item.dayNightVariant)}
                </span>
              </button>

              {/* Ultra-compact "Show, Don't Tell" 1-word label badge */}
              <span
                style={{
                  color: isActive ? item.primaryHex : '#9fbab3',
                }}
                className="select-none text-[10px] font-medium leading-none whitespace-nowrap"
              >
                {item.shortBadgeFa}
              </span>
            </div>
          );
        })}
      </nav>
    </div>
  );
};

export default TerraformingMinimalToolbar;

