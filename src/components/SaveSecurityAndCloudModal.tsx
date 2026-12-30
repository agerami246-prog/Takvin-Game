import React, { useRef, useState } from 'react';
import {
  buildFullSignedBackupFile,
  exportSignedBackupString,
  serializeFullSignedBackupFile,
  verifyFullSignedBackupInput,
  type SaveIntegrityReport,
  type ServerSyncValidationEnvelope,
  type VerifyFullBackupResult,
} from '../utils/saveSecurityAndServerSyncEngine';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import type { GameSave } from '../types/game';

export interface SaveSecurityAndCloudModalProps {
  integrityReport: SaveIntegrityReport;
  serverEnvelope: ServerSyncValidationEnvelope;
  /** Optional builder returning the full sanitized GameSave payload for `.json` export. */
  buildFullSaveForBackup?: () => GameSave;
  /** Optional handler invoked after two-step verification succeeds on a full `.json` backup. */
  onRestoreFullBackup?: (restoredSave: GameSave) => Promise<void> | void;
  onResealSave: () => void;
  onClose: () => void;
}

export const SaveSecurityAndCloudModal: React.FC<SaveSecurityAndCloudModalProps> = ({
  integrityReport,
  serverEnvelope,
  buildFullSaveForBackup,
  onRestoreFullBackup,
  onResealSave,
  onClose,
}) => {
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const [downloadedFeedback, setDownloadedFeedback] = useState(false);
  const [importText, setImportText] = useState('');
  const [verifyResult, setVerifyResult] = useState<VerifyFullBackupResult<GameSave> | null>(null);
  const [isApplyingRestore, setIsApplyingRestore] = useState(false);
  const [restoreDoneMessage, setRestoreDoneMessage] = useState<string | null>(null);
  const [restoreErrorMessage, setRestoreErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useHardwareBackDismiss(true, onClose, {
    id: 'save-security-and-cloud-modal',
    priority: 90,
    labelFa: 'امنیت ذخیره و بکاپ',
  });

  const statusStyleMap: Record<
    SaveIntegrityReport['status'],
    { border: string; bg: string; badgeBg: string; text: string }
  > = {
    verified: {
      border: 'border-emerald-500/40',
      bg: 'bg-emerald-950/35',
      badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
      text: 'text-emerald-200',
    },
    unsealed_legacy: {
      border: 'border-sky-500/40',
      bg: 'bg-sky-950/35',
      badgeBg: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
      text: 'text-sky-200',
    },
    anomaly_warning: {
      border: 'border-amber-500/45',
      bg: 'bg-amber-950/40',
      badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
      text: 'text-amber-200',
    },
    tamper_detected: {
      border: 'border-rose-500/50',
      bg: 'bg-rose-950/45',
      badgeBg: 'bg-rose-500/25 text-rose-200 border-rose-400/40',
      text: 'text-rose-200',
    },
  };

  const activeStyle = statusStyleMap[integrityReport.status];
  const digestPreview = (serverEnvelope.integrityHash || '').slice(0, 12);

  const formattedTimestamp = integrityReport.lastSealedAtIso
    ? (() => {
        try {
          return new Date(integrityReport.lastSealedAtIso).toLocaleTimeString('fa-IR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
        } catch {
          return integrityReport.lastSealedAtIso;
        }
      })()
    : 'ثبت نشده';

  const handleCopySignedBackup = async () => {
    const signedStr = exportSignedBackupString(serverEnvelope.snapshot);
    try {
      await navigator.clipboard?.writeText(signedStr);
      setCopiedFeedback(true);
      window.setTimeout(() => setCopiedFeedback(false), 2000);
    } catch {
      setCopiedFeedback(true);
      window.setTimeout(() => setCopiedFeedback(false), 2000);
    }
  };

  const handleDownloadBackupFile = () => {
    try {
      const fullSave = buildFullSaveForBackup?.();
      const backupObj = buildFullSignedBackupFile({
        snapshot: serverEnvelope.snapshot,
        savePayload: fullSave ? (fullSave as unknown as Record<string, unknown>) : undefined,
      });
      const jsonContent = serializeFullSignedBackupFile(backupObj);
      const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      anchor.href = url;
      anchor.download = `takvin-backup-${stamp}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDownloadedFeedback(true);
      window.setTimeout(() => setDownloadedFeedback(false), 2500);
    } catch {
      setRestoreErrorMessage('ساخت یا دانلود فایل بکاپ ناموفق بود.');
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreDoneMessage(null);
    setRestoreErrorMessage(null);
    setVerifyResult(null);
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) {
      setRestoreErrorMessage('حجم فایل انتخاب‌شده بیش از حد مجاز (۲ مگابایت) است.');
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setImportText(content);
      const verified = verifyFullSignedBackupInput<GameSave>(content);
      setVerifyResult(verified);
    };
    reader.onerror = () => {
      setRestoreErrorMessage('خواندن فایل بکاپ ناموفق بود.');
    };
    reader.readAsText(file, 'utf-8');
    event.target.value = '';
  };

  const handleVerifyInput = () => {
    setRestoreDoneMessage(null);
    setRestoreErrorMessage(null);
    const result = verifyFullSignedBackupInput<GameSave>(importText);
    setVerifyResult(result);
  };

  const handleConfirmRestore = async () => {
    if (!verifyResult || !verifyResult.ok) return;
    if (verifyResult.mode !== 'full_save' || !verifyResult.savePayload) {
      setRestoreErrorMessage(
        'این ورودی فقط خلاصه آماری TKV19 است؛ برای بازیابی کامل شهر و کارگاه‌ها فایل JSON بکاپ را بارگذاری کنید.',
      );
      return;
    }
    if (!onRestoreFullBackup) {
      setRestoreErrorMessage('امکان بازیابی مستقیم در این صفحه فعال نیست.');
      return;
    }

    setIsApplyingRestore(true);
    setRestoreErrorMessage(null);
    try {
      await onRestoreFullBackup(verifyResult.savePayload);
      setRestoreDoneMessage('✓ بکاپ کامل با موفقیت بازیابی و روی بازی اعمال شد.');
      setVerifyResult(null);
      setImportText('');
    } catch {
      setRestoreErrorMessage('اعمال فایل بکاپ ناموفق بود؛ ذخیره فعلی شما دست‌نخورده باقی ماند.');
    } finally {
      setIsApplyingRestore(false);
    }
  };

  const canConfirmFullRestore = Boolean(
    verifyResult?.ok && verifyResult.mode === 'full_save' && verifyResult.savePayload && onRestoreFullBackup,
  );

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/85 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-security-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[92vh] flex flex-col rounded-2xl border border-slate-700/80 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3 shrink-0">
          <h2
            id="save-security-modal-title"
            className="text-sm sm:text-base font-bold text-slate-100 truncate"
          >
            🔒 امنیت ذخیره و بکاپ آفلاین
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-bold text-slate-200 hover:bg-slate-700 hover:text-white transition cursor-pointer shrink-0"
          >
            بستن
          </button>
        </div>

        <div className="p-3.5 sm:p-4 space-y-3.5 overflow-y-auto overscroll-contain min-w-0">
          {/* Prominent Integrity Status Card */}
          <div
            className={`rounded-xl border p-3 transition ${activeStyle.border} ${activeStyle.bg}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-bold ${activeStyle.badgeBg}`}
              >
                {integrityReport.statusLabelFa}
              </span>
              <span className="text-[11px] text-slate-400">
                آخرین مهر: {formattedTimestamp}
              </span>
            </div>

            {integrityReport.warningsFa.length > 0 && (
              <ul className="mt-2.5 space-y-1 border-t border-slate-800/70 pt-2 text-xs text-amber-200/95 list-disc list-inside">
                {integrityReport.warningsFa.map((warning, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {warning}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Compact Save Schema Strip */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-xs font-semibold text-slate-300">
                وضعیت یکپارچگی ذخیره
              </span>
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  integrityReport.isServerSyncReady
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                }`}
              >
                سازگار با نسخه ۲
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-slate-900 border border-slate-800 px-1.5 py-1.5 min-w-0">
                <div className="text-[10px] text-slate-400">طرح‌واره</div>
                <div className="text-xs font-bold text-slate-200 mt-0.5 truncate" dir="ltr">
                  v{serverEnvelope.clientSchemaVersion || 2}
                </div>
              </div>

              <div className="rounded-lg bg-slate-900 border border-slate-800 px-1.5 py-1.5 min-w-0">
                <div className="text-[10px] text-slate-400">رسیدهای معتبر</div>
                <div className="text-xs font-bold text-emerald-300 mt-0.5 truncate">
                  {serverEnvelope.receiptSignatures.length} رسید
                </div>
              </div>

              <div className="rounded-lg bg-slate-900 border border-slate-800 px-1.5 py-1.5 min-w-0">
                <div className="text-[10px] text-slate-400">امضای ذخیره</div>
                <div
                  className="text-xs font-mono font-semibold text-sky-300 mt-0.5 truncate"
                  dir="ltr"
                  title={serverEnvelope.integrityHash}
                >
                  {digestPreview || '---'}
                </div>
              </div>
            </div>
          </div>

          {/* Export Actions */}
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={onResealSave}
              className="w-full min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 px-3.5 py-2.5 text-xs font-bold text-white transition cursor-pointer"
            >
              <span>🛡️ بررسی و ثبت مهر امنیتی</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopySignedBackup}
                className="w-full min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-100 transition cursor-pointer"
              >
                <span>
                  {copiedFeedback ? '✓ کپی شد' : '📋 کپی کد پشتیبان امضاشده'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDownloadBackupFile}
                className="w-full min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/45 bg-cyan-600/20 hover:bg-cyan-600/30 px-3 py-2 text-xs font-bold text-cyan-100 transition cursor-pointer"
              >
                <span>
                  {downloadedFeedback ? '✓ دانلود شد' : '⬇️ دانلود فایل بکاپ (.json)'}
                </span>
              </button>
            </div>
          </div>

          {/* Import / Restore Section */}
          <div className="rounded-xl border border-slate-700/80 bg-slate-950/75 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-black text-amber-200">
                ⬆️ بازیابی از کد یا فایل بکاپ
              </h3>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-3 rounded-lg border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 text-[11px] font-bold transition cursor-pointer"
              >
                انتخاب فایل (.json)
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.txt,application/json,text/plain"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>

            <textarea
              dir="ltr"
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                setVerifyResult(null);
                setRestoreDoneMessage(null);
                setRestoreErrorMessage(null);
              }}
              rows={3}
              placeholder="TKV19:... یا محتوای فایل takvin-backup.json"
              aria-label="متن کد یا فایل بکاپ"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 resize-y"
            />

            <button
              type="button"
              onClick={handleVerifyInput}
              disabled={!importText.trim() || isApplyingRestore}
              className="w-full min-h-[44px] rounded-xl border border-indigo-400/50 bg-indigo-600/25 hover:bg-indigo-600/35 disabled:opacity-45 text-indigo-100 text-xs font-black transition cursor-pointer disabled:cursor-not-allowed"
            >
              بررسی امضا و اعتبارسنجی بکاپ
            </button>

            {verifyResult && (
              <div
                role="status"
                className={`rounded-xl border p-3 text-xs space-y-2 ${
                  verifyResult.ok
                    ? 'border-emerald-500/45 bg-emerald-950/40 text-emerald-100'
                    : 'border-rose-500/45 bg-rose-950/40 text-rose-100'
                }`}
              >
                <p className="leading-relaxed font-bold">{verifyResult.messageFa}</p>

                {verifyResult.ok && verifyResult.snapshot && (
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] pt-1 border-t border-white/10">
                    <div>
                      سیاره:{' '}
                      <span className="font-bold text-white">
                        {verifyResult.savePayload?.planet?.name ?? 'خلاصه آماری'}
                      </span>
                    </div>
                    <div>
                      طلا:{' '}
                      <span className="font-bold text-amber-300">
                        {verifyResult.snapshot.gold.toLocaleString('fa-IR')}
                      </span>
                    </div>
                    <div>
                      انرژی:{' '}
                      <span className="font-bold text-cyan-300">
                        {verifyResult.snapshot.energy.toLocaleString('fa-IR')}
                      </span>
                    </div>
                    <div>
                      جمعیت:{' '}
                      <span className="font-bold text-emerald-300">
                        {verifyResult.snapshot.population.toLocaleString('fa-IR')}
                      </span>
                    </div>
                    {verifyResult.savePayload?.subsystemLocalState &&
                      Object.keys(verifyResult.savePayload.subsystemLocalState).length > 0 && (
                        <div className="col-span-2 pt-1 text-cyan-200">
                          زیرسیستم‌های محلی:{' '}
                          <span className="font-bold">
                            {Object.keys(verifyResult.savePayload.subsystemLocalState).length.toLocaleString('fa-IR')}{' '}
                            کلید
                          </span>
                        </div>
                      )}
                  </div>
                )}

                {canConfirmFullRestore && (
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] text-amber-200 leading-relaxed">
                      آیا مطمئن هستید؟ ذخیره فعلی بازی با این فایل بکاپ کامل جایگزین خواهد شد.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isApplyingRestore}
                        onClick={() => void handleConfirmRestore()}
                        className="flex-1 min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition cursor-pointer disabled:opacity-50"
                      >
                        {isApplyingRestore ? 'در حال بازیابی...' : 'تأیید و اعمال بازیابی'}
                      </button>
                      <button
                        type="button"
                        disabled={isApplyingRestore}
                        onClick={() => setVerifyResult(null)}
                        className="min-h-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition cursor-pointer"
                      >
                        انصراف
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {restoreErrorMessage && (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-100 leading-relaxed"
              >
                {restoreErrorMessage}
              </div>
            )}

            {restoreDoneMessage && (
              <div
                role="status"
                className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-100 leading-relaxed"
              >
                {restoreDoneMessage}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SaveSecurityAndCloudModal;
