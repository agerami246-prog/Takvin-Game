import React, { useState } from 'react';
import {
  Building2,
  Crown,
  LogOut,
  PlusCircle,
  Rocket,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  FOUND_CLAN_GOLD_COST,
  MAX_STATION_LEVEL,
  MILITARY_AID_ENERGY_COST,
  MILITARY_AID_GOLD_COST,
  STATION_CONTRIBUTION_ENERGY_COST,
  STATION_CONTRIBUTION_MATERIALS_COST,
  SUGGESTED_FEDERATIONS,
  evaluateClanSummary,
  getClanMemberCapacity,
  type ClanFederationState,
  type ClanMemberRole,
  type SuggestedFederationId,
} from '../utils/clanFederationEngine';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';

export interface ClanFederationPanelProps {
  clanState: ClanFederationState;
  resources: { materials: number; energy: number; gold: number };
  language?: AppLanguage;
  onFoundClan: (clanName: string, clanTag: string) => void;
  onJoinSuggested: (federationId: SuggestedFederationId) => void;
  onLeaveClan: () => void;
  onRecruitFriend: (friendName: string) => void;
  onContributeStation: () => void;
  onDispatchAid: (memberId: string) => void;
}

function getRoleBadgeText(role: ClanMemberRole, language: AppLanguage): string {
  if (role === 'founder') {
    return pickLocalizedText('بنیان‌گذار', 'Founder', language);
  }
  if (role === 'commander') {
    return pickLocalizedText('فرمانده', 'Commander', language);
  }
  return pickLocalizedText('متحد', 'Ally', language);
}

function getRoleBadgeClasses(role: ClanMemberRole): string {
  if (role === 'founder') {
    return 'bg-amber-500/20 text-amber-300 border-amber-400/40';
  }
  if (role === 'commander') {
    return 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40';
  }
  return 'bg-slate-700/60 text-slate-200 border-slate-600/60';
}

export const ClanFederationPanel: React.FC<ClanFederationPanelProps> = ({
  clanState,
  resources,
  language = 'fa',
  onFoundClan,
  onJoinSuggested,
  onLeaveClan,
  onRecruitFriend,
  onContributeStation,
  onDispatchAid,
}) => {
  const [clanNameInput, setClanNameInput] = useState('');
  const [clanTagInput, setClanTagInput] = useState('');
  const [friendNameInput, setFriendNameInput] = useState('');

  const dir = getLanguageDirection(language);
  const summary = evaluateClanSummary(clanState);

  const safeMaterials = Number.isFinite(resources.materials)
    ? Math.max(0, Math.floor(resources.materials))
    : 0;
  const safeEnergy = Number.isFinite(resources.energy)
    ? Math.max(0, Math.floor(resources.energy))
    : 0;
  const safeGold = Number.isFinite(resources.gold)
    ? Math.max(0, Math.floor(resources.gold))
    : 0;

  const trimmedClanName = clanNameInput.trim();
  const trimmedClanTag = clanTagInput.trim().toUpperCase();
  const canAffordFound = safeGold >= FOUND_CLAN_GOLD_COST;
  const canSubmitFound =
    canAffordFound &&
    trimmedClanName.length >= 2 &&
    trimmedClanName.length <= 24 &&
    trimmedClanTag.length >= 2 &&
    trimmedClanTag.length <= 5;

  const canAffordStation =
    safeMaterials >= STATION_CONTRIBUTION_MATERIALS_COST &&
    safeEnergy >= STATION_CONTRIBUTION_ENERGY_COST;
  const isStationMaxed = clanState.stationLevel >= MAX_STATION_LEVEL;
  const canContributeStation = canAffordStation && !isStationMaxed;

  const trimmedFriend = friendNameInput.trim();
  const isRosterFull = clanState.members.length >= summary.maxMembers;
  const canRecruitFriend =
    !isRosterFull &&
    trimmedFriend.length >= 2 &&
    trimmedFriend.length <= 24;

  const canAffordAid =
    safeEnergy >= MILITARY_AID_ENERGY_COST &&
    safeGold >= MILITARY_AID_GOLD_COST;

  const handleFoundSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitFound) return;
    onFoundClan(trimmedClanName, trimmedClanTag);
    setClanNameInput('');
    setClanTagInput('');
  };

  const handleRecruitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRecruitFriend) return;
    onRecruitFriend(trimmedFriend);
    setFriendNameInput('');
  };

  return (
    <div
      dir={dir}
      className="w-full space-y-4 text-slate-100 select-none"
      data-testid="clan-federation-panel"
    >
      {!clanState.inClan ? (
        <div className="space-y-4">
          {/* Found Your Federation Card */}
          <section className="rounded-xl border border-amber-500/30 bg-slate-900/85 p-4 shadow-lg backdrop-blur">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Crown className="h-5 w-5 text-amber-400" />
                <h2 className="text-base font-bold text-amber-200">
                  {pickLocalizedText(
                    'بنیان‌گذاری فدراسیون جدید',
                    'Found Your Federation',
                    language,
                  )}
                </h2>
              </div>
              <span className="rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-300">
                {pickLocalizedText(
                  `موجودی طلا: ${formatLocalizedNumber(safeGold, language)}`,
                  `Gold: ${formatLocalizedNumber(safeGold, language)}`,
                  language,
                )}
              </span>
            </div>

            <form
              onSubmit={handleFoundSubmit}
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-12"
            >
              <input
                type="text"
                maxLength={24}
                value={clanNameInput}
                onChange={(e) => setClanNameInput(e.target.value)}
                placeholder={pickLocalizedText(
                  'نام اتحادیه (۲ تا ۲۴ حرف)',
                  'Federation Name (2-24 chars)',
                  language,
                )}
                className="sm:col-span-6 rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 placeholder-slate-400 focus:border-amber-400 focus:outline-none"
              />
              <input
                type="text"
                maxLength={5}
                value={clanTagInput}
                onChange={(e) => setClanTagInput(e.target.value.toUpperCase())}
                placeholder={pickLocalizedText(
                  'تگ (۲ تا ۵ حرف)',
                  'Tag (2-5 chars)',
                  language,
                )}
                className="sm:col-span-3 rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm uppercase text-slate-100 placeholder-slate-400 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!canSubmitFound}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
              >
                <PlusCircle className="h-4 w-4 shrink-0" />
                <span>
                  {pickLocalizedText(
                    'تأسیس اتحادیه (۱۰۰ طلا)',
                    'Found Federation (100 Gold)',
                    language,
                  )}
                </span>
              </button>
            </form>
          </section>

          {/* Suggested Federations List */}
          <section className="rounded-xl border border-slate-700/70 bg-slate-900/85 p-4 shadow-lg backdrop-blur">
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-5 w-5 text-cyan-400" />
              <h3 className="text-sm font-bold text-cyan-200">
                {pickLocalizedText(
                  'فدراسیون‌های پیشنهادی کهکشان',
                  'Suggested Galactic Federations',
                  language,
                )}
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
              {SUGGESTED_FEDERATIONS.map((fed) => {
                const maxCap = getClanMemberCapacity(fed.startingStationLevel);
                return (
                  <div
                    key={fed.id}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-slate-700/60 bg-slate-950/60 p-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-xs font-bold text-cyan-300">
                          [{fed.tag}]
                        </span>
                        <span className="text-xs text-slate-400">
                          {pickLocalizedText(
                            `ایستگاه سطح ${formatLocalizedNumber(fed.startingStationLevel, language)}`,
                            `Station Lv.${formatLocalizedNumber(fed.startingStationLevel, language)}`,
                            language,
                          )}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-100">
                        {pickLocalizedText(fed.nameFa, fed.nameEn, language)}
                      </p>
                      <p className="text-xs text-slate-400">
                        {pickLocalizedText(
                          `اعضا: ${formatLocalizedNumber(fed.baseMembersCount, language)} / ${formatLocalizedNumber(maxCap, language)}`,
                          `Members: ${formatLocalizedNumber(fed.baseMembersCount, language)} / ${formatLocalizedNumber(maxCap, language)}`,
                          language,
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onJoinSuggested(fed.id)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-500/90 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-400"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>
                        {pickLocalizedText('پیوستن', 'Join', language)}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Federation HQ Header */}
          <section className="rounded-xl border border-cyan-500/35 bg-slate-900/85 p-4 shadow-lg backdrop-blur">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-cyan-500/20 px-2 py-0.5 font-mono text-xs font-bold text-cyan-300">
                    [{clanState.clanTag}]
                  </span>
                  <h2 className="text-base font-bold text-white">
                    {clanState.clanName}
                  </h2>
                  <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                    {pickLocalizedText(summary.rankFa, summary.rankEn, language)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onLeaveClan}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{pickLocalizedText('خروج', 'Leave', language)}</span>
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
              <div className="rounded-lg border border-slate-700/60 bg-slate-950/60 p-2">
                <div className="flex items-center gap-1 text-[11px] text-slate-400">
                  <Swords className="h-3.5 w-3.5 text-rose-400" />
                  <span>
                    {pickLocalizedText('قدرت کل', 'Total Power', language)}
                  </span>
                </div>
                <div className="mt-0.5 text-sm font-bold text-slate-100">
                  {formatLocalizedNumber(summary.totalFederationPower, language)}
                </div>
              </div>

              <div className="rounded-lg border border-slate-700/60 bg-slate-950/60 p-2">
                <div className="flex items-center gap-1 text-[11px] text-slate-400">
                  <Swords className="h-3.5 w-3.5 text-amber-400" />
                  <span>
                    {pickLocalizedText('پشتیبانی نبرد', 'Combat Bonus', language)}
                  </span>
                </div>
                <div className="mt-0.5 text-sm font-bold text-amber-300">
                  +{formatLocalizedNumber(summary.combatSupportBonusPercent, language)}%
                </div>
              </div>

              <div className="rounded-lg border border-slate-700/60 bg-slate-950/60 p-2">
                <div className="flex items-center gap-1 text-[11px] text-slate-400">
                  <Shield className="h-3.5 w-3.5 text-emerald-400" />
                  <span>
                    {pickLocalizedText('پشتیبانی دفاع', 'Defense Bonus', language)}
                  </span>
                </div>
                <div className="mt-0.5 text-sm font-bold text-emerald-300">
                  +{formatLocalizedNumber(summary.defenseSupportBonusPercent, language)}%
                </div>
              </div>

              <div className="rounded-lg border border-slate-700/60 bg-slate-950/60 p-2">
                <div className="flex items-center gap-1 text-[11px] text-slate-400">
                  <Users className="h-3.5 w-3.5 text-cyan-400" />
                  <span>
                    {pickLocalizedText('همبستگی', 'Cohesion', language)}
                  </span>
                </div>
                <div className="mt-0.5 text-sm font-bold text-cyan-300">
                  {formatLocalizedNumber(clanState.cohesionPercent, language)}%
                </div>
              </div>

              <div className="col-span-2 sm:col-span-1 rounded-lg border border-slate-700/60 bg-slate-950/60 p-2">
                <div className="flex items-center gap-1 text-[11px] text-slate-400">
                  <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                  <span>
                    {pickLocalizedText('اعتبار', 'Prestige', language)}
                  </span>
                </div>
                <div className="mt-0.5 text-sm font-bold text-violet-300">
                  {formatLocalizedNumber(clanState.clanPrestige, language)}
                </div>
              </div>
            </div>
          </section>

          {/* Shared Space Station Card */}
          <section className="rounded-xl border border-indigo-500/30 bg-slate-900/85 p-4 shadow-lg backdrop-blur">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-indigo-400" />
                <div>
                  <h3 className="text-sm font-bold text-indigo-200">
                    {pickLocalizedText(
                      'ایستگاه فضایی مشترک',
                      'Shared Space Station',
                      language,
                    )}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {pickLocalizedText(
                      `سود سالانه مورد انتظار: +${formatLocalizedNumber(summary.expectedYearlyDividendGold, language)} طلا`,
                      `Expected Yearly Dividend: +${formatLocalizedNumber(summary.expectedYearlyDividendGold, language)} Gold`,
                      language,
                    )}
                  </p>
                </div>
              </div>

              <span className="rounded-md border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-1 text-xs font-bold text-indigo-200">
                {pickLocalizedText(
                  `سطح ${formatLocalizedNumber(clanState.stationLevel, language)} / ${formatLocalizedNumber(MAX_STATION_LEVEL, language)}`,
                  `Level ${formatLocalizedNumber(clanState.stationLevel, language)} / ${formatLocalizedNumber(MAX_STATION_LEVEL, language)}`,
                  language,
                )}
              </span>
            </div>

            <div className="mt-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>
                  {pickLocalizedText(
                    'پیشرفت ساخت ایستگاه',
                    'Construction Progress',
                    language,
                  )}
                </span>
                <span className="font-mono font-bold text-indigo-300">
                  {formatLocalizedNumber(clanState.stationProgress, language)}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-300"
                  style={{
                    width: `${
                      isStationMaxed
                        ? 100
                        : Math.max(0, Math.min(100, clanState.stationProgress))
                    }%`,
                  }}
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-400">
                {pickLocalizedText(
                  `موجودی: ${formatLocalizedNumber(safeMaterials, language)} مصالح · ${formatLocalizedNumber(safeEnergy, language)} انرژی`,
                  `Stock: ${formatLocalizedNumber(safeMaterials, language)} Mat · ${formatLocalizedNumber(safeEnergy, language)} Energy`,
                  language,
                )}
              </div>

              <button
                type="button"
                onClick={onContributeStation}
                disabled={!canContributeStation}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-2 text-xs font-bold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
              >
                <Rocket className="h-3.5 w-3.5" />
                <span>
                  {isStationMaxed
                    ? pickLocalizedText(
                        'ایستگاه در حداکثر سطح',
                        'Station Max Level',
                        language,
                      )
                    : pickLocalizedText(
                        'مشارکت در ایستگاه (۶۰ مصالح، ۴۰ انرژی)',
                        'Build Station (60 Mat, 40 Energy)',
                        language,
                      )}
                </span>
              </button>
            </div>
          </section>

          {/* Friends & Military Aid Roster */}
          <section className="rounded-xl border border-slate-700/70 bg-slate-900/85 p-4 shadow-lg backdrop-blur">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-emerald-400" />
                <h3 className="text-sm font-bold text-emerald-200">
                  {pickLocalizedText(
                    'اعضا و کمک نظامی متقابل',
                    'Friends & Military Aid Roster',
                    language,
                  )}
                </h3>
              </div>
              <span className="text-xs text-slate-400">
                {pickLocalizedText(
                  `ظرفیت: ${formatLocalizedNumber(summary.memberCount, language)} / ${formatLocalizedNumber(summary.maxMembers, language)}`,
                  `Capacity: ${formatLocalizedNumber(summary.memberCount, language)} / ${formatLocalizedNumber(summary.maxMembers, language)}`,
                  language,
                )}
              </span>
            </div>

            <form
              onSubmit={handleRecruitSubmit}
              className="mb-3 flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                maxLength={24}
                value={friendNameInput}
                onChange={(e) => setFriendNameInput(e.target.value)}
                placeholder={pickLocalizedText(
                  'نام معمار دوست برای دعوت...',
                  'Friend architect name to invite...',
                  language,
                )}
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 placeholder-slate-400 focus:border-emerald-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!canRecruitFriend}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>
                  {pickLocalizedText('دعوت دوست', 'Invite Friend', language)}
                </span>
              </button>
            </form>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {clanState.members.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-700/60 bg-slate-950/60 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-slate-100">
                          {member.displayName}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getRoleBadgeClasses(member.role)}`}
                        >
                          {getRoleBadgeText(member.role, language)}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {member.architectTag}
                      </p>
                    </div>

                    <div className="text-end">
                      <div className="text-[11px] text-slate-400">
                        {pickLocalizedText('قدرت', 'Power', language)}
                      </div>
                      <div className="text-sm font-bold text-amber-300">
                        {formatLocalizedNumber(member.power, language)}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDispatchAid(member.id)}
                    disabled={!canAffordAid}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    <Swords className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {pickLocalizedText(
                        'اعزام کمک نظامی (۳۵ انرژی، ۴۰ طلا)',
                        'Send Military Aid (35 Energy, 40 Gold)',
                        language,
                      )}
                    </span>
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Recent Federation Activity Log */}
          <section className="rounded-xl border border-slate-700/70 bg-slate-900/85 p-4 shadow-lg backdrop-blur">
            <div className="mb-2.5 flex items-center gap-2">
              <ScrollText className="h-4 w-4 text-slate-300" />
              <h3 className="text-sm font-bold text-slate-200">
                {pickLocalizedText(
                  'گزارش فعالیت‌های اخیر اتحادیه',
                  'Recent Federation Activity Log',
                  language,
                )}
              </h3>
            </div>

            {clanState.recentLogs.length === 0 ? (
              <p className="text-xs text-slate-400">
                {pickLocalizedText(
                  'هنوز رویدادی ثبت نشده است.',
                  'No federation activity recorded yet.',
                  language,
                )}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {clanState.recentLogs.map((log) => (
                  <li
                    key={log.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-xs"
                  >
                    <span className="text-slate-200">
                      {pickLocalizedText(log.titleFa, log.titleEn, language)}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-slate-400">
                      {pickLocalizedText(
                        `سال ${formatLocalizedNumber(log.year, language)}`,
                        `Y${formatLocalizedNumber(log.year, language)}`,
                        language,
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default ClanFederationPanel;
