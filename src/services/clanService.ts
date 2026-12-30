import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, realtimeDb } from '../../firebase';
import { createVisibilityAwareSubscription } from '../utils/networkScale';
import type { ClanInfo, ClanMember, ClanMessage, GameSave } from '../types/game';
import {
  calculateCivilizationPower,
  clearClanIdInGameSave,
  OperationType,
  saveGameState,
  type FirestoreErrorInfo,
} from './gameService';

const CLANS_COLLECTION = 'clans';
const MEMBERS_SUBCOLLECTION = 'members';
const MESSAGES_SUBCOLLECTION = 'messages';
const USERS_COLLECTION = 'users';

const VALID_CLAN_CODE_REGEX = /^[A-Z0-9_\-]{4,64}$/;

function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

function handleClanFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function reportSnapshotFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string,
  onError?: (friendlyMessage: string) => void,
): void {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  const msg = errInfo.error.toLowerCase();
  if (msg.includes('permission') || msg.includes('insufficient')) {
    onError?.('دسترسی به اطلاعات کلن مسدود شده است. لطفاً عضویت خود را بررسی کنید.');
  } else {
    onError?.('دریافت زنده اطلاعات کلن با اختلال موقت مواجه شد.');
  }
}

export function normalizeInviteCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9_\-]/g, '')
    .slice(0, 64);
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'TKV-';
  for (let i = 0; i < 6; i += 1) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function safeStr(value: string | undefined | null, fallback: string, maxLen: number): string {
  if (typeof value === 'string') {
    const trimmed = value.trim().slice(0, maxLen);
    if (trimmed.length > 0) return trimmed;
  }
  return fallback.slice(0, maxLen);
}

async function updateUserAndSaveClanId(
  uid: string,
  clanId: string | null,
  gameSave: GameSave,
  displayName: string,
  title: string,
): Promise<GameSave> {
  const nowIso = new Date().toISOString();
  const userPath = `${USERS_COLLECTION}/${uid}`;
  const userRef = doc(realtimeDb, USERS_COLLECTION, uid);
  const totalPower = calculateCivilizationPower(gameSave);

  try {
    const snap = await getDoc(userRef);
    const existing = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
    const createdAt =
      typeof existing.createdAt === 'string' && existing.createdAt.trim().length > 0
        ? existing.createdAt
        : nowIso;

    await setDoc(userRef, {
      uid,
      displayName: safeStr(displayName, 'معمار کیهانی', 60),
      title: safeStr(title, 'فرمانده ستاره‌ساز', 60),
      clanId,
      planetName: safeStr(gameSave.planet?.name, 'سیاره بی‌نام', 160),
      totalPower,
      createdAt,
      updatedAt: nowIso,
    });
  } catch (error) {
    handleClanFirestoreError(error, OperationType.WRITE, userPath);
  }

  const nextSave: GameSave = {
    ...gameSave,
    displayName: safeStr(displayName, 'معمار کیهانی', 60),
    title: safeStr(title, 'فرمانده ستاره‌ساز', 60),
    clanId,
  };
  return saveGameState(nextSave, { immediate: true });
}

export async function createClan(params: {
  uid: string;
  name: string;
  tag: string;
  description?: string;
  displayName: string;
  title: string;
  gameSave: GameSave;
}): Promise<{ clan: ClanInfo; updatedSave: GameSave }> {
  const cleanName = params.name.trim().slice(0, 60);
  const cleanTag = params.tag.trim().toUpperCase().slice(0, 8);
  const cleanDesc = (params.description ?? '').trim().slice(0, 240);

  if (cleanName.length < 2) {
    throw new Error('نام کلن باید حداقل ۲ کاراکتر باشد.');
  }
  if (cleanTag.length < 2) {
    throw new Error('تگ کلن باید بین ۲ تا ۸ کاراکتر باشد.');
  }

  let inviteCode = generateInviteCode();
  // اطمینان از یکتا بودن کد دعوت
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const existingSnap = await getDoc(doc(realtimeDb, CLANS_COLLECTION, inviteCode));
    if (!existingSnap.exists()) break;
    inviteCode = generateInviteCode();
  }

  const nowIso = new Date().toISOString();
  const clanPayload: ClanInfo = {
    id: inviteCode,
    inviteCode,
    name: cleanName,
    tag: cleanTag,
    leaderId: params.uid,
    ...(cleanDesc.length > 0 ? { description: cleanDesc } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const memberPayload: ClanMember = {
    uid: params.uid,
    clanId: inviteCode,
    displayName: safeStr(params.displayName, 'معمار کیهانی', 60),
    title: safeStr(params.title, 'فرمانده ستاره‌ساز', 60),
    planetName: safeStr(params.gameSave.planet?.name, 'سیاره بی‌نام', 160),
    power: calculateCivilizationPower(params.gameSave),
    role: 'leader',
    joinedAt: nowIso,
    updatedAt: nowIso,
  };

  const clanPath = `${CLANS_COLLECTION}/${inviteCode}`;
  try {
    const batch = writeBatch(realtimeDb);
    batch.set(doc(realtimeDb, CLANS_COLLECTION, inviteCode), clanPayload);
    batch.set(
      doc(realtimeDb, CLANS_COLLECTION, inviteCode, MEMBERS_SUBCOLLECTION, params.uid),
      memberPayload,
    );
    await batch.commit();
  } catch (error) {
    handleClanFirestoreError(error, OperationType.CREATE, clanPath);
  }

  const updatedSave = await updateUserAndSaveClanId(
    params.uid,
    inviteCode,
    params.gameSave,
    memberPayload.displayName,
    memberPayload.title,
  );

  return { clan: clanPayload, updatedSave };
}

export async function joinClanByCode(params: {
  uid: string;
  inviteCodeInput: string;
  displayName: string;
  title: string;
  gameSave: GameSave;
}): Promise<{ clan: ClanInfo; updatedSave: GameSave }> {
  const code = normalizeInviteCode(params.inviteCodeInput);
  if (!VALID_CLAN_CODE_REGEX.test(code)) {
    throw new Error('کد دعوت نامعتبر است. لطفاً کد صحیح کلن (مثلاً TKV-A1B2C3) را وارد کنید.');
  }

  const clanPath = `${CLANS_COLLECTION}/${code}`;
  const clanRef = doc(realtimeDb, CLANS_COLLECTION, code);
  let clanSnap;
  try {
    clanSnap = await getDoc(clanRef);
  } catch (error) {
    handleClanFirestoreError(error, OperationType.GET, clanPath);
  }

  if (!clanSnap.exists()) {
    throw new Error('کلنی با این کد دعوت پیدا نشد. کد را با دوست خود بررسی کنید.');
  }

  const clanData = clanSnap.data() as ClanInfo;
  const nowIso = new Date().toISOString();
  const memberPath = `${clanPath}/${MEMBERS_SUBCOLLECTION}/${params.uid}`;
  const memberRef = doc(realtimeDb, CLANS_COLLECTION, code, MEMBERS_SUBCOLLECTION, params.uid);

  let existingJoinedAt = nowIso;
  let existingRole: ClanMember['role'] | null = null;
  try {
    const existingMemberSnap = await getDoc(memberRef);
    if (existingMemberSnap.exists()) {
      const existingMember = existingMemberSnap.data() as Partial<ClanMember>;
      if (typeof existingMember.joinedAt === 'string' && existingMember.joinedAt.trim().length > 0) {
        existingJoinedAt = existingMember.joinedAt;
      }
      if (existingMember.role === 'leader' || existingMember.role === 'member') {
        existingRole = existingMember.role;
      }
    }
  } catch {
    // Proceed with create defaults if member document does not exist yet
  }

  const memberPayload: ClanMember = {
    uid: params.uid,
    clanId: code,
    displayName: safeStr(params.displayName, 'معمار کیهانی', 60),
    title: safeStr(params.title, 'فرمانده ستاره‌ساز', 60),
    planetName: safeStr(params.gameSave.planet?.name, 'سیاره بی‌نام', 160),
    power: calculateCivilizationPower(params.gameSave),
    role: existingRole ?? (clanData.leaderId === params.uid ? 'leader' : 'member'),
    joinedAt: existingJoinedAt,
    updatedAt: nowIso,
  };

  try {
    await setDoc(memberRef, memberPayload);
  } catch (error) {
    handleClanFirestoreError(error, OperationType.WRITE, memberPath);
  }

  const updatedSave = await updateUserAndSaveClanId(
    params.uid,
    code,
    params.gameSave,
    memberPayload.displayName,
    memberPayload.title,
  );

  return { clan: clanData, updatedSave };
}

export async function leaveClan(params: {
  uid: string;
  clanId: string;
  gameSave: GameSave;
  displayName: string;
  title: string;
}): Promise<GameSave> {
  const code = normalizeInviteCode(params.clanId);
  if (!code) {
    return updateUserAndSaveClanId(
      params.uid,
      null,
      params.gameSave,
      params.displayName,
      params.title,
    );
  }

  const clanRef = doc(realtimeDb, CLANS_COLLECTION, code);
  const myMemberRef = doc(realtimeDb, CLANS_COLLECTION, code, MEMBERS_SUBCOLLECTION, params.uid);
  const membersColRef = collection(realtimeDb, CLANS_COLLECTION, code, MEMBERS_SUBCOLLECTION);

  try {
    const clanSnap = await getDoc(clanRef);
    if (clanSnap.exists()) {
      const clanData = clanSnap.data() as ClanInfo;
      const membersSnap = await getDocs(membersColRef);
      const otherMembers = membersSnap.docs
        .map((d) => d.data() as ClanMember)
        .filter((m) => m.uid !== params.uid);

      if (clanData.leaderId === params.uid) {
        if (otherMembers.length > 0) {
          // انتقال رهبری به قدرتمندترین عضو باقیمانده
          const successor = otherMembers.slice().sort((a, b) => b.power - a.power)[0];
          const nowIso = new Date().toISOString();
          const batch = writeBatch(realtimeDb);
          batch.update(clanRef, {
            leaderId: successor.uid,
            updatedAt: nowIso,
          });
          batch.update(
            doc(realtimeDb, CLANS_COLLECTION, code, MEMBERS_SUBCOLLECTION, successor.uid),
            {
              role: 'leader',
              updatedAt: nowIso,
            },
          );
          batch.delete(myMemberRef);
          await batch.commit();
        } else {
          // آخرین عضو کلن خارج می‌شود: پاکسازی اتمیک پیام‌ها، سند عضویت رهبر و سند کلن
          const messagesColRef = collection(
            realtimeDb,
            CLANS_COLLECTION,
            code,
            MESSAGES_SUBCOLLECTION,
          );
          const messagesSnap = await getDocs(messagesColRef);
          const msgDocs = messagesSnap.docs;

          const MAX_MESSAGES_IN_FINAL_BATCH = 450;
          let offset = 0;
          while (msgDocs.length - offset > MAX_MESSAGES_IN_FINAL_BATCH) {
            const chunk = msgDocs.slice(offset, offset + MAX_MESSAGES_IN_FINAL_BATCH);
            const msgBatch = writeBatch(realtimeDb);
            for (const msgDoc of chunk) {
              msgBatch.delete(msgDoc.ref);
            }
            await msgBatch.commit();
            offset += MAX_MESSAGES_IN_FINAL_BATCH;
          }

          const batch = writeBatch(realtimeDb);
          for (let i = offset; i < msgDocs.length; i += 1) {
            batch.delete(msgDocs[i].ref);
          }
          batch.delete(myMemberRef);
          batch.delete(clanRef);
          await batch.commit();
        }
      } else {
        await deleteDoc(myMemberRef);
      }
    }
  } catch (error) {
    handleClanFirestoreError(error, OperationType.DELETE, `${CLANS_COLLECTION}/${code}`);
  }

  return updateUserAndSaveClanId(
    params.uid,
    null,
    params.gameSave,
    params.displayName,
    params.title,
  );
}

export async function clearStaleClanMembership(params: {
  uid: string;
  saveId: string;
  currentSave?: GameSave | null;
}): Promise<GameSave | null> {
  const nowIso = new Date().toISOString();
  const userPath = `${USERS_COLLECTION}/${params.uid}`;
  const userRef = doc(realtimeDb, USERS_COLLECTION, params.uid);

  try {
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const existing = userSnap.data() as Record<string, unknown>;
      if (existing.clanId !== null) {
        await updateDoc(userRef, {
          clanId: null,
          updatedAt: nowIso,
        });
      }
    }
  } catch (error) {
    handleClanFirestoreError(error, OperationType.UPDATE, userPath);
  }

  if (params.currentSave) {
    const nextSave: GameSave = {
      ...params.currentSave,
      clanId: null,
    };
    return saveGameState(nextSave, { immediate: true });
  }

  await clearClanIdInGameSave(params.saveId, params.uid);
  return null;
}

export async function syncMemberInClan(params: {
  uid: string;
  clanId: string;
  displayName: string;
  title: string;
  gameSave: GameSave;
}): Promise<void> {
  const code = normalizeInviteCode(params.clanId);
  if (!code) return;

  const memberPath = `${CLANS_COLLECTION}/${code}/${MEMBERS_SUBCOLLECTION}/${params.uid}`;
  const memberRef = doc(realtimeDb, CLANS_COLLECTION, code, MEMBERS_SUBCOLLECTION, params.uid);

  try {
    const snap = await getDoc(memberRef);
    if (!snap.exists()) return;
    await updateDoc(memberRef, {
      displayName: safeStr(params.displayName, 'معمار کیهانی', 60),
      title: safeStr(params.title, 'فرمانده ستاره‌ساز', 60),
      planetName: safeStr(params.gameSave.planet?.name, 'سیاره بی‌نام', 160),
      power: calculateCivilizationPower(params.gameSave),
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('insufficient')) {
      handleClanFirestoreError(error, OperationType.UPDATE, memberPath);
    }
  }
}

export async function sendClanMessage(params: {
  clanId: string;
  senderId: string;
  senderName: string;
  senderTitle: string;
  text: string;
}): Promise<void> {
  const code = normalizeInviteCode(params.clanId);
  const cleanText = params.text.trim().slice(0, 400);
  if (!code || cleanText.length === 0) return;

  const nowMs = Date.now();
  const msgId = `msg_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
  const msgPath = `${CLANS_COLLECTION}/${code}/${MESSAGES_SUBCOLLECTION}/${msgId}`;
  const msgRef = doc(realtimeDb, CLANS_COLLECTION, code, MESSAGES_SUBCOLLECTION, msgId);

  const payload: ClanMessage = {
    id: msgId,
    clanId: code,
    senderId: params.senderId,
    senderName: safeStr(params.senderName, 'معمار کیهانی', 60),
    senderTitle: safeStr(params.senderTitle, '', 60),
    text: cleanText,
    createdAt: new Date(nowMs).toISOString(),
    createdAtMs: nowMs,
  };

  try {
    await setDoc(msgRef, payload);
  } catch (error) {
    handleClanFirestoreError(error, OperationType.CREATE, msgPath);
  }
}

export function subscribeToClan(
  clanId: string,
  onData: (clan: ClanInfo | null) => void,
  onError?: (message: string) => void,
): () => void {
  const code = normalizeInviteCode(clanId);
  const clanPath = `${CLANS_COLLECTION}/${code}`;
  const clanRef = doc(realtimeDb, CLANS_COLLECTION, code);

  return createVisibilityAwareSubscription(() =>
    onSnapshot(
      clanRef,
      (snap) => {
        if (!snap.exists()) {
          onData(null);
          return;
        }
        onData(snap.data() as ClanInfo);
      },
      (error) => {
        reportSnapshotFirestoreError(error, OperationType.GET, clanPath, onError);
      },
    ),
  );
}

export function subscribeToClanMembers(
  clanId: string,
  onData: (members: ClanMember[]) => void,
  onError?: (message: string) => void,
): () => void {
  const code = normalizeInviteCode(clanId);
  const membersPath = `${CLANS_COLLECTION}/${code}/${MEMBERS_SUBCOLLECTION}`;
  const membersColRef = collection(realtimeDb, CLANS_COLLECTION, code, MEMBERS_SUBCOLLECTION);

  return createVisibilityAwareSubscription(() =>
    onSnapshot(
      membersColRef,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ClanMember)
          .sort((a, b) => {
            if (a.role === 'leader' && b.role !== 'leader') return -1;
            if (b.role === 'leader' && a.role !== 'leader') return 1;
            return (b.power ?? 0) - (a.power ?? 0);
          });
        onData(list);
      },
      (error) => {
        reportSnapshotFirestoreError(error, OperationType.LIST, membersPath, onError);
      },
    ),
  );
}

export function subscribeToClanMessages(
  clanId: string,
  onData: (messages: ClanMessage[]) => void,
  onError?: (message: string) => void,
): () => void {
  const code = normalizeInviteCode(clanId);
  const messagesPath = `${CLANS_COLLECTION}/${code}/${MESSAGES_SUBCOLLECTION}`;
  const messagesQuery = query(
    collection(realtimeDb, CLANS_COLLECTION, code, MESSAGES_SUBCOLLECTION),
    orderBy('createdAtMs', 'asc'),
    limitToLast(50),
  );

  return createVisibilityAwareSubscription(() =>
    onSnapshot(
      messagesQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ClanMessage);
        onData(list);
      },
      (error) => {
        reportSnapshotFirestoreError(error, OperationType.LIST, messagesPath, onError);
      },
    ),
  );
}
