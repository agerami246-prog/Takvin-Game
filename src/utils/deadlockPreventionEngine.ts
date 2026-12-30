import { evaluateCityWaterBalance } from './waterMillEconomyEngine';

export const FAMINE_RESOLUTION_HINT_FA =
  'برای رفع قحطی، مزرعه یا نانوایی بساز یا ارتقا بده.' as const;

export type DeadlockSeverity = 'warning' | 'critical';

export type DeadlockActionKey =
  | 'build'
  | 'market'
  | 'council'
  | 'hunter_guild'
  | 'hall_of_laws'
  | 'evolution';

export interface DeadlockAlert {
  id: string;
  severity: DeadlockSeverity;
  titleFa: string;
  diagnosisFa: string;
  actionLabelFa: string;
  actionKey: DeadlockActionKey;
  priority: number;
}

export interface EvaluateDeadlockAlertsParams {
  food?: number;
  water?: number;
  waterMillCount?: number;
  waterMillAvgLevel?: number;
  gold?: number;
  population?: number;
  happiness?: number;
  security?: number;
  armyPower?: number;
  activeLawsCount?: number;
  day?: number;
  snoozedIds?: readonly string[];
}

export interface EvaluateDeadlockAlertsResult {
  activeAlert: DeadlockAlert | null;
  totalDetected: number;
}

function finiteNonNegativeOrNull(value: number | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return Math.max(0, value);
}

function finiteClampedPercentOrNull(value: number | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return Math.min(100, Math.max(0, value));
}

export function evaluateDeadlockAlerts(
  params?: EvaluateDeadlockAlertsParams,
): EvaluateDeadlockAlertsResult {
  const food = finiteNonNegativeOrNull(params?.food);
  const water = finiteNonNegativeOrNull(params?.water);
  const waterMillCount = finiteNonNegativeOrNull(params?.waterMillCount) ?? 0;
  const waterMillAvgLevel =
    typeof params?.waterMillAvgLevel === 'number' && Number.isFinite(params.waterMillAvgLevel)
      ? params.waterMillAvgLevel
      : 1;
  const gold = finiteNonNegativeOrNull(params?.gold);
  const population = finiteNonNegativeOrNull(params?.population);
  const happiness = finiteClampedPercentOrNull(params?.happiness);
  const security = finiteClampedPercentOrNull(params?.security);
  const armyPower = finiteNonNegativeOrNull(params?.armyPower);
  const activeLawsCount = finiteNonNegativeOrNull(params?.activeLawsCount);
  const rawDay = finiteNonNegativeOrNull(params?.day);
  const day = rawDay === null ? null : Math.max(1, Math.floor(rawDay));

  const effectivePop = population ?? 0;
  const effectiveDay = day ?? 1;

  const detected: DeadlockAlert[] = [];

  // 1. Food shortage vs population (Build / Farming infrastructure)
  if (food !== null) {
    const criticalFoodFloor = Math.max(8, effectivePop * 0.5);
    const warningFoodFloor = Math.max(20, effectivePop * 1.4);

    if (food <= criticalFoodFloor || (effectivePop >= 10 && food < effectivePop * 0.6)) {
      detected.push({
        id: 'deadlock_food_critical',
        severity: 'critical',
        titleFa: 'خطر قحطی و کمبود غذا',
        diagnosisFa: FAMINE_RESOLUTION_HINT_FA,
        actionLabelFa: 'ساخت مزرعه یا نانوایی',
        actionKey: 'build',
        priority: 100,
      });
    } else if (food < warningFoodFloor) {
      detected.push({
        id: 'deadlock_food_warning',
        severity: 'warning',
        titleFa: 'هشدار کاهش ذخیره غذا',
        diagnosisFa: FAMINE_RESOLUTION_HINT_FA,
        actionLabelFa: 'ساخت مزرعه یا نانوایی',
        actionKey: 'build',
        priority: 82,
      });
    }
  }

  // 2. Water shortage vs population (Build / Water Mill infrastructure)
  if (water !== null) {
    const waterBalance = evaluateCityWaterBalance(
      effectivePop,
      waterMillCount,
      waterMillAvgLevel,
      water,
    );
    const effectiveWaterSupply = waterBalance.supply;
    const criticalWaterFloor = effectivePop >= 30 ? Math.min(18, effectivePop * 0.25) : 10;
    const warningWaterFloor = effectivePop >= 40 ? Math.min(24, effectivePop * 0.35) : 18;

    if (waterBalance.isCrisis || effectiveWaterSupply <= criticalWaterFloor) {
      detected.push({
        id: 'deadlock_water_critical',
        severity: 'critical',
        titleFa: 'بحران کم‌آبی مستعمره',
        diagnosisFa: 'منابع آب برای جمعیت فعلی کافی نیست و رشد شهر در آستانه توقف است.',
        actionLabelFa: 'ساخت آسیاب و تأمین آب',
        actionKey: 'build',
        priority: 96,
      });
    } else if (effectiveWaterSupply < warningWaterFloor) {
      detected.push({
        id: 'deadlock_water_warning',
        severity: 'warning',
        titleFa: 'هشدار افت منابع آب',
        diagnosisFa: 'ذخیره آب رو به کاهش است؛ زیرساخت آبیاری شهر را پیش از خشکسالی تقویت کنید.',
        actionLabelFa: 'تقویت منابع آب',
        actionKey: 'build',
        priority: 78,
      });
    }
  }

  // 3. Treasury depletion (Market / Trade liquidity)
  if (gold !== null) {
    if (gold < 30) {
      detected.push({
        id: 'deadlock_gold_critical',
        severity: 'critical',
        titleFa: 'بحران تهی‌شدن خزانه',
        diagnosisFa: 'طلای خزانه برای ساخت‌وساز ناکافی است؛ با فروش منابع نقدینگی فوری بسازید.',
        actionLabelFa: 'ورود به بازار شهر',
        actionKey: 'market',
        priority: 92,
      });
    } else if (gold < 80) {
      detected.push({
        id: 'deadlock_gold_warning',
        severity: 'warning',
        titleFa: 'هشدار افت نقدینگی خزانه',
        diagnosisFa: 'موجودی طلا پایین آمده است؛ مبادله در بازار از قفل‌شدن توسعه جلوگیری می‌کند.',
        actionLabelFa: 'مدیریت تجارت در بازار',
        actionKey: 'market',
        priority: 72,
      });
    }
  }

  // 4. Critically low happiness / tax unrest (Council Hall policies)
  if (happiness !== null) {
    if (happiness < 30) {
      detected.push({
        id: 'deadlock_happiness_critical',
        severity: 'critical',
        titleFa: 'خطر شورش و افت شدید رضایت',
        diagnosisFa: 'رضایت شهروندان سقوط کرده و فشار مالیاتی چرخه تولید را قفل می‌کند.',
        actionLabelFa: 'اصلاح فرمان در شورا',
        actionKey: 'council',
        priority: 90,
      });
    } else if (happiness < 48) {
      detected.push({
        id: 'deadlock_happiness_warning',
        severity: 'warning',
        titleFa: 'هشدار نارضایتی شهروندان',
        diagnosisFa: 'روحیه شهر رو به افت است؛ سیاست حمایتی شورا بهره‌وری را برمی‌گرداند.',
        actionLabelFa: 'تنظیم سیاست در شورا',
        actionKey: 'council',
        priority: 70,
      });
    }
  }

  // 5. Weak security or underpowered army (Hunter Guild contracts & recruitment)
  if (security !== null || armyPower !== null) {
    const isSecurityCritical = security !== null && security < 30;
    const isArmyCritical = armyPower !== null && effectiveDay >= 3 && armyPower < 25;
    const isSecurityWarning = security !== null && security < 50;
    const isArmyWarning = armyPower !== null && effectiveDay >= 4 && armyPower < 60;

    if (isSecurityCritical || isArmyCritical) {
      detected.push({
        id: 'deadlock_security_critical',
        severity: 'critical',
        titleFa: 'تهدید امنیتی و ضعف دفاعی',
        diagnosisFa: 'امنیت یا توان نظامی بسیار پایین است و یورش باندها پیشرفت را متوقف می‌کند.',
        actionLabelFa: 'تقویت نیرو در صنف شکارچیان',
        actionKey: 'hunter_guild',
        priority: 86,
      });
    } else if (isSecurityWarning || isArmyWarning) {
      detected.push({
        id: 'deadlock_security_warning',
        severity: 'warning',
        titleFa: 'هشدار شکنندگی امنیت شهر',
        diagnosisFa: 'قدرت دفاعی با رشد شهر هم‌تراز نیست؛ جذب نیرو و قرارداد شکار را فعال کنید.',
        actionLabelFa: 'گشودن صنف شکارچیان',
        actionKey: 'hunter_guild',
        priority: 66,
      });
    }
  }

  // 6. Stalled Dao law progression (Hall of Laws)
  if (activeLawsCount !== null && day !== null && day >= 5 && activeLawsCount === 0) {
    detected.push({
      id: 'deadlock_laws_stalled',
      severity: 'warning',
      titleFa: 'توقف در گشایش قوانین دائو',
      diagnosisFa: 'با گذشت چند روز هنوز قانون کیهانی فعال نشده و سقف جهش تمدن بسته مانده است.',
      actionLabelFa: 'ورود به تالار قوانین',
      actionKey: 'hall_of_laws',
      priority: 60,
    });
  }

  // 7. Demographic / evolution stagnation despite time elapsed (Evolution overview)
  if (day !== null && population !== null && day >= 10 && population < 15) {
    detected.push({
      id: 'deadlock_evolution_stalled',
      severity: 'warning',
      titleFa: 'رکود مسیر تکامل تمدن',
      diagnosisFa: 'رشد جمعیت طی روزهای اخیر متوقف شده است؛ گلوگاه ارتقای سیاره را بررسی کنید.',
      actionLabelFa: 'بررسی نمای تکامل',
      actionKey: 'evolution',
      priority: 52,
    });
  }

  const snoozedSet = new Set<string>();
  if (Array.isArray(params?.snoozedIds)) {
    for (const id of params.snoozedIds) {
      if (typeof id === 'string' && id.trim().length > 0) {
        snoozedSet.add(id);
      }
    }
  }

  const actionable = detected.filter((alert) => !snoozedSet.has(alert.id));
  if (actionable.length === 0) {
    return {
      activeAlert: null,
      totalDetected: 0,
    };
  }

  actionable.sort((a, b) => {
    if (b.priority !== a.priority) {
      return b.priority - a.priority;
    }
    return a.id.localeCompare(b.id);
  });

  return {
    activeAlert: actionable[0],
    totalDetected: actionable.length,
  };
}
