import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  CreditRedemptionItem,
  ReferralRecordItem,
  StudioPerk,
  StudioUserProfile,
} from '../types/studio';

export const REFERRAL_REWARD_CREDITS = 25;
export const WELCOME_BONUS_CREDITS = 15;

const PENDING_REF_STORAGE_KEY = 'ds_pending_referral_code';
const UID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const CODE_REGEX = /^[A-Z0-9]{6,16}$/;
const MAX_DISPLAY_NAME = 80;
const MAX_EMAIL = 160;
const MAX_OWNER_LABEL = 40;

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  return Date.now();
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function normalizeReferralCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

export function isValidReferralCodeFormat(code: string): boolean {
  return CODE_REGEX.test(code);
}

export function captureReferralCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const rawRef = params.get('ref');
  if (rawRef) {
    const normalized = normalizeReferralCode(rawRef);
    if (isValidReferralCodeFormat(normalized)) {
      try {
        window.localStorage.setItem(PENDING_REF_STORAGE_KEY, normalized);
      } catch {
        // Storage unavailable
      }
      return normalized;
    }
  }
  return getPendingReferralCode();
}

export function getPendingReferralCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    const stored = window.localStorage.getItem(PENDING_REF_STORAGE_KEY) || '';
    const normalized = normalizeReferralCode(stored);
    return isValidReferralCodeFormat(normalized) ? normalized : '';
  } catch {
    return '';
  }
}

export function clearPendingReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_REF_STORAGE_KEY);
  } catch {
    // Storage unavailable
  }
}

function generateDeterministicCode(uid: string, salt = ''): string {
  const input = `${uid}:${salt}`;
  let hash1 = 2166136261;
  let hash2 = 5381;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    hash1 = (hash1 ^ ch) * 16777619;
    hash2 = (hash2 * 33) ^ ch;
  }
  const partA = Math.abs(hash1 >>> 0).toString(36).toUpperCase().padStart(4, 'X').slice(0, 4);
  const partB = Math.abs(hash2 >>> 0).toString(36).toUpperCase().padStart(4, 'K').slice(0, 4);
  return `DS${partA}${partB}`.replace(/[^A-Z0-9]/g, '9').slice(0, 10);
}

function buildSafeDisplayName(user: User, displayNameOverride?: string): string {
  const raw =
    displayNameOverride || user.displayName || user.email?.split('@')[0] || 'Studio Creator';
  const cleaned = clampString(raw, MAX_DISPLAY_NAME);
  return cleaned.length >= 1 ? cleaned : 'Studio Creator';
}

function buildSafeOwnerLabel(displayName: string): string {
  const firstToken = displayName.split(/\s+/)[0] || displayName;
  const cleaned = clampString(firstToken, MAX_OWNER_LABEL);
  return cleaned.length >= 1 ? cleaned : 'Creator';
}

function mapUserDoc(data: Record<string, unknown>, uid: string): StudioUserProfile {
  return {
    uid: String(data.uid || uid),
    displayName: String(data.displayName || 'Studio Creator'),
    email: String(data.email || ''),
    referralCode: String(data.referralCode || ''),
    referredByCode: String(data.referredByCode || ''),
    referredByUid: String(data.referredByUid || ''),
    welcomeBonusCredits: Number(data.welcomeBonusCredits || 0),
    creditsBalance: Number(data.creditsBalance || 0),
    totalEarnedCredits: Number(data.totalEarnedCredits || 0),
    referralCount: Number(data.referralCount || 0),
    lastClaimedReferralId: String(data.lastClaimedReferralId || ''),
    lastRedemptionId: String(data.lastRedemptionId || ''),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

async function resolveReferralOwner(
  rawCode: string,
  currentUid: string
): Promise<{ code: string; ownerUid: string } | null> {
  const code = normalizeReferralCode(rawCode);
  if (!isValidReferralCodeFormat(code)) return null;

  const path = `referralCodes/${code}`;
  try {
    const snap = await getDoc(doc(db, 'referralCodes', code));
    if (!snap.exists()) return null;
    const data = snap.data();
    const ownerUid = String(data.ownerUid || '');
    if (!UID_REGEX.test(ownerUid) || ownerUid === currentUid) {
      return null;
    }
    return { code, ownerUid };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

async function findAvailableReferralCode(uid: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateDeterministicCode(uid, attempt === 0 ? '' : String(attempt));
    const path = `referralCodes/${candidate}`;
    try {
      const existingSnap = await getDoc(doc(db, 'referralCodes', candidate));
      if (!existingSnap.exists()) {
        return candidate;
      }
      if (existingSnap.data()?.ownerUid === uid) {
        return candidate;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }
  const fallback = `DS${Date.now().toString(36).toUpperCase()}`.slice(0, 12);
  return fallback;
}

export async function ensureUserProfile(
  user: User,
  pendingCodeRaw?: string,
  displayNameOverride?: string
): Promise<StudioUserProfile> {
  const uid = user.uid;
  if (!UID_REGEX.test(uid)) {
    throw new Error('Invalid user account identifier.');
  }

  const userPath = `users/${uid}`;
  try {
    const existingSnap = await getDoc(doc(db, 'users', uid));
    if (existingSnap.exists()) {
      const existingProfile = mapUserDoc(existingSnap.data(), uid);
      if (pendingCodeRaw && existingProfile.referredByUid === '') {
        try {
          return await applyReferralCode(existingProfile, pendingCodeRaw);
        } catch {
          clearPendingReferralCode();
          return existingProfile;
        }
      }
      clearPendingReferralCode();
      return existingProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const displayName = buildSafeDisplayName(user, displayNameOverride);
  const email = clampString(user.email || `${uid}@users.dimension.studio`, MAX_EMAIL);
  const ownerLabel = buildSafeOwnerLabel(displayName);
  const myCode = await findAvailableReferralCode(uid);

  const resolvedReferral = pendingCodeRaw
    ? await resolveReferralOwner(pendingCodeRaw, uid)
    : null;

  const hasReferral = Boolean(resolvedReferral && resolvedReferral.code !== myCode);
  const initialCredits = hasReferral ? WELCOME_BONUS_CREDITS : 0;

  const batch = writeBatch(db);
  batch.set(doc(db, 'referralCodes', myCode), {
    code: myCode,
    ownerUid: uid,
    ownerLabel,
    createdAt: serverTimestamp(),
  });

  if (hasReferral && resolvedReferral) {
    batch.set(doc(db, 'referrals', uid), {
      id: uid,
      referrerUid: resolvedReferral.ownerUid,
      referredUid: uid,
      referredName: displayName,
      code: resolvedReferral.code,
      status: 'qualified',
      rewardCredits: REFERRAL_REWARD_CREDITS,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'users', uid), {
    uid,
    displayName,
    email,
    referralCode: myCode,
    referredByCode: hasReferral && resolvedReferral ? resolvedReferral.code : '',
    referredByUid: hasReferral && resolvedReferral ? resolvedReferral.ownerUid : '',
    welcomeBonusCredits: initialCredits,
    creditsBalance: initialCredits,
    totalEarnedCredits: initialCredits,
    referralCount: 0,
    lastClaimedReferralId: '',
    lastRedemptionId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }

  clearPendingReferralCode();

  try {
    const createdSnap = await getDoc(doc(db, 'users', uid));
    if (createdSnap.exists()) {
      return mapUserDoc(createdSnap.data(), uid);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  return {
    uid,
    displayName,
    email,
    referralCode: myCode,
    referredByCode: hasReferral && resolvedReferral ? resolvedReferral.code : '',
    referredByUid: hasReferral && resolvedReferral ? resolvedReferral.ownerUid : '',
    welcomeBonusCredits: initialCredits,
    creditsBalance: initialCredits,
    totalEarnedCredits: initialCredits,
    referralCount: 0,
    lastClaimedReferralId: '',
    lastRedemptionId: '',
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  };
}

export async function applyReferralCode(
  profile: StudioUserProfile,
  rawCode: string
): Promise<StudioUserProfile> {
  if (profile.referredByUid !== '') {
    throw new Error('A referral code has already been applied to this account.');
  }

  const normalized = normalizeReferralCode(rawCode);
  if (!isValidReferralCodeFormat(normalized)) {
    throw new Error('Enter a valid 6–16 character referral code.');
  }
  if (normalized === profile.referralCode) {
    throw new Error('You cannot apply your own referral code.');
  }

  const resolved = await resolveReferralOwner(normalized, profile.uid);
  if (!resolved) {
    throw new Error('Referral code not found or belongs to your own account.');
  }

  const safeName = clampString(profile.displayName || 'Studio Creator', MAX_DISPLAY_NAME);
  const batch = writeBatch(db);

  batch.set(doc(db, 'referrals', profile.uid), {
    id: profile.uid,
    referrerUid: resolved.ownerUid,
    referredUid: profile.uid,
    referredName: safeName,
    code: resolved.code,
    status: 'qualified',
    rewardCredits: REFERRAL_REWARD_CREDITS,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', profile.uid), {
    referredByCode: resolved.code,
    referredByUid: resolved.ownerUid,
    welcomeBonusCredits: WELCOME_BONUS_CREDITS,
    creditsBalance: profile.creditsBalance + WELCOME_BONUS_CREDITS,
    totalEarnedCredits: profile.totalEarnedCredits + WELCOME_BONUS_CREDITS,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}`);
  }

  clearPendingReferralCode();

  return {
    ...profile,
    referredByCode: resolved.code,
    referredByUid: resolved.ownerUid,
    welcomeBonusCredits: WELCOME_BONUS_CREDITS,
    creditsBalance: profile.creditsBalance + WELCOME_BONUS_CREDITS,
    totalEarnedCredits: profile.totalEarnedCredits + WELCOME_BONUS_CREDITS,
    updatedAtMs: Date.now(),
  };
}

export async function fetchReferralsByReferrer(
  uid: string
): Promise<ReferralRecordItem[]> {
  if (!UID_REGEX.test(uid)) return [];
  const path = 'referrals';
  try {
    const q = query(
      collection(db, path),
      where('referrerUid', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const items: ReferralRecordItem[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        referrerUid: String(d.referrerUid || uid),
        referredUid: String(d.referredUid || docSnap.id),
        referredName: String(d.referredName || 'Studio Member'),
        code: String(d.code || ''),
        status: d.status === 'rewarded' ? 'rewarded' : 'qualified',
        rewardCredits: Number(d.rewardCredits || REFERRAL_REWARD_CREDITS),
        createdAtMs: toMillis(d.createdAt),
        updatedAtMs: toMillis(d.updatedAt),
      };
    });
    return items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function claimQualifiedReferral(
  profile: StudioUserProfile,
  referral: ReferralRecordItem
): Promise<StudioUserProfile> {
  if (referral.status !== 'qualified') {
    return profile;
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'referrals', referral.id), {
    status: 'rewarded',
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', profile.uid), {
    creditsBalance: profile.creditsBalance + REFERRAL_REWARD_CREDITS,
    totalEarnedCredits: profile.totalEarnedCredits + REFERRAL_REWARD_CREDITS,
    referralCount: profile.referralCount + 1,
    lastClaimedReferralId: referral.id,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `referrals/${referral.id}`);
  }

  return {
    ...profile,
    creditsBalance: profile.creditsBalance + REFERRAL_REWARD_CREDITS,
    totalEarnedCredits: profile.totalEarnedCredits + REFERRAL_REWARD_CREDITS,
    referralCount: profile.referralCount + 1,
    lastClaimedReferralId: referral.id,
    updatedAtMs: Date.now(),
  };
}

export async function fetchRedemptionsByUser(
  uid: string
): Promise<CreditRedemptionItem[]> {
  if (!UID_REGEX.test(uid)) return [];
  const path = 'creditRedemptions';
  try {
    const q = query(
      collection(db, path),
      where('uid', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const items: CreditRedemptionItem[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        uid: String(d.uid || uid),
        perkId: d.perkId as CreditRedemptionItem['perkId'],
        perkTitle: String(d.perkTitle || ''),
        creditsSpent: Number(d.creditsSpent || 0),
        createdAtMs: toMillis(d.createdAt),
      };
    });
    return items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function redeemStudioPerk(
  profile: StudioUserProfile,
  perk: StudioPerk
): Promise<{ updatedProfile: StudioUserProfile; redemption: CreditRedemptionItem }> {
  if (profile.creditsBalance < perk.creditsCost) {
    throw new Error(`You need ${perk.creditsCost} credits to unlock ${perk.title}.`);
  }

  const redemptionId = `red_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const safeTitle = clampString(perk.title, 80);

  const batch = writeBatch(db);
  batch.set(doc(db, 'creditRedemptions', redemptionId), {
    id: redemptionId,
    uid: profile.uid,
    perkId: perk.id,
    perkTitle: safeTitle,
    creditsSpent: perk.creditsCost,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', profile.uid), {
    creditsBalance: profile.creditsBalance - perk.creditsCost,
    lastRedemptionId: redemptionId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `creditRedemptions/${redemptionId}`);
  }

  return {
    updatedProfile: {
      ...profile,
      creditsBalance: profile.creditsBalance - perk.creditsCost,
      lastRedemptionId: redemptionId,
      updatedAtMs: Date.now(),
    },
    redemption: {
      id: redemptionId,
      uid: profile.uid,
      perkId: perk.id,
      perkTitle: safeTitle,
      creditsSpent: perk.creditsCost,
      createdAtMs: Date.now(),
    },
  };
}
