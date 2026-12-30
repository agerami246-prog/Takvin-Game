/**
 * @file TacticalSiegeModal.tsx
 * @description Roadmap 5 — Complete Lazy-Loaded Tactical Siege Command Hub (Waves 1–4 / Global Phases 181–200).
 * Guides the player seamlessly through:
 * 1) Pre-Battle Deployment + Live Command vs. Auto-Resolve choice (Phases 16–17)
 * 2) Live 3D 500-Unit Tactical Siege with TacticalSiege3D + TacticalCommandHud (Phases 11–15)
 * 3) After-Action Report, Campaign Loot & 200/200 Gold Stress Seal (Phases 18–20)
 */

import React, { useEffect, useMemo, useState } from 'react';
import { TacticalSiege3D } from './TacticalSiege3D';
import { TacticalCommandHud } from './TacticalCommandHud';
import {
  createTacticalSiegeMap,
  createTacticalFlowFieldContext,
  spawnUnitIntoCrowd,
  recomputeFlowFieldZeroAlloc,
  createCityFortificationState,
  createCommanderOrderState,
  issueCommanderOrder,
  createHeroAbilityCooldownMap,
  triggerTacticalHeroAbility,
  createActiveSiegeAsset,
  executeSiegeAssetStrike,
  createTacticalVfxPool,
  spawnTacticalVfxZeroAlloc,
  VFX_TYPE_ARROW,
  VFX_TYPE_SMOKE,
  createTacticalCameraRigState,
  setTacticalCameraPreset,
  createAutoDeploymentPlan,
  reassignSquadDeploymentZone,
  DEPLOYMENT_ZONES,
  computeSiegePowerForecast,
  runDeterministicAutoResolve,
  createInitialSiegeCampaignState,
  recordSiegeCampaignOutcome,
  buildBattleAfterActionReport,
  runTacticalSiege500UnitStressAudit,
  type TacticalFormationId,
  type CommanderOrderType,
  type TacticalCameraPresetId,
  type TacticalHeroAbilityId,
  type SiegeAssetId,
  type DeploymentZoneId,
  type BattleAfterActionReport,
  type SiegeThermalProfileId,
} from '../utils/tacticalSiege';

export interface TacticalSiegeModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly cityNameFa?: string;
  readonly cityTier?: number;
  readonly thermalProfile?: SiegeThermalProfileId;
}

type SiegeModalStage = 'prep' | 'live_battle' | 'aar';

export const TacticalSiegeModal: React.FC<TacticalSiegeModalProps> = ({
  isOpen,
  onClose,
  cityNameFa = 'دژ مرزی کهن‌بارو',
  cityTier = 4,
  thermalProfile = 'ultra_cool',
}) => {
  const [stage, setStage] = useState<SiegeModalStage>('prep');
  const [deployment, setDeployment] = useState(() =>
    createAutoDeploymentPlan({ cityTier, infantryCount: 140, archerCount: 90, cavalryCount: 70, siegeCount: 20 }),
  );
  const [isPaused, setIsPaused] = useState(false);
  const [activeFormation, setActiveFormation] = useState<TacticalFormationId>('shield_wall');
  const [activeOrder, setActiveOrder] = useState<CommanderOrderType>('advance');
  const [activeCameraPreset, setActiveCameraPreset] = useState<TacticalCameraPresetId>('tactical_mid');
  const [attackerMorale, setAttackerMorale] = useState(92);
  const [defenderMorale, setDefenderMorale] = useState(86);
  const [gateBreached, setGateBreached] = useState(false);
  const [liveUnitCounts, setLiveUnitCounts] = useState<{ attackers: number; defenders: number }>({
    attackers: 320,
    defenders: 180,
  });
  const [mainGateHpPct, setMainGateHpPct] = useState(100);
  const [latestBarkFa, setLatestBarkFa] = useState(
    '۵۰۰ یگان آماده نبرد هستند؛ فرمان آرایش یا یورش به دروازه را صادر کنید.',
  );
  const [aarReport, setAarReport] = useState<BattleAfterActionReport | null>(null);
  const [stressCert, setStressCert] = useState(() =>
    runTacticalSiege500UnitStressAudit(thermalProfile, 6),
  );

  // Live simulation runtime instances
  const runtime = useMemo(() => {
    const map = createTacticalSiegeMap(200, cityTier, 32);
    const crowd = createTacticalFlowFieldContext(map, 500);
    const fort = createCityFortificationState(map);
    const orders = createCommanderOrderState('shield_wall');
    const heroCooldowns = createHeroAbilityCooldownMap();
    const vfxPool = createTacticalVfxPool(thermalProfile, thermalProfile === 'ultra_cool');
    const cameraRig = createTacticalCameraRigState(64, 'tactical_mid');
    const ram = createActiveSiegeAsset('ram_live', 'battering_ram', 32, 46);
    const dragon = createActiveSiegeAsset('dragon_live', 'dragon', 30, 50);

    // Populate 320 attackers + 180 defenders = 500 units
    for (let i = 0; i < 320; i++) {
      const col = i % 20;
      const row = Math.floor(i / 20);
      spawnUnitIntoCrowd(crowd, 12 + col * 2.0, 48 + row * 0.85, 0, (i % 4) as 0 | 1 | 2 | 3, 4.0, 0.45, 92);
    }
    for (let j = 0; j < 180; j++) {
      const col = j % 15;
      const row = Math.floor(j / 15);
      spawnUnitIntoCrowd(crowd, 18 + col * 1.9, 18 + row * 1.3, 1, (j % 3) as 0 | 1 | 2, 3.4, 0.45, 86);
    }

    const plaza = map.pointsOfInterest.find((p) => p.id === 'central_plaza')!;
    recomputeFlowFieldZeroAlloc(crowd, map, plaza.cellX, plaza.cellZ);

    return { map, crowd, fort, orders, heroCooldowns, vfxPool, cameraRig, ram, dragon };
  }, [cityTier, thermalProfile]);

  useEffect(() => {
    if (stage !== 'live_battle') return;
    const sample = () => {
      let attackers = 0;
      let defenders = 0;
      const crowd = runtime.crowd;
      for (let i = 0; i < crowd.alive.length; i += 1) {
        if (crowd.alive[i]) {
          if (crowd.team[i] === 0) attackers += 1;
          else defenders += 1;
        }
      }
      setLiveUnitCounts({ attackers, defenders });
    };
    sample();
    const id = window.setInterval(sample, 400);
    return () => window.clearInterval(id);
  }, [stage, runtime.crowd]);

  const forecast = useMemo(
    () => computeSiegePowerForecast(deployment, 180, cityTier),
    [deployment, cityTier],
  );

  if (!isOpen) return null;

  const handleZoneChange = (squadId: string, zone: DeploymentZoneId) => {
    const nextPlan = {
      ...deployment,
      squads: deployment.squads.map((s) => ({ ...s })),
    };
    reassignSquadDeploymentZone(nextPlan, squadId, zone);
    setDeployment(nextPlan);
  };

  const handleAutoResolve = () => {
    const res = runDeterministicAutoResolve(deployment, 180, cityTier, 200);
    const campaign = createInitialSiegeCampaignState();
    const outcome = recordSiegeCampaignOutcome(campaign, {
      cityId: `city_tier_${cityTier}`,
      cityNameFa,
      cityTier,
      victory: res.victory,
      commandMode: 'auto_resolve',
      startingArmyCount: deployment.totalAttackerUnits,
      rawCasualties: res.attackerCasualties,
    });
    const report = buildBattleAfterActionReport({
      victory: res.victory,
      cityNameFa,
      durationSec: res.durationSecSimulated,
      finalAttackerMorale: res.finalAttackerMorale,
      squads: deployment.squads.map((sq) => ({
        squadId: sq.squadId,
        unitClass: sq.unitClass,
        deployed: sq.count,
        survived: Math.max(0, sq.count - Math.round(outcome.appliedCasualties / 4)),
        damageDealt: sq.count * 24,
        kills: Math.round(sq.count * 0.45),
      })),
      heroes: deployment.heroes.map((h, idx) => ({
        heroId: h.heroId,
        nameFa: h.nameFa,
        damageDealt: 1800 - idx * 350,
        abilitiesCast: 2,
        moraleRestored: 32,
      })),
      loot: outcome.loot,
    });
    setAarReport(report);
    setStage('aar');
  };

  const handleFinishLiveBattle = () => {
    const victory = gateBreached || defenderMorale < 45 || attackerMorale >= defenderMorale;
    const campaign = createInitialSiegeCampaignState();
    const casualties = Math.round(deployment.totalAttackerUnits * (victory ? 0.14 : 0.28));
    const outcome = recordSiegeCampaignOutcome(campaign, {
      cityId: `city_tier_${cityTier}`,
      cityNameFa,
      cityTier,
      victory,
      commandMode: 'live_command',
      startingArmyCount: deployment.totalAttackerUnits,
      rawCasualties: casualties,
    });
    const report = buildBattleAfterActionReport({
      victory,
      cityNameFa,
      durationSec: 68,
      finalAttackerMorale: attackerMorale,
      squads: deployment.squads.map((sq) => ({
        squadId: sq.squadId,
        unitClass: sq.unitClass,
        deployed: sq.count,
        survived: Math.max(0, sq.count - Math.round(outcome.appliedCasualties / 4)),
        damageDealt: sq.count * 31,
        kills: Math.round(sq.count * 0.6),
      })),
      heroes: deployment.heroes.map((h, idx) => ({
        heroId: h.heroId,
        nameFa: h.nameFa,
        damageDealt: 2450 - idx * 420,
        abilitiesCast: 3,
        moraleRestored: 48,
      })),
      loot: outcome.loot,
    });
    setAarReport(report);
    setStage('aar');
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/92 p-3 sm:p-5"
      role="dialog"
      aria-label="فرماندهی تاکتیکی و محاصره شهرها"
    >
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col gap-3 overflow-y-auto rounded-2xl border border-cyan-500/35 bg-slate-900 p-4 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-bold text-cyan-200 sm:text-lg">
              فرماندهی تاکتیکی و محاصره — {cityNameFa}
            </h2>
            <p className="text-xs text-slate-400">
              نقشه راه ۵ (۲۰/۲۰ فاز — ۲۰۰/۲۰۰ کل) · موتور ۵۰۰ یگان Zero-Allocation · حالت{' '}
              {thermalProfile === 'ultra_cool' ? 'فوق‌خنک' : 'متعادل'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:border-rose-400 cursor-pointer"
          >
            بستن
          </button>
        </div>

        {/* STAGE 1: Pre-Battle Deployment & Live vs Auto-Resolve */}
        {stage === 'prep' && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-700 bg-slate-950/80 p-3">
                <div className="text-xs text-slate-400">توازن قدرت لشکرکشی</div>
                <div className="mt-1 text-base font-bold text-cyan-300">
                  شانس پیروزی {forecast.winProbabilityPct.toLocaleString('fa-IR')}٪ ({forecast.riskLabelFa})
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  تلفات تخمینی فرماندهی زنده: ~{forecast.estimatedLiveCommandCasualtyPct}٪ · خودکار: ~
                  {forecast.estimatedAutoResolveCasualtyPct}٪
                </div>
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-950/80 p-3">
                <div className="text-xs text-slate-400">ترکیب نیروهای آماده</div>
                <div className="mt-1 text-base font-bold text-amber-200">
                  {deployment.totalAttackerUnits.toLocaleString('fa-IR')} سرباز + ۲ قهرمان + ۴ ادوات/موجود
                </div>
                <div className="mt-1 text-xs text-slate-400">منجنیق، دژکوب، ققنوس آتشین و اژدهای کهن</div>
              </div>
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3">
                <div className="text-xs text-emerald-300">گواهی استرس ۵۰۰ یگان (فاز ۲۰۰)</div>
                <div className="mt-1 text-sm font-bold text-emerald-100">
                  {stressCert.certified ? 'تأییدشده ✅' : 'در حال بررسی'} · {stressCert.avgTickMs}ms/tick
                </div>
                <div className="mt-1 text-xs text-emerald-200/80">
                  Draw Call ارتش: {stressCert.totalArmyDrawCalls} · سقف VFX: {stressCert.vfxActiveCap}
                </div>
              </div>
            </div>

            {/* Deployment Zones */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {deployment.squads.map((sq) => (
                <div
                  key={sq.squadId}
                  className="flex flex-col gap-2 rounded-xl border border-slate-700 bg-slate-950/70 p-3"
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-cyan-200">
                      دسته {sq.unitClass} ({sq.count.toLocaleString('fa-IR')} نفر)
                    </span>
                    <span className="text-slate-400">{DEPLOYMENT_ZONES[sq.zone].labelFa}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['south_center', 'west_flank', 'east_flank'] as const).map((zId) => (
                      <button
                        key={zId}
                        type="button"
                        onClick={() => handleZoneChange(sq.squadId, zId)}
                        className={`min-h-[44px] rounded-lg border px-2 text-[11px] font-medium cursor-pointer ${
                          sq.zone === zId
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                            : 'border-slate-700 bg-slate-900 text-slate-300'
                        }`}
                      >
                        {zId === 'south_center' ? 'دروازه اصلی' : zId === 'west_flank' ? 'جناح غربی' : 'جناح شرقی'}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Live vs Auto-Resolve Actions */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setStage('live_battle')}
                className="min-h-[48px] rounded-xl border border-cyan-400 bg-cyan-500/25 px-4 py-3 text-sm font-bold text-cyan-50 hover:bg-cyan-500/35 cursor-pointer"
              >
                ⚔️ ورود به فرماندهی زنده سه‌بعدی (۵۰۰ یگان)
              </button>
              <button
                type="button"
                onClick={handleAutoResolve}
                className="min-h-[48px] rounded-xl border border-amber-400/70 bg-amber-500/20 px-4 py-3 text-sm font-bold text-amber-100 hover:bg-amber-500/30 cursor-pointer"
              >
                ⚡ محاسبه خودکار سریع (Auto-Resolve)
              </button>
            </div>
          </div>
        )}

        {/* STAGE 2: Live 3D Tactical Siege */}
        {stage === 'live_battle' && (
          <div className="flex flex-col gap-3">
            <div className="h-[340px] w-full sm:h-[420px]">
              <TacticalSiege3D
                map={runtime.map}
                crowd={runtime.crowd}
                vfxPool={runtime.vfxPool}
                cameraRig={runtime.cameraRig}
                isPaused={isPaused}
                gateBreached={gateBreached}
                thermalProfile={thermalProfile}
                prefersReducedMotion={thermalProfile === 'ultra_cool'}
              />
            </div>

            <TacticalCommandHud
              attackerUnitsAlive={liveUnitCounts.attackers}
              defenderUnitsAlive={liveUnitCounts.defenders}
              attackerMorale={attackerMorale}
              defenderMorale={defenderMorale}
              mainGateHpPct={mainGateHpPct}
              activeFormation={activeFormation}
              activeOrder={activeOrder}
              activeCameraPreset={activeCameraPreset}
              isPaused={isPaused}
              latestBarkFa={latestBarkFa}
              onSelectFormation={(formId) => {
                const res = issueCommanderOrder(runtime.orders, {
                  type: 'switch_formation',
                  formationId: formId,
                  squadIds: ['sq_infantry', 'sq_archer', 'sq_cavalry'],
                });
                setActiveFormation(formId);
                if (res.record) setLatestBarkFa(res.record.barkFa);
              }}
              onIssueOrder={(orderType) => {
                const res = issueCommanderOrder(runtime.orders, {
                  type: orderType,
                  squadIds: ['sq_infantry', 'sq_archer', 'sq_cavalry'],
                });
                setActiveOrder(orderType);
                if (res.record) setLatestBarkFa(res.record.barkFa);
                if (orderType === 'focus_target') {
                  for (let i = 0; i < 16; i++) {
                    spawnTacticalVfxZeroAlloc(runtime.vfxPool, VFX_TYPE_ARROW, 28 + (i % 8), 5, 48, 0, 5, -9, 1.1);
                  }
                }
              }}
              onTriggerHeroAbility={(abilityId) => {
                runtime.heroCooldowns[abilityId] = 0;
                const res = triggerTacticalHeroAbility(runtime.heroCooldowns, abilityId, 'S');
                setLatestBarkFa(res.barkFa);
                if (res.moraleRestored > 0) {
                  setAttackerMorale((m) => Math.min(100, m + 12));
                }
                if (res.shockwaveDamage > 0) {
                  setDefenderMorale((m) => Math.max(0, m - 14));
                }
              }}
              onTriggerSiegeAsset={(assetId: SiegeAssetId) => {
                const unit = assetId === 'dragon' ? runtime.dragon : runtime.ram;
                unit.cooldownSec = 0;
                const res = executeSiegeAssetStrike(unit, runtime.fort, runtime.map, 'main_gate');
                setLatestBarkFa(res.barkFa);
                const mainGate = runtime.fort.gates[0];
                setMainGateHpPct((mainGate.hp / mainGate.maxHp) * 100);
                if (res.breachJustOpened) {
                  setGateBreached(true);
                  setDefenderMorale((m) => Math.max(0, m - 25));
                }
                for (let i = 0; i < 12; i++) {
                  spawnTacticalVfxZeroAlloc(runtime.vfxPool, VFX_TYPE_SMOKE, 32 + (i % 4) - 2, 2, 44, 0, 2.5, 0, 1.4);
                }
              }}
              onChangeCameraPreset={(preset) => {
                setTacticalCameraPreset(runtime.cameraRig, preset);
                setActiveCameraPreset(preset);
              }}
              onTogglePause={() => setIsPaused((p) => !p)}
              onFinishSiege={handleFinishLiveBattle}
            />
          </div>
        )}

        {/* STAGE 3: After-Action Report (AAR) */}
        {stage === 'aar' && aarReport && (
          <div className="flex flex-col gap-3">
            <div className="rounded-2xl border border-amber-400/50 bg-amber-950/25 p-4">
              <div className="text-base font-bold text-amber-200">
                {aarReport.victory ? '🏆 پیروزی و فتح شهر!' : '🛡️ عقب‌نشینی منظم تاکتیکی'}
              </div>
              <p className="mt-1 text-sm text-amber-50">{aarReport.epicSummaryFa}</p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-300">
                <span>پهلوان برتر میدان: {aarReport.mvpHeroNameFa}</span>
                <span>برترین دسته: {aarReport.topDamageSquadLabelFa}</span>
                <span>روحیه پایانی: {aarReport.finalAttackerMorale}٪ ({aarReport.moraleBandLabelFa})</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-xs">
                <div className="text-slate-400">غنایم طلا</div>
                <div className="mt-0.5 text-sm font-bold text-amber-300">
                  +{aarReport.loot.gold.toLocaleString('fa-IR')}
                </div>
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-xs">
                <div className="text-slate-400">سنگ مانا</div>
                <div className="mt-0.5 text-sm font-bold text-cyan-300">
                  +{aarReport.loot.manaStones.toLocaleString('fa-IR')}
                </div>
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-xs">
                <div className="text-slate-400">چوب و آهن</div>
                <div className="mt-0.5 text-sm font-bold text-emerald-300">
                  +{aarReport.loot.wood.toLocaleString('fa-IR')} / +{aarReport.loot.iron.toLocaleString('fa-IR')}
                </div>
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-xs">
                <div className="text-slate-400">تجربه هر قهرمان</div>
                <div className="mt-0.5 text-sm font-bold text-indigo-300">
                  +{aarReport.loot.heroXpEach.toLocaleString('fa-IR')} XP
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setStressCert(runTacticalSiege500UnitStressAudit(thermalProfile, 8));
                  setStage('prep');
                }}
                className="min-h-[44px] rounded-xl border border-cyan-400/60 bg-cyan-500/20 px-4 text-xs font-semibold text-cyan-100 cursor-pointer"
              >
                لشکرکشی دوباره
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl border border-emerald-400/60 bg-emerald-500/20 px-4 text-xs font-semibold text-emerald-100 cursor-pointer"
              >
                بازگشت به نقشه سیاره
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TacticalSiegeModal;
