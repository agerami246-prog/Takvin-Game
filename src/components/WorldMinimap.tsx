import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Compass,
  Crosshair,
  Flame,
  Landmark,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  Mountain,
  Navigation,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Waves,
  X,
} from 'lucide-react';
import type { NativeCityRelationStatus, SeedSkin } from '../types/game';
import { CITY_HUD_MOBILE_MAX_WIDTH_PX } from '../utils/cityHudResponsiveLayout';
import { getLanguageDirection, pickLocalizedText, type AppLanguage } from '../utils/i18nEngine';
import { getHudText } from '../utils/hudLocalizationEngine';
import {
  shouldShowWorldMapPinLabel,
  type WorldMapMonumentPin,
} from '../utils/worldMapMonumentsEngine';
import { CityCollapsibleWorldMapChip } from './CitySideWidgets';
import type {
  DungeonThreatSnapshot,
  MarchingArmySpec,
  WorldCityPlacement,
  WorldDungeonPlacement,
  WorldRaidMonster,
} from './WorldLandmarks3D';

export interface MinimapCameraTelemetry {
  targetX: number;
  targetZ: number;
  camX: number;
  camY: number;
  camZ: number;
  distance: number;
  yaw: number;
  viewHalfWidth: number;
  viewHalfHeight: number;
}

export interface MinimapWonderItem {
  id: string;
  name: string;
  subtitle: string;
  kind: 'landmark' | 'volcano' | 'hell_gate' | 'sky_city' | 'black_hole' | 'underwater';
  x: number;
  z: number;
  color: string;
  actionType?: 'fly' | 'sky_wonder' | 'underwater' | 'black_hole' | 'hell_gate';
}

export interface MinimapTerrainSample {
  height: number;
  arctic: number;
  desert: number;
  volcanic: number;
  forest: number;
  inRiver: boolean;
}

export interface WorldMinimapProps {
  planetName: string;
  seedSkin: SeedSkin;
  biomeTheme: 'arctic' | 'volcanic' | 'desert' | 'oceanic' | 'balanced';
  biomeThemeLabelFa: string;
  oceanLevel: number;
  snowLineHeight: number;
  worldPanLimit: number;
  isLavaOcean: boolean;
  hasVolcano: boolean;
  sampleTerrain: (x: number, z: number) => MinimapTerrainSample;
  playerVillage: { x: number; z: number; name: string };
  cities: WorldCityPlacement[];
  nativeCityStatuses: Record<string, NativeCityRelationStatus>;
  dungeons: WorldDungeonPlacement[];
  clearedDungeons: string[];
  dungeonThreatStates: Record<string, DungeonThreatSnapshot>;
  wonders: MinimapWonderItem[];
  /** Built Iran-Shahr historical monuments with jumpable world coordinates */
  monuments?: WorldMapMonumentPin[];
  marchingArmies: MarchingArmySpec[];
  raidMonsters: WorldRaidMonster[];
  cameraTelemetryRef: React.MutableRefObject<MinimapCameraTelemetry>;
  onFlyTo: (worldX: number, worldZ: number, label?: string) => void;
  onTriggerWonderAction?: (wonder: MinimapWonderItem) => void;
  language?: AppLanguage;
  /** Controlled collapsed state for mobile-first HUD decluttering */
  isCollapsed?: boolean;
  /** Initial collapsed state when uncontrolled (defaults to true on mobile < 768px) */
  defaultCollapsed?: boolean;
  /** Callback invoked when the user toggles the minimap collapsed/expanded state */
  onToggleCollapsed?: () => void;
  /** Notifies parent layout engine whenever effective collapsed state changes */
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Notifies parent when the full-screen world map dialog opens or closes */
  onFullMapOpenChange?: (open: boolean) => void;
  /** When true, hides the floating collapsed chip/minimap while still allowing full map modal via openFullMapNonce */
  hideCollapsedChip?: boolean;
  /** Incrementing nonce to open the expanded full-screen interactive world map from an external HUD button */
  openFullMapNonce?: number;
}

const MAP_HALF_EXTENT = 1040;
const MINIMAP_SIZE_PX = 110;

type MapFilterCategory = 'all' | 'cities' | 'monuments' | 'dungeons' | 'wonders' | 'armies';

interface SelectedMapPoint {
  id: string;
  name: string;
  subtitle: string;
  categoryLabelFa: string;
  x: number;
  z: number;
  accent: 'amber' | 'sky' | 'emerald' | 'teal' | 'purple' | 'orange' | 'rose';
  wonder?: MinimapWonderItem;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function worldToNorm(wx: number, wz: number): { u: number; v: number } {
  return {
    u: clamp((wx + MAP_HALF_EXTENT) / (MAP_HALF_EXTENT * 2), 0.02, 0.98),
    v: clamp((wz + MAP_HALF_EXTENT) / (MAP_HALF_EXTENT * 2), 0.02, 0.98),
  };
}

function normToWorld(u: number, v: number, panLimit: number): { x: number; z: number } {
  const rawX = (u * 2 - 1) * MAP_HALF_EXTENT;
  const rawZ = (v * 2 - 1) * MAP_HALF_EXTENT;
  return {
    x: clamp(rawX, -panLimit, panLimit),
    z: clamp(rawZ, -panLimit, panLimit),
  };
}

function estimateMarchingArmyPos(army: MarchingArmySpec, nowMs: number): { x: number; z: number } {
  const dx = army.targetX - army.originX;
  const dz = army.targetZ - army.originZ;
  const dist = Math.max(1, Math.hypot(dx, dz));
  const speed = Math.max(24, army.speed * (army.retreating ? 1.28 : 1));
  const durationMs = Math.max(3200, (dist / speed) * 1000);
  const elapsed = Math.max(0, nowMs - army.phaseStartedAt);
  const t = clamp(elapsed / durationMs, 0, 1);

  if (army.phase === 'engaging') {
    return { x: army.targetX, z: army.targetZ };
  }
  if (army.phase === 'returning') {
    return {
      x: army.targetX + (army.originX - army.targetX) * t,
      z: army.targetZ + (army.originZ - army.targetZ) * t,
    };
  }
  return {
    x: army.originX + dx * t,
    z: army.originZ + dz * t,
  };
}

function bakeTopographicMapDataUrl(params: {
  resolution: number;
  oceanLevel: number;
  snowLineHeight: number;
  isLavaOcean: boolean;
  biomeTheme: WorldMinimapProps['biomeTheme'];
  sampleTerrain: (x: number, z: number) => MinimapTerrainSample;
}): string {
  if (typeof document === 'undefined') return '';
  const { resolution, oceanLevel, snowLineHeight, isLavaOcean, biomeTheme, sampleTerrain } = params;
  const canvas = document.createElement('canvas');
  canvas.width = resolution;
  canvas.height = resolution;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(resolution, resolution);
  const data = img.data;
  const span = MAP_HALF_EXTENT * 2;
  const stepWorld = span / resolution;

  const heights = new Float32Array(resolution * resolution);
  const samples: MinimapTerrainSample[] = new Array(resolution * resolution);

  for (let py = 0; py < resolution; py += 1) {
    const wz = -MAP_HALF_EXTENT + ((py + 0.5) / resolution) * span;
    for (let px = 0; px < resolution; px += 1) {
      const wx = -MAP_HALF_EXTENT + ((px + 0.5) / resolution) * span;
      const idx = py * resolution + px;
      const s = sampleTerrain(wx, wz);
      samples[idx] = s;
      heights[idx] = s.height;
    }
  }

  for (let py = 0; py < resolution; py += 1) {
    for (let px = 0; px < resolution; px += 1) {
      const idx = py * resolution + px;
      const s = samples[idx];
      const h = s.height;

      const hL = heights[py * resolution + Math.max(0, px - 1)];
      const hR = heights[py * resolution + Math.min(resolution - 1, px + 1)];
      const hU = heights[Math.max(0, py - 1) * resolution + px];
      const hD = heights[Math.min(resolution - 1, py + 1) * resolution + px];

      const slopeX = (hR - hL) / (stepWorld * 2);
      const slopeZ = (hD - hU) / (stepWorld * 2);
      const shade = clamp(1 - slopeX * 0.9 - slopeZ * 0.75, 0.72, 1.24);

      let r = 34;
      let g = 88;
      let b = 68;

      if (h < oceanLevel) {
        const depthNorm = clamp((oceanLevel - h) / 28, 0, 1);
        if (isLavaOcean) {
          r = Math.round(220 - depthNorm * 115);
          g = Math.round(88 - depthNorm * 60);
          b = Math.round(22 - depthNorm * 14);
        } else if (biomeTheme === 'arctic') {
          r = Math.round(42 - depthNorm * 24);
          g = Math.round(126 - depthNorm * 62);
          b = Math.round(176 - depthNorm * 68);
        } else {
          r = Math.round(22 - depthNorm * 14);
          g = Math.round(108 - depthNorm * 62);
          b = Math.round(156 - depthNorm * 72);
        }
        // Subtle bright shoreline edge
        if (oceanLevel - h < 2.2) {
          r = Math.min(255, r + 26);
          g = Math.min(255, g + 28);
          b = Math.min(255, b + 24);
        }
      } else if (s.inRiver) {
        if (isLavaOcean) {
          r = 249;
          g = 115;
          b = 22;
        } else {
          r = 56;
          g = 189;
          b = 248;
        }
      } else {
        // Blend dry biomes smoothly
        const totalW = Math.max(0.001, s.arctic + s.desert + s.volcanic + s.forest);
        const wArc = s.arctic / totalW;
        const wDes = s.desert / totalW;
        const wVol = s.volcanic / totalW;
        const wFor = s.forest / totalW;

        r = wArc * 204 + wDes * 186 + wVol * 76 + wFor * 46;
        g = wArc * 224 + wDes * 150 + wVol * 60 + wFor * 116;
        b = wArc * 244 + wDes * 92 + wVol * 58 + wFor * 78;

        // Alpine snow peaks above snowLineHeight
        if (h > snowLineHeight - 10) {
          const snowMix = clamp((h - (snowLineHeight - 10)) / 24, 0, 1);
          r = r * (1 - snowMix) + 236 * snowMix;
          g = g * (1 - snowMix) + 244 * snowMix;
          b = b * (1 - snowMix) + 252 * snowMix;
        } else if (h > snowLineHeight - 28) {
          // Rocky mountain ridges
          const rockMix = clamp((h - (snowLineHeight - 28)) / 20, 0, 0.65);
          r = r * (1 - rockMix) + 108 * rockMix;
          g = g * (1 - rockMix) + 114 * rockMix;
          b = b * (1 - rockMix) + 128 * rockMix;
        }

        // Subtle topographic contour rings every 22m
        const contourMod = Math.abs(((h % 22) + 22) % 22);
        const contourDim = contourMod < 1.1 ? 0.9 : 1.0;

        r = clamp(Math.round(r * shade * contourDim), 0, 255);
        g = clamp(Math.round(g * shade * contourDim), 0, 255);
        b = clamp(Math.round(b * shade * contourDim), 0, 255);
      }

      const offset = idx * 4;
      data[offset] = r;
      data[offset + 1] = g;
      data[offset + 2] = b;
      data[offset + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

export const WorldMinimap: React.FC<WorldMinimapProps> = ({
  planetName,
  seedSkin,
  biomeTheme,
  biomeThemeLabelFa,
  oceanLevel,
  snowLineHeight,
  worldPanLimit,
  isLavaOcean,
  hasVolcano,
  sampleTerrain,
  playerVillage,
  cities,
  nativeCityStatuses,
  dungeons,
  clearedDungeons,
  dungeonThreatStates,
  wonders,
  monuments = [],
  marchingArmies,
  raidMonsters,
  cameraTelemetryRef,
  onFlyTo,
  onTriggerWonderAction,
  language = 'fa',
  isCollapsed: controlledIsCollapsed,
  defaultCollapsed,
  onToggleCollapsed,
  onCollapsedChange,
  onFullMapOpenChange,
  hideCollapsedChip = false,
  openFullMapNonce,
}) => {
  const activeLang: AppLanguage = language === 'en' ? 'en' : 'fa';
  const dir = getLanguageDirection(activeLang);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    onFullMapOpenChange?.(isExpanded);
  }, [isExpanded, onFullMapOpenChange]);

  useEffect(() => {
    if (typeof openFullMapNonce === 'number' && Number.isFinite(openFullMapNonce) && openFullMapNonce > 0) {
      setIsExpanded(true);
    }
  }, [openFullMapNonce]);
  const [internalCollapsed, setInternalCollapsed] = useState<boolean>(() => {
    if (typeof defaultCollapsed === 'boolean') {
      return defaultCollapsed;
    }
    if (typeof window !== 'undefined' && Number.isFinite(window.innerWidth)) {
      return window.innerWidth < CITY_HUD_MOBILE_MAX_WIDTH_PX;
    }
    return false;
  });
  const isWidgetCollapsed =
    typeof controlledIsCollapsed === 'boolean' ? controlledIsCollapsed : internalCollapsed;

  useEffect(() => {
    onCollapsedChange?.(isWidgetCollapsed);
  }, [isWidgetCollapsed, onCollapsedChange]);

  const handleToggleWidgetCollapse = useCallback(() => {
    if (onToggleCollapsed) {
      onToggleCollapsed();
      return;
    }
    setInternalCollapsed((prev) => !prev);
  }, [onToggleCollapsed]);
  const [activeFilter, setActiveFilter] = useState<MapFilterCategory>('all');
  const [selectedPoint, setSelectedPoint] = useState<SelectedMapPoint | null>(null);
  const [clickPing, setClickPing] = useState<{ u: number; v: number; nonce: number } | null>(null);
  const [expandedHover, setExpandedHover] = useState<{
    x: number;
    z: number;
    label?: string;
  } | null>(null);
  const [armyClockMs, setArmyClockMs] = useState(() => Date.now());

  // Refs for zero-re-render 20fps camera viewport overlay updates
  const miniCamBoxRef = useRef<SVGRectElement | null>(null);
  const miniCamCenterRef = useRef<SVGCircleElement | null>(null);
  const miniCamHeadingRef = useRef<SVGLineElement | null>(null);
  const expandedCamBoxRef = useRef<SVGRectElement | null>(null);
  const expandedCamCenterRef = useRef<SVGCircleElement | null>(null);
  const expandedCamHeadingRef = useRef<SVGLineElement | null>(null);
  const minimapCoordsTextRef = useRef<HTMLSpanElement | null>(null);

  const clearedSet = useMemo(() => new Set(clearedDungeons), [clearedDungeons]);

  // Bake terrain image once per planet/seedSkin
  const terrainMapUrl = useMemo(
    () =>
      bakeTopographicMapDataUrl({
        resolution: 220,
        oceanLevel,
        snowLineHeight,
        isLavaOcean,
        biomeTheme,
        sampleTerrain,
      }),
    [biomeTheme, isLavaOcean, oceanLevel, sampleTerrain, seedSkin.id, snowLineHeight],
  );

  // Update moving army positions smoothly when armies are active
  useEffect(() => {
    if (marchingArmies.length === 0) return;
    setArmyClockMs(Date.now());
    const id = window.setInterval(() => {
      setArmyClockMs(Date.now());
    }, 350);
    return () => window.clearInterval(id);
  }, [marchingArmies.length]);

  // Close expanded map on Escape
  useEffect(() => {
    if (!isExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExpanded]);

  // Clear ping ripple after 750ms
  useEffect(() => {
    if (!clickPing) return;
    const t = window.setTimeout(() => setClickPing(null), 750);
    return () => window.clearTimeout(t);
  }, [clickPing]);

  // Lightweight RAF sync for camera viewport rectangle (no React state churn)
  useEffect(() => {
    let rafId = 0;
    let lastDraw = 0;

    const updateCamRect = (
      rectEl: SVGRectElement | null,
      centerEl: SVGCircleElement | null,
      headingEl: SVGLineElement | null,
      telemetry: MinimapCameraTelemetry,
    ) => {
      if (!rectEl && !centerEl && !headingEl) return;
      const { u, v } = worldToNorm(telemetry.targetX, telemetry.targetZ);
      const cx = u * 100;
      const cy = v * 100;

      const boxW = clamp((telemetry.viewHalfWidth * 2 / (MAP_HALF_EXTENT * 2)) * 100, 7, 46);
      const boxH = clamp((telemetry.viewHalfHeight * 2 / (MAP_HALF_EXTENT * 2)) * 100, 6, 42);

      if (rectEl) {
        rectEl.setAttribute('x', (cx - boxW * 0.5).toFixed(2));
        rectEl.setAttribute('y', (cy - boxH * 0.5).toFixed(2));
        rectEl.setAttribute('width', boxW.toFixed(2));
        rectEl.setAttribute('height', boxH.toFixed(2));
      }
      if (centerEl) {
        centerEl.setAttribute('cx', cx.toFixed(2));
        centerEl.setAttribute('cy', cy.toFixed(2));
      }
      if (headingEl) {
        const dirLen = Math.min(11, Math.max(5, boxH * 0.45));
        const hx = cx + Math.sin(telemetry.yaw) * dirLen;
        const hy = cy + Math.cos(telemetry.yaw) * dirLen;
        headingEl.setAttribute('x1', cx.toFixed(2));
        headingEl.setAttribute('y1', cy.toFixed(2));
        headingEl.setAttribute('x2', hx.toFixed(2));
        headingEl.setAttribute('y2', hy.toFixed(2));
      }
    };

    const tick = (now: number) => {
      if (now - lastDraw >= 50) {
        lastDraw = now;
        const tel = cameraTelemetryRef.current;
        updateCamRect(miniCamBoxRef.current, miniCamCenterRef.current, miniCamHeadingRef.current, tel);
        if (isExpanded) {
          updateCamRect(
            expandedCamBoxRef.current,
            expandedCamCenterRef.current,
            expandedCamHeadingRef.current,
            tel,
          );
        }
        if (minimapCoordsTextRef.current) {
          minimapCoordsTextRef.current.textContent = `${Math.round(tel.targetX)}, ${Math.round(tel.targetZ)}`;
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [cameraTelemetryRef, isExpanded]);

  const biomeRegions = useMemo(() => {
    const regions: Array<{ id: string; label: string; u: number; v: number; tone: string }> = [
      {
        id: 'north_arctic',
        label: biomeTheme === 'arctic' ? 'پهنه یخ‌بندان اعظم' : 'قطب یخی شمال',
        u: 0.48,
        v: 0.14,
        tone: 'text-sky-100/90',
      },
      {
        id: 'west_desert',
        label: biomeTheme === 'desert' ? 'شن‌زار زرین بزرگ' : 'بیابان و فلات غرب',
        u: 0.2,
        v: 0.56,
        tone: 'text-amber-100/90',
      },
      {
        id: 'center_plains',
        label: biomeTheme === 'oceanic' ? 'جزایر و جنگل‌های سبز' : 'دشت‌ها و بیشه‌زار مرکزی',
        u: 0.5,
        v: 0.53,
        tone: 'text-emerald-100/90',
      },
      {
        id: 'south_ocean',
        label: isLavaOcean ? 'دریای گدازه جنوب‌شرق' : 'اقیانوس مرجانی جنوب‌شرق',
        u: 0.77,
        v: 0.8,
        tone: isLavaOcean ? 'text-orange-200/90' : 'text-cyan-100/90',
      },
    ];
    if (hasVolcano) {
      regions.push({
        id: 'east_volcano',
        label: 'قلمرو آتشفشانی شرق',
        u: 0.8,
        v: 0.44,
        tone: 'text-orange-200/90',
      });
    }
    return regions;
  }, [biomeTheme, hasVolcano, isLavaOcean]);

  const handleSurfaceClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>, closeAfterFly: boolean) => {
      e.stopPropagation();
      const rect = e.currentTarget.getBoundingClientRect();
      const u = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      const v = clamp((e.clientY - rect.top) / rect.height, 0, 1);
      const { x, z } = normToWorld(u, v, worldPanLimit);
      setClickPing({ u, v, nonce: Date.now() });
      onFlyTo(x, z);
      if (closeAfterFly) {
        setIsExpanded(false);
      }
    },
    [onFlyTo, worldPanLimit],
  );

  const handleExpandedPointerMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const u = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      const v = clamp((e.clientY - rect.top) / rect.height, 0, 1);
      const { x, z } = normToWorld(u, v, worldPanLimit);
      setExpandedHover((prev) => ({
        x: Math.round(x),
        z: Math.round(z),
        label: prev?.label,
      }));
    },
    [worldPanLimit],
  );

  const flyAndClose = useCallback(
    (x: number, z: number, label?: string) => {
      onFlyTo(x, z, label);
      setIsExpanded(false);
    },
    [onFlyTo],
  );

  const liveArmies = useMemo(
    () =>
      marchingArmies.map((army) => {
        const pos = estimateMarchingArmyPos(army, armyClockMs);
        return {
          army,
          pos,
          originNorm: worldToNorm(army.originX, army.originZ),
          targetNorm: worldToNorm(army.targetX, army.targetZ),
          currNorm: worldToNorm(pos.x, pos.z),
        };
      }),
    [marchingArmies, armyClockMs],
  );

  const showCities = activeFilter === 'all' || activeFilter === 'cities';
  const showMonuments = activeFilter === 'all' || activeFilter === 'monuments';
  const showDungeons = activeFilter === 'all' || activeFilter === 'dungeons';
  const showWonders = activeFilter === 'all' || activeFilter === 'wonders';
  const showArmies = activeFilter === 'all' || activeFilter === 'armies';

  const handleJumpToSelected = useCallback(() => {
    if (!selectedPoint) return;
    if (selectedPoint.wonder && selectedPoint.wonder.actionType && selectedPoint.wonder.actionType !== 'fly' && onTriggerWonderAction) {
      onTriggerWonderAction(selectedPoint.wonder);
      setIsExpanded(false);
    } else {
      flyAndClose(selectedPoint.x, selectedPoint.z, selectedPoint.name);
    }
  }, [flyAndClose, onTriggerWonderAction, selectedPoint]);

  return (
    <>
      {/* رادار کوچک تعاملی سیاره (۱۱۰×۱۱۰px) در گوشه بالا سمت چپ دنیای سه‌بعدی — جمع‌شونده روی موبایل و دسکتاپ */}
      {hideCollapsedChip ? null : isWidgetCollapsed ? (
        <CityCollapsibleWorldMapChip
          label={getHudText('worldMap', activeLang)}
          isExpanded={false}
          activeCitiesCount={cities.length}
          onToggleCollapse={handleToggleWidgetCollapse}
          onOpenFullMap={() => setIsExpanded(true)}
          language={activeLang}
        />
      ) : (
      <div
        dir={dir}
        aria-label={getHudText('worldMap', activeLang)}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="pointer-events-none flex flex-col items-start gap-1.5"
      >
        <div
          style={{ width: MINIMAP_SIZE_PX, height: MINIMAP_SIZE_PX }}
          className="pointer-events-auto relative rounded-2xl overflow-hidden border-2 border-amber-400/55 bg-[#070d1c] shadow-[0_12px_30px_rgba(0,0,0,0.78)] select-none group"
        >
          {/* سطح کلیک‌پذیر نقشه کوچک برای پرواز نرم دوربین به هر مختصات */}
          <div
            role="button"
            tabIndex={0}
            aria-label="کلیک روی نقشه کوچک برای حرکت نرم دوربین یا دوبار کلیک برای نقشه کامل"
            title="کلیک روی هر نقطه: پرواز نرم دوربین · دکمه بالا: نقشه کامل جهان"
            onClick={(e) => handleSurfaceClick(e, false)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              setIsExpanded(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setIsExpanded(true);
              }
            }}
            className="relative w-full h-full cursor-crosshair focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            {terrainMapUrl ? (
              <img
                src={terrainMapUrl}
                alt={`نقشه توپوگرافی ${planetName}`}
                draggable={false}
                className="w-full h-full object-cover pointer-events-none select-none"
              />
            ) : (
              <div className="w-full h-full bg-slate-900" />
            )}

            {/* شبکه مختصات ظریف و لایه برداری نشانگرها + کادر دید زنده دوربین */}
            <svg
              viewBox="0 0 100 100"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              {/* خطوط شبکه تاکتیکی */}
              <line x1="50" y1="0" x2="50" y2="100" stroke="rgba(255,255,255,0.12)" strokeWidth="0.45" />
              <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.12)" strokeWidth="0.45" />
              <circle cx="50" cy="50" r="34" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="0.45" strokeDasharray="2 2" />

              {/* مسیر ارتش‌های در حال حرکت */}
              {liveArmies.map(({ army, originNorm, targetNorm, currNorm }) => (
                <g key={army.id}>
                  <line
                    x1={originNorm.u * 100}
                    y1={originNorm.v * 100}
                    x2={targetNorm.u * 100}
                    y2={targetNorm.v * 100}
                    stroke={army.faction === 'player' ? '#fbbf24' : '#38bdf8'}
                    strokeWidth="0.9"
                    strokeDasharray="2.2 1.6"
                    opacity="0.85"
                  />
                  <circle
                    cx={currNorm.u * 100}
                    cy={currNorm.v * 100}
                    r="2.6"
                    fill={army.faction === 'player' ? '#facc15' : '#38bdf8'}
                    stroke="#070d1c"
                    strokeWidth="0.9"
                  />
                </g>
              ))}

              {/* هیولاهای مهاجم دانجن */}
              {raidMonsters.map((m) => {
                const n = worldToNorm(m.x, m.z);
                return (
                  <circle
                    key={m.id}
                    cx={n.u * 100}
                    cy={n.v * 100}
                    r="2.1"
                    fill="#fb7185"
                    stroke="#4c0519"
                    strokeWidth="0.7"
                  />
                );
              })}

              {/* شگفتی‌ها (لندمارک، آتشفشان، دروازه جهنم) */}
              {wonders
                .filter((w) => w.kind === 'landmark' || w.kind === 'volcano' || w.kind === 'hell_gate')
                .map((w) => {
                  const n = worldToNorm(w.x, w.z);
                  const x = n.u * 100;
                  const y = n.v * 100;
                  return (
                    <polygon
                      key={w.id}
                      points={`${x},${y - 3.1} ${x + 2.7},${y + 2.2} ${x - 2.7},${y + 2.2}`}
                      fill={w.color}
                      stroke="#070d1c"
                      strokeWidth="0.7"
                    />
                  );
                })}

              {/* دانجن‌ها (لوزی بنفش/قرمز) */}
              {dungeons.map((d) => {
                const n = worldToNorm(d.x, d.z);
                const x = n.u * 100;
                const y = n.v * 100;
                const isCleared = clearedSet.has(d.dungeon.id);
                const threat = dungeonThreatStates[d.dungeon.id];
                const fill = isCleared ? '#64748b' : threat?.isBreached ? '#f43f5e' : '#c084fc';
                return (
                  <polygon
                    key={d.dungeon.id}
                    points={`${x},${y - 2.8} ${x + 2.8},${y} ${x},${y + 2.8} ${x - 2.8},${y}`}
                    fill={fill}
                    stroke="#070d1c"
                    strokeWidth="0.8"
                  />
                );
              })}

              {/* شهرهای بومی و شهر اصلی بازیکن */}
              {cities.map((c) => {
                const n = worldToNorm(c.x, c.z);
                const x = n.u * 100;
                const y = n.v * 100;
                if (c.isPlayerCity) {
                  return (
                    <g key={c.id}>
                      <circle cx={x} cy={y} r="4.6" fill="rgba(56,189,248,0.28)" />
                      <circle cx={x} cy={y} r="3.1" fill="#fbbf24" stroke="#070d1c" strokeWidth="1" />
                    </g>
                  );
                }
                const rel = nativeCityStatuses[c.id];
                const fill =
                  rel === 'allied' || rel === 'conquered' ? '#34d399' : '#e2e8f0';
                return (
                  <circle
                    key={c.id}
                    cx={x}
                    cy={y}
                    r="2.4"
                    fill={fill}
                    stroke="#070d1c"
                    strokeWidth="0.8"
                  />
                );
              })}

              {/* افکت حلقه کلیک روی نقشه کوچک */}
              {clickPing && (
                <circle
                  cx={clickPing.u * 100}
                  cy={clickPing.v * 100}
                  r="5.5"
                  fill="none"
                  stroke="#fde047"
                  strokeWidth="1.4"
                />
              )}

              {/* محدوده دید زنده دوربین و جهت نگاه */}
              <rect
                ref={miniCamBoxRef}
                x="40"
                y="65"
                width="18"
                height="14"
                rx="1.5"
                fill="rgba(255,255,255,0.12)"
                stroke="#f8fafc"
                strokeWidth="1.25"
              />
              <line
                ref={miniCamHeadingRef}
                x1="50"
                y1="72"
                x2="50"
                y2="65"
                stroke="#38bdf8"
                strokeWidth="1.1"
                strokeLinecap="round"
              />
              <circle
                ref={miniCamCenterRef}
                cx="50"
                cy="72"
                r="1.35"
                fill="#38bdf8"
              />
            </svg>

            {/* نشانگر شمال (N) */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 px-1 rounded bg-[#070d1c]/80 text-[8px] font-black text-amber-300 leading-tight"
            >
              {activeLang === 'en' ? 'N' : 'ش'}
            </span>
          </div>

          {/* دکمه گوشه بالا-چپ رادار برای جمع کردن نقشه کوچک */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggleWidgetCollapse();
            }}
            aria-expanded={true}
            aria-label={pickLocalizedText('جمع کردن نقشه جهان', 'Collapse world map', activeLang)}
            title={pickLocalizedText('جمع کردن نقشه جهان', 'Collapse world map', activeLang)}
            className="pointer-events-auto absolute top-1 left-1 w-7 h-7 rounded-lg bg-[#070d1c]/88 hover:bg-slate-800 border border-white/25 text-slate-200 hover:text-white flex items-center justify-center shadow-md transition-colors cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {/* دکمه گوشه بالا-راست رادار برای باز کردن فوری نقشه کامل جهان */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsExpanded(true);
            }}
            aria-label={getHudText('worldMap', activeLang)}
            title={getHudText('worldMap', activeLang)}
            className="pointer-events-auto absolute top-1 right-1 w-7 h-7 rounded-lg bg-[#070d1c]/88 hover:bg-amber-400 hover:text-slate-950 border border-amber-400/50 text-amber-200 flex items-center justify-center shadow-md transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* نوار دکمه باز کردن نقشه کامل با ناحیه لمس استاندارد زیر رادار ۱۱۰px */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsExpanded(true);
          }}
          aria-label={getHudText('worldMap', activeLang)}
          className="pointer-events-auto w-[110px] min-h-[34px] px-2 py-1 rounded-xl bg-[#070d1c]/92 hover:bg-[#101c36] border border-amber-400/45 text-[11px] font-extrabold text-amber-200 flex items-center justify-between gap-1 shadow-lg transition-colors cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <span className="truncate">{getHudText('worldMap', activeLang)}</span>
          <Maximize2 className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
        </button>
      </div>
      )}

      {/* مودال نقشه کامل جهان (Expanded World Map) — رندر در Portal با z-[90] بالاتر از هدر و داک موبایل */}
      {isExpanded &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label={`نقشه کامل جهان ${planetName}`}
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            onClick={() => setIsExpanded(false)}
            className="pointer-events-auto fixed inset-0 z-[90] bg-black/88 flex items-center justify-center px-2 sm:px-4 pt-[max(env(safe-area-inset-top),14px)] pb-[max(env(safe-area-inset-bottom),14px)] overflow-x-hidden"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-5xl max-h-full rounded-2xl sm:rounded-3xl bg-[#070e1f] border border-amber-400/40 shadow-[0_24px_70px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden"
            >
              {/* هدر نقشه کامل جهان */}
              <div className="px-3 sm:px-4 py-2.5 sm:py-3 border-b border-white/10 bg-[#0b152c] flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <Compass className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300 shrink-0" aria-hidden="true" />
                    <h2 className="text-xs sm:text-base font-black text-white truncate">
                      {pickLocalizedText(
                        `نقشه کامل سیاره ${planetName}`,
                        `Full World Map: ${planetName}`,
                        activeLang,
                      )}
                    </h2>
                  </div>
                  <p className="text-[10px] sm:text-[11px] text-slate-300 mt-0.5 truncate">
                    اقلیم: {biomeThemeLabelFa} · روی هر پین بزنید تا نام و دکمه پرش دوربین باز شود
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    ref={minimapCoordsTextRef}
                    dir="ltr"
                    className="hidden sm:inline-block text-[11px] font-mono text-sky-300 tabular-nums"
                  >
                    {Math.round(playerVillage.x)}, {Math.round(playerVillage.z)}
                  </span>
                  <button
                    type="button"
                    onClick={() => flyAndClose(playerVillage.x, playerVillage.z, playerVillage.name)}
                    className="min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-xs font-extrabold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Crosshair className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="hidden xs:inline sm:inline">پایتخت</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsExpanded(false)}
                    aria-label="بستن نقشه کامل جهان"
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* بدنه اصلی: نقشه تعاملی بزرگ + کارت نقطه انتخاب‌شده + فهرست فیلترها */}
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_310px] overflow-hidden">
                {/* بوم نقشه کامل سیاره */}
                <div className="relative p-2.5 sm:p-4 flex flex-col items-center justify-center bg-[#050a16] overflow-y-auto overscroll-contain min-h-[250px]">
                  <div
                    role="application"
                    aria-label="بوم نقشه کامل سیاره برای انتخاب مقصد دوربین"
                    onClick={(e) => handleSurfaceClick(e, true)}
                    onMouseMove={handleExpandedPointerMove}
                    onMouseLeave={() => setExpandedHover(null)}
                    className="relative w-full max-w-[480px] aspect-square rounded-2xl overflow-hidden border-2 border-amber-400/45 bg-[#070d1c] shadow-[0_14px_45px_rgba(0,0,0,0.85)] cursor-crosshair select-none shrink-0"
                  >
                    {terrainMapUrl && (
                      <img
                        src={terrainMapUrl}
                        alt={`نقشه کامل ${planetName}`}
                        draggable={false}
                        className="w-full h-full object-cover pointer-events-none select-none"
                      />
                    )}

                    {/* لایه برداری خطوط لشکرکشی و کادر دید زنده دوربین */}
                    <svg
                      viewBox="0 0 100 100"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                      aria-hidden="true"
                    >
                      <line x1="25" y1="0" x2="25" y2="100" stroke="rgba(255,255,255,0.08)" strokeWidth="0.3" />
                      <line x1="50" y1="0" x2="50" y2="100" stroke="rgba(255,255,255,0.14)" strokeWidth="0.35" />
                      <line x1="75" y1="0" x2="75" y2="100" stroke="rgba(255,255,255,0.08)" strokeWidth="0.3" />
                      <line x1="0" y1="25" x2="100" y2="25" stroke="rgba(255,255,255,0.08)" strokeWidth="0.3" />
                      <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.14)" strokeWidth="0.35" />
                      <line x1="0" y1="75" x2="100" y2="75" stroke="rgba(255,255,255,0.08)" strokeWidth="0.3" />

                      {/* خطوط حرکت ارتش‌ها */}
                      {showArmies &&
                        liveArmies.map(({ army, originNorm, targetNorm }) => (
                          <line
                            key={`line_${army.id}`}
                            x1={originNorm.u * 100}
                            y1={originNorm.v * 100}
                            x2={targetNorm.u * 100}
                            y2={targetNorm.v * 100}
                            stroke={army.faction === 'player' ? '#fbbf24' : '#38bdf8'}
                            strokeWidth="0.7"
                            strokeDasharray="1.8 1.2"
                            opacity="0.9"
                          />
                        ))}

                      {/* کادر محدوده دید فعلی دوربین */}
                      <rect
                        ref={expandedCamBoxRef}
                        x="40"
                        y="65"
                        width="18"
                        height="14"
                        rx="1.2"
                        fill="rgba(56,189,248,0.12)"
                        stroke="#f8fafc"
                        strokeWidth="0.75"
                      />
                      <line
                        ref={expandedCamHeadingRef}
                        x1="50"
                        y1="72"
                        x2="50"
                        y2="65"
                        stroke="#38bdf8"
                        strokeWidth="0.75"
                        strokeLinecap="round"
                      />
                      <circle
                        ref={expandedCamCenterRef}
                        cx="50"
                        cy="72"
                        r="0.9"
                        fill="#38bdf8"
                      />
                    </svg>

                    {/* برچسب‌های زیست‌بوم‌ها روی نقشه */}
                    {biomeRegions.map((reg) => (
                      <div
                        key={reg.id}
                        style={{ left: `${reg.u * 100}%`, top: `${reg.v * 100}%` }}
                        className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-[9px] sm:text-[10px] font-black tracking-tight opacity-70 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] whitespace-nowrap ${reg.tone}`}
                      >
                        {reg.label}
                      </div>
                    ))}

                    {/* پین‌های سازه‌های باستانی ایران‌شهر (فیروزه‌ای-طلایی) */}
                    {showMonuments &&
                      monuments.map((m) => {
                        const n = worldToNorm(m.x, m.z);
                        const isSelected = selectedPoint?.id === `mon_${m.id}`;
                        const showLabel = shouldShowWorldMapPinLabel({
                          pinId: `mon_${m.id}`,
                          selectedPinId: selectedPoint?.id,
                        });
                        return (
                          <button
                            key={`pin_mon_${m.id}`}
                            type="button"
                            aria-label={`سازه باستانی ${m.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPoint({
                                id: `mon_${m.id}`,
                                name: m.name,
                                subtitle: m.subtitle,
                                categoryLabelFa: 'سازه باستانی ایران‌شهر',
                                x: m.x,
                                z: m.z,
                                accent: 'teal',
                              });
                            }}
                            style={{ left: `${n.u * 100}%`, top: `${n.v * 100}%` }}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 min-w-[34px] min-h-[34px] flex flex-col items-center justify-center gap-0.5 cursor-pointer focus-visible:outline-none ${
                              isSelected ? 'z-50' : 'z-[25]'
                            }`}
                          >
                            <span
                              className={`w-7 h-7 rounded-lg border-2 shadow-lg flex items-center justify-center transition-transform bg-gradient-to-br from-teal-400 to-cyan-500 text-slate-950 ${
                                isSelected
                                  ? 'scale-125 border-amber-300 ring-2 ring-amber-300/60'
                                  : 'border-amber-300/90 hover:scale-110'
                              }`}
                            >
                              <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
                            </span>
                            {showLabel && (
                              <span className="px-1.5 py-0.5 rounded bg-[#051a20]/95 border border-teal-300/75 text-[10px] font-black text-amber-200 whitespace-nowrap max-w-[130px] truncate shadow-md">
                                {m.name}
                              </span>
                            )}
                          </button>
                        );
                      })}

                    {/* نشانگرهای شگفتی‌ها و بناهای عظیم (فقط آیکون، نام صرفاً هنگام انتخاب) */}
                    {showWonders &&
                      wonders.map((w) => {
                        const n = worldToNorm(w.x, w.z);
                        const isSelected = selectedPoint?.id === `w_${w.id}`;
                        const showLabel = shouldShowWorldMapPinLabel({
                          pinId: `w_${w.id}`,
                          selectedPinId: selectedPoint?.id,
                        });
                        return (
                          <button
                            key={w.id}
                            type="button"
                            aria-label={w.name}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPoint({
                                id: `w_${w.id}`,
                                name: w.name,
                                subtitle: w.subtitle,
                                categoryLabelFa: 'شگفتی سیاره',
                                x: w.x,
                                z: w.z,
                                accent: 'orange',
                                wonder: w,
                              });
                            }}
                            onMouseEnter={() =>
                              setExpandedHover({ x: Math.round(w.x), z: Math.round(w.z), label: w.name })
                            }
                            style={{ left: `${n.u * 100}%`, top: `${n.v * 100}%` }}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex flex-col items-center justify-center gap-0.5 cursor-pointer focus-visible:outline-none ${
                              isSelected ? 'z-50' : 'z-10'
                            }`}
                          >
                            <span
                              className={`w-6 h-6 rounded-lg border shadow-lg flex items-center justify-center transition-transform ${
                                isSelected ? 'scale-125 border-amber-200 ring-2 ring-amber-300/60' : 'border-white/70 hover:scale-110'
                              }`}
                              style={{ backgroundColor: `${w.color}e6` }}
                            >
                              {w.kind === 'volcano' || w.kind === 'hell_gate' ? (
                                <Flame className="w-3.5 h-3.5 text-slate-950" aria-hidden="true" />
                              ) : w.kind === 'underwater' ? (
                                <Waves className="w-3.5 h-3.5 text-slate-950" aria-hidden="true" />
                              ) : w.kind === 'sky_city' || w.kind === 'black_hole' ? (
                                <Sparkles className="w-3.5 h-3.5 text-slate-950" aria-hidden="true" />
                              ) : (
                                <Mountain className="w-3.5 h-3.5 text-slate-950" aria-hidden="true" />
                              )}
                            </span>
                            {showLabel && (
                              <span className="px-1.5 py-0.5 rounded bg-[#060b18]/95 border border-amber-300/60 text-[10px] font-extrabold text-amber-200 whitespace-nowrap max-w-[125px] truncate shadow-md">
                                {w.name}
                              </span>
                            )}
                          </button>
                        );
                      })}

                    {/* نشانگرهای دانجن‌ها (فقط آیکون، نام صرفاً هنگام انتخاب) */}
                    {showDungeons &&
                      dungeons.map((d) => {
                        const n = worldToNorm(d.x, d.z);
                        const isCleared = clearedSet.has(d.dungeon.id);
                        const threat = dungeonThreatStates[d.dungeon.id];
                        const isSelected = selectedPoint?.id === `d_${d.dungeon.id}`;
                        const showLabel = shouldShowWorldMapPinLabel({
                          pinId: `d_${d.dungeon.id}`,
                          selectedPinId: selectedPoint?.id,
                        });
                        return (
                          <button
                            key={d.dungeon.id}
                            type="button"
                            aria-label={d.dungeon.name}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPoint({
                                id: `d_${d.dungeon.id}`,
                                name: d.dungeon.name,
                                subtitle: isCleared
                                  ? 'پاکسازی‌شده'
                                  : `قدرت دشمن: ${d.dungeon.baseEnemyPower.toLocaleString('fa-IR')}`,
                                categoryLabelFa: 'دانجن',
                                x: d.x,
                                z: d.z,
                                accent: 'purple',
                              });
                            }}
                            onMouseEnter={() =>
                              setExpandedHover({
                                x: Math.round(d.x),
                                z: Math.round(d.z),
                                label: d.dungeon.name,
                              })
                            }
                            style={{ left: `${n.u * 100}%`, top: `${n.v * 100}%` }}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex flex-col items-center justify-center gap-0.5 cursor-pointer focus-visible:outline-none ${
                              isSelected ? 'z-50' : 'z-20'
                            }`}
                          >
                            <span
                              className={`w-6 h-6 rounded-md rotate-45 border shadow-lg flex items-center justify-center transition-transform ${
                                isCleared
                                  ? 'bg-slate-700/95 border-slate-400 text-slate-200'
                                  : threat?.isBreached
                                    ? 'bg-rose-600 border-rose-200 text-white'
                                    : 'bg-purple-600 border-purple-200 text-white'
                              } ${isSelected ? 'scale-125 ring-2 ring-purple-300/70' : 'hover:scale-110'}`}
                            >
                              <Skull className="w-3.5 h-3.5 -rotate-45" aria-hidden="true" />
                            </span>
                            {showLabel && (
                              <span className="mt-0.5 px-1.5 py-0.5 rounded bg-[#140724]/95 border border-purple-400/60 text-[10px] font-extrabold text-purple-100 whitespace-nowrap max-w-[125px] truncate shadow-md">
                                {d.dungeon.name}
                              </span>
                            )}
                          </button>
                        );
                      })}

                    {/* نشانگرهای شهرها: نام کامل صرفاً برای پایتخت + شهر انتخاب‌شده */}
                    {showCities &&
                      cities.map((c) => {
                        const n = worldToNorm(c.x, c.z);
                        const rel = nativeCityStatuses[c.id];
                        const isAllied = rel === 'allied' || rel === 'conquered';
                        const isSelected = selectedPoint?.id === `c_${c.id}`;
                        const showLabel = shouldShowWorldMapPinLabel({
                          pinId: `c_${c.id}`,
                          isCapital: c.isPlayerCity,
                          selectedPinId: selectedPoint?.id,
                        });
                        const statusText = c.isPlayerCity
                          ? 'پایتخت تمدن شما'
                          : rel === 'allied'
                            ? 'متحد'
                            : rel === 'conquered'
                              ? 'فتح‌شده'
                              : c.raceName;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            aria-label={c.name}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPoint({
                                id: `c_${c.id}`,
                                name: c.name,
                                subtitle: statusText,
                                categoryLabelFa: c.isPlayerCity ? 'پایتخت' : 'شهر بومی',
                                x: c.x,
                                z: c.z,
                                accent: c.isPlayerCity ? 'amber' : isAllied ? 'emerald' : 'sky',
                              });
                            }}
                            onMouseEnter={() =>
                              setExpandedHover({ x: Math.round(c.x), z: Math.round(c.z), label: c.name })
                            }
                            style={{ left: `${n.u * 100}%`, top: `${n.v * 100}%` }}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 min-w-[34px] min-h-[34px] flex flex-col items-center justify-center gap-0.5 cursor-pointer focus-visible:outline-none ${
                              isSelected ? 'z-50' : c.isPlayerCity ? 'z-[35]' : 'z-30'
                            }`}
                          >
                            <span
                              className={`w-7 h-7 rounded-full border-2 shadow-lg flex items-center justify-center transition-transform ${
                                c.isPlayerCity
                                  ? 'bg-amber-400 border-white text-slate-950'
                                  : isAllied
                                    ? 'bg-emerald-500 border-emerald-100 text-slate-950'
                                    : 'bg-sky-500 border-white text-slate-950'
                              } ${isSelected ? 'scale-125 ring-2 ring-white/75' : 'hover:scale-110'}`}
                            >
                              {c.isPlayerCity ? (
                                <MapPin className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </span>
                            {showLabel && (
                              <span
                                className={`px-1.5 py-0.5 rounded border text-[9px] sm:text-[10px] font-black whitespace-nowrap max-w-[120px] truncate shadow-md ${
                                  c.isPlayerCity
                                    ? 'bg-amber-950/95 border-amber-400/80 text-amber-200'
                                    : isAllied
                                      ? 'bg-emerald-950/95 border-emerald-400/65 text-emerald-200'
                                      : 'bg-[#071124]/95 border-sky-400/65 text-sky-100'
                                }`}
                              >
                                {c.name}
                              </span>
                            )}
                          </button>
                        );
                      })}

                    {/* نشانگرهای ارتش‌های در حال حرکت */}
                    {showArmies &&
                      liveArmies.map(({ army, pos, currNorm }) => {
                        const isSelected = selectedPoint?.id === `a_${army.id}`;
                        return (
                          <button
                            key={army.id}
                            type="button"
                            aria-label={army.label}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPoint({
                                id: `a_${army.id}`,
                                name: army.label,
                                subtitle: `مسیر: ${army.originName} ⇠ ${army.targetName}`,
                                categoryLabelFa: 'ستون نظامی',
                                x: pos.x,
                                z: pos.z,
                                accent: 'amber',
                              });
                            }}
                            style={{ left: `${currNorm.u * 100}%`, top: `${currNorm.v * 100}%` }}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 cursor-pointer ${
                              isSelected ? 'z-50' : 'z-40'
                            }`}
                          >
                            <span
                              className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shadow-lg ${
                                army.faction === 'player'
                                  ? 'bg-amber-400 border-slate-950 text-slate-950'
                                  : 'bg-cyan-400 border-slate-950 text-slate-950'
                              }`}
                            >
                              <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                            </span>
                            {isSelected && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-950/95 border border-amber-300/60 text-[10px] font-bold text-amber-200 whitespace-nowrap max-w-[120px] truncate shadow">
                                {army.label}
                              </span>
                            )}
                          </button>
                        );
                      })}

                    {/* هیولاهای مهاجم روی نقشه کامل */}
                    {showArmies &&
                      raidMonsters.map((m) => {
                        const n = worldToNorm(m.x, m.z);
                        const isSelected = selectedPoint?.id === `r_${m.id}`;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            aria-label={m.monsterName}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPoint({
                                id: `r_${m.id}`,
                                name: m.monsterName,
                                subtitle: `خروج از ${m.dungeonName}`,
                                categoryLabelFa: 'هیولای مهاجم',
                                x: m.x,
                                z: m.z,
                                accent: 'rose',
                              });
                            }}
                            style={{ left: `${n.u * 100}%`, top: `${n.v * 100}%` }}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-rose-600 border border-rose-200 text-white flex items-center justify-center shadow cursor-pointer ${
                              isSelected ? 'z-50 scale-125' : 'z-40'
                            }`}
                          >
                            <Skull className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        );
                      })}

                    {/* جهات چهارگانه قطب‌نما */}
                    <span className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#060b18]/85 text-[10px] font-black text-amber-300">
                      شمال
                    </span>
                    <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#060b18]/85 text-[10px] font-bold text-slate-300">
                      جنوب
                    </span>
                    <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-[#060b18]/85 text-[10px] font-bold text-slate-300">
                      شرق
                    </span>
                    <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-[#060b18]/85 text-[10px] font-bold text-slate-300">
                      غرب
                    </span>
                  </div>

                  {/* کارت فشرده نقطه انتخاب‌شده با دکمه «پرش دوربین» */}
                  {selectedPoint && (
                    <div
                      dir="rtl"
                      className="mt-2.5 w-full max-w-[480px] rounded-xl bg-[#0b1830] border border-amber-400/55 px-3 py-2 shadow-xl flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-extrabold text-teal-300 shrink-0">
                            {selectedPoint.categoryLabelFa}
                          </span>
                          <span dir="ltr" className="text-[10px] font-mono text-slate-400 tabular-nums">
                            ({Math.round(selectedPoint.x)}, {Math.round(selectedPoint.z)})
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm font-black text-white truncate">
                          {selectedPoint.name}
                        </div>
                        <div className="text-[10px] sm:text-[11px] text-slate-300 truncate">
                          {selectedPoint.subtitle}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleJumpToSelected}
                        className="min-h-[44px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>پرش دوربین</span>
                      </button>
                    </div>
                  )}

                  {/* نوار راهنمای پایین نقشه و مختصات اشاره‌گر */}
                  <div className="mt-2 w-full max-w-[480px] flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] sm:text-[11px] text-slate-300">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                        پایتخت
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
                        شهر
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-sm bg-gradient-to-br from-teal-400 to-cyan-500 border border-amber-300" />
                        سازه‌های باستانی
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rotate-45 bg-purple-500" />
                        دانجن
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-sm bg-orange-400" />
                        شگفتی
                      </span>
                    </div>
                    {expandedHover && (
                      <span dir="ltr" className="font-mono text-sky-300 tabular-nums">
                        ({expandedHover.x}, {expandedHover.z})
                      </span>
                    )}
                  </div>
                </div>

                {/* ستون فهرست سریع مکان‌ها و فیلتر لایه‌ها */}
                <aside className="border-t lg:border-t-0 lg:border-r border-white/10 bg-[#0a1328] flex flex-col min-h-0 max-h-[34dvh] lg:max-h-none">
                  <div className="p-2 border-b border-white/10 flex items-center gap-1.5 overflow-x-auto overscroll-contain shrink-0">
                    {(
                      [
                        { id: 'all', label: 'همه' },
                        { id: 'cities', label: `شهرها (${cities.length.toLocaleString('fa-IR')})` },
                        {
                          id: 'monuments',
                          label: `سازه‌های باستانی (${monuments.length.toLocaleString('fa-IR')})`,
                        },
                        { id: 'dungeons', label: `دانجن (${dungeons.length.toLocaleString('fa-IR')})` },
                        { id: 'wonders', label: `شگفتی (${wonders.length.toLocaleString('fa-IR')})` },
                        {
                          id: 'armies',
                          label: `ارتش (${(liveArmies.length + raidMonsters.length).toLocaleString('fa-IR')})`,
                        },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveFilter(tab.id)}
                        className={`min-h-[44px] px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          activeFilter === tab.id
                            ? tab.id === 'monuments'
                              ? 'bg-gradient-to-l from-teal-400 to-amber-300 text-slate-950'
                              : 'bg-amber-400 text-slate-950'
                            : 'bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-white/10'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 overflow-y-auto overscroll-contain p-2.5 space-y-2">
                    {/* لیست سازه‌های باستانی ایران‌شهر */}
                    {showMonuments && monuments.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-extrabold text-teal-300 px-1">
                          سازه‌های باستانی ایران‌شهر
                        </div>
                        {monuments.map((m) => (
                          <div
                            key={`list_mon_${m.id}`}
                            className="w-full px-2.5 py-2 rounded-xl bg-[#072129] border border-teal-400/45 flex items-center justify-between gap-2"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedPoint({
                                  id: `mon_${m.id}`,
                                  name: m.name,
                                  subtitle: m.subtitle,
                                  categoryLabelFa: 'سازه باستانی ایران‌شهر',
                                  x: m.x,
                                  z: m.z,
                                  accent: 'teal',
                                })
                              }
                              className="min-w-0 flex-1 text-right cursor-pointer"
                            >
                              <div className="text-xs font-black text-amber-200 truncate">{m.name}</div>
                              <div className="text-[10px] text-teal-100/80 truncate">{m.subtitle}</div>
                            </button>
                            <button
                              type="button"
                              onClick={() => flyAndClose(m.x, m.z, m.name)}
                              className="min-h-[44px] px-2.5 rounded-lg bg-gradient-to-l from-teal-400 to-amber-300 hover:brightness-110 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                            >
                              <span>🎯 مشاهده روی نقشه</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {activeFilter === 'monuments' && monuments.length === 0 && (
                      <div className="py-6 text-center text-xs text-slate-400 px-2">
                        هنوز هیچ سازه باستانی در ایران‌شهر ساخته نشده است.
                      </div>
                    )}

                    {/* لیست شهرها */}
                    {showCities && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold text-slate-400 px-1">شهرها و تمدن‌ها</div>
                        {cities.map((c) => {
                          const rel = nativeCityStatuses[c.id];
                          const statusText = c.isPlayerCity
                            ? 'پایتخت شما'
                            : rel === 'allied'
                              ? 'متحد'
                              : rel === 'conquered'
                                ? 'فتح‌شده'
                                : c.raceName;
                          return (
                            <button
                              key={`list_${c.id}`}
                              type="button"
                              onClick={() => flyAndClose(c.x, c.z, c.name)}
                              className="w-full min-h-[44px] px-2.5 py-1.5 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-white/10 flex items-center justify-between gap-2 text-right transition-colors cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold text-white truncate">{c.name}</div>
                                <div className="text-[10px] text-slate-400 truncate">{statusText}</div>
                              </div>
                              <Navigation className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* لیست دانجن‌ها */}
                    {showDungeons && dungeons.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold text-slate-400 px-1">دانجن‌ها</div>
                        {dungeons.map((d) => {
                          const isCleared = clearedSet.has(d.dungeon.id);
                          return (
                            <button
                              key={`list_${d.dungeon.id}`}
                              type="button"
                              onClick={() => flyAndClose(d.x, d.z, d.dungeon.name)}
                              className="w-full min-h-[44px] px-2.5 py-1.5 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-purple-500/25 flex items-center justify-between gap-2 text-right transition-colors cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold text-purple-100 truncate">
                                  {d.dungeon.name}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {isCleared ? 'پاکسازی‌شده' : `قدرت دشمن: ${d.dungeon.baseEnemyPower.toLocaleString('fa-IR')}`}
                                </div>
                              </div>
                              <Skull className="w-4 h-4 text-purple-300 shrink-0" aria-hidden="true" />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* لیست شگفتی‌ها */}
                    {showWonders && wonders.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold text-slate-400 px-1">شگفتی‌های سیاره</div>
                        {wonders.map((w) => (
                          <button
                            key={`list_${w.id}`}
                            type="button"
                            onClick={() => {
                              if (w.actionType && w.actionType !== 'fly' && onTriggerWonderAction) {
                                onTriggerWonderAction(w);
                                setIsExpanded(false);
                              } else {
                                flyAndClose(w.x, w.z, w.name);
                              }
                            }}
                            className="w-full min-h-[44px] px-2.5 py-1.5 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-amber-500/25 flex items-center justify-between gap-2 text-right transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-amber-100 truncate">{w.name}</div>
                              <div className="text-[10px] text-slate-400 truncate">{w.subtitle}</div>
                            </div>
                            <Layers className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* لیست ارتش‌های در حال حرکت و هیولاهای مهاجم */}
                    {showArmies && (liveArmies.length > 0 || raidMonsters.length > 0) && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold text-slate-400 px-1">ارتش‌ها و تهدیدها</div>
                        {liveArmies.map(({ army, pos }) => (
                          <button
                            key={`list_${army.id}`}
                            type="button"
                            onClick={() => flyAndClose(pos.x, pos.z, army.label)}
                            className="w-full min-h-[44px] px-2.5 py-1.5 rounded-xl bg-amber-950/35 hover:bg-amber-950/60 border border-amber-400/35 flex items-center justify-between gap-2 text-right transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-amber-100 truncate">
                                {army.label}
                              </div>
                              <div className="text-[10px] text-amber-200/80 truncate">
                                مسیر: {army.originName} ⇠ {army.targetName}
                              </div>
                            </div>
                            <Swords className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                          </button>
                        ))}
                        {raidMonsters.map((m) => (
                          <button
                            key={`list_${m.id}`}
                            type="button"
                            onClick={() => flyAndClose(m.x, m.z, m.monsterName)}
                            className="w-full min-h-[44px] px-2.5 py-1.5 rounded-xl bg-rose-950/40 hover:bg-rose-950/65 border border-rose-500/40 flex items-center justify-between gap-2 text-right transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-rose-100 truncate">
                                {m.monsterName}
                              </div>
                              <div className="text-[10px] text-rose-200/80 truncate">
                                خروج از {m.dungeonName}
                              </div>
                            </div>
                            <Skull className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    )}

                    {activeFilter === 'armies' && liveArmies.length === 0 && raidMonsters.length === 0 && (
                      <div className="py-6 text-center text-xs text-slate-400">
                        در حال حاضر هیچ ارتش یا هیولای مهاجمی در مسیر نیست.
                      </div>
                    )}
                  </div>
                </aside>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
