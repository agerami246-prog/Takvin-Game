import { describe, expect, it } from 'vitest';
import {
  createLiterarySealPayload,
  DEFAULT_SEAL_DURATION_MS,
  formatCoupletSingleLine,
  getCoupletsForTrigger,
  IRANSHAHR_LITERARY_COUPLETS,
  isIranShahrPlanetActive,
  LiterarySealTrigger,
  pushRecentSealCoupletId,
  REDUCED_MOTION_SEAL_DURATION_MS,
  selectLiterarySealCouplet,
} from '../iranShahrLiterarySealEngine';

describe('iranShahrLiterarySealEngine', () => {
  it('شامل ابیات اصیل و معتبر از فردوسی، سعدی و مولانا است', () => {
    expect(IRANSHAHR_LITERARY_COUPLETS.length).toBeGreaterThanOrEqual(12);

    const poets = new Set(IRANSHAHR_LITERARY_COUPLETS.map((c) => c.poet));
    expect(poets.has('فردوسی')).toBe(true);
    expect(poets.has('سعدی')).toBe(true);
    expect(poets.has('مولانا')).toBe(true);

    for (const couplet of IRANSHAHR_LITERARY_COUPLETS) {
      expect(couplet.id.trim().length).toBeGreaterThan(0);
      expect(couplet.work.trim().length).toBeGreaterThan(0);
      expect(couplet.misra1.trim().length).toBeGreaterThan(5);
      expect(couplet.misra2.trim().length).toBeGreaterThan(5);
      expect(couplet.triggers.length).toBeGreaterThan(0);
    }
  });

  it('برای هر نوع رویداد کلیدی ابیات متناسب برمی‌گرداند و مرجع از پیش تخصیص‌یافته دارد', () => {
    const triggers: LiterarySealTrigger[] = [
      'victory',
      'milestone_build',
      'major_decision',
      'discovery',
      'haft_khan',
    ];

    for (const trigger of triggers) {
      const listA = getCoupletsForTrigger(trigger);
      const listB = getCoupletsForTrigger(trigger);
      expect(listA.length).toBeGreaterThan(0);
      expect(listA).toBe(listB);
      expect(listA.every((c) => c.triggers.includes(trigger))).toBe(true);
    }
  });

  it('انتخاب قطعی بیت با seedIndex و جلوگیری از تکرار پشت‌سرهم را انجام می‌دهد', () => {
    const first = selectLiterarySealCouplet('victory', [], 0);
    const second = selectLiterarySealCouplet('victory', [first.id], 0);

    expect(second.id).not.toBe(first.id);

    // بررسی پایداری ورودی‌های منفی و غیرعادی
    const negativeSeed = selectLiterarySealCouplet('discovery', [], -3);
    const nanSeed = selectLiterarySealCouplet('discovery', [], Number.NaN);
    expect(negativeSeed.id).toBeTruthy();
    expect(nanSeed.id).toBeTruthy();
  });

  it('در صورت تکراری بودن تمام ابیات یک دسته بدون خطا بازگشت ایمن دارد', () => {
    const discoveryCouplets = getCoupletsForTrigger('discovery');
    const allIds = discoveryCouplets.map((c) => c.id);

    const fallback = selectLiterarySealCouplet('discovery', allIds, 1);
    expect(discoveryCouplets.some((c) => c.id === fallback.id)).toBe(true);
  });

  it('بسته امضای ادبی را با رعایت prefersReducedMotion و برچسب سفارشی می‌سازد', () => {
    const normalPayload = createLiterarySealPayload({
      trigger: 'milestone_build',
      contextLabel: 'بنای تخت جمشید برپا شد',
      seedIndex: 1,
      prefersReducedMotion: false,
    });

    expect(normalPayload.durationMs).toBe(DEFAULT_SEAL_DURATION_MS);
    expect(normalPayload.reducedMotion).toBe(false);
    expect(normalPayload.contextLabel).toBe('بنای تخت جمشید برپا شد');

    const reducedPayload = createLiterarySealPayload({
      trigger: 'haft_khan',
      contextLabel: '   ',
      seedIndex: 0,
      prefersReducedMotion: true,
    });

    expect(reducedPayload.durationMs).toBe(REDUCED_MOTION_SEAL_DURATION_MS);
    expect(reducedPayload.reducedMotion).toBe(true);
    expect(reducedPayload.contextLabel).toBe('مهر هفت‌خوان');
  });

  it('قالب تک‌خطی بیت را با جداکننده استاندارد فارسی تولید می‌کند', () => {
    const couplet = IRANSHAHR_LITERARY_COUPLETS[0];
    expect(formatCoupletSingleLine(couplet)).toBe(
      `${couplet.misra1} / ${couplet.misra2}`,
    );
  });

  it('تشخیص فعال بودن سیاره ایران‌شهر را به‌صورت دقیق و ایمن انجام می‌دهد', () => {
    expect(isIranShahrPlanetActive({ seedId: 'seed_23', name: 'تکوین' })).toBe(true);
    expect(isIranShahrPlanetActive({ seedId: 'iran_shahr' })).toBe(true);
    expect(isIranShahrPlanetActive({ id: 'iran_shahr', seedId: 'seed_1' })).toBe(true);
    expect(isIranShahrPlanetActive({ seedId: 'seed_5', name: 'سیاره ایران‌شهر' })).toBe(true);

    expect(isIranShahrPlanetActive({ seedId: 'seed_1', name: 'آسمان بی‌کران' })).toBe(false);
    expect(isIranShahrPlanetActive(null)).toBe(false);
    expect(isIranShahrPlanetActive(undefined)).toBe(false);
  });

  it('تاریخچه ابیات اخیر را بدون تکرار و با سقف ایمن مدیریت می‌کند', () => {
    let history: readonly string[] = [];
    history = pushRecentSealCoupletId(history, 'a', 3);
    history = pushRecentSealCoupletId(history, 'b', 3);
    history = pushRecentSealCoupletId(history, 'c', 3);
    history = pushRecentSealCoupletId(history, 'b', 3);
    expect(history).toEqual(['a', 'c', 'b']);

    history = pushRecentSealCoupletId(history, 'd', 3);
    expect(history).toEqual(['c', 'b', 'd']);

    const safeInvalidMax = pushRecentSealCoupletId(history, 'e', Number.NaN);
    expect(safeInvalidMax).toEqual(['c', 'b', 'd', 'e']);
  });
});
