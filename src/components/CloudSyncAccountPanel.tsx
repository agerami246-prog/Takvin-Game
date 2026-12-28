import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  History,
  LogIn,
  LogOut,
  Server,
  ShieldCheck,
  UserCheck,
  Wifi,
} from 'lucide-react';
import {
  DOMESTIC_SERVERS,
  evaluateCloudSyncSummary,
  type CloudSlotIndex,
  type CloudSyncAccountState,
  type DomesticServerId,
} from '../utils/cloudSyncAccountEngine';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  normalizeLanguage,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';

export interface CloudSyncAccountPanelProps {
  cloudState: CloudSyncAccountState;
  currentMetrics: {
    saveYear: number;
    empirePower: number;
    gold: number;
    population: number;
  };
  language?: AppLanguage;
  subsystemKeysCount?: number;
  onRegisterAccount: (displayName: string) => void;
  onSignOut: () => void;
  onSelectServer: (serverId: DomesticServerId) => void;
  onToggleAutoSync: () => void;
  onSyncSlot: (slot: CloudSlotIndex) => void;
  onRestoreSlot: (slot: CloudSlotIndex) => void;
}

export const CloudSyncAccountPanel: React.FC<CloudSyncAccountPanelProps> = ({
  cloudState,
  currentMetrics,
  language = 'fa',
  subsystemKeysCount,
  onRegisterAccount,
  onSignOut,
  onSelectServer,
  onToggleAutoSync,
  onSyncSlot,
  onRestoreSlot,
}) => {
  const activeLanguage = normalizeLanguage(language);
  const direction = getLanguageDirection(activeLanguage);
  const [nameInput, setNameInput] = useState('');

  const summary = evaluateCloudSyncSummary(cloudState);
  const { account, selectedServerId, autoSyncEnabled, slots, recentLogs } =
    cloudState;

  const isSignedIn = account.signedIn;
  const trimmedInput = nameInput.trim();
  const canSubmitName = trimmedInput.length >= 2 && trimmedInput.length <= 24;

  const handleRegisterSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmitName) return;
    onRegisterAccount(trimmedInput);
    setNameInput('');
  };

  const statusToneClass = isSignedIn
    ? autoSyncEnabled && summary.occupiedSlots > 0
      ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
      : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
    : 'border-sky-400/45 bg-sky-500/15 text-sky-200';

  return (
    <section
      dir={direction}
      aria-label={pickLocalizedText(
        'همگام‌سازی ابری و حساب معمار',
        'Cloud Sync & Architect Account',
        activeLanguage,
      )}
      className="w-full rounded-2xl border border-cyan-400/30 bg-[#070d1c]/95 p-3.5 sm:p-4 text-slate-100 shadow-2xl space-y-3.5"
    >
      {/* 1. Cloud Status & Account Card */}
      <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4 text-cyan-300" aria-hidden={true} />
            </div>
            <div>
              <h2 className="text-sm font-black text-white leading-tight">
                {pickLocalizedText(
                  'ابر داخلی و حساب معمار',
                  'Domestic Cloud & Architect Account',
                  activeLanguage,
                )}
              </h2>
              <p className="text-[11px] text-slate-400">
                {pickLocalizedText(
                  `${summary.activeServerNameFa} • پینگ ${formatLocalizedNumber(summary.latencyMs, activeLanguage)} میلی‌ثانیه`,
                  `${summary.activeServerNameEn} • ${formatLocalizedNumber(summary.latencyMs, activeLanguage)} ms ping`,
                  activeLanguage,
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-400/40 bg-emerald-500/15 text-[10px] font-extrabold text-emerald-200">
              <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden={true} />
              <span>
                {pickLocalizedText(
                  'بدون فیلترشکن',
                  'No VPN Needed',
                  activeLanguage,
                )}
              </span>
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${statusToneClass}`}
            >
              <Activity className="w-3 h-3 shrink-0" aria-hidden={true} />
              <span>
                {pickLocalizedText(
                  summary.statusFa,
                  summary.statusEn,
                  activeLanguage,
                )}
              </span>
            </span>
            {typeof subsystemKeysCount === 'number' && subsystemKeysCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-cyan-400/35 bg-cyan-500/10 text-[10px] font-extrabold text-cyan-200">
                {pickLocalizedText(
                  `${formatLocalizedNumber(subsystemKeysCount, activeLanguage)} کلید زیرسیستم`,
                  `${formatLocalizedNumber(subsystemKeysCount, activeLanguage)} Subsystem Keys`,
                  activeLanguage,
                )}
              </span>
            )}
          </div>
        </div>

        {/* Account Section: Guest vs Signed-In */}
        {!isSignedIn ? (
          <form
            onSubmit={handleRegisterSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-white/10"
          >
            <input
              type="text"
              value={nameInput}
              maxLength={24}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={pickLocalizedText(
                'نام معمار (۲ تا ۲۴ حرف)...',
                'Architect name (2-24 chars)...',
                activeLanguage,
              )}
              aria-label={pickLocalizedText(
                'نام معمار',
                'Architect name',
                activeLanguage,
              )}
              className="flex-1 min-w-0 rounded-lg border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={!canSubmitName}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs px-3 py-2 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
              <span>
                {pickLocalizedText(
                  'ورود / ثبت حساب معمار',
                  'Sign In / Register Architect',
                  activeLanguage,
                )}
              </span>
            </button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4 text-amber-300" aria-hidden={true} />
              </div>
              <div className="text-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-extrabold text-white">
                    {account.displayName}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-white/10 font-mono text-[10px] text-cyan-300">
                    {account.architectTag}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {pickLocalizedText(
                    `سطح معمار ${formatLocalizedNumber(account.accountLevel, activeLanguage)} • مجموع همگام‌سازی: ${formatLocalizedNumber(cloudState.totalSyncs, activeLanguage)}`,
                    `Architect Lv.${formatLocalizedNumber(account.accountLevel, activeLanguage)} • Total Syncs: ${formatLocalizedNumber(cloudState.totalSyncs, activeLanguage)}`,
                    activeLanguage,
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleAutoSync}
                aria-pressed={autoSyncEnabled}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                  autoSyncEnabled
                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                    : 'border-white/15 bg-slate-800/80 text-slate-300 hover:bg-slate-700/80'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                <span>
                  {pickLocalizedText(
                    autoSyncEnabled ? 'همگام‌سازی خودکار: روشن' : 'همگام‌سازی خودکار: خاموش',
                    autoSyncEnabled ? 'Auto-Sync: On' : 'Auto-Sync: Off',
                    activeLanguage,
                  )}
                </span>
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                <span>{pickLocalizedText('خروج', 'Sign Out', activeLanguage)}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2. Domestic Server Selector */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-extrabold text-slate-200">
            <Server className="w-3.5 h-3.5 text-cyan-300" aria-hidden={true} />
            <span>
              {pickLocalizedText(
                'انتخاب سرور داخلی (پینگ پایین)',
                'Select Domestic Server (Low Ping)',
                activeLanguage,
              )}
            </span>
          </div>
          <span className="text-[11px] text-slate-400">
            {pickLocalizedText(
              `${formatLocalizedNumber(summary.occupiedSlots, activeLanguage)} / ${formatLocalizedNumber(summary.totalSlots, activeLanguage)} اسلات فعال`,
              `${formatLocalizedNumber(summary.occupiedSlots, activeLanguage)} / ${formatLocalizedNumber(summary.totalSlots, activeLanguage)} Slots Used`,
              activeLanguage,
            )}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {DOMESTIC_SERVERS.map((node) => {
            const isActive = node.id === selectedServerId;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => onSelectServer(node.id)}
                aria-pressed={isActive}
                className={`rounded-xl border p-2.5 text-start transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  isActive
                    ? 'border-cyan-400/70 bg-cyan-500/15 shadow-sm'
                    : 'border-white/10 bg-slate-900/60 hover:border-cyan-400/35 hover:bg-slate-900'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-white truncate">
                    {pickLocalizedText(node.nameFa, node.nameEn, activeLanguage)}
                  </div>
                  <div className="text-[10px] text-emerald-300 font-semibold">
                    {pickLocalizedText(
                      'مسیر مستقیم داخلی',
                      'Direct Domestic Route',
                      activeLanguage,
                    )}
                  </div>
                </div>
                <div className="flex flex-col items-end shrink-0">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-200">
                    <Wifi className="w-3 h-3" aria-hidden={true} />
                    <span>
                      {formatLocalizedNumber(node.baseLatencyMs, activeLanguage)} ms
                    </span>
                  </span>
                  {isActive && (
                    <span className="mt-0.5 text-[10px] font-extrabold text-cyan-300">
                      {pickLocalizedText('فعال', 'Active', activeLanguage)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. 3 Cloud Save Slots */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-extrabold text-slate-200">
            {pickLocalizedText(
              'اسلات‌های ذخیره ابری (۱ تا ۳)',
              'Cloud Save Slots (1–3)',
              activeLanguage,
            )}
          </span>
          <span className="text-[11px] text-slate-400">
            {pickLocalizedText(
              `وضعیت فعلی: سال ${formatLocalizedNumber(currentMetrics.saveYear, activeLanguage)} • قدرت ${formatLocalizedNumber(currentMetrics.empirePower, activeLanguage)}`,
              `Current: Year ${formatLocalizedNumber(currentMetrics.saveYear, activeLanguage)} • Power ${formatLocalizedNumber(currentMetrics.empirePower, activeLanguage)}`,
              activeLanguage,
            )}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {slots.map((slotItem) => {
            const slotServer = DOMESTIC_SERVERS.find(
              (s) => s.id === slotItem.serverId,
            );
            return (
              <div
                key={slotItem.slot}
                className="rounded-xl border border-white/10 bg-slate-900/75 p-3 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-white">
                      {pickLocalizedText(
                        `اسلات ${formatLocalizedNumber(slotItem.slot, activeLanguage)}`,
                        `Slot ${formatLocalizedNumber(slotItem.slot, activeLanguage)}`,
                        activeLanguage,
                      )}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        slotItem.occupied
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {slotItem.occupied
                        ? pickLocalizedText('ذخیره‌شده', 'Occupied', activeLanguage)
                        : pickLocalizedText('خالی', 'Empty', activeLanguage)}
                    </span>
                  </div>

                  {slotItem.occupied ? (
                    <div className="space-y-1 text-[11px] text-slate-300">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">
                          {pickLocalizedText('سال ذخیره:', 'Saved Year:', activeLanguage)}
                        </span>
                        <span className="font-bold text-amber-200">
                          {formatLocalizedNumber(slotItem.saveYear, activeLanguage)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">
                          {pickLocalizedText('قدرت امپراتوری:', 'Empire Power:', activeLanguage)}
                        </span>
                        <span className="font-bold text-cyan-200">
                          {formatLocalizedNumber(slotItem.empirePower, activeLanguage)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-white/10">
                        <span>
                          {pickLocalizedText(
                            `نسخه ${formatLocalizedNumber(slotItem.revision, activeLanguage)}`,
                            `Rev ${formatLocalizedNumber(slotItem.revision, activeLanguage)}`,
                            activeLanguage,
                          )}
                        </span>
                        <span className="font-mono text-slate-300">
                          {slotItem.checksum}
                        </span>
                      </div>
                      {slotServer && (
                        <div className="text-[10px] text-slate-400 truncate">
                          {pickLocalizedText(
                            slotServer.nameFa,
                            slotServer.nameEn,
                            activeLanguage,
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 py-2">
                      {pickLocalizedText(
                        'هنوز داده‌ای در این اسلات ذخیره نشده است.',
                        'No cloud snapshot stored in this slot yet.',
                        activeLanguage,
                      )}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={!isSignedIn}
                    onClick={() => onSyncSlot(slotItem.slot)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-40 border border-cyan-400/40 text-cyan-100 text-[11px] font-extrabold py-1.5 px-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <CloudUpload className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                    <span>
                      {pickLocalizedText('ذخیره ابری', 'Upload Save', activeLanguage)}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!isSignedIn || !slotItem.occupied}
                    onClick={() => onRestoreSlot(slotItem.slot)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 disabled:opacity-40 border border-indigo-400/40 text-indigo-100 text-[11px] font-extrabold py-1.5 px-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <CloudDownload className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                    <span>
                      {pickLocalizedText('بازیابی', 'Restore', activeLanguage)}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Recent Sync Activity Log */}
      <div className="rounded-xl border border-white/10 bg-slate-900/60 p-3 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-200">
          <History className="w-3.5 h-3.5 text-cyan-300" aria-hidden={true} />
          <span>
            {pickLocalizedText(
              'گزارش فعالیت‌های همگام‌سازی',
              'Recent Sync Activity Log',
              activeLanguage,
            )}
          </span>
        </div>

        {recentLogs.length === 0 ? (
          <p className="text-[11px] text-slate-500">
            {pickLocalizedText(
              'هنوز رویداد همگام‌سازی ثبت نشده است.',
              'No cloud sync activity recorded yet.',
              activeLanguage,
            )}
          </p>
        ) : (
          <ul className="space-y-1 max-h-36 overflow-y-auto">
            {recentLogs.map((log) => (
              <li
                key={log.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 border border-white/5 px-2.5 py-1.5 text-[11px]"
              >
                <span className="text-slate-200 truncate">
                  {pickLocalizedText(log.titleFa, log.titleEn, activeLanguage)}
                </span>
                <span className="text-[10px] font-bold text-slate-400 shrink-0">
                  {pickLocalizedText(
                    `سال ${formatLocalizedNumber(log.year, activeLanguage)}`,
                    `Yr ${formatLocalizedNumber(log.year, activeLanguage)}`,
                    activeLanguage,
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

export default CloudSyncAccountPanel;
