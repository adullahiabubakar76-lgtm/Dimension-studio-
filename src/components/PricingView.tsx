import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Clock, ExternalLink, ShieldCheck } from 'lucide-react';
import {
  ACCEPTED_CRYPTO_CURRENCIES,
  BillingCycle,
  CREDIT_PACKS,
  CreditPack,
  PREMIUM_PLANS,
  PremiumPlan,
} from '../types/pricing';
import { WorkspaceTab } from '../types/studio';

import { AuthModalMode } from './AuthModal';

interface PricingViewProps {
  userUid?: string;
  userEmail?: string;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenAuth: (mode?: AuthModalMode, reason?: string) => void;
  onSignOut: () => Promise<void>;
}

interface CheckoutFeedback {
  tone: 'pending' | 'ready' | 'error';
  title: string;
  message: string;
  invoiceUrl?: string;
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

export const PricingView: React.FC<PricingViewProps> = ({
  userUid,
  userEmail,
  onNavigate,
  onOpenAuth,
  onSignOut,
}) => {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<CheckoutFeedback | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const paymentState = params.get('payment');
    const orderId = params.get('order')?.trim() || '';

    if (paymentState === 'cancelled') {
      setFeedback({
        tone: 'pending',
        title: 'Checkout cancelled',
        message: 'No payment was completed. Select any stage or credit pack below whenever you are ready.',
      });
      return;
    }

    if (paymentState === 'success' && /^[a-zA-Z0-9_-]{6,128}$/.test(orderId)) {
      let cancelled = false;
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
  }, []);

  const requestInvoice = async (params: {
    key: string;
    itemType: 'plan' | 'credit_pack';
    itemId: string;
    label: string;
    amountUsd: number;
  }) => {
    setBusyKey(params.key);
    setFeedback(null);

    try {
      const response = await fetch('/api/payments/nowpayments/create-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
          invoiceUrl: data.invoiceUrl,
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
        `Sign in or create an account before upgrading to ${plan.name} so your plan activates automatically after crypto payment.`
      );
      return;
    }
    const amountUsd =
      billingCycle === 'annual' ? plan.annualPriceUsd : plan.monthlyPriceUsd;
    void requestInvoice({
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
    void requestInvoice({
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
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#E4E4E7] pb-6">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-mono text-[#71717A]">
            Dimension Studio Plans · Crypto Checkout via NOWPayments
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B]">
            Simple stages that grow with your studio.
          </h1>
          <p className="text-sm sm:text-base text-[#52525B] leading-relaxed">
            Start free with every resizing, passport, proofing, and hosted-link tool. Upgrade via NOWPayments crypto checkout whenever you need higher monthly link limits, agency capacity, or upcoming AI studio credits.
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
      </section>

      {/* Account Linking Strip */}
      <section className="bg-white border border-[#E4E4E7] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        {userUid ? (
          <>
            <span className="text-[#52525B]">
              Signed in as <strong className="text-[#18181B]">{userEmail || 'studio member'}</strong> — purchases link automatically to your account.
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
              Sign in or register so your plan or credit pack activates automatically after crypto payment.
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
          {feedback.invoiceUrl && (
            <a
              href={feedback.invoiceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 min-h-[42px] py-2 text-xs font-medium bg-[#18181B] text-white hover:bg-[#27272A] rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              Open Invoice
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

              <button
                type="button"
                disabled={isBusy}
                onClick={() => handlePlanSelect(plan)}
                className={`w-full min-h-[44px] py-2.5 px-4 text-xs font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  plan.id === 'free'
                    ? 'bg-[#F4F4F5] text-[#18181B] hover:bg-[#E4E4E7]'
                    : plan.recommended
                    ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                    : 'bg-[#18181B] text-white hover:bg-[#27272A]'
                }`}
              >
                {isBusy ? 'Preparing Invoice…' : plan.ctaLabel}
                {plan.id === 'free' && <ArrowRight className="w-3.5 h-3.5" />}
              </button>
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
                  {isBusy ? 'Preparing Invoice…' : `Buy with Crypto ($${pack.priceUsd})`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* NOWPayments Customer Summary */}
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
    </div>
  );
};
