import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Clock, CreditCard, ExternalLink, ShieldCheck } from 'lucide-react';
import { User } from 'firebase/auth';
import {
  ACCEPTED_CRYPTO_CURRENCIES,
  AccountEntitlementStatus,
  BillingCycle,
  CREDIT_PACKS,
  CreditPack,
  PREMIUM_PLANS,
  PremiumPlan,
} from '../types/pricing';
import { WorkspaceTab } from '../types/studio';

import { AuthModalMode } from './AuthModal';

type PaymentProvider = 'paystack' | 'nowpayments';

interface PaymentConfig {
  paystack: {
    configured: boolean;
    currency: 'NGN' | 'USD';
    usdToNgnRate: number;
    fxSource?: 'live' | 'static' | 'fallback';
    fxUpdatedAt?: string;
  };
  nowpayments: {
    configured: boolean;
  };
}

const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  paystack: {
    configured: false,
    currency: 'NGN',
    usdToNgnRate: 1600,
    fxSource: 'live',
  },
  nowpayments: {
    configured: false,
  },
};

const PAYSTACK_METHODS = [
  'Debit & Credit Cards (Visa, Mastercard, Verve)',
  'Bank Transfer',
  'USSD',
  'Mobile Money',
  'Apple Pay',
];

interface PricingViewProps {
  authUser: User | null;
  userUid?: string;
  userEmail?: string;
  entitlements: AccountEntitlementStatus;
  onRefreshEntitlements: () => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenAuth: (mode?: AuthModalMode, reason?: string) => void;
  onSignOut: () => Promise<void>;
}

interface CheckoutFeedback {
  tone: 'pending' | 'ready' | 'error';
  title: string;
  message: string;
  checkoutUrl?: string;
  checkoutLabel?: string;
}

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isSafePaystackUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'paystack.com' || host.endsWith('.paystack.com');
  } catch {
    return false;
  }
}

export const PricingView: React.FC<PricingViewProps> = ({
  authUser,
  userUid,
  userEmail,
  entitlements,
  onRefreshEntitlements,
  onNavigate,
  onOpenAuth,
  onSignOut,
}) => {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [paymentProvider, setPaymentProvider] = useState<PaymentProvider>('paystack');
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>(DEFAULT_PAYMENT_CONFIG);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<CheckoutFeedback | null>(null);

  const formatPaystackAmount = (amountUsd: number): string => {
    if (paymentConfig.paystack.currency === 'NGN') {
      const ngn = Math.round(amountUsd * paymentConfig.paystack.usdToNgnRate);
      return `₦${ngn.toLocaleString('en-NG')}`;
    }
    return `$${amountUsd.toLocaleString('en-US')} USD`;
  };

  useEffect(() => {
    let cancelled = false;
    fetch('/api/payments/config')
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as Partial<PaymentConfig>;
      })
      .then((cfg) => {
        if (cancelled || !cfg) return;
        setPaymentConfig({
          paystack: {
            configured: Boolean(cfg.paystack?.configured),
            currency: cfg.paystack?.currency === 'USD' ? 'USD' : 'NGN',
            usdToNgnRate:
              typeof cfg.paystack?.usdToNgnRate === 'number' &&
              cfg.paystack.usdToNgnRate > 0
                ? cfg.paystack.usdToNgnRate
                : 1600,
            fxSource:
              cfg.paystack?.fxSource === 'live' ||
              cfg.paystack?.fxSource === 'static' ||
              cfg.paystack?.fxSource === 'fallback'
                ? cfg.paystack.fxSource
                : 'live',
            fxUpdatedAt:
              typeof cfg.paystack?.fxUpdatedAt === 'string'
                ? cfg.paystack.fxUpdatedAt
                : undefined,
          },
          nowpayments: {
            configured: Boolean(cfg.nowpayments?.configured),
          },
        });
      })
      .catch(() => {
        // Keep safe defaults
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const paymentState = params.get('payment');
    const providerParam = params.get('provider');
    const orderId = params.get('order')?.trim() || '';
    const paystackRef = (
      params.get('reference') ||
      params.get('trxref') ||
      ''
    ).trim();

    if (paymentState === 'cancelled') {
      setFeedback({
        tone: 'pending',
        title: 'Checkout cancelled',
        message: 'No payment was completed. Select any stage or credit pack below whenever you are ready.',
      });
      return;
    }

    if (
      (providerParam === 'paystack' || paystackRef.startsWith('ps_')) &&
      /^[a-zA-Z0-9_-]{6,128}$/.test(paystackRef)
    ) {
      let cancelled = false;
      setPaymentProvider('paystack');
      setFeedback({
        tone: 'pending',
        title: `Verifying Paystack payment · Ref ${paystackRef}`,
        message: 'Checking transaction confirmation directly with Paystack...',
      });

      fetch(`/api/payments/paystack/verify?reference=${encodeURIComponent(paystackRef)}`)
        .then(async (res) => {
          const body = (await res.json().catch(() => ({}))) as {
            paid?: boolean;
            status?: string;
            error?: string;
            order?: {
              orderId: string;
              itemId: string;
              amountUsd: number;
              status: string;
            } | null;
          };
          return { ok: res.ok, body };
        })
        .then(({ ok, body }) => {
          if (cancelled) return;
          if (!ok) {
            setFeedback({
              tone: 'pending',
              title: `Paystack reference ${paystackRef} received`,
              message:
                body?.error ||
                'Unable to confirm immediately. If you were charged, your plan activates automatically via webhook once verified.',
            });
            return;
          }

          if (body?.paid) {
            onRefreshEntitlements();
            setFeedback({
              tone: 'ready',
              title: `Payment confirmed · Ref ${paystackRef}`,
              message: body.order
                ? `Your ${body.order.itemId} order ($${body.order.amountUsd} USD) is verified and active.`
                : 'Your Paystack payment is verified and your account is updated.',
            });
            return;
          }

          setFeedback({
            tone: 'pending',
            title: `Payment status: ${body?.status || 'pending'} · Ref ${paystackRef}`,
            message:
              'Paystack has not finalized this charge yet. If you completed transfer or USSD, activation happens automatically once confirmed.',
          });
        })
        .catch(() => {
          if (!cancelled) {
            setFeedback({
              tone: 'pending',
              title: `Paystack reference ${paystackRef} received`,
              message: 'Awaiting server confirmation from Paystack.',
            });
          }
        });

      return () => {
        cancelled = true;
      };
    }

    if (paymentState === 'success' && /^[a-zA-Z0-9_-]{6,128}$/.test(orderId)) {
      let cancelled = false;
      setPaymentProvider('nowpayments');
      fetch(`/api/payments/order-status?orderId=${encodeURIComponent(orderId)}`)
        .then(async (res) => {
          if (!res.ok) return null;
          return (await res.json()) as {
            orderId: string;
            itemType: string;
            itemId: string;
            billingCycle: string;
            amountUsd: number;
            status: string;
          };
        })
        .then((order) => {
          if (cancelled) return;
          if (!order) {
            setFeedback({
              tone: 'pending',
              title: `Payment submitted · Order ${orderId}`,
              message:
                'We are awaiting network confirmation from NOWPayments. Your order will activate automatically once confirmed.',
            });
            return;
          }

          const isConfirmed =
            order.status === 'finished' || order.status === 'confirmed';
          if (isConfirmed) {
            onRefreshEntitlements();
          }
          setFeedback({
            tone: isConfirmed ? 'ready' : 'pending',
            title: isConfirmed
              ? `Payment confirmed · Order ${order.orderId}`
              : `Payment status: ${order.status} · Order ${order.orderId}`,
            message: isConfirmed
              ? `Your ${order.itemId} order ($${order.amountUsd} USD) is confirmed and active.`
              : `Waiting for full blockchain confirmation for ${order.itemId} ($${order.amountUsd} USD). Activation happens automatically once confirmed.`,
          });
        })
        .catch(() => {
          if (!cancelled) {
            setFeedback({
              tone: 'pending',
              title: `Order ${orderId} received`,
              message: 'Awaiting payment confirmation from NOWPayments.',
            });
          }
        });
      return () => {
        cancelled = true;
      };
    }
  }, [onRefreshEntitlements]);

  const requestCheckout = async (params: {
    key: string;
    itemType: 'plan' | 'credit_pack';
    itemId: string;
    label: string;
    amountUsd: number;
  }) => {
    setBusyKey(params.key);
    setFeedback(null);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authUser) {
        try {
          const token = await authUser.getIdToken();
          headers.Authorization = `Bearer ${token}`;
        } catch {
          // Proceed cleanly; server verifies token if present
        }
      }

      if (paymentProvider === 'paystack') {
        const response = await fetch('/api/payments/paystack/initialize', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            itemType: params.itemType,
            itemId: params.itemId,
            billingCycle: params.itemType === 'plan' ? billingCycle : 'one_time',
            email: userEmail || '',
          }),
        });

        const data = await response.json();
        if (response.status === 503 && data?.code === 'GATEWAY_PENDING') {
          setFeedback({
            tone: 'pending',
            title: `${params.label} · ${formatPaystackAmount(params.amountUsd)} ($${params.amountUsd} USD)`,
            message:
              'Paystack checkout is ready to activate — add your PAYSTACK_SECRET_KEY in Settings > Secrets to start accepting live card, bank transfer, and USSD payments.',
          });
          return;
        }

        if (!response.ok) {
          setFeedback({
            tone: 'error',
            title: 'Could not start Paystack checkout',
            message: data?.error || 'Please try again shortly.',
          });
          return;
        }

        if (isSafePaystackUrl(data?.authorizationUrl)) {
          const amountLabel =
            data.currency === 'NGN'
              ? `₦${Number(data.amount || 0).toLocaleString('en-NG')}`
              : `$${Number(data.amount || params.amountUsd).toLocaleString('en-US')} USD`;
          setFeedback({
            tone: 'ready',
            title: `Paystack checkout ready · ${amountLabel} · Ref ${String(data.reference || data.orderId || '')}`,
            message: 'Continue to Paystack to pay securely by card, bank transfer, USSD, or mobile money.',
            checkoutUrl: data.authorizationUrl,
            checkoutLabel: 'Continue to Paystack',
          });
          return;
        }

        setFeedback({
          tone: 'error',
          title: 'Invalid checkout link returned',
          message: 'Please try starting Paystack checkout again.',
        });
        return;
      }

      const response = await fetch('/api/payments/nowpayments/create-invoice', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          itemType: params.itemType,
          itemId: params.itemId,
          billingCycle: params.itemType === 'plan' ? billingCycle : 'one_time',
          userUid: userUid || '',
        }),
      });

      const data = await response.json();
      if (response.status === 503 && data?.code === 'GATEWAY_PENDING') {
        setFeedback({
          tone: 'pending',
          title: `${params.label} · $${params.amountUsd} USD selected`,
          message:
            'Live crypto checkout is not active on this preview URL yet. Refresh your latest development workspace or publish your updated deployment with checkout keys configured to generate a live NOWPayments invoice.',
        });
        return;
      }

      if (!response.ok) {
        setFeedback({
          tone: 'error',
          title: 'Could not start crypto checkout',
          message: data?.error || 'Please try again shortly.',
        });
        return;
      }

      if (isSafeHttpsUrl(data?.invoiceUrl)) {
        setFeedback({
          tone: 'ready',
          title: `Crypto invoice ready · Order ${String(data.orderId || '')}`,
          message: 'Open your NOWPayments invoice below to complete payment with your preferred coin.',
          checkoutUrl: data.invoiceUrl,
          checkoutLabel: 'Open Invoice',
        });
        return;
      }

      setFeedback({
        tone: 'error',
        title: 'Invalid invoice link returned',
        message: 'Please try generating the invoice again.',
      });
    } catch {
      setFeedback({
        tone: 'error',
        title: 'Network error',
        message: 'Could not reach the checkout service.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handlePlanSelect = (plan: PremiumPlan) => {
    if (plan.id === 'free') {
      onNavigate('resizer');
      return;
    }
    if (!userUid) {
      onOpenAuth(
        'login',
        `Sign in or create an account before upgrading to ${plan.name} so your plan activates automatically after payment.`
      );
      return;
    }
    const amountUsd =
      billingCycle === 'annual' ? plan.annualPriceUsd : plan.monthlyPriceUsd;
    void requestCheckout({
      key: `plan-${plan.id}`,
      itemType: 'plan',
      itemId: plan.id,
      label: `${plan.stageLabel}: ${plan.name} (${billingCycle})`,
      amountUsd,
    });
  };

  const handlePackSelect = (pack: CreditPack) => {
    if (!userUid) {
      onOpenAuth(
        'login',
        `Sign in or create an account before purchasing ${pack.name} so your ${pack.credits} credits are added automatically after payment.`
      );
      return;
    }
    void requestCheckout({
      key: `pack-${pack.id}`,
      itemType: 'credit_pack',
      itemId: pack.id,
      label: `${pack.name} (${pack.credits} credits)`,
      amountUsd: pack.priceUsd,
    });
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 sm:py-12 space-y-10 sm:space-y-12">
      {/* Header & Billing Toggle */}
      <section className="flex flex-col gap-6 border-b border-[#E4E4E7] pb-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-mono text-[#71717A]">
              Dimension Studio Plans · Paystack (Card &amp; Bank) · Crypto via NOWPayments
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B]">
              Simple stages that grow with your studio.
            </h1>
            <p className="text-sm sm:text-base text-[#52525B] leading-relaxed">
              Start free with every resizing, passport, proofing, and hosted-link tool. Upgrade via Paystack (card, bank transfer, USSD) or NOWPayments crypto checkout whenever you need higher limits or studio credits.
            </p>
          </div>

          <div
            role="group"
            aria-label="Billing cycle"
            className="inline-flex items-center gap-1 p-1 bg-[#F4F4F5] rounded-lg self-start md:self-auto shrink-0"
          >
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-4 min-h-[40px] text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                billingCycle === 'monthly'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={`px-4 min-h-[40px] text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                billingCycle === 'annual'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Annual (Save ~20%)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div
            role="group"
            aria-label="Payment method"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F4F4F5] rounded-lg"
          >
            <button
              type="button"
              onClick={() => {
                setPaymentProvider('paystack');
                setFeedback(null);
              }}
              className={`px-4 min-h-[40px] text-xs font-medium rounded-md transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                paymentProvider === 'paystack'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              Paystack (Card / Bank Transfer)
            </button>
            <button
              type="button"
              onClick={() => {
                setPaymentProvider('nowpayments');
                setFeedback(null);
              }}
              className={`px-4 min-h-[40px] text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                paymentProvider === 'nowpayments'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Crypto (NOWPayments)
            </button>
          </div>

          <div className="text-[11px] font-mono text-[#71717A] tabular-nums">
            {paymentProvider === 'paystack'
              ? paymentConfig.paystack.currency === 'NGN'
                ? `Paystack NGN · ${
                    paymentConfig.paystack.fxSource === 'live'
                      ? 'Live market rate'
                      : paymentConfig.paystack.fxSource === 'static'
                      ? 'Fixed rate'
                      : 'Fallback rate'
                  }: ₦${paymentConfig.paystack.usdToNgnRate.toLocaleString('en-NG', {
                    maximumFractionDigits: 2,
                  })} / $1 USD`
                : 'Paystack billing currency: USD'
              : 'NOWPayments settled in BTC, ETH, USDT, USDC, SOL & more'}
          </div>
        </div>
      </section>

      {/* Account Linking & Active Quota Strip */}
      <section className="bg-white border border-[#E4E4E7] rounded-xl px-5 py-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {userUid ? (
            <>
              <span className="text-[#52525B]">
                Active Stage: <strong className="text-[#18181B]">{entitlements.planName}</strong> · Signed in as{' '}
                <strong className="text-[#18181B]">{userEmail || 'studio member'}</strong>
              </span>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="font-medium text-[#991B1B] hover:underline underline-offset-2 cursor-pointer"
              >
                Log Out
              </button>
            </>
          ) : (
            <>
              <span className="text-[#52525B]">
                Current Stage: <strong className="text-[#18181B]">Starter (Free)</strong> — Sign in or register so upgrades activate automatically after payment.
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="font-semibold text-[#18181B] hover:text-[#2563EB] cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            </>
          )}
        </div>

        <div className="space-y-1.5 pt-2 border-t border-[#F4F4F5]">
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#52525B]">
            <span>Monthly Hosted Links ({entitlements.monthKey})</span>
            <span>
              {entitlements.hostedLinksUsed} / {entitlements.hostedLinksLimit} used ({entitlements.hostedLinksRemaining} remaining)
            </span>
          </div>
          <div className="h-1.5 w-full bg-[#F4F4F5] rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${
                entitlements.hostedLinksUsed >= entitlements.hostedLinksLimit
                  ? 'bg-[#DC2626]'
                  : 'bg-[#2563EB]'
              }`}
              style={{
                width: `${Math.min(
                  100,
                  Math.round(
                    (entitlements.hostedLinksUsed /
                      Math.max(1, entitlements.hostedLinksLimit)) *
                      100
                  )
                )}%`,
              }}
            />
          </div>
        </div>
      </section>

      {/* Checkout Feedback Notice */}
      {feedback && (
        <section
          className={`border rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            feedback.tone === 'error'
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              : feedback.tone === 'ready'
              ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A]'
          }`}
        >
          <div className="space-y-1">
            <div className="text-sm font-semibold flex items-center gap-2">
              {feedback.tone === 'pending' && <Clock className="w-4 h-4 shrink-0" />}
              {feedback.tone === 'ready' && <ShieldCheck className="w-4 h-4 shrink-0" />}
              <span>{feedback.title}</span>
            </div>
            <p className="text-xs leading-relaxed opacity-90">{feedback.message}</p>
          </div>
          {feedback.checkoutUrl && (
            <a
              href={feedback.checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 min-h-[42px] py-2 text-xs font-medium bg-[#18181B] text-white hover:bg-[#27272A] rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {feedback.checkoutLabel || 'Open Checkout'}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </section>
      )}

      {/* 4 Premium Stages Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {PREMIUM_PLANS.map((plan) => {
          const displayPrice =
            plan.id === 'free'
              ? 0
              : billingCycle === 'annual'
              ? Math.round(plan.annualPriceUsd / 12)
              : plan.monthlyPriceUsd;
          const totalAnnual = plan.annualPriceUsd;
          const isBusy = busyKey === `plan-${plan.id}`;

          return (
            <article
              key={plan.id}
              className={`bg-white rounded-xl p-6 flex flex-col justify-between gap-6 border ${
                plan.recommended ? 'border-[#2563EB]' : 'border-[#E4E4E7]'
              }`}
            >
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-mono font-medium text-[#71717A]">
                      {plan.stageLabel}
                    </span>
                    {plan.recommended && (
                      <span className="text-xs font-semibold text-[#2563EB]">
                        Recommended
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-bold text-[#18181B]">{plan.name}</h2>
                  <p className="text-xs text-[#52525B] leading-relaxed">
                    {plan.tagline}
                  </p>
                </div>

                <div className="space-y-1 pb-4 border-b border-[#F4F4F5]">
                  <div className="flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-3xl font-bold tracking-tight text-[#18181B]">
                      ${displayPrice}
                    </span>
                    <span className="text-xs text-[#71717A]">
                      {plan.id === 'free' ? 'forever' : '/ month'}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-[#71717A] tabular-nums">
                    {plan.id === 'free'
                      ? 'No payment required'
                      : paymentProvider === 'paystack'
                      ? billingCycle === 'annual'
                        ? `${formatPaystackAmount(totalAnnual)} / year via Paystack`
                        : `${formatPaystackAmount(plan.monthlyPriceUsd)} / month via Paystack`
                      : billingCycle === 'annual'
                      ? `Billed $${totalAnnual} / year via crypto`
                      : 'Billed monthly via NOWPayments'}
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-[#18181B] font-medium">
                  <div>{plan.hostedLinksPerMonth}</div>
                  <div className="text-[#52525B] font-normal">{plan.aiAllowanceLabel}</div>
                </div>

                <ul className="space-y-2.5 text-xs text-[#3F3F46] leading-relaxed">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {(() => {
                const isCurrentPlan = entitlements.planId === plan.id && (plan.id === 'free' || Boolean(userUid));
                return (
                  <button
                    type="button"
                    disabled={isBusy || (isCurrentPlan && plan.id !== 'free')}
                    onClick={() => handlePlanSelect(plan)}
                    className={`w-full min-h-[44px] py-2.5 px-4 text-xs font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                      isCurrentPlan && plan.id !== 'free'
                        ? 'bg-[#F0FDF4] text-[#166534] border border-[#BBF7D0]'
                        : plan.id === 'free'
                        ? 'bg-[#F4F4F5] text-[#18181B] hover:bg-[#E4E4E7]'
                        : plan.recommended
                        ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                        : 'bg-[#18181B] text-white hover:bg-[#27272A]'
                    }`}
                  >
                    {isBusy
                      ? paymentProvider === 'paystack'
                        ? 'Opening Paystack…'
                        : 'Preparing Invoice…'
                      : isCurrentPlan
                      ? plan.id === 'free'
                        ? 'Current Free Tier'
                        : 'Current Plan'
                      : plan.ctaLabel}
                    {plan.id === 'free' && <ArrowRight className="w-3.5 h-3.5" />}
                  </button>
                );
              })()}
            </article>
          );
        })}
      </section>

      {/* One-Time Studio Credit Packs */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#E4E4E7] pb-4">
          <div>
            <h2 className="text-xl font-semibold text-[#18181B]">
              One-Time Studio Credit Packs
            </h2>
            <p className="text-xs text-[#71717A] mt-0.5">
              Top up without a subscription — works alongside your Refer &amp; Earn balance when AI generation launches.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('refer')}
            className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer whitespace-nowrap"
          >
            Earn Free Credits via Referrals →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {CREDIT_PACKS.map((pack) => {
            const isBusy = busyKey === `pack-${pack.id}`;
            return (
              <div
                key={pack.id}
                className="bg-white border border-[#E4E4E7] rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="text-xs font-mono font-semibold text-[#2563EB]">
                      {pack.credits} credits
                    </span>
                    <span className="text-xl font-bold text-[#18181B]">
                      ${pack.priceUsd}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-[#18181B]">
                    {pack.name}
                  </h3>
                  <p className="text-xs text-[#52525B]">{pack.note}</p>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handlePackSelect(pack)}
                  className="w-full min-h-[44px] py-2 text-xs font-medium border border-[#E4E4E7] bg-white text-[#18181B] hover:bg-[#FAFAFA] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isBusy
                    ? paymentProvider === 'paystack'
                      ? 'Opening Paystack…'
                      : 'Preparing Invoice…'
                    : paymentProvider === 'paystack'
                    ? `Pay with Paystack (${formatPaystackAmount(pack.priceUsd)})`
                    : `Buy with Crypto ($${pack.priceUsd})`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Payment Gateway Customer Summary */}
      {paymentProvider === 'paystack' ? (
        <section className="bg-white border border-[#E4E4E7] rounded-xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <div className="md:col-span-5 space-y-2">
            <div className="text-xs font-mono text-[#71717A]">
              Secure Card &amp; Bank Checkout
            </div>
            <h2 className="text-lg font-semibold text-[#18181B]">
              Pay With Paystack
            </h2>
            <p className="text-xs text-[#52525B] leading-relaxed">
              Select any plan or credit pack above to open a hosted Paystack checkout page. Payments are verified directly on our server via Paystack API and signed webhook before activating your plan or credits.
            </p>
          </div>

          <div className="md:col-span-7 space-y-3 text-xs text-[#3F3F46]">
            <div>
              <span className="font-semibold text-[#18181B]">Supported Methods: </span>
              <span>{PAYSTACK_METHODS.join(' · ')}</span>
            </div>
            <div className="pt-2 border-t border-[#F4F4F5] space-y-1.5 text-[#52525B]">
              <div>1. Choose a monthly/annual stage or one-time studio credit pack.</div>
              <div>2. Complete payment securely on Paystack by card, transfer, or USSD.</div>
              <div>3. Return to Dimension Studio — your order is verified automatically.</div>
            </div>
          </div>
        </section>
      ) : (
        <section className="bg-white border border-[#E4E4E7] rounded-xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <div className="md:col-span-5 space-y-2">
            <div className="text-xs font-mono text-[#71717A]">
              Secure Crypto Checkout
            </div>
            <h2 className="text-lg font-semibold text-[#18181B]">
              Pay With Crypto via NOWPayments
            </h2>
            <p className="text-xs text-[#52525B] leading-relaxed">
              Select any plan or credit pack above to generate an instant hosted NOWPayments invoice. Your order is verified automatically once the network confirms payment.
            </p>
          </div>

          <div className="md:col-span-7 space-y-3 text-xs text-[#3F3F46]">
            <div>
              <span className="font-semibold text-[#18181B]">Supported Currencies: </span>
              <span>{ACCEPTED_CRYPTO_CURRENCIES.join(' · ')}</span>
            </div>
            <div className="pt-2 border-t border-[#F4F4F5] space-y-1.5 text-[#52525B]">
              <div>1. Choose a monthly/annual stage or one-time studio credit pack.</div>
              <div>2. Open your hosted NOWPayments invoice and pay in your preferred coin.</div>
              <div>3. Keep your order reference for support or team billing records.</div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
