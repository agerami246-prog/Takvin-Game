import type { SeedSkin } from '../types/game';

export type HellDemonType = 'fire_demon' | 'shadow_demon' | 'chained_giant';

export type HellEnvironmentalHazardType =
  | 'ash_rain'
  | 'molten_geysers'
  | 'molten_river'
  | 'whispering_cinders'
  | 'searing_chains'
  | 'shadow_storm'
  | 'obsidian_eclipse'
  | 'fiery_throne';

export interface HellEnvironmentConfig {
  /** رنگ آسمان این طبقه (هگز) */
  skyColor: string;
  /** توصیف شاعرانه رنگ و حالت آسمان */
  skyLabel: string;
  /** رنگ اصلی زمین این طبقه (هگز) */
  groundColor: string;
  /** رنگ برجستگی‌ها و سنگ‌های زمین (هگز) */
  groundAccentColor: string;
  /** توصیف بافت و رنگ زمین */
  groundLabel: string;
  /** شناسه نوع خطر محیطی */
  hazardType: HellEnvironmentalHazardType;
  /** نام خطر محیطی این طبقه */
  hazardName: string;
  /** شرح دقیق تأثیر و رفتار خطر محیطی */
  hazardDescription: string;
  /** حال‌وهوای جوی و شنیداری طبقه */
  atmosphereNote: string;
}

export interface HellDemonBoss {
  /** نام فرمانروا یا شیطان نگهبان طبقه */
  name: string;
  /** عنوان رسمی فرمانروا */
  title: string;
  /** نژاد یا گونه شیطانی */
  race: string;
  /** داستان پیدایش، سقوط و وظیفه این شیطان نگهبان */
  lore: string;
  /** نام قدرت ویژه فرمانروا در نبرد */
  specialPowerName: string;
  /** توضیح دقیق مکانیسم و اثر قدرت ویژه */
  specialPowerDescription: string;
  /** شرح لشکر شیاطین زیر فرمان این طبقه */
  guardianLegionLore: string;
  /** قدرت رزمی فرمانروا */
  power: number;
}

export interface HellLayerReward {
  gold: number;
  diamonds: number;
  energy: number;
  power: number;
  heroPowerBonus: number;
  keyName: string;
}

export interface HellLayerSpec {
  layerNumber: number;
  name: string;
  subtitle: string;
  description: string;
  /** داستان کوتاه و مرموز درباره پیدایش طبقه، زندانیان و فرمانروای آن */
  storyLore: string;
  /** چه گناهکاران یا موجوداتی در این طبقه زندانی‌اند */
  imprisonedSouls: string;
  /** پیکربندی کامل محیط: رنگ آسمان، رنگ زمین و خطرات محیطی */
  environmentConfig: HellEnvironmentConfig;
  /** مشخصات کامل فرمانروا و شیاطین نگهبان این طبقه */
  demonBoss: HellDemonBoss;
  lightingColor: string;
  fogColor: string;
  skyColor: string;
  groundLowColor: string;
  groundHighColor: string;
  lavaColor: string;
  fireColor: string;
  accentColor: string;
  demonType: HellDemonType;
  demonLabel: string;
  bossName: string;
  bossTitle: string;
  bossRace: string;
  bossPower: number;
  minionCount: number;
  reward: HellLayerReward;
}

export const HELL_LAYERS: readonly HellLayerSpec[] = [
  {
    layerNumber: 1,
    name: 'دشت خاکستر و ارواح سرگردان',
    subtitle: 'طبقه اول · دروازه ورودی دوزخ',
    description:
      'دشتی پوشیده از خاکستر داغ و بخار گوگرد که شیاطین آتشین تازه‌نفس بر فراز شکاف‌های گدازه‌ای آن نگهبانی می‌دهند.',
    storyLore:
      'هنگامی که نخستین ستاره سقوط‌کرده در سپیده‌دم آفرینش خاموش شد، غبار سوزان آن بر لبه هاویه فرو ریخت و این دشت بی‌پایان را پدید آورد. ارواح پیمان‌شکنان و فراموش‌شدگانی که نامشان از لوح زمان زدوده شده، در میان مه گوگرد سرگردان‌اند و هر بار که باران خاکستر می‌بارد، خاطره‌های شکسته‌شان دوباره شعله می‌کشد. بر فراز دروازه سوخته این سرزمین، آزازیل نگهبان خاکستر ایستاده است؛ فرشته‌ای سقوط‌کرده که سوگند خورد هیچ روحی بدون داغ پشیمانی از آستانه دوزخ نگذرد.',
    imprisonedSouls:
      'ارواح پیمان‌شکنان، سوگندخواران دروغین و سرگردانانی که یاد نام خود را در خاکستر از دست داده‌اند',
    environmentConfig: {
      skyColor: '#240b09',
      skyLabel: 'آسمان دوداندود سرخ‌تیره با ابرهای اخگرین',
      groundColor: '#291714',
      groundAccentColor: '#57362b',
      groundLabel: 'دشت خاکستر داغ و پوسته بازالت ترک‌خورده',
      hazardType: 'ash_rain',
      hazardName: 'باران خاکستر سوزان',
      hazardDescription:
        'ریزگردهای گداخته و خاکستر زنده بی‌وقفه از آسمان می‌بارد، میدان دید را مه‌آلود می‌کند و بر زره جنگجویان حرارت فرساینده می‌نشاند.',
      atmosphereNote: 'بوی تند گوگرد، صدای زمزمه ارواح در باد داغ و جرقه اخگرهای شناور',
    },
    demonBoss: {
      name: 'آزازیل نگهبان خاکستر',
      title: 'سردار دروازه نخست',
      race: 'شیطان آتشین',
      lore:
        'آزازیل زمانی مشعل‌دار برج‌های آسمان بود، اما به جرم گشودن دروازه ممنوعه به روی فانیان تبعید شد. بال‌های او اکنون از خاکستر فشرده و شعله نارنجی بافته شده و کلید برنزی دره دوم را درون قفسه سینه سوزان خود پنهان کرده است.',
      specialPowerName: 'توفان اخگر پیمان‌شکن',
      specialPowerDescription:
        'باران خاکستر طبقه اول را به گردبادی سوزان بدل می‌کند که دید حریفان را می‌بندد و با هر ضربه شمشیر، شعله‌ای ماندگار بر صف اول دشمن می‌نشاند.',
      guardianLegionLore:
        'شیاطین آتشین دروازه‌بان با تیغه‌های زغالی و بال‌های دودآلود که در میان شکاف‌های گوگردی کمین می‌کنند.',
      power: 95,
    },
    lightingColor: '#fb923c',
    fogColor: '#3b1510',
    skyColor: '#240b09',
    groundLowColor: '#291714',
    groundHighColor: '#57362b',
    lavaColor: '#f97316',
    fireColor: '#fb923c',
    accentColor: '#fdba74',
    demonType: 'fire_demon',
    demonLabel: 'شیاطین آتشین',
    bossName: 'آزازیل نگهبان خاکستر',
    bossTitle: 'سردار دروازه نخست',
    bossRace: 'شیطان آتشین',
    bossPower: 95,
    minionCount: 18,
    reward: {
      gold: 350,
      diamonds: 8,
      energy: 120,
      power: 45,
      heroPowerBonus: 4,
      keyName: 'کلید طبقه ۲: دره زوزه‌های فروزان',
    },
  },
  {
    layerNumber: 2,
    name: 'دره زوزه‌های فروزان و سنگ‌های مذاب',
    subtitle: 'طبقه دوم · کوره‌های شعله‌ور',
    description:
      'صخره‌های مذاب و جویبارهای آتشین از میان ستون‌های سوخته می‌گذرند و لشکر شیاطین آتشین با تیغه‌های گداخته حمله می‌کنند.',
    storyLore:
      'زمانی که کوه‌های آهنین زیرین زیر سنگینی نبرد خدایان باستانی شکاف برداشتند، رگه‌های آتش مذاب به درون دره‌های عمیق سرازیر شد و کوره‌های ابدی این طبقه را ساخت. در اینجا جنگ‌سالاران طمع‌کار و آهنگرانِ سلاح‌سازِ نفرین‌شده زندانی‌اند؛ آنان محکوم‌اند تا پایان زمان بر سندان‌های سرخ، شمشیرهایی بکوبند که در دست خودشان ذوب می‌شود. فرمانروای این دره، مالکور شعله‌ور است که صدای پتک او با زوزه بادهای گداخته در هم می‌آمیزد.',
    imprisonedSouls:
      'جنگ‌سالاران طمع‌کار، غارتگران آتش‌افروز و آهنگران نفرین‌شده کوره‌های باستان',
    environmentConfig: {
      skyColor: '#2b0608',
      skyLabel: 'آسمان خون‌رنگ و شفق‌های شعله‌ور',
      groundColor: '#2c0d0d',
      groundAccentColor: '#692219',
      groundLabel: 'دره‌های سنگ مذاب و صخره‌های آهن‌سوز',
      hazardType: 'molten_geysers',
      hazardName: 'فوران چشمه‌های مذاب و سنگ‌آتش',
      hazardDescription:
        'شکاف‌های کف دره به صورت ناگهانی فواره گدازه و سنگ‌های گداخته به هوا پرتاب می‌کنند و زمین نبرد را به تله‌ای سوزان تبدیل می‌سازند.',
      atmosphereNote: 'غرش کوره‌های زیرزمینی، زوزه باد میان ستون‌های سنگی و کوبش بی‌امان سندان‌ها',
    },
    demonBoss: {
      name: 'مالکور شعله‌ور',
      title: 'فرمانده کوره‌های مذاب',
      race: 'شیطان آتشین',
      lore:
        'مالکور استاد پیشین کوره‌های آسمانی بود که از آتش دزدیده‌شده برای ساخت زرهی شکست‌ناپذیر بهره برد؛ همان زره با پوست او جوش خورد و او را به غولی از ماگما و آهن تبدیل کرد که نگهبان گذرگاه طبقه سوم است.',
      specialPowerName: 'شعله کوره ابدی',
      specialPowerDescription:
        'ستون‌های ماگما را از زیر پای قهرمانان فوران می‌دهد و با هر موج حمله، حرارت سلاح‌های لشکر خود را افزایش داده و ضربات پیاپی سهمگین‌تر می‌زند.',
      guardianLegionLore:
        'سربازان کوره و شیاطین آتشین زره‌پوش که با تیغه‌های مذاب و سپرهای آهن‌گداخته به صفوف دشمن یورش می‌برند.',
      power: 135,
    },
    lightingColor: '#ef4444',
    fogColor: '#450a0a',
    skyColor: '#2b0608',
    groundLowColor: '#2c0d0d',
    groundHighColor: '#692219',
    lavaColor: '#ef4444',
    fireColor: '#f97316',
    accentColor: '#fca5a5',
    demonType: 'fire_demon',
    demonLabel: 'شیاطین آتشین',
    bossName: 'مالکور شعله‌ور',
    bossTitle: 'فرمانده کوره‌های مذاب',
    bossRace: 'شیطان آتشین',
    bossPower: 135,
    minionCount: 24,
    reward: {
      gold: 500,
      diamonds: 12,
      energy: 160,
      power: 65,
      heroPowerBonus: 5,
      keyName: 'کلید طبقه ۳: دالان‌های تاریکی',
    },
  },
  {
    layerNumber: 3,
    name: 'دالان‌های تاریکی و مه نفرین‌شده',
    subtitle: 'طبقه سوم · قلمرو رودخانه مذاب ارغوانی',
    description:
      'مه غلیظ بنفش‌تیره بر زمین ابسیدین نشسته، رودخانه مذاب ارغوانی از دل دالان‌ها می‌گذرد و شیاطین سایه با داس‌های شبح‌وار از میان تاریکی بیرون می‌جهند.',
    storyLore:
      'این طبقه شبی پدید آمد که «ماه اندوه» بر دوزخ فرو افتاد و سنگ‌های ابسیدین را در رودی خروشان از گدازه ارغوانی غرق کرد. در کرانه‌های این رودخانه مذاب، جادوگران فریبکار، خائنان به اسرار کهن و ارواح سرگشته در مه بنفش زندانی‌اند و با هر دم، بخار فراموشی را فرو می‌برند. نُکتیس سایه‌بان، فرمانروای بی‌صدای این دالان‌ها، بر پل‌های شکسته رودخانه مذاب پرسه می‌زند و ارواحی را که از تاریکی می‌گریزند با داس شبانه شکار می‌کند.',
    imprisonedSouls:
      'جادوگران فریبکار، افشاگران اسرار ممنوعه و ارواح اسیر در مه فراموشی',
    environmentConfig: {
      skyColor: '#110822',
      skyLabel: 'آسمان بنفش ظلمانی و طاق سنگی بی‌ستاره',
      groundColor: '#120b24',
      groundAccentColor: '#311b52',
      groundLabel: 'دالان‌های ابسیدین صیقلی و کرانه‌های گدازه ارغوانی',
      hazardType: 'molten_river',
      hazardName: 'رودخانه مذاب نفرین‌شده',
      hazardDescription:
        'جریان خروشان ماگمای ارغوانی از میان دالان‌ها می‌گذرد؛ امواج سوزان آن زمین را می‌شکافد و بخار سمی و توهم‌زای آن توان جادویی جنگجویان را می‌مکد.',
      atmosphereNote: 'صدای جوشش آهسته رودخانه مذاب، پژواک گام‌های نامرئی و مه سرد بنفش',
    },
    demonBoss: {
      name: 'نُکتیس سایه‌بان',
      title: 'شکارچی ارواح گمشده',
      race: 'شیطان سایه',
      lore:
        'نُکتیس زمانی کاهنه نگهبان فانوس‌های عالم برزخ بود؛ اما برای آنکه سایه‌ها را به فرمان خود درآورد، آخرین فانوس را در رودخانه مذاب انداخت. از آن روز بدنش در تاریکی حل شد و چشمان بنفشش تنها نوری است که پیش از مرگ در این دالان‌ها دیده می‌شود.',
      specialPowerName: 'جزر و مد مذاب سایه',
      specialPowerDescription:
        'نور میدان نبرد را می‌بلعد، امواج رودخانه مذاب را به سمت خط دشمن می‌کشاند و با ضربه‌های شبح‌وار داس خود بخشی از نیروی حریف را جذب می‌کند.',
      guardianLegionLore:
        'شیاطین سایه بی‌صدا با شنل‌های مه‌آلود و داس‌های ارغوانی که از دل تاریکی کنار رودخانه مذاب حمله می‌کنند.',
      power: 185,
    },
    lightingColor: '#a855f7',
    fogColor: '#1e1035',
    skyColor: '#110822',
    groundLowColor: '#120b24',
    groundHighColor: '#311b52',
    lavaColor: '#9333ea',
    fireColor: '#c084fc',
    accentColor: '#e9d5ff',
    demonType: 'shadow_demon',
    demonLabel: 'شیاطین سایه',
    bossName: 'نُکتیس سایه‌بان',
    bossTitle: 'شکارچی ارواح گمشده',
    bossRace: 'شیطان سایه',
    bossPower: 185,
    minionCount: 30,
    reward: {
      gold: 700,
      diamonds: 16,
      energy: 210,
      power: 90,
      heroPowerBonus: 6,
      keyName: 'کلید طبقه ۴: جنگل درختان سوخته',
    },
  },
  {
    layerNumber: 4,
    name: 'جنگل درختان سوخته و زمزمه‌های شوم',
    subtitle: 'طبقه چهارم · بیشه خاکسترین سایه‌ها',
    description:
      'هزارتویی از شاخه‌های ذغال‌شده و چشمه‌های گدازه ارغوانی که شیاطین سایه در آن کمین کرده‌اند.',
    storyLore:
      'این بیشه روزگاری باغی مقدس در دنیای فانیان بود که به نفرین حسادت از ریشه کنده شد و به اعماق جهنم فرو رفت. ریشه‌های باستانی آن به جای آب، گدازه ارغوانی نوشیدند و هر تنه ذغال‌شده اکنون روح یک خائن، دروغ‌گو یا حسود را در چوب سوزان خود حبس کرده است؛ شاخه‌ها در باد می‌لرزند و حسرت‌های ابدی را زمزمه می‌کنند. وِسپِر بانوی سایه، ملکه بی‌تاج این بیشه، بر تارهایی از اخگر و دود فرمان می‌راند.',
    imprisonedSouls:
      'حسودان، دروغ‌گویان و توطئه‌گرانی که روحشان در تنه درختان ذغال‌شده گره خورده است',
    environmentConfig: {
      skyColor: '#180519',
      skyLabel: 'آسمان زرشکی‌تیره مملو از شراره‌های صورتی‌ارغوانی',
      groundColor: '#1b091c',
      groundAccentColor: '#4a1942',
      groundLabel: 'خاک ذغال‌سیاه و ریشه‌های گداخته درهم‌تنیده',
      hazardType: 'whispering_cinders',
      hazardName: 'بادهای اخگر و زمزمه‌های شوم',
      hazardDescription:
        'نسیم سوزان از میان شاخه‌های سوخته می‌گذرد، اخگرهای زنده می‌پراکند و زمزمه‌های توهم‌زا تمرکز و آرایش نیروهای مهاجم را بر هم می‌زند.',
      atmosphereNote: 'خش‌خش شاخه‌های زغالی، نجواهای مرموز از درون درختان و درخشش چشمه‌های ارغوانی',
    },
    demonBoss: {
      name: 'وِسپِر بانوی سایه',
      title: 'ملکه بیشه نفرین‌شده',
      race: 'شیطان سایه',
      lore:
        'وِسپِر ساحره‌ای بود که برای شنیدن راز دل پادشاهان، جنگلی کامل را قربانی طلسم سایه کرد. درختان سوخته به جای فرمان‌برداری، او را با خود به دوزخ کشیدند و به ملکه ابدی هزارتوی زمزمه‌ها تبدیل کردند.',
      specialPowerName: 'تار و پود زمزمه مرگ',
      specialPowerDescription:
        'ریشه‌های اخگرین را از زیر خاک بیرون می‌کشد و با پژواک زمزمه‌های نفرین‌شده، سپر دفاعی قهرمانان را شکاف داده و آسیب سایه‌ای سنگینی وارد می‌کند.',
      guardianLegionLore:
        'کمینی از شیاطین سایه جنگل‌نشین که همچون اشباح میان تنه‌های سوخته ناپدید می‌شوند و از پشت ضربه می‌زنند.',
      power: 245,
    },
    lightingColor: '#ec4899',
    fogColor: '#2d0b28',
    skyColor: '#180519',
    groundLowColor: '#1b091c',
    groundHighColor: '#4a1942',
    lavaColor: '#db2777',
    fireColor: '#f472b6',
    accentColor: '#fbcfe8',
    demonType: 'shadow_demon',
    demonLabel: 'شیاطین سایه',
    bossName: 'وِسپِر بانوی سایه',
    bossTitle: 'ملکه بیشه نفرین‌شده',
    bossRace: 'شیطان سایه',
    bossPower: 245,
    minionCount: 36,
    reward: {
      gold: 950,
      diamonds: 22,
      energy: 270,
      power: 120,
      heroPowerBonus: 7,
      keyName: 'کلید طبقه ۵: سیاهچال زنجیرها',
    },
  },
  {
    layerNumber: 5,
    name: 'سیاهچال زنجیرها و کوره‌های ابدی',
    subtitle: 'طبقه پنجم · زندان غول‌های کهن',
    description:
      'صدای برخورد زنجیرهای گداخته در میان ستون‌های آتش طنین‌انداز است؛ غول‌های زنجیرشده نگهبان این سیاهچال‌اند.',
    storyLore:
      'برای به بند کشیدن تایتان‌های نخستینی که حتی شمشیر آسمان یارای نابودی‌شان را نداشت، زندان‌بانان کهن این سیاهچال را از استخوان کوه‌ها و زنجیرهای گداخته بنا کردند. ستمگرانِ تاج‌دار و غول‌های سرکش در قفس‌های آویخته بر فراز کوره‌های بی‌پایان زندانی‌اند و وزن هر حلقه زنجیر، برابر با ناله هزاران اسیر است. کرونوس زنجیری، زندان‌بان بی‌رحم اعماق، حلقه‌های آتشین را بر شانه‌های عظیم خود می‌کشد و نگهبان کلید طبقه ششم است.',
    imprisonedSouls:
      'ستمگران تاج‌دار، برده‌داران ظالم و غول‌های سرکش عهد باستان در بند زنجیرهای آتشین',
    environmentConfig: {
      skyColor: '#1a0c05',
      skyLabel: 'سقف سیاهچال کهربایی با زنجیرهای آویخته در دود',
      groundColor: '#1c120d',
      groundAccentColor: '#4f2c17',
      groundLabel: 'سنگفرش آهن‌کوب‌شده و گودال‌های کوره ابدی',
      hazardType: 'searing_chains',
      hazardName: 'زنجیرهای گداخته و موج گرمای کوره',
      hazardDescription:
        'زنجیرهای عظیم و سرخ‌شده از سقف سیاهچال فرود می‌آیند و بخار سوزان کوره‌های کف زمین، حرکت لشکرها را دشوار و فرساینده می‌کند.',
      atmosphereNote: 'چکاچک فلزات سنگین، غرش کوره‌های کهربایی و لرزش ستون‌های سنگی',
    },
    demonBoss: {
      name: 'کرونوس زنجیری',
      title: 'زندان‌بان اعماق آتش',
      race: 'غول زنجیرشده',
      lore:
        'کرونوس خود نخستین تایتانی بود که در این طبقه به زنجیر کشیده شد؛ اما به جای تسلیم، زنجیرهایش را به سلاح تبدیل کرد، زندان‌بانان پیشین را درهم کوبید و از ارباب تاریکی مقام فرمانروایی سیاهچال را گرفت.',
      specialPowerName: 'حکم زنجیر ابدی',
      specialPowerDescription:
        'زنجیرهای گداخته را به گرد میدان می‌چرخاند، خط مقدم دشمن را درهم می‌کوبد و با شوک موج آتشین، سرعت حمله حریفان را کاهش می‌دهد.',
      guardianLegionLore:
        'غول‌های زنجیرشده سنگین‌زره که با طوق‌های فلزی گداخته و پتک‌های سیاهچالی از گذرگاه‌ها دفاع می‌کنند.',
      power: 320,
    },
    lightingColor: '#f59e0b',
    fogColor: '#2e1608',
    skyColor: '#1a0c05',
    groundLowColor: '#1c120d',
    groundHighColor: '#4f2c17',
    lavaColor: '#ea580c',
    fireColor: '#fbbf24',
    accentColor: '#fde68a',
    demonType: 'chained_giant',
    demonLabel: 'غول‌های زنجیرشده',
    bossName: 'کرونوس زنجیری',
    bossTitle: 'زندان‌بان اعماق آتش',
    bossRace: 'غول زنجیرشده',
    bossPower: 320,
    minionCount: 42,
    reward: {
      gold: 1300,
      diamonds: 28,
      energy: 340,
      power: 155,
      heroPowerBonus: 9,
      keyName: 'کلید طبقه ۶: میدان گدازه سیاه',
    },
  },
  {
    layerNumber: 6,
    name: 'میدان گدازه سیاه و طوفان سایه',
    subtitle: 'طبقه ششم · رزمگاه خشم بی‌امان',
    description:
      'دریاچه‌های گسترده ماگمای تیره در زیر طوفان سایه می‌خروشند و غول‌های زنجیرشده سنگین‌اسلحه با پتک‌های آتشین زمین را می‌لرزانند.',
    storyLore:
      'پس از نبرد خونین هفت سپاه سقوط‌کرده، کینه‌ای چنان تاریک در آسمان زیرین متراکم شد که زخمی ابدی گشود و طوفان سایه را بر فراز دریاچه‌های ماگمای سیاه رها ساخت. در این رزمگاه نفرین‌شده، سربازان بی‌رحم، تایتان‌های مغلوب و فرماندهان خون‌ریز زندانی‌اند که تا ابد در دل گردباد تاریکی با سایه خشم خود می‌جنگند. گولیاث دوزخی، تایتان شکست‌ناپذیری که زرهش از ماگمای سیاه ریخته شده، بر این میدان خون و طوفان فرمانروایی می‌کند.',
    imprisonedSouls:
      'سربازان بی‌رحم، تایتان‌های شکست‌خورده و فرماندهانی که به جنگ بی‌پایان سوگند خورده بودند',
    environmentConfig: {
      skyColor: '#120406',
      skyLabel: 'آسمان قیرگون و گرداب‌های خونین طوفان سایه',
      groundColor: '#14080a',
      groundAccentColor: '#3f1116',
      groundLabel: 'دشت ماگمای سیاه و صخره‌های شکسته رزمگاه',
      hazardType: 'shadow_storm',
      hazardName: 'طوفان سایه و آذرخش سرخ',
      hazardDescription:
        'تندبادهای سیاه و تیغه‌های متراکم سایه در سراسر رزمگاه می‌پیچند، آذرخش‌های سرخ بر زمین می‌کوبند و اراده نیروهای ضعیف را در هم می‌شکنند.',
      atmosphereNote: 'زوزه سهمگین طوفان سایه، غرش رعد سرخ و لرزش زمین زیر گام تایتان‌ها',
    },
    demonBoss: {
      name: 'گولیاث دوزخی',
      title: 'تایتان شکست‌ناپذیر',
      race: 'غول زنجیرشده',
      lore:
        'گولیاث زمانی قهرمان هفت دژ باستانی بود که برای پیروزی در آخرین جنگ، قلب خود را با ماگمای سیاه عوض کرد. او هرگز در نبرد شکست نخورد، اما طوفان سایه او و لشکرش را یکجا به طبقه ششم بلعید تا نگهبان ابدی رزمگاه شوند.',
      specialPowerName: 'گردباد پتک و سایه',
      specialPowerDescription:
        'طوفان سایه را دور پتک دوزخی خود متراکم می‌کند و با فرود آوردن آن بر زمین، موجی از تیغه‌های تاریکی و ماگمای سیاه به سوی کل ارتش دشمن می‌فرستد.',
      guardianLegionLore:
        'غول‌های رزمجوی سنگین‌اسلحه و جنگجویان زنجیری که در قلب طوفان سایه بی‌هراس می‌تازند.',
      power: 410,
    },
    lightingColor: '#dc2626',
    fogColor: '#26080c',
    skyColor: '#120406',
    groundLowColor: '#14080a',
    groundHighColor: '#3f1116',
    lavaColor: '#dc2626',
    fireColor: '#ef4444',
    accentColor: '#fda4af',
    demonType: 'chained_giant',
    demonLabel: 'غول‌های زنجیرشده',
    bossName: 'گولیاث دوزخی',
    bossTitle: 'تایتان شکست‌ناپذیر',
    bossRace: 'غول زنجیرشده',
    bossPower: 410,
    minionCount: 48,
    reward: {
      gold: 1700,
      diamonds: 36,
      energy: 420,
      power: 200,
      heroPowerBonus: 11,
      keyName: 'کلید طبقه ۷: قلعه ابسیدین',
    },
  },
  {
    layerNumber: 7,
    name: 'قلعه ابسیدین و لشکر اهریمن',
    subtitle: 'طبقه هفتم · دژ گارد سلطنتی تاریکی',
    description:
      'آخرین سد پیش از تختگاه ارباب تاریکی؛ شیاطین سایه اشرافی در کنار ستون‌های آتش نیلگون به نگهبانی ایستاده‌اند.',
    storyLore:
      'دیوارهای این قلعه خشت به خشت از اشک‌های ابسیدین یک خورشیدِ در حال مرگ ساخته شد تا آخرین دژ پیش از قلب جهنم باشد. در تالارهای خاموش و سرد آن، کاهنان تاریکی، شوالیه‌های سقوط‌کرده و پادشاهان مغروری زندانی‌اند که روح خود را به بهای جاودانگی به گارد سلطنتی دوزخ فروختند. بِلیال سردار سایه‌ها، فرمانده اشرافی و زیرک این دژ، بر فراز برج‌های نیلگون می‌ایستد و هیچ فاتحی را بی‌آزمون خون به طبقه هشتم راه نمی‌دهد.',
    imprisonedSouls:
      'کاهنان تاریکی، شوالیه‌های پیمان‌فروش و اشراف مغرور اسیر در تالارهای ابسیدین',
    environmentConfig: {
      skyColor: '#09071a',
      skyLabel: 'آسمان نیلگون عمیق با خورشید کسوف‌زده سیاه',
      groundColor: '#09091a',
      groundAccentColor: '#1e1b4b',
      groundLabel: 'سنگفرش شیشه‌ای ابسیدین و باروهای آتش نیلگون',
      hazardType: 'obsidian_eclipse',
      hazardName: 'کسوف ابسیدین و آذرخش نیلگون',
      hazardDescription:
        'پرتوهای سرد کسوف بر برج‌های شیشه‌ای می‌تابد و آذرخش‌های نیلگون که از ستون‌های دژ ساطع می‌شود، سپرهای جادویی را سست و شکننده می‌کند.',
      atmosphereNote: 'سکوت سنگین دژ سلطنتی، وزش باد سرد نیلگون و طنین گام‌های منظم گارد ابسیدین',
    },
    demonBoss: {
      name: 'بِلیال سردار سایه‌ها',
      title: 'فرمانده گارد ابسیدین',
      race: 'شیطان سایه',
      lore:
        'بِلیال معمار و شمشیرزن ارشد دربار تاریکی است؛ می‌گویند تیغه نیلگون او از تکه‌ای از همان کسوف ابدی تراشیده شده که زمان را در قلعه ابسیدین منجمد کرده است. او تنها کسی است که مهر دروازه تختگاه ارباب تاریکی را در دست دارد.',
      specialPowerName: 'تیغه کسوف ابسیدین',
      specialPowerDescription:
        'فضا را با برش‌های نیلگون می‌شکافد، از میان زره و سپر عبور می‌کند و سایه‌های دوگانه خود را برای حمله هم‌زمان به قهرمانان احضار می‌نماید.',
      guardianLegionLore:
        'شیاطین سایه اشرافی و شوالیه‌های گارد ابسیدین که با نظم نظامی و تیغه‌های آتش نیلگون می‌جنگند.',
      power: 520,
    },
    lightingColor: '#6366f1',
    fogColor: '#12102e',
    skyColor: '#09071a',
    groundLowColor: '#09091a',
    groundHighColor: '#1e1b4b',
    lavaColor: '#7c3aed',
    fireColor: '#818cf8',
    accentColor: '#c7d2fe',
    demonType: 'shadow_demon',
    demonLabel: 'شیاطین سایه',
    bossName: 'بِلیال سردار سایه‌ها',
    bossTitle: 'فرمانده گارد ابسیدین',
    bossRace: 'شیطان سایه',
    bossPower: 520,
    minionCount: 56,
    reward: {
      gold: 2300,
      diamonds: 48,
      energy: 520,
      power: 260,
      heroPowerBonus: 14,
      keyName: 'کلید طبقه ۸: تختگاه ارباب تاریکی',
    },
  },
  {
    layerNumber: 8,
    name: 'تختگاه ارباب تاریکی و دریاچه گدازه',
    subtitle: 'طبقه هشتم · قلب تپنده دوزخ',
    description:
      'عمیق‌ترین نقطه جهنم؛ دریاچه جوشان گدازه طلایی-سرخ، ستون‌های آتش سهمگین و تختگاه ابسیدین ارباب تاریکی در انتظار فاتح نهایی است.',
    storyLore:
      'در ژرف‌ترین نقطه هستی، جایی که نخستین جرقه طغیان علیه افلاک زبانه کشید، این دریاچه ابدی از گدازه طلایی-سرخ پدید آمد و در مرکز آن تختگاهی از ابسیدین و آتش جاویدان سر برآورد. در پیرامون این تختگاه، کهن‌ترین پادشاهان سقوط‌کرده عوالم فراموش‌شده و ارواح پیمان‌خون در حلقه‌ای از شعله خاموش‌نشدنی زندانی‌اند و تنها یک اراده را می‌شناسند. لُرد اینفِرنو، فرمانروای مطلق هشت طبقه جهنم، بر این تختگاه آتشین تکیه زده و منتظر فاتحی است که جرئت به چالش کشیدن تاج دوزخ را داشته باشد.',
    imprisonedSouls:
      'پادشاهان سقوط‌کرده عوالم فراموش‌شده و نگهبانان پیمان‌خون اسیر در شعله جاویدان',
    environmentConfig: {
      skyColor: '#190307',
      skyLabel: 'آسمان یاقوتی-سیاه درخشان از تاج آتش طلایی',
      groundColor: '#1a0609',
      groundAccentColor: '#4c0519',
      groundLabel: 'سکوهای ابسیدین سلطنتی در میان دریاچه گدازه جوشان',
      hazardType: 'fiery_throne',
      hazardName: 'تختگاه آتشین و دریاچه گدازه سلطنتی',
      hazardDescription:
        'تختگاه ارباب تاریکی پیوسته موج‌های آتش طلایی-سرخ و شراره‌های سهمگین در سراسر میدان می‌پراکند و هر نبردی را به آزمونی مرگبار در قلب کوره دوزخ بدل می‌سازد.',
      atmosphereNote: 'تپش سهمگین قلب دوزخ، غرش دریاچه گدازه و هاله سوزان تاج معلق',
    },
    demonBoss: {
      name: 'لُرد اینفِرنو (ارباب تاریکی)',
      title: 'فرمانروای مطلق هشت طبقه جهنم',
      race: 'ارباب تاریکی',
      lore:
        'لُرد اینفِرنو نخستین آفریده آتش بود که از فرمان آسمان سر پیچید و با سقوط خود، هر هشت طبقه دوزخ را یکی پس از دیگری شکل داد. قدرت تمام فرمانروایان هفت طبقه پیشین از شعله تاج معلق او سرچشمه می‌گیرد و شکست او، سرنوشت سراسر جهان زیرین را دگرگون می‌کند.',
      specialPowerName: 'داوری تختگاه آتشین',
      specialPowerDescription:
        'خشم هر هشت طبقه جهنم را از خاکستر تا طوفان سایه فرامی‌خواند و موجی سهمگین از آتش طلایی-سرخ را بر سراسر میدان نبرد فرو می‌ریزد.',
      guardianLegionLore:
        'گارد سلطنتی دوزخ شامل نیرومندترین غول‌های زنجیرشده و فرماندهان آتشین که پیرامون تختگاه حلقه زده‌اند.',
      power: 680,
    },
    lightingColor: '#f43f5e',
    fogColor: '#36070f',
    skyColor: '#190307',
    groundLowColor: '#1a0609',
    groundHighColor: '#4c0519',
    lavaColor: '#fb7185',
    fireColor: '#fde047',
    accentColor: '#fef08a',
    demonType: 'chained_giant',
    demonLabel: 'غول‌های زنجیرشده و گارد دوزخ',
    bossName: 'لُرد اینفِرنو (ارباب تاریکی)',
    bossTitle: 'فرمانروای مطلق هشت طبقه جهنم',
    bossRace: 'ارباب تاریکی',
    bossPower: 680,
    minionCount: 70,
    reward: {
      gold: 3500,
      diamonds: 80,
      energy: 800,
      power: 380,
      heroPowerBonus: 20,
      keyName: 'تاج فرمانروایی هشت طبقه جهنم',
    },
  },
];

export function getHellLayerByNumber(layerNumber: number): HellLayerSpec {
  const clamped = Math.max(1, Math.min(8, Math.round(layerNumber)));
  return HELL_LAYERS[clamped - 1] ?? HELL_LAYERS[0];
}

const HELL_SEED_EXACT_IDS = new Set([
  'seed_31',
  'seed_34',
  'seed_35',
  'seed_36',
  'seed_93',
  'seed_99',
  'shadow',
  'apocalyptic',
]);

export function isHellSeedSkin(seedSkin?: SeedSkin | null): boolean {
  if (!seedSkin) return false;
  if (HELL_SEED_EXACT_IDS.has(seedSkin.id)) return true;
  const text = `${seedSkin.id} ${seedSkin.title} ${seedSkin.category} ${seedSkin.description}`.toLowerCase();
  return (
    text.includes('جهنم') ||
    text.includes('دوزخ') ||
    text.includes('زیرین') ||
    text.includes('ارواح') ||
    text.includes('نفرین') ||
    text.includes('تاریکی') ||
    text.includes('خاکستر')
  );
}

/** Canonical world XZ coordinates of the Hell Rift entrance on the planet map. */
export const HELL_RIFT_X = -420;
export const HELL_RIFT_Z = 260;
