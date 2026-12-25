/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, User } from 'firebase/auth';
import {
  ChevronDown,
  CreditCard,
  Gift,
  IdCard,
  Info,
  LogOut,
  MailCheck,
  SlidersHorizontal,
  Upload,
  UserCircle2,
} from 'lucide-react';
import {
  DEFAULT_DIMENSION_TARGETS,
  DimensionTarget,
  SAMPLE_SOURCE_IMAGES,
  SourceImageItem,
  StudioToolMode,
  StudioUserProfile,
  WorkspaceTab,
} from './types/studio';
import {
  AccountEntitlementStatus,
  PLAN_ENTITLEMENTS,
} from './types/pricing';
import { auth } from './firebase';
import {
  captureReferralCodeFromUrl,
  ensureUserProfile,
} from './services/referralService';
import { computeRatioLabel, loadImageElement } from './utils/imageResizer';
import { convertHeicFileIfNeeded } from './utils/studioTools';
import { ResizerWorkspace } from './components/ResizerWorkspace';
import { StudioLabView } from './components/StudioLabView';
import { GeminiGeneratorView } from './components/GeminiGeneratorView';
import { FrameMasterGame } from './components/FrameMasterGame';
import { AboutView } from './components/AboutView';
import { ReferEarnView } from './components/ReferEarnView';
import { PricingView } from './components/PricingView';
import { AuthModal, AuthModalMode } from './components/AuthModal';
import { FirestoreErrorBoundary } from './components/FirestoreErrorBoundary';
import { SeoLandingPage } from './components/SeoLandingPage';
import { SeoToolsDirectory } from './components/SeoToolsDirectory';
import {
  getSeoPageByPath,
  HOMEPAGE_SEO,
  SEO_PAGE_MAP,
  SEO_PAGES,
  type SeoTargetTab,
  type SeoTargetTool,
} from './data/seoPages';
import {
  applySeoForHomepage,
  applySeoForLandingPage,
} from './utils/seoHead';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('resizer');
  const [studioTool, setStudioTool] = useState<StudioToolMode>('kit');
  const [activeSeoSlug, setActiveSeoSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return getSeoPageByPath(window.location.pathname)?.slug ?? null;
  });
  const [sources, setSources] = useState<SourceImageItem[]>([]);
  const [activeSourceId, setActiveSourceId] = useState<string>('');
  const [targets, setTargets] = useState<DimensionTarget[]>(DEFAULT_DIMENSION_TARGETS);

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<StudioUserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [pendingCode, setPendingCode] = useState<string>('');
  const [inviteDismissed, setInviteDismissed] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');
  const [authModalReason, setAuthModalReason] = useState<string | undefined>(undefined);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);

  const [entitlements, setEntitlements] = useState<AccountEntitlementStatus>(() => ({
    planId: 'free',
    planName: PLAN_ENTITLEMENTS.free.name,
    billingCycle: 'none',
    expiresAt: null,
    hostedLinksLimit: PLAN_ENTITLEMENTS.free.hostedLinksPerMonth,
    hostedLinksUsed: 0,
    hostedLinksRemaining: PLAN_ENTITLEMENTS.free.hostedLinksPerMonth,
    monthKey: `${new Date().getUTCFullYear()}-${String(new Date().getUTCMonth() + 1).padStart(2, '0')}`,
    entitlements: PLAN_ENTITLEMENTS.free,
    authenticated: false,
  }));

  const globalFileInputRef = useRef<HTMLInputElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const uploadedUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const captured = captureReferralCodeFromUrl();
    if (captured) {
      setPendingCode(captured);
    }
    const params = new URLSearchParams(window.location.search);
    const paymentState = params.get('payment');
    const paystackRef = params.get('reference') || params.get('trxref') || '';
    if (
      paymentState === 'success' ||
      paymentState === 'cancelled' ||
      params.get('provider') === 'paystack' ||
      paystackRef.startsWith('ps_')
    ) {
      setActiveTab('pricing');
      return;
    }

    const tabParam = params.get('tab');
    const toolParam = params.get('tool');
    const validTools: StudioToolMode[] = [
      'kit',
      'editor3d',
      'cartoon',
      'alphabet',
      'passport',
      'signature',
      'pdf',
      'blur',
      'splitter',
      'favicon',
      'convert',
      'contact',
      'cutout',
    ];
    if (toolParam && validTools.includes(toolParam as StudioToolMode)) {
      setStudioTool(toolParam as StudioToolMode);
      setActiveTab('studio');
    } else if (
      tabParam === 'resizer' ||
      tabParam === 'studio' ||
      tabParam === 'pricing' ||
      tabParam === 'refer' ||
      tabParam === 'about' ||
      tabParam === 'generator'
    ) {
      setActiveTab(tabParam);
    }

    const rawSrc = params.get('src')?.trim() || '';
    if (rawSrc) {
      try {
        const parsed = new URL(rawSrc);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          const safeUrl = parsed.href;
          const fileLabel = decodeURIComponent(
            parsed.pathname.split('/').pop() || 'web-image.jpg'
          ).slice(0, 60);
          loadImageElement(safeUrl)
            .then((img) => {
              const item: SourceImageItem = {
                id: `ext-${Date.now()}`,
                name: fileLabel || 'web-image',
                url: safeUrl,
                width: img.naturalWidth || 1200,
                height: img.naturalHeight || 800,
                origin: 'upload',
                focalPoint: { x: 0.5, y: 0.5 },
              };
              setSources((prev) => [item, ...prev]);
              setActiveSourceId(item.id);
            })
            .catch(() => {
              // Ignore unreachable cross-origin image safely
            });
        }
      } catch {
        // Ignore malformed src URL
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromLocation = () => {
      const page = getSeoPageByPath(window.location.pathname);
      if (page) {
        setActiveSeoSlug(page.slug);
        applySeoForLandingPage(page);
      } else {
        setActiveSeoSlug(null);
        applySeoForHomepage();
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, []);

  useEffect(() => {
    const page = activeSeoSlug ? SEO_PAGE_MAP[activeSeoSlug] : null;
    if (page) {
      applySeoForLandingPage(page);
    } else if (activeTab === 'resizer') {
      applySeoForHomepage();
    }
  }, [activeSeoSlug, activeTab]);

  const handleSelectTab = useCallback((next: WorkspaceTab) => {
    setActiveSeoSlug(null);
    setActiveTab(next);
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      const nextUrl = next === 'resizer' ? '/' : `/?tab=${next}`;
      window.history.pushState({}, '', nextUrl);
    }
    if (next === 'resizer') {
      applySeoForHomepage();
    }
  }, []);

  const handleNavigatePath = useCallback((path: string) => {
    const clean = path.replace(/\/+$/, '') || '/';
    const page = getSeoPageByPath(clean);
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', clean);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (page) {
      setActiveSeoSlug(page.slug);
      applySeoForLandingPage(page);
    } else {
      setActiveSeoSlug(null);
      setActiveTab('resizer');
      applySeoForHomepage();
    }
  }, []);

  const handleLaunchToolFromSeo = useCallback(
    (tab: SeoTargetTab, tool?: SeoTargetTool) => {
      setActiveSeoSlug(null);
      if (tool) {
        setStudioTool(tool);
      }
      setActiveTab(tab);
      if (typeof window !== 'undefined') {
        const nextUrl =
          tab === 'studio' && tool ? `/?tab=studio&tool=${tool}` : '/';
        window.history.pushState({}, '', nextUrl);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      applySeoForHomepage();
    },
    []
  );

  const loadUserProfile = useCallback(
    async (user: User, displayNameOverride?: string) => {
      if (!user.emailVerified) {
        setProfile(null);
        setProfileError(null);
        setProfileLoading(false);
        return;
      }

      setProfileLoading(true);
      setProfileError(null);
      try {
        const currentPending = captureReferralCodeFromUrl();
        const ensured = await ensureUserProfile(user, currentPending, displayNameOverride);
        setProfile(ensured);
        setPendingCode('');
      } catch (error) {
        let msg = 'Could not load your referral profile.';
        if (error instanceof Error) {
          try {
            const parsed = JSON.parse(error.message) as { error?: string };
            msg = parsed?.error || error.message;
          } catch {
            msg = error.message;
          }
        }
        setProfileError(msg);
      } finally {
        setProfileLoading(false);
      }
    },
    []
  );

  const refreshEntitlements = useCallback(async (userOverride?: User | null) => {
    const targetUser = userOverride !== undefined ? userOverride : auth.currentUser;
    try {
      const headers: Record<string, string> = {};
      if (targetUser) {
        try {
          const token = await targetUser.getIdToken();
          headers.Authorization = `Bearer ${token}`;
        } catch {
          // Proceed unauthenticated (server enforces free tier)
        }
      }
      const res = await fetch('/api/account/entitlements', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as AccountEntitlementStatus;
      if (data && data.entitlements) {
        setEntitlements(data);
      }
    } catch {
      // Keep fail-closed current entitlement state
    }
  }, []);

  const handleUsageUpdated = useCallback(
    (usage: {
      hostedLinksUsed: number;
      hostedLinksLimit: number;
      hostedLinksRemaining: number;
      planName?: string;
    }) => {
      setEntitlements((prev) => ({
        ...prev,
        planName: usage.planName || prev.planName,
        hostedLinksUsed: usage.hostedLinksUsed,
        hostedLinksLimit: usage.hostedLinksLimit,
        hostedLinksRemaining: usage.hostedLinksRemaining,
      }));
    },
    []
  );

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setAuthUser(user);
      setAuthReady(true);

      void refreshEntitlements(user);

      if (!user) {
        setProfile(null);
        setProfileError(null);
        setProfileLoading(false);
        setAccountMenuOpen(false);
        setVerifyNotice(null);
        return;
      }

      await loadUserProfile(user);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadUserProfile, refreshEntitlements]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [accountMenuOpen]);

  const openAuthModal = useCallback((mode: AuthModalMode = 'login', reason?: string) => {
    setAuthModalMode(mode);
    setAuthModalReason(reason);
    setAuthModalOpen(true);
    setAccountMenuOpen(false);
  }, []);

  const handleAuthenticated = useCallback(
    (user: User, displayNameOverride?: string) => {
      setAuthUser(user);
      setAuthReady(true);
      void loadUserProfile(user, displayNameOverride);
    },
    [loadUserProfile]
  );

  const handleRetryProfile = useCallback(async () => {
    if (authUser) {
      await loadUserProfile(authUser);
    }
  }, [authUser, loadUserProfile]);

  const handleResendVerification = useCallback(async () => {
    if (!auth.currentUser) return;
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setVerifyNotice('Verification email sent. Check your inbox and spam folder.');
    } catch {
      setVerifyNotice('Please wait a minute before requesting another verification email.');
    } finally {
      setVerifyBusy(false);
    }
  }, []);

  const handleCheckVerified = useCallback(async () => {
    if (!auth.currentUser) return;
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const refreshed = auth.currentUser;
      setAuthUser(refreshed);
      if (refreshed.emailVerified) {
        await loadUserProfile(refreshed);
      } else {
        setVerifyNotice('Still waiting for email verification. Click the link in your inbox first.');
      }
    } catch {
      setVerifyNotice('Could not refresh verification status. Please try again.');
    } finally {
      setVerifyBusy(false);
    }
  }, [loadUserProfile]);

  const handleSignOut = useCallback(async () => {
    setAccountMenuOpen(false);
    await signOut(auth);
  }, []);

  // Initialize curated studio sample images with real natural dimensions
  useEffect(() => {
    let mounted = true;

    const loadSamples = async () => {
      const loaded: SourceImageItem[] = [];
      for (const sample of SAMPLE_SOURCE_IMAGES) {
        try {
          const img = await loadImageElement(sample.url);
          loaded.push({
            id: sample.id,
            name: sample.name,
            url: sample.url,
            width: img.naturalWidth || 1200,
            height: img.naturalHeight || 800,
            origin: 'sample',
            focalPoint: { x: 0.5, y: 0.5 },
          });
        } catch {
          // Skip unavailable sample safely
        }
      }

      if (mounted && loaded.length > 0) {
        setSources(loaded);
        setActiveSourceId(loaded[0].id);
      }
    };

    loadSamples();

    return () => {
      mounted = false;
      uploadedUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const handleUploadFiles = useCallback(async (fileList: FileList | File[]) => {
    const rawFiles = Array.from(fileList);
    if (rawFiles.length === 0) return;

    const newItems: SourceImageItem[] = [];
    for (const rawFile of rawFiles) {
      const file = await convertHeicFileIfNeeded(rawFile);
      if (!file.type.startsWith('image/')) continue;
      const url = URL.createObjectURL(file);
      uploadedUrlsRef.current.push(url);
      try {
        const img = await loadImageElement(url);
        newItems.push({
          id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          url,
          width: img.naturalWidth || 1000,
          height: img.naturalHeight || 1000,
          origin: 'upload',
          focalPoint: { x: 0.5, y: 0.5 },
        });
      } catch {
        URL.revokeObjectURL(url);
      }
    }

    if (newItems.length > 0) {
      setSources((prev) => [...newItems, ...prev]);
      setActiveSourceId(newItems[0].id);
      setActiveTab('resizer');
    }
  }, []);

  const handleSendGeneratedToResizer = useCallback(
    async (imageUrl: string, suggestedName: string) => {
      try {
        let stableUrl = imageUrl;
        if (imageUrl.startsWith('blob:')) {
          const resp = await fetch(imageUrl);
          const blob = await resp.blob();
          stableUrl = URL.createObjectURL(blob);
          uploadedUrlsRef.current.push(stableUrl);
        }
        const img = await loadImageElement(stableUrl);
        const item: SourceImageItem = {
          id: `gen-${Date.now()}`,
          name: suggestedName,
          url: stableUrl,
          width: img.naturalWidth || 1024,
          height: img.naturalHeight || 1024,
          origin: 'generated',
          focalPoint: { x: 0.5, y: 0.5 },
        };
        setSources((prev) => [item, ...prev]);
        setActiveSourceId(item.id);
        setActiveTab('resizer');
      } catch {
        // Handled cleanly
      }
    },
    []
  );

  const handleAddSourceToStudio = useCallback(
    async (imageUrl: string, suggestedName: string) => {
      try {
        let stableUrl = imageUrl;
        if (imageUrl.startsWith('blob:')) {
          const resp = await fetch(imageUrl);
          const blob = await resp.blob();
          stableUrl = URL.createObjectURL(blob);
          uploadedUrlsRef.current.push(stableUrl);
        }
        const img = await loadImageElement(stableUrl);
        const item: SourceImageItem = {
          id: `studio-${Date.now()}`,
          name: suggestedName,
          url: stableUrl,
          width: img.naturalWidth || 1024,
          height: img.naturalHeight || 1024,
          origin: 'generated',
          focalPoint: { x: 0.5, y: 0.5 },
        };
        setSources((prev) => [item, ...prev]);
        setActiveSourceId(item.id);
      } catch {
        // Handled cleanly
      }
    },
    []
  );

  const handleUpdateFocalPoint = useCallback(
    (id: string, focalPoint: { x: number; y: number }) => {
      setSources((prev) =>
        prev.map((s) => (s.id === id ? { ...s, focalPoint } : s))
      );
    },
    []
  );

  const handleRemoveSource = useCallback(
    (id: string) => {
      setSources((prev) => {
        const remaining = prev.filter((s) => s.id !== id);
        if (activeSourceId === id && remaining.length > 0) {
          setActiveSourceId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeSourceId]
  );

  const handleToggleTarget = useCallback((id: string) => {
    setTargets((prev) =>
      prev.map((t) => (t.id === id ? { ...t, enabled: !t.enabled } : t))
    );
  }, []);

  const handleToggleCategory = useCallback(
    (category: DimensionTarget['category'], enable: boolean) => {
      setTargets((prev) =>
        prev.map((t) => (t.category === category ? { ...t, enabled: enable } : t))
      );
    },
    []
  );

  const handleAddCustomTarget = useCallback(
    (width: number, height: number, label: string) => {
      const customTarget: DimensionTarget = {
        id: `custom-${Date.now()}`,
        label,
        category: 'custom',
        width,
        height,
        ratioLabel: computeRatioLabel(width, height),
        enabled: true,
      };
      setTargets((prev) => [...prev, customTarget]);
    },
    []
  );

  const handleDeleteCustomTarget = useCallback((id: string) => {
    setTargets((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#18181B]">
      {/* Global Hidden File Picker */}
      <input
        ref={globalFileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleUploadFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Top Bar Contract: 3 zones on desktop, compact bar on mobile */}
      {activeTab !== 'game' && (
        <header className="md:sticky md:top-0 z-30 bg-white/95 border-b border-[#E4E4E7]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4 md:gap-8">
            {/* Zone 1: Single text element wordmark */}
            <button
              type="button"
              onClick={() => handleSelectTab('resizer')}
              className="font-display text-base sm:text-lg font-bold tracking-tight text-[#18181B] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Dimension Studio
            </button>

            {/* Zone 2: 5 clean single-line navigation links (Desktop) */}
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              <button
                type="button"
                onClick={() => handleSelectTab('resizer')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  !activeSeoSlug && activeTab === 'resizer'
                    ? 'text-[#18181B] border-[#2563EB]'
                    : 'text-[#71717A] border-transparent hover:text-[#18181B]'
                }`}
              >
                Auto Resizer
              </button>
              <button
                type="button"
                onClick={() => handleSelectTab('studio')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  !activeSeoSlug && activeTab === 'studio'
                    ? 'text-[#18181B] border-[#2563EB]'
                    : 'text-[#71717A] border-transparent hover:text-[#18181B]'
                }`}
              >
                Studio Lab
              </button>
              <button
                type="button"
                onClick={() => handleSelectTab('pricing')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  !activeSeoSlug && activeTab === 'pricing'
                    ? 'text-[#18181B] border-[#2563EB]'
                    : 'text-[#71717A] border-transparent hover:text-[#18181B]'
                }`}
              >
                Pricing
              </button>
              <button
                type="button"
                onClick={() => handleSelectTab('refer')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  !activeSeoSlug && activeTab === 'refer'
                    ? 'text-[#18181B] border-[#2563EB]'
                    : 'text-[#71717A] border-transparent hover:text-[#18181B]'
                }`}
              >
                Refer &amp; Earn
              </button>
              <button
                type="button"
                onClick={() => handleSelectTab('about')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  !activeSeoSlug && activeTab === 'about'
                    ? 'text-[#18181B] border-[#2563EB]'
                    : 'text-[#71717A] border-transparent hover:text-[#18181B]'
                }`}
              >
                About
              </button>
            </nav>

            {/* Zone 3: Auth control + primary Upload action */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {authReady && authUser ? (
                <div ref={accountMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((prev) => !prev)}
                    aria-expanded={accountMenuOpen}
                    aria-haspopup="menu"
                    className="px-2.5 sm:px-3 min-h-[40px] text-xs font-medium bg-[#F4F4F5] text-[#18181B] hover:bg-[#E4E4E7] rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <UserCircle2 className="w-4 h-4 text-[#2563EB] shrink-0" />
                    <span className="hidden sm:inline max-w-[110px] truncate">
                      {(profile?.displayName || authUser.displayName || authUser.email?.split('@')[0] || 'Account').split(' ')[0]}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                  </button>

                  {accountMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-64 bg-white border border-[#E4E4E7] rounded-xl shadow-lg py-2 z-40"
                    >
                      <div className="px-4 py-2.5 border-b border-[#F4F4F5]">
                        <div className="text-xs font-semibold text-[#18181B] truncate">
                          {profile?.displayName || authUser.displayName || 'Studio Member'}
                        </div>
                        <div className="text-[11px] text-[#71717A] truncate">
                          {authUser.email}
                        </div>
                        <div className="mt-2 pt-2 border-t border-[#F4F4F5] space-y-1 text-[11px] font-mono tabular-nums">
                          <div className="flex items-center justify-between text-[#18181B]">
                            <span>Plan: {entitlements.planName}</span>
                            <span className="text-[#52525B]">
                              {entitlements.hostedLinksUsed}/{entitlements.hostedLinksLimit} links
                            </span>
                          </div>
                          {profile && (
                            <div className="text-[#2563EB]">
                              {profile.creditsBalance} credits available
                            </div>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          handleSelectTab('refer');
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs text-[#3F3F46] hover:bg-[#FAFAFA] hover:text-[#18181B] inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Gift className="w-3.5 h-3.5 text-[#71717A]" />
                        Refer &amp; Earn Account
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          handleSelectTab('pricing');
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs text-[#3F3F46] hover:bg-[#FAFAFA] hover:text-[#18181B] inline-flex items-center gap-2 cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5 text-[#71717A]" />
                        Plans &amp; Credit Packs
                      </button>
                      <div className="my-1 border-t border-[#F4F4F5]" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleSignOut()}
                        className="w-full px-4 py-2.5 text-left text-xs text-[#991B1B] hover:bg-[#FEF2F2] inline-flex items-center gap-2 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Log Out
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="px-3 sm:px-3.5 min-h-[40px] text-xs font-medium border border-[#E4E4E7] bg-white text-[#18181B] hover:bg-[#F4F4F5] rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserCircle2 className="w-4 h-4 text-[#52525B] shrink-0" />
                  <span>Sign In</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => globalFileInputRef.current?.click()}
                className="px-3 sm:px-4 min-h-[40px] py-2 text-xs font-medium bg-[#18181B] text-white rounded-lg hover:bg-[#27272A] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="lg:hidden">Upload</span>
                <span className="hidden lg:inline">Upload Image</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Email Verification Notice for new email/password accounts */}
      {activeTab !== 'game' && authUser && !authUser.emailVerified && (
        <div className="bg-[#FFFBEB] border-b border-[#FDE68A]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#92400E]">
            <span className="inline-flex items-center gap-2">
              <MailCheck className="w-4 h-4 shrink-0" />
              <span>
                Please verify <strong>{authUser.email}</strong> to activate referral credits and sync your profile.
                {verifyNotice ? ` ${verifyNotice}` : ''}
              </span>
            </span>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleCheckVerified()}
                className="font-semibold underline underline-offset-2 hover:text-[#78350F] cursor-pointer disabled:opacity-50"
              >
                I&apos;ve Verified
              </button>
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleResendVerification()}
                className="font-medium hover:text-[#78350F] cursor-pointer disabled:opacity-50"
              >
                Resend Email
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Referral Invite Banner when arriving via ?ref=CODE */}
      {activeTab !== 'game' && activeTab !== 'refer' && pendingCode && !authUser && !inviteDismissed && (
        <div className="bg-[#EFF6FF] border-b border-[#BFDBFE]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#1E40AF]">
            <span>
              Invite code <strong className="font-mono">{pendingCode}</strong> applied — create an account or sign in to activate +15 welcome credits.
            </span>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => openAuthModal('register', `Invite code ${pendingCode} is ready — create an account to claim +15 welcome credits.`)}
                className="font-semibold underline underline-offset-2 hover:text-[#1D4ED8] cursor-pointer"
              >
                Claim Invite
              </button>
              <button
                type="button"
                onClick={() => setInviteDismissed(true)}
                className="text-[#64748B] hover:text-[#18181B] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1">
        {activeSeoSlug && SEO_PAGE_MAP[activeSeoSlug] ? (
          <SeoLandingPage
            page={SEO_PAGE_MAP[activeSeoSlug]}
            onLaunchTool={handleLaunchToolFromSeo}
            onNavigatePath={handleNavigatePath}
          />
        ) : (
          <>
            {activeTab === 'resizer' && (
              <>
                <section className="max-w-[1440px] mx-auto px-4 sm:px-6 pt-5 pb-2 space-y-2">
                  <h1 className="text-xl sm:text-2xl lg:text-[26px] font-bold tracking-tight text-[#18181B]">
                    {HOMEPAGE_SEO.h1}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#52525B] max-w-4xl leading-relaxed">
                    {HOMEPAGE_SEO.intro}
                  </p>
                </section>
                <ResizerWorkspace
                  sources={sources}
                  activeSourceId={activeSourceId}
                  onSelectSource={setActiveSourceId}
                  onUploadFiles={handleUploadFiles}
                  onUpdateFocalPoint={handleUpdateFocalPoint}
                  onRemoveSource={handleRemoveSource}
                  targets={targets}
                  onToggleTarget={handleToggleTarget}
                  onToggleCategory={handleToggleCategory}
                  onAddCustomTarget={handleAddCustomTarget}
                  onDeleteCustomTarget={handleDeleteCustomTarget}
                  onNavigateGenerator={() => handleSelectTab('generator')}
                  authUser={authUser}
                  entitlements={entitlements}
                  onUsageUpdated={handleUsageUpdated}
                  onNavigatePricing={() => handleSelectTab('pricing')}
                />
                <SeoToolsDirectory onNavigatePath={handleNavigatePath} />
              </>
            )}

            {activeTab === 'studio' && (
              <StudioLabView
                sources={sources}
                activeSourceId={activeSourceId}
                onSelectSource={setActiveSourceId}
                onUploadFiles={handleUploadFiles}
                onSendToResizer={handleSendGeneratedToResizer}
                onAddSourceToStudio={handleAddSourceToStudio}
                initialTool={studioTool}
                onToolChange={(next) => {
                  setStudioTool(next);
                  const url = new URL(window.location.href);
                  url.searchParams.set('tab', 'studio');
                  url.searchParams.set('tool', next);
                  window.history.replaceState({}, '', url.toString());
                }}
              />
            )}

            {activeTab === 'generator' && (
              <GeminiGeneratorView onSendToResizer={handleSendGeneratedToResizer} />
            )}

            {activeTab === 'pricing' && (
              <PricingView
                authUser={authUser}
                userUid={authUser?.uid}
                userEmail={authUser?.email || undefined}
                entitlements={entitlements}
                onRefreshEntitlements={() => void refreshEntitlements(authUser)}
                onNavigate={handleSelectTab}
                onOpenAuth={openAuthModal}
                onSignOut={handleSignOut}
              />
            )}

            {activeTab === 'refer' && (
              <FirestoreErrorBoundary>
                <ReferEarnView
                  authReady={authReady}
                  authUser={authUser}
                  profile={profile}
                  profileLoading={profileLoading}
                  profileError={profileError}
                  pendingCode={pendingCode}
                  verifyBusy={verifyBusy}
                  verifyNotice={verifyNotice}
                  onOpenAuth={openAuthModal}
                  onSignOut={handleSignOut}
                  onResendVerification={handleResendVerification}
                  onCheckVerified={handleCheckVerified}
                  onRetryProfile={handleRetryProfile}
                  onProfileUpdated={setProfile}
                />
              </FirestoreErrorBoundary>
            )}

            {activeTab === 'game' && (
              <FrameMasterGame onExitGame={() => handleSelectTab('resizer')} />
            )}

            {activeTab === 'about' && (
              <AboutView onNavigate={handleSelectTab} />
            )}
          </>
        )}
      </main>

      {(activeSeoSlug || activeTab !== 'game') && (
        <footer className="bg-white border-t border-[#E4E4E7] mt-8 pb-20 md:pb-6">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-5 text-xs text-[#71717A]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="max-w-xl">
                <span className="font-semibold text-[#18181B]">Dimension Studio</span>
                <span aria-hidden="true" className="mx-2">·</span>
                <span>
                  Automatic multi-dimension image resizing, 300 DPI passport &amp; print sheets, HTML link export, and studio referral rewards.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 sm:gap-5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSelectTab('resizer')}
                  className="hover:text-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Auto Resizer
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('studio')}
                  className="hover:text-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Studio Lab
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('pricing')}
                  className="hover:text-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Pricing
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('generator')}
                  className="hover:text-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
                >
                  AI Generator (Soon)
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('refer')}
                  className="hover:text-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Refer &amp; Earn
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('game')}
                  className="hover:text-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Frame Master
                </button>
                <a
                  href="/api/extension/download"
                  download="dimension-studio-extension.zip"
                  className="hover:text-[#18181B] transition-colors whitespace-nowrap"
                >
                  Browser Extension
                </a>
                <button
                  type="button"
                  onClick={() => handleSelectTab('about')}
                  className="font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap cursor-pointer"
                >
                  What We Offer
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-[#F4F4F5] flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px]">
              <span className="font-semibold text-[#52525B]">Tool Guides:</span>
              {SEO_PAGES.map((seoPage) => (
                <a
                  key={seoPage.slug}
                  href={seoPage.path}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    handleNavigatePath(seoPage.path);
                  }}
                  className="hover:text-[#2563EB] transition-colors whitespace-nowrap"
                >
                  {seoPage.shortName}
                </a>
              ))}
            </div>
          </div>
        </footer>
      )}

      {/* Mobile Bottom Thumb-Zone Tab Bar (<= 15% viewport height) */}
      {(activeSeoSlug || activeTab !== 'game') && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-[#E4E4E7] grid grid-cols-5 items-center"
        >
          {[
            { id: 'resizer' as WorkspaceTab, label: 'Resizer', Icon: SlidersHorizontal },
            { id: 'studio' as WorkspaceTab, label: 'Studio', Icon: IdCard },
            { id: 'pricing' as WorkspaceTab, label: 'Pricing', Icon: CreditCard },
            { id: 'refer' as WorkspaceTab, label: 'Earn', Icon: Gift },
            { id: 'about' as WorkspaceTab, label: 'About', Icon: Info },
          ].map(({ id, label, Icon }) => {
            const isActive = !activeSeoSlug && activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectTab(id)}
                className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isActive ? 'text-[#2563EB]' : 'text-[#71717A]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight">{label}</span>
              </button>
            );
          })}
        </nav>
      )}
      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        reasonMessage={authModalReason}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
