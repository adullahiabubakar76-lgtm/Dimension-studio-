import React from 'react';
import { ArrowRight } from 'lucide-react';
import { WorkspaceTab } from '../types/studio';

interface AboutViewProps {
  onNavigate: (tab: WorkspaceTab) => void;
}

const OFFERINGS: {
  index: string;
  title: string;
  summary: string;
  details: string[];
  actionLabel: string;
  targetTab: WorkspaceTab;
}[] = [
  {
    index: '01.',
    title: 'Automatic Multi-Dimension Resizer',
    summary:
      'Drop one or more photos once and instantly generate every size needed across social feeds, web cards, app icons, and 300 DPI print frames.',
    details: [
      'Presets for Instagram, Stories/Reels, LinkedIn/X, OpenGraph, Ultrawide 21:9, PWA icons, and custom pixel dimensions.',
      'Interactive Focal Anchor keeps smart crops centered on subjects, plus Fit Matte (white, black, ambient blur, alpha) and Stretch modes.',
    ],
    actionLabel: 'Open Auto Resizer',
    targetTab: 'resizer',
  },
  {
    index: '02.',
    title: 'Studio Export, Compression & Privacy',
    summary:
      'Built for daily photo studio delivery with exact file-size limits, print resolution verification, proofing watermarks, and metadata protection.',
    details: [
      'Exact KB File-Size Cap compresses JPEG and WebP exports under strict portal or visa upload limits (100 KB, 200 KB, 500 KB, or custom).',
      'Live 300 DPI Print Sharpness checks, corner or tiled text/logo watermarks, batch filename prefixes, multi-photo ZIP export, and automatic EXIF/GPS stripping.',
    ],
    actionLabel: 'Configure Export Controls',
    targetTab: 'resizer',
  },
  {
    index: '03.',
    title: 'HTML Image & Upload Link Generator',
    summary:
      'Turn any resized image into shareable web links, direct download URLs, embed code, or self-contained HTML files ready to upload anywhere.',
    details: [
      'Generate a live hosted image link and direct download link from any output card in one click.',
      'Copy clean HTML <img> tags, clickable download-link code, or Markdown, or export all resized dimensions as a standalone .html page.',
    ],
    actionLabel: 'Export HTML & Links',
    targetTab: 'resizer',
  },
  {
    index: '04.',
    title: 'Studio Lab: Passport Sheets, Proofing & Cutouts',
    summary:
      'Dedicated print-lab and client-proofing workflows that studios rely on every day without switching between multiple apps.',
    details: [
      'Passport & ID Print Sheet Builder formats US 2×2", UK/EU 35×45 mm, Visa 35×35 mm, and Canada 50×70 mm onto 300 DPI 4×6", 5×7", or A4 sheets with cut marks.',
      'Client Contact Proof Sheet compiles batches into numbered grids, while Studio Backdrop Cutout isolates subjects onto white, gray, dark, or transparent backgrounds.',
    ],
    actionLabel: 'Open Studio Lab',
    targetTab: 'studio',
  },
  {
    index: '05.',
    title: 'AI Aspect-Ratio Generator (Coming Soon) & Frame Master',
    summary:
      'An upcoming AI image studio for eight native aspect ratios, alongside the live Frame Master composition game.',
    details: [
      'Coming Soon: Generate 1K, 2K, or 4K artwork in 1:1, 2:3, 3:2, 3:4, 4:3, 9:16, 16:9, or 21:9 and send it straight into the automatic resizer.',
      'Available now: Frame Master offers a 60fps interactive aspect-ratio viewfinder game with synthesized shutter audio and score tracking.',
    ],
    actionLabel: 'Preview AI Generator',
    targetTab: 'generator',
  },
  {
    index: '06.',
    title: 'Refer & Earn Studio Credits',
    summary:
      'Invite fellow photographers, studios, and creators with your personal link to earn persistent credits for studio passes.',
    details: [
      'Sign in with Google to receive a unique referral link and earn +25 Studio Credits for every verified sign-up.',
      'Invited creators receive +15 Welcome Credits on sign-in, redeemable for Batch Export, HTML Link, and 4K AI passes.',
    ],
    actionLabel: 'Open Refer & Earn',
    targetTab: 'refer',
  },
];

export const AboutView: React.FC<AboutViewProps> = ({ onNavigate }) => {
  return (
    <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-6 sm:py-12 space-y-8 sm:space-y-12">
      {/* Intro Hero Block */}
      <section className="bg-white border border-[#E4E4E7] rounded-xl p-6 sm:p-10 space-y-5">
        <div className="text-xs font-mono text-[#71717A]">
          About Dimension Studio · Photo, Print &amp; Web Production
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B] max-w-3xl">
          One workspace to resize, proof, print, and publish every image.
        </h1>
        <p className="text-base text-[#52525B] leading-relaxed max-w-3xl">
          Dimension Studio is an all-in-one image resizing, print preparation, and web publishing studio built for photographers, photo labs, e-commerce sellers, designers, and content creators. Instead of manually cropping and exporting the same photo one size at a time, drop an image once to automatically generate every dimension you need—clean, sharp, stripped of private camera metadata, and ready to download or embed anywhere.
        </p>

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('resizer')}
            className="px-5 py-2.5 text-xs font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Start Resizing Images
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pricing')}
            className="px-5 py-2.5 text-xs font-medium bg-[#18181B] text-white hover:bg-[#27272A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Plans &amp; Pricing
          </button>
          <button
            type="button"
            onClick={() => onNavigate('refer')}
            className="px-5 py-2.5 text-xs font-medium bg-[#F4F4F5] text-[#18181B] hover:bg-[#E4E4E7] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Refer &amp; Earn Credits
          </button>
        </div>
      </section>

      {/* What This Website Offers */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#E4E4E7] pb-4">
          <h2 className="text-xl font-semibold text-[#18181B]">
            What This Website Offers
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#71717A]">
            6 integrated workflows · Browser-first processing
          </span>
        </div>

        <div className="divide-y divide-[#E4E4E7] bg-white border border-[#E4E4E7] rounded-xl">
          {OFFERINGS.map((item) => (
            <article
              key={item.index}
              className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-start"
            >
              <div className="md:col-span-5 space-y-2">
                <div className="text-xs font-mono text-[#2563EB] font-semibold">
                  {item.index}
                </div>
                <h3 className="text-lg font-semibold text-[#18181B]">
                  {item.title}
                </h3>
                <p className="text-sm text-[#52525B] leading-relaxed">
                  {item.summary}
                </p>
              </div>

              <div className="md:col-span-7 space-y-4">
                <ul className="space-y-2.5 text-sm text-[#3F3F46] leading-relaxed">
                  {item.details.map((line, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="text-[#A1A1AA] select-none" aria-hidden="true">
                        —
                      </span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center gap-5">
                  <button
                    type="button"
                    onClick={() => onNavigate(item.targetTab)}
                    className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {item.actionLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  {item.index === '05.' && (
                    <button
                      type="button"
                      onClick={() => onNavigate('game')}
                      className="text-xs font-medium text-[#18181B] hover:text-[#2563EB] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      Play Frame Master
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
