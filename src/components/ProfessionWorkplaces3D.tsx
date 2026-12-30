import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { StaticMergedGroup } from './StaticMergedGroup';
import {
  PROFESSION_WORKPLACE_SPECS,
  shouldShowProfessionBuilding3D,
  type NewWorkplaceBuildingKey,
  type ProfessionWorkplacePlacementSpec,
} from '../utils/mainHouseProgressionEngine';
import {
  computeBuildingTerraceFoundation,
  getFlutedPillarGeometry,
  getGabledRoofGeometry,
  getGateArchGeometry,
  getGrandDomeGeometry,
} from '../utils/worldPhysics3D';
import type { GraphicsQuality } from '../utils/graphicsProfile';
import { applyProceduralPbrMapsToMaterial } from '../utils/proceduralPbrTextureCache';

export interface WorkplaceMeshProps {
  accentColor?: string;
  nightIntensity?: number;
  allowDecorShadows?: boolean;
  graphicsQuality?: GraphicsQuality;
}

const WORLD_SCALE = 10;

/**
 * بازارچه و انبار بازرگانی (Merchant / Trade):
 * سکوی سنگی، تالار انبار چوبی، سایبان راه‌راه فروش، جعبه‌های کالا و بشکه‌ها
 */
export const MarketWarehouseMesh: React.FC<WorkplaceMeshProps> = ({
  accentColor = '#d97706',
  nightIntensity = 0,
  allowDecorShadows = true,
  graphicsQuality = 'high',
}) => {
  const roofGeo = useMemo(() => getGabledRoofGeometry(false), []);
  const glow = 0.25 + nightIntensity * 1.9;
  const nightKey = Math.round(nightIntensity * 4);

  return (
    <StaticMergedGroup
      batchKey={`workplace_market_${accentColor}_${nightKey}`}
      castShadow={allowDecorShadows}
      receiveShadow={allowDecorShadows}
      pbrQuality={graphicsQuality}
      mattePbrKind="building_adobe_stone"
      metalPbrKind="metal_bronze_armor"
      baseContactDarkening={0.22}
    >
      {/* سکوی سنگی محوطه بازار و انبار */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.38, 0.1, 1.16]} />
        <meshStandardMaterial color="#64748b" roughness={0.88} metalness={0.1} />
      </mesh>
      {/* بدنه اصلی انبار بازرگانی */}
      <mesh position={[0, 0.34, -0.14]} castShadow receiveShadow>
        <boxGeometry args={[1.08, 0.48, 0.68]} />
        <meshStandardMaterial color="#efe5d2" roughness={0.8} metalness={0.05} />
      </mesh>
      {/* تیرک‌های چوبی گوشه‌ها و درگاه */}
      <mesh position={[0, 0.59, -0.14]} castShadow>
        <boxGeometry args={[1.14, 0.05, 0.74]} />
        <meshStandardMaterial color="#5c3a21" roughness={0.75} metalness={0.1} />
      </mesh>
      <mesh
        geometry={roofGeo}
        position={[0, 0.61, -0.14]}
        scale={[1.18, 0.62, 0.8]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#a64b2a" roughness={0.58} metalness={0.12} />
      </mesh>
      {/* دروازه دو لنگه انبار */}
      <mesh position={[0, 0.26, 0.21]} castShadow>
        <boxGeometry args={[0.32, 0.34, 0.04]} />
        <meshStandardMaterial color="#451a03" roughness={0.78} metalness={0.15} />
      </mesh>
      {/* پنجره‌های روشن انبار */}
      {[-0.34, 0.34].map((wx, i) => (
        <mesh key={`mw_win_${i}`} position={[wx, 0.38, 0.205]}>
          <boxGeometry args={[0.16, 0.15, 0.03]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#f59e0b"
            emissiveIntensity={glow}
            toneMapped={nightIntensity < 0.25}
          />
        </mesh>
      ))}
      {/* سایبان راه‌راه غرفه جلو */}
      <mesh position={[0, 0.41, 0.38]} rotation={[0.28, 0, 0]} castShadow>
        <boxGeometry args={[0.92, 0.04, 0.36]} />
        <meshStandardMaterial color={accentColor} roughness={0.62} />
      </mesh>
      <mesh position={[0, 0.425, 0.38]} rotation={[0.28, 0, 0]}>
        <boxGeometry args={[0.42, 0.042, 0.37]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.66} />
      </mesh>
      {[-0.4, 0.4].map((px, i) => (
        <mesh key={`mw_post_${i}`} position={[px, 0.22, 0.5]} castShadow>
          <cylinderGeometry args={[0.024, 0.028, 0.34, 6]} />
          <meshStandardMaterial color="#5c3a21" roughness={0.82} />
        </mesh>
      ))}
      {/* جعبه‌های کالا و بشکه‌های ذخیره */}
      <mesh position={[-0.36, 0.17, 0.36]} castShadow receiveShadow>
        <boxGeometry args={[0.2, 0.14, 0.18]} />
        <meshStandardMaterial color="#92400e" roughness={0.84} />
      </mesh>
      <mesh position={[-0.22, 0.16, 0.4]} castShadow receiveShadow>
        <boxGeometry args={[0.15, 0.12, 0.15]} />
        <meshStandardMaterial color="#b45309" roughness={0.82} />
      </mesh>
      <mesh position={[0.36, 0.18, 0.36]} castShadow receiveShadow>
        <cylinderGeometry args={[0.08, 0.09, 0.16, 8]} />
        <meshStandardMaterial color="#78350f" roughness={0.78} />
      </mesh>
      {/* بیرق طلایی بازارچه */}
      <mesh position={[0.56, 0.46, 0.36]} castShadow>
        <cylinderGeometry args={[0.016, 0.02, 0.72, 6]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.32} metalness={0.72} />
      </mesh>
      <mesh position={[0.66, 0.72, 0.36]} castShadow>
        <boxGeometry args={[0.19, 0.11, 0.02]} />
        <meshStandardMaterial color="#fbbf24" roughness={0.48} metalness={0.3} />
      </mesh>
    </StaticMergedGroup>
  );
};

/**
 * اسکله و کلبه صیادی (Fisher):
 * حوضچه آبی فیروزه‌ای، اسکله چوبی با پایه‌ها، کلبه تور و قایق پارویی کوچک
 */
export const FishingDockMesh: React.FC<WorkplaceMeshProps> = ({
  accentColor = '#0ea5e9',
  nightIntensity = 0,
  allowDecorShadows = true,
  graphicsQuality = 'high',
}) => {
  const roofGeo = useMemo(() => getGabledRoofGeometry(false), []);
  const glow = 0.28 + nightIntensity * 1.9;
  const nightKey = Math.round(nightIntensity * 4);

  return (
    <StaticMergedGroup
      batchKey={`workplace_fishing_dock_${accentColor}_${nightKey}`}
      castShadow={allowDecorShadows}
      receiveShadow={allowDecorShadows}
      pbrQuality={graphicsQuality}
      mattePbrKind="building_wood_roof"
      metalPbrKind="metal_bronze_armor"
      baseContactDarkening={0.22}
    >
      {/* سکوی ساحلی و حوضچه آب فیروزه‌ای */}
      <mesh position={[0, 0.045, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.34, 0.09, 1.18]} />
        <meshStandardMaterial color="#64748b" roughness={0.9} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.092, 0.24]} receiveShadow>
        <boxGeometry args={[1.18, 0.02, 0.56]} />
        <meshStandardMaterial
          color="#0891b2"
          emissive="#0e7490"
          emissiveIntensity={0.22}
          roughness={0.22}
          metalness={0.35}
        />
      </mesh>
      {/* عرشه چوبی اسکله و پایه‌ها */}
      <mesh position={[-0.12, 0.16, 0.16]} castShadow receiveShadow>
        <boxGeometry args={[0.42, 0.05, 0.72]} />
        <meshStandardMaterial color="#854d0e" roughness={0.82} />
      </mesh>
      {[
        [-0.28, 0.44],
        [0.04, 0.44],
        [-0.28, 0.18],
        [0.04, 0.18],
      ].map(([px, pz], i) => (
        <mesh key={`fd_pile_${i}`} position={[px, 0.13, pz]} castShadow>
          <cylinderGeometry args={[0.032, 0.036, 0.22, 6]} />
          <meshStandardMaterial color="#451a03" roughness={0.86} />
        </mesh>
      ))}
      {/* کلبه چوبی صیادی */}
      <mesh position={[-0.08, 0.34, -0.26]} castShadow receiveShadow>
        <boxGeometry args={[0.74, 0.46, 0.5]} />
        <meshStandardMaterial color="#d6c7ae" roughness={0.8} />
      </mesh>
      <mesh
        geometry={roofGeo}
        position={[-0.08, 0.58, -0.26]}
        scale={[0.84, 0.56, 0.6]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#1e5f74" roughness={0.54} metalness={0.18} />
      </mesh>
      <mesh position={[-0.08, 0.36, -0.005]}>
        <boxGeometry args={[0.2, 0.16, 0.03]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive="#fbbf24"
          emissiveIntensity={glow}
          toneMapped={nightIntensity < 0.25}
        />
      </mesh>
      {/* قایق پارویی کوچک کنار اسکله */}
      <mesh position={[0.36, 0.14, 0.28]} rotation={[0, -0.35, 0]} castShadow>
        <boxGeometry args={[0.24, 0.08, 0.48]} />
        <meshStandardMaterial color="#78350f" roughness={0.76} />
      </mesh>
      <mesh position={[0.36, 0.185, 0.28]} rotation={[0, -0.35, 0]}>
        <boxGeometry args={[0.18, 0.03, 0.36]} />
        <meshStandardMaterial color="#a16207" roughness={0.8} />
      </mesh>
      {/* فانوس سر اسکله */}
      <mesh position={[0.04, 0.31, 0.44]} castShadow>
        <cylinderGeometry args={[0.02, 0.025, 0.28, 6]} />
        <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.5} />
      </mesh>
      <mesh position={[0.04, 0.47, 0.44]}>
        <octahedronGeometry args={[0.055, 0]} />
        <meshStandardMaterial
          color="#7dd3fc"
          emissive={accentColor}
          emissiveIntensity={0.48 + nightIntensity * 1.85}
          toneMapped={false}
        />
      </mesh>
    </StaticMergedGroup>
  );
};

/**
 * کارگاه استخراج و معدن (Miner):
 * تپه سنگی پلکانی، داربست چوبی دهانه معدن، ریل، واگن سنگ معدن و بلورهای درخشان
 */
export const MineShaftMesh: React.FC<WorkplaceMeshProps> = ({
  accentColor = '#38bdf8',
  nightIntensity = 0,
  allowDecorShadows = true,
  graphicsQuality = 'high',
}) => {
  const nightKey = Math.round(nightIntensity * 4);
  const lanternGlow = 0.45 + nightIntensity * 1.95;

  return (
    <StaticMergedGroup
      batchKey={`workplace_mine_shaft_${accentColor}_${nightKey}`}
      castShadow={allowDecorShadows}
      receiveShadow={allowDecorShadows}
      pbrQuality={graphicsQuality}
      mattePbrKind="terrain_rock_cliff"
      metalPbrKind="metal_bronze_armor"
      baseContactDarkening={0.22}
    >
      {/* سکوی سنگی کارگاه معدن */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.36, 0.1, 1.2]} />
        <meshStandardMaterial color="#475569" roughness={0.92} metalness={0.12} />
      </mesh>
      {/* صخره و کوهچه دهانه معدن */}
      <mesh position={[0, 0.42, -0.22]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.56, 0]} />
        <meshStandardMaterial color="#334155" roughness={0.94} metalness={0.14} flatShading />
      </mesh>
      <mesh position={[-0.36, 0.3, -0.14]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.34, 0]} />
        <meshStandardMaterial color="#475569" roughness={0.92} flatShading />
      </mesh>
      <mesh position={[0.38, 0.28, -0.18]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.32, 0]} />
        <meshStandardMaterial color="#3f3f46" roughness={0.92} flatShading />
      </mesh>
      {/* دهانه تاریک تونل و قاب چوبی معدن */}
      <mesh position={[0, 0.27, 0.14]} castShadow>
        <boxGeometry args={[0.34, 0.36, 0.18]} />
        <meshStandardMaterial color="#0f172a" roughness={0.95} />
      </mesh>
      {[-0.2, 0.2].map((px, i) => (
        <mesh key={`ms_post_${i}`} position={[px, 0.29, 0.24]} castShadow>
          <boxGeometry args={[0.07, 0.42, 0.07]} />
          <meshStandardMaterial color="#78350f" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 0.51, 0.24]} castShadow>
        <boxGeometry args={[0.52, 0.07, 0.1]} />
        <meshStandardMaterial color="#78350f" roughness={0.8} />
      </mesh>
      {/* ریل‌های فلزی خروجی */}
      {[-0.09, 0.09].map((rx, i) => (
        <mesh key={`ms_rail_${i}`} position={[rx, 0.11, 0.36]}>
          <boxGeometry args={[0.025, 0.025, 0.44]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.38} metalness={0.78} />
        </mesh>
      ))}
      {/* واگن حامل سنگ معدن و رگه طلا/کریستال */}
      <mesh position={[0, 0.2, 0.38]} castShadow>
        <boxGeometry args={[0.24, 0.16, 0.26]} />
        <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.68} />
      </mesh>
      <mesh position={[0, 0.3, 0.38]}>
        <dodecahedronGeometry args={[0.095, 0]} />
        <meshStandardMaterial
          color="#fbbf24"
          emissive="#f59e0b"
          emissiveIntensity={0.45}
          roughness={0.32}
          metalness={0.65}
        />
      </mesh>
      {/* بلورهای آبی/آهن استخراجی کنار تونل */}
      <mesh position={[0.42, 0.19, 0.24]} rotation={[0.2, 0.4, -0.25]}>
        <octahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive={accentColor}
          emissiveIntensity={0.65 + nightIntensity * 0.6}
          roughness={0.22}
          metalness={0.5}
        />
      </mesh>
      {/* فانوس ایمنی سر تونل */}
      <mesh position={[0, 0.45, 0.31]}>
        <octahedronGeometry args={[0.05, 0]} />
        <meshStandardMaterial
          color="#fde047"
          emissive="#f59e0b"
          emissiveIntensity={lanternGlow}
          toneMapped={false}
        />
      </mesh>
    </StaticMergedGroup>
  );
};

/**
 * کارگاه صنعتگری و پیشه‌وری (Craftsman):
 * کارگاه آجری-چوبی با سقف شیروانی، میز کار بیرون، انباشت الوار و چرخ دنده تزئینی
 */
export const CraftsmanWorkshopMesh: React.FC<WorkplaceMeshProps> = ({
  accentColor = '#f59e0b',
  nightIntensity = 0,
  allowDecorShadows = true,
  graphicsQuality = 'high',
}) => {
  const roofGeo = useMemo(() => getGabledRoofGeometry(false), []);
  const glow = 0.28 + nightIntensity * 1.9;
  const nightKey = Math.round(nightIntensity * 4);

  return (
    <StaticMergedGroup
      batchKey={`workplace_craftsman_${accentColor}_${nightKey}`}
      castShadow={allowDecorShadows}
      receiveShadow={allowDecorShadows}
      pbrQuality={graphicsQuality}
      mattePbrKind="building_wood_roof"
      metalPbrKind="metal_bronze_armor"
      baseContactDarkening={0.22}
    >
      {/* سکوی کارگاه */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.28, 0.1, 1.12]} />
        <meshStandardMaterial color="#78716c" roughness={0.88} metalness={0.1} />
      </mesh>
      {/* بدنه اصلی کارگاه صنعتگری */}
      <mesh position={[-0.08, 0.34, -0.1]} castShadow receiveShadow>
        <boxGeometry args={[0.88, 0.48, 0.66]} />
        <meshStandardMaterial color="#f5ebd6" roughness={0.78} />
      </mesh>
      <mesh position={[-0.08, 0.18, -0.1]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.16, 0.7]} />
        <meshStandardMaterial color="#a16207" roughness={0.82} />
      </mesh>
      <mesh
        geometry={roofGeo}
        position={[-0.08, 0.6, -0.1]}
        scale={[0.98, 0.62, 0.78]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#7c2d12" roughness={0.56} metalness={0.14} />
      </mesh>
      {/* پنجره‌های بزرگ نورگیر کارگاه */}
      <mesh position={[-0.24, 0.38, 0.235]}>
        <boxGeometry args={[0.22, 0.18, 0.03]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive="#f59e0b"
          emissiveIntensity={glow}
          toneMapped={nightIntensity < 0.25}
        />
      </mesh>
      <mesh position={[0.16, 0.26, 0.235]} castShadow>
        <boxGeometry args={[0.2, 0.3, 0.04]} />
        <meshStandardMaterial color="#451a03" roughness={0.76} />
      </mesh>
      {/* چرخ‌دنده برنجی نماد صنعت روی جبهه کارگاه */}
      <mesh position={[0.37, 0.4, -0.1]} rotation={[0, Math.PI * 0.5, 0]} castShadow>
        <torusGeometry args={[0.14, 0.035, 6, 12]} />
        <meshStandardMaterial color="#eab308" roughness={0.3} metalness={0.78} />
      </mesh>
      {/* میز کار بیرون و الوار چوب */}
      <mesh position={[-0.14, 0.2, 0.36]} castShadow receiveShadow>
        <boxGeometry args={[0.56, 0.05, 0.22]} />
        <meshStandardMaterial color="#92400e" roughness={0.76} />
      </mesh>
      {[-0.36, 0.08].map((lx, i) => (
        <mesh key={`cw_leg_${i}`} position={[lx, 0.14, 0.36]} castShadow>
          <boxGeometry args={[0.05, 0.1, 0.18]} />
          <meshStandardMaterial color="#5c3a21" roughness={0.82} />
        </mesh>
      ))}
      <mesh position={[0.42, 0.16, 0.28]} castShadow>
        <boxGeometry args={[0.22, 0.12, 0.34]} />
        <meshStandardMaterial color="#b45309" roughness={0.84} />
      </mesh>
    </StaticMergedGroup>
  );
};

/**
 * انجمن شکارچیان (Hunter Guild):
 * کلبه سنگی-چوبی نگهبانی، برجک دیده‌بانی، سیبل تیراندازی و آتشدان‌های گرم
 */
export const HunterGuildOutpostMesh: React.FC<WorkplaceMeshProps> = ({
  accentColor = '#10b981',
  nightIntensity = 0,
  allowDecorShadows = true,
  graphicsQuality = 'high',
}) => {
  const roofGeo = useMemo(() => getGabledRoofGeometry(false), []);
  const glow = 0.42 + nightIntensity * 1.95;
  const nightKey = Math.round(nightIntensity * 4);

  return (
    <StaticMergedGroup
      batchKey={`workplace_hunter_guild_${accentColor}_${nightKey}`}
      castShadow={allowDecorShadows}
      receiveShadow={allowDecorShadows}
      pbrQuality={graphicsQuality}
      mattePbrKind="building_adobe_stone"
      metalPbrKind="metal_bronze_armor"
      baseContactDarkening={0.22}
    >
      {/* سکوی سنگی شکارچیان */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.38, 0.1, 1.2]} />
        <meshStandardMaterial color="#3f3f46" roughness={0.9} metalness={0.12} />
      </mesh>
      {/* تالار اصلی سنگی-تیرکی */}
      <mesh position={[-0.08, 0.34, -0.1]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.48, 0.72]} />
        <meshStandardMaterial color="#d6d3d1" roughness={0.84} />
      </mesh>
      <mesh position={[-0.08, 0.2, -0.1]} castShadow receiveShadow>
        <boxGeometry args={[0.96, 0.18, 0.76]} />
        <meshStandardMaterial color="#57534e" roughness={0.88} />
      </mesh>
      <mesh
        geometry={roofGeo}
        position={[-0.08, 0.6, -0.1]}
        scale={[1.04, 0.66, 0.84]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#1f2937" roughness={0.56} metalness={0.22} />
      </mesh>
      {/* برجک دیده‌بانی جانبی */}
      <mesh position={[0.42, 0.48, -0.18]} castShadow receiveShadow>
        <cylinderGeometry args={[0.16, 0.2, 0.76, 8]} />
        <meshStandardMaterial color="#78716c" roughness={0.84} />
      </mesh>
      <mesh position={[0.42, 0.96, -0.18]} castShadow>
        <coneGeometry args={[0.24, 0.3, 8]} />
        <meshStandardMaterial color="#065f46" roughness={0.52} metalness={0.18} />
      </mesh>
      {/* درب و آتشدان‌های ورودی */}
      <mesh position={[-0.08, 0.26, 0.265]} castShadow>
        <boxGeometry args={[0.24, 0.32, 0.04]} />
        <meshStandardMaterial color="#451a03" roughness={0.78} />
      </mesh>
      {[-0.32, 0.16].map((bx, i) => (
        <group key={`hg_brazier_${i}`} position={[bx, 0.1, 0.38]}>
          <mesh position={[0, 0.1, 0]} castShadow>
            <cylinderGeometry args={[0.06, 0.08, 0.2, 6]} />
            <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.65} />
          </mesh>
          <mesh position={[0, 0.24, 0]}>
            <octahedronGeometry args={[0.06, 0]} />
            <meshStandardMaterial
              color="#fb923c"
              emissive="#f97316"
              emissiveIntensity={glow}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
      {/* سیبل تیراندازی صنف */}
      <mesh position={[0.42, 0.28, 0.36]} rotation={[Math.PI * 0.5, 0, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.12, 0.04, 10]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.68} />
      </mesh>
      <mesh position={[0.42, 0.28, 0.385]} rotation={[Math.PI * 0.5, 0, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 0.02, 10]} />
        <meshStandardMaterial color="#ef4444" roughness={0.62} />
      </mesh>
      {/* نشان زمردی انجمن */}
      <mesh position={[-0.08, 0.55, 0.27]}>
        <boxGeometry args={[0.24, 0.12, 0.03]} />
        <meshStandardMaterial color={accentColor} roughness={0.48} />
      </mesh>
    </StaticMergedGroup>
  );
};

/**
 * درمانگاه و داروخانه (Medicine):
 * عمارت مرمری روشن، گنبد فیروزه‌ای، باغچه گیاهان دارویی و نشان سلامت
 */
export const HealingHouseMesh: React.FC<WorkplaceMeshProps> = ({
  accentColor = '#14b8a6',
  nightIntensity = 0,
  allowDecorShadows = true,
  graphicsQuality = 'high',
}) => {
  const domeGeo = useMemo(() => getGrandDomeGeometry(false), []);
  const archGeo = useMemo(() => getGateArchGeometry(), []);
  const glow = 0.35 + nightIntensity * 1.85;
  const nightKey = Math.round(nightIntensity * 4);

  return (
    <StaticMergedGroup
      batchKey={`workplace_healing_house_${accentColor}_${nightKey}`}
      castShadow={allowDecorShadows}
      receiveShadow={allowDecorShadows}
      pbrQuality={graphicsQuality}
      mattePbrKind="building_adobe_stone"
      metalPbrKind="dome_turquoise_tile"
      baseContactDarkening={0.22}
    >
      {/* سکوی سنگی روشن */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.32, 0.1, 1.18]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.78} metalness={0.08} />
      </mesh>
      {/* بدنه اصلی درمانگاه */}
      <mesh position={[0, 0.36, -0.04]} castShadow receiveShadow>
        <boxGeometry args={[0.96, 0.52, 0.78]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.65} metalness={0.06} />
      </mesh>
      {/* نوار فیروزه‌ای قرنیز */}
      <mesh position={[0, 0.63, -0.04]} castShadow>
        <boxGeometry args={[1.04, 0.06, 0.86]} />
        <meshStandardMaterial color={accentColor} roughness={0.45} metalness={0.22} />
      </mesh>
      {/* گنبد آرام‌بخش درمانگاه */}
      <mesh geometry={domeGeo} position={[0, 0.66, -0.04]} scale={[0.38, 0.34, 0.38]} castShadow>
        <meshStandardMaterial color="#0f766e" roughness={0.35} metalness={0.42} />
      </mesh>
      {/* نشان صلیب/الماس سبز سلامت بر سر در */}
      <mesh position={[0, 0.48, 0.36]}>
        <boxGeometry args={[0.18, 0.055, 0.03]} />
        <meshStandardMaterial
          color="#34d399"
          emissive="#10b981"
          emissiveIntensity={0.48 + nightIntensity * 1.45}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 0.48, 0.36]}>
        <boxGeometry args={[0.055, 0.18, 0.03]} />
        <meshStandardMaterial
          color="#34d399"
          emissive="#10b981"
          emissiveIntensity={0.48 + nightIntensity * 1.45}
          toneMapped={false}
        />
      </mesh>
      {/* درگاه قوسی و پنجره‌های گرم */}
      <mesh geometry={archGeo} position={[0, 0.1, 0.36]} scale={[0.14, 0.24, 0.12]} castShadow>
        <meshStandardMaterial color="#94a3b8" roughness={0.7} />
      </mesh>
      {[-0.34, 0.34].map((wx, i) => (
        <mesh key={`hh_win_${i}`} position={[wx, 0.34, 0.355]}>
          <boxGeometry args={[0.15, 0.18, 0.03]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#fbbf24"
            emissiveIntensity={glow}
            toneMapped={nightIntensity < 0.25}
          />
        </mesh>
      ))}
      {/* باغچه‌های گیاهان دارویی در جلو */}
      {[-0.38, 0.38].map((gx, i) => (
        <group key={`hh_herb_${i}`} position={[gx, 0.12, 0.44]}>
          <mesh receiveShadow>
            <boxGeometry args={[0.28, 0.08, 0.18]} />
            <meshStandardMaterial color="#78350f" roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.08, 0]}>
            <dodecahedronGeometry args={[0.085, 0]} />
            <meshStandardMaterial color="#22c55e" roughness={0.72} />
          </mesh>
        </group>
      ))}
    </StaticMergedGroup>
  );
};

/**
 * تالار هنر و فرهنگ (Arts & Media):
 * آمفی‌تئاتر پله‌ای مرمرین، ستون‌های شیاردار، گنبد زرین و بیرق‌های فرهنگی
 */
export const ArtsPavilionMesh: React.FC<WorkplaceMeshProps> = ({
  accentColor = '#f43f5e',
  nightIntensity = 0,
  allowDecorShadows = true,
  graphicsQuality = 'high',
}) => {
  const pillarGeo = useMemo(() => getFlutedPillarGeometry(), []);
  const domeGeo = useMemo(() => getGrandDomeGeometry(false), []);
  const nightKey = Math.round(nightIntensity * 4);
  const stageGlow = 0.55 + nightIntensity * 1.45;

  return (
    <StaticMergedGroup
      batchKey={`workplace_arts_pavilion_${accentColor}_${nightKey}`}
      castShadow={allowDecorShadows}
      receiveShadow={allowDecorShadows}
      pbrQuality={graphicsQuality}
      mattePbrKind="building_adobe_stone"
      metalPbrKind="metal_bronze_armor"
      baseContactDarkening={0.22}
    >
      {/* سکوی دوطبقه مدور آمفی‌تئاتر */}
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.76, 0.86, 0.12, 12]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.76} metalness={0.14} />
      </mesh>
      <mesh position={[0, 0.15, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.64, 0.7, 0.08, 12]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.62} metalness={0.16} />
      </mesh>
      {/* صحنه درخشان هنر و موسیقی */}
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.03, 12]} />
        <meshStandardMaterial
          color="#fde047"
          emissive="#f59e0b"
          emissiveIntensity={stageGlow * 0.65}
          roughness={0.3}
          metalness={0.45}
        />
      </mesh>
      {/* ۶ ستون شیاردار پیرامون تالار */}
      {[0, 1, 2, 3, 4, 5].map((idx) => {
        const ang = (idx / 6) * Math.PI * 2;
        return (
          <mesh
            key={`ap_pillar_${idx}`}
            geometry={pillarGeo}
            position={[Math.cos(ang) * 0.52, 0.19, Math.sin(ang) * 0.52]}
            scale={[0.095, 0.58, 0.095]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color="#f8fafc" roughness={0.48} metalness={0.22} />
          </mesh>
        );
      })}
      {/* طوق زرین بام و گنبد باشکوه */}
      <mesh position={[0, 0.78, 0]} castShadow>
        <cylinderGeometry args={[0.62, 0.58, 0.08, 12]} />
        <meshStandardMaterial color="#eab308" roughness={0.28} metalness={0.78} />
      </mesh>
      <mesh geometry={domeGeo} position={[0, 0.82, 0]} scale={[0.5, 0.44, 0.5]} castShadow>
        <meshStandardMaterial color="#9d174d" roughness={0.32} metalness={0.48} />
      </mesh>
      {/* گوهر زرین اوج تالار فرهنگ */}
      <mesh position={[0, 1.44, 0]}>
        <octahedronGeometry args={[0.12, 0]} />
        <meshStandardMaterial
          color="#fde047"
          emissive="#f59e0b"
          emissiveIntensity={0.62 + nightIntensity * 1.78}
          roughness={0.2}
          metalness={0.75}
          toneMapped={false}
        />
      </mesh>
      {/* بیرق‌های فرهنگی دو سوی ورودی */}
      {[-0.58, 0.58].map((bx, i) => (
        <mesh key={`ap_flag_${i}`} position={[bx, 0.44, 0.42]} castShadow>
          <boxGeometry args={[0.12, 0.34, 0.025]} />
          <meshStandardMaterial color={accentColor} roughness={0.5} />
        </mesh>
      ))}
    </StaticMergedGroup>
  );
};

function renderWorkplaceByKey(
  key: NewWorkplaceBuildingKey,
  props: WorkplaceMeshProps,
): React.ReactNode {
  switch (key) {
    case 'market':
      return <MarketWarehouseMesh {...props} />;
    case 'fishing_dock':
      return <FishingDockMesh {...props} />;
    case 'mine_shaft':
      return <MineShaftMesh {...props} />;
    case 'craftsman_workshop':
      return <CraftsmanWorkshopMesh {...props} />;
    case 'hunter_guild':
      return <HunterGuildOutpostMesh {...props} />;
    case 'healing_house':
      return <HealingHouseMesh {...props} />;
    case 'arts_pavilion':
      return <ArtsPavilionMesh {...props} />;
  }
}

export interface ProfessionWorkplaces3DProps {
  /** سطح فعلی خانه اصلی / تالار شهر برای نمایش پله‌پله ساختمان‌های شغلی */
  mainHouseLevel: number;
  accentColor?: string;
  nightIntensity?: number;
  villageOrigin?: [number, number];
  villageGroundY?: number;
  getGroundY?: (x: number, z: number) => number;
  graphicsQuality?: GraphicsQuality;
  /** کلید کارگاه‌های شغلی که بازیکن واقعاً ساخته است (مدل سه‌بعدی فقط پس از ساخت رندر می‌شود) */
  builtWorkplaceKeys?: ReadonlySet<string>;
  /** کلید ساختمان‌هایی که در سیوهای قدیمی قبلاً ساخته شده‌اند و نباید پنهان شوند */
  legacyUnlockedKeys?: ReadonlySet<string>;
  /** کلیک لمسی مستقیم روی هر یک از ۷ کارگاه بیرونی برای باز کردن پنل اقدام سریع */
  onSelectWorkplace?: (buildingKey: NewWorkplaceBuildingKey) => void;
}

/**
 * لایه سبک و کم‌مصرف ۷ ساختمان شغلی اختصاصی جدید پیرامون دهکده بازیکن.
 * تمام مش‌های ایستا با `StaticMergedGroup` ادغام می‌شوند تا بودجه Draw Call موبایل حفظ شود.
 */
export const ProfessionWorkplaces3D: React.FC<ProfessionWorkplaces3DProps> = ({
  mainHouseLevel,
  accentColor,
  nightIntensity = 0,
  villageOrigin = [0, 0],
  villageGroundY = 0,
  getGroundY,
  graphicsQuality = 'high',
  builtWorkplaceKeys,
  legacyUnlockedKeys,
  onSelectWorkplace,
}) => {
  const allowDecorShadows = graphicsQuality === 'high';

  const visibleSpecs = useMemo<readonly ProfessionWorkplacePlacementSpec[]>(
    () =>
      PROFESSION_WORKPLACE_SPECS.filter((spec) => {
        if (builtWorkplaceKeys !== undefined) {
          return (
            builtWorkplaceKeys.has(spec.buildingKey) ||
            (legacyUnlockedKeys?.has(spec.buildingKey) ?? false)
          );
        }
        return shouldShowProfessionBuilding3D(
          spec.buildingKey,
          mainHouseLevel,
          legacyUnlockedKeys?.has(spec.buildingKey) ?? false,
        );
      }),
    [mainHouseLevel, builtWorkplaceKeys, legacyUnlockedKeys],
  );

  const plinthResources = useMemo(() => {
    const geo = new THREE.BoxGeometry(1.48, 1, 1.48);
    const mat = new THREE.MeshStandardMaterial({
      color: '#575049',
      roughness: 0.94,
      metalness: 0.05,
    });
    return { geo, mat };
  }, []);

  useEffect(() => {
    applyProceduralPbrMapsToMaterial(plinthResources.mat, 'building_adobe_stone', graphicsQuality, {
      applyAlbedoMap: true,
      applyRoughnessMap: true,
      applyNormalMap: true,
    });
  }, [plinthResources, graphicsQuality]);

  useEffect(() => {
    return () => {
      plinthResources.geo.dispose();
      plinthResources.mat.dispose();
    };
  }, [plinthResources]);

  if (visibleSpecs.length === 0) {
    return null;
  }

  return (
    <group name="profession_workplaces_ring">
      {visibleSpecs.map((spec) => {
        const safeScale = Math.max(0.25, spec.scale);
        const sample = getGroundY
          ? computeBuildingTerraceFoundation(
              getGroundY,
              villageOrigin[0] + spec.x * WORLD_SCALE,
              villageOrigin[1] + spec.z * WORLD_SCALE,
              0.82 * safeScale * WORLD_SCALE,
              {
                floorMargin: 0.08,
                plinthDepthMargin: 0.45,
                sampleCount: 8,
                referenceWorldY: villageGroundY,
                localScale: WORLD_SCALE,
              },
            )
          : null;
        const floorY = sample ? Math.max(0, sample.floorY) : 0;
        const worldPlinthH = sample
          ? Math.max(0.45, sample.plinthHeight + Math.max(0, floorY - sample.floorY))
          : 0.45;
        const localPlinthH = worldPlinthH / safeScale;

        return (
          <group
            key={spec.id}
            name={spec.id}
            position={[spec.x, floorY, spec.z]}
            rotation={[0, spec.rotationY, 0]}
            scale={spec.scale}
            onClick={(e) => {
              if (!onSelectWorkplace) return;
              e.stopPropagation();
              onSelectWorkplace(spec.buildingKey);
            }}
            onPointerOver={(e) => {
              if (!onSelectWorkplace) return;
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              if (!onSelectWorkplace) return;
              document.body.style.cursor = 'auto';
            }}
          >
            {/* کرسی سنگی پیوسته زیر کارگاه جهت جلوگیری از معلق ماندن یا فرورفتگی در شیب زمین */}
            <mesh
              geometry={plinthResources.geo}
              material={plinthResources.mat}
              position={[0, -localPlinthH * 0.5 + 0.02, 0]}
              scale={[1, localPlinthH, 1]}
              receiveShadow
            />
            {/* Hitbox لمسی نامرئی برای انتخاب آسان روی موبایل */}
            <mesh position={[0, 0.55, 0]}>
              <boxGeometry args={[1.55, 1.35, 1.55]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
            {renderWorkplaceByKey(spec.buildingKey, {
              accentColor,
              nightIntensity,
              allowDecorShadows,
              graphicsQuality,
            })}
          </group>
        );
      })}
    </group>
  );
};

export default ProfessionWorkplaces3D;
