import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  Copy,
  Crown,
  Loader2,
  LogOut,
  MessageSquare,
  RotateCcw,
  Send,
  Shield,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { auth } from '../../firebase';
import {
  clearStaleClanMembership,
  createClan,
  joinClanByCode,
  leaveClan,
  sendClanMessage,
  subscribeToClan,
  subscribeToClanMembers,
  subscribeToClanMessages,
  syncMemberInClan,
} from '../services/clanService';
import {
  calculateCivilizationPower,
  clearSaveLocalCachesAsync,
  loadUserProfile,
  resetPlayerWorld,
  saveUserProfileAndSyncSave,
} from '../services/gameService';
import type { ClanInfo, ClanMember, ClanMessage, GameSave } from '../types/game';

interface ProfileAndClanModalProps {
  isOpen: boolean;
  gameSave: GameSave;
  onClose: () => void;
  onGameSaveChange: (updated: GameSave) => void;
  onWorldReset: () => void;
}

const SUGGESTED_TITLES = [
  'معمار کیهانی',
  'فرمانده ستاره‌ساز',
  'نگهبان کهکشان',
  'حکیم ابدی',
  'فاتح افق‌ها',
];

function extractFriendlyFirestoreError(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const raw = error.message || '';
  if (raw.startsWith('{') && raw.includes('"operationType"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      const inner = (parsed.error || '').toLowerCase();
      if (inner.includes('permission') || inner.includes('insufficient')) {
        return 'دسترسی به پایگاه داده تایید نشد. لطفاً مطمئن شوید با حساب کاربری خود وارد شده‌اید.';
      }
      if (inner.includes('quota') || inner.includes('resource-exhausted')) {
        return 'سهمیه روزانه پایگاه داده موقتاً تکمیل شده است. لطفاً کمی بعد دوباره تلاش کنید.';
      }
      return parsed.error || fallback;
    } catch {
      return fallback;
    }
  }
  return raw || fallback;
}

function formatMessageTimeFa(createdAtMs: number): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(createdAtMs));
  } catch {
    return '';
  }
}

export const ProfileAndClanModal: React.FC<ProfileAndClanModalProps> = ({
  isOpen,
  gameSave,
  onClose,
  onGameSaveChange,
  onWorldReset,
}) => {
  const currentUser = auth.currentUser;
  const uid = currentUser?.uid || gameSave.ownerId;
  const civPower = useMemo(() => calculateCivilizationPower(gameSave), [gameSave]);

  const [activeTab, setActiveTab] = useState<'profile' | 'clan'>('profile');

  // وضعیت بخش پروفایل
  const [displayName, setDisplayName] = useState(
    gameSave.displayName || currentUser?.displayName || 'معمار کیهانی',
  );
  const [playerTitle, setPlayerTitle] = useState(gameSave.title || 'فرمانده ستاره‌ساز');
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // وضعیت بخش بازآفرینی دنیا (تایید دو مرحله‌ای)
  const [resetStep, setResetStep] = useState<'idle' | 'confirm'>('idle');
  const [resetConfirmedCheckbox, setResetConfirmedCheckbox] = useState(false);
  const [isResettingWorld, setIsResettingWorld] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // وضعیت کلن
  const [activeClanId, setActiveClanId] = useState<string | null>(gameSave.clanId ?? null);
  const [clanInfo, setClanInfo] = useState<ClanInfo | null>(null);
  const [clanMembers, setClanMembers] = useState<ClanMember[]>([]);
  const [clanMessages, setClanMessages] = useState<ClanMessage[]>([]);
  const [clanNotice, setClanNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isClanLoading, setIsClanLoading] = useState(false);

  // فرم ساخت کلن
  const [newClanName, setNewClanName] = useState('');
  const [newClanTag, setNewClanTag] = useState('');
  const [newClanDesc, setNewClanDesc] = useState('');
  const [isCreatingClan, setIsCreatingClan] = useState(false);

  // فرم عضویت با کد دعوت
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [isJoiningClan, setIsJoiningClan] = useState(false);

  // مدیریت کلن و چت زنده
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [confirmLeaveClan, setConfirmLeaveClan] = useState(false);
  const [isLeavingClan, setIsLeavingClan] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [isSendingMsg, setIsSendingMsg] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // بستن با دکمه Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isResettingWorld) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isResettingWorld, onClose]);

  // بارگذاری اولیه پروفایل از کالکشن users
  useEffect(() => {
    if (!isOpen || !uid) return;
    let active = true;
    setIsLoadingProfile(true);
    setProfileNotice(null);
    setResetStep('idle');
    setResetConfirmedCheckbox(false);
    setResetError(null);

    loadUserProfile(uid)
      .then((profile) => {
        if (!active) return;
        if (profile) {
          setDisplayName(profile.displayName);
          setPlayerTitle(profile.title);
          const resolvedClanId = profile.clanId ?? gameSave.clanId ?? null;
          setActiveClanId(resolvedClanId);
        } else {
          setDisplayName(
            gameSave.displayName || currentUser?.displayName || 'معمار کیهانی',
          );
          setPlayerTitle(gameSave.title || 'فرمانده ستاره‌ساز');
          setActiveClanId(gameSave.clanId ?? null);
        }
      })
      .catch(() => {
        if (!active) return;
        setActiveClanId(gameSave.clanId ?? null);
      })
      .finally(() => {
        if (active) setIsLoadingProfile(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, uid, currentUser?.displayName, gameSave.displayName, gameSave.title, gameSave.clanId]);

  // شنود زنده (onSnapshot) اطلاعات کلن، اعضا و چت کلن
  useEffect(() => {
    if (!isOpen || !activeClanId || !uid) {
      setClanInfo(null);
      setClanMembers([]);
      setClanMessages([]);
      return;
    }

    setIsClanLoading(true);
    setClanNotice(null);
    let handledMissingClan = false;

    const unsubClan = subscribeToClan(
      activeClanId,
      (clan) => {
        setClanInfo(clan);
        setIsClanLoading(false);
        if (!clan) {
          setActiveClanId(null);
          if (!handledMissingClan) {
            handledMissingClan = true;
            if (gameSave.clanId) {
              onGameSaveChange({ ...gameSave, clanId: null });
            }
            void clearStaleClanMembership({
              uid,
              saveId: gameSave.id,
              currentSave: gameSave,
            })
              .then((updated) => {
                if (updated) {
                  onGameSaveChange(updated);
                }
              })
              .catch(() => {
                // Non-fatal stale clan cleanup
              });
          }
        }
      },
      (errMsg) => {
        setIsClanLoading(false);
        setClanNotice({ type: 'error', text: errMsg });
      },
    );

    const unsubMembers = subscribeToClanMembers(
      activeClanId,
      (members) => {
        setClanMembers(members);
      },
      (errMsg) => {
        setClanNotice({ type: 'error', text: errMsg });
      },
    );

    const unsubMessages = subscribeToClanMessages(
      activeClanId,
      (msgs) => {
        setClanMessages(msgs);
      },
      (errMsg) => {
        setClanNotice({ type: 'error', text: errMsg });
      },
    );

    // همگام‌سازی قدرت تمدن فعلی بازیکن با سند عضویت کلن
    void syncMemberInClan({
      uid,
      clanId: activeClanId,
      displayName: gameSave.displayName || displayName,
      title: gameSave.title || playerTitle,
      gameSave,
    }).catch(() => {
      // Non-fatal sync
    });

    return () => {
      unsubClan();
      unsubMembers();
      unsubMessages();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeClanId, uid]);

  // اسکرول خودکار چت به آخرین پیام
  useEffect(() => {
    if (activeTab === 'clan' && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [clanMessages, activeTab]);

  if (!isOpen) return null;

  const totalClanPower = clanMembers.reduce((sum, m) => sum + (m.power || 0), 0);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || isSavingProfile) return;

    const cleanName = displayName.trim();
    const cleanTitle = playerTitle.trim();
    if (cleanName.length < 1) {
      setProfileNotice({ type: 'error', text: 'لطفاً نام نمایشی خود را وارد کنید.' });
      return;
    }
    if (cleanTitle.length < 1) {
      setProfileNotice({ type: 'error', text: 'لطفاً یک لقب برای خود انتخاب کنید.' });
      return;
    }

    setIsSavingProfile(true);
    setProfileNotice(null);
    try {
      const { updatedSave } = await saveUserProfileAndSyncSave({
        uid,
        displayName: cleanName,
        title: cleanTitle,
        gameSave: {
          ...gameSave,
          clanId: activeClanId,
        },
      });
      onGameSaveChange(updatedSave);

      if (activeClanId) {
        await syncMemberInClan({
          uid,
          clanId: activeClanId,
          displayName: cleanName,
          title: cleanTitle,
          gameSave: updatedSave,
        }).catch(() => {});
      }

      setProfileNotice({
        type: 'success',
        text: 'نام نمایشی و لقب شما با موفقیت در پروفایل (users) و ذخیره بازی (gameSaves) ثبت شد.',
      });
    } catch (error) {
      setProfileNotice({
        type: 'error',
        text: extractFriendlyFirestoreError(
          error,
          'ذخیره‌سازی پروفایل در پایگاه داده با خطا مواجه شد.',
        ),
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleConfirmResetWorld = async () => {
    if (!resetConfirmedCheckbox || isResettingWorld) return;
    setIsResettingWorld(true);
    setResetError(null);
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    try {
      if (isOffline || uid.startsWith('local_guest_')) {
        await clearSaveLocalCachesAsync(gameSave.id);
      } else {
        await resetPlayerWorld(gameSave.id, uid);
      }
      onClose();
      onWorldReset();
    } catch (error) {
      const msg = extractFriendlyFirestoreError(
        error,
        'پاکسازی ذخیره فعلی در Firestore با خطا مواجه شد. لطفاً دوباره تلاش کنید.',
      );
      if (msg.includes('ارتباط با سرور') || msg.includes('Cloud Firestore')) {
        await clearSaveLocalCachesAsync(gameSave.id);
        onClose();
        onWorldReset();
        return;
      }
      setResetError(msg);
      setIsResettingWorld(false);
    }
  };

  const handleCreateClan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || isCreatingClan) return;
    setIsCreatingClan(true);
    setClanNotice(null);
    try {
      const { clan, updatedSave } = await createClan({
        uid,
        name: newClanName,
        tag: newClanTag,
        description: newClanDesc,
        displayName,
        title: playerTitle,
        gameSave,
      });
      setActiveClanId(clan.id);
      setClanInfo(clan);
      onGameSaveChange(updatedSave);
      setNewClanName('');
      setNewClanTag('');
      setNewClanDesc('');
      setClanNotice({
        type: 'success',
        text: `کلن «${clan.name}» با کد دعوت ${clan.inviteCode} ساخته شد!`,
      });
    } catch (error) {
      setClanNotice({
        type: 'error',
        text: extractFriendlyFirestoreError(error, 'ساخت کلن جدید ناموفق بود.'),
      });
    } finally {
      setIsCreatingClan(false);
    }
  };

  const handleJoinClan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || isJoiningClan) return;
    setIsJoiningClan(true);
    setClanNotice(null);
    try {
      const { clan, updatedSave } = await joinClanByCode({
        uid,
        inviteCodeInput,
        displayName,
        title: playerTitle,
        gameSave,
      });
      setActiveClanId(clan.id);
      setClanInfo(clan);
      onGameSaveChange(updatedSave);
      setInviteCodeInput('');
      setClanNotice({
        type: 'success',
        text: `شما با موفقیت به کلن «${clan.name}» پیوستید.`,
      });
    } catch (error) {
      setClanNotice({
        type: 'error',
        text: extractFriendlyFirestoreError(error, 'عضویت در کلن ناموفق بود.'),
      });
    } finally {
      setIsJoiningClan(false);
    }
  };

  const handleLeaveClan = async () => {
    if (!uid || !activeClanId || isLeavingClan) return;
    setIsLeavingClan(true);
    setClanNotice(null);
    try {
      const updatedSave = await leaveClan({
        uid,
        clanId: activeClanId,
        gameSave,
        displayName,
        title: playerTitle,
      });
      setActiveClanId(null);
      setClanInfo(null);
      setClanMembers([]);
      setClanMessages([]);
      setConfirmLeaveClan(false);
      onGameSaveChange(updatedSave);
      setClanNotice({
        type: 'success',
        text: 'از کلن خارج شدید.',
      });
    } catch (error) {
      setClanNotice({
        type: 'error',
        text: extractFriendlyFirestoreError(error, 'خروج از کلن با خطا مواجه شد.'),
      });
    } finally {
      setIsLeavingClan(false);
    }
  };

  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !activeClanId || isSendingMsg) return;
    const trimmed = chatInput.trim();
    if (!trimmed) return;

    setIsSendingMsg(true);
    try {
      await sendClanMessage({
        clanId: activeClanId,
        senderId: uid,
        senderName: displayName,
        senderTitle: playerTitle,
        text: trimmed,
      });
      setChatInput('');
    } catch (error) {
      setClanNotice({
        type: 'error',
        text: extractFriendlyFirestoreError(error, 'ارسال پیام ناموفق بود.'),
      });
    } finally {
      setIsSendingMsg(false);
    }
  };

  const handleCopyInviteCode = async () => {
    if (!clanInfo?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(clanInfo.inviteCode);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      // Fallback: user can copy directly from screen
    }
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-clan-modal-title"
      onClick={() => {
        if (!isResettingWorld) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl bg-[#0b1120] border border-white/15 shadow-2xl text-right text-slate-100"
      >
        {/* هدر پنجره */}
        <div className="shrink-0 px-3.5 sm:px-4 py-2.5 sm:py-3 bg-slate-900/95 border-b border-white/15 flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-slate-400 truncate tabular-nums">
                {displayName} · {playerTitle} · قدرت تمدن {civPower.toLocaleString('fa-IR')}
              </div>
              <h2
                id="profile-clan-modal-title"
                className="text-sm sm:text-base font-extrabold text-white truncate"
              >
                پروفایل کاربری، کلن و بازآفرینی دنیا
              </h2>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-950/80 border border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'profile'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                👤 پروفایل و شروع مجدد
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('clan')}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'clan'
                    ? 'bg-cyan-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                🛡️ کلن و چت {clanInfo ? `[${clanInfo.tag}]` : ''}
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={isResettingWorld}
            onClick={onClose}
            aria-label="بستن پنجره"
            className="relative z-50 w-10 h-10 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-95 text-white border border-rose-300/60 shadow-lg flex items-center justify-center text-sm font-black shrink-0 transition-all cursor-pointer disabled:opacity-50"
          >
            <span aria-hidden="true">✖️</span>
          </button>
        </div>

        {/* بدنه اسکرول‌شونده */}
        <div className="max-h-[82dvh] sm:max-h-[78dvh] overflow-y-auto overscroll-contain p-4 space-y-5">
          {activeTab === 'profile' && (
            <>
              {/* بخش ۱: ویرایش پروفایل (نام نمایشی و لقب) */}
              <section
                aria-label="پروفایل و ویرایش نام"
                className="rounded-2xl border border-amber-400/30 bg-slate-900/75 p-4 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                    <h3 className="text-sm font-black text-white">پروفایل و ویرایش نام فرمانده</h3>
                  </div>
                  {isLoadingProfile && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>در حال بارگذاری...</span>
                    </span>
                  )}
                </div>

                {/* خلاصه حساب و قدرت تمدن */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-slate-950/75 border border-white/10 px-3 py-2">
                    <div className="text-[11px] text-slate-400">سیاره مادری</div>
                    <div className="font-extrabold text-white truncate">{gameSave.planet.name}</div>
                  </div>
                  <div className="rounded-xl bg-slate-950/75 border border-white/10 px-3 py-2">
                    <div className="text-[11px] text-slate-400">قدرت کل تمدن</div>
                    <div className="font-extrabold text-amber-300 tabular-nums">
                      {civPower.toLocaleString('fa-IR')}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950/75 border border-white/10 px-3 py-2">
                    <div className="text-[11px] text-slate-400">حساب متصل</div>
                    <div className="font-bold text-cyan-200 truncate" dir="ltr">
                      {currentUser?.email || uid.slice(0, 14)}
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="profile-display-name"
                        className="block text-xs font-bold text-slate-200"
                      >
                        نام نمایشی (displayName)
                      </label>
                      <input
                        id="profile-display-name"
                        type="text"
                        maxLength={60}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="نام شما در کلن و بازی..."
                        className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-950 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="profile-title-input"
                        className="block text-xs font-bold text-slate-200"
                      >
                        لقب کیهانی
                      </label>
                      <input
                        id="profile-title-input"
                        type="text"
                        maxLength={60}
                        value={playerTitle}
                        onChange={(e) => setPlayerTitle(e.target.value)}
                        placeholder="مثلاً: معمار کیهانی"
                        className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-950 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>

                  {/* پیشنهادهای سریع لقب */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-400 font-semibold">انتخاب سریع لقب:</span>
                    {SUGGESTED_TITLES.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setPlayerTitle(t)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                          playerTitle === t
                            ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                            : 'bg-slate-950/70 hover:bg-slate-800 border-white/10 text-slate-300'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>

                  {profileNotice && (
                    <div
                      role="status"
                      className={`rounded-xl border px-3 py-2 text-xs font-bold flex items-start gap-2 ${
                        profileNotice.type === 'success'
                          ? 'border-emerald-400/50 bg-emerald-950/60 text-emerald-100'
                          : 'border-rose-400/50 bg-rose-950/60 text-rose-100'
                      }`}
                    >
                      <span>{profileNotice.text}</span>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isSavingProfile}
                      className="min-h-[42px] px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {isSavingProfile ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>در حال ذخیره در Firestore...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" aria-hidden="true" />
                          <span>ذخیره پروفایل و لقب</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </section>

              {/* بخش ۲: بازآفرینی دنیا (شروع مجدد) 🔄 با تایید دو مرحله‌ای */}
              <section
                aria-label="بازآفرینی دنیا (شروع مجدد)"
                className="rounded-2xl border border-rose-500/45 bg-rose-950/20 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <RotateCcw className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
                    <h3 className="text-sm font-black text-rose-200">
                      بازآفرینی دنیا (شروع مجدد) 🔄
                    </h3>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  با استفاده از این گزینه، ذخیره فعلی سیاره «{gameSave.planet.name}» از{' '}
                  <code dir="ltr" className="text-rose-200 font-mono">
                    gameSaves
                  </code>{' '}
                  پاک می‌شود و به صفحه انتخاب بذر سیاره و نژاد بازمی‌گردید تا دنیای تازه‌ای بسازید. نام نمایشی، لقب و عضویت کلن شما حفظ خواهد شد.
                </p>

                {resetError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-500/70 bg-rose-950/80 px-3 py-2 text-xs font-bold text-rose-100"
                  >
                    {resetError}
                  </div>
                )}

                {resetStep === 'idle' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setResetStep('confirm');
                      setResetConfirmedCheckbox(false);
                      setResetError(null);
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/60 text-rose-100 font-black text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>شروع فرآیند بازآفرینی دنیا</span>
                  </button>
                ) : (
                  <div className="rounded-xl border border-rose-500/60 bg-slate-950/85 p-3.5 space-y-3">
                    <div className="flex items-start gap-2 text-xs text-rose-200 font-bold leading-relaxed">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        مرحله تایید نهایی: با پاک کردن دنیا، تمام منابع، قهرمانان و پیشرفت سیاره فعلی حذف شده و به صفحه ساخت سیاره جدید منتقل می‌شوید.
                      </span>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-200 font-semibold cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={resetConfirmedCheckbox}
                        onChange={(e) => setResetConfirmedCheckbox(e.target.checked)}
                        className="w-4 h-4 accent-rose-500 rounded cursor-pointer"
                      />
                      <span>تایید می‌کنم که ذخیره فعلی سیاره پاک شود و دنیای جدیدی بسازم.</span>
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!resetConfirmedCheckbox || isResettingWorld}
                        onClick={() => void handleConfirmResetWorld()}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs inline-flex items-center gap-2 transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {isResettingWorld ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>در حال پاکسازی دنیا...</span>
                          </>
                        ) : (
                          <span>تایید نهایی و بازآفرینی دنیا 🔄</span>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isResettingWorld}
                        onClick={() => {
                          setResetStep('idle');
                          setResetConfirmedCheckbox(false);
                        }}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-colors cursor-pointer"
                      >
                        انصراف
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}

          {activeTab === 'clan' && (
            <div className="space-y-4">
              {clanNotice && (
                <div
                  role="status"
                  className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                    clanNotice.type === 'success'
                      ? 'border-emerald-400/50 bg-emerald-950/60 text-emerald-100'
                      : 'border-rose-400/50 bg-rose-950/60 text-rose-100'
                  }`}
                >
                  {clanNotice.text}
                </div>
              )}

              {!activeClanId ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* ساخت کلن جدید */}
                  <form
                    onSubmit={handleCreateClan}
                    className="rounded-2xl border border-cyan-400/35 bg-slate-900/75 p-4 space-y-3"
                  >
                    <div className="flex items-center gap-2 border-b border-white/10 pb-2">
                      <Shield className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                      <h3 className="text-sm font-black text-white">ساخت کلن (اتحادیه) جدید</h3>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="clan-name-input" className="block text-xs font-bold text-slate-200">
                        نام کلن
                      </label>
                      <input
                        id="clan-name-input"
                        type="text"
                        maxLength={60}
                        value={newClanName}
                        onChange={(e) => setNewClanName(e.target.value)}
                        placeholder="مثلاً: نگهبانان سحابی"
                        className="w-full min-h-[40px] px-3 py-2 text-xs sm:text-sm bg-slate-950 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="clan-tag-input" className="block text-xs font-bold text-slate-200">
                        تگ اختصاصی کلن (۲ تا ۸ حرف)
                      </label>
                      <input
                        id="clan-tag-input"
                        type="text"
                        maxLength={8}
                        value={newClanTag}
                        onChange={(e) => setNewClanTag(e.target.value.toUpperCase())}
                        placeholder="مثلاً: NOVA"
                        dir="ltr"
                        className="w-full min-h-[40px] px-3 py-2 text-xs sm:text-sm font-mono uppercase bg-slate-950 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="clan-desc-input" className="block text-xs font-bold text-slate-200">
                        شعار اتحادیه (اختیاری)
                      </label>
                      <input
                        id="clan-desc-input"
                        type="text"
                        maxLength={240}
                        value={newClanDesc}
                        onChange={(e) => setNewClanDesc(e.target.value)}
                        placeholder="هدف و مرام دوستانه شما..."
                        className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-950 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isCreatingClan}
                      className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isCreatingClan ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>در حال تاسیس کلن...</span>
                        </>
                      ) : (
                        <>
                          <Shield className="w-4 h-4" aria-hidden="true" />
                          <span>ساخت کلن و دریافت کد دعوت</span>
                        </>
                      )}
                    </button>
                  </form>

                  {/* پیوستن با کد دعوت کلن */}
                  <form
                    onSubmit={handleJoinClan}
                    className="rounded-2xl border border-amber-400/35 bg-slate-900/75 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 border-b border-white/10 pb-2">
                        <UserPlus className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                        <h3 className="text-sm font-black text-white">عضویت با کد دعوت کلن</h3>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">
                        اگر یکی از دوستانتان قبلاً کلن ساخته است، کد دعوت اختصاصی کلن (مانند{' '}
                        <code dir="ltr" className="font-mono text-amber-300">
                          TKV-A1B2C3
                        </code>
                        ) را از او بگیرید و اینجا وارد کنید.
                      </p>

                      <div className="space-y-1.5">
                        <label htmlFor="clan-invite-input" className="block text-xs font-bold text-slate-200">
                          کد دعوت کلن
                        </label>
                        <input
                          id="clan-invite-input"
                          type="text"
                          maxLength={64}
                          value={inviteCodeInput}
                          onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                          placeholder="TKV-XXXXXX"
                          dir="ltr"
                          className="w-full min-h-[42px] px-3 py-2 text-sm font-mono uppercase tracking-wider bg-slate-950 border border-white/15 rounded-xl text-amber-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isJoiningClan}
                      className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isJoiningClan ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>در حال بررسی و عضویت...</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-4 h-4" aria-hidden="true" />
                          <span>پیوستن به کلن دوستان</span>
                        </>
                      )}
                    </button>
                  </form>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* کارت مشخصات کلن و مجموع قدرت تمدن‌ها */}
                  <section
                    aria-label="اطلاعات کلن فعال"
                    className="rounded-2xl border border-cyan-400/40 bg-slate-900/80 p-4 space-y-3"
                  >
                    {isClanLoading && !clanInfo ? (
                      <div className="flex items-center gap-2 text-xs text-slate-300 py-4 justify-center">
                        <Loader2 className="w-4 h-4 animate-spin text-cyan-300" aria-hidden="true" />
                        <span>در حال همگام‌سازی زنده کلن...</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-black font-mono text-cyan-300">
                                [{clanInfo?.tag || 'CLAN'}]
                              </span>
                              <h3 className="text-base font-black text-white truncate">
                                {clanInfo?.name || activeClanId}
                              </h3>
                            </div>
                            {clanInfo?.description && (
                              <p className="text-xs text-slate-300">{clanInfo.description}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={handleCopyInviteCode}
                              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-cyan-400/45 text-xs font-extrabold text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {copiedInvite ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                                  <span>کپی شد</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span dir="ltr" className="font-mono">
                                    {clanInfo?.inviteCode || activeClanId}
                                  </span>
                                </>
                              )}
                            </button>

                            {!confirmLeaveClan ? (
                              <button
                                type="button"
                                onClick={() => setConfirmLeaveClan(true)}
                                title="خروج از کلن"
                                className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-xs font-bold text-rose-200 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>خروج</span>
                              </button>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isLeavingClan}
                                  onClick={() => void handleLeaveClan()}
                                  className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer disabled:opacity-50"
                                >
                                  {isLeavingClan ? '...' : 'تایید خروج'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmLeaveClan(false)}
                                  className="min-h-[36px] px-2 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer"
                                >
                                  لغو
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/10 text-xs">
                          <div className="rounded-xl bg-slate-950/75 border border-white/10 px-3 py-2 flex items-center justify-between">
                            <span className="text-slate-400">اعضای کلن</span>
                            <span className="font-black text-white tabular-nums">
                              {clanMembers.length.toLocaleString('fa-IR')} نفر
                            </span>
                          </div>
                          <div className="rounded-xl bg-slate-950/75 border border-amber-400/25 px-3 py-2 flex items-center justify-between">
                            <span className="text-slate-300">مجموع قدرت تمدن‌ها</span>
                            <span className="font-black text-amber-300 tabular-nums">
                              {totalClanPower.toLocaleString('fa-IR')}
                            </span>
                          </div>
                        </div>
                      </>
                    )}
                  </section>

                  {/* لیست زنده اعضای کلن */}
                  <section
                    aria-label="لیست اعضای کلن"
                    className="rounded-2xl border border-white/15 bg-slate-900/70 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-black text-slate-100">
                        <Users className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                        <span>اعضای کلن (همگام‌سازی زنده)</span>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {clanMembers.length.toLocaleString('fa-IR')} عضو
                      </span>
                    </div>

                    <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5">
                      {clanMembers.map((member) => {
                        const isMe = member.uid === uid;
                        return (
                          <div
                            key={member.uid}
                            className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                              isMe
                                ? 'bg-cyan-950/40 border-cyan-400/40'
                                : 'bg-slate-950/75 border-white/10'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {member.role === 'leader' && (
                                  <Crown
                                    className="w-3.5 h-3.5 text-amber-300 shrink-0"
                                    aria-label="رهبر کلن"
                                  />
                                )}
                                <span className="font-extrabold text-white truncate">
                                  {member.displayName}
                                </span>
                                <span className="text-[11px] text-slate-400 truncate">
                                  · {member.title}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                سیاره: {member.planetName}
                              </div>
                            </div>

                            <div className="text-left shrink-0 tabular-nums">
                              <div className="font-black text-amber-300">
                                {(member.power || 0).toLocaleString('fa-IR')}
                              </div>
                              <div className="text-[10px] text-slate-400">قدرت تمدن</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* کادر گفتگوی زنده کلن (Clan Chat) */}
                  <section
                    aria-label="گفتگوی زنده اعضای کلن"
                    className="rounded-2xl border border-white/15 bg-slate-900/75 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-black text-slate-100">
                        <MessageSquare className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                        <span>گفتگوی زنده کلن (Clan Chat)</span>
                      </div>
                      <span className="text-[11px] text-emerald-300 font-bold">آنلاین</span>
                    </div>

                    <div
                      ref={chatScrollRef}
                      className="h-48 overflow-y-auto rounded-xl bg-slate-950/85 border border-white/10 p-2.5 space-y-2"
                    >
                      {clanMessages.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-xs text-slate-500">
                          هنوز پیامی ارسال نشده است. اولین پیام را برای دوستانتان بنویسید!
                        </div>
                      ) : (
                        clanMessages.map((msg) => {
                          const isMine = msg.senderId === uid;
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col ${isMine ? 'items-start' : 'items-end'}`}
                            >
                              <div
                                className={`max-w-[85%] rounded-xl px-3 py-2 text-xs space-y-1 border ${
                                  isMine
                                    ? 'bg-cyan-950/55 border-cyan-400/35 text-slate-100'
                                    : 'bg-slate-900/90 border-white/10 text-slate-100'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                                  <span className="font-extrabold text-amber-300">
                                    {msg.senderName}
                                    {msg.senderTitle ? ` · ${msg.senderTitle}` : ''}
                                  </span>
                                  <span className="text-slate-400 tabular-nums">
                                    {formatMessageTimeFa(msg.createdAtMs)}
                                  </span>
                                </div>
                                <p className="leading-relaxed break-words text-slate-100">
                                  {msg.text}
                                </p>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <form onSubmit={handleSendChatMessage} className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={400}
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="پیام خود را برای اعضای کلن بنویسید..."
                        aria-label="متن پیام کلن"
                        className="flex-1 min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-slate-950 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                      <button
                        type="submit"
                        disabled={isSendingMsg || chatInput.trim().length === 0}
                        aria-label="ارسال پیام"
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {isSendingMsg ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Send className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>ارسال</span>
                      </button>
                    </form>
                  </section>
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
