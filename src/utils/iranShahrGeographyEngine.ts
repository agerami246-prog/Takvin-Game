/**
 * @file iranShahrGeographyEngine.ts
 * @description Pure deterministic engine for Iran-Shahr Main Planet Visual Geography (Roadmap 3, Phase 3).
 * Defines Alborz snowy peak (North), Central Plateau (Ready for development), Main River,
 * Rocky Margins, Turquoise Halo, and monument placement zones.
 * Fully offline-first, zero-allocation helpers, and schemaVersion: 2 compatible.
 */

export interface IranShahrZone {
  id: string;
  nameFa: string;
  type: 'snow_peak' | 'central_plateau' | 'main_river' | 'rocky_margin' | 'turquoise_halo' | 'monument_slot';
  coordinates: { x: number; y: number; z: number };
  elevation: number;
  fertility: number;
  descriptionFa: string;
}

export interface IranShahrGeographyConfig {
  planetId: string;
  titleFa: string;
  northPeakName: string;
  plateauName: string;
  riverName: string;
  marginName: string;
  zones: IranShahrZone[];
}

export function getIranShahrGeographyConfig(): IranShahrGeographyConfig {
  return {
    planetId: 'iran_shahr',
    titleFa: 'جغرافیای چشمی سیاره ایران‌شهر',
    northPeakName: 'قله برفی البرز (شمال)',
    plateauName: 'فلات مرکزی آماده آبادانی',
    riverName: 'رودخانه اصلی و زاینده‌رود باستانی',
    marginName: 'حاشیه صخره‌ای و دژهای مرزی',
    zones: [
      {
        id: 'zone_alborz_peak',
        nameFa: 'قله برفی البرز و دماوند',
        type: 'snow_peak',
        coordinates: { x: 0, y: 12.5, z: -15 },
        elevation: 1.0,
        fertility: 0.1,
        descriptionFa: 'قله سر به فلک کشیده برفی در شمال سیاره با هاله سیمرغ و منابع برف و یخ طبیعی.'
      },
      {
        id: 'zone_central_plateau',
        nameFa: 'فلات مرکزی ایران‌شهر',
        type: 'central_plateau',
        coordinates: { x: 0, y: 2.0, z: 0 },
        elevation: 0.35,
        fertility: 0.85,
        descriptionFa: 'فلات سرسبز و آماده آبادانی برای استقرار ۲۰ بنای تاریخی، باغ ایرانی و بازار.'
      },
      {
        id: 'zone_main_river',
        nameFa: 'رودخانه حیات و سازه‌های آبی',
        type: 'main_river',
        coordinates: { x: -4.5, y: 1.0, z: 2.0 },
        elevation: 0.15,
        fertility: 0.95,
        descriptionFa: 'رشته رودخانه اصلی جاری از شمال به جنوب با قابلیت احداث آبشارهای شوشتر و پل خواجو.'
      },
      {
        id: 'zone_rocky_margin',
        nameFa: 'حاشیه صخره‌ای و ارگ‌های دفاعی',
        type: 'rocky_margin',
        coordinates: { x: 14.0, y: 4.5, z: 12.0 },
        elevation: 0.70,
        fertility: 0.30,
        descriptionFa: 'کوه‌ها و صخره‌های مرزی مستحکم مناسب برای استقرار ارگ بم و دژ الموت.'
      },
      {
        id: 'zone_turquoise_halo',
        nameFa: 'هاله فیروزه‌ای و بقاع متبرکه',
        type: 'turquoise_halo',
        coordinates: { x: 0, y: 6.0, z: 16.0 },
        elevation: 0.50,
        fertility: 0.60,
        descriptionFa: 'حلقه نورانی فیروزه‌ای پیرامون دشت مرکزی با بازتاب تمدنی و آرامش بخشی.'
      },
      {
        id: 'zone_slot_1',
        nameFa: 'جایگاه باستانی شماره ۱ (پاسارگاد / تخت جمشید)',
        type: 'monument_slot',
        coordinates: { x: -3.0, y: 2.2, z: -2.0 },
        elevation: 0.40,
        fertility: 0.80,
        descriptionFa: 'پلاتفرم آماده برای جانمایی پاسارگاد یا تخت جمشید.'
      },
      {
        id: 'zone_slot_2',
        nameFa: 'جایگاه باستانی شماره ۲ (رصدخانه مراغه / جندی‌شاپور)',
        type: 'monument_slot',
        coordinates: { x: 4.5, y: 2.5, z: -3.5 },
        elevation: 0.45,
        fertility: 0.75,
        descriptionFa: 'پلاتفرم آماده برای جانمایی رصدخانه مراغه یا دانشگاه جندی‌شاپور.'
      }
    ]
  };
}

export function computeIranShahrElevation(x: number, z: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(z)) {
    return 0.35;
  }
  const distFromNorth = Math.sqrt(x * x + (z + 15) * (z + 15));
  if (distFromNorth < 6) {
    return Math.max(0.2, 1.0 - distFromNorth * 0.12);
  }
  const distFromCenter = Math.sqrt(x * x + z * z);
  const baseWave = Math.sin(distFromCenter * 0.5) * 0.15;
  return Math.max(0.1, Math.min(0.9, 0.35 + baseWave));
}
