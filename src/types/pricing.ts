export type BillingCycle = 'monthly' | 'annual';

export type PlanId = 'free' | 'creator' | 'pro' | 'agency';
export type CreditPackId = 'pack-100' | 'pack-350' | 'pack-1000';

export interface PremiumPlan {
  id: PlanId;
  stageLabel: string;
  name: string;
  tagline: string;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  hostedLinksPerMonth: string;
  aiAllowanceLabel: string;
  recommended?: boolean;
  features: string[];
  ctaLabel: string;
}

export interface CreditPack {
  id: CreditPackId;
  name: string;
  credits: number;
  priceUsd: number;
  note: string;
}

export const ACCEPTED_CRYPTO_CURRENCIES = [
  'USDT (TRC20 / ERC20)',
  'BTC',
  'ETH',
  'SOL',
  'LTC',
  'USDC',
];

export const PREMIUM_PLANS: PremiumPlan[] = [
  {
    id: 'free',
    stageLabel: 'Stage 0',
    name: 'Starter',
    tagline: 'Everything needed to resize, print, and share daily.',
    monthlyPriceUsd: 0,
    annualPriceUsd: 0,
    hostedLinksPerMonth: '25 hosted links / mo',
    aiAllowanceLabel: 'AI tools coming soon',
    features: [
      'Auto Resizer for social, web, icons, and 300 DPI print',
      'Passport & ID sheets (US, UK/EU, Visa, Canada)',
      'Client Contact Proof Sheet & offline backdrop cleanup',
      'HTML <img> & direct download link exports',
      'Refer & Earn (+25 credits per verified invite)',
    ],
    ctaLabel: 'Current Free Tier',
  },
  {
    id: 'creator',
    stageLabel: 'Stage 1',
    name: 'Creator',
    tagline: 'For solo creators, sellers, and freelance designers.',
    monthlyPriceUsd: 9,
    annualPriceUsd: 84,
    hostedLinksPerMonth: '250 hosted links / mo',
    aiAllowanceLabel: '100 AI credits / mo (upon launch)',
    features: [
      'Everything in Starter',
      'Unlimited custom dimension targets & filename prefixes',
      'Custom logo & tiled studio watermarks',
      '250 permanent Supabase hosted image links / month',
      'Early access to AI Generator & Cutout credits at launch',
    ],
    ctaLabel: 'Select Creator',
  },
  {
    id: 'pro',
    stageLabel: 'Stage 2',
    name: 'Pro Studio',
    tagline: 'Built for active photo studios, labs, and print shops.',
    monthlyPriceUsd: 24,
    annualPriceUsd: 228,
    hostedLinksPerMonth: '1,500 hosted links / mo',
    aiAllowanceLabel: '350 AI credits / mo (upon launch)',
    recommended: true,
    features: [
      'Everything in Creator',
      'High-volume multi-photo batch ZIP delivery',
      'Priority studio proofing & contact-sheet branding',
      '1,500 permanent Supabase hosted image links / month',
      'Priority AI Subject Cutout access at launch',
    ],
    ctaLabel: 'Select Pro Studio',
  },
  {
    id: 'agency',
    stageLabel: 'Stage 3',
    name: 'Agency',
    tagline: 'High-volume delivery for teams and creative agencies.',
    monthlyPriceUsd: 59,
    annualPriceUsd: 564,
    hostedLinksPerMonth: '10,000 hosted links / mo',
    aiAllowanceLabel: '1,000 AI credits / mo (upon launch)',
    features: [
      'Everything in Pro Studio',
      'High-capacity multi-client campaign exports',
      '10,000 permanent Supabase hosted image links / month',
      '1,000 mixed 1K/2K/4K AI credits at launch',
      'Priority crypto billing & onboarding support',
    ],
    ctaLabel: 'Select Agency',
  },
];

export const CREDIT_PACKS: CreditPack[] = [
  {
    id: 'pack-100',
    name: 'Starter Pack',
    credits: 100,
    priceUsd: 5,
    note: 'Great for occasional 1K/2K studio packs',
  },
  {
    id: 'pack-350',
    name: 'Studio Pack',
    credits: 350,
    priceUsd: 15,
    note: 'Balanced value for regular photo clients',
  },
  {
    id: 'pack-1000',
    name: 'Lab Pack',
    credits: 1000,
    priceUsd: 39,
    note: 'Best rate per credit for agencies & labs',
  },
];

export interface PlanEntitlements {
  planId: PlanId;
  name: string;
  hostedLinksPerMonth: number;
  maxCustomTargets: number; // -1 means unlimited
  allowLogoWatermark: boolean;
  allowTiledWatermark: boolean;
  allowCustomFilenamePrefix: boolean;
  allowMultiSourceBatchZip: boolean;
}

export interface AccountEntitlementStatus {
  planId: PlanId;
  planName: string;
  billingCycle: 'none' | 'monthly' | 'annual';
  expiresAt: string | null;
  hostedLinksLimit: number;
  hostedLinksUsed: number;
  hostedLinksRemaining: number;
  monthKey: string;
  entitlements: PlanEntitlements;
  authenticated: boolean;
}

const PLAN_RANK: Record<PlanId, number> = {
  free: 0,
  creator: 1,
  pro: 2,
  agency: 3,
};

export const PLAN_ENTITLEMENTS: Record<PlanId, PlanEntitlements> = {
  free: {
    planId: 'free',
    name: 'Starter',
    hostedLinksPerMonth: 25,
    maxCustomTargets: 2,
    allowLogoWatermark: false,
    allowTiledWatermark: false,
    allowCustomFilenamePrefix: false,
    allowMultiSourceBatchZip: false,
  },
  creator: {
    planId: 'creator',
    name: 'Creator',
    hostedLinksPerMonth: 250,
    maxCustomTargets: -1,
    allowLogoWatermark: true,
    allowTiledWatermark: true,
    allowCustomFilenamePrefix: true,
    allowMultiSourceBatchZip: false,
  },
  pro: {
    planId: 'pro',
    name: 'Pro Studio',
    hostedLinksPerMonth: 1500,
    maxCustomTargets: -1,
    allowLogoWatermark: true,
    allowTiledWatermark: true,
    allowCustomFilenamePrefix: true,
    allowMultiSourceBatchZip: true,
  },
  agency: {
    planId: 'agency',
    name: 'Agency',
    hostedLinksPerMonth: 10000,
    maxCustomTargets: -1,
    allowLogoWatermark: true,
    allowTiledWatermark: true,
    allowCustomFilenamePrefix: true,
    allowMultiSourceBatchZip: true,
  },
};

export function isPlanAtLeast(current: PlanId, required: PlanId): boolean {
  return (PLAN_RANK[current] ?? 0) >= (PLAN_RANK[required] ?? 0);
}

export function normalizePlanId(raw: unknown): PlanId {
  if (raw === 'creator' || raw === 'pro' || raw === 'agency') {
    return raw;
  }
  return 'free';
}

