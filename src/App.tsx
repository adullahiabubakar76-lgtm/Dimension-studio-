/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  CreditCard,
  Gift,
  IdCard,
  Info,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_DIMENSION_TARGETS,
  DimensionTarget,
  SAMPLE_SOURCE_IMAGES,
  SourceImageItem,
  StudioUserProfile,
  WorkspaceTab,
} from './types/studio';
import { auth, googleProvider } from './firebase';
import {
  captureReferralCodeFromUrl,
  ensureUserProfile,
} from './services/referralService';
import { computeRatioLabel, loadImageElement } from './utils/imageResizer';
import { ResizerWorkspace } from './components/ResizerWorkspace';
import { StudioLabView } from './components/StudioLabView';
import { GeminiGeneratorView } from './components/GeminiGeneratorView';
import { FrameMasterGame } from './components/FrameMasterGame';
import { AboutView } from './components/AboutView';
import { ReferEarnView } from './components/ReferEarnView';
import { PricingView } from './components/PricingView';
import { FirestoreErrorBoundary } from './components/FirestoreErrorBoundary';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('resizer');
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

  const globalFileInputRef = useRef<HTMLInputElement>(null);
  const uploadedUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const captured = captureReferralCodeFromUrl();
    if (captured) {
      setPendingCode(captured);
    }
    const params = new URLSearchParams(window.location.search);
    const paymentState = params.get('payment');
    if (paymentState === 'success' || paymentState === 'cancelled') {
      setActiveTab('pricing');
    }
  }, []);

  const loadUserProfile = useCallback(async (user: User) => {
    setProfileLoading(true);
    setProfileError(null);
    try {
      const currentPending = captureReferralCodeFromUrl();
      const ensured = await ensureUserProfile(user, currentPending);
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
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setAuthUser(user);
      setAuthReady(true);

      if (!user) {
        setProfile(null);
        setProfileError(null);
        setProfileLoading(false);
        return;
      }

      await loadUserProfile(user);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadUserProfile]);

  const handleRetryProfile = useCallback(async () => {
    if (authUser) {
      await loadUserProfile(authUser);
    }
  }, [authUser, loadUserProfile]);

  const handleSignIn = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const handleSignOut = useCallback(async () => {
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
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    const newItems: SourceImageItem[] = [];
    for (const file of files) {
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
        const img = await loadImageElement(imageUrl);
        const item: SourceImageItem = {
          id: `gen-${Date.now()}`,
          name: suggestedName,
          url: imageUrl,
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
        accept="image/*"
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
              onClick={() => setActiveTab('resizer')}
              className="font-display text-base sm:text-lg font-bold tracking-tight text-[#18181B] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Dimension Studio
            </button>

            {/* Zone 2: 5 clean single-line navigation links (Desktop) */}
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              <button
                type="button"
                onClick={() => setActiveTab('resizer')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeTab === 'resizer'
                    ? 'text-[#18181B] border-[#2563EB]'
                    : 'text-[#71717A] border-transparent hover:text-[#18181B]'
                }`}
              >
                Auto Resizer
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('studio')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeTab === 'studio'
                    ? 'text-[#18181B] border-[#2563EB]'
                    : 'text-[#71717A] border-transparent hover:text-[#18181B]'
                }`}
              >
                Studio Lab
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('pricing')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeTab === 'pricing'
                    ? 'text-[#18181B] border-[#2563EB]'
                    : 'text-[#71717A] border-transparent hover:text-[#18181B]'
                }`}
              >
                Pricing
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('refer')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeTab === 'refer'
                    ? 'text-[#18181B] border-[#2563EB]'
                    : 'text-[#71717A] border-transparent hover:text-[#18181B]'
                }`}
              >
                Refer &amp; Earn
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('about')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeTab === 'about'
                    ? 'text-[#18181B] border-[#2563EB]'
                    : 'text-[#71717A] border-transparent hover:text-[#18181B]'
                }`}
              >
                About
              </button>
            </nav>

            {/* Zone 3: 1 primary action */}
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => globalFileInputRef.current?.click()}
                className="px-3.5 sm:px-4 min-h-[40px] py-2 text-xs font-medium bg-[#18181B] text-white rounded-lg hover:bg-[#27272A] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="sm:hidden">Upload</span>
                <span className="hidden sm:inline">Upload Image</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Referral Invite Banner when arriving via ?ref=CODE */}
      {activeTab !== 'game' && activeTab !== 'refer' && pendingCode && !authUser && !inviteDismissed && (
        <div className="bg-[#EFF6FF] border-b border-[#BFDBFE]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#1E40AF]">
            <span>
              Invite code <strong className="font-mono">{pendingCode}</strong> applied — sign in with Google to activate +15 welcome credits.
            </span>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('refer')}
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
        {activeTab === 'resizer' && (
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
            onNavigateGenerator={() => setActiveTab('generator')}
          />
        )}

        {activeTab === 'studio' && (
          <StudioLabView
            sources={sources}
            activeSourceId={activeSourceId}
            onSelectSource={setActiveSourceId}
            onUploadFiles={handleUploadFiles}
            onSendToResizer={handleSendGeneratedToResizer}
          />
        )}

        {activeTab === 'generator' && (
          <GeminiGeneratorView onSendToResizer={handleSendGeneratedToResizer} />
        )}

        {activeTab === 'pricing' && (
          <PricingView
            userUid={authUser?.uid}
            onNavigate={setActiveTab}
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
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onRetryProfile={handleRetryProfile}
              onProfileUpdated={setProfile}
            />
          </FirestoreErrorBoundary>
        )}

        {activeTab === 'game' && (
          <FrameMasterGame onExitGame={() => setActiveTab('resizer')} />
        )}

        {activeTab === 'about' && (
          <AboutView onNavigate={setActiveTab} />
        )}
      </main>

      {activeTab !== 'game' && (
        <footer className="bg-white border-t border-[#E4E4E7] mt-8 pb-20 md:pb-6">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#71717A]">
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
                onClick={() => setActiveTab('resizer')}
                className="hover:text-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
              >
                Auto Resizer
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('studio')}
                className="hover:text-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
              >
                Studio Lab
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('pricing')}
                className="hover:text-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
              >
                Pricing
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('generator')}
                className="hover:text-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
              >
                AI Generator (Soon)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('refer')}
                className="hover:text-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
              >
                Refer &amp; Earn
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('game')}
                className="hover:text-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
              >
                Frame Master
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('about')}
                className="font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap cursor-pointer"
              >
                What We Offer
              </button>
            </div>
          </div>
        </footer>
      )}

      {/* Mobile Bottom Thumb-Zone Tab Bar (<= 15% viewport height) */}
      {activeTab !== 'game' && (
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
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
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
    </div>
  );
}
