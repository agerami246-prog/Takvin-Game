import { getSeedSkin, toArchetypeSeedId } from '../config/seedSkins';
import { selectNextNonRepeatingDecisionId } from '../utils/offlineStateIntegrityEngine';
import type { RaceBonusEffect } from './raceData';
import type {
  ConcreteSeedId,
  EventCard,
  EventChoice,
  LegacySeedId,
  PlanetResources,
  ResourceKey,
} from '../types/game';

interface SeedWordBank {
  actors: string[];
  origins: string[];
  targets: string[];
  phenomena: string[];
  aggressiveTools: string[];
  wiseTools: string[];
  outcomes: string[];
}

const RESOURCE_KEYS: ResourceKey[] = ['energy', 'population', 'power', 'wisdom'];

const SEED_WORD_BANKS: Record<LegacySeedId, SeedWordBank> = {
  magic: {
    actors: [
      'اژدهای بلورین',
      'انجمن جادوگران سرکش',
      'ارواح کهن مانا',
      'نگهبان تالار اتر',
      'کیمیاگر نقاب‌دار',
    ],
    origins: [
      'جنگل تاریک اتر',
      'دره طلسم‌های شکسته',
      'کوه‌های بلورین کبود',
      'برج فراموش‌شده مانا',
    ],
    targets: ['معبد کهن', 'برج مرکزی', 'آکادمی معلق', 'دروازه پایتخت'],
    phenomena: [
      'شکاف چشمه مانا',
      'طوفان جادویی بنفش',
      'بیداری لوح آرکین',
      'تراکم ابرهای اتر',
    ],
    aggressiveTools: [
      'شمشیر آتشین طلسم‌شده',
      'رعد ویرانگر آرکین',
      'لشکر جادونبرد',
      'شکافتن هسته مانا',
    ],
    wiseTools: [
      'آیین مهار و آشتی',
      'مهر حفاظتی خرد',
      'عقب‌نشینی تاکتیکی و رمزگشایی',
      'توزیع عادلانه مانا',
    ],
    outcomes: [
      'فوران مهارنشدنی مانا',
      'گسترش قلمرو آکادمی‌ها',
      'بیداری نیروهای خفته',
      'تغییر توازن طلسم‌ها',
    ],
  },
  science: {
    actors: [
      'ناوگان ناشناس کوانتومی',
      'هوش مصنوعی سرکش',
      'توده نانو-ربات‌ها',
      'کاشفان کرم‌چاله',
      'اپراتورهای مدار بیرونی',
    ],
    origins: [
      'حاشیه سیاه‌چاله نزدیک',
      'آزمایشگاه متروکه قمر دوم',
      'مدار بیرونی منظومه',
      'گسل زیرزمینی تیتانیوم',
    ],
    targets: ['رآکتور همجوشی', 'بندر فضایی', 'مرکز داده سیاره', 'گنبد زیستی پایتخت'],
    phenomena: [
      'ناهنجاری گرانشی',
      'سیگنال رمزگذاری‌شده کیهانی',
      'تراکم ذرات پلاسما',
      'جهش الگوریتم مادر',
    ],
    aggressiveTools: [
      'پرتو لیزر مداری',
      'حمله پالس الکترومغناطیسی',
      'اعزام ناوهای تهاجمی',
      'بهره‌برداری حداکثری از راکتور',
    ],
    wiseTools: [
      'پروتکل قرنطینه و تحلیل',
      'ارتباط دیپلماتیک و رمزگشایی',
      'بهینه‌سازی شبکه شهری',
      'تخلیه ایمن و پژوهش',
    ],
    outcomes: [
      'جهش در دانش مهندسی',
      'نوسان شدید انرژی مداری',
      'توسعه زیرساخت‌های هوشمند',
      'افزایش آمادگی دفاعی',
    ],
  },
  mystic: {
    actors: [
      'زائران گمشده',
      'شبح خاکستر و باد',
      'مراقبه‌گران کوهستان',
      'پیک نور ازلی',
      'سالکان چاکرای هفتم',
    ],
    origins: [
      'جنگل مه‌آلود سکوت',
      'قله نورانی شرق',
      'غار آینه‌های درون',
      'دشت بادهای خاموش',
    ],
    targets: ['معبد سکوت', 'باغ مراقبه', 'تالار اشراق', 'چشمه حیات'],
    phenomena: [
      'هم‌ترازی هاله‌های روحی',
      'بیداری چشم سوم سیاره',
      'طنین سرود کیهانی',
      'فروکش ناگهانی پرانا',
    ],
    aggressiveTools: [
      'تمرکز اراده نگهبانان',
      'طرد قاطع امواج تاریک',
      'بسیج شمشیرهای نور درونی',
      'مهر کردن دروازه‌های معبد',
    ],
    wiseTools: [
      'دعوت به مراقبه همگانی',
      'پذیرش و التیام روح‌ها',
      'جستجوی ریشه در سکوت',
      'هم‌نوایی با جریان طبیعت',
    ],
    outcomes: [
      'آرامش عمیق در میان مردم',
      'مکاشفه تازه برای پیران',
      'آزمون سخت ایمان و پایداری',
      'پالایش انرژی سیاره',
    ],
  },
  mythic: {
    actors: [
      'اژدهای بال‌سرخ',
      'دیو سنگ‌شکن',
      'قبیله شیرهای دشت',
      'سنتورهای سرکش',
      'پهلوانان ناشناس',
    ],
    origins: [
      'جنگل تاریک افسانه‌ها',
      'آتشفشان خفته شمال',
      'دره تندیس‌های کهن',
      'سرزمین طوفان',
    ],
    targets: ['دژ پهلوانان', 'معبد آتش', 'پایتخت هفت‌دروازه', 'تالار حماسه‌ها'],
    phenomena: [
      'نعره بیداری هیولای کهن',
      'سقوط شهاب زرین',
      'ظهور شمشیر پنهان در سنگ',
      'خشکسالی هفت‌ساله دشت',
    ],
    aggressiveTools: [
      'شمشیر پولادین نبرد',
      'شکار مستقیم و یورش سواره',
      'آتش نیزه‌داران سپید',
      'دوئل سرنوشت‌ساز',
    ],
    wiseTools: [
      'بستن پیمان افتخار',
      'عقب‌نشینی و تقویت باروها',
      'مشورت با راویان خردمند',
      'تقسیم غلات میان قبایل',
    ],
    outcomes: [
      'حماسه‌ای ماندگار در تاریخ',
      'آزمونی برای شجاعت و خرد',
      'جابه‌جایی قدرت در سرزمین',
      'تجلی شکوه باستانی',
    ],
  },
  steampunk: {
    actors: [
      'دزدان آسمان با کشتی بخار',
      'اتوماتون‌های ازکنترل‌خارج',
      'اتحادیه کارگران کوره',
      'مخترعان رقیب',
      'ناوگان دودآلود',
    ],
    origins: [
      'کارخانه‌های حومه دودزده',
      'ابرفضای مه برنجی',
      'تونل‌های زغال‌سنگ',
      'تعمیرگاه متروکه ساعت',
    ],
    targets: ['برج ساعت مرکزی', 'اسکله کشتی‌های هوایی', 'پالایشگاه بخار', 'بازار بزرگ برنجی'],
    phenomena: [
      'انفجار دیگ فشار بالا',
      'توقف چرخ‌دنده‌های زمان',
      'کشف آلیاژ سبک جدید',
      'نشت گسترده بخار داغ',
    ],
    aggressiveTools: [
      'آتش توپخانه بخار',
      'اعزام رزم‌ناوهای زرهی',
      'افزایش فشار توربین‌ها تا مرز خطر',
      'سرکوب فوری شورشیان',
    ],
    wiseTools: [
      'تعدیل سوپاپ‌ها و مذاکره',
      'بازطراحی چرخ‌دنده‌ها',
      'گسترش ناوگان تجاری امن',
      'آموزش ایمنی به صنعتگران',
    ],
    outcomes: [
      'شتاب در انقلاب صنعتی',
      'خطر توقف کارگاه‌های شهر',
      'رونق تجارت آسمان',
      'ارتقای مکانیزم‌های دفاعی',
    ],
  },
  cyberpunk: {
    actors: [
      'سندیکای هکرهای نئون',
      'ارتش سایبورگ‌های مزدور',
      'ابرشرکت سایبری',
      'شبح هوش شبکه',
      'گروه سامورایی‌های خیابان',
    ],
    origins: [
      'بخش تاریک شبکه زیرزمینی',
      'محله بارانی نئون',
      'برج‌های سرور بدون قانون',
      'آزمایشگاه زیرزمینی کروم',
    ],
    targets: ['هسته شبکه شهر', 'بانک حافظه مرکزی', 'نیروگاه پلاسما', 'بخش مسکونی پایین'],
    phenomena: [
      'ویروس عصبی ناشناس',
      'قطعی سراسری برق نئون',
      'افشای کدهای سری کروم',
      'هجوم پهپادهای ناشناس',
    ],
    aggressiveTools: [
      'حمله متقابل و سوزاندن سرورها',
      'اعزام واحد تیغ کرومی',
      'قفل کردن شبکه برای سود بیشتر',
      'نصب تراشه‌های جنگی اجباری',
    ],
    wiseTools: [
      'پاک‌سازی کد و توزیع رایگان برق',
      'ساخت سپر فایروال غیرمتمرکز',
      'مذاکره با نت‌رانرهای آزاد',
      'ارتقای سیستم درمانی سایبری',
    ],
    outcomes: [
      'جنگ پنهان داده‌ها',
      'افزایش هوش جمعی شهروندان',
      'نوسان در شبکه‌های برق',
      'تغییر موازنه ابرشرکت‌ها',
    ],
  },
  norse: {
    actors: [
      'غول‌های یخی یوتون',
      'گرگ‌های درنده مه',
      'دزدان دریایی فیورد',
      'والکیری‌های سرگردان',
      'اژدهای یخ‌زده',
    ],
    origins: [
      'دشت‌های یخ‌زده شمال',
      'جنگل کاج‌های برفی',
      'اقیانوس طوفانی مه',
      'دره سنگ‌های رونی',
    ],
    targets: ['تالار چوبین قبایل', 'درخت جهان', 'بندر کشتی‌های دراز', 'دژ سپربانان'],
    phenomena: [
      'شروع زمستان سخت فیمبول',
      'درخشش شفق رعدآسا',
      'شکستن یخچال‌های باستانی',
      'پیدایش سنگ رون ناشناخته',
    ],
    aggressiveTools: [
      'تبر دو‌لبه و یورش برسرکرها',
      'تاختن با کشتی‌های جنگی',
      'آزادسازی آذرخش رونی',
      'دفاع تا آخرین نفس در برف',
    ],
    wiseTools: [
      'اشتراک آذوقه در تالار گرم',
      'ثبت رمزهای رونی برای آیندگان',
      'فرار تاکتیکی به دره‌های امن',
      'صلح با قبایل هم‌مرز',
    ],
    outcomes: [
      'سرود تازه اسکالدها',
      'نبرد سرنوشت بر سر بقا',
      'گشایش مسیرهای دریایی',
      'تجلی قدرت طوفان',
    ],
  },
  egyptian: {
    actors: [
      'نگهبانان مومیایی بیدار',
      'سپاهیان صحرای غرب',
      'کاهنان طغیانگر',
      'عقرب‌های غول‌پیکر شن',
      'غارتگران مقبره',
    ],
    origins: [
      'بیابان سوزان شن‌های سرخ',
      'سرزمین مقبره‌های پنهان',
      'کرانه دور دست نیل',
      'واحه سراب',
    ],
    targets: ['معبد خورشید', 'اهرام بزرگ', 'بندهای آبیاری نیل', 'کتابخانه ابلیسک'],
    phenomena: [
      'طغیان بزرگ رودخانه',
      'طوفان شن هفت‌روزه',
      'کشف لوح زرین تحوت',
      'خورشیدگرفتگی ناگهانی',
    ],
    aggressiveTools: [
      'شمشیر خُپش و گردونه جنگی',
      'خواندن طلسم داغ خورشید',
      'بسیج نگهبانان هرم',
      'بستن راه‌های تجاری صحرا',
    ],
    wiseTools: [
      'هدایت آب به مزارع مردم',
      'ترجمه کتیبه‌ها در شورای کاهنان',
      'ساخت پناهگاه سنگی در واحه',
      'دیپلماسی با کاروان‌ها',
    ],
    outcomes: [
      'برکت یا خشکسالی در نیل',
      'فاش شدن رازهای فرعون',
      'استحکام ابلیسک‌های طلایی',
      'آرامش یا آشوب در شهر',
    ],
  },
  cthulhu: {
    actors: [
      'هیولای شاخک‌دار ژرفا',
      'فرقه زمزمه‌گران شب',
      'موجود بی‌شکل ستاره‌ای',
      'کاوشگران جنون‌زده',
      'سایه اقیانوس سیاه',
    ],
    origins: [
      'اقیانوس سیاه و بی‌انتها',
      'جنگل تاریک مه ممنوعه',
      'شهر غرق‌شده سنگ‌سیاه',
      'رصدخانه متروکه',
    ],
    targets: ['معبد ستارگان کژ', 'بندر مه گرفته', 'آرشیو کتاب‌های ممنوعه', 'فانوس دریایی مرکزی'],
    phenomena: [
      'هم‌ترازی ستارگان ناشناخته',
      'صدای زمزمه از زیر دریا',
      'بارش باران سبز درخشنده',
      'بیداری رویاهای کابوس‌وار',
    ],
    aggressiveTools: [
      'آتش کشیدن کانون‌های فرقه',
      'استفاده از سلاح‌های اتر تاریک',
      'مقابله مسلحانه در ساحل',
      'جذب قدرت ممنوعه به بهای خطر',
    ],
    wiseTools: [
      'تحقیق و رمزگشایی نجومی',
      'تخلیه ساکنان کرانه‌ها',
      'ایجاد سد ذهنی و قرنطینه',
      'مهر و موم کردن دروازه ژرفا',
    ],
    outcomes: [
      'افزایش دانش تاریک کیهان',
      'لرزش در ذهن شهروندان',
      'بیداری نگهبانان قدیمی',
      'آزمون عقلانیت در تاریکی',
    ],
  },
  atlantis: {
    actors: [
      'لویاتان گودال آبی',
      'شورش سیرن‌های رانده‌شده',
      'گالم‌های مرجانی سرکش',
      'کاوشگران سطح آب',
      'نگهبانان بلور قدیمی',
    ],
    origins: [
      'گودال عمیق اقیانوس',
      'جنگل مرجان‌های تاریک',
      'تنگه جریان‌های گردابی',
      'ویرانه‌های حلقه بیرونی',
    ],
    targets: ['معبد اوریکالکوم', 'گنبد مسکونی پایتخت', 'بایگانی مرجانی', 'کارخانه اکسیژن زیرآبی'],
    phenomena: [
      'تپش ناگهانی قلب بلورین',
      'تغییر جریان‌های اقیانوسی',
      'ترک برداشتن یکی از گنبدها',
      'کشف تالار دانش هزارساله',
    ],
    aggressiveTools: [
      'نیزه سه‌شاخه برقی',
      'شارژ توپخانه‌های بلورین',
      'بسیج موج‌سواران جنگی',
      'بستن مرزهای گنبد با زور',
    ],
    wiseTools: [
      'توزیع انرژی در خانه‌ها',
      'ترمیم هوشمند دیواره مرجانی',
      'گشودن بایگانی برای همگان',
      'مذاکره با قبیله ژرفا',
    ],
    outcomes: [
      'شکوفایی شهرهای زیرآبی',
      'نوسان فشار در گنبدها',
      'توسعه علوم بلورشناسی',
      'تثبیت دفاع اقیانوسی',
    ],
  },
  apocalyptic: {
    actors: [
      'کاروان غارتگران زرهی',
      'گله جانوران جهش‌یافته',
      'یاغیان بزرگراه زنگار',
      'پناهندگان تشنه برهوت',
      'ربات‌های نگهبان قدیمی',
    ],
    origins: [
      'برهوت رادیواکتیو شرق',
      'شهر ویران و خاکستری',
      'تونل مترو فروریخته',
      'طوفان گردوغبار سمی',
    ],
    targets: ['دژ پناهگاه هفتم', 'چاه سوخت مرکزی', 'گلخانه هیدروپونیک', 'برج تصفیه آب'],
    phenomena: [
      'کشف انبار سوخت قدیمی',
      'طوفان شن و اسید',
      'از کار افتادن تصفیه‌خانه',
      'شنیدن سیگنال رادیویی تازه',
    ],
    aggressiveTools: [
      'رگبار تیربارهای زنگارزده',
      'مصادره قاطع منابع کاروان',
      'تعقیب با خودروهای زرهی',
      'تبدیل سوخت به مهمات سنگین',
    ],
    wiseTools: [
      'گشودن دروازه و تقسیم آب و سوخت',
      'تعمیر ژنراتورهای ایمن',
      'ساخت سنگر و فرار از طوفان',
      'تبادل دانش بقا با مسافران',
    ],
    outcomes: [
      'مبارزه برای هر قطره سوخت',
      'افزایش بازماندگان در پناهگاه',
      'تقویت استحکامات دژ',
      'کشف فناوری‌های پیش از سقوط',
    ],
  },
  dreams: {
    actors: [
      'کابوس بال‌دار شب',
      'شوالیه‌های سراب',
      'خیال‌بافان یاغی',
      'سایه خاطرات فراموش‌شده',
      'مسافران جهان بیداری',
    ],
    origins: [
      'جنگل مهتاب و سراب',
      'اقیانوس ابرهای بنفش',
      'تالار آینه‌های شکسته',
      'مرز میان خواب و بیداری',
    ],
    targets: ['دروازه بیداری', 'معبد خواب‌آوران', 'شهر معلق خیال', 'باغ آرامش'],
    phenomena: [
      'طوفان خاطرات جمعی',
      'تجسم ناگهانی ترس‌های کهن',
      'شکاف در پرده خیال',
      'بارش نور نقره‌ای ماه',
    ],
    aggressiveTools: [
      'آفرینش ارتش سراب',
      'درهم‌شکستن کابوس با اراده',
      'مهر کردن اجباری دروازه خواب',
      'تبدیل خیال به سلاح ذهنی',
    ],
    wiseTools: [
      'تجسم باغ‌های امن و آرامش',
      'تعبیر و درک پیام کابوس',
      'پناه دادن به رویاپردازان',
      'کاوش آرام در حافظه کیهانی',
    ],
    outcomes: [
      'شکل‌گیری واقعیتی تازه',
      'آرامش یا تشویش در خواب‌ها',
      'رشد ادراک کیهانی مردم',
      'ظهور شگفتی‌های خیالی',
    ],
  },
  celestial: {
    actors: [
      'شهاب‌های تندرو کیهانی',
      'فرشتگان سرکش مدار',
      'لشکر تاریکی بیرونی',
      'سفیران کهکشان همسایه',
      'نگهبانان تاج نور',
    ],
    origins: [
      'سحابی زرین فجر',
      'کمربند شهاب‌های درخشان',
      'تاریکی میان‌ستاره‌ای',
      'افق خورشید دوگانه',
    ],
    targets: ['معبد ستارگان', 'رصدخانه افلاک', 'تخت نور پایتخت', 'حلقه مداری سیاره'],
    phenomena: [
      'بارش نور اختری',
      'هم‌ترازی دو خورشید',
      'ظهور منشور باستانی آسمان',
      'نوسان در سپر نورانی جو',
    ],
    aggressiveTools: [
      'تقدیس شمشیرهای فجر',
      'داوری قاطع و پرتو خورشیدی',
      'حمله پیش‌دستانه ناوگان نور',
      'تقویت انضباط نظامی افلاک',
    ],
    wiseTools: [
      'جذب صلح‌آمیز نور در معابد',
      'اعطای آزادی و رفاه به ساکنان',
      'پژوهش در منشور ستارگان',
      'مذاکره با سفیران کهکشان',
    ],
    outcomes: [
      'درخشش دوچندان آسمان',
      'آزمون عدالت و آزادی',
      'غنی‌شدن انرژی ستاره‌ای',
      'تکامل دانش نجومی',
    ],
  },
  shadow: {
    actors: [
      'هیولای سایه‌خوار',
      'محفل قاتلان مه',
      'اشباح شورش‌گر ابسیدین',
      'شکارچیان نورانی بیگانه',
      'جاسوسان شب',
    ],
    origins: [
      'جنگل تاریک ظلمت',
      'شکاف‌های ابسیدین زمین',
      'محله‌های بی‌چراغ شب',
      'تختگاه فراموش‌شده شب',
    ],
    targets: ['معبد سایه', 'تالار اسرار شب', 'پناهگاه سایه‌نشینان', 'برج دیده‌بانی مه'],
    phenomena: [
      'فوران جوهر ابسیدین',
      'محو شدن کامل نور ستارگان',
      'نفوذ ناگهانی نور کورکننده',
      'افشای شبکه جاسوسی مخفی',
    ],
    aggressiveTools: [
      'تیغ‌های خاموش و شبیخون',
      'آزادسازی موج ظلمت مطلق',
      'تسلط آهنین بر تاریکی',
      'حذف بی‌صدای مخالفان',
    ],
    wiseTools: [
      'ایجاد پناهگاه امن برای مردم',
      'جمع‌آوری اطلاعات و عقب‌نشینی هوشمند',
      'ترکیب سایه با دانش کیهانی',
      'توزیع متعادل انرژی تاریک',
    ],
    outcomes: [
      'گسترش نفوذ محافل شب',
      'وحشت یا امنیت در سایه‌ها',
      'کشف اسرار سرزمین ظلمت',
      'تقویت تیغ‌های پنهان',
    ],
  },
};

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface GeneratedChoiceSpec {
  effects: Partial<PlanetResources>;
  stabilityDelta: number;
  moraleDelta: number;
  riskLevel: 'safe' | 'tradeoff' | 'reckless' | 'blunder';
  isReckless: boolean;
  consequenceNoteFa: string;
}

function buildRandomChoiceSpec(
  archetype: 'aggressive' | 'wise',
  era: number,
  stats: PlanetResources,
  raceBonus?: RaceBonusEffect,
  isFragileState = false,
  isBlunderRoll = false,
): GeneratedChoiceSpec {
  const safeEra = Math.max(1, Math.round(era));
  const eraScale = 1 + Math.min(1.5, (safeEra - 1) * 0.12);

  const primaryPool: ResourceKey[] =
    archetype === 'aggressive'
      ? ['power', 'energy']
      : ['wisdom', 'population'];
  const secondaryPool: ResourceKey[] =
    archetype === 'aggressive'
      ? ['wisdom', 'population', 'energy']
      : ['energy', 'power', 'wisdom'];

  const effects: Partial<PlanetResources> = {};
  const primaryKey = pickRandom(primaryPool);
  const gainBase = isBlunderRoll ? randomInt(6, 14) : randomInt(14, 34);
  const primaryMultiplier =
    raceBonus && raceBonus.targetResource === primaryKey ? raceBonus.multiplier : 1;
  effects[primaryKey] = Math.round(gainBase * eraScale * primaryMultiplier);

  const otherKeys = shuffleArray(RESOURCE_KEYS.filter((k) => k !== primaryKey));
  const extraCount = isBlunderRoll ? 2 : randomInt(1, 2);

  // انتخاب پیامدهای واقعی و معنادار؛ گزینه‌های بی‌پروا آسیب ملموس می‌زنند
  for (let i = 0; i < extraCount; i += 1) {
    const key = otherKeys[i];
    const isTradeoff =
      isBlunderRoll || (i === 0 ? Math.random() < 0.82 : Math.random() < 0.55);

    if (isTradeoff) {
      const lowEnergyGuard = key === 'energy' && stats.energy < 25;
      const baseMin = isBlunderRoll ? 14 : 9;
      const baseMax = lowEnergyGuard ? 12 : isBlunderRoll ? 30 : 25;
      effects[key] = -Math.round(randomInt(baseMin, baseMax) * Math.min(1.45, eraScale));
    } else {
      const biasBoost = secondaryPool.includes(key) ? 6 : 0;
      const bonusMult =
        raceBonus && raceBonus.targetResource === key ? raceBonus.multiplier : 1;
      effects[key] = Math.round(
        randomInt(8 + biasBoost, 22 + biasBoost) * eraScale * bonusMult,
      );
    }
  }

  if (isBlunderRoll) {
    return {
      effects,
      stabilityDelta: isFragileState ? -12 : -9,
      moraleDelta: isFragileState ? -10 : -7,
      riskLevel: 'blunder',
      isReckless: true,
      consequenceNoteFa:
        archetype === 'aggressive'
          ? 'تهاجم عجولانه در شرایط شکننده باعث نارضایتی مردم و افت ثبات حکومت شد.'
          : 'تردید و عقب‌نشینی بیش از حد به اعتبار فرمانروایی و منابع آسیب زد.',
    };
  }

  if (archetype === 'aggressive') {
    const isReckless = isFragileState || Math.random() < 0.45;
    return {
      effects,
      stabilityDelta: isReckless ? -6 : -3,
      moraleDelta: isReckless ? -5 : -2,
      riskLevel: isReckless ? 'reckless' : 'tradeoff',
      isReckless,
      consequenceNoteFa: isReckless
        ? 'رویکرد قاطع پرهزینه بود و فشار سنگینی بر مردم و ثبات آورد.'
        : 'پیشروی تهاجمی با هزینه منابع و اندکی تنش داخلی همراه شد.',
    };
  }

  return {
    effects,
    stabilityDelta: stats.energy < 30 ? 3 : 2,
    moraleDelta: 2,
    riskLevel: 'safe',
    isReckless: false,
    consequenceNoteFa: 'تدبیر سنجیده تعادل تمدن و اعتماد مردم را پایدار نگه داشت.',
  };
}

export function generateRandomEvent(
  seedType: ConcreteSeedId,
  era: number,
  stats: PlanetResources,
  raceBonus?: RaceBonusEffect,
  recentTemplateIds: ReadonlyArray<string> = [],
  seedIndex?: number,
): EventCard {
  const archetype = toArchetypeSeedId(seedType);
  const bank = SEED_WORD_BANKS[archetype];
  const skin = getSeedSkin(seedType);
  const safeEra = Math.max(1, Math.round(Number.isFinite(era) ? era : 1));

  const actor = pickRandom([
    ...bank.actors,
    `فرستاده ${skin.title}`,
    `شورای ${skin.variables.population.name}`,
  ]);
  const origin = pickRandom(bank.origins);
  const target = pickRandom([...bank.targets, `کانون ${skin.variables.energy.name}`]);
  const phenomenon = pickRandom([
    ...bank.phenomena,
    `نوسان بزرگ در ${skin.variables.energy.name}`,
  ]);
  const aggTool = pickRandom([
    ...bank.aggressiveTools,
    `به‌کارگیری ${skin.variables.power.name}`,
  ]);
  const wiseTool = pickRandom([
    ...bank.wiseTools,
    `اتکا به ${skin.variables.wisdom.name}`,
  ]);
  const outcome = pickRandom(bank.outcomes);

  // انتخاب قالب متناسب با شرایط فعلی سیاره (حداکثر ۱ تا ۲ خط کوتاه و هیجان‌انگیز)
  const allTemplates: Array<{ id: string; build: () => { title: string; text: string } }> = [];

  if (stats.energy < 35) {
    allTemplates.push({
      id: 'cond_energy_crisis',
      build: () => ({
        title: `بحران انرژی در ${target}`,
        text: `${phenomenon} ذخایر ${target} را تهدید می‌کند! تصاحب با زور یا مهار ایمن؟`,
      }),
    });
  }

  if (stats.population >= 140) {
    allTemplates.push({
      id: 'cond_population_tension',
      build: () => ({
        title: `تنش در ${origin}`,
        text: `${actor} در مرزهای ${target} صف‌آرایی کرده است! حمله یا دفاع؟`,
      }),
    });
  }

  if (stats.power >= 80) {
    allTemplates.push({
      id: 'cond_power_battle',
      build: () => ({
        title: `نبرد ${origin}`,
        text: `${actor} آماده یورش به ${target} است. ضربه پیش‌دستانه یا سنگر دفاعی؟`,
      }),
    });
  }

  if (stats.wisdom >= 80) {
    allTemplates.push({
      id: 'cond_wisdom_discovery',
      build: () => ({
        title: `کشف ${target}`,
        text: `${phenomenon} در ${origin} پدیدار شد! استخراج فوری یا پژوهش ایمن؟`,
      }),
    });
  }

  allTemplates.push(
    {
      id: 'univ_raid_target',
      build: () => ({
        title: `یورش به ${target}`,
        text: `${actor} از ${origin} حمله کرد! ضربه متقابل یا دفاع مستحکم؟`,
      }),
    },
    {
      id: 'univ_phenomenon_surge',
      build: () => ({
        title: `${phenomenon}`,
        text: `${phenomenon} در ${target} شعله‌ور شد! تسخیر نیرو یا مهار بحران؟`,
      }),
    },
    {
      id: 'univ_origin_dilemma',
      build: () => ({
        title: `دوراهی ${origin}`,
        text: `${actor} در آستانه ${outcome} است. تهاجم قاطع یا سپر محافظ؟`,
      }),
    },
    {
      id: 'univ_actor_chaos',
      build: () => ({
        title: `آشوب ${actor}`,
        text: `${actor} به سوی ${target} می‌تازد! نبرد مستقیم یا عقب‌نشینی هوشمند؟`,
      }),
    },
  );

  const templateIds = allTemplates.map((entry) => entry.id);
  const resolvedSeed =
    typeof seedIndex === 'number' && Number.isFinite(seedIndex)
      ? seedIndex
      : Math.floor(Math.random() * Math.max(1, templateIds.length));
  const { nextId } = selectNextNonRepeatingDecisionId(
    templateIds,
    recentTemplateIds,
    resolvedSeed,
  );
  const chosenEntry =
    allTemplates.find((entry) => entry.id === nextId) ?? allTemplates[0];
  const { title, text } = chosenEntry.build();

  const isFragileState = stats.energy < 35 || stats.population < 35;
  const blunderSideRoll = Math.random();
  const rightIsBlunder = isFragileState ? blunderSideRoll < 0.55 : blunderSideRoll < 0.34;
  const leftIsBlunder = !rightIsBlunder && blunderSideRoll > 0.72;

  const rightSpec = buildRandomChoiceSpec(
    'aggressive',
    safeEra,
    stats,
    raceBonus,
    isFragileState,
    rightIsBlunder,
  );
  const leftSpec = buildRandomChoiceSpec(
    'wise',
    safeEra,
    stats,
    raceBonus,
    isFragileState,
    leftIsBlunder,
  );

  const rightChoice: EventChoice = {
    label: aggTool,
    ...rightSpec,
  };

  const leftChoice: EventChoice = {
    label: wiseTool,
    ...leftSpec,
  };

  return {
    id: `pcg_${chosenEntry.id}_${seedType}_${safeEra}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    seedId: seedType,
    title,
    text,
    leftChoice,
    rightChoice,
  };
}

export function getDeckForSeed(
  seedId: ConcreteSeedId,
  era = 1,
  stats: PlanetResources = { energy: 50, population: 20, power: 10, wisdom: 10 },
): EventCard[] {
  const cards: EventCard[] = [];
  let recentHistory: ReadonlyArray<string> = [];
  for (let i = 0; i < 5; i += 1) {
    const card = generateRandomEvent(seedId, era, stats, undefined, recentHistory, i);
    cards.push(card);
    const match = /^pcg_([a-z_]+)_/.exec(card.id);
    if (match?.[1]) {
      recentHistory = [...recentHistory, match[1]].slice(-6);
    }
  }
  return cards;
}
