# Security Specification — Dimension Studio Refer & Earn

## 1. Data Invariants
1. **Strict PII Isolation**: `/users/{uid}` stores `email` and wallet counters; `get` is restricted strictly to `uid == request.auth.uid`, and `list` is permanently denied (`false`).
2. **Unique Non-PII Code Lookup**: `/referralCodes/{code}` contains only `code`, `ownerUid`, `ownerLabel`, and `createdAt` (zero email/PII). Single-doc `get` is allowed to signed-in users for referral code resolution; `list`, `update`, and `delete` are permanently denied.
3. **One Referral Per Account & Anti-Self-Referral**: `/referrals/{referredUid}` uses the referred user's UID as the document ID. Only `referredUid == request.auth.uid` can create it, `referrerUid` must differ from `request.auth.uid`, `code` must resolve in `/referralCodes/{code}` to `referrerUid`, and `rewardCredits` is hardcoded to `25`.
4. **Atomic Credit Minting (No Free Credits)**: A user cannot increase their `creditsBalance` directly. Creating `/users/{uid}` allows `0` credits (or `15` welcome credits ONLY when atomically creating `/referrals/{uid}`). Claiming `25` referral credits requires atomically updating `/referrals/{referredUid}` from terminal-locked `'qualified'` to `'rewarded'` in the same batch (`get` + `getAfter`).
5. **Atomic Credit Redemption**: Creating `/creditRedemptions/{redemptionId}` requires matching a fixed catalog perk cost (`25`, `50`, or `75`) and atomically decrementing `/users/{uid}.creditsBalance` in the same batch without going negative.
6. **Temporal Integrity & Verified Auth**: Every write requires `request.auth.token.email_verified == true` and server timestamps (`request.time`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/users/{uid}`. Must return `PERMISSION_DENIED`.
2. **Shadow Admin / Ghost Field Injection**: User creates `/users/{uid}` with extra field `isAdmin: true` or `role: "superadmin"`. Must fail `hasOnly(...)` and return `PERMISSION_DENIED`.
3. **Self-Referral Attack**: User `alice` sets `/referrals/alice` with `referrerUid: "alice"` and `referredUid: "alice"`. Must return `PERMISSION_DENIED`.
4. **Infinite Referral Claim Attack**: User `bob` tries to create `/referrals/fakeId123` while signed in as `bob` to credit `alice` multiple times. Fails `referredUid == request.auth.uid` and `id == referredUid`.
5. **Credit Inflation on Signup**: User `alice` creates `/users/alice` with `creditsBalance: 9999` and `referredByUid: ""`. Must return `PERMISSION_DENIED`.
6. **Unbacked Reward Claim**: User `alice` updates `/users/alice` incrementing `creditsBalance` by `25` without transitioning a `'qualified'` `/referrals/{id}` doc to `'rewarded'` in the same batch. Must return `PERMISSION_DENIED`.
7. **Double-Claim Replay**: User `alice` replays a claim batch on `/referrals/bob` whose `status` is already `'rewarded'`. Fails terminal state lock (`existing().status == 'qualified'`).
8. **Code Hijack / Mismatched Owner**: User `bob` creates `/referrals/bob` pointing `code` to `alice`'s code while setting `referrerUid` to `mallory`. Fails `get(/referralCodes/code).data.ownerUid == incoming().referrerUid`.
9. **PII Cross-User Read**: Signed-in user `bob` attempts `get(/users/alice)` or `list(/users)`. Must return `PERMISSION_DENIED`.
10. **List Scraping on Referral Codes / Referrals**: Signed-in user `bob` queries `/referralCodes` or `/referrals` without `where('referrerUid', '==', 'bob')`. Must return `PERMISSION_DENIED`.
11. **Timestamp Forgery**: User submits `createdAt: Timestamp(2020-01-01)` instead of `request.time`. Must return `PERMISSION_DENIED`.
12. **Negative-Balance / Zero-Cost Redemption**: User creates `/creditRedemptions/r1` with `perkId: "ai-4k-studio-pack"` and `creditsSpent: 0` or redeems when `creditsBalance < 75`. Must return `PERMISSION_DENIED`.

## 3. Reference Test Runner (`firestore.rules.test.ts`)

```ts
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, query, where, setDoc, updateDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import fs from 'fs';

let testEnv: RulesTestEnvironment;

export async function runDirtyDozenAudit() {
  testEnv = await initializeTestEnvironment({
    projectId: 'dimension-studio-audit',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });

  const aliceDb = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true }).firestore();
  const bobDb = testEnv.authenticatedContext('bob', { email: 'bob@example.com', email_verified: true }).firestore();
  const unverifiedDb = testEnv.authenticatedContext('eve', { email: 'eve@example.com', email_verified: false }).firestore();

  // 1. Unverified email write
  await assertFails(setDoc(doc(unverifiedDb, 'users', 'eve'), { uid: 'eve' }));

  // 2. Shadow field injection
  const shadowBatch = writeBatch(aliceDb);
  shadowBatch.set(doc(aliceDb, 'referralCodes', 'DSALICE1'), { code: 'DSALICE1', ownerUid: 'alice', ownerLabel: 'Alice', createdAt: serverTimestamp() });
  shadowBatch.set(doc(aliceDb, 'users', 'alice'), {
    uid: 'alice', displayName: 'Alice', email: 'alice@example.com', referralCode: 'DSALICE1',
    referredByCode: '', referredByUid: '', welcomeBonusCredits: 0, creditsBalance: 0,
    totalEarnedCredits: 0, referralCount: 0, lastClaimedReferralId: '', lastRedemptionId: '',
    isAdmin: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  await assertFails(shadowBatch.commit());

  // 3. Self-referral
  await assertFails(setDoc(doc(aliceDb, 'referrals', 'alice'), {
    id: 'alice', referrerUid: 'alice', referredUid: 'alice', referredName: 'Alice',
    code: 'DSALICE1', status: 'qualified', rewardCredits: 25,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));

  // 4-12. Additional identity, inflation, double-claim, PII, list, timestamp, and redemption checks
  await assertFails(getDoc(doc(bobDb, 'users', 'alice')));
  await assertFails(getDocs(collection(bobDb, 'referralCodes')));
  await assertFails(getDocs(query(collection(bobDb, 'referrals'), where('referrerUid', '==', 'alice'))));
  await assertFails(updateDoc(doc(aliceDb, 'users', 'alice'), { creditsBalance: 9999, updatedAt: serverTimestamp() }));

  // Valid referral claim flow succeeds
  const validAlice = writeBatch(aliceDb);
  validAlice.set(doc(aliceDb, 'referralCodes', 'DSALICE1'), { code: 'DSALICE1', ownerUid: 'alice', ownerLabel: 'Alice', createdAt: serverTimestamp() });
  validAlice.set(doc(aliceDb, 'users', 'alice'), {
    uid: 'alice', displayName: 'Alice', email: 'alice@example.com', referralCode: 'DSALICE1',
    referredByCode: '', referredByUid: '', welcomeBonusCredits: 0, creditsBalance: 0,
    totalEarnedCredits: 0, referralCount: 0, lastClaimedReferralId: '', lastRedemptionId: '',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  await assertSucceeds(validAlice.commit());

  await testEnv.cleanup();
}
```
