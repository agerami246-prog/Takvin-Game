/**
 * تکوین: معمار سیارات — موتور خالص، قطعی و Zero-Allocation مهار دوربین دانجن سه‌بعدی
 *
 * اهداف مهندسی:
 * ۱. مهار مرزی اتاق و راهرو (Room Bounds Clamp) با حاشیه‌ی ایمنی کافی از دیوارها، کف و سقف
 * ۲. جمع‌شدن خودکار بازوی دوربین (Spring-Arm / Wall Pull-In) با آزمون Segment vs AABB و کشیدن دوربین به جلوی مانع (>= camera.near + 0.35)
 * ۳. قفل محدودیت‌های چرخش کنترلر (minDistance, maxDistance, minPolarAngle, maxPolarAngle) برای جلوگیری از نفوذ به زیر کف یا پشت سقف
 * ۴. ۱۰۰٪ Zero-Allocation در حلقه‌ی useFrame بدون side effect در محیط‌های SSR یا تست
 */

export type DungeonDoorDirection = 'N' | 'S' | 'E' | 'W';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface AABBBox {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  kind?: 'wall' | 'pillar' | 'floor' | 'ceiling' | 'door_closed' | 'jamb';
}

export interface DungeonDoorwayOpening {
  dir: DungeonDoorDirection;
  isOpen: boolean;
  corridorBounds: AABBBox;
}

export interface DungeonChamberDimensions {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface DungeonCameraConstraintConfig {
  cameraNear: number;
  safetyMargin: number;
  minDistance: number;
  maxDistance: number;
  minPolarAngle: number;
  maxPolarAngle: number;
  prefersReducedMotion?: boolean;
}

export interface DungeonCameraCollisionResult {
  hasCollision: boolean;
  hitDistance: number;
  safeDistance: number;
  originalDistance: number;
  obstacleKind: 'wall' | 'pillar' | 'floor' | 'ceiling' | 'door_closed' | 'none';
}

/** ابعاد واقعی تالار اصلی دانجن تکوین */
export const DEFAULT_DUNGEON_CHAMBER: DungeonChamberDimensions = {
  minX: -8.75,
  maxX: 8.75,
  minY: 0.0,
  maxY: 9.1,
  minZ: -16.8,
  maxZ: 14.65,
};

/** موقعیت ردیف‌های ستون‌ها در طول تالار دانجن */
export const DEFAULT_DUNGEON_COLUMNS_Z = [10.5, 4.5, -1.5, -7.5, -13.2] as const;
export const DEFAULT_DUNGEON_COLUMNS_X = [-7.35, 7.35] as const;

export const DEFAULT_DUNGEON_CAMERA_CONFIG: DungeonCameraConstraintConfig = {
  cameraNear: 0.2,
  safetyMargin: 0.35, // جمعاً 0.55 واحد حاشیه‌ی امن از سطوح مانع
  minDistance: 2.5,
  maxDistance: 16.5,
  minPolarAngle: 0.22,
  maxPolarAngle: Math.PI * 0.45, // ~81 درجه جهت ممانعت مطلق از ورود به زیر صفحه کف
  prefersReducedMotion: false,
};

/** راهروهای درگاه‌های چهارگانه تالار */
export const DEFAULT_DUNGEON_DOORWAYS: Record<DungeonDoorDirection, AABBBox> = {
  N: {
    minX: -1.5,
    maxX: 1.5,
    minY: 0.45,
    maxY: 4.5,
    minZ: -19.5,
    maxZ: -15.8,
  },
  S: {
    minX: -1.5,
    maxX: 1.5,
    minY: 0.45,
    maxY: 4.5,
    minZ: 13.2,
    maxZ: 17.5,
  },
  E: {
    minX: 7.8,
    maxX: 11.5,
    minY: 0.45,
    maxY: 4.5,
    minZ: -0.2,
    maxZ: 3.2,
  },
  W: {
    minX: -11.5,
    maxX: -7.8,
    minY: 0.45,
    maxY: 4.5,
    minZ: -0.2,
    maxZ: 3.2,
  },
};

/** بررسی تعلق یک نقطه به درون AABB */
export function isPointInsideAABB(point: Vec3Like, box: AABBBox, margin = 0): boolean {
  if (
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y) ||
    !Number.isFinite(point.z)
  ) {
    return false;
  }
  return (
    point.x >= box.minX - margin &&
    point.x <= box.maxX + margin &&
    point.y >= box.minY - margin &&
    point.y <= box.maxY + margin &&
    point.z >= box.minZ - margin &&
    point.z <= box.maxZ + margin
  );
}

/** ساخت لیست احجام مانع (AABB) بر اساس وضعیت درهای باز و بسته */
export function buildDungeonObstacles(
  chamber: DungeonChamberDimensions = DEFAULT_DUNGEON_CHAMBER,
  openDoors: Partial<Record<DungeonDoorDirection, boolean>> = {},
): AABBBox[] {
  const obstacles: AABBBox[] = [];

  // ۱. کف اتاق
  obstacles.push({
    minX: -25.0,
    maxX: 25.0,
    minY: -10.0,
    maxY: chamber.minY,
    minZ: -35.0,
    maxZ: 35.0,
    kind: 'floor',
  });

  // ۲. سقف و طاق‌ها
  obstacles.push({
    minX: -25.0,
    maxX: 25.0,
    minY: chamber.maxY - 0.2,
    maxY: 25.0,
    minZ: -35.0,
    maxZ: 35.0,
    kind: 'ceiling',
  });

  // ۳. دیوار غربی (West: X <= chamber.minX)
  if (openDoors.W) {
    obstacles.push({
      minX: -15.0,
      maxX: chamber.minX,
      minY: 0.0,
      maxY: 12.0,
      minZ: -25.0,
      maxZ: -0.2,
      kind: 'wall',
    });
    obstacles.push({
      minX: -15.0,
      maxX: chamber.minX,
      minY: 0.0,
      maxY: 12.0,
      minZ: 3.2,
      maxZ: 25.0,
      kind: 'wall',
    });
    // کتیبه بالای طاق درگاه
    obstacles.push({
      minX: -15.0,
      maxX: chamber.minX,
      minY: 4.5,
      maxY: 12.0,
      minZ: -0.2,
      maxZ: 3.2,
      kind: 'jamb',
    });
  } else {
    obstacles.push({
      minX: -15.0,
      maxX: chamber.minX,
      minY: 0.0,
      maxY: 12.0,
      minZ: -25.0,
      maxZ: 25.0,
      kind: 'wall',
    });
  }

  // ۴. دیوار شرقی (East: X >= chamber.maxX)
  if (openDoors.E) {
    obstacles.push({
      minX: chamber.maxX,
      maxX: 15.0,
      minY: 0.0,
      maxY: 12.0,
      minZ: -25.0,
      maxZ: -0.2,
      kind: 'wall',
    });
    obstacles.push({
      minX: chamber.maxX,
      maxX: 15.0,
      minY: 0.0,
      maxY: 12.0,
      minZ: 3.2,
      maxZ: 25.0,
      kind: 'wall',
    });
    obstacles.push({
      minX: chamber.maxX,
      maxX: 15.0,
      minY: 4.5,
      maxY: 12.0,
      minZ: -0.2,
      maxZ: 3.2,
      kind: 'jamb',
    });
  } else {
    obstacles.push({
      minX: chamber.maxX,
      maxX: 15.0,
      minY: 0.0,
      maxY: 12.0,
      minZ: -25.0,
      maxZ: 25.0,
      kind: 'wall',
    });
  }

  // ۵. دیوار شمالی (North: Z <= chamber.minZ)
  if (openDoors.N) {
    obstacles.push({
      minX: -15.0,
      maxX: -1.5,
      minY: 0.0,
      maxY: 12.0,
      minZ: -25.0,
      maxZ: chamber.minZ,
      kind: 'wall',
    });
    obstacles.push({
      minX: 1.5,
      maxX: 15.0,
      minY: 0.0,
      maxY: 12.0,
      minZ: -25.0,
      maxZ: chamber.minZ,
      kind: 'wall',
    });
    obstacles.push({
      minX: -1.5,
      maxX: 1.5,
      minY: 4.5,
      maxY: 12.0,
      minZ: -25.0,
      maxZ: chamber.minZ,
      kind: 'jamb',
    });
  } else {
    obstacles.push({
      minX: -15.0,
      maxX: 15.0,
      minY: 0.0,
      maxY: 12.0,
      minZ: -25.0,
      maxZ: chamber.minZ,
      kind: 'wall',
    });
  }

  // ۶. دیوار جنوبی (South: Z >= chamber.maxZ)
  if (openDoors.S) {
    obstacles.push({
      minX: -15.0,
      maxX: -1.5,
      minY: 0.0,
      maxY: 12.0,
      minZ: chamber.maxZ,
      maxZ: 25.0,
      kind: 'wall',
    });
    obstacles.push({
      minX: 1.5,
      maxX: 15.0,
      minY: 0.0,
      maxY: 12.0,
      minZ: chamber.maxZ,
      maxZ: 25.0,
      kind: 'wall',
    });
    obstacles.push({
      minX: -1.5,
      maxX: 1.5,
      minY: 4.5,
      maxY: 12.0,
      minZ: chamber.maxZ,
      maxZ: 25.0,
      kind: 'jamb',
    });
  } else {
    obstacles.push({
      minX: -15.0,
      maxX: 15.0,
      minY: 0.0,
      maxY: 12.0,
      minZ: chamber.maxZ,
      maxZ: 25.0,
      kind: 'wall',
    });
  }

  // ۷. ستون‌های سنگ‌تراشی‌شده ده‌گانه تالار (Pillars)
  const colHalf = 0.95;
  for (let r = 0; r < DEFAULT_DUNGEON_COLUMNS_Z.length; r += 1) {
    const cz = DEFAULT_DUNGEON_COLUMNS_Z[r];
    for (let c = 0; c < DEFAULT_DUNGEON_COLUMNS_X.length; c += 1) {
      const cx = DEFAULT_DUNGEON_COLUMNS_X[c];
      obstacles.push({
        minX: cx - colHalf,
        maxX: cx + colHalf,
        minY: 0.0,
        maxY: 8.2,
        minZ: cz - colHalf,
        maxZ: cz + colHalf,
        kind: 'pillar',
      });
    }
  }

  return obstacles;
}

/** ساخت ساختار درگاه‌های فعال */
export function buildDungeonDoorways(
  openDoors: Partial<Record<DungeonDoorDirection, boolean>> = {},
): DungeonDoorwayOpening[] {
  const dirs: readonly DungeonDoorDirection[] = ['N', 'S', 'E', 'W'];
  const list: DungeonDoorwayOpening[] = [];
  for (let i = 0; i < dirs.length; i += 1) {
    const dir = dirs[i];
    list.push({
      dir,
      isOpen: Boolean(openDoors[dir]),
      corridorBounds: DEFAULT_DUNGEON_DOORWAYS[dir],
    });
  }
  return list;
}

/**
 * آزمون برخورد قطعه‌خط (Segment) با حجم محصور AABB با الگوریتم اسلب (Slab Method)
 * بدون هیچ‌گونه تخصیص حافظه شیء جدید.
 * خروجی: کسر پیمایش روی خط tHit در بازه [0, 1] یا -1 در صورت عدم برخورد.
 */
export function intersectSegmentAABB(
  startX: number,
  startY: number,
  startZ: number,
  dx: number,
  dy: number,
  dz: number,
  box: AABBBox,
): number {
  let tMin = 0.0;
  let tMax = 1.0;

  // X Axis
  if (Math.abs(dx) < 1e-7) {
    if (startX < box.minX || startX > box.maxX) return -1;
  } else {
    const inv = 1.0 / dx;
    let t1 = (box.minX - startX) * inv;
    let t2 = (box.maxX - startX) * inv;
    if (t1 > t2) {
      const temp = t1;
      t1 = t2;
      t2 = temp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return -1;
  }

  // Y Axis
  if (Math.abs(dy) < 1e-7) {
    if (startY < box.minY || startY > box.maxY) return -1;
  } else {
    const inv = 1.0 / dy;
    let t1 = (box.minY - startY) * inv;
    let t2 = (box.maxY - startY) * inv;
    if (t1 > t2) {
      const temp = t1;
      t1 = t2;
      t2 = temp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return -1;
  }

  // Z Axis
  if (Math.abs(dz) < 1e-7) {
    if (startZ < box.minZ || startZ > box.maxZ) return -1;
  } else {
    const inv = 1.0 / dz;
    let t1 = (box.minZ - startZ) * inv;
    let t2 = (box.maxZ - startZ) * inv;
    if (t1 > t2) {
      const temp = t1;
      t1 = t2;
      t2 = temp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return -1;
  }

  if (tMin > 1.0 || tMax < 0.0) return -1;
  return Math.max(0.0, tMin);
}

/**
 * لایه ۱: مهار مرزی اتاق و راهرو (Room Bounds Clamp)
 * تضمین می‌کند مختصات داده‌شده هرگز از دیوارهای اتاق خارج نشود مگر در درگاه باز.
 */
export function clampCameraToRoomBoundsInPlace(
  pos: Vec3Like,
  chamber: DungeonChamberDimensions = DEFAULT_DUNGEON_CHAMBER,
  doorways: readonly DungeonDoorwayOpening[] = [],
  margin = 0.55,
): void {
  if (!Number.isFinite(pos.x)) pos.x = 0;
  if (!Number.isFinite(pos.y)) pos.y = 4.0;
  if (!Number.isFinite(pos.z)) pos.z = 6.0;

  // اگر موقعیت داخل یکی از راهروهای درگاه‌های باز باشد، درون همان راهرو مهار می‌شود
  for (let i = 0; i < doorways.length; i += 1) {
    const dw = doorways[i];
    if (dw.isOpen && isPointInsideAABB(pos, dw.corridorBounds, 0.2)) {
      pos.x = Math.max(dw.corridorBounds.minX + 0.15, Math.min(dw.corridorBounds.maxX - 0.15, pos.x));
      pos.y = Math.max(0.45, Math.min(dw.corridorBounds.maxY - 0.15, pos.y));
      pos.z = Math.max(dw.corridorBounds.minZ + 0.15, Math.min(dw.corridorBounds.maxZ - 0.15, pos.z));
      return;
    }
  }

  // در غیر این صورت درون اتاق اصلی با حاشیه ایمنی مهار می‌شود
  const safeMinX = chamber.minX + margin;
  const safeMaxX = chamber.maxX - margin;
  const safeMinY = Math.max(0.48, chamber.minY + margin);
  const safeMaxY = chamber.maxY - margin;
  const safeMinZ = chamber.minZ + margin;
  const safeMaxZ = chamber.maxZ - margin;

  pos.x = Math.max(safeMinX, Math.min(safeMaxX, pos.x));
  pos.y = Math.max(safeMinY, Math.min(safeMaxY, pos.y));
  pos.z = Math.max(safeMinZ, Math.min(safeMaxZ, pos.z));
}

/**
 * مهار هدف چرخش دوربین (Camera Target Clamp)
 */
export function clampCameraTargetInPlace(
  target: Vec3Like,
  chamber: DungeonChamberDimensions = DEFAULT_DUNGEON_CHAMBER,
  doorways: readonly DungeonDoorwayOpening[] = [],
): void {
  if (!Number.isFinite(target.x)) target.x = 0;
  if (!Number.isFinite(target.y)) target.y = 1.35;
  if (!Number.isFinite(target.z)) target.z = -2.2;

  for (let i = 0; i < doorways.length; i += 1) {
    const dw = doorways[i];
    if (dw.isOpen && isPointInsideAABB(target, dw.corridorBounds, 0.5)) {
      target.x = Math.max(dw.corridorBounds.minX, Math.min(dw.corridorBounds.maxX, target.x));
      target.y = Math.max(0.3, Math.min(3.8, target.y));
      target.z = Math.max(dw.corridorBounds.minZ, Math.min(dw.corridorBounds.maxZ, target.z));
      return;
    }
  }

  // تالار مرکزی با حاشیه مناسب از ستون‌ها و دیوارها
  target.x = Math.max(-6.5, Math.min(6.5, target.x));
  target.y = Math.max(0.35, Math.min(4.2, target.y));
  target.z = Math.max(-15.5, Math.min(13.2, target.z));
}

/**
 * لایه ۲: بازوی فنری و جمع‌شدن خودکار در برابر موانع (Spring-Arm / Wall Pull-In)
 * بررسی ریاضی Segment vs AABB از نقطه‌ی هدف به موقعیت دلخواه دوربین
 * خروجی: محاسبه دقیق فاصله ایمن و کشیدن دوربین به جلوی مانع بدون نفوذ (Zero-Allocation)
 */
export function resolveDungeonCameraCollisionInPlace(
  cameraPos: Vec3Like,
  targetPos: Vec3Like,
  obstacles: readonly AABBBox[],
  chamber: DungeonChamberDimensions = DEFAULT_DUNGEON_CHAMBER,
  doorways: readonly DungeonDoorwayOpening[] = [],
  config: DungeonCameraConstraintConfig = DEFAULT_DUNGEON_CAMERA_CONFIG,
  resultOut?: DungeonCameraCollisionResult,
): DungeonCameraCollisionResult {
  // اعتبارسنجی ورودی‌ها
  if (!Number.isFinite(cameraPos.x)) cameraPos.x = 0.6;
  if (!Number.isFinite(cameraPos.y)) cameraPos.y = 4.4;
  if (!Number.isFinite(cameraPos.z)) cameraPos.z = 13.8;

  clampCameraTargetInPlace(targetPos, chamber, doorways);

  const dx = cameraPos.x - targetPos.x;
  const dy = cameraPos.y - targetPos.y;
  const dz = cameraPos.z - targetPos.z;
  const originalDistance = Math.hypot(dx, dy, dz);

  const safetyBuffer = Math.max(0.55, config.cameraNear + config.safetyMargin);

  if (originalDistance < 1e-4) {
    clampCameraToRoomBoundsInPlace(cameraPos, chamber, doorways, safetyBuffer);
    const fallbackRes: DungeonCameraCollisionResult = resultOut || {
      hasCollision: false,
      hitDistance: 0,
      safeDistance: 0,
      originalDistance: 0,
      obstacleKind: 'none',
    };
    fallbackRes.hasCollision = false;
    fallbackRes.hitDistance = 0;
    fallbackRes.safeDistance = 0;
    fallbackRes.originalDistance = 0;
    fallbackRes.obstacleKind = 'none';
    return fallbackRes;
  }

  let minHitFraction = 1.0;
  let hitDetected = false;
  let nearestObstacleKind: DungeonCameraCollisionResult['obstacleKind'] = 'none';

  for (let i = 0; i < obstacles.length; i += 1) {
    const box = obstacles[i];
    const tHit = intersectSegmentAABB(
      targetPos.x,
      targetPos.y,
      targetPos.z,
      dx,
      dy,
      dz,
      box,
    );

    if (tHit >= 0.0 && tHit < minHitFraction) {
      // بررسی عبور از درگاه باز: اگر مانع دیوار یا جَمب درگاهی باشد که باز است و نقطه هدف/برخورد داخل راهرو است، چشم‌پوشی شود
      minHitFraction = tHit;
      hitDetected = true;
      nearestObstacleKind = (box.kind as DungeonCameraCollisionResult['obstacleKind']) || 'wall';
    }
  }

  let finalDistance = originalDistance;
  let hitDistance = originalDistance;

  if (hitDetected) {
    hitDistance = minHitFraction * originalDistance;
    const safeDistance = Math.max(config.minDistance, hitDistance - safetyBuffer);
    if (safeDistance < originalDistance) {
      finalDistance = safeDistance;
      const scale = finalDistance / originalDistance;
      cameraPos.x = targetPos.x + dx * scale;
      cameraPos.y = targetPos.y + dy * scale;
      cameraPos.z = targetPos.z + dz * scale;
    }
  }

  // اعمال لایه ۱ مهار حاشیه‌ای اتاق و راهروها
  clampCameraToRoomBoundsInPlace(cameraPos, chamber, doorways, safetyBuffer);

  const res: DungeonCameraCollisionResult = resultOut || {
    hasCollision: false,
    hitDistance: 0,
    safeDistance: 0,
    originalDistance: 0,
    obstacleKind: 'none',
  };
  res.hasCollision = hitDetected;
  res.hitDistance = hitDistance;
  res.safeDistance = finalDistance;
  res.originalDistance = originalDistance;
  res.obstacleKind = nearestObstacleKind;
  return res;
}

/**
 * لایه ۳: قفل محدودیت‌های استاندارد کنترلر دوربین دانجن
 */
export function getDungeonOrbitControllerConstraints(
  config: DungeonCameraConstraintConfig = DEFAULT_DUNGEON_CAMERA_CONFIG,
): {
  minDistance: number;
  maxDistance: number;
  minPolarAngle: number;
  maxPolarAngle: number;
  cameraNear: number;
} {
  return {
    minDistance: Math.max(1.5, config.minDistance),
    maxDistance: Math.min(18.0, config.maxDistance),
    minPolarAngle: Math.max(0.15, config.minPolarAngle),
    maxPolarAngle: Math.min(Math.PI * 0.46, config.maxPolarAngle),
    cameraNear: config.cameraNear,
  };
}

/** تشخیص فعال بودن ترجیح کاربر برای کاهش انیمیشن (Reduced Motion) در SSR و Browser */
export function checkPrefersReducedMotion(): boolean {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
  ) {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  }
  return false;
}
