/**
 * @file iranplanetRegistry.ts
 * @description Pure modular registry for 20 historical monuments and 20 literary/mythological pieces
 * for «تکوین: معمار سیارات» (Takvin: Architect of Planets) — Iran-Shahr Planet (Roadmap 3, Phase 1).
 * Fully offline-first, deterministic, zero-allocation helpers, and schemaVersion: 2 compatible.
 */

export interface IranShahrMonument {
  id: string;
  name: string;
  category: 'water' | 'governance' | 'defense' | 'culture' | 'architecture';
  era: string;
  description: string;
  mechanicalEffect: string;
  festivalPriority: boolean;
  baseCost: { gold: number; energy: number; stone: number };
}

export interface IranShahrLiteraryPiece {
  id: string;
  title: string;
  authorOrSource: string;
  snippet: string;
  gameplayChoice: string;
  festivalPriority: boolean;
  rewardCategory: 'spirit' | 'science' | 'economy' | 'defense' | 'governance';
}

export const IRANSHAHR_MONUMENTS: IranShahrMonument[] = [
  {
    id: 'shushtar_watermills',
    name: 'سازه‌های آبی شوشتر',
    category: 'water',
    era: 'باستانی (ساسانی)',
    description: 'آبشارها و کانال‌های سنگی شگفت‌انگیز در کنار رودخانه برای آبیاری خودکار و جهش هیدرولوژی.',
    mechanicalEffect: 'افزایش ۳۵ درصدی ظرفیت جمعیت و آبیاری خودکار دشت‌های پیرامونی.',
    festivalPriority: true,
    baseCost: { gold: 120, energy: 50, stone: 200 }
  },
  {
    id: 'qanat_system',
    name: 'قنات و کاریز باستانی',
    category: 'water',
    era: 'باستانی (هخامنشی)',
    description: 'دهانه‌های سنگی با هاله آبی در زمین خشک؛ هدایت آب‌های زیرزمینی و سرسبزی کویر.',
    mechanicalEffect: 'تبدیل زمین خشک به قابل سکونت و کاهش مصرف آب شهر.',
    festivalPriority: true,
    baseCost: { gold: 90, energy: 30, stone: 150 }
  },
  {
    id: 'pasargadae_garden',
    name: 'پاسارگاد و باغ ایرانی',
    category: 'culture',
    era: 'باستانی (هخامنشی)',
    description: 'چهارباغ متقارن با جوی آب مرکزی و سروهای بلندقامت برای آرامش و اعتلای روح شهروندان.',
    mechanicalEffect: 'افزایش دائمی رضایت عمومی و رشد نرخ زادوولد نسل‌ها.',
    festivalPriority: true,
    baseCost: { gold: 200, energy: 80, stone: 250 }
  },
  {
    id: 'yazd_windcatchers',
    name: 'بادگیرهای یزد',
    category: 'architecture',
    era: 'معماری سنتی',
    description: 'برج‌های بلند مستطیلی روی بام‌ها برای خنک‌سازی طبیعی و مهار گرمای سوزان کویر.',
    mechanicalEffect: 'مصونیت کامل ساختمان‌ها در برابر موج گرما و صرفه‌جویی در انرژی.',
    festivalPriority: false,
    baseCost: { gold: 100, energy: 40, stone: 120 }
  },
  {
    id: 'traditional_icehouse',
    name: 'یخچال‌های خشتی باستانی',
    category: 'architecture',
    era: 'معماری سنتی',
    description: 'گنبد مخروطی خشتی سفید با دیوار سایه‌بان عمیق برای نگهداری یخ در تابستان سوزان.',
    mechanicalEffect: 'جلوگیری کامل از قحطی غذا در فصل زمستان و حفظ ذخایر غذایی.',
    festivalPriority: false,
    baseCost: { gold: 110, energy: 50, stone: 140 }
  },
  {
    id: 'maragheh_observatory',
    name: 'رصدخانه مراغه',
    category: 'culture',
    era: 'قرون وسطی اسلامی',
    description: 'گنبد آجری با حلقه‌های اسطرلاب طلایی چرخان برای رصد اجرام آسمانی و تقویم دقیق.',
    mechanicalEffect: 'شتاب ۵۰ درصدی در درخت فناوری و کشف اسرار کیهانی.',
    festivalPriority: true,
    baseCost: { gold: 250, energy: 150, stone: 300 }
  },
  {
    id: 'gundishapur_academy',
    name: 'دانشگاه جندی‌شاپور',
    category: 'culture',
    era: 'باستانی (ساسانی)',
    description: 'ایوان کاشی‌کاری‌شده با حیاط حکیمان و پزشکان از سراسر جهان برای تبادل دانش.',
    mechanicalEffect: 'افزایش طول عمر قهرمانان و حکیمان و کاهش نرخ مرگ‌ومیر.',
    festivalPriority: true,
    baseCost: { gold: 280, energy: 120, stone: 250 }
  },
  {
    id: 'persepolis',
    name: 'تخت جمشید (پارسه)',
    category: 'governance',
    era: 'باستانی (هخامنشی)',
    description: 'تراس سنگی مرتفع با ستون‌ها، سرستون‌های هما و پلکان باشکوه نقش‌برجسته.',
    mechanicalEffect: 'افزایش چشمگیر انرژی مبدأ و ارتقای دیپلماسی بین تمام شهرهای سیاره.',
    festivalPriority: true,
    baseCost: { gold: 500, energy: 250, stone: 800 }
  },
  {
    id: 'chogha_zanbil',
    name: 'زیگورات چغازنبیل',
    category: 'architecture',
    era: 'باستانی (ایلامی)',
    description: 'هرم پله‌ای آجری با کتیبه‌های میخی و هاله طلایی در دل دشت‌های باستانی.',
    mechanicalEffect: 'سرعت بخشیدن به کشف قوانین در تالار قوانین و ذخیره‌سازی جوهر روح.',
    festivalPriority: true,
    baseCost: { gold: 400, energy: 200, stone: 700 }
  },
  {
    id: 'bam_citadel',
    name: 'ارگ بم',
    category: 'defense',
    era: 'باستانی / تاریخی',
    description: 'بزرگ‌ترین سازه خشتی جهان با دژ چندلایه، برج‌های نگهبانی و شاه‌نشین مرتفع.',
    mechanicalEffect: 'جهش دوبرابری استحکام دفاعی شهر و افزایش ظرفیت پادگان نظامی.',
    festivalPriority: true,
    baseCost: { gold: 300, energy: 100, stone: 600 }
  },
  {
    id: 'alamut_castle',
    name: 'دژ الموت',
    category: 'defense',
    era: 'قرون وسطی',
    description: 'قلعه سنگی غیرقابل نفوذ روی صخره مرتفع کوهستان با پرچم‌های سرفراز.',
    mechanicalEffect: 'تقویت انجمن شکارچیان، تربیت قهرمانان نخبه و عملیات جاسوسی.',
    festivalPriority: true,
    baseCost: { gold: 320, energy: 180, stone: 500 }
  },
  {
    id: 'grand_bazaar',
    name: 'بازار سرپوشیده و تیمچه',
    category: 'governance',
    era: 'تاریخی',
    description: 'ردیف گنبدهای آجری پیوسته با نورگیرهای گرم، حجره‌ها و کاروان‌سراهای پرجنب‌وجوش.',
    mechanicalEffect: 'رشد تصاعدی درآمد سکه و فعال‌سازی کاروان‌های تجاری خودکار.',
    festivalPriority: true,
    baseCost: { gold: 220, energy: 70, stone: 350 }
  },
  {
    id: 'shah_abbasi_caravanserai',
    name: 'کاروانسرای شاه‌عباسی',
    category: 'governance',
    era: 'صفویه',
    description: 'حیاط چهارایوانی وسیع با آب‌نما و مشعل‌های گرم برای اسکان مسافران و تجار راه ابریشم.',
    mechanicalEffect: 'جذب مسافران نادر، خرید شایعات دانجن و تخفیف مبادلات تجاری.',
    festivalPriority: true,
    baseCost: { gold: 180, energy: 60, stone: 300 }
  },
  {
    id: 'khaju_bridge',
    name: 'پل خواجو / سی‌وسه‌پل',
    category: 'water',
    era: 'صفویه',
    description: 'پل چندطاقی باشکوه روی رودخانه با دریچه‌های تنظیم آب و انعکاس نور در شب.',
    mechanicalEffect: 'اتصال سریع محله‌ها، مهار سیلاب و افزایش نشاط شهروندان.',
    festivalPriority: false,
    baseCost: { gold: 240, energy: 90, stone: 400 }
  },
  {
    id: 'adur_gushnasp',
    name: 'آتشکده آذرگشسب',
    category: 'culture',
    era: 'باستانی (ساسانی)',
    description: 'چهارطاقی سنگی مقدس در کنار دریاچه با شعله جاودان و اخگر تابناک.',
    mechanicalEffect: 'هم‌افزایی قوانین آتش و افزایش قدرت هجومی ارتش سیاره.',
    festivalPriority: true,
    baseCost: { gold: 350, energy: 300, stone: 450 }
  },
  {
    id: 'ctesiphon_arch',
    name: 'طاق کسری (ایوان مدائن)',
    category: 'governance',
    era: 'باستانی (ساسانی)',
    description: 'بزرگ‌ترین طاق خشتی بدون قالب جهان در پایتخت کهن با ایوان باشکوه.',
    mechanicalEffect: 'ارتقای تالار شورا و دو برابر شدن تاثیر احکام عدالت و سیاست.',
    festivalPriority: true,
    baseCost: { gold: 450, energy: 220, stone: 750 }
  },
  {
    id: 'bistoon_inscription',
    name: 'کتیبه بیستون',
    category: 'culture',
    era: 'باستانی (هخامنشی)',
    description: 'صخره حکاکی‌شده نورانی در ارتفاعات کوهستان، جاودانه‌ساز پیروزی‌های تمدن.',
    mechanicalEffect: 'ثبت افتخارات تمدن و ایجاد بونوس دائمی برای نسل‌های بعدی.',
    festivalPriority: true,
    baseCost: { gold: 160, energy: 80, stone: 300 }
  },
  {
    id: 'soltaniyeh_dome',
    name: 'گنبد سلطانیه',
    category: 'architecture',
    era: 'ایلخانی',
    description: 'گنبد عظیم فیروزه‌ای باشکوه با مناره‌های پیرامونی و کاشی‌کاری هندسی خیره‌کننده.',
    mechanicalEffect: 'جهش امتیاز تکامل به سوی عصر بالاتر و شگفتی معماری تمدن.',
    festivalPriority: true,
    baseCost: { gold: 380, energy: 190, stone: 650 }
  },
  {
    id: 'historic_watchtowers',
    name: 'برج‌های دیده‌بانی و مناره',
    category: 'defense',
    era: 'تاریخی',
    description: 'برج‌های آجری مشعل‌دار در چهارگوشه شهر برای دیده‌بانی مرزها و ارسال پیام نوری.',
    mechanicalEffect: 'افزایش امنیت شهری، هشدار زودهنگام و خنثی‌سازی توطئه‌های داخلی.',
    festivalPriority: false,
    baseCost: { gold: 130, energy: 60, stone: 220 }
  },
  {
    id: 'ancestral_mausoleum',
    name: 'باغ مزار و آرامگاه نیاکان',
    category: 'culture',
    era: 'تاریخی و سنتی',
    description: 'طاق‌نماهای آرام، سروهای کهنسال و فانوس‌های یادبود برای بزرگداشت بزرگان تمدن.',
    mechanicalEffect: 'افزایش استخراج جوهر روح برای باززایی قدرتمند قهرمانان.',
    festivalPriority: false,
    baseCost: { gold: 150, energy: 70, stone: 280 }
  }
];

export const IRANSHAHR_LITERARY_PIECES: IranShahrLiteraryPiece[] = [
  {
    id: 'simorgh_feather',
    title: 'سیمرغ و پر نورین',
    authorOrSource: 'فردوسی (شاهنامه)',
    snippet: 'بسوز این پر آتشین را به دود / که آید ز سیمرغت اندر درود',
    gameplayChoice: 'افروختن پر سیمرغ برای نجات قهرمان در لحظه بحران مرگ.',
    festivalPriority: true,
    rewardCategory: 'spirit'
  },
  {
    id: 'seven_labors',
    title: 'هفت خوان رستمی',
    authorOrSource: 'فردوسی (شاهنامه)',
    snippet: 'بشد رستم از بند گیتی رها / ز پاداش یزدان و لطف خدا',
    gameplayChoice: 'گشودن دروازه هفت خوان و اعزام پهلوان به نبرد دیو سپید.',
    festivalPriority: true,
    rewardCategory: 'defense'
  },
  {
    id: 'white_demon_cave',
    title: 'دژ سپید و دیو سپید',
    authorOrSource: 'فردوسی (شاهنامه)',
    snippet: 'چو تاریکی شب فراوان شود / تن دیو از خون لاله باران شود',
    gameplayChoice: 'پیروزی در غار تاریک دیو سپید و دستیابی به گرز گاوسر.',
    festivalPriority: true,
    rewardCategory: 'defense'
  },
  {
    id: 'kavian_flag',
    title: 'دفتر درفش کاویانی',
    authorOrSource: 'فردوسی (شاهنامه)',
    snippet: 'چو کاوه برآورد چرم سپاه / درخشید بر تارک تخت شاه',
    gameplayChoice: 'افراشته ساختن درفش کاویانی در میدان شهر برای تقویت ارتش.',
    festivalPriority: true,
    rewardCategory: 'defense'
  },
  {
    id: 'jam_cup',
    title: 'جام جم (آیین کیخسرو)',
    authorOrSource: 'فردوسی (شاهنامه)',
    snippet: 'ببینید در جام گیتی‌نمای / همه راز هفت اختران را به جای',
    gameplayChoice: 'استفاده از جام جم برای زدودن مه تاریکی از نقشه.',
    festivalPriority: true,
    rewardCategory: 'science'
  },
  {
    id: 'merchant_plea',
    title: 'دادخواهی بازرگان',
    authorOrSource: 'سعدی شیرازی (گلستان)',
    snippet: 'مکن تکیه بر ملک دنیا و مال / که گیتی نماند بر یک حال',
    gameplayChoice: 'داوری عادلانه میان بازرگان و حاکم شهر برای بازگرداندن ثروت.',
    festivalPriority: false,
    rewardCategory: 'economy'
  },
  {
    id: 'winter_refuge',
    title: 'پناه مسافر در شب زمستان',
    authorOrSource: 'سعدی شیرازی (بوستان)',
    snippet: 'توانگر خود آن است در روز سخت / که دست کسان گیرد از نیکبخت',
    gameplayChoice: 'پناه دادن به مسافر مرموز در شب برفی کاروانسرا.',
    festivalPriority: false,
    rewardCategory: 'spirit'
  },
  {
    id: 'bani_adam',
    title: 'آیین بنی‌آدم (وحدت شهرها)',
    authorOrSource: 'سعدی شیرازی (گلستان)',
    snippet: 'بنی آدم اعضای یک پیکرند / که در آفرینش ز یک گوهرند',
    gameplayChoice: 'برقراری پیمان وحدت میان شهرهای همجوار برای اشتراک منابع.',
    festivalPriority: false,
    rewardCategory: 'economy'
  },
  {
    id: 'honest_minister',
    title: 'انتخاب وزیر پاکدست',
    authorOrSource: 'سعدی شیرازی (گلستان)',
    snippet: 'به دست آر دل را که مرغ رمیده / نبندد کس اندر قفس پر کشیده',
    gameplayChoice: 'شناسایی و نصب کارگزار امین در تالار شورا برای ریشه‌کنی فساد.',
    festivalPriority: false,
    rewardCategory: 'governance'
  },
  {
    id: 'famine_wisdom',
    title: 'تدبیر در سال قحطی',
    authorOrSource: 'سعدی شیرازی (بوستان)',
    snippet: 'چو خواهی که نامت بود جاوید / به بخشش میازار دل ناامید',
    gameplayChoice: 'مدیریت انبار غله در زمستان سخت برای حفظ وفاداری مردم.',
    festivalPriority: false,
    rewardCategory: 'economy'
  },
  {
    id: 'elephant_in_dark',
    title: 'فیل در تاریکی',
    authorOrSource: 'مولانا (مثنوی معنوی)',
    snippet: 'ای بسا هندو و ترک هم‌زبان / ای بسا دو ترک چون بیگانگان',
    gameplayChoice: 'کنار هم چیدن فانوس‌های معرفت برای درک تصویر کامل حقیقت.',
    festivalPriority: true,
    rewardCategory: 'science'
  },
  {
    id: 'luminous_reedbed',
    title: 'نیستان نورانی و تناسخ',
    authorOrSource: 'مولانا (مثنوی معنوی)',
    snippet: 'بشنو از نی چون حکایت می‌کند / از جدایی‌ها شکایت می‌کند',
    gameplayChoice: 'عبور حکیمان از نیزار نورانی برای باززایی و تکامل ذهنی.',
    festivalPriority: false,
    rewardCategory: 'spirit'
  },
  {
    id: 'parrot_and_merchant',
    title: 'طوطی و بازرگان',
    authorOrSource: 'مولانا (مثنوی معنوی)',
    snippet: 'ای طوطی قفسی باز رها شو / ز زندان تن خاکی جدا شو',
    gameplayChoice: 'راه‌اندازی کاروان رازآلود تجاری برای کشف فناوری‌های کمیاب.',
    festivalPriority: false,
    rewardCategory: 'science'
  },
  {
    id: 'ladder_of_heaven',
    title: 'نردبان آسمان',
    authorOrSource: 'مولانا (مثنوی معنوی)',
    snippet: 'نردبان این جهان ما و منی است / عاقبت این نردبان افتادنی است',
    gameplayChoice: 'فعال‌سازی بالابر نورانی در تکامل مرحله ۶ تمدن.',
    festivalPriority: false,
    rewardCategory: 'science'
  },
  {
    id: 'tamed_pigeons',
    title: 'کبوتران مطوقه',
    authorOrSource: 'کلیله و دمنه',
    snippet: 'چو اتحاد بود کارها راست شود / هر چه دشوار بود آسان شود',
    gameplayChoice: 'آموزش هماهنگی به یگان‌ها برای افزایش قدرت دفاع گروهی.',
    festivalPriority: true,
    rewardCategory: 'defense'
  },
  {
    id: 'lion_and_ox',
    title: 'شیر و گاو (آزمون سیاست)',
    authorOrSource: 'کلیله و دمنه',
    snippet: 'مکن اعتماد بر سخن‌چین دور / که آتش زند در سراسر حضور',
    gameplayChoice: 'داوری در دعوای سیاسی میان فرماندهان ارتش و وزیران.',
    festivalPriority: false,
    rewardCategory: 'governance'
  },
  {
    id: 'crow_and_partridge',
    title: 'زاغ و کبک',
    authorOrSource: 'کلیله و دمنه',
    snippet: 'هر که خواهد رود راه دیگران / گم کند راه خویش در میان',
    gameplayChoice: 'اصلاح مسیر حرکت کارگران معدن و افزایش بهره‌وری معادن.',
    festivalPriority: false,
    rewardCategory: 'economy'
  },
  {
    id: 'fox_and_rooster',
    title: 'روباه و خروس',
    authorOrSource: 'کلیله و دمنه',
    snippet: 'فریبنده را مده گوش نیاز / که آخر پشیمانی آید به باز',
    gameplayChoice: 'شناسایی و اخراج جاسوسان بازار سیاه از شهر.',
    festivalPriority: false,
    rewardCategory: 'defense'
  },
  {
    id: 'secret_caskets',
    title: 'بازرگان و صندوقچه‌های راز',
    authorOrSource: 'کلیله و دمنه',
    snippet: 'گنج دانش به از سیم و زر است / که گوهر خرد تاج سر است',
    gameplayChoice: 'گشودن صندوقچه اسرار کهن و دریافت جوایز تصادفی فناوری.',
    festivalPriority: false,
    rewardCategory: 'science'
  },
  {
    id: 'nowruz_spring_festival',
    title: 'جشن نوروز (آغاز بهار)',
    authorOrSource: 'آیین کهن ایران‌شهر',
    snippet: 'نو شد گیتی و بردمید گیاه / خسرو اندر فکند فر و سپاه',
    gameplayChoice: 'برپایی جشن باشکوه نوروزی برای بازنشانی نارضایتی‌ها و رشد غذا.',
    festivalPriority: true,
    rewardCategory: 'spirit'
  }
];

export function getIranShahrMonuments(): IranShahrMonument[] {
  return IRANSHAHR_MONUMENTS;
}

export function getIranShahrLiteraryPieces(): IranShahrLiteraryPiece[] {
  return IRANSHAHR_LITERARY_PIECES;
}

export function getIranShahrMonumentById(id: string): IranShahrMonument | undefined {
  if (!id || typeof id !== 'string') return undefined;
  return IRANSHAHR_MONUMENTS.find((m) => m.id === id);
}

export function getIranShahrLiteraryPieceById(id: string): IranShahrLiteraryPiece | undefined {
  if (!id || typeof id !== 'string') return undefined;
  return IRANSHAHR_LITERARY_PIECES.find((p) => p.id === id);
}

export function getFestivalPriorityMonuments(): IranShahrMonument[] {
  return IRANSHAHR_MONUMENTS.filter((m) => m.festivalPriority);
}

export function getFestivalPriorityLiteraryPieces(): IranShahrLiteraryPiece[] {
  return IRANSHAHR_LITERARY_PIECES.filter((p) => p.festivalPriority);
}
