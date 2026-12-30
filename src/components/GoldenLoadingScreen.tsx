import { shouldBypassSecondaryWebGLCanvas } from '../utils/platformRuntime';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { AnimatePresence, motion } from 'motion/react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Brain, Crown, Gauge, Swords } from 'lucide-react';
import { RaceAvatar3D, resolveRaceArchetype } from './RaceAvatar3D';
import {
  readEffectiveReducedMotion,
  REDUCED_MOTION_CHANGE_EVENT,
} from '../utils/reducedMotionAndCacheUtils';

export type GoldenAbilityIconKey =
  | 'flame'
  | 'swords'
  | 'shield'
  | 'sparkles'
  | 'zap'
  | 'cpu'
  | 'wind'
  | 'crown';

export interface GoldenAbilityLabel {
  id: string;
  label: string;
  detail: string;
  icon: GoldenAbilityIconKey;
}

export interface ShowcaseChipItem {
  id: string;
  icon: string;
  label: string;
}

export interface RaceStatsProfile {
  strength: number;
  intelligence: number;
  speed: number;
}

export interface GoldenTipItem {
  id: string;
  raceName: string;
  raceTitle: string;
  category: string;
  raceIcon: string;
  primaryColor: string;
  accentColor: string;
  heroClassKey?: 'warrior' | 'mage' | 'researcher' | 'guardian';
  scale?: number;
  stats: RaceStatsProfile;
  tipText: string;
  chips: readonly [ShowcaseChipItem, ShowcaseChipItem, ShowcaseChipItem];
  abilities: [GoldenAbilityLabel, GoldenAbilityLabel, GoldenAbilityLabel];
}

export const TIP_DISPLAY_DURATION_MS = 5000;

export const GOLDEN_TIPS_BANK: readonly GoldenTipItem[] = [
  {
    id: 'tip_dragon',
    raceName: 'اژدها',
    raceTitle: 'اژدها',
    category: 'اساطیری',
    raceIcon: '🐉',
    primaryColor: '#f97316',
    accentColor: '#fbbf24',
    heroClassKey: 'warrior',
    scale: 0.94,
    stats: { strength: 96, intelligence: 74, speed: 86 },
    tipText: 'قدرت آتشین در نبرد نزدیک',
    chips: [
      { id: 'dragon_c1', icon: '⚔️', label: '+۲۵٪ حمله' },
      { id: 'dragon_c2', icon: '🔥', label: 'قانون آتش ۲×' },
      { id: 'dragon_c3', icon: '🛡️', label: 'فلس مقاوم' },
    ],
    abilities: [
      { id: 'dragon_ab_1', label: '+۲۵٪ حمله', detail: 'نبرد نزدیک', icon: 'swords' },
      { id: 'dragon_ab_2', label: 'قانون آتش ۲×', detail: 'اقلیم آتشفشانی', icon: 'flame' },
      { id: 'dragon_ab_3', label: 'فلس مقاوم', detail: 'دفاع بحران', icon: 'shield' },
    ],
  },
  {
    id: 'tip_elf',
    raceName: 'الف والا',
    raceTitle: 'الف والا',
    category: 'فانتزی',
    raceIcon: '🧝',
    primaryColor: '#10b981',
    accentColor: '#fde047',
    scale: 1.0,
    stats: { strength: 68, intelligence: 94, speed: 88 },
    tipText: 'هم‌نوایی با مانا و دانش',
    chips: [
      { id: 'elf_c1', icon: '✨', label: '+۱۵٪ خرد' },
      { id: 'elf_c2', icon: '🏹', label: 'کمان نورانی' },
      { id: 'elf_c3', icon: '🌿', label: 'پیوند مانا' },
    ],
    abilities: [
      { id: 'elf_ab_1', label: '+۱۵٪ خرد', detail: 'پژوهش سریع', icon: 'sparkles' },
      { id: 'elf_ab_2', label: 'کمان نورانی', detail: 'دوربرد دقیق', icon: 'wind' },
      { id: 'elf_ab_3', label: 'پیوند مانا', detail: 'تعادل انرژی', icon: 'crown' },
    ],
  },
  {
    id: 'tip_cyborg',
    raceName: 'سایبورگ',
    raceTitle: 'سایبورگ',
    category: 'علمی-تخیلی',
    raceIcon: '🤖',
    primaryColor: '#06b6d4',
    accentColor: '#38bdf8',
    scale: 1.0,
    stats: { strength: 80, intelligence: 92, speed: 78 },
    tipText: 'انرژی پایدار و مدار عصبی',
    chips: [
      { id: 'cyborg_c1', icon: '⚡', label: '+۱۵٪ انرژی' },
      { id: 'cyborg_c2', icon: '🎯', label: 'پلاسمای لیزری' },
      { id: 'cyborg_c3', icon: '🛡️', label: 'مدار عصبی' },
    ],
    abilities: [
      { id: 'cyborg_ab_1', label: '+۱۵٪ انرژی', detail: 'شبکه رآکتور', icon: 'zap' },
      { id: 'cyborg_ab_2', label: 'پلاسمای لیزری', detail: 'دقت بالا', icon: 'cpu' },
      { id: 'cyborg_ab_3', label: 'مدار عصبی', detail: 'بازدهی فناورانه', icon: 'shield' },
    ],
  },
  {
    id: 'tip_angel',
    raceName: 'فرشته',
    raceTitle: 'فرشته',
    category: 'اساطیری',
    raceIcon: '👼',
    primaryColor: '#bae6fd',
    accentColor: '#fbbf24',
    heroClassKey: 'mage',
    scale: 0.96,
    stats: { strength: 76, intelligence: 96, speed: 90 },
    tipText: 'هاله نور و پرواز زرین',
    chips: [
      { id: 'angel_c1', icon: '✨', label: '+۲۰٪ خرد' },
      { id: 'angel_c2', icon: '🪽', label: 'پرواز زرین' },
      { id: 'angel_c3', icon: '🛡️', label: 'هاله نور' },
    ],
    abilities: [
      { id: 'angel_ab_1', label: '+۲۰٪ خرد', detail: 'قوانین اعظم', icon: 'sparkles' },
      { id: 'angel_ab_2', label: 'پرواز زرین', detail: 'پایداری بالا', icon: 'crown' },
      { id: 'angel_ab_3', label: 'هاله نور', detail: 'حمایت تیمی', icon: 'shield' },
    ],
  },
  {
    id: 'tip_human',
    raceName: 'انسان',
    raceTitle: 'انسان',
    category: 'فانتزی',
    raceIcon: '🧑',
    primaryColor: '#3b82f6',
    accentColor: '#f59e0b',
    heroClassKey: 'warrior',
    scale: 1.0,
    stats: { strength: 78, intelligence: 84, speed: 78 },
    tipText: 'سازگار در همه اقلیم‌ها',
    chips: [
      { id: 'human_c1', icon: '⚡', label: '+۱۰٪ رشد' },
      { id: 'human_c2', icon: '⚔️', label: 'تیغه نور' },
      { id: 'human_c3', icon: '✨', label: 'تمدن متوازن' },
    ],
    abilities: [
      { id: 'human_ab_1', label: '+۱۰٪ رشد', detail: 'تأمین جمعیت', icon: 'crown' },
      { id: 'human_ab_2', label: 'تمدن متوازن', detail: 'سازگاری اقلیم', icon: 'sparkles' },
      { id: 'human_ab_3', label: 'تیغه نور', detail: 'خط نخست نبرد', icon: 'swords' },
    ],
  },
  {
    id: 'tip_orc',
    raceName: 'اورک جنگجو',
    raceTitle: 'اورک جنگجو',
    category: 'فانتزی',
    raceIcon: '👹',
    primaryColor: '#22c55e',
    accentColor: '#f59e0b',
    heroClassKey: 'warrior',
    scale: 0.96,
    stats: { strength: 94, intelligence: 58, speed: 72 },
    tipText: 'یورش سنگین خط مقدم',
    chips: [
      { id: 'orc_c1', icon: '⚔️', label: '+۱۵٪ حمله' },
      { id: 'orc_c2', icon: '🛡️', label: 'بدن مقاوم' },
      { id: 'orc_c3', icon: '🔥', label: 'یورش خط مقدم' },
    ],
    abilities: [
      { id: 'orc_ab_1', label: '+۱۵٪ حمله', detail: 'قدرت تهاجمی', icon: 'swords' },
      { id: 'orc_ab_2', label: 'بدن مقاوم', detail: 'تاب‌آوری نبرد', icon: 'shield' },
      { id: 'orc_ab_3', label: 'یورش خط مقدم', detail: 'غنایم بیشتر', icon: 'flame' },
    ],
  },
  {
    id: 'tip_alien',
    raceName: 'حشره‌گونگان کندو (مانتیس)',
    raceTitle: 'مانتیس کندو',
    category: 'جهش‌یافته',
    raceIcon: '🦂',
    primaryColor: '#14b8a6',
    accentColor: '#a3e635',
    heroClassKey: 'researcher',
    scale: 0.96,
    stats: { strength: 82, intelligence: 76, speed: 95 },
    tipText: 'چالاکی شکار و رشد سریع',
    chips: [
      { id: 'alien_c1', icon: '⚡', label: '+۲۰٪ رشد' },
      { id: 'alien_c2', icon: '⚔️', label: 'چالاکی بالا' },
      { id: 'alien_c3', icon: '✨', label: 'غریزه شکار' },
    ],
    abilities: [
      { id: 'alien_ab_1', label: '+۲۰٪ رشد', detail: 'توسعه سریع', icon: 'zap' },
      { id: 'alien_ab_2', label: 'چالاکی بالا', detail: 'زره کیتینی', icon: 'wind' },
      { id: 'alien_ab_3', label: 'غریزه شکار', detail: 'زیست‌بوم وحش', icon: 'sparkles' },
    ],
  },
];

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

function toPersianNumber(value: number): string {
  return String(Math.round(value)).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

let cachedIsSoftwareGl: boolean | null = null;

function detectSoftwareWebGL(): { canRender: boolean; isSoftwareGl: boolean } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { canRender: false, isSoftwareGl: true };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      return { canRender: false, isSoftwareGl: true };
    }
    if (cachedIsSoftwareGl === null) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const rendererName = String(gl.getParameter(param) ?? '');
      cachedIsSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
        rendererName,
      );
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { canRender: true, isSoftwareGl: cachedIsSoftwareGl };
  } catch {
    return { canRender: false, isSoftwareGl: true };
  }
}

class PreviewWebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const ProceduralShowcaseEnvironment: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = 0.82;
    roomEnv.dispose();
    pmrem.dispose();

    return () => {
      scene.environment = null;
      envTarget.dispose();
    };
  }, [gl, scene]);

  return null;
};

interface RotatingRaceStageProps {
  tip: GoldenTipItem;
  prefersReducedMotion: boolean;
  isSoftwareGl: boolean;
}

const RotatingRaceStage: React.FC<RotatingRaceStageProps> = ({
  tip,
  prefersReducedMotion,
  isSoftwareGl,
}) => {
  const turntableRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const pedestalPulseRef = useRef<THREE.Mesh>(null);
  const pedestalPulseMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rimLightRef = useRef<THREE.SpotLight>(null);
  const pedestalLightRef = useRef<THREE.PointLight>(null);
  const showcaseBurstRef = useRef<number>(0);
  const rimTarget = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (turntableRef.current) {
      turntableRef.current.rotation.y = 0.24;
    }
    showcaseBurstRef.current = 0;
  }, [tip.id]);

  useEffect(() => {
    rimTarget.position.set(0, 0.42, 0);
  }, [rimTarget]);

  useFrame((state, delta) => {
    if (prefersReducedMotion) return;
    const clampedDelta = Math.min(delta, 0.05);
    const burst = showcaseBurstRef.current;

    // Gentle turntable rotation that slows slightly at peak power-burst for dramatic readability
    if (turntableRef.current) {
      turntableRef.current.rotation.y += clampedDelta * (0.56 - burst * 0.3);
    }
    if (ringRef.current) {
      ringRef.current.rotation.z -= clampedDelta * (0.48 + burst * 1.45);
      ringRef.current.scale.setScalar(1 + burst * 0.075);
    }
    if (ringMatRef.current) {
      ringMatRef.current.emissiveIntensity = 1.75 + burst * 2.45;
    }
    if (pedestalPulseRef.current && pedestalPulseMatRef.current) {
      const pulseScale = 0.88 + burst * 0.42;
      pedestalPulseRef.current.scale.setScalar(pulseScale);
      pedestalPulseMatRef.current.opacity = burst * 0.62;
    }
    if (rimLightRef.current) {
      const breathe = 1 + Math.sin(state.clock.elapsedTime * 2.2) * 0.1;
      rimLightRef.current.intensity = 4.2 * breathe + burst * 5.6;
    }
    if (pedestalLightRef.current) {
      pedestalLightRef.current.intensity = 1.35 + burst * 3.4;
    }
  });

  return (
    <>
      <ProceduralShowcaseEnvironment />
      <primitive object={rimTarget} />

      {/* نورپردازی استودیویی چهارنقطه‌ای با کنتراست گرم/سرد و حاشیه‌نور پویا همگام با موج قدرت */}
      <hemisphereLight args={['#bfdbfe', '#14112e', 1.15]} />
      <directionalLight
        position={[3.6, 5.6, 4.4]}
        intensity={2.45}
        color="#fff4d6"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={512}
        shadow-mapSize-height={512}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <directionalLight
        position={[-3.8, 2.2, 2.8]}
        intensity={0.95}
        color="#93c5fd"
      />
      <spotLight
        ref={rimLightRef}
        position={[0.2, 3.8, -3.5]}
        target={rimTarget}
        intensity={4.2}
        angle={0.76}
        penumbra={0.68}
        distance={14}
        color={tip.accentColor}
      />
      <pointLight
        position={[0, 0.45, 2.0]}
        intensity={1.55}
        distance={6.5}
        color={tip.primaryColor}
      />
      <pointLight
        ref={pedestalLightRef}
        position={[0, -0.25, 0]}
        intensity={1.35}
        distance={4.5}
        color={tip.primaryColor}
      />

      {/* سکوی ابسیدین و طلایی چندلایه چرخان */}
      <group position={[0, -0.62, 0]}>
        <group ref={turntableRef} rotation={[0, 0.24, 0]}>
          {/* پایه پایینی ابسیدین تراش‌خورده */}
          <mesh position={[0, -0.11, 0]} receiveShadow>
            <cylinderGeometry args={[0.98, 1.12, 0.14, 40]} />
            <meshStandardMaterial color="#090d1a" roughness={0.65} metalness={0.38} />
          </mesh>

          {/* پله میانی با حاشیه برنز طلایی */}
          <mesh position={[0, -0.03, 0]} receiveShadow>
            <cylinderGeometry args={[0.9, 0.96, 0.05, 40]} />
            <meshStandardMaterial color="#151d33" roughness={0.38} metalness={0.68} />
          </mesh>

          {/* صفحه فوقانی صیقلی */}
          <mesh position={[0, 0.0, 0]} receiveShadow>
            <cylinderGeometry args={[0.83, 0.87, 0.025, 40]} />
            <meshStandardMaterial color="#1e2945" roughness={0.28} metalness={0.72} />
          </mesh>

          {/* حلقه طلایی بیرونی سکو */}
          <mesh position={[0, 0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.88, 0.024, 12, 48]} />
            <meshStandardMaterial
              color="#fcd34d"
              emissive="#d97706"
              emissiveIntensity={0.48}
              roughness={0.16}
              metalness={0.94}
            />
          </mesh>

          {/* حلقه نوری هم‌رنگ نژاد همگام با موج قدرت */}
          <mesh ref={ringRef} position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.65, 0.73, 48]} />
            <meshStandardMaterial
              ref={ringMatRef}
              color={tip.primaryColor}
              emissive={tip.primaryColor}
              emissiveIntensity={1.75}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>

          {/* موج انرژی پالس‌دار سکو هنگام اجرای قدرت ویژه */}
          <mesh ref={pedestalPulseRef} position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.74, 0.94, 40]} />
            <meshBasicMaterial
              ref={pedestalPulseMatRef}
              color={tip.accentColor}
              transparent
              opacity={0}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>

          {/* سایه تماسی نرم روی سکو */}
          <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.5, 28]} />
            <meshBasicMaterial
              color="#020617"
              transparent
              opacity={0.48}
              depthWrite={false}
            />
          </mesh>

          {/* مدل سه‌بعدی نژاد با اجرای انیمیشن قدرت امضایی */}
          <group position={[0, 0.02, 0]}>
            <RaceAvatar3D
              key={tip.id}
              race={tip.raceName}
              isHero
              scale={(tip.scale ?? 1) * 1.06}
              primaryColor={tip.primaryColor}
              accentColor={tip.accentColor}
              rarityColor={tip.accentColor}
              heroClassKey={tip.heroClassKey}
              prefersReducedMotion={prefersReducedMotion}
              motionState={{ isResting: false }}
              showcaseAction
              showcaseBurstRef={showcaseBurstRef}
            />
          </group>
        </group>
      </group>

      <OrbitControls
        enableZoom={false}
        enablePan={false}
        enableDamping={!prefersReducedMotion && !isSoftwareGl}
        dampingFactor={0.08}
        rotateSpeed={0.65}
        minPolarAngle={Math.PI * 0.28}
        maxPolarAngle={Math.PI * 0.54}
        target={[0, 0.24, 0]}
      />
    </>
  );
};

export interface GoldenLoadingScreenProps {
  /** درصد پیشرفت بارگذاری (0 تا 100). اگر مقداردهی نشود به صورت خودکار و روان پیش می‌رود. */
  progress?: number;
  statusText?: string;
  planetName?: string;
  /** نام نژاد انتخاب‌شده یا نژاد سیاره برای شروع نمایش با همان نژاد */
  initialRaceName?: string;
  mode?: 'loading' | 'creating' | 'entering';
  /** اگر داده‌ها آماده ورود باشند، دکمه ادامه و ورود به دنیا فعال می‌شود */
  isReadyToEnter?: boolean;
  onEnterGame?: () => void;
  onTipInteraction?: () => void;
}

export const GoldenLoadingScreen: React.FC<GoldenLoadingScreenProps> = ({
  progress: controlledProgress,
  statusText,
  planetName,
  initialRaceName,
  mode = 'loading',
  isReadyToEnter = false,
  onEnterGame,
  onTipInteraction,
}) => {
  const initialIndex = useMemo(() => {
    if (!initialRaceName) return 0;
    const targetArchetype = resolveRaceArchetype(initialRaceName);
    const exactMatch = GOLDEN_TIPS_BANK.findIndex(
      (t) =>
        t.raceName === initialRaceName ||
        initialRaceName.includes(t.raceName) ||
        t.raceName.includes(initialRaceName),
    );
    if (exactMatch >= 0) return exactMatch;
    const archetypeMatch = GOLDEN_TIPS_BANK.findIndex(
      (t) => resolveRaceArchetype(t.raceName) === targetArchetype,
    );
    return archetypeMatch >= 0 ? archetypeMatch : 0;
  }, [initialRaceName]);

  const [tipIndex, setTipIndex] = useState<number>(initialIndex);
  const [tipElapsedMs, setTipElapsedMs] = useState<number>(0);
  const [internalProgress, setInternalProgress] = useState<number>(14);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);
  const tipStartRef = useRef<number>(performance.now());

  const webglInfo = useMemo(() => detectSoftwareWebGL(), []);

  useEffect(() => {
    setTipIndex(initialIndex);
    tipStartRef.current = performance.now();
    setTipElapsedMs(0);
  }, [initialIndex]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncReduced = () => setPrefersReducedMotion(readEffectiveReducedMotion());
    syncReduced();
    window.addEventListener(REDUCED_MOTION_CHANGE_EVENT, syncReduced);
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    if (mq && typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', syncReduced);
    }
    return () => {
      window.removeEventListener(REDUCED_MOTION_CHANGE_EVENT, syncReduced);
      if (mq && typeof mq.removeEventListener === 'function') {
        mq.removeEventListener('change', syncReduced);
      }
    };
  }, []);

  // تایمر ۵ ثانیه‌ای نرم برای چرخش خودکار نژادهای ویترین
  useEffect(() => {
    tipStartRef.current = performance.now();
    setTipElapsedMs(0);

    const interval = window.setInterval(() => {
      const elapsed = performance.now() - tipStartRef.current;
      if (elapsed >= TIP_DISPLAY_DURATION_MS) {
        tipStartRef.current = performance.now();
        setTipElapsedMs(0);
        setTipIndex((prev) => (prev + 1) % GOLDEN_TIPS_BANK.length);
      } else {
        setTipElapsedMs(elapsed);
      }
    }, 60);

    return () => window.clearInterval(interval);
  }, [tipIndex]);

  // پیشرفت نرم داخلی وقتی درصد بیرونی داده نشده باشد
  useEffect(() => {
    if (typeof controlledProgress === 'number') return;
    const timer = window.setInterval(() => {
      setInternalProgress((prev) => {
        const cap = isReadyToEnter ? 100 : 88;
        if (prev >= cap) return cap;
        const step = isReadyToEnter ? 7 : prev < 50 ? 4.5 : 1.8;
        return Math.min(cap, prev + step);
      });
    }, 90);
    return () => window.clearInterval(timer);
  }, [controlledProgress, isReadyToEnter]);

  const activeTip = GOLDEN_TIPS_BANK[tipIndex] ?? GOLDEN_TIPS_BANK[0];
  const displayProgress = Math.max(
    0,
    Math.min(100, controlledProgress ?? internalProgress),
  );
  const tipTimerRatio = Math.max(0, Math.min(1, tipElapsedMs / TIP_DISPLAY_DURATION_MS));

  const resolvedStatus = useMemo(() => {
    if (statusText) return statusText;
    if (isReadyToEnter) {
      return planetName ? `سیاره «${planetName}» آماده است` : 'دنیا آماده ورود است';
    }
    if (mode === 'creating') {
      return planetName ? `آفرینش «${planetName}»...` : 'در حال آفرینش سیاره...';
    }
    if (mode === 'entering') {
      return planetName ? `ورود به «${planetName}»...` : 'آماده‌سازی دنیای سه‌بعدی...';
    }
    return 'در حال همگام‌سازی...';
  }, [isReadyToEnter, mode, planetName, statusText]);

  const selectTipIndex = useCallback(
    (nextIdx: number) => {
      tipStartRef.current = performance.now();
      setTipElapsedMs(0);
      setTipIndex(nextIdx);
      onTipInteraction?.();
    },
    [onTipInteraction],
  );

  const handleNextTip = useCallback(() => {
    selectTipIndex((tipIndex + 1) % GOLDEN_TIPS_BANK.length);
  }, [selectTipIndex, tipIndex]);

  const attributeBars = useMemo(
    () => [
      {
        key: 'strength',
        label: 'قدرت',
        value: activeTip.stats.strength,
        icon: <Swords className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />,
        gradient: 'linear-gradient(90deg, #ea580c, #fbbf24)',
      },
      {
        key: 'intelligence',
        label: 'هوش',
        value: activeTip.stats.intelligence,
        icon: <Brain className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />,
        gradient: 'linear-gradient(90deg, #0284c7, #38bdf8, #fde047)',
      },
      {
        key: 'speed',
        label: 'سرعت',
        value: activeTip.stats.speed,
        icon: <Gauge className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />,
        gradient: 'linear-gradient(90deg, #059669, #34d399, #fde047)',
      },
    ],
    [activeTip.stats.intelligence, activeTip.stats.speed, activeTip.stats.strength],
  );

  const fallbackPreview = (
    <div
      className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center"
      style={{
        background: `radial-gradient(circle at 50% 45%, ${activeTip.primaryColor}28, #070b18 72%)`,
      }}
    >
      <div
        className="w-28 h-28 rounded-full flex items-center justify-center text-6xl border-2"
        style={{
          borderColor: activeTip.accentColor,
          backgroundColor: 'rgba(15, 23, 42, 0.9)',
          boxShadow: `0 0 36px ${activeTip.primaryColor}45`,
        }}
        aria-hidden="true"
      >
        {activeTip.raceIcon}
      </div>
      <div className="text-base font-extrabold text-amber-200">{activeTip.raceTitle}</div>
    </div>
  );

  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      aria-label="ویترین سه‌بعدی نژادها و بارگذاری"
      className="fixed inset-0 z-[80] min-h-[100dvh] w-full overflow-y-auto bg-[#050814] text-slate-100 flex flex-col justify-between"
      style={{
        backgroundImage: [
          `radial-gradient(circle at 50% 38%, ${activeTip.primaryColor}28, transparent 54%)`,
          'radial-gradient(circle at 50% 0%, rgba(251, 191, 36, 0.14), transparent 42%)',
          'radial-gradient(rgba(251, 191, 36, 0.06) 1px, transparent 1px)',
          'linear-gradient(180deg, #040610 0%, #091024 52%, #040610 100%)',
        ].join(', '),
        backgroundSize: '100% 100%, 100% 100%, 28px 28px, 100% 100%',
      }}
    >
      {/* هدر مینیمال تک‌خطی */}
      <header className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-3 sm:pt-4 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Crown className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" aria-hidden="true" />
          <span className="text-sm sm:text-base font-extrabold tracking-tight text-amber-100 whitespace-nowrap truncate">
            تکوین: معمار سیارات
          </span>
        </div>

        <span className="text-xs font-semibold text-amber-200/75 whitespace-nowrap truncate">
          {planetName ? `سیاره ${planetName}` : 'ویترین قدرت نژادها'}
        </span>
      </header>

      {/* بخش مرکزی: ویترین بصری سه‌بعدی با اولویت کامل صحنه استودیویی */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-6 py-2 sm:py-3 flex flex-col items-center justify-center">
        <div
          className="w-full rounded-3xl border relative overflow-hidden flex flex-col"
          style={{
            background:
              'linear-gradient(165deg, rgba(14, 20, 42, 0.94) 0%, rgba(6, 9, 22, 0.98) 60%, rgba(18, 14, 10, 0.95) 100%)',
            borderColor: 'rgba(251, 191, 36, 0.42)',
            boxShadow:
              '0 22px 60px rgba(0, 0, 0, 0.68), 0 0 42px rgba(245, 158, 11, 0.1), inset 0 1px 0 rgba(254, 243, 199, 0.16)',
          }}
        >
          {/* نوار تایمر باریک ۵ ثانیه‌ای در لبه بالای قاب */}
          <div className="h-1 w-full bg-slate-900 overflow-hidden shrink-0">
            <div
              className="h-full w-full origin-right"
              style={{
                transform: `scaleX(${1 - tipTimerRatio})`,
                background: 'linear-gradient(90deg, #f59e0b 0%, #fde047 50%, #fbbf24 100%)',
              }}
            />
          </div>

          {/* ردیف ۱: نام نژاد + نشان کهن‌الگو در یک خط */}
          <div className="px-4 sm:px-6 pt-3 sm:pt-4 pb-1 flex items-center justify-between gap-3">
            <AnimatePresence mode="wait">
              <motion.div
                key={`header_${activeTip.id}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-center gap-2.5 min-w-0"
              >
                <span className="text-xl sm:text-2xl leading-none shrink-0" aria-hidden="true">
                  {activeTip.raceIcon}
                </span>
                <h1 className="text-lg sm:text-2xl font-black text-amber-50 whitespace-nowrap truncate">
                  {activeTip.raceTitle}
                </h1>
                <span
                  className="px-2.5 py-0.5 text-[11px] sm:text-xs font-extrabold rounded-md border whitespace-nowrap shrink-0"
                  style={{
                    color: activeTip.accentColor,
                    borderColor: `${activeTip.accentColor}55`,
                    backgroundColor: `${activeTip.primaryColor}1f`,
                  }}
                >
                  {activeTip.category}
                </span>
              </motion.div>
            </AnimatePresence>

            <span className="text-xs font-bold text-slate-400 tabular-nums whitespace-nowrap shrink-0">
              {toPersianNumber(tipIndex + 1)} / {toPersianNumber(GOLDEN_TIPS_BANK.length)}
            </span>
          </div>

          {/* ردیف ۲: صحنه اصلی سه‌بعدی استودیویی با ارتفاع و برجستگی غالب */}
          <div
            className="relative w-full h-[330px] sm:h-[400px] lg:h-[445px] overflow-hidden"
            style={{
              background: `radial-gradient(circle at 50% 44%, ${activeTip.primaryColor}22 0%, rgba(6, 9, 22, 0.92) 66%, rgba(4, 6, 16, 0.98) 100%)`,
            }}
            aria-label={`نمای سه‌بعدی ${activeTip.raceTitle}`}
          >
            {!webglInfo.canRender || contextLost || shouldBypassSecondaryWebGLCanvas() ? (
              fallbackPreview
            ) : (
              <PreviewWebGLErrorBoundary fallback={fallbackPreview}>
                <Canvas
                  shadows={!webglInfo.isSoftwareGl}
                  dpr={webglInfo.isSoftwareGl ? 1 : [1, 1.5]}
                  camera={{ position: [0, 1.08, 3.2], fov: 37, near: 0.1, far: 40 }}
                  gl={{
                    antialias: !webglInfo.isSoftwareGl,
                    alpha: true,
                    powerPreference: 'high-performance',
                    toneMapping: THREE.ACESFilmicToneMapping,
                    toneMappingExposure: 1.14,
                  }}
                  onCreated={({ gl }) => {
                    gl.outputColorSpace = THREE.SRGBColorSpace;
                    gl.shadowMap.enabled = !webglInfo.isSoftwareGl;
                    gl.shadowMap.type = THREE.PCFSoftShadowMap;
                    const canvas = gl.domElement;
                    canvas.addEventListener('webglcontextlost', (e) => {
                      e.preventDefault();
                      setContextLost(true);
                    });
                    canvas.addEventListener('webglcontextrestored', () => {
                      setContextLost(false);
                    });
                  }}
                >
                  <RotatingRaceStage
                    tip={activeTip}
                    prefersReducedMotion={prefersReducedMotion}
                    isSoftwareGl={webglInfo.isSoftwareGl}
                  />
                </Canvas>
              </PreviewWebGLErrorBoundary>
            )}
          </div>

          {/* ردیف ۳: نوار فشرده ویژگی‌ها (۳ تگ کوتاه آیکون‌دار + نوارهای قدرت/هوش/سرعت) */}
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-amber-400/20 bg-[#070b1a] space-y-3">
            <AnimatePresence mode="wait">
              <motion.div
                key={`hud_${activeTip.id}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-3"
              >
                {/* ۳ چیپ فوق‌کوتاه با آیکون */}
                <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
                  {activeTip.chips.map((chip) => (
                    <span
                      key={chip.id}
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg border text-xs sm:text-sm font-extrabold text-amber-100 whitespace-nowrap"
                      style={{
                        borderColor: `${activeTip.accentColor}40`,
                        backgroundColor: 'rgba(15, 23, 46, 0.92)',
                      }}
                    >
                      <span aria-hidden="true">{chip.icon}</span>
                      <span>{chip.label}</span>
                    </span>
                  ))}
                </div>

                {/* نوارهای فشرده قدرت / هوش / سرعت */}
                <div className="grid grid-cols-3 gap-3 sm:gap-5 pt-0.5">
                  {attributeBars.map((stat) => (
                    <div key={stat.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs">
                        <span className="inline-flex items-center gap-1 font-bold text-slate-200 whitespace-nowrap">
                          {stat.icon}
                          <span>{stat.label}</span>
                        </span>
                        <span className="font-extrabold text-amber-200 tabular-nums">
                          {toPersianNumber(stat.value)}
                        </span>
                      </div>
                      <div className="w-full h-1.5 sm:h-2 rounded-full bg-slate-900 border border-amber-400/20 overflow-hidden">
                        <div
                          className="h-full w-full origin-right rounded-full transition-transform duration-300 ease-out"
                          style={{
                            transform: `scaleX(${Math.max(0.06, stat.value / 100)})`,
                            background: stat.gradient,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* فوتر پایین صفحه: انتخاب سریع نژادها، دکمه بعدی/ادامه و نوار بارگذاری */}
      <footer className="w-full max-w-4xl mx-auto px-4 sm:px-6 pb-3.5 sm:pb-5 pt-1 space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 overflow-x-auto max-w-full py-0.5" role="tablist" aria-label="انتخاب سریع نژاد">
            {GOLDEN_TIPS_BANK.map((tip, idx) => {
              const isActive = idx === tipIndex;
              return (
                <button
                  key={tip.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`نمایش ${tip.raceTitle}`}
                  onClick={() => selectTipIndex(idx)}
                  className={`min-h-[38px] min-w-[38px] px-2.5 py-1 text-sm font-bold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                    isActive
                      ? 'bg-amber-400/25 border-amber-400 text-amber-200'
                      : 'bg-slate-900/90 border-slate-700/80 text-slate-400 hover:text-slate-200 hover:border-slate-500'
                  }`}
                >
                  {tip.raceIcon}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleNextTip}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold text-[#0b0f1d] bg-amber-400 hover:bg-amber-300 active:scale-[0.98] rounded-xl border border-amber-200 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              style={{
                boxShadow: '0 4px 18px rgba(251, 191, 36, 0.32)',
              }}
            >
              <span>نژاد بعدی ⏭️</span>
            </button>

            {isReadyToEnter && onEnterGame && (
              <button
                type="button"
                onClick={onEnterGame}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-2 text-xs sm:text-sm font-extrabold text-white rounded-xl border border-amber-300/70 transition-all hover:brightness-110 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
                style={{
                  background: 'linear-gradient(135deg, #059669 0%, #10b981 55%, #d97706 100%)',
                  boxShadow: '0 6px 22px rgba(16, 185, 129, 0.36)',
                }}
              >
                <span>ادامه و ورود 🚀</span>
              </button>
            )}
          </div>
        </div>

        {/* نوار پیشرفت بارگذاری */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium text-slate-300 truncate">{resolvedStatus}</span>
            <span className="font-extrabold text-amber-300 tabular-nums shrink-0">
              {toPersianNumber(displayProgress)}٪
            </span>
          </div>

          <div
            className="w-full h-2 rounded-full overflow-hidden border border-amber-400/35 p-0.5"
            style={{ backgroundColor: 'rgba(10, 14, 28, 0.96)' }}
            role="progressbar"
            aria-valuenow={Math.round(displayProgress)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="پیشرفت بارگذاری بازی"
          >
            <div
              className="h-full w-full rounded-full origin-right transition-transform duration-200 ease-out"
              style={{
                transform: `scaleX(${Math.max(0.03, displayProgress / 100)})`,
                background: 'linear-gradient(90deg, #f59e0b 0%, #fde047 50%, #fbbf24 100%)',
                boxShadow: '0 0 12px rgba(251, 191, 36, 0.55)',
              }}
            />
          </div>
        </div>
      </footer>
    </div>
  );
};
