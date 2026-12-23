export type WorkspaceTab = 'resizer' | 'studio' | 'generator' | 'pricing' | 'refer' | 'game' | 'about';

export type StudioToolMode =
  | 'kit'
  | 'editor3d'
  | 'cartoon'
  | 'alphabet'
  | 'passport'
  | 'signature'
  | 'pdf'
  | 'blur'
  | 'splitter'
  | 'favicon'
  | 'convert'
  | 'contact'
  | 'cutout';

export interface StudioUserProfile {
  uid: string;
  displayName: string;
  email: string;
  referralCode: string;
  referredByCode: string;
  referredByUid: string;
  welcomeBonusCredits: number;
  creditsBalance: number;
  totalEarnedCredits: number;
  referralCount: number;
  lastClaimedReferralId: string;
  lastRedemptionId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ReferralRecordItem {
  id: string;
  referrerUid: string;
  referredUid: string;
  referredName: string;
  code: string;
  status: 'qualified' | 'rewarded';
  rewardCredits: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type StudioPerkId = 'batch-pro-pass' | 'html-link-pack' | 'ai-4k-studio-pack';

export interface StudioPerk {
  id: StudioPerkId;
  title: string;
  description: string;
  creditsCost: number;
}

export interface CreditRedemptionItem {
  id: string;
  uid: string;
  perkId: StudioPerkId;
  perkTitle: string;
  creditsSpent: number;
  createdAtMs: number;
}

export const STUDIO_REWARD_PERKS: StudioPerk[] = [
  {
    id: 'batch-pro-pass',
    title: 'Batch Pro Export Pass',
    description: 'Priority multi-source ZIP bundle naming and unlimited custom export presets.',
    creditsCost: 25,
  },
  {
    id: 'html-link-pack',
    title: 'HTML Hosting & Link Pack',
    description: 'Expanded hosted image link slots and standalone multi-size HTML gallery bundles.',
    creditsCost: 50,
  },
  {
    id: 'ai-4k-studio-pack',
    title: '4K AI Studio Pack',
    description: 'Studio credit voucher for 4K multi-aspect image generation and backdrop cutouts.',
    creditsCost: 75,
  },
];

export type FitMode = 'cover' | 'contain' | 'stretch';
export type ContainBackdrop = 'white' | 'black' | 'transparent' | 'blur';
export type OutputFormat = 'image/webp' | 'image/jpeg' | 'image/png';

export type GeminiAspectRatio =
  | '1:1'
  | '2:3'
  | '3:2'
  | '3:4'
  | '4:3'
  | '9:16'
  | '16:9'
  | '21:9';

export type GeminiImageSize = '1K' | '2K' | '4K';

export interface DimensionTarget {
  id: string;
  label: string;
  category: 'social' | 'web' | 'print' | 'icons' | 'custom';
  width: number;
  height: number;
  ratioLabel: string;
  enabled: boolean;
  printInches?: { w: number; h: number };
}

export interface SourceImageItem {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
  origin: 'upload' | 'sample' | 'generated' | 'cutout';
  focalPoint: { x: number; y: number };
}

export interface WatermarkConfig {
  mode: 'none' | 'corner' | 'tiled';
  text: string;
  logoUrl: string | null;
  opacity: number;
  scale: number;
  tone: 'light' | 'dark';
}

export interface ResizedOutput {
  targetId: string;
  label: string;
  ratioLabel: string;
  width: number;
  height: number;
  url: string;
  blob: Blob;
  byteSize: number;
  format: OutputFormat;
  sourceName: string;
  printDpi?: number;
  printInches?: { w: number; h: number };
}

export interface PassportPreset {
  id: string;
  label: string;
  region: string;
  physicalLabel: string;
  widthPx: number;
  heightPx: number;
}

export interface PrintPaperPreset {
  id: string;
  label: string;
  widthPx: number;
  heightPx: number;
  dpi: number;
}

export const PASSPORT_PRESETS: PassportPreset[] = [
  {
    id: 'us-2x2',
    label: 'US Passport / Visa',
    region: 'United States',
    physicalLabel: '2 × 2 in (51 × 51 mm)',
    widthPx: 600,
    heightPx: 600,
  },
  {
    id: 'uk-eu-35x45',
    label: 'UK / EU / Schengen',
    region: 'Europe & UK',
    physicalLabel: '35 × 45 mm',
    widthPx: 413,
    heightPx: 531,
  },
  {
    id: 'visa-35x35',
    label: 'Standard Square Visa',
    region: 'International',
    physicalLabel: '35 × 35 mm',
    widthPx: 413,
    heightPx: 413,
  },
  {
    id: 'canada-50x70',
    label: 'Canada Passport',
    region: 'Canada',
    physicalLabel: '50 × 70 mm',
    widthPx: 591,
    heightPx: 827,
  },
];

export const PRINT_PAPER_PRESETS: PrintPaperPreset[] = [
  {
    id: '4x6-landscape',
    label: '4 × 6 in Lab Sheet (300 DPI)',
    widthPx: 1800,
    heightPx: 1200,
    dpi: 300,
  },
  {
    id: '5x7-landscape',
    label: '5 × 7 in Studio Sheet (300 DPI)',
    widthPx: 2100,
    heightPx: 1500,
    dpi: 300,
  },
  {
    id: 'a4-portrait',
    label: 'A4 Contact Sheet (300 DPI)',
    widthPx: 2480,
    heightPx: 3508,
    dpi: 300,
  },
];

export const DEFAULT_WATERMARK_CONFIG: WatermarkConfig = {
  mode: 'none',
  text: '© Studio Proof',
  logoUrl: null,
  opacity: 0.35,
  scale: 1,
  tone: 'light',
};

export const DEFAULT_DIMENSION_TARGETS: DimensionTarget[] = [
  // Social Media Pack
  {
    id: 'ig-square',
    label: 'Instagram Square',
    category: 'social',
    width: 1080,
    height: 1080,
    ratioLabel: '1:1',
    enabled: true,
  },
  {
    id: 'ig-portrait',
    label: 'Instagram Portrait',
    category: 'social',
    width: 1080,
    height: 1350,
    ratioLabel: '4:5',
    enabled: true,
  },
  {
    id: 'story-reel',
    label: 'Story & Vertical',
    category: 'social',
    width: 1080,
    height: 1920,
    ratioLabel: '9:16',
    enabled: true,
  },
  {
    id: 'social-landscape',
    label: 'X / LinkedIn Feed',
    category: 'social',
    width: 1200,
    height: 675,
    ratioLabel: '16:9',
    enabled: true,
  },
  {
    id: 'pinterest-pin',
    label: 'Pinterest Pin',
    category: 'social',
    width: 1000,
    height: 1500,
    ratioLabel: '2:3',
    enabled: false,
  },
  // Web & Editorial Pack
  {
    id: 'og-card',
    label: 'OpenGraph Card',
    category: 'web',
    width: 1200,
    height: 630,
    ratioLabel: '1.91:1',
    enabled: true,
  },
  {
    id: 'hero-hd',
    label: 'Hero Desktop HD',
    category: 'web',
    width: 1920,
    height: 1080,
    ratioLabel: '16:9',
    enabled: false,
  },
  {
    id: 'ultrawide-banner',
    label: 'Ultrawide Banner',
    category: 'web',
    width: 2560,
    height: 1080,
    ratioLabel: '21:9',
    enabled: false,
  },
  {
    id: 'article-4-3',
    label: 'Editorial 4:3',
    category: 'web',
    width: 1200,
    height: 900,
    ratioLabel: '4:3',
    enabled: true,
  },
  {
    id: 'poster-3-4',
    label: 'Editorial 3:4',
    category: 'web',
    width: 900,
    height: 1200,
    ratioLabel: '3:4',
    enabled: false,
  },
  // Studio Print Pack (300 DPI)
  {
    id: 'print-4x6',
    label: '4×6" Lab Print',
    category: 'print',
    width: 1200,
    height: 1800,
    ratioLabel: '2:3',
    enabled: false,
    printInches: { w: 4, h: 6 },
  },
  {
    id: 'print-5x7',
    label: '5×7" Studio Print',
    category: 'print',
    width: 1500,
    height: 2100,
    ratioLabel: '5:7',
    enabled: false,
    printInches: { w: 5, h: 7 },
  },
  {
    id: 'print-8x10',
    label: '8×10" Portrait Frame',
    category: 'print',
    width: 2400,
    height: 3000,
    ratioLabel: '4:5',
    enabled: false,
    printInches: { w: 8, h: 10 },
  },
  {
    id: 'print-11x14',
    label: '11×14" Gallery Print',
    category: 'print',
    width: 3300,
    height: 4200,
    ratioLabel: '11:14',
    enabled: false,
    printInches: { w: 11, h: 14 },
  },
  // App & Icon Pack
  {
    id: 'app-store',
    label: 'App Icon Master',
    category: 'icons',
    width: 1024,
    height: 1024,
    ratioLabel: '1:1',
    enabled: false,
  },
  {
    id: 'pwa-512',
    label: 'PWA Icon Large',
    category: 'icons',
    width: 512,
    height: 512,
    ratioLabel: '1:1',
    enabled: false,
  },
  {
    id: 'pwa-192',
    label: 'PWA Icon Standard',
    category: 'icons',
    width: 192,
    height: 192,
    ratioLabel: '1:1',
    enabled: false,
  },
  {
    id: 'touch-180',
    label: 'Apple Touch Icon',
    category: 'icons',
    width: 180,
    height: 180,
    ratioLabel: '1:1',
    enabled: false,
  },
];

export const GEMINI_ASPECT_RATIOS: {
  value: GeminiAspectRatio;
  label: string;
  usage: string;
  w: number;
  h: number;
}[] = [
  { value: '1:1', label: '1:1', usage: 'Square · Feed & Avatars', w: 1, h: 1 },
  { value: '2:3', label: '2:3', usage: 'Classic Print · Pins', w: 2, h: 3 },
  { value: '3:2', label: '3:2', usage: '35mm Photography', w: 3, h: 2 },
  { value: '3:4', label: '3:4', usage: 'Editorial Portrait', w: 3, h: 4 },
  { value: '4:3', label: '4:3', usage: 'Standard Display', w: 4, h: 3 },
  { value: '9:16', label: '9:16', usage: 'Vertical Story & Mobile', w: 9, h: 16 },
  { value: '16:9', label: '16:9', usage: 'Widescreen Hero', w: 16, h: 9 },
  { value: '21:9', label: '21:9', usage: 'Cinema Ultrawide', w: 21, h: 9 },
];

export const SAMPLE_SOURCE_IMAGES: {
  id: string;
  name: string;
  url: string;
}[] = [
  {
    id: 'sample-villa',
    name: 'lakeside-pavilion.jpg',
    url: '/src/assets/images/sample_architecture_villa_1797017564338.jpg',
  },
  {
    id: 'sample-botanical',
    name: 'stoneware-botanical.jpg',
    url: '/src/assets/images/sample_botanical_still_1797017564084.jpg',
  },
  {
    id: 'sample-camera',
    name: 'rangefinder-macro.jpg',
    url: '/src/assets/images/sample_editorial_product_1797017565106.jpg',
  },
];
