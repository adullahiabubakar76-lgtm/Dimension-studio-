import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  User,
} from 'firebase/auth';
import { LogIn, Mail, UserPlus, X } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { captureReferralCodeFromUrl, normalizeReferralCode } from '../services/referralService';

export type AuthModalMode = 'login' | 'register' | 'reset';

interface AuthModalProps {
  open: boolean;
  initialMode?: AuthModalMode;
  reasonMessage?: string;
  onClose: () => void;
  onAuthenticated: (user: User, displayNameOverride?: string) => void;
}

function getFriendlyAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your details and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 6 characters).';
    case 'auth/too-many-requests':
      return 'Too many attempts right now. Please wait a moment before trying again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in window was closed before completing.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups or sign in with email.';
    case 'auth/network-request-failed':
      return 'Network error while reaching authentication. Check your connection and retry.';
    case 'auth/operation-not-allowed':
      return 'Email & password sign-in is not turned on in your Firebase Console yet. Enable Email/Password under Authentication → Sign-in method, or use Continue with Google now.';
    default:
      return err instanceof Error && err.message
        ? err.message.replace(/^Firebase:\s*/i, '').slice(0, 180)
        : 'Authentication could not be completed. Please try again.';
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'login',
  reasonMessage,
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setErrorMsg(null);
    setNoticeMsg(null);
    setPassword('');
    setConfirmPassword('');
    const pending = captureReferralCodeFromUrl();
    if (pending) {
      setInviteCode(pending);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleGoogleAuth = async () => {
    setGoogleBusy(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      onAuthenticated(cred.user);
      onClose();
    } catch (err) {
      setErrorMsg(getFriendlyAuthError(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNoticeMsg(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (mode === 'reset') {
      setBusy(true);
      try {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setNoticeMsg('Password reset link sent. Check your inbox and spam folder.');
      } catch (err) {
        setErrorMsg(getFriendlyAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'register') {
      const trimmedName = fullName.trim().slice(0, 80);
      if (trimmedName.length < 2) {
        setErrorMsg('Please enter your name (at least 2 characters).');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }

      const cleanedInvite = normalizeReferralCode(inviteCode);
      if (cleanedInvite.length >= 6) {
        try {
          window.localStorage.setItem('ds_pending_referral_code', cleanedInvite);
        } catch {
          // Storage unavailable
        }
      }

      setBusy(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        try {
          await updateProfile(cred.user, { displayName: trimmedName });
        } catch {
          // Display name update fallback handled in ensureUserProfile
        }
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // User can resend verification from the banner
        }
        onAuthenticated(cred.user, trimmedName);
        onClose();
      } catch (err) {
        setErrorMsg(getFriendlyAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      onAuthenticated(cred.user);
      onClose();
    } catch (err) {
      setErrorMsg(getFriendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="w-full max-w-md bg-white border border-[#E4E4E7] rounded-2xl shadow-xl overflow-hidden max-h-[92vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-[#F4F4F5] flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono text-[#71717A]">Dimension Studio Account</div>
            <h2 id="auth-modal-title" className="text-xl font-bold tracking-tight text-[#18181B]">
              {mode === 'login'
                ? 'Sign in to your studio'
                : mode === 'register'
                ? 'Create your free account'
                : 'Reset your password'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in dialog"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#71717A] hover:text-[#18181B] hover:bg-[#F4F4F5] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5">
          {reasonMessage && (
            <div className="border border-[#BFDBFE] bg-[#EFF6FF] rounded-lg px-3.5 py-2.5 text-xs text-[#1E3A8A] leading-relaxed">
              {reasonMessage}
            </div>
          )}

          {/* Mode Tabs */}
          {mode !== 'reset' && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                  setNoticeMsg(null);
                }}
                className={`min-h-[38px] text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg(null);
                  setNoticeMsg(null);
                }}
                className={`min-h-[38px] text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="border border-[#FECACA] bg-[#FEF2F2] rounded-lg px-3.5 py-2.5 text-xs text-[#991B1B] leading-relaxed">
              {errorMsg}
            </div>
          )}

          {noticeMsg && (
            <div className="border border-[#BBF7D0] bg-[#F0FDF4] rounded-lg px-3.5 py-2.5 text-xs text-[#166534] leading-relaxed">
              {noticeMsg}
            </div>
          )}

          {/* Google Quick Auth */}
          {mode !== 'reset' && (
            <>
              <button
                type="button"
                disabled={googleBusy || busy}
                onClick={() => void handleGoogleAuth()}
                className="w-full min-h-[44px] px-4 py-2.5 text-xs font-medium bg-white border border-[#D4D4D8] text-[#18181B] hover:bg-[#FAFAFA] rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                {googleBusy ? 'Connecting to Google…' : 'Continue with Google'}
              </button>

              <div className="relative flex items-center">
                <div className="flex-1 border-t border-[#E4E4E7]" />
                <span className="px-3 text-[11px] font-mono text-[#A1A1AA]">or with email</span>
                <div className="flex-1 border-t border-[#E4E4E7]" />
              </div>
            </>
          )}

          {/* Email / Password Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div className="space-y-1">
                <label htmlFor="auth-full-name" className="block text-xs font-medium text-[#3F3F46]">
                  Full Name
                </label>
                <input
                  id="auth-full-name"
                  type="text"
                  required
                  maxLength={80}
                  autoComplete="name"
                  placeholder="Alex Rivera"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#FAFAFA] border border-[#E4E4E7] rounded-lg text-[#18181B] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#3F3F46]">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                maxLength={160}
                autoComplete="email"
                placeholder="you@studio.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#FAFAFA] border border-[#E4E4E7] rounded-lg text-[#18181B] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            {mode !== 'reset' && (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="auth-password" className="block text-xs font-medium text-[#3F3F46]">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setErrorMsg(null);
                        setNoticeMsg(null);
                      }}
                      className="text-[11px] font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#FAFAFA] border border-[#E4E4E7] rounded-lg text-[#18181B] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            )}

            {mode === 'register' && (
              <>
                <div className="space-y-1">
                  <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-[#3F3F46]">
                    Confirm Password
                  </label>
                  <input
                    id="auth-confirm-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#FAFAFA] border border-[#E4E4E7] rounded-lg text-[#18181B] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="auth-invite-code" className="block text-xs font-medium text-[#3F3F46]">
                    Referral Code <span className="font-normal text-[#71717A]">(optional · +15 credits)</span>
                  </label>
                  <input
                    id="auth-invite-code"
                    type="text"
                    maxLength={16}
                    placeholder="e.g. DS7K4M9P"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(normalizeReferralCode(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 text-xs font-mono uppercase bg-[#FAFAFA] border border-[#E4E4E7] rounded-lg text-[#18181B] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={busy || googleBusy}
              className="w-full min-h-[44px] px-4 py-2.5 text-sm font-medium bg-[#18181B] text-white hover:bg-[#27272A] rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {mode === 'login' && <LogIn className="w-4 h-4" />}
              {mode === 'register' && <UserPlus className="w-4 h-4" />}
              {mode === 'reset' && <Mail className="w-4 h-4" />}
              {busy
                ? 'Please wait…'
                : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                ? 'Create Account'
                : 'Send Reset Link'}
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                  setNoticeMsg(null);
                }}
                className="w-full min-h-[40px] text-xs font-medium text-[#52525B] hover:text-[#18181B] cursor-pointer"
              >
                ← Back to Sign In
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
