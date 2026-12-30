/**
 * TakvinGenesisAI — Pure Persian Narrative Dictionary
 *
 * - Pure TypeScript, SSR-safe, zero DOM/WebGL/eval dependencies.
 * - Translates every structural AI key (cosmic schools, ranks, planetary constraints,
 *   creature archetypes, tactics, emergent buildings, reactive jobs, failure reasons,
 *   and HITL proposals) into concise, natural Persian (fa-IR) player-facing text.
 * - ZERO Latin letters, raw internal keys, or developer jargon appear in returned copy.
 */

import type {
  AiActionProposal,
  ChronicleArcType,
  ChronicleEventKey,
  CosmicSchoolId,
  CulturalTendencyKey,
  DiplomacyStance,
  DiplomaticEventType,
  CraftingStageKey,
  FaunaBehaviorState,
  FaunaLayer,
  KoppenClimateId,
  MythicalState,
  WeaponArchetypeKey,
  WeaponMaterialKey,
  WeaponTier,
  WeaponWeaknessKey,
  WorkshopStationKey,
  WorkshopToolKey,
  WorkshopType,
  WorkshopWorkerStateKey,
  DevTraceEvent,
  ThermalTier,
  WhitelistedAiAction,
} from './types';

export interface TranslatedTitleDescFa {
  readonly titleFa: string;
  readonly descriptionFa: string;
}

export interface TranslatedProposalCardFa {
  readonly kindLabelFa: string;
  readonly titleFa: string;
  readonly bodyFa: string;
  readonly benefitFa: string;
  readonly upkeepFa: string;
}

const COSMIC_SCHOOL_FA: Readonly<Record<CosmicSchoolId, string>> = Object.freeze({
  0: 'علم',
  1: 'اسطوره',
  2: 'عرفان',
  3: 'جادو',
});

const HUNTER_RANK_FA: Readonly<Record<string, string>> = Object.freeze({
  F: 'تازه‌کار انجمن',
  E: 'ردیاب دشت‌ها',
  D: 'نگهبان مرزها',
  C: 'شکارچی نقره‌ای',
  B: 'سلحشور کارکشته',
  A: 'استاد شکارچیان',
  S: 'اسطوره انجمن',
});

const PLANETARY_CONSTRAINT_FA: Readonly<Record<string, TranslatedTitleDescFa>> = Object.freeze({
  constraint_high_gravity: Object.freeze({
    titleFa: 'گرانش سنگین سیاره',
    descriptionFa: 'وزن تجهیزات و نیروها بالا می‌رود؛ استقامت و گام‌های استوار سرنوشت‌ساز است.',
  }),
  constraint_low_gravity: Object.freeze({
    titleFa: 'گرانش سبک سیاره',
    descriptionFa: 'جهش‌ها بلندتر و کنترل مسیر دشوارتر می‌شود؛ دقت در فرود ضروری است.',
  }),
  constraint_thin_atmosphere: Object.freeze({
    titleFa: 'هوای رقیق و کم‌فشار',
    descriptionFa: 'نفس کشیدن و پرواز دشوار است؛ نبردهای زمینی و حفظ توان اهمیت دارد.',
  }),
  constraint_extreme_heat: Object.freeze({
    titleFa: 'گرمای سوزان سطح',
    descriptionFa: 'تابش شدید گرما فشار زیادی بر بدن وارد می‌کند؛ سپر گرمایی و سرعت عمل لازم است.',
  }),
  constraint_extreme_cold: Object.freeze({
    titleFa: 'سرمای گزنده یخبندان',
    descriptionFa: 'یخبندان تحرک را کند می‌سازد؛ گرم‌نگه‌داشتن نیروها اولویت اصلی است.',
  }),
  constraint_viscous_fluid: Object.freeze({
    titleFa: 'آب‌های غلیظ و سنگین',
    descriptionFa: 'حرکت در آبراهه‌ها و باتلاق‌ها بسیار کند می‌شود؛ مسیرهای خشک را برگزینید.',
  }),
  constraint_seismic_instability: Object.freeze({
    titleFa: 'لرزه‌های پی‌درپی زمین',
    descriptionFa: 'بستر زمین ناپایدار است؛ هنگام نبرد از دامنه‌های شیب‌دار فاصله بگیرید.',
  }),
  constraint_origin_surge: Object.freeze({
    titleFa: 'فوران انرژی آغازین',
    descriptionFa: 'قدرت مکتب‌ها در این سیاره تشدید می‌شود؛ بهره‌گیری درست از برتری مکتب کلیدی است.',
  }),
});

const CREATURE_ARCHETYPE_FA: Readonly<Record<string, string>> = Object.freeze({
  creature_arch_strider: 'گام‌بلند دشت‌های کهن',
  creature_arch_bastion_shell: 'سخت‌پوست دژنشین',
  creature_arch_prism_stalker: 'سایه‌رو منشوری',
  creature_arch_cinder_drake: 'اژدر خاکستر و آتش',
  creature_arch_glacier_hound: 'گرگ یخ‌زده قله‌ها',
  creature_arch_reed_glider: 'بال‌سبک نیزارهای آبی',
  creature_arch_monolith_stag: 'گوزن سنگ‌پیکر کوهستان',
  creature_arch_aether_moth: 'شاپرک نورانی اثیر',
});

const TACTIC_FA: Readonly<Record<string, string>> = Object.freeze({
  tactic_rank_f_direct_charge: 'یورش مستقیم و بی‌مهابا به هدف.',
  tactic_rank_e_pair_pressure: 'فشار هماهنگ جفت شکارچی با پشتیبانی از دور.',
  tactic_rank_d_mixed_screen: 'آرایش ترکیبی با سپر جلو و تیرانداز عقب.',
  tactic_rank_c_school_counter: 'بهره‌گیری هوشمند از مکتب برتر علیه شما.',
  tactic_rank_b_pincer_retreat: 'دور زدن از جناحین و عقب‌نشینی به‌موقع.',
  tactic_rank_a_adaptive_matrix: 'هماهنگی پویا و تغییر آرایش در میانه نبرد.',
  tactic_rank_s_apex_doctrine: 'نبرد تاکتیکی کامل در سطح اسطوره‌ای.',
  exam_tactic_rank_f_direct_charge: 'آزمون نخست: مهار یورش مستقیم هیولا.',
  exam_tactic_rank_e_pair_pressure: 'آزمون ردیابی: شکست هماهنگی دوگانه دشمن.',
  exam_tactic_rank_d_mixed_screen: 'آزمون نگهبانی: درهم‌شکستن صف ترکیبی.',
  exam_tactic_rank_c_school_counter: 'آزمون نقره‌ای: غلبه بر حریفِ هم‌سوی مکتب مقابل.',
  exam_tactic_rank_b_pincer_retreat: 'آزمون سلحشوری: مهار حمله جناحی و کمین.',
  exam_tactic_rank_a_adaptive_matrix: 'آزمون استادی: پیروزی بر راهبرد تغییرپذیر.',
  exam_tactic_rank_s_apex_doctrine: 'آزمون اسطوره‌ای: رویارویی نهایی با نگهبان اوج.',
});

const BUILDING_REASON_FA: Readonly<Record<string, TranslatedTitleDescFa>> = Object.freeze({
  reason_city_organic_growth: Object.freeze({
    titleFa: 'تالار نوظهور شهرسازی',
    descriptionFa: 'با رشد آرام شهر، معماران طرح بنایی تازه و هماهنگ با اقلیم دیار آماده کرده‌اند.',
  }),
  reason_seismic_reinforcement: Object.freeze({
    titleFa: 'دژ مهارگر لرزه',
    descriptionFa: 'برای پایداری شهر در برابر تکان‌های زمین، ساخت بنایی با شالوده تقویت‌شده پیشنهاد می‌شود.',
  }),
  reason_high_gravity_habitation: Object.freeze({
    titleFa: 'اقامتگاه پهن‌بنیان',
    descriptionFa: 'در گرانش سنگین این سیاره، سازه‌ای کوتاه و عریض آسایش ساکنان را تضمین می‌کند.',
  }),
  reason_thermal_shielding: Object.freeze({
    titleFa: 'سقف سپر گرمایی',
    descriptionFa: 'به‌سبب گرمای نزدیک گدازه‌ها، بنایی با سایه‌بان و تهویه طبیعی نیاز محله را برآورده می‌کند.',
  }),
  reason_housing_pressure: Object.freeze({
    titleFa: 'کوی مسکونی تازه',
    descriptionFa: 'فزونی جمعیت به سرپناه تازه نیاز دارد تا شادی و پایداری مردم حفظ شود.',
  }),
  reason_border_security: Object.freeze({
    titleFa: 'برج دیده‌بانی پیرامون',
    descriptionFa: 'تقویت استحکامات مرزی امنیت کارگاه‌ها و مسیرهای شهر را بالاتر می‌برد.',
  }),
  reason_trade_revitalization: Object.freeze({
    titleFa: 'کاروانسرای بازرگانی',
    descriptionFa: 'برای رونق دوباره خزانه و دادوستد، گشایش بازارچه تازه پیشنهاد می‌شود.',
  }),
});

const BUILDING_BENEFIT_FA: Readonly<Record<string, string>> = Object.freeze({
  benefit_civic_prosperity: 'افزایش رونق و شکوفایی عمومی شهر',
  benefit_quake_resilience: 'پایداری بیشتر سازه‌ها در برابر زمین‌لرزه',
  benefit_structural_stability: 'مقاومت بالا در برابر گرانش سنگین',
  benefit_heat_mitigation: 'کاهش فشار گرما و آسایش ساکنان',
  benefit_population_capacity: 'افزایش ظرفیت اسکان و رشد جمعیت',
  benefit_district_defense: 'ارتقای امنیت و دفاع محله',
  benefit_artisan_output: 'تقویت تولید کارگاه‌ها و بازرگانی',
});

const BUILDING_TRADEOFF_FA: Readonly<Record<string, string>> = Object.freeze({
  tradeoff_upkeep_stone: 'نیاز به مصالح و نگهداری منظم',
  tradeoff_material_density: 'مصرف بیشتر سنگ و الوار مقاوم',
  tradeoff_compact_footprint: 'اشغال سطح زمین گسترده‌تر',
  tradeoff_ventilation_demand: 'نیاز به مراقبت مداوم از دریچه‌های هوا',
  tradeoff_civic_density: 'تراکم بیشتر رفت‌وآمد در محله',
  tradeoff_garrison_wage: 'هزینه جیره و نگهداری نگهبانان',
  tradeoff_storage_upkeep: 'هزینه سامان‌دهی انبارها و کاروان‌ها',
});

const BUILDING_PART_FA: Readonly<Record<string, string>> = Object.freeze({
  foundation_wide_hex_anchor: 'پی شش‌ضلعی گسترده',
  foundation_terraced_basalt: 'پی پلکانی سنگی',
  foundation_deep_pile_plinth: 'ستون‌بندی عمیق ضدلرزه',
  foundation_floating_pontoon: 'سکوی شناور رطوبتی',
  body_low_arch_gallery: 'طاق‌های کوتاه مقاوم',
  body_buttressed_vault: 'طاق‌ضربی پشت‌بنددار',
  body_modular_arcade: 'رواق‌های پیوسته',
  body_spiral_atrium: 'میان‌سرای مارپیچ',
  roof_windcatcher_crown: 'بادگیر خنک‌کننده',
  roof_ribbed_turquoise_dome: 'گنبد فیروزه‌ای شیاردار',
  roof_thermal_shield_cap: 'سایه‌بان سپر گرمایی',
  roof_cryo_solar_vault: 'گنبد خورشیدی گرمابخش',
  roof_rain_drain_lantern: 'سقف باران‌گیر و نورگیر',
});

const JOB_FA: Readonly<Record<string, TranslatedTitleDescFa>> = Object.freeze({
  job_civic_steward: Object.freeze({
    titleFa: 'پیشه‌ور سامان‌دهی شهر',
    descriptionFa: 'با نظم‌بخشی به کارهای روزمره محله، بهره‌وری و آرامش شهروندان افزایش می‌یابد.',
  }),
  job_thermal_vent_keeper: Object.freeze({
    titleFa: 'دریچه‌بان گرمای زمین',
    descriptionFa: 'مهار بخار و حرارت دشت‌های داغ انرژی گرمایی پایدار برای کارگاه‌ها فراهم می‌کند.',
  }),
  job_canal_sluice_warden: Object.freeze({
    titleFa: 'نگهبان آبراهه و بند',
    descriptionFa: 'تنظیم هوشمند جریان آب، کشتزارها و چرخ‌های آبی شهر را سرزنده نگه می‌دارد.',
  }),
  job_origin_conduit_tuner: Object.freeze({
    titleFa: 'تنظیم‌گر مجرای انرژی آغازین',
    descriptionFa: 'هدایت دقیق جریان انرژی سیاره بازده مکتب‌های دانایی را بالا می‌برد.',
  }),
  job_seismic_damper_mason: Object.freeze({
    titleFa: 'معمار مهارگر لرزه',
    descriptionFa: 'بازبینی مداوم پی سازه‌ها خسارت زمین‌لرزه‌ها را به‌شدت کاهش می‌دهد.',
  }),
  job_pressure_seal_artificer: Object.freeze({
    titleFa: 'صنعت‌گر درزبندی هوا',
    descriptionFa: 'نگهداری مخازن فشار و هوا در اتمسفر رقیق ایمنی ساکنان را تضمین می‌کند.',
  }),
  job_caravan_recovery_broker: Object.freeze({
    titleFa: 'کارگزار احیای کاروان‌ها',
    descriptionFa: 'سامان‌دهی مسیرهای بازرگانی، خزانه شهر را از رکود خارج می‌سازد.',
  }),
  job_frontier_signal_scout: Object.freeze({
    titleFa: 'دیده‌بان پیام‌آور مرزها',
    descriptionFa: 'دیده‌بانی پیوسته هشدارهای به‌موقع از نزدیک‌شدن تهدیدها می‌رساند.',
  }),
});

const JOB_NEED_FA: Readonly<Record<string, string>> = Object.freeze({
  need_balanced_growth: 'نیاز به توازن و رشد تازه در شهر',
  need_magma_climate: 'نیاز به سازگاری با گرمای نزدیک گدازه',
  need_high_humidity_fluid: 'نیاز به مهار رطوبت و جریان آب‌های سنگین',
  need_dense_origin_energy: 'نیاز به هدایت انرژی آغازین فراوان',
  need_tectonic_instability: 'نیاز به پایداری در برابر لرزه‌های زمین',
  need_thin_atmosphere: 'نیاز به حفظ هوا و فشار در محیط رقیق',
  need_economy_recovery: 'نیاز به رونق دوباره بازرگانی شهر',
  need_border_vigilance: 'نیاز به هوشیاری و امنیت بیشتر مرزها',
});

const JOB_OUTPUT_FA: Readonly<Record<string, string>> = Object.freeze({
  output_civic_efficiency: 'افزایش هماهنگی و بازده امور شهری',
  output_geothermal_alloy: 'تولید آلیاژ و توان گرمایی ارزشمند',
  output_purified_water_energy: 'تأمین آب زلال و نیروی آبی پایدار',
  output_dao_essence: 'گردآوری جوهره خالص انرژی آغازین',
  output_quake_buffer: 'تقویت تاب‌آوری بناها برابر لرزش',
  output_sealed_air_reserve: 'ذخیره هوای پاک و ایمن برای محله',
  output_trade_surplus: 'افزایش سود و گردش خزانه بازرگانی',
  output_early_warning: 'هشدار پیش‌دستانه و امنیت بیشتر مرزها',
});

const JOB_HAZARD_FA: Readonly<Record<string, string>> = Object.freeze({
  hazard_low_routine: 'دشواری کم و قابل مدیریت',
  hazard_extreme_heat: 'خطر گرمای شدید محیط کار',
  hazard_dense_moisture: 'رطوبت بالا و لغزندگی آبراهه',
  hazard_energy_feedback: 'نوسان ناگهانی جریان انرژی',
  hazard_ground_tremor: 'خطر پس‌لرزه هنگام کار',
  hazard_low_pressure: 'فشار هوای اندک و نیازمند دقت',
  hazard_market_volatility: 'نوسان قیمت و ریسک بازرگانی',
  hazard_raider_patrol: 'احتمال رویارویی با راهزنان مرزی',
});

const FAILURE_REASON_FA: Readonly<Record<string, string>> = Object.freeze({
  fail_insufficient_points: 'امتیاز شما به حد نصاب لازم برای ارتقا نرسید.',
  fail_boss_not_defeated: 'فرمانده این آزمون هنوز شکست نخورده است.',
  fail_constraint_violated: 'قید اقلیمی این سیاره در جریان نبرد رعایت نشد.',
  fail_time_limit_exceeded: 'زمان مقرر برای پایان دادن به آزمون به پایان رسید.',
});

export function translateSchoolFa(schoolId: CosmicSchoolId): string {
  return COSMIC_SCHOOL_FA[schoolId] ?? 'علم';
}

export function translateRankFa(rank: string): string {
  return HUNTER_RANK_FA[rank] ?? 'شکارچی انجمن';
}

export function translateConstraintFa(constraintKey: string): TranslatedTitleDescFa {
  return (
    PLANETARY_CONSTRAINT_FA[constraintKey] ?? {
      titleFa: 'شرایط خاص اقلیمی سیاره',
      descriptionFa: 'اقلیم این سیاره نیازمند احتیاط و هماهنگی هوشمند در نبرد است.',
    }
  );
}

export function translateCreatureArchetypeFa(archetypeKey: string): string {
  return CREATURE_ARCHETYPE_FA[archetypeKey] ?? 'موجود ناشناخته دشت‌ها';
}

export function translateTacticFa(tacticKey: string): string {
  return TACTIC_FA[tacticKey] ?? 'آرایش هوشمند متناسب با شرایط میدان.';
}

export function translateBuildingReasonFa(reasonKey: string): TranslatedTitleDescFa {
  return (
    BUILDING_REASON_FA[reasonKey] ?? {
      titleFa: 'طرح تازه معماران شهر',
      descriptionFa: 'ساختمانی تازه و سازگار با اقلیم سیاره برای رشد آرام شهر پیشنهاد شده است.',
    }
  );
}

export function translateBuildingBenefitFa(benefitKey: string): string {
  return BUILDING_BENEFIT_FA[benefitKey] ?? 'تقویت پایداری و رونق شهر';
}

export function translateBuildingTradeoffFa(tradeoffKey: string): string {
  return BUILDING_TRADEOFF_FA[tradeoffKey] ?? 'هزینه نگهداری متناسب با اندازه بنا';
}

export function translateBuildingPartFa(partKey: string): string {
  return BUILDING_PART_FA[partKey] ?? 'بخش سازه‌ای هماهنگ با اقلیم';
}

export function translateJobFa(jobKey: string): TranslatedTitleDescFa {
  return (
    JOB_FA[jobKey] ?? {
      titleFa: 'پیشه تازه در شهر',
      descriptionFa: 'گشایش این پیشه نیازهای جاری شهروندان را برآورده می‌سازد.',
    }
  );
}

export function translateJobNeedFa(needKey: string): string {
  return JOB_NEED_FA[needKey] ?? 'نیاز تازه در سامان شهر';
}

export function translateJobOutputFa(outputKey: string): string {
  return JOB_OUTPUT_FA[outputKey] ?? 'بهره مفید برای شهر و مردم';
}

export function translateJobHazardFa(hazardKey: string): string {
  return JOB_HAZARD_FA[hazardKey] ?? 'دشواری معمول و مهارپذیر';
}

export function translateFailureReasonFa(key: string): string {
  return FAILURE_REASON_FA[key] ?? 'شرط لازم برای پیروزی در آزمون کامل نشد.';
}

/**
 * Formats an AI action proposal strictly for player-facing UI cards (100% pure Persian).
 */
export function translateProposalForPlayerFa(
  proposal: AiActionProposal,
): TranslatedProposalCardFa {
  const reasonKey = proposal.cityProposalReasonKey ?? '';

  if (proposal.action === 'PROPOSE_EMERGENT_BUILDING') {
    const info = translateBuildingReasonFa(reasonKey);
    const benefitMap: Readonly<Record<string, string>> = {
      reason_seismic_reinforcement: BUILDING_BENEFIT_FA.benefit_quake_resilience,
      reason_high_gravity_habitation: BUILDING_BENEFIT_FA.benefit_structural_stability,
      reason_thermal_shielding: BUILDING_BENEFIT_FA.benefit_heat_mitigation,
      reason_housing_pressure: BUILDING_BENEFIT_FA.benefit_population_capacity,
      reason_border_security: BUILDING_BENEFIT_FA.benefit_district_defense,
      reason_trade_revitalization: BUILDING_BENEFIT_FA.benefit_artisan_output,
    };
    const upkeepMap: Readonly<Record<string, string>> = {
      reason_seismic_reinforcement: BUILDING_TRADEOFF_FA.tradeoff_material_density,
      reason_high_gravity_habitation: BUILDING_TRADEOFF_FA.tradeoff_compact_footprint,
      reason_thermal_shielding: BUILDING_TRADEOFF_FA.tradeoff_ventilation_demand,
      reason_housing_pressure: BUILDING_TRADEOFF_FA.tradeoff_civic_density,
      reason_border_security: BUILDING_TRADEOFF_FA.tradeoff_garrison_wage,
      reason_trade_revitalization: BUILDING_TRADEOFF_FA.tradeoff_storage_upkeep,
    };
    return {
      kindLabelFa: 'پیشنهاد بنای تازه',
      titleFa: info.titleFa,
      bodyFa: proposal.goapPlanSummaryFa
        ? `${info.descriptionFa} ${proposal.goapPlanSummaryFa}`
        : info.descriptionFa,
      benefitFa: benefitMap[reasonKey] ?? BUILDING_BENEFIT_FA.benefit_civic_prosperity,
      upkeepFa: upkeepMap[reasonKey] ?? BUILDING_TRADEOFF_FA.tradeoff_upkeep_stone,
    };
  }

  if (proposal.action === 'PROPOSE_REACTIVE_JOB') {
    const needLabel = translateJobNeedFa(reasonKey);
    const mappedJobKey =
      reasonKey === 'need_magma_climate'
        ? 'job_thermal_vent_keeper'
        : reasonKey === 'need_high_humidity_fluid'
          ? 'job_canal_sluice_warden'
          : reasonKey === 'need_dense_origin_energy'
            ? 'job_origin_conduit_tuner'
            : reasonKey === 'need_tectonic_instability'
              ? 'job_seismic_damper_mason'
              : reasonKey === 'need_thin_atmosphere'
                ? 'job_pressure_seal_artificer'
                : reasonKey === 'need_economy_recovery'
                  ? 'job_caravan_recovery_broker'
                  : reasonKey === 'need_border_vigilance'
                    ? 'job_frontier_signal_scout'
                    : 'job_civic_steward';
    const jobInfo = translateJobFa(mappedJobKey);
    const outputMap: Readonly<Record<string, string>> = {
      job_thermal_vent_keeper: JOB_OUTPUT_FA.output_geothermal_alloy,
      job_canal_sluice_warden: JOB_OUTPUT_FA.output_purified_water_energy,
      job_origin_conduit_tuner: JOB_OUTPUT_FA.output_dao_essence,
      job_seismic_damper_mason: JOB_OUTPUT_FA.output_quake_buffer,
      job_pressure_seal_artificer: JOB_OUTPUT_FA.output_sealed_air_reserve,
      job_caravan_recovery_broker: JOB_OUTPUT_FA.output_trade_surplus,
      job_frontier_signal_scout: JOB_OUTPUT_FA.output_early_warning,
    };
    return {
      kindLabelFa: 'پیشنهاد پیشه نو',
      titleFa: jobInfo.titleFa,
      bodyFa: proposal.goapPlanSummaryFa
        ? `${jobInfo.descriptionFa} ${needLabel}. ${proposal.goapPlanSummaryFa}`
        : `${jobInfo.descriptionFa} ${needLabel}.`,
      benefitFa: outputMap[mappedJobKey] ?? JOB_OUTPUT_FA.output_civic_efficiency,
      upkeepFa: 'پرداخت دستمزد دوره‌ای از خزانه شهر',
    };
  }

  return {
    kindLabelFa: 'پیام معمار شهر',
    titleFa: 'تدبیر تازه برای سیاره',
    bodyFa: 'شورای شهر پیشنهادی برای بهبود نظم و آرامش دیار آماده کرده است.',
    benefitFa: 'افزایش تعادل و پایداری شهر',
    upkeepFa: 'نیاز به نگهداری معمول',
  };
}

const CLIMATE_FA_BY_ID: readonly TranslatedTitleDescFa[] = Object.freeze([
  // 0..2: Group A (Tropical)
  Object.freeze({
    titleFa: 'جنگل بارانی همیشه‌سبز',
    descriptionFa: 'بارش پیوسته و گرمای مرطوب، رویش انبوه درختان و خاک سرشار می‌آفریند.',
  }),
  Object.freeze({
    titleFa: 'اقلیم موسمی پرباران',
    descriptionFa: 'فصل خشک کوتاه در پی باران‌های سنگین موسمی، رودها و کشتزارها را پرآب می‌کند.',
  }),
  Object.freeze({
    titleFa: 'دشت ساوانای گرمسیری',
    descriptionFa: 'چرخه‌ای روشن میان فصل بارانی و فصل خشک، مناسب چراگاه‌ها و شهرهای باز.',
  }),
  // 3..6: Group B (Arid & Semi-Arid)
  Object.freeze({
    titleFa: 'بیابان گرم و خشک',
    descriptionFa: 'تابش سوزان و کم‌آبی شدید؛ زیست در این پهنه نیازمند قنات و بادگیر است.',
  }),
  Object.freeze({
    titleFa: 'بیابان سرد و خشک',
    descriptionFa: 'شنزار و فلات خشک با زمستان‌های سرد؛ سازه‌ها باید برابر بادهای خشک مقاوم باشند.',
  }),
  Object.freeze({
    titleFa: 'استپ نیمه‌خشک گرم',
    descriptionFa: 'مرز گذار میان کویر و سرسبزی؛ بارش فصلی، باغ‌ها و رمه‌داری را زنده نگه می‌دارد.',
  }),
  Object.freeze({
    titleFa: 'استپ نیمه‌خشک خنک',
    descriptionFa: 'سبزه‌زارهای پهناور فلاتی با بارش ملایم و هوای معتدل تا خنک.',
  }),
  // 7..15: Group C (Temperate)
  Object.freeze({
    titleFa: 'معتدل تابستان‌خشک گرم',
    descriptionFa: 'تابستان‌های آفتابی و خشک در کنار زمستان‌های بارانی؛ بسیار سازگار با تاکستان و باغ.',
  }),
  Object.freeze({
    titleFa: 'معتدل تابستان‌خشک ملایم',
    descriptionFa: 'نسیم دلپذیر و بارش زمستانی، شرایطی متعادل برای شهرسازی پایدار می‌سازد.',
  }),
  Object.freeze({
    titleFa: 'معتدل تابستان‌خشک خنک',
    descriptionFa: 'سواحل و ارتفاعات خنک با تابستان کوتاه و بارش آرام پاییزی و زمستانی.',
  }),
  Object.freeze({
    titleFa: 'نیمه‌حاره‌ای زمستان‌خشک گرم',
    descriptionFa: 'تابستان‌های پربارش و گرم در برابر زمستان‌های صاف و کم‌باران.',
  }),
  Object.freeze({
    titleFa: 'کوهپایه‌ای زمستان‌خشک ملایم',
    descriptionFa: 'ارتفاعات سرسبز با مه صبحگاهی و باران‌های تابستانی دل‌انگیز.',
  }),
  Object.freeze({
    titleFa: 'کوهستانی زمستان‌خشک خنک',
    descriptionFa: 'بلندی‌های بادخیز و خنک با تابستان‌های کوتاه و هوای پاک.',
  }),
  Object.freeze({
    titleFa: 'معتدل مرطوب پربارش',
    descriptionFa: 'بارندگی متوازن در همه فصل‌ها؛ خاک حاصلخیز و بیشه‌های پرطراوت.',
  }),
  Object.freeze({
    titleFa: 'معتدل اقیانوسی سرسبز',
    descriptionFa: 'هوای ملایم در تمام سال همراه با نسیم اقیانوسی و چمنزارهای پایدار.',
  }),
  Object.freeze({
    titleFa: 'اقیانوسی خنک کرانه‌ای',
    descriptionFa: 'سواحل مه‌آلود و پرباد با تابستان‌های خنک و پوشش گیاهی مقاوم.',
  }),
  // 16..27: Group D (Continental)
  Object.freeze({
    titleFa: 'قاره‌ای تابستان‌گرم و خشک',
    descriptionFa: 'تفاوت دمای شدید میان زمستان برفی و تابستان گرم و کم‌بارش.',
  }),
  Object.freeze({
    titleFa: 'قاره‌ای تابستان‌ملایم و خشک',
    descriptionFa: 'جنگل‌های کاج و دشت‌های مرتفع با زمستان سرد و تابستان دلپذیر.',
  }),
  Object.freeze({
    titleFa: 'زیرقطبی تابستان‌خشک',
    descriptionFa: 'زمستان‌های طولانی و برفی در کنار تابستان کوتاه و خنک.',
  }),
  Object.freeze({
    titleFa: 'زیرقطبی بسیار سرد و خشک',
    descriptionFa: 'سرمای سخت زمستانی و یخبندان ژرف؛ نیازمند گرمایش پیوسته شهرها.',
  }),
  Object.freeze({
    titleFa: 'قاره‌ای موسمی تابستان‌گرم',
    descriptionFa: 'باران‌های تابستانی و زمستان‌های سرد و خشک در دل سرزمین‌های پهناور.',
  }),
  Object.freeze({
    titleFa: 'قاره‌ای موسمی تابستان‌ملایم',
    descriptionFa: 'جنگل‌های سردسیر با تابستان مرطوب و زمستان آرام و برف‌گیر.',
  }),
  Object.freeze({
    titleFa: 'شمالگان موسمی سرد',
    descriptionFa: 'بیشه‌های تایگا با سرمای تند زمستانی و رطوبت تابستانی محدود.',
  }),
  Object.freeze({
    titleFa: 'شمالگان بسیار سرد زمستان‌خشک',
    descriptionFa: 'بوران‌های خشک زمستانی و سرمای گزنده در دشت‌های یخ‌زده شمالی.',
  }),
  Object.freeze({
    titleFa: 'قاره‌ای مرطوب تابستان‌گرم',
    descriptionFa: 'چهارفصل زنده با بارش در همه ماه‌ها؛ مناسب کشاورزی و شهرهای بزرگ.',
  }),
  Object.freeze({
    titleFa: 'قاره‌ای مرطوب تابستان‌ملایم',
    descriptionFa: 'جنگل‌های پهن‌برگ و سوزنی‌برگ با برف زمستانی و بهار سرسبز.',
  }),
  Object.freeze({
    titleFa: 'تایگای سرد و برفی',
    descriptionFa: 'سرزمین جنگل‌های انبوه سوزنی‌برگ با زمستان‌های کشیده و تابستان کوتاه.',
  }),
  Object.freeze({
    titleFa: 'یخبندان قاره‌ای بسیار سرد',
    descriptionFa: 'سردترین پهنه قاره‌ای با زمستان‌های یخ‌بندان و بوران‌های سخت.',
  }),
  // 28..29: Group E (Polar / Alpine)
  Object.freeze({
    titleFa: 'توندرای کوهستانی و قطبی',
    descriptionFa: 'دشت‌های بی‌درخت و خزه‌زارهای سرد بر فراز قله‌ها و حاشیه قطب.',
  }),
  Object.freeze({
    titleFa: 'یخچال دائمی',
    descriptionFa: 'پوشش همیشگی برف و یخ در تمام سال؛ زیست‌پذیری بسیار اندک.',
  }),
  // 30..32: Group X (Extraterrestrial)
  Object.freeze({
    titleFa: 'پهنه آتشفشانی و گدازه‌ای',
    descriptionFa: 'بستر داغ بازالتی با بخار گوگردی؛ در برخورد با آب خاکی بسیار بارور می‌سازد.',
  }),
  Object.freeze({
    titleFa: 'یخ کیهانی ژرف',
    descriptionFa: 'پهنه‌ای از بلورهای یخ‌آلود کیهانی و سرمای فرازمینی در سکوت فضا.',
  }),
  Object.freeze({
    titleFa: 'میدان بلور انرژی مبدأ',
    descriptionFa: 'سرزمینی آکنده از انرژی متراکم آغازین که مکتب‌های دانایی را شکوفا می‌کند.',
  }),
]);

const CLIMATE_CODE_TO_ID_FA: Readonly<Record<string, KoppenClimateId>> = Object.freeze({
  Af: 0,
  Am: 1,
  Aw: 2,
  BWh: 3,
  BWk: 4,
  BSh: 5,
  BSk: 6,
  Csa: 7,
  Csb: 8,
  Csc: 9,
  Cwa: 10,
  Cwb: 11,
  Cwc: 12,
  Cfa: 13,
  Cfb: 14,
  Cfc: 15,
  Dsa: 16,
  Dsb: 17,
  Dsc: 18,
  Dsd: 19,
  Dwa: 20,
  Dwb: 21,
  Dwc: 22,
  Dwd: 23,
  Dfa: 24,
  Dfb: 25,
  Dfc: 26,
  Dfd: 27,
  ET: 28,
  EF: 29,
  X_MAGMA: 30,
  X_VOID_ICE: 31,
  X_ORIGIN_CRYSTAL: 32,
});

const CULTURAL_TENDENCY_FA: Readonly<Record<CulturalTendencyKey, TranslatedTitleDescFa>> = Object.freeze({
  desert_engineering: Object.freeze({
    titleFa: 'مهندسی کویر و قنات',
    descriptionFa: 'تمدن این دیار در مهار گرما، ساخت بادگیر و آب‌رسانی هوشمند به خشکی‌ها استاد شده است.',
  }),
  maritime_trade: Object.freeze({
    titleFa: 'بازرگانی دریایی و آبراهه',
    descriptionFa: 'نسل‌های پی‌درپی بر پایه دریانوردی، دادوستد و آبادانی بندرها و رودخانه‌ها رشد یافته‌اند.',
  }),
  alpine_resilience: Object.freeze({
    titleFa: 'تاب‌آوری کوهستان و سرما',
    descriptionFa: 'تجربه زیست در بلندی‌ها و یخبندان، معماری مقاوم و همبستگی استوار پدید آورده است.',
  }),
  volcanic_forging: Object.freeze({
    titleFa: 'آهنگری آتشفشان و گرما',
    descriptionFa: 'مردمان این سرزمین از حرارت گدازه و زمین لرزان برای گدازگری و استحکام دژها بهره می‌برند.',
  }),
  origin_mysticism: Object.freeze({
    titleFa: 'عرفان و شناخت انرژی مبدأ',
    descriptionFa: 'هم‌جواری با چشمه‌های انرژی آغازین، سنتی ژرف در پژوهش و آیین‌های کیهانی آفریده است.',
  }),
});

export function translateClimateFa(climateIdOrCode: KoppenClimateId | string): TranslatedTitleDescFa {
  if (typeof climateIdOrCode === 'number' && Number.isFinite(climateIdOrCode)) {
    const idx = Math.floor(climateIdOrCode);
    if (idx >= 0 && idx < CLIMATE_FA_BY_ID.length) {
      return CLIMATE_FA_BY_ID[idx];
    }
  } else if (typeof climateIdOrCode === 'string') {
    const mapped = CLIMATE_CODE_TO_ID_FA[climateIdOrCode];
    if (mapped !== undefined && CLIMATE_FA_BY_ID[mapped]) {
      return CLIMATE_FA_BY_ID[mapped];
    }
  }
  return {
    titleFa: 'اقلیم ناشناخته سیاره',
    descriptionFa: 'شرایط زیست‌محیطی این منطقه در حال دگرگونی و همگرایی با ساختار سیاره است.',
  };
}

export function translateCulturalTendencyFa(tendencyKey: CulturalTendencyKey | string): TranslatedTitleDescFa {
  if (tendencyKey in CULTURAL_TENDENCY_FA) {
    return CULTURAL_TENDENCY_FA[tendencyKey as CulturalTendencyKey];
  }
  return {
    titleFa: 'سنت فرهنگی پویا',
    descriptionFa: 'تمدن سیاره بر پایه تجربه‌های نسل‌های گذشته در حال شکل‌گیری و بالندگی است.',
  };
}

// ---------------------------------------------------------------------------
// Phase 5 — Pure Persian Diplomacy & Chronicle Dictionary (Zero Latin)
// ---------------------------------------------------------------------------

const DIPLOMACY_STANCE_FA: Readonly<Record<DiplomacyStance, TranslatedTitleDescFa>> = Object.freeze({
  allied: Object.freeze({
    titleFa: 'هم‌پیمان استوار',
    descriptionFa: 'دو جناح پیمان پشتیبانی متقابل و اعتماد پایدار میان خود برقرار کرده‌اند.',
  }),
  trade_pact: Object.freeze({
    titleFa: 'پیمان بازرگانی',
    descriptionFa: 'کاروان‌ها و مسیرهای مبادله با امنیت و منفعت دوطرفه فعال هستند.',
  }),
  neutral: Object.freeze({
    titleFa: 'بی‌طرف و محتاط',
    descriptionFa: 'روابط در تعادل آرام قرار دارد و هر دو سو تحولات اقلیم و مرز را می‌سنجند.',
  }),
  rivalry: Object.freeze({
    titleFa: 'رقابت و اصطکاک',
    descriptionFa: 'اختلاف منافع و ناهمسویی فرهنگی، تنش میان دو جناح را بالا برده است.',
  }),
  war: Object.freeze({
    titleFa: 'درگیری مرزی',
    descriptionFa: 'تنش به رویارویی مستقیم انجامیده است؛ میانجی‌گری معمار می‌تواند آتش‌بس بیاورد.',
  }),
  rebellion_risk: Object.freeze({
    titleFa: 'آستانه ناآرامی داخلی',
    descriptionFa: 'نارضایتی و بی‌ثباتی درون جناح رو به افزایش است و نیازمند تدبیر و سامان‌دهی است.',
  }),
});

const DIPLOMATIC_EVENT_FA: Readonly<Record<DiplomaticEventType, TranslatedTitleDescFa>> = Object.freeze({
  FACTION_PACT_SIGNED: Object.freeze({
    titleFa: 'امضای پیمان هم‌افزایی',
    descriptionFa: 'جناح‌های هم‌سو پیمان تازه‌ای برای همکاری و پایداری مرزها بستند.',
  }),
  FACTION_WAR_DECLARED: Object.freeze({
    titleFa: 'آغاز تنش و رویارویی',
    descriptionFa: 'اختلاف دو جناح از آستانه پایدار عبور کرد و به درگیری مرزی کشیده شد.',
  }),
  FACTION_REBELLION_BREWING: Object.freeze({
    titleFa: 'زمزمه ناآرامی در میان مردم',
    descriptionFa: 'کاهش ثبات و نارضایتی، نشانه‌های شورش داخلی را آشکار کرده است.',
  }),
  FACTION_TRUCE_SEEKING: Object.freeze({
    titleFa: 'درخواست آتش‌بس و میانجی‌گری',
    descriptionFa: 'فرسایش نبرد جناح‌ها را به سوی صلح و میانجی‌گری معمار سیارات سوق داده است.',
  }),
  FACTION_REBUILDING_MEDIATION: Object.freeze({
    titleFa: 'بازسازی و پناه میانجی‌گری',
    descriptionFa: 'جناح کهن و محافظت‌شده پس از شکست سنگین وارد دوره بازسازی و گفت‌وگو شده است.',
  }),
});

const DIPLOMACY_REASON_FA: Readonly<Record<string, string>> = Object.freeze({
  reason_trade_synergy: 'هم‌افزایی بازرگانی و رونق اقتصادی',
  reason_nesyan_defense: 'همبستگی تدافعی در برابر تهدید نسیان',
  reason_cultural_alignment: 'هم‌راستایی حافظه فرهنگی نسل‌ها',
  reason_climate_friction: 'تفاوت سازگاری اقلیمی و رقابت بر منابع',
  reason_war_exhaustion: 'فرسایش طولانی نبرد و فشار برای آتش‌بس',
  reason_global_war_cap: 'جلوگیری از گسترش جنگ فراگیر در سیاره',
  reason_internal_unrest: 'کاهش پایداری داخلی و نارضایتی مردمان',
  reason_protected_rebuilding_mediation: 'بازسازی جناح محوری داستان با میانجی‌گری معمار',
  reason_diplomatic_shift: 'دگرگونی تدریجی روابط پس از دوره پایدار',
});

const CHRONICLE_ARC_TYPE_FA: Readonly<Record<ChronicleArcType, TranslatedTitleDescFa>> = Object.freeze({
  faction_mediation: Object.freeze({
    titleFa: 'میانجی‌گری میان جناح‌ها',
    descriptionFa: 'فرصتی برای کاهش تنش و گشایش گفت‌وگو میان دو جناح همسایه فراهم شده است.',
  }),
  climate_stabilize: Object.freeze({
    titleFa: 'مهار بی‌ثباتی اقلیمی',
    descriptionFa: 'دگرگونی اقلیم نیازمند تدبیر معمار برای بازگرداندن تعادل آب‌وهوا و خاک است.',
  }),
  trade_revival: Object.freeze({
    titleFa: 'احیای مسیر بازرگانی',
    descriptionFa: 'گشایش دوباره کاروان‌راهه‌ها رفاه و آرامش شهرها را افزایش می‌دهد.',
  }),
  nesyan_purge: Object.freeze({
    titleFa: 'پاک‌سازی نفوذ نسیان',
    descriptionFa: 'سایه‌های نسیان در مرزهای دور دیده شده‌اند و مهار آن‌ها پایداری سیاره را حفظ می‌کند.',
  }),
  economic_relief: Object.freeze({
    titleFa: 'نجات و احیای اقتصادی',
    descriptionFa: 'بسته کمکی و پیمان پشتیبان برای عبور آرام از تنگنای اقتصادی پیشنهاد شده است.',
  }),
  frontier_truce: Object.freeze({
    titleFa: 'استقرار آتش‌بس مرزی',
    descriptionFa: 'معمار می‌تواند با مهار درگیری‌ها، آرامش را به دشت‌های مرزی بازگرداند.',
  }),
});

const CHRONICLE_ARC_STAGE_FA: Readonly<Record<string, string>> = Object.freeze({
  stage_identify_tension: 'شناسایی ریشه تنش و خواست جناح‌ها',
  stage_architect_mediation: 'میانجی‌گری و انتخاب تدبیر معمار',
  stage_lasting_diplomacy: 'ثبت پیامد ماندگار در روابط دیپلماتیک',
  stage_assess_frontline: 'بررسی خط درگیری و فرسایش نیروها',
  stage_broker_ceasefire: 'میانجی‌گری برای برقراری آتش‌بس',
  stage_stabilize_frontier: 'تثبیت امنیت و آرامش مرزها',
  stage_detect_climate_drift: 'شناسایی دگرگونی و فشار اقلیمی',
  stage_deploy_stabilizers: 'اجرای سازه‌های متعادل‌ساز اقلیم',
  stage_climate_restored: 'بازگشت تعادل ماندگار به بوم‌سازگان',
  stage_survey_trade_gap: 'شناسایی مسیرهای راکد بازرگانی',
  stage_open_trade_corridor: 'گشایش دالان امن دادوستد میان شهرها',
  stage_locate_nesyan_echo: 'ردیابی کانون‌های نفوذ نسیان',
  stage_counter_school_rite: 'به کارگیری مکتب متقابل برای مهار نسیان',
  stage_seal_horizon: 'مهر و آرام‌سازی افق سیاره',
  stage_scout_skirmish_line: 'پایش خطوط درگیری مرزی',
  stage_deter_incursion: 'بازدارندگی و کنترل درگیری',
  stage_ratify_truce: 'تأیید پیمان صلح و بازگشت ثبات',
  stage_audit_treasury_strain: 'بررسی گلوگاه‌های خزانه و معیشت',
  stage_deliver_relief_pact: 'اجرای پیمان امداد و احیای اقتصادی',
  stage_map_supply_routes: 'بازگشایی مسیرهای تأمین کالا',
  stage_revive_local_market: 'احیای بازارهای محلی و رونق کاروان‌ها',
});

const CHRONICLE_EVENT_FA: Readonly<Record<ChronicleEventKey, TranslatedTitleDescFa>> = Object.freeze({
  chronicle_climate_shift: Object.freeze({
    titleFa: 'دگرگونی اقلیمی ثبت شد',
    descriptionFa: 'چهره آب‌وهوای بخشی از سیاره به‌تدریج به اقلیمی تازه گذر کرد.',
  }),
  chronicle_faction_pact: Object.freeze({
    titleFa: 'پیمان تازه میان جناح‌ها',
    descriptionFa: 'دو جناح با همدلی و سازگاری منافع، پیمانی نو برای همکاری بستند.',
  }),
  chronicle_faction_war: Object.freeze({
    titleFa: 'شعله‌ورشدن درگیری مرزی',
    descriptionFa: 'اصطکاک طولانی میان دو جناح به رویارویی مرزی انجامید.',
  }),
  chronicle_faction_rebellion: Object.freeze({
    titleFa: 'شکل‌گیری ناآرامی داخلی',
    descriptionFa: 'فشار اقتصادی و کاهش امنیت، نارضایتی درون جناح را شعله‌ور ساخت.',
  }),
  chronicle_faction_truce: Object.freeze({
    titleFa: 'برقراری گفت‌وگوی آتش‌بس',
    descriptionFa: 'فرسایش نبرد، راه میانجی‌گری و صلح پایدار را گشود.',
  }),
  chronicle_story_arc_started: Object.freeze({
    titleFa: 'آغاز رویداد جانبی تازه',
    descriptionFa: 'مسئله‌ای نو در گوشه‌ای از سیاره توجه معمار را فرا خواند.',
  }),
  chronicle_story_arc_completed: Object.freeze({
    titleFa: 'پایان فرخنده یک زنجیره رویداد',
    descriptionFa: 'تدبیر معمار پیامدی ماندگار در تاریخ سیاره بر جای گذاشت.',
  }),
  chronicle_nesyan_contained: Object.freeze({
    titleFa: 'مهار نفوذ نسیان',
    descriptionFa: 'با هم‌گرایی جناح‌ها و تدبیر معمار، موج نسیان عقب رانده شد.',
  }),
  chronicle_economic_relief_issued: Object.freeze({
    titleFa: 'آغاز پیمان احیای اقتصادی',
    descriptionFa: 'برنامه امداد و پشتیبانی برای بازیابی توان اقتصادی شهرها فعال شد.',
  }),
  chronicle_protected_rebuilding: Object.freeze({
    titleFa: 'بازسازی جناح کهن سیاره',
    descriptionFa: 'جناح محافظت‌شده با تکیه بر میانجی‌گری معمار، دوران بازسازی را آغاز کرد.',
  }),
  chronicle_faction_plan: Object.freeze({
    titleFa: 'راهبرد تازه یک جناح',
    descriptionFa: 'یکی از جناح‌ها پس از سنجش منابع و مرزها، برنامه چندمرحله‌ای تازه‌ای برگزید.',
  }),
});

export function translateDiplomacyStanceFa(stance: DiplomacyStance | string): TranslatedTitleDescFa {
  if (stance in DIPLOMACY_STANCE_FA) {
    return DIPLOMACY_STANCE_FA[stance as DiplomacyStance];
  }
  return DIPLOMACY_STANCE_FA.neutral;
}

export function translateDiplomaticEventFa(
  eventType: DiplomaticEventType | string,
): TranslatedTitleDescFa {
  if (eventType in DIPLOMATIC_EVENT_FA) {
    return DIPLOMATIC_EVENT_FA[eventType as DiplomaticEventType];
  }
  return {
    titleFa: 'تحول دیپلماتیک تازه',
    descriptionFa: 'روابط میان جناح‌های سیاره دستخوش دگرگونی آرام شده است.',
  };
}

export function translateDiplomacyReasonFa(reasonKey: string): string {
  return DIPLOMACY_REASON_FA[reasonKey] ?? 'تحول تدریجی در موازنه میان جناح‌ها';
}

export function translateChronicleArcTypeFa(
  arcType: ChronicleArcType | string,
): TranslatedTitleDescFa {
  if (arcType in CHRONICLE_ARC_TYPE_FA) {
    return CHRONICLE_ARC_TYPE_FA[arcType as ChronicleArcType];
  }
  return {
    titleFa: 'رویداد جانبی سیاره',
    descriptionFa: 'زنجیره رویدادی تازه برای نقش‌آفرینی معمار سیارات آماده است.',
  };
}

export function translateChronicleArcStageFa(roleKey: string): string {
  return CHRONICLE_ARC_STAGE_FA[roleKey] ?? 'پیگیری مرحله پیش‌رو به دست معمار';
}

export function translateChronicleEventFa(
  eventKey: ChronicleEventKey | string,
): TranslatedTitleDescFa {
  if (eventKey in CHRONICLE_EVENT_FA) {
    return CHRONICLE_EVENT_FA[eventKey as ChronicleEventKey];
  }
  return {
    titleFa: 'واقعه تازه در وقایع‌نامه',
    descriptionFa: 'رویدادی مهم در تاریخ زنده سیاره به ثبت رسید.',
  };
}

// ---------------------------------------------------------------------------
// Pack 6-A — Pure Persian Fauna Ecosystem & Race Weapon Doctrine Dictionary
// ---------------------------------------------------------------------------

const FAUNA_LAYER_FA: Readonly<Record<FaunaLayer, string>> = Object.freeze({
  domestic: 'اهلی و همزیست',
  wild: 'وحشی و بومی',
  mythical: 'اسطوره‌ای و نادر',
});

const FAUNA_BEHAVIOR_FA: Readonly<Record<FaunaBehaviorState, TranslatedTitleDescFa>> = Object.freeze({
  grazing: Object.freeze({
    titleFa: 'چرا در دشت',
    descriptionFa: 'گله‌ها در آرامش از پوشش گیاهی زیست‌بوم تغذیه می‌کنند.',
  }),
  migrating: Object.freeze({
    titleFa: 'کوچ فصلی',
    descriptionFa: 'موجودات برای سازگاری با اقلیم یا گرما به سوی دشت‌های امن‌تر جابه‌جا می‌شوند.',
  }),
  hunting: Object.freeze({
    titleFa: 'شکار و کمین',
    descriptionFa: 'شکارچیان در پی حفظ تعادل طبیعی زنجیره غذایی هستند.',
  }),
  nesting: Object.freeze({
    titleFa: 'آرامش و لانه‌گزینی',
    descriptionFa: 'موجودات در پناهگاه‌های خود استراحت و زادآوری می‌کنند.',
  }),
  dormant: Object.freeze({
    titleFa: 'خفته در ژرفا',
    descriptionFa: 'نیروی اسطوره‌ای در خواب کهن فرو رفته و آرام است.',
  }),
  awakened: Object.freeze({
    titleFa: 'بیدار و پرتوان',
    descriptionFa: 'انرژی آغازین این موجود اسطوره‌ای را بیدار کرده و کاتالیزور نادر پدیدار شده است.',
  }),
  sheltering: Object.freeze({
    titleFa: 'پناه‌گیری در ایمن‌گاه',
    descriptionFa: 'دام‌ها و موجودات آسیب‌پذیر برابر سختی هوا یا شکارچیان پناه گرفته‌اند.',
  }),
});

const MYTHICAL_STATE_FA: Readonly<Record<MythicalState, string>> = Object.freeze({
  dormant: 'خفته',
  stirring: 'در حال بیداری',
  awakened: 'بیدار',
});

const FAUNA_SPECIES_FA: Readonly<Record<string, TranslatedTitleDescFa>> = Object.freeze({
  // Domestic
  fauna_domestic_wool_ram: Object.freeze({
    titleFa: 'قوچ پشمین کوهستان',
    descriptionFa: 'موجودی آرام و همزیست با شهرها که پشم گرم و پایدار برای کارگاه‌ها فراهم می‌کند.',
  }),
  fauna_domestic_milk_aurochs: Object.freeze({
    titleFa: 'گاومیش شیرده جلگه',
    descriptionFa: 'دامی نیرومند که خوراک و شیر روزانه مردمان را تأمین می‌سازد.',
  }),
  fauna_domestic_pack_camel: Object.freeze({
    titleFa: 'شتر باربر کویر',
    descriptionFa: 'همراه شکیبای کاروان‌ها که باربری میان شهرهای خشک را ممکن می‌سازد.',
  }),
  fauna_domestic_frost_yak: Object.freeze({
    titleFa: 'غژگاو برفی قله‌ها',
    descriptionFa: 'دامی مقاوم برابر سرما که پشم سنگین و شیر پرانرژی می‌بخشد.',
  }),
  fauna_domestic_ember_goat: Object.freeze({
    titleFa: 'بز خاکستری دشت داغ',
    descriptionFa: 'بزی چابک و سازگار با خاک‌های آتشفشانی که معیشت شهرهای گرم را یاری می‌دهد.',
  }),
  fauna_domestic_reed_buffalo: Object.freeze({
    titleFa: 'بوفالوی نیزار',
    descriptionFa: 'دامی آرام در کرانه‌های مرطوب که در باربری و تولید لبنیات کارآمد است.',
  }),
  // Wild Prey
  fauna_wild_prey_steppe_gazelle: Object.freeze({
    titleFa: 'آهوی تیزرو استپ',
    descriptionFa: 'شکاری سبک‌بال که بنیاد زنجیره غذایی دشت‌های باز است.',
  }),
  fauna_wild_prey_ridge_ibex: Object.freeze({
    titleFa: 'کل کوهی صخره‌نورد',
    descriptionFa: 'جانوری استوار بر دامنه‌های سنگلاخی و پرگرانش.',
  }),
  fauna_wild_prey_ash_hare: Object.freeze({
    titleFa: 'خرگوش خاکستر',
    descriptionFa: 'موجودی چابک و سازگار با سرزمین‌های داغ و آتشفشانی.',
  }),
  fauna_wild_prey_tundra_stag: Object.freeze({
    titleFa: 'گوزن سردسیر یخبندان',
    descriptionFa: 'رمه وحشی پهنه‌های سرد و برفی که به دنبال گلسنگ کوچ می‌کند.',
  }),
  // Wild Predators
  fauna_wild_pred_canyon_wolf: Object.freeze({
    titleFa: 'گرگ دره‌های کهن',
    descriptionFa: 'شکارچی گله‌ای و قلمروطلب که شمار شکارهای دشت را متعادل نگه می‌دارد.',
  }),
  fauna_wild_pred_magma_jackal: Object.freeze({
    titleFa: 'شغال گرمازی گدازه',
    descriptionFa: 'شکارچی تاب‌آور برابر حرارت که در نزدیکی سنگ‌های داغ زیست می‌کند.',
  }),
  fauna_wild_pred_glacier_lynx: Object.freeze({
    titleFa: 'سیاه‌گوش یخچال‌ها',
    descriptionFa: 'کمین‌گر خاموش و تیزچنگ در برفزارهای بلند.',
  }),
  fauna_wild_pred_marsh_stalker: Object.freeze({
    titleFa: 'شکارگر باتلاق',
    descriptionFa: 'درنده صبور آبگیرها و نیزارهای مرطوب.',
  }),
  // Mythical
  fauna_myth_simorgh_ember: Object.freeze({
    titleFa: 'سیمرغ اخگر',
    descriptionFa: 'پرنده‌ای کهن و اسطوره‌ای که با فزونی انرژی آغازین بیدار می‌شود و پر جاودان می‌بخشد.',
  }),
  fauna_myth_azhdeha_basalt: Object.freeze({
    titleFa: 'اژدهای بازالتی',
    descriptionFa: 'نگهبان سنگ و آتش که از ژرفای دشت‌های گدازه‌ای سر برمی‌آورد.',
  }),
  fauna_myth_frost_leviathan: Object.freeze({
    titleFa: 'نهنگ یخبندان',
    descriptionFa: 'پدیده‌ای سترگ در سرزمین‌های یخی که سرمای ژرف را در خود نگه می‌دارد.',
  }),
  fauna_myth_origin_stag: Object.freeze({
    titleFa: 'گوزن مبدأ',
    descriptionFa: 'موجود باشکوهی که شاخ‌هایش بازتاب‌دهنده قوانین کهن و انرژی آغازین است.',
  }),
  fauna_myth_zephyr_griffin: Object.freeze({
    titleFa: 'شیردال بادها',
    descriptionFa: 'نگهبان آسمان‌های سبک که با جریان بادهای بلند هم‌نوا است.',
  }),
  fauna_myth_prism_phoenix: Object.freeze({
    titleFa: 'ققنوس منشوری',
    descriptionFa: 'پرنور و دگرگون‌شونده که از خاکستر بلورین خود کاتالیزوری کمیاب می‌آفریند.',
  }),
});

const DOMESTIC_RESOURCE_FA: Readonly<Record<string, string>> = Object.freeze({
  resource_wool: 'پشم مرغوب و الیاف گرم',
  resource_milk: 'شیر تازه و خوراک پایه',
  resource_haul_capacity: 'توان باربری و جابه‌جایی کاروان',
});

const MYTHICAL_CATALYST_FA: Readonly<Record<string, TranslatedTitleDescFa>> = Object.freeze({
  catalyst_ember_feather: Object.freeze({
    titleFa: 'پر اخگر سیمرغ',
    descriptionFa: 'کاتالیزوری آتشین و نادر برای ساخت سلاح‌های اسطوره‌ای.',
  }),
  catalyst_basalt_heart: Object.freeze({
    titleFa: 'دل بازالتی اژدها',
    descriptionFa: 'هسته‌ای گداخته و پایدار برای آلیاژهای شکست‌ناپذیر.',
  }),
  catalyst_frost_tear: Object.freeze({
    titleFa: 'اشک یخچال جاودان',
    descriptionFa: 'بلوری بسیار سرد که لبه تیغه‌ها را دگرگون می‌سازد.',
  }),
  catalyst_origin_antler: Object.freeze({
    titleFa: 'شاخ انرژی مبدأ',
    descriptionFa: 'رسانای کهن قوانین آغازین برای کارگاه‌های فرزانگی.',
  }),
  catalyst_zephyr_plume: Object.freeze({
    titleFa: 'پر سبک شیردال',
    descriptionFa: 'کاتالیزوری بادآسا برای دقت و سرعت سلاح‌های دوربرد.',
  }),
  catalyst_prism_ash: Object.freeze({
    titleFa: 'خاکستر منشوری ققنوس',
    descriptionFa: 'پودری درخشان که با همه مکتب‌های کیهانی هم‌نوایی می‌یابد.',
  }),
});

const WEAPON_ARCHETYPE_FA: Readonly<Record<WeaponArchetypeKey, TranslatedTitleDescFa>> = Object.freeze({
  heavy_kinetic: Object.freeze({
    titleFa: 'سلاح کوبنده سنگین',
    descriptionFa: 'سازگار با گرانش بالا؛ ضربه‌ای بسیار سهمگین با نیاز به توان بدنی زیاد.',
  }),
  precision_ranged: Object.freeze({
    titleFa: 'سلاح دقیق دوربرد',
    descriptionFa: 'ویژه هوای رقیق و گرانش سبک؛ پرتاب دور و نشانه‌گیری بسیار دقیق.',
  }),
  dao_resonance: Object.freeze({
    titleFa: 'سلاح هم‌نوای مبدأ',
    descriptionFa: 'بهره‌مند از چگالی بالای انرژی آغازین؛ پیوندخورده با مکتب‌های دانایی.',
  }),
  volcanic_blade: Object.freeze({
    titleFa: 'تیغه آتشفشانی',
    descriptionFa: 'ساخته‌شده از سنگ و گدازه؛ برنده و مقاوم برابر گرمای شدید.',
  }),
  mechanical_light: Object.freeze({
    titleFa: 'سلاح مکانیکی سبک',
    descriptionFa: 'طراحی‌شده با سنت مهندسی کویر؛ چابک، پرتابی و نیازمند نگهداری منظم.',
  }),
  balanced_martial: Object.freeze({
    titleFa: 'سلاح متوازن رزمی',
    descriptionFa: 'مناسب اقلیم‌های معتدل؛ هماهنگی میان قدرت ضربه، دقت و نگهداری.',
  }),
});

const WEAPON_ITEM_FA: Readonly<Record<string, TranslatedTitleDescFa>> = Object.freeze({
  wpn_granite_maul: Object.freeze({
    titleFa: 'گرز سنگ‌تراش',
    descriptionFa: 'گرزی سنگین که وزن گرانش را به نیروی کوبنده بدل می‌کند.',
  }),
  wpn_iron_halberd: Object.freeze({
    titleFa: 'تبرزین پولادین',
    descriptionFa: 'سلاحی کوتاه‌برد اما نیرومند برای صفوف استوار.',
  }),
  wpn_zephyr_arbalest: Object.freeze({
    titleFa: 'چرخک‌کمان بادپیما',
    descriptionFa: 'کمان دقیقی که در هوای رقیق بردی شگفت‌انگیز دارد.',
  }),
  wpn_horizon_lance: Object.freeze({
    titleFa: 'نیزه پرتابی افق',
    descriptionFa: 'سلاحی سبک و تیزرو برای اصابت دقیق از دوردست.',
  }),
  wpn_origin_staff: Object.freeze({
    titleFa: 'عصای طنین مبدأ',
    descriptionFa: 'هدایتگر جریان انرژی آغازین در قالب امواج هم‌نوا.',
  }),
  wpn_dao_saber: Object.freeze({
    titleFa: 'تیغ هم‌نوای قانون',
    descriptionFa: 'شمشیری سبک که با تمرکز مکتب‌ها درخشش و توان می‌گیرد.',
  }),
  wpn_basalt_scimitar: Object.freeze({
    titleFa: 'شمشیر بازالتی',
    descriptionFa: 'تیغه‌ای خمیده و سیاه که از حرارت دشت‌های داغ زاده شده است.',
  }),
  wpn_ember_glaive: Object.freeze({
    titleFa: 'نیزه‌تیغ اخگر',
    descriptionFa: 'سلاحی آبدیده در خاکستر داغ با لبه‌ای پایدار.',
  }),
  wpn_dune_repeater: Object.freeze({
    titleFa: 'تیرانداز پی‌درپی کویر',
    descriptionFa: 'سازه مکانیکی سبک برای شلیک سریع و پیوسته.',
  }),
  wpn_clockwork_chakram: Object.freeze({
    titleFa: 'چرخ‌پران دقیق',
    descriptionFa: 'دیسک چرخان سبک با تراز دقیق و بازگشت‌پذیر.',
  }),
  wpn_iran_shamshir: Object.freeze({
    titleFa: 'شمشیر متوازن دیار',
    descriptionFa: 'تیغه‌ای خوش‌دست با تعادل دیرینه در حمله و دفاع.',
  }),
  wpn_composite_bow: Object.freeze({
    titleFa: 'کمان مرکب',
    descriptionFa: 'کمانی انعطاف‌پذیر و آزموده در دشت‌ها و کوهپایه‌ها.',
  }),
});

const WEAPON_MATERIAL_FA: Readonly<Record<WeaponMaterialKey, string>> = Object.freeze({
  mat_basalt_obsidian: 'بازالت و آبگینه سیاه آتشفشانی',
  mat_tempered_bronze: 'مفرغ آبدیده',
  mat_compressed_alloy: 'آلیاژ فشرده سنگین',
  mat_feather_composite: 'ترکیب سبک و انعطاف‌پذیر',
  mat_origin_crystal: 'بلور انرژی آغازین',
  mat_cryo_steel: 'فولاد سردسیر',
  mat_mythic_catalyst_alloy: 'آلیاژ اسطوره‌ای آمیخته با کاتالیزور',
});

const WEAPON_WEAKNESS_FA: Readonly<Record<WeaponWeaknessKey, string>> = Object.freeze({
  weak_high_stamina_cost: 'مصرف بالای توان و خستگی زودهنگام جنگجو',
  weak_wind_interference: 'حساسیت دقت تیر به بادهای تند',
  weak_energy_backlash: 'احتمال پس‌زدن انرژی هنگام استفاده پیوسته',
  weak_cold_brittleness: 'شکنندگی در سرمای شدید',
  weak_fragile_maintenance: 'نیاز به تنظیم و بازبینی مکانیکی منظم',
  weak_balanced_upkeep: 'هزینه نگهداری متعارف و پایدار',
});

const WEAPON_TIER_FA: Readonly<Record<WeaponTier, string>> = Object.freeze({
  standard: 'معیار',
  masterwork: 'استادانه',
  mythic_forged: 'اسطوره‌ساخت',
});

const WORKSHOP_TYPE_FA: Readonly<Record<WorkshopType, TranslatedTitleDescFa>> = Object.freeze({
  smithy: Object.freeze({
    titleFa: 'آهنگری و کوره',
    descriptionFa: 'کارگاه گداختن سنگ معدن، پتک‌کاری و آب‌دهی تیغه‌های فلزی.',
  }),
  alchemy_lab: Object.freeze({
    titleFa: 'کارگاه کیمیا و سازوکار',
    descriptionFa: 'آزمایشگاه تقطیر مواد، ترکیب آلیاژهای سبک و ساخت اجزای دقیق.',
  }),
  dao_atelier: Object.freeze({
    titleFa: 'نگارخانه انرژی مبدأ',
    descriptionFa: 'جایگاه حک نقش‌ها، هم‌ترازی گره‌ها و جاری‌ساختن انرژی آغازین.',
  }),
  arcane_loom: Object.freeze({
    titleFa: 'کارگاه بافت رمزآلود',
    descriptionFa: 'مرکز تنیدن الیاف ویژه و آمیختن کاتالیزورهای نادر در سازه سلاح.',
  }),
});

const CRAFTING_STAGE_FA: Readonly<Record<CraftingStageKey, string>> = Object.freeze({
  fetch_ore: 'آوردن سنگ معدن از انبار',
  smelt_furnace: 'گداختن فلز در کوره',
  hammer_anvil: 'کوبیدن و شکل‌دهی روی سندان',
  quench_blade: 'آب‌دهی و سردکردن تیغه',
  inspect_finish: 'بازبینی پایانی و تحویل',
  gather_reagent: 'گردآوری مواد اولیه ویژه',
  distill_essence: 'تقطیر عصاره و پاک‌سازی',
  infuse_crucible: 'آمیختن ترکیب در بوته',
  stabilize_vial: 'پایدارسازی و تعادل‌بخشی',
  seal_finish: 'مهر و بسته‌بندی نهایی',
  align_node: 'هم‌ترازی گره‌های انرژی',
  carve_sigil: 'حک نقش‌های باستانی',
  channel_origin: 'جاری‌ساختن انرژی آغازین',
  harmonize_core: 'هم‌نواسازی هسته سلاح',
  spin_filament: 'رشتن رشته‌های ظریف',
  weave_matrix: 'بافتن شبکه نگهدارنده',
  imbue_catalyst: 'آمیختن کاتالیزور اسطوره‌ای',
  temper_frame: 'استوارسازی قاب پایانی',
});

export function translateFaunaLayerFa(layer: FaunaLayer | string): string {
  if (layer in FAUNA_LAYER_FA) {
    return FAUNA_LAYER_FA[layer as FaunaLayer];
  }
  return 'موجود بومی سیاره';
}

export function translateFaunaBehaviorFa(behavior: FaunaBehaviorState | string): TranslatedTitleDescFa {
  if (behavior in FAUNA_BEHAVIOR_FA) {
    return FAUNA_BEHAVIOR_FA[behavior as FaunaBehaviorState];
  }
  return FAUNA_BEHAVIOR_FA.grazing;
}

export function translateMythicalStateFa(state: MythicalState | string): string {
  if (state in MYTHICAL_STATE_FA) {
    return MYTHICAL_STATE_FA[state as MythicalState];
  }
  return MYTHICAL_STATE_FA.dormant;
}

export function translateFaunaSpeciesFa(speciesKey: string): TranslatedTitleDescFa {
  return (
    FAUNA_SPECIES_FA[speciesKey] ?? {
      titleFa: 'گونه بومی ناشناخته',
      descriptionFa: 'جانوری سازگار با شرایط طبیعی این سیاره در حال زیست است.',
    }
  );
}

export function translateDomesticResourceFa(resourceKey: string): string {
  return DOMESTIC_RESOURCE_FA[resourceKey] ?? 'منبع پایه زیست‌بوم';
}

export function translateMythicalCatalystFa(catalystKey: string): TranslatedTitleDescFa {
  return (
    MYTHICAL_CATALYST_FA[catalystKey] ?? {
      titleFa: 'کاتالیزور نادر کیهانی',
      descriptionFa: 'ماده‌ای کمیاب برای ارتقای تسلیحات به رده اسطوره‌ای.',
    }
  );
}

export function translateWeaponArchetypeFa(
  archetype: WeaponArchetypeKey | string,
): TranslatedTitleDescFa {
  if (archetype in WEAPON_ARCHETYPE_FA) {
    return WEAPON_ARCHETYPE_FA[archetype as WeaponArchetypeKey];
  }
  return WEAPON_ARCHETYPE_FA.balanced_martial;
}

export function translateWeaponItemFa(weaponKey: string): TranslatedTitleDescFa {
  return (
    WEAPON_ITEM_FA[weaponKey] ?? {
      titleFa: 'سلاح بومی نژاد',
      descriptionFa: 'سلاحی طراحی‌شده متناسب با فیزیک و فرهنگ این دیار.',
    }
  );
}

export function translateWeaponMaterialFa(materialKey: WeaponMaterialKey | string): string {
  if (materialKey in WEAPON_MATERIAL_FA) {
    return WEAPON_MATERIAL_FA[materialKey as WeaponMaterialKey];
  }
  return WEAPON_MATERIAL_FA.mat_tempered_bronze;
}

export function translateWeaponWeaknessFa(weaknessKey: WeaponWeaknessKey | string): string {
  if (weaknessKey in WEAPON_WEAKNESS_FA) {
    return WEAPON_WEAKNESS_FA[weaknessKey as WeaponWeaknessKey];
  }
  return WEAPON_WEAKNESS_FA.weak_balanced_upkeep;
}

export function translateWeaponTierFa(tier: WeaponTier | string): string {
  if (tier in WEAPON_TIER_FA) {
    return WEAPON_TIER_FA[tier as WeaponTier];
  }
  return WEAPON_TIER_FA.standard;
}

export function translateWorkshopTypeFa(workshop: WorkshopType | string): TranslatedTitleDescFa {
  if (workshop in WORKSHOP_TYPE_FA) {
    return WORKSHOP_TYPE_FA[workshop as WorkshopType];
  }
  return WORKSHOP_TYPE_FA.smithy;
}

export function translateCraftingStageFa(stage: CraftingStageKey | string): string {
  if (stage in CRAFTING_STAGE_FA) {
    return CRAFTING_STAGE_FA[stage as CraftingStageKey];
  }
  return CRAFTING_STAGE_FA.inspect_finish;
}

// ---------------------------------------------------------------------------
// Pack 6-B — Pure Persian Workshop Interior Dictionary (Zero Latin)
// ---------------------------------------------------------------------------

const WORKSHOP_STATION_FA: Readonly<Record<WorkshopStationKey, string>> = Object.freeze({
  raw_storage: 'انبار مواد خام',
  primary_hearth: 'کوره و محراب مبدأ',
  craft_bench: 'سندان و میز کار',
  finishing_basin: 'حوضچه تثبیت و بازرسی',
  rest_stool: 'نیمکت استراحت کارگر',
});

const WORKSHOP_STATION_BY_TYPE_FA: Readonly<
  Record<WorkshopType, Readonly<Record<WorkshopStationKey, string>>>
> = Object.freeze({
  smithy: Object.freeze({
    raw_storage: 'انبار سنگ معدن',
    primary_hearth: 'کوره گداختن',
    craft_bench: 'سندان و پتک',
    finishing_basin: 'حوضچه آب‌دهی',
    rest_stool: 'نیمکت استراحت',
  }),
  alchemy_lab: Object.freeze({
    raw_storage: 'قفسه مواد اولیه',
    primary_hearth: 'دیگ کیمیا',
    craft_bench: 'میز تقطیر و ترکیب',
    finishing_basin: 'حوضچه تثبیت',
    rest_stool: 'نیمکت استراحت',
  }),
  dao_atelier: Object.freeze({
    raw_storage: 'گنجینه بلور و نقش',
    primary_hearth: 'محراب انرژی مبدأ',
    craft_bench: 'میز حک و تراز',
    finishing_basin: 'حوضچه هم‌نواسازی',
    rest_stool: 'نیمکت استراحت',
  }),
  arcane_loom: Object.freeze({
    raw_storage: 'انبار الیاف و کاتالیزور',
    primary_hearth: 'دیگ آمیزش رمزآلود',
    craft_bench: 'دار بافندگی',
    finishing_basin: 'میز بازبینی نهایی',
    rest_stool: 'نیمکت استراحت',
  }),
});

const WORKSHOP_TOOL_FA: Readonly<Record<WorkshopToolKey, string>> = Object.freeze({
  tool_hands_empty: 'بدون ابزار',
  tool_ore_tongs: 'انبر گداختن',
  tool_forging_hammer: 'پتک آهنگری',
  tool_quench_ladle: 'ملاقه آب‌دهی',
  tool_inspection_loupe: 'ذره‌بین بازرسی',
  tool_reagent_satchel: 'انبان مواد خام',
  tool_distill_alembic: 'انبیق تقطیر',
  tool_crucible_stirrer: 'هم‌زن بوته',
  tool_seal_stamp: 'مهر تثبیت',
  tool_node_compass: 'پرگار هم‌ترازی',
  tool_sigil_chisel: 'قلم نقش‌تراش',
  tool_origin_rod: 'عصای مبدأ',
  tool_tuning_fork: 'شاخک هم‌نوا',
  tool_filament_spindle: 'دوک رشته‌تاب',
  tool_loom_shuttle: 'ماکوی بافندگی',
  tool_catalyst_brush: 'قلم آمیزش',
  tool_frame_clamp: 'گیره استوارسازی',
});

const WORKSHOP_WORKER_STATE_FA: Readonly<Record<WorkshopWorkerStateKey, string>> = Object.freeze({
  working: 'در حال کار',
  walking: 'در حال جابه‌جایی',
  resting: 'در حال استراحت',
  inspecting: 'در حال بازبینی نهایی',
});

export function translateWorkshopStationFa(
  stationKey: WorkshopStationKey | string,
  workshopType?: WorkshopType,
): string {
  if (workshopType && workshopType in WORKSHOP_STATION_BY_TYPE_FA) {
    const table = WORKSHOP_STATION_BY_TYPE_FA[workshopType];
    if (stationKey in table) {
      return table[stationKey as WorkshopStationKey];
    }
  }
  if (stationKey in WORKSHOP_STATION_FA) {
    return WORKSHOP_STATION_FA[stationKey as WorkshopStationKey];
  }
  return WORKSHOP_STATION_FA.craft_bench;
}

export function translateWorkshopToolFa(toolKey: WorkshopToolKey | string): string {
  if (toolKey in WORKSHOP_TOOL_FA) {
    return WORKSHOP_TOOL_FA[toolKey as WorkshopToolKey];
  }
  return WORKSHOP_TOOL_FA.tool_hands_empty;
}

export function translateWorkshopWorkerStateFa(
  stateKey: WorkshopWorkerStateKey | string,
): string {
  if (stateKey in WORKSHOP_WORKER_STATE_FA) {
    return WORKSHOP_WORKER_STATE_FA[stateKey as WorkshopWorkerStateKey];
  }
  return WORKSHOP_WORKER_STATE_FA.working;
}

export const WORKSHOP_INTERIOR_UI_FA = Object.freeze({
  enterButton: 'ورود به کارگاه',
  exitButton: 'خروج از کارگاه',
  modalTitleFallback: 'نمای زنده کارگاه',
  levelLabel: 'سطح کارگاه',
  skillLabel: 'مهارت کارگر',
  craftingLabel: 'در حال ساخت',
  doctrineLabel: 'دکترین نژاد سازنده',
  materialLabel: 'ماده پایه',
  currentStageLabel: 'مرحله فعلی',
  overallProgressLabel: 'پیشرفت کل ساخت',
  completedCountLabel: 'ساخته‌شده در این بازدید',
  fatigueLabel: 'خستگی کارگر',
  moraleLabel: 'روحیه کارگر',
  toolInHandLabel: 'ابزار در دست',
  workerBadgeFallback: 'کارگر',
  floorMapAria: 'نقشه زنده ایستگاه‌های کاری کارگاه',
  preparingLabel: 'در حال آماده‌سازی فضای کارگاه…',
  mythicTag: 'اسطوره‌ساخت',
});

// ---------------------------------------------------------------------------
// Dev-Only Live Brain Inspector — Pure Persian Trace & Telemetry Dictionary
// (ZERO Latin letters or raw internal keys in returned values)
// ---------------------------------------------------------------------------

export type DevTraceCategoryKey = DevTraceEvent['category'];

export const DEV_TRACE_EVENT_KEYS: readonly string[] = Object.freeze([
  'crisis_triggered',
  'crisis_suppressed',
  'generation_evolved',
  'nesyan_school_shifted',
  'directive_applied',
  'climate_shifted',
  'diplomacy_pact',
  'diplomacy_war',
  'diplomacy_rebellion',
  'diplomacy_truce',
  'diplomacy_rebuilding',
  'chronicle_arc_started',
  'chronicle_arc_completed',
  'chronicle_story_yield_started',
  'chronicle_story_yield_ended',
  'fauna_mythical_awakened',
  'fauna_mythical_dormant',
  'weapon_doctrine_upgraded',
  'workshop_entered',
  'workshop_exited',
  'workshop_item_completed',
]);

export const DEV_TRACE_REASON_KEYS: readonly string[] = Object.freeze([
  'stability_dampener',
  'anti_soft_lock',
  'cooldown',
  'external_bias',
  'crisis_triggered',
  'thermal_hot_guard',
  'calm_window',
  'daily_cap',
  'pressure_below_threshold',
  'vm_evolution_cycle',
  'counter_school_adapt',
  'ecosystem_drift',
  'diplomacy_transition',
  'story_yield_active',
  'story_yield_released',
  'chronicle_cadence',
  'mythical_resonance',
  'catalyst_doctrine_sync',
  'player_workshop_focus',
  'player_workshop_close',
  'worker_cycle_complete',
  'directive_applied',
  'none',
]);

const DEV_TRACE_CATEGORY_FA: Readonly<Record<DevTraceCategoryKey, string>> = Object.freeze({
  core_crisis: 'بحران و هسته',
  climate: 'اقلیم و فرهنگ',
  diplomacy: 'دیپلماسی',
  chronicle: 'وقایع‌نامه و روایت',
  fauna_weapons: 'موجودات و سلاح‌ها',
  workshop: 'کارگاه داخلی',
});

const DEV_TRACE_EVENT_FA: Readonly<Record<string, string>> = Object.freeze({
  crisis_triggered: 'صدور هشدار بحران',
  crisis_suppressed: 'مهار صدور بحران',
  generation_evolved: 'تکامل نسل تازه شبکه رفتاری',
  nesyan_school_shifted: 'تغییر مکتب غالب نسیان',
  directive_applied: 'اعمال فرمان امضاشده',
  climate_shifted: 'تغییر اقلیم غالب سیاره',
  diplomacy_pact: 'امضای پیمان میان جناح‌ها',
  diplomacy_war: 'آغاز درگیری مرزی جناح‌ها',
  diplomacy_rebellion: 'شکل‌گیری ناآرامی داخلی',
  diplomacy_truce: 'درخواست آتش‌بس و میانجی‌گری',
  diplomacy_rebuilding: 'ورود جناح محافظت‌شده به بازسازی',
  chronicle_arc_started: 'آغاز زنجیره رویداد جانبی',
  chronicle_arc_completed: 'تکمیل زنجیره رویداد جانبی',
  chronicle_story_yield_started: 'توقف رویداد جانبی به احترام خط داستان اصلی',
  chronicle_story_yield_ended: 'ازسرگیری بررسی رویدادهای جانبی',
  fauna_mythical_awakened: 'بیداری موجود اسطوره‌ای',
  fauna_mythical_dormant: 'بازگشت موجود اسطوره‌ای به خواب کهن',
  weapon_doctrine_upgraded: 'ارتقای دکترین تسلیحات نژادها',
  workshop_entered: 'ورود به فضای داخلی کارگاه',
  workshop_exited: 'خروج از فضای داخلی کارگاه',
  workshop_item_completed: 'تکمیل ساخت سلاح توسط کارگر',
});

const DEV_TRACE_REASON_FA: Readonly<Record<string, string>> = Object.freeze({
  stability_dampener: 'میراگر پایداری برای سیاره آرام',
  anti_soft_lock: 'سپر اقتصاد ضعیف برای جلوگیری از بن‌بست',
  cooldown: 'دوره انتظار زمانی فعال',
  external_bias: 'سوگیری فرمان امضاشده بیرونی',
  crisis_triggered: 'عبور فشار ترکیبی از آستانه هشدار',
  thermal_hot_guard: 'محافظ حرارتی در وضعیت داغ',
  calm_window: 'پنجره آرامش آغازین بازی',
  daily_cap: 'رسیدن به سقف مجاز بحران روزانه',
  pressure_below_threshold: 'فشار ترکیبی پایین‌تر از آستانه',
  vm_evolution_cycle: 'تکمیل چرخه تکامل رفتار عامل‌ها',
  counter_school_adapt: 'هم‌سویی نسیان با مکتب متقابل بازیکن',
  ecosystem_drift: 'گذار تدریجی اقلیم در بوم‌سازگان',
  diplomacy_transition: 'دگرگونی موازنه و روابط میان جناح‌ها',
  story_yield_active: 'اولویت کامل با خط داستانی اصلی',
  story_yield_released: 'پایان صحنه داستانی اصلی',
  chronicle_cadence: 'پایش دوره‌ای زنجیره‌های رویداد',
  mythical_resonance: 'تأثیر چگالی انرژی آغازین و اقلیم',
  catalyst_doctrine_sync: 'همگام‌سازی کاتالیزور نادر با دکترین سلاح',
  player_workshop_focus: 'بازکردن نمای داخلی کارگاه توسط بازیکن',
  player_workshop_close: 'بستن نمای داخلی کارگاه',
  worker_cycle_complete: 'پایان مراحل ساخت و بازبینی نهایی کارگر',
  directive_applied: 'تأیید و اجرای فرمان در درگاه امن',
  none: 'بدون دلیل ویژه',
});

const DEV_TRACE_META_LABEL_FA: Readonly<Record<string, string>> = Object.freeze({
  pressure: 'فشار بحران',
  rawPressure: 'فشار خام',
  severity: 'شدت',
  economy: 'سلامت اقتصاد',
  biasAvg: 'میانگین سوگیری',
  cooldownHours: 'انتظار (ساعت)',
  generation: 'نسل',
  diversity: 'تنوع ژنوم',
  schoolId: 'کد مکتب',
  fromClimateId: 'اقلیم پیشین',
  toClimateId: 'اقلیم تازه',
  activeArcCount: 'زنجیره فعال',
  count: 'شمار',
  awakenedCount: 'بیدار',
  mythicCount: 'سلاح اسطوره‌ای',
  evolutionVersion: 'نسخه دکترین',
  completedItems: 'ساخته‌شده',
  workshopLevel: 'سطح کارگاه',
});

const THERMAL_TIER_FA: Readonly<Record<ThermalTier, string>> = Object.freeze({
  cool: 'خنک و آزاد',
  warm: 'معتدل و کنترل‌شده',
  hot: 'داغ و کم‌مصرف',
});

const WHITELISTED_ACTION_FA: Readonly<Record<WhitelistedAiAction, string>> = Object.freeze({
  NO_OP: 'در انتظار و بدون اقدام',
  SHIFT_NESYAN_SCHOOL: 'تغییر مکتب نسیان',
  ISSUE_CRISIS_FOREWARNING: 'صدور هشدار بحران',
  PROPOSE_CITY_PACT: 'پیشنهاد پیمان پنجاه شهر',
  PROPOSE_EMERGENT_BUILDING: 'پیشنهاد بنای نوظهور',
  PROPOSE_REACTIVE_JOB: 'پیشنهاد پیشه واکنشی',
  TRIGGER_ADVISOR_REPORT: 'گزارش مشاور سیاره',
});

export const DEV_META_DIM_LABELS_FA: readonly string[] = Object.freeze([
  'سلامت اقتصاد',
  'شادی مردم',
  'امنیت شهرها',
  'مقیاس جمعیت',
  'نسبت جنگ',
  'میزان دیپلماسی',
  'گسترش شهرها',
  'لایه پیشرفت',
  'گرایش علم',
  'گرایش اسطوره',
  'گرایش عرفان',
  'گرایش جادو',
  'سوگیری رفتاری نخست',
  'سوگیری رفتاری دوم',
  'سوگیری رفتاری سوم',
  'تنوع ژنوم',
]);

export function translateDevTraceCategoryFa(category: DevTraceCategoryKey | string): string {
  if (category in DEV_TRACE_CATEGORY_FA) {
    return DEV_TRACE_CATEGORY_FA[category as DevTraceCategoryKey];
  }
  return DEV_TRACE_CATEGORY_FA.core_crisis;
}

export function translateDevTraceEventFa(eventKey: string): string {
  return DEV_TRACE_EVENT_FA[eventKey] ?? 'تصمیم راهبردی تازه ثبت شد';
}

export function translateDevTraceReasonFa(reasonKey: string): string {
  return DEV_TRACE_REASON_FA[reasonKey] ?? DEV_TRACE_REASON_FA.none;
}

export function translateDevTraceMetaLabelFa(metaKey: string): string {
  return DEV_TRACE_META_LABEL_FA[metaKey] ?? 'مقدار عددی';
}

export function translateThermalTierFa(tier: ThermalTier | string): string {
  if (tier in THERMAL_TIER_FA) {
    return THERMAL_TIER_FA[tier as ThermalTier];
  }
  return THERMAL_TIER_FA.cool;
}

export function translateAiActionFa(action: WhitelistedAiAction | string): string {
  if (action in WHITELISTED_ACTION_FA) {
    return WHITELISTED_ACTION_FA[action as WhitelistedAiAction];
  }
  return WHITELISTED_ACTION_FA.NO_OP;
}


// ---------------------------------------------------------------------------
// Command Room Unified Narrative Event Graph Copy (100% Pure Persian, 12-18 words)
// ---------------------------------------------------------------------------

export interface NarrativeEventCopyEntryFa {
  readonly titleFa: string;
  readonly promptFa: string;
  readonly winFa: string;
  readonly lossFa: string;
}

export const NARRATIVE_EVENT_COPY_FA: Readonly<Record<string, NarrativeEventCopyEntryFa>> =
  Object.freeze({
    EV_01_MAGMA_WATER_HOOK: Object.freeze({
      titleFa: 'آفرینش زیر فشار گدازه',
      promptFa: 'رگِ ماگما به حاشیه شهر رسید؛ مسیرِ آب را باز کن تا سنگِ داغ مهار شود.',
      winFa: 'گدازه به صخره بازالتی سرد شد؛ آسیاب‌ها جان گرفتند و نخستین قایق‌ها به آب افتادند.',
      lossFa: 'سیلاب موقت حاشیه روستا را گرفت؛ شیب زمین را اصلاح کن تا تولید بازگردد.',
    }),
    EV_02_IRON_ULTIMATUM: Object.freeze({
      titleFa: 'پیام کاووسِ آهنین از مدار',
      promptFa: 'تو هنوز با خشت و قصه سیاره می‌سازی؟ در کهکشان، موزه‌ها را می‌بلعند.',
      winFa: 'پاسخِ خردمندانه تو دانشمندان را برانگیخت؛ شتاب پژوهش در رصدخانه بیشتر شد.',
      lossFa: 'شتاب‌زدگی نظامی بدون ذخیره نان، چرخه اقتصاد شهر را تحت فشار گذاشت.',
    }),
    EV_03_FIRST_DUNGEON_TEST: Object.freeze({
      titleFa: 'آزمون نخستین دروازه غرق‌شده',
      promptFa: 'دروازه کهن در ساحل نمایان شد؛ آرایش سه خطه را ببند و به تالار نخست بتاز.',
      winFa: 'طلسمِ دروازه شکست و قهرمانانت با رازِ دائو و سنگ‌های مانا بیرون آمدند.',
      lossFa: 'قهرمانانت زمین‌گیر شدند؛ آرایشِ مکتب‌ها را عوض کن و دوباره بتاز.',
    }),
    EV_04_ECO_HAZARD_BUILDUP: Object.freeze({
      titleFa: 'فشار اکوسیستم و خشکسالی',
      promptFa: 'رودخانه حیات خشک شد و خاک ترک برداشت؛ معمار، چشمه تازه بگشا تا شهر زنده بماند.',
      winFa: 'چشمه‌ها دوباره جوشیدند، وحوش عقب نشستند و روحیه مردم سراسر فلات اوج گرفت.',
      lossFa: 'کمبود آب و غذا چرخه زیست را فرسوده کرد؛ پیش از قحطی، توازن را برگردان.',
    }),
    EV_05_CRISIS_FOREWARN: Object.freeze({
      titleFa: 'هشدار پیش‌نگری بحران مداری',
      promptFa: 'ناوگانِ سیاره آهن مدارِ تو را نشانه رفته؛ سپرِ افلاک را بیدار کن، فرصت درنگ نیست!',
      winFa: 'سپرهای دفاعی و فرمان شورا پیش از ضربه نخست، توازن شهر را حفظ کردند.',
      lossFa: 'تأخیر در آمادگی، فشار بحران را مستقیم به استحکامات مرزی کشاند.',
    }),
    EV_06_LAST_BREATH_NEAR_MISS: Object.freeze({
      titleFa: 'واپسین نفس و نجات معجزه‌آسا',
      promptFa: 'دژِ مرزی فروریخت! هنوز دیر نشده معمار؛ سپاه را گرد بیاور و شکاف را ببند.',
      winFa: 'در واپسین ثانیه‌ها شکاف بسته شد؛ این نجات معجزه‌آسا پاداش تاب‌آوری شهر را افزود.',
      lossFa: 'بخشی از بارو آسیب دید؛ با مرمت به‌موقع می‌توانی خط دفاعی را دوباره استوار کنی.',
    }),
    EV_07_BOSS_VENDETTA: Object.freeze({
      titleFa: 'انتقام در تالارهای دیوِ سپید',
      promptFa: 'پژواکِ نبرد پیشین هنوز در تالارهای سنگی پیچیده است؛ این بار سپر دیو را درهم بشکن.',
      winFa: 'دیوِ سپید زانو زد؛ پژواکِ گرزِ پهلوانانت هنوز در تالارهای سنگیِ جهنم می‌پیچد.',
      lossFa: 'عقب‌نشینی تاکتیکی ناگزیر شد؛ نیروها را در سربازخانه تازه کن و برای دور بعد برگرد.',
    }),
    EV_08_MERCY_BOON_RESCUE: Object.freeze({
      titleFa: 'کاروان امداد و پیمان بقا',
      promptFa: 'انبارهای غله خالی‌اند؛ پیش از غروب، نان و دادگری را به شهر برگردان.',
      winFa: 'کاروان امداد هم‌پیمانان رسید و جریان نان و طلای شهر دوباره برقرار شد.',
      lossFa: 'ذخایر اضطراری فعال شد تا چراغ شهر خاموش نشود؛ با آرامش چرخه‌ها را بساز.',
    }),
    EV_09_ANTI_BOREDOM_DISCOVERY: Object.freeze({
      titleFa: 'کشفِ ژرفای اقیانوس و کتیبه کهن',
      promptFa: 'هیولای ژرفا خاموش شد و مرواریدِ انرژیِ مبدأ در دستانِ غواصانت دوباره درخشید.',
      winFa: 'کتیبه ایران‌شهر و یادگار گمشده از ژرفای دریا بیرون کشیده شد.',
      lossFa: 'بدنه کاوشگر در فشار ژرفا ترک برداشت؛ پس از تعمیر، گنجینه هنوز در انتظار توست.',
    }),
    EV_10_FACTION_BETRAYAL_PACT: Object.freeze({
      titleFa: 'پیمان یا تفرقه پنجاه شهر',
      promptFa: 'تفرقه میانِ شهرهای فلات افتاده است؛ امروز پیمان ببند پیش از آنکه مرزها بسوزد!',
      winFa: 'پیمانِ پنجاه شهر بسته شد؛ هیچ طوفانی این دیوارِ متحد را نمی‌شکند.',
      lossFa: 'اختلاف دیپلماتیک به محاصره مرزی انجامید؛ برای ترمیم اعتماد، کاروان دوستی بفرست.',
    }),
    EV_11_EVENT_HORIZON_CLIMAX: Object.freeze({
      titleFa: 'افقِ رویداد و آیین تناسخ کیهانی',
      promptFa: 'سیاه‌چاله بر فراز مدار می‌تپد؛ جشن نوروز را برپا کن تا نام این سیاره جاودانه شود.',
      winFa: 'جشنِ نوروز در کهکشان طنین انداخت؛ نامِ این سیاره در کتابخانه ازلی جاودانه شد.',
      lossFa: 'از خاکسترِ این مدار، بذرِ نوین با میراث قوانین دائو و یادگار کهن برمی‌خیزد.',
    }),
  });

export function translateNarrativeEventFa(
  eventId: string,
  mode: 'prompt' | 'win' | 'loss' = 'prompt',
): string {
  const entry = NARRATIVE_EVENT_COPY_FA[eventId];
  if (!entry) {
    return 'آهنگ جهان زیر نگاه تو در حال شکل‌گیری است؛ تصمیم بعدی مسیر تمدن را می‌سازد.';
  }
  if (mode === 'win') return entry.winFa;
  if (mode === 'loss') return entry.lossFa;
  return entry.promptFa;
}
