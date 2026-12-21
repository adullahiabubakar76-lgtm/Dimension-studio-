import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Gift,
  LogIn,
  LogOut,
  MailCheck,
  RefreshCw,
  Share2,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { AuthModalMode } from './AuthModal';
import {
  CreditRedemptionItem,
  ReferralRecordItem,
  STUDIO_REWARD_PERKS,
  StudioPerk,
  StudioUserProfile,
} from '../types/studio';
import {
  applyReferralCode,
  claimQualifiedReferral,
  fetchRedemptionsByUser,
  fetchReferralsByReferrer,
  normalizeReferralCode,
  redeemStudioPerk,
  REFERRAL_REWARD_CREDITS,
  WELCOME_BONUS_CREDITS,
} from '../services/referralService';

interface ReferEarnViewProps {
  authReady: boolean;
  authUser: User | null;
  profile: StudioUserProfile | null;
  profileLoading: boolean;
  profileError: string | null;
  pendingCode: string;
  verifyBusy: boolean;
  verifyNotice: string | null;
  onOpenAuth: (mode?: AuthModalMode, reason?: string) => void;
  onSignOut: () => Promise<void>;
  onResendVerification: () => Promise<void>;
  onCheckVerified: () => Promise<void>;
  onRetryProfile: () => Promise<void>;
  onProfileUpdated: (profile: StudioUserProfile) => void;
}

function formatDateLabel(ms: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export const ReferEarnView: React.FC<ReferEarnViewProps> = ({
  authReady,
  authUser,
  profile,
  profileLoading,
  profileError,
  pendingCode,
  verifyBusy,
  verifyNotice,
  onOpenAuth,
  onSignOut,
  onResendVerification,
  onCheckVerified,
  onRetryProfile,
  onProfileUpdated,
}) => {
  const [referrals, setReferrals] = useState<ReferralRecordItem[]>([]);
  const [redemptions, setRedemptions] = useState<CreditRedemptionItem[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [copiedType, setCopiedType] = useState<'link' | 'code' | null>(null);
  const [manualCode, setManualCode] = useState(pendingCode);
  const [statusMessage, setStatusMessage] = useState<{
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (pendingCode && !manualCode) {
      setManualCode(pendingCode);
    }
  }, [pendingCode, manualCode]);

  const loadLedger = useCallback(async (uid: string) => {
    setDataLoading(true);
    try {
      const [refRows, redRows] = await Promise.all([
        fetchReferralsByReferrer(uid),
        fetchRedemptionsByUser(uid),
      ]);
      setReferrals(refRows);
      setRedemptions(redRows);
    } catch (error) {
      setStatusMessage({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Could not load referral history.',
      });
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && authUser && profile) {
      void loadLedger(profile.uid);
    } else if (!authUser) {
      setReferrals([]);
      setRedemptions([]);
    }
  }, [authReady, authUser, profile?.uid, loadLedger]);

  const referralUrl = useMemo(() => {
    if (!profile?.referralCode || typeof window === 'undefined') return '';
    return `${window.location.origin}/?ref=${profile.referralCode}`;
  }, [profile?.referralCode]);

  const qualifiedReferrals = useMemo(
    () => referrals.filter((r) => r.status === 'qualified'),
    [referrals]
  );

  const unlockedCountsByPerk = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of redemptions) {
      counts[item.perkId] = (counts[item.perkId] || 0) + 1;
    }
    return counts;
  }, [redemptions]);

  const handleCopy = async (text: string, type: 'link' | 'code') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      setStatusMessage({
        tone: 'error',
        text: 'Clipboard access unavailable in this browser.',
      });
    }
  };

  const handleNativeShare = async () => {
    if (!referralUrl || !profile) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Dimension Studio — Invite',
          text: `Resize images, create 300 DPI passport sheets, and export HTML links in Dimension Studio. Use my code ${profile.referralCode} for +${WELCOME_BONUS_CREDITS} welcome credits.`,
          url: referralUrl,
        });
      } catch {
        // User cancelled native share sheet
      }
    } else {
      await handleCopy(referralUrl, 'link');
    }
  };

  const handleApplyInviteCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || actionBusy) return;
    setActionBusy(true);
    setStatusMessage(null);
    try {
      const updated = await applyReferralCode(profile, manualCode);
      onProfileUpdated(updated);
      setManualCode('');
      setStatusMessage({
        tone: 'ok',
        text: `Invite code applied. +${WELCOME_BONUS_CREDITS} welcome credits added to your balance.`,
      });
    } catch (error) {
      setStatusMessage({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Unable to apply referral code.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleClaimReferral = async (item: ReferralRecordItem) => {
    if (!profile || actionBusy) return;
    setActionBusy(true);
    setStatusMessage(null);
    try {
      const updated = await claimQualifiedReferral(profile, item);
      onProfileUpdated(updated);
      setReferrals((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, status: 'rewarded', updatedAtMs: Date.now() } : row
        )
      );
      setStatusMessage({
        tone: 'ok',
        text: `Claimed +${REFERRAL_REWARD_CREDITS} studio credits from ${item.referredName}.`,
      });
    } catch (error) {
      setStatusMessage({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Could not claim referral reward.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleClaimAll = async () => {
    if (!profile || actionBusy || qualifiedReferrals.length === 0) return;
    setActionBusy(true);
    setStatusMessage(null);
    let currentProfile = profile;
    let claimed = 0;
    try {
      for (const item of qualifiedReferrals) {
        currentProfile = await claimQualifiedReferral(currentProfile, item);
        claimed += 1;
        setReferrals((prev) =>
          prev.map((row) =>
            row.id === item.id ? { ...row, status: 'rewarded', updatedAtMs: Date.now() } : row
          )
        );
      }
      onProfileUpdated(currentProfile);
      setStatusMessage({
        tone: 'ok',
        text: `Claimed +${claimed * REFERRAL_REWARD_CREDITS} studio credits across ${claimed} verified ${claimed === 1 ? 'referral' : 'referrals'}.`,
      });
    } catch (error) {
      onProfileUpdated(currentProfile);
      setStatusMessage({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Stopped claiming rewards early.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleRedeemPerk = async (perk: StudioPerk) => {
    if (!profile || actionBusy) return;
    setActionBusy(true);
    setStatusMessage(null);
    try {
      const { updatedProfile, redemption } = await redeemStudioPerk(profile, perk);
      onProfileUpdated(updatedProfile);
      setRedemptions((prev) => [redemption, ...prev]);
      setStatusMessage({
        tone: 'ok',
        text: `${perk.title} unlocked for ${perk.creditsCost} credits.`,
      });
    } catch (error) {
      setStatusMessage({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Could not redeem studio pass.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  if (!authReady || profileLoading) {
    return (
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-8 text-sm text-[#71717A]">
          Syncing your Refer &amp; Earn studio account…
        </div>
      </div>
    );
  }

  if (authUser && !authUser.emailVerified) {
    return (
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-6 sm:p-8 space-y-5 max-w-xl">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-[#92400E]">
              <MailCheck className="w-4 h-4" />
              Email Verification Required
            </div>
            <h2 className="text-xl font-bold tracking-tight text-[#18181B]">
              Verify your email to unlock Refer &amp; Earn
            </h2>
            <p className="text-xs text-[#52525B] leading-relaxed">
              We sent a verification link to <strong className="text-[#18181B]">{authUser.email}</strong>.
              Open the email and click the link to generate your referral code and claim any welcome bonus credits.
            </p>
            {verifyNotice && (
              <p className="text-xs font-medium text-[#1E3A8A] bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg px-3 py-2">
                {verifyNotice}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={verifyBusy}
              onClick={() => void onCheckVerified()}
              className="px-4 min-h-[44px] py-2 text-xs font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              I&apos;ve Verified — Continue
            </button>
            <button
              type="button"
              disabled={verifyBusy}
              onClick={() => void onResendVerification()}
              className="px-4 min-h-[44px] py-2 text-xs font-medium border border-[#E4E4E7] text-[#18181B] hover:bg-[#FAFAFA] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              Resend Email
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="px-4 min-h-[44px] py-2 text-xs font-medium text-[#991B1B] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
            >
              Log Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (authUser && !profile) {
    return (
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-6 sm:p-8 space-y-4 max-w-xl">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#18181B]">
              Could not initialize your studio profile
            </h2>
            <p className="text-xs text-[#52525B]">
              {profileError || 'Please verify your internet connection or try syncing again.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void onRetryProfile()}
              className="px-4 min-h-[44px] py-2 text-xs font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
            >
              Retry Sync
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="px-4 min-h-[44px] py-2 text-xs font-medium border border-[#E4E4E7] text-[#52525B] hover:text-[#18181B] rounded-lg transition-colors cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!authUser || !profile) {
    return (
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-6 sm:py-12 space-y-8">
        <section className="bg-white border border-[#E4E4E7] rounded-xl p-6 sm:p-10 space-y-6">
          <div className="text-xs font-mono text-[#71717A]">
            Refer &amp; Earn · Studio Credit Rewards
          </div>

          <div className="space-y-3 max-w-2xl">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B]">
              Invite studios and creators. Earn credits on every sign-up.
            </h1>
            <p className="text-base text-[#52525B] leading-relaxed">
              Share your personal Dimension Studio invite link. Your friends start with{' '}
              <span className="font-semibold text-[#18181B] tabular-nums">
                +{WELCOME_BONUS_CREDITS} Welcome Credits
              </span>{' '}
              and you earn{' '}
              <span className="font-semibold text-[#18181B] tabular-nums">
                +{REFERRAL_REWARD_CREDITS} Studio Credits
              </span>{' '}
              for each verified creator who joins. Redeem credits for batch export passes, HTML link slots, and 4K AI packs.
            </p>
          </div>

          {pendingCode && (
            <div className="border border-[#BFDBFE] bg-[#EFF6FF] rounded-lg px-4 py-3 text-xs text-[#1E40AF]">
              Invite code <span className="font-mono font-semibold">{pendingCode}</span> is ready.
              Sign in with Google below to activate your +{WELCOME_BONUS_CREDITS} welcome bonus.
            </div>
          )}

          {statusMessage && (
            <div
              className={`border rounded-lg px-4 py-3 text-xs ${
                statusMessage.tone === 'error'
                  ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                  : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                onOpenAuth(
                  'register',
                  pendingCode
                    ? `Invite code ${pendingCode} is ready — create an account to activate +${WELCOME_BONUS_CREDITS} welcome credits.`
                    : undefined
                )
              }
              className="px-5 min-h-[44px] py-2.5 text-sm font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Create Free Account
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-5 min-h-[44px] py-2.5 text-sm font-medium border border-[#E4E4E7] bg-white text-[#18181B] rounded-lg hover:bg-[#FAFAFA] transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Sign In
            </button>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              step: '01.',
              title: 'Get Your Personal Link',
              body: 'Sign in with Google to generate your unique Dimension Studio referral code and trackable invite URL.',
            },
            {
              step: '02.',
              title: 'Share With Photo Studios',
              body: 'Send your link to photographers, designers, or store owners. They receive +15 welcome credits on first sign-in.',
            },
            {
              step: '03.',
              title: 'Claim & Redeem Credits',
              body: 'Claim +25 credits per verified referral and redeem them anytime for Studio Export, HTML Link, or 4K AI passes.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="bg-white border border-[#E4E4E7] rounded-xl p-6 space-y-2"
            >
              <div className="text-xs font-mono font-semibold text-[#2563EB]">
                {item.step}
              </div>
              <h2 className="text-base font-semibold text-[#18181B]">
                {item.title}
              </h2>
              <p className="text-sm text-[#52525B] leading-relaxed">
                {item.body}
              </p>
            </div>
          ))}
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Account Header Strip */}
      <section className="bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="text-xs font-mono text-[#71717A]">
            Refer &amp; Earn · Studio Rewards Account
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#18181B] truncate">
            {profile.displayName}
          </h1>
          <div className="text-xs text-[#71717A] truncate">
            {profile.email} · Code{' '}
            <span className="font-mono font-semibold text-[#18181B]">
              {profile.referralCode}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={dataLoading}
            onClick={() => void loadLedger(profile.uid)}
            className="px-3.5 min-h-[44px] py-2 text-xs font-medium bg-[#F4F4F5] text-[#18181B] hover:bg-[#E4E4E7] rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="px-3.5 min-h-[44px] py-2 text-xs font-medium border border-[#E4E4E7] text-[#52525B] hover:text-[#18181B] hover:bg-[#FAFAFA] rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </section>

      {statusMessage && (
        <div
          className={`border rounded-xl px-4 py-3 text-xs ${
            statusMessage.tone === 'error'
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* 3-Metric Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-1">
          <div className="text-xs text-[#71717A] flex items-center justify-between">
            <span>Available Balance</span>
            <Gift className="w-4 h-4 text-[#2563EB]" />
          </div>
          <div className="text-3xl font-bold tracking-tight tabular-nums text-[#18181B]">
            {profile.creditsBalance}
            <span className="text-sm font-normal text-[#71717A] ml-1.5">credits</span>
          </div>
        </div>

        <div className="bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-1">
          <div className="text-xs text-[#71717A] flex items-center justify-between">
            <span>Verified Referrals</span>
            <Users className="w-4 h-4 text-[#71717A]" />
          </div>
          <div className="text-3xl font-bold tracking-tight tabular-nums text-[#18181B]">
            {profile.referralCount}
            {qualifiedReferrals.length > 0 && (
              <span className="text-xs font-medium text-[#2563EB] ml-2">
                +{qualifiedReferrals.length} ready to claim
              </span>
            )}
          </div>
        </div>

        <div className="bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-1">
          <div className="text-xs text-[#71717A] flex items-center justify-between">
            <span>Total Earned</span>
            <Sparkles className="w-4 h-4 text-[#71717A]" />
          </div>
          <div className="text-3xl font-bold tracking-tight tabular-nums text-[#18181B]">
            {profile.totalEarnedCredits}
            <span className="text-sm font-normal text-[#71717A] ml-1.5">credits</span>
          </div>
        </div>
      </section>

      {/* Referral Link & Invite Attribution */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#18181B]">
              Your Referral Link
            </h2>
            <p className="text-xs text-[#71717A]">
              Earn +{REFERRAL_REWARD_CREDITS} credits when a friend signs in using your link. They receive +{WELCOME_BONUS_CREDITS} welcome credits.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              readOnly
              aria-label="Personal referral link"
              value={referralUrl}
              className="flex-1 min-h-[44px] px-3 py-2 text-xs font-mono bg-[#FAFAFA] border border-[#E4E4E7] rounded-lg text-[#18181B] select-all"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopy(referralUrl, 'link')}
                className="flex-1 sm:flex-none px-4 min-h-[44px] py-2 text-xs font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedType === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Link
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="px-3.5 min-h-[44px] py-2 text-xs font-medium bg-[#F4F4F5] text-[#18181B] hover:bg-[#E4E4E7] rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>
            </div>
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[#71717A] border-t border-[#F4F4F5]">
            <span>
              Code:{' '}
              <strong className="font-mono text-[#18181B]">
                {profile.referralCode}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => void handleCopy(profile.referralCode, 'code')}
              className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] py-1 cursor-pointer"
            >
              {copiedType === 'code' ? 'Code Copied' : 'Copy Code Only'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#18181B]">
            Welcome Bonus Attribution
          </h2>

          {profile.referredByUid ? (
            <div className="space-y-2 text-xs text-[#52525B]">
              <p>
                Invite code{' '}
                <span className="font-mono font-semibold text-[#18181B]">
                  {profile.referredByCode}
                </span>{' '}
                is linked to your account.
              </p>
              <div className="text-xs font-mono text-[#166534] tabular-nums">
                +{profile.welcomeBonusCredits} Welcome Credits Applied
              </div>
            </div>
          ) : (
            <form onSubmit={handleApplyInviteCode} className="space-y-3">
              <p className="text-xs text-[#71717A]">
                Received a referral code from another creator? Enter it once to claim +{WELCOME_BONUS_CREDITS} welcome credits.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualCode}
                  maxLength={16}
                  placeholder="Enter code (e.g. DS7K4M9P)"
                  onChange={(e) => setManualCode(normalizeReferralCode(e.target.value))}
                  className="flex-1 min-h-[44px] px-3 py-2 text-xs font-mono uppercase bg-[#FAFAFA] border border-[#E4E4E7] rounded-lg text-[#18181B] focus:outline-none focus:border-[#2563EB]"
                />
                <button
                  type="submit"
                  disabled={actionBusy || manualCode.length < 6}
                  className="px-4 min-h-[44px] py-2 text-xs font-medium bg-[#18181B] text-white hover:bg-[#27272A] rounded-lg transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  Apply
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Claimable Banner + Referral Ledger */}
      <section className="bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-[#18181B]">
              Referral Activity
            </h2>
            <p className="text-xs text-[#71717A] tabular-nums">
              {referrals.length} tracked {referrals.length === 1 ? 'invite' : 'invites'} ·{' '}
              {REFERRAL_REWARD_CREDITS} credits per verified referral
            </p>
          </div>

          {qualifiedReferrals.length > 0 && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void handleClaimAll()}
              className="px-4 min-h-[44px] py-2 text-xs font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Claim +{qualifiedReferrals.length * REFERRAL_REWARD_CREDITS} Pending Credits
            </button>
          )}
        </div>

        {referrals.length === 0 ? (
          <div className="p-6 sm:p-8 text-xs text-[#71717A]">
            No referrals recorded yet. Share your link above — as soon as someone signs in with your code, they will appear here ready for credit payout.
          </div>
        ) : (
          <div className="divide-y divide-[#E4E4E7]">
            {referrals.map((row) => (
              <div
                key={row.id}
                className="px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-sm font-medium text-[#18181B] truncate">
                    {row.referredName}
                  </div>
                  <div className="text-xs text-[#71717A] font-mono tabular-nums">
                    {row.code} · {formatDateLabel(row.createdAtMs)}
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-xs font-mono font-semibold tabular-nums text-[#18181B]">
                    +{row.rewardCredits} credits
                  </span>

                  {row.status === 'qualified' ? (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleClaimReferral(row)}
                      className="px-3.5 min-h-[40px] py-1.5 text-xs font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Claim Reward
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-[#166534]">
                      Credited
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Redeem Credits Catalog */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-[#18181B]">
            Redeem Studio Credits
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#71717A]">
            Balance: {profile.creditsBalance} credits
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {STUDIO_REWARD_PERKS.map((perk) => {
            const canAfford = profile.creditsBalance >= perk.creditsCost;
            const unlockedCount = unlockedCountsByPerk[perk.id] || 0;
            return (
              <div
                key={perk.id}
                className="bg-white border border-[#E4E4E7] rounded-xl p-5 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-[#2563EB] tabular-nums">
                      {perk.creditsCost} Credits
                    </span>
                    {unlockedCount > 0 && (
                      <span className="text-xs font-mono text-[#166534] tabular-nums">
                        Unlocked ×{unlockedCount}
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-semibold text-[#18181B]">
                    {perk.title}
                  </h3>
                  <p className="text-xs text-[#52525B] leading-relaxed">
                    {perk.description}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!canAfford || actionBusy}
                  onClick={() => void handleRedeemPerk(perk)}
                  className={`w-full min-h-[44px] py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    canAfford
                      ? 'bg-[#18181B] text-white hover:bg-[#27272A]'
                      : 'bg-[#F4F4F5] text-[#A1A1AA] cursor-not-allowed'
                  }`}
                >
                  {canAfford
                    ? `Redeem for ${perk.creditsCost} Credits`
                    : `Need ${perk.creditsCost - profile.creditsBalance} More Credits`}
                </button>
              </div>
            );
          })}
        </div>

        {redemptions.length > 0 && (
          <div className="bg-white border border-[#E4E4E7] rounded-xl divide-y divide-[#E4E4E7]">
            <div className="px-5 py-3 text-xs font-medium text-[#71717A]">
              Unlocked Studio Passes ({redemptions.length})
            </div>
            {redemptions.map((item) => (
              <div
                key={item.id}
                className="px-5 py-3 flex items-center justify-between gap-4 text-xs"
              >
                <span className="font-medium text-[#18181B]">{item.perkTitle}</span>
                <span className="font-mono text-[#71717A] tabular-nums">
                  -{item.creditsSpent} credits · {formatDateLabel(item.createdAtMs)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
