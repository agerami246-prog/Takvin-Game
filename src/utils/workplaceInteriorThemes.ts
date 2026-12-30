/**
 * @file workplaceInteriorThemes.ts
 * @description Unique per-workplace visual themes, Persian station names, bespoke tools,
 * live worker role titles, and crafted-product descriptions for all 11 Takvin profession workplaces.
 */

import type { WorkshopStationKey } from './takvinAi/types';

export interface WorkplaceInteriorTheme {
  readonly buildingKey: string;
  readonly titleFa: string;
  readonly workerRoleFa: string;
  readonly productLabelFa: string;
  readonly roomMoodFa: string;
  readonly borderAccentCls: string;
  readonly headerBgCls: string;
  readonly floorGradientCls: string;
  readonly badgeCls: string;
  readonly iconKey:
    | 'flame'
    | 'anvil'
    | 'coins'
    | 'waves'
    | 'pickaxe'
    | 'book'
    | 'hammer'
    | 'graduation'
    | 'compass'
    | 'heart'
    | 'palette';
  readonly stationsFa: Readonly<Record<WorkshopStationKey, string>>;
  readonly toolsByStationFa: Readonly<Record<WorkshopStationKey, string>>;
}

export const WORKPLACE_INTERIOR_THEMES: Readonly<Record<string, WorkplaceInteriorTheme>> =
  Object.freeze({
    bakery: Object.freeze({
      buildingKey: 'bakery',
      titleFa: 'نانوایی و تنور سنتی',
      workerRoleFa: 'نانوای استادکار',
      productLabelFa: 'نان گرم و آذوقه شهر',
      roomMoodFa: 'عطر نان تازه، گرمای تنور هیزمی و طاقچه گندم',
      borderAccentCls: 'border-amber-400/75',
      headerBgCls: 'bg-[#2a180d]',
      floorGradientCls: 'from-[#3a2110] via-[#26150b] to-[#170c06]',
      badgeCls: 'bg-amber-500/20 border-amber-400/60 text-amber-200',
      iconKey: 'flame',
      stationsFa: Object.freeze({
        raw_storage: 'انبار آرد و گندم',
        primary_hearth: 'تنور هیزمی داغ',
        craft_bench: 'میز خمیرگیری',
        finishing_basin: 'قفسه نان تازه',
        rest_stool: 'نیمکت استراحت',
      }),
      toolsByStationFa: Object.freeze({
        raw_storage: 'الک چوبی آرد',
        primary_hearth: 'پاروی نانوایی',
        craft_bench: 'وردنه و سینی خمیر',
        finishing_basin: 'دستکش پارچه‌ای گرم',
        rest_stool: 'استکان چای داغ',
      }),
    }),
    blacksmith: Object.freeze({
      buildingKey: 'blacksmith',
      titleFa: 'آهنگری و کوره‌ی فولاد',
      workerRoleFa: 'آهنگر چکش‌زن',
      productLabelFa: 'تیغه‌ها و ابزار آهنی',
      roomMoodFa: 'نور گداخته کوره، طنین سندان و حوض آب‌دهی',
      borderAccentCls: 'border-orange-500/75',
      headerBgCls: 'bg-[#24110e]',
      floorGradientCls: 'from-[#311612] via-[#1f1011] to-[#12090b]',
      badgeCls: 'bg-orange-500/20 border-orange-400/60 text-orange-200',
      iconKey: 'anvil',
      stationsFa: Object.freeze({
        raw_storage: 'انبار سنگ آهن',
        primary_hearth: 'کوره ذوب و دم',
        craft_bench: 'سندان سنگین',
        finishing_basin: 'حوض آب‌دهی فولاد',
        rest_stool: 'گوشه استراحت',
      }),
      toolsByStationFa: Object.freeze({
        raw_storage: 'انبر بلند کوره',
        primary_hearth: 'دمنده چرمی',
        craft_bench: 'پتک فولادی',
        finishing_basin: 'سنگ تیزکن تیغه',
        rest_stool: 'مشک آب خنک',
      }),
    }),
    market: Object.freeze({
      buildingKey: 'market',
      titleFa: 'بازارچه و حجره تجارت',
      workerRoleFa: 'حجره‌دار کاروان',
      productLabelFa: 'کالاهای بازرگانی و طلا',
      roomMoodFa: 'ترازوهای برنجی، پارچه‌های ابریشمی و دفتر حساب',
      borderAccentCls: 'border-emerald-400/75',
      headerBgCls: 'bg-[#0e231c]',
      floorGradientCls: 'from-[#133128] via-[#0d201a] to-[#081310]',
      badgeCls: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200',
      iconKey: 'coins',
      stationsFa: Object.freeze({
        raw_storage: 'انبار عدل کالا',
        primary_hearth: 'ترازوی برنجی',
        craft_bench: 'میز معامله و سکه',
        finishing_basin: 'پیشخوان نمایش',
        rest_stool: 'سکو و سماور',
      }),
      toolsByStationFa: Object.freeze({
        raw_storage: 'قلاب باربری',
        primary_hearth: 'وزنه‌های دقیق',
        craft_bench: 'چرتکه و دفتر حساب',
        finishing_basin: 'مهر مومی تجارت',
        rest_stool: 'فنجان چای',
      }),
    }),
    fishing_dock: Object.freeze({
      buildingKey: 'fishing_dock',
      titleFa: 'اسکله و بارانداز صیادان',
      workerRoleFa: 'ناخدای اسکله',
      productLabelFa: 'صید دریایی و تدارکات آبی',
      roomMoodFa: 'بوی دریا، طناب‌های کنفی و سبدهای صید تازه',
      borderAccentCls: 'border-cyan-400/75',
      headerBgCls: 'bg-[#0a1f2b]',
      floorGradientCls: 'from-[#0e2e40] via-[#091e2a] to-[#06121a]',
      badgeCls: 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200',
      iconKey: 'waves',
      stationsFa: Object.freeze({
        raw_storage: 'جعبه تور و قلاب',
        primary_hearth: 'حوضچه شستشو',
        craft_bench: 'میز پاک‌سازی صید',
        finishing_basin: 'سبد نمک‌سود',
        rest_stool: 'سکوی چوبی اسکله',
      }),
      toolsByStationFa: Object.freeze({
        raw_storage: 'سوزن بافت تور',
        primary_hearth: 'سبد حصیری آبکش',
        craft_bench: 'چاقوی صیادی',
        finishing_basin: 'کوزه نمک دریا',
        rest_stool: 'فانوس دریایی',
      }),
    }),
    mine_shaft: Object.freeze({
      buildingKey: 'mine_shaft',
      titleFa: 'معدن و دهلیز کانی‌ها',
      workerRoleFa: 'معدن‌کار خبره',
      productLabelFa: 'سنگ معدن و کانی کمیاب',
      roomMoodFa: 'نور چراغ ایمنی، ریل واگن و رگه‌های معدنی',
      borderAccentCls: 'border-slate-400/75',
      headerBgCls: 'bg-[#1a1d24]',
      floorGradientCls: 'from-[#282d38] via-[#1a1d24] to-[#101218]',
      badgeCls: 'bg-slate-500/25 border-slate-300/60 text-slate-100',
      iconKey: 'pickaxe',
      stationsFa: Object.freeze({
        raw_storage: 'دپوی سنگ خام',
        primary_hearth: 'غربال کانی',
        craft_bench: 'میز خردایش',
        finishing_basin: 'واگن بارگیری',
        rest_stool: 'طاقچه فانوس',
      }),
      toolsByStationFa: Object.freeze({
        raw_storage: 'کلنگ معدن‌کاری',
        primary_hearth: 'الک فلزی سنگ',
        craft_bench: 'چکش زمین‌شناسی',
        finishing_basin: 'بیل بارگیری',
        rest_stool: 'چراغ پیشانی',
      }),
    }),
    school: Object.freeze({
      buildingKey: 'school',
      titleFa: 'مکتب‌خانه و دبستان شهر',
      workerRoleFa: 'آموزگار مکتب',
      productLabelFa: 'دانش پایه و آموزش نسل جدید',
      roomMoodFa: 'تخته‌سیاه گچی، لوح‌های چوبی و قفسه کتاب',
      borderAccentCls: 'border-sky-400/75',
      headerBgCls: 'bg-[#0f1d33]',
      floorGradientCls: 'from-[#162a48] via-[#0e1c30] to-[#08101c]',
      badgeCls: 'bg-sky-500/20 border-sky-400/60 text-sky-200',
      iconKey: 'book',
      stationsFa: Object.freeze({
        raw_storage: 'قفسه کتاب‌ها',
        primary_hearth: 'میز خط و قلم',
        craft_bench: 'تخته آموزش',
        finishing_basin: 'ارزیابی لوح‌ها',
        rest_stool: 'کرسی مطالعه',
      }),
      toolsByStationFa: Object.freeze({
        raw_storage: 'دفترچه جلدچرم',
        primary_hearth: 'قلم نی و دوات',
        craft_bench: 'گچ سفید',
        finishing_basin: 'مهر تشویق',
        rest_stool: 'چراغ مطالعه',
      }),
    }),
    craftsman_workshop: Object.freeze({
      buildingKey: 'craftsman_workshop',
      titleFa: 'کارگاه صنعتگری و ظریف‌کاری',
      workerRoleFa: 'صنعتگر ماهر',
      productLabelFa: 'ابزار دقیق و مصنوعات شهری',
      roomMoodFa: 'بوی چوب تراشیده، گیره نجاری و قفسه قالب‌ها',
      borderAccentCls: 'border-yellow-400/75',
      headerBgCls: 'bg-[#241c0d]',
      floorGradientCls: 'from-[#332712] via-[#211a0c] to-[#130f07]',
      badgeCls: 'bg-yellow-500/20 border-yellow-400/60 text-yellow-200',
      iconKey: 'hammer',
      stationsFa: Object.freeze({
        raw_storage: 'انبار چوب و فلز',
        primary_hearth: 'میز تراش و رنده',
        craft_bench: 'گیره مونتاژ',
        finishing_basin: 'میز جلا و روغن',
        rest_stool: 'چهارپایه کارگاه',
      }),
      toolsByStationFa: Object.freeze({
        raw_storage: 'خط‌کش و گونیا',
        primary_hearth: 'رنده چوب',
        craft_bench: 'اسکنه و چکش چوبی',
        finishing_basin: 'برس روغن جلا',
        rest_stool: 'فنجان دم‌نوش',
      }),
    }),
    university: Object.freeze({
      buildingKey: 'university',
      titleFa: 'دانشگاه و رصدخانه علمی',
      workerRoleFa: 'استاد پژوهشکده',
      productLabelFa: 'پژوهش‌های پیشرفته و حکمت',
      roomMoodFa: 'طومارهای نجومی، اسطرلاب برنجی و گنبد مطالعه',
      borderAccentCls: 'border-indigo-400/75',
      headerBgCls: 'bg-[#141433]',
      floorGradientCls: 'from-[#1e1d49] via-[#131231] to-[#0b0a1c]',
      badgeCls: 'bg-indigo-500/20 border-indigo-400/60 text-indigo-200',
      iconKey: 'graduation',
      stationsFa: Object.freeze({
        raw_storage: 'بایگانی طومارها',
        primary_hearth: 'اسطرلاب و رصد',
        craft_bench: 'میز فرمول و نقش',
        finishing_basin: 'ثبت پژوهشنامه',
        rest_stool: 'تالار گفتگو',
      }),
      toolsByStationFa: Object.freeze({
        raw_storage: 'ذره بین برنجی',
        primary_hearth: 'اسطرلاب نجومی',
        craft_bench: 'پرگار طلایی',
        finishing_basin: 'قلم خوشنویسی',
        rest_stool: 'فنجان قهوه',
      }),
    }),
    hunter_guild: Object.freeze({
      buildingKey: 'hunter_guild',
      titleFa: 'انجمن شکار و ردیابی',
      workerRoleFa: 'راهنمای انجمن شکار',
      productLabelFa: 'توان رزمی و نشان‌های شکار',
      roomMoodFa: 'نقشه مناطق وحشی، تیردان چرمی و طناب کوهستان',
      borderAccentCls: 'border-rose-400/75',
      headerBgCls: 'bg-[#251118]',
      floorGradientCls: 'from-[#361722] via-[#220e16] to-[#13080d]',
      badgeCls: 'bg-rose-500/20 border-rose-400/60 text-rose-200',
      iconKey: 'compass',
      stationsFa: Object.freeze({
        raw_storage: 'انبار تیر و چرم',
        primary_hearth: 'میز نقشه شکار',
        craft_bench: 'میز مهار ابزار',
        finishing_basin: 'تابلوی نشان‌ها',
        rest_stool: 'آتشدان اردو',
      }),
      toolsByStationFa: Object.freeze({
        raw_storage: 'کمان و تیردان',
        primary_hearth: 'قطب‌نمای میدانی',
        craft_bench: 'طناب و قلاب',
        finishing_basin: 'دفتر ثبت شکار',
        rest_stool: 'کتری صحرایی',
      }),
    }),
    healing_house: Object.freeze({
      buildingKey: 'healing_house',
      titleFa: 'درمانگاه و دارالشفای حکیم',
      workerRoleFa: 'حکیم درمانگاه',
      productLabelFa: 'مرهم گیاهی و تندرستی مردم',
      roomMoodFa: 'عطر گیاهان دارویی، هاون سنگی و شیشه‌های عرقیات',
      borderAccentCls: 'border-teal-400/75',
      headerBgCls: 'bg-[#0c2322]',
      floorGradientCls: 'from-[#123331] via-[#0b2120] to-[#061312]',
      badgeCls: 'bg-teal-500/20 border-teal-400/60 text-teal-200',
      iconKey: 'heart',
      stationsFa: Object.freeze({
        raw_storage: 'قفسه گیاهان دارویی',
        primary_hearth: 'انبیق عصاره‌گیری',
        craft_bench: 'هاون و ترکیب مرهم',
        finishing_basin: 'قفسه شیشه‌های دارو',
        rest_stool: 'تخت آرامش',
      }),
      toolsByStationFa: Object.freeze({
        raw_storage: 'ترازوی گیاهی',
        primary_hearth: 'لوله مسی انبیق',
        craft_bench: 'هاون مرمری',
        finishing_basin: 'قطره‌چکان شیشه‌ای',
        rest_stool: 'دم‌نوش آرام‌بخش',
      }),
    }),
    arts_pavilion: Object.freeze({
      buildingKey: 'arts_pavilion',
      titleFa: 'تالار هنر و نگارگری',
      workerRoleFa: 'هنرمند نگارگر',
      productLabelFa: 'آثار هنری، موسیقی و نشاط شهر',
      roomMoodFa: 'پالت رنگدانه لاجوردی، دار قالی و آوای ساز',
      borderAccentCls: 'border-fuchsia-400/75',
      headerBgCls: 'bg-[#22112a]',
      floorGradientCls: 'from-[#321740] via-[#1f0f29] to-[#110817]',
      badgeCls: 'bg-fuchsia-500/20 border-fuchsia-400/60 text-fuchsia-200',
      iconKey: 'palette',
      stationsFa: Object.freeze({
        raw_storage: 'گنجینه رنگدانه‌ها',
        primary_hearth: 'دار قالی و بوم',
        craft_bench: 'میز نگارگری',
        finishing_basin: 'تریبون نمایش اثر',
        rest_stool: 'گوشه ساز و نوا',
      }),
      toolsByStationFa: Object.freeze({
        raw_storage: 'هاون رنگ لاجورد',
        primary_hearth: 'دف و شانه بافت',
        craft_bench: 'قلم‌موی ظریف',
        finishing_basin: 'قاب زرکوب',
        rest_stool: 'ساز سنتی',
      }),
    }),
  });

export function getWorkplaceInteriorTheme(
  buildingKind: string | null | undefined,
): WorkplaceInteriorTheme | null {
  if (!buildingKind || typeof buildingKind !== 'string') return null;
  const key = buildingKind.trim().toLowerCase();
  return WORKPLACE_INTERIOR_THEMES[key] ?? null;
}
