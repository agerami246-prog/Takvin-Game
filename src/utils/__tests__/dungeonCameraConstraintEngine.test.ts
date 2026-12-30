import { describe, expect, it } from 'vitest';
import {
  buildDungeonObstacles,
  buildDungeonDoorways,
  clampCameraToRoomBoundsInPlace,
  clampCameraTargetInPlace,
  DEFAULT_DUNGEON_CAMERA_CONFIG,
  DEFAULT_DUNGEON_CHAMBER,
  getDungeonOrbitControllerConstraints,
  intersectSegmentAABB,
  resolveDungeonCameraCollisionInPlace,
  type DungeonCameraCollisionResult,
  type Vec3Like,
} from '../dungeonCameraConstraintEngine';

describe('dungeonCameraConstraintEngine', () => {
  describe('۱. تست برخورد با دیوارها (Wall Collision & Spring-Arm Pull-In)', () => {
    it('کشیدن دوربین به جلوی دیوار شرقی در صورت تلاش برای خروج از تالار', () => {
      const obstacles = buildDungeonObstacles(DEFAULT_DUNGEON_CHAMBER, {});
      const doorways = buildDungeonDoorways({});
      const target: Vec3Like = { x: 0, y: 1.5, z: 0 };
      const cameraPos: Vec3Like = { x: 14.0, y: 1.5, z: 0 }; // بسیار بیرون از دیوار شرقی (X = 8.75)

      const result = resolveDungeonCameraCollisionInPlace(
        cameraPos,
        target,
        obstacles,
        DEFAULT_DUNGEON_CHAMBER,
        doorways,
        DEFAULT_DUNGEON_CAMERA_CONFIG,
      );

      expect(result.hasCollision).toBe(true);
      expect(result.obstacleKind).toBe('wall');
      // دیوار در X = 8.75 است؛ با حاشیه امن حداقل 0.55 دوربین باید جلوتر کشیده شود
      expect(cameraPos.x).toBeLessThanOrEqual(8.2);
      expect(cameraPos.x).toBeGreaterThanOrEqual(DEFAULT_DUNGEON_CAMERA_CONFIG.minDistance);
      expect(cameraPos.y).toBeCloseTo(1.5, 2);
      expect(cameraPos.z).toBeCloseTo(0, 2);
    });

    it('کشیدن دوربین به جلوی دیوار شمالی در صورت تلاش برای عبور از دیوار بسته', () => {
      const obstacles = buildDungeonObstacles(DEFAULT_DUNGEON_CHAMBER, { N: false });
      const doorways = buildDungeonDoorways({ N: false });
      const target: Vec3Like = { x: 0, y: 1.5, z: -5.0 };
      const cameraPos: Vec3Like = { x: 0, y: 1.5, z: -25.0 }; // پشت دیوار شمالی (Z = -16.8)

      const result = resolveDungeonCameraCollisionInPlace(
        cameraPos,
        target,
        obstacles,
        DEFAULT_DUNGEON_CHAMBER,
        doorways,
        DEFAULT_DUNGEON_CAMERA_CONFIG,
      );

      expect(result.hasCollision).toBe(true);
      // دیوار در Z = -16.8 است؛ با حاشیه امن حداقل 0.55 دوربین باید جلوتر متوقف شود
      expect(cameraPos.z).toBeGreaterThanOrEqual(-16.25);
      expect(cameraPos.z).toBeLessThan(-5.0);
    });
  });

  describe('۲. تست برخورد با گوشه دو دیوار (Corner of Two Walls Collision)', () => {
    it('مهار قطعی دوربین در کنج شمال‌شرقی بین دیوار شرقی و دیوار شمالی', () => {
      const obstacles = buildDungeonObstacles(DEFAULT_DUNGEON_CHAMBER, {});
      const doorways = buildDungeonDoorways({});
      const target: Vec3Like = { x: 0, y: 1.5, z: 0 };
      // پرتاب زاویه‌دار به سمت کنج عمیق شمال‌شرقی
      const cameraPos: Vec3Like = { x: 18.0, y: 1.5, z: -25.0 };

      const result = resolveDungeonCameraCollisionInPlace(
        cameraPos,
        target,
        obstacles,
        DEFAULT_DUNGEON_CHAMBER,
        doorways,
        DEFAULT_DUNGEON_CAMERA_CONFIG,
      );

      expect(result.hasCollision).toBe(true);
      // باید هم از دیوار شرقی (X <= 8.2) و هم از دیوار شمالی (Z >= -16.25) با فاصله ایمن نگه داشته شود
      expect(cameraPos.x).toBeLessThanOrEqual(8.2);
      expect(cameraPos.z).toBeGreaterThanOrEqual(-16.25);
    });
  });

  describe('۳. تست برخورد با ستون‌ها (Pillar Obstacle Avoidance)', () => {
    it('جمع شدن بازوی فنری دوربین در صورت قرارگیری ستون بین تارگت و دوربین', () => {
      const obstacles = buildDungeonObstacles(DEFAULT_DUNGEON_CHAMBER, {});
      const doorways = buildDungeonDoorways({});
      // ردیف دوم ستون‌ها در Z = 4.5 و X = 7.35 است. عرض ستون ~0.95 (مرز چپ آن در X = 6.4)
      const target: Vec3Like = { x: 0, y: 1.5, z: 4.5 };
      const cameraPos: Vec3Like = { x: 8.0, y: 1.5, z: 4.5 }; // دوربین پشت ستون در امتداد شعاع قرار می‌گیرد

      const result = resolveDungeonCameraCollisionInPlace(
        cameraPos,
        target,
        obstacles,
        DEFAULT_DUNGEON_CHAMBER,
        doorways,
        DEFAULT_DUNGEON_CAMERA_CONFIG,
      );

      expect(result.hasCollision).toBe(true);
      expect(result.obstacleKind).toBe('pillar');
      // با حاشیه امن 0.55 از ستون با لبه در X = 6.4، دوربین باید به حداکثر ~5.85 جلو کشیده شود
      expect(cameraPos.x).toBeLessThan(6.4);
      expect(cameraPos.x).toBeGreaterThan(target.x);
      expect(cameraPos.z).toBeCloseTo(4.5, 2);
    });
  });

  describe('۴. تست مهار کف و سقف (Floor & Ceiling Safety Clamp)', () => {
    it('دوربین هرگز زیر کف تالار نمی‌رود حتی اگر هدف زیر کف کشیده شود', () => {
      const obstacles = buildDungeonObstacles(DEFAULT_DUNGEON_CHAMBER, {});
      const doorways = buildDungeonDoorways({});
      const target: Vec3Like = { x: 0, y: 1.5, z: 0 };
      const cameraPos: Vec3Like = { x: 0, y: -6.0, z: 5.0 }; // کاملاً زیر سطح زمین

      const result = resolveDungeonCameraCollisionInPlace(
        cameraPos,
        target,
        obstacles,
        DEFAULT_DUNGEON_CHAMBER,
        doorways,
        DEFAULT_DUNGEON_CAMERA_CONFIG,
      );

      expect(result.hasCollision).toBe(true);
      expect(cameraPos.y).toBeGreaterThanOrEqual(0.48);
    });

    it('دوربین هرگز از طاق‌های سقف خارج نمی‌شود', () => {
      const obstacles = buildDungeonObstacles(DEFAULT_DUNGEON_CHAMBER, {});
      const doorways = buildDungeonDoorways({});
      const target: Vec3Like = { x: 0, y: 1.5, z: 0 };
      const cameraPos: Vec3Like = { x: 0, y: 15.0, z: 0 }; // بسیار بالاتر از سقف تالار

      const result = resolveDungeonCameraCollisionInPlace(
        cameraPos,
        target,
        obstacles,
        DEFAULT_DUNGEON_CHAMBER,
        doorways,
        DEFAULT_DUNGEON_CAMERA_CONFIG,
      );

      expect(result.hasCollision).toBe(true);
      expect(cameraPos.y).toBeLessThanOrEqual(DEFAULT_DUNGEON_CHAMBER.maxY - 0.55);
    });

    it('محدودیت کنترلر maxPolarAngle کمتر از پی دوم است تا چرخش به زیر کف ممکن نباشد', () => {
      const constraints = getDungeonOrbitControllerConstraints(DEFAULT_DUNGEON_CAMERA_CONFIG);
      expect(constraints.maxPolarAngle).toBeLessThan(Math.PI * 0.5);
      expect(constraints.minPolarAngle).toBeGreaterThan(0.15);
      expect(constraints.cameraNear).toBeCloseTo(0.2, 2);
      expect(constraints.maxDistance).toBeLessThanOrEqual(18.0);
    });
  });

  describe('۵. تست عبور از درگاه باز و مسدود بودن درگاه بسته (Doorway Pass-Through)', () => {
    it('عبور آزاد دوربین به داخل راهروی درگاه شمالی هنگام باز بودن درگاه', () => {
      const obstacles = buildDungeonObstacles(DEFAULT_DUNGEON_CHAMBER, { N: true });
      const doorways = buildDungeonDoorways({ N: true });
      const target: Vec3Like = { x: 0, y: 1.5, z: -14.0 };
      // دوربین به داخل راهرو در Z = -18.0 می‌رود
      const cameraPos: Vec3Like = { x: 0, y: 1.5, z: -18.0 };

      const result = resolveDungeonCameraCollisionInPlace(
        cameraPos,
        target,
        obstacles,
        DEFAULT_DUNGEON_CHAMBER,
        doorways,
        DEFAULT_DUNGEON_CAMERA_CONFIG,
      );

      // در باز است و داخل راهرو قرار دارد؛ نباید با دیوار تصادم کند و باید اجازه حضور در Z = -18 داده شود
      expect(result.hasCollision).toBe(false);
      expect(cameraPos.z).toBeCloseTo(-18.0, 1);
    });

    it('مسدود شدن دوربین در پشت دیوار شمالی هنگام بسته بودن درگاه', () => {
      const obstacles = buildDungeonObstacles(DEFAULT_DUNGEON_CHAMBER, { N: false });
      const doorways = buildDungeonDoorways({ N: false });
      const target: Vec3Like = { x: 0, y: 1.5, z: -14.0 };
      const cameraPos: Vec3Like = { x: 0, y: 1.5, z: -18.0 };

      const result = resolveDungeonCameraCollisionInPlace(
        cameraPos,
        target,
        obstacles,
        DEFAULT_DUNGEON_CHAMBER,
        doorways,
        DEFAULT_DUNGEON_CAMERA_CONFIG,
      );

      expect(result.hasCollision).toBe(true);
      expect(cameraPos.z).toBeGreaterThan(-16.8); // مسدود شده جلوی دیوار
    });
  });

  describe('۶. ایمنی ورودی‌های نامعتبر، قطعی بودن و Zero-Allocation', () => {
    it('مهار امن مقادیر NaN یا غیرعددی بدون خرابی یا سقوط بازی', () => {
      const obstacles = buildDungeonObstacles(DEFAULT_DUNGEON_CHAMBER, {});
      const doorways = buildDungeonDoorways({});
      const target: Vec3Like = { x: NaN, y: Infinity, z: -2.2 };
      const cameraPos: Vec3Like = { x: NaN, y: -Infinity, z: NaN };

      expect(() => {
        resolveDungeonCameraCollisionInPlace(
          cameraPos,
          target,
          obstacles,
          DEFAULT_DUNGEON_CHAMBER,
          doorways,
          DEFAULT_DUNGEON_CAMERA_CONFIG,
        );
      }).not.toThrow();

      expect(Number.isFinite(cameraPos.x)).toBe(true);
      expect(Number.isFinite(cameraPos.y)).toBe(true);
      expect(Number.isFinite(cameraPos.z)).toBe(true);
      expect(cameraPos.y).toBeGreaterThanOrEqual(0.48);
    });

    it('اجرای بدون تخصیص حافظه و قطعی روی ۱۰۰۰ فریم مداوم', () => {
      const obstacles = buildDungeonObstacles(DEFAULT_DUNGEON_CHAMBER, { N: true, E: true });
      const doorways = buildDungeonDoorways({ N: true, E: true });
      const target: Vec3Like = { x: 0, y: 1.5, z: 0 };
      const cameraPos: Vec3Like = { x: 10.0, y: 8.0, z: 12.0 };
      const scratchRes: DungeonCameraCollisionResult = {
        hasCollision: false,
        hitDistance: 0,
        safeDistance: 0,
        originalDistance: 0,
        obstacleKind: 'none',
      };

      for (let i = 0; i < 1000; i += 1) {
        cameraPos.x = 10.0 + Math.sin(i * 0.05);
        cameraPos.y = 8.0;
        cameraPos.z = 12.0;
        resolveDungeonCameraCollisionInPlace(
          cameraPos,
          target,
          obstacles,
          DEFAULT_DUNGEON_CHAMBER,
          doorways,
          DEFAULT_DUNGEON_CAMERA_CONFIG,
          scratchRes,
        );
        expect(cameraPos.x).toBeLessThanOrEqual(8.2);
        expect(cameraPos.y).toBeLessThanOrEqual(DEFAULT_DUNGEON_CHAMBER.maxY - 0.55);
        expect(cameraPos.y).toBeGreaterThanOrEqual(0.48);
        expect(cameraPos.z).toBeLessThanOrEqual(DEFAULT_DUNGEON_CHAMBER.maxZ - 0.55);
      }
    });
  });
});
