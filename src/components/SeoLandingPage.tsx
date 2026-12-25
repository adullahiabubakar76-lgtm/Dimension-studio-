import React from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Info,
  ShieldCheck,
} from 'lucide-react';
import {
  SEO_PAGE_MAP,
  type SeoPageDefinition,
  type SeoTargetTab,
  type SeoTargetTool,
} from '../data/seoPages';

interface SeoLandingPageProps {
  page: SeoPageDefinition;
  onLaunchTool: (tab: SeoTargetTab, tool?: SeoTargetTool) => void;
  onNavigatePath: (path: string) => void;
}

export const SeoLandingPage: React.FC<SeoLandingPageProps> = ({
  page,
  onLaunchTool,
  onNavigatePath,
}) => {
  const relatedPages = page.relatedSlugs
    .map((slug) => SEO_PAGE_MAP[slug])
    .filter((item): item is SeoPageDefinition => Boolean(item));

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigatePath(path);
  };

  return (
    <article className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12 sm:space-y-14">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="text-xs text-[#71717A]">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="hover:text-[#18181B] transition-colors"
            >
              Home
            </a>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="w-3.5 h-3.5" />
          </li>
          <li className="text-[#52525B]">{page.categoryLabel}</li>
          <li aria-hidden="true">
            <ChevronRight className="w-3.5 h-3.5" />
          </li>
          <li aria-current="page" className="font-medium text-[#18181B]">
            {page.shortName}
          </li>
        </ol>
      </nav>

      {/* Hero Section */}
      <header className="space-y-6 border-b border-[#E4E4E7] pb-10">
        <div className="space-y-3 max-w-3xl">
          <div className="text-xs font-mono text-[#2563EB] font-medium">
            {page.categoryLabel}
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.12] text-[#18181B]">
            {page.h1}
          </h1>
          <p className="text-base sm:text-lg text-[#52525B] leading-relaxed">
            {page.intro}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onLaunchTool(page.targetTab, page.targetTool)}
            className="px-6 min-h-[46px] py-2.5 text-sm font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {page.ctaLabel}
            <ArrowRight className="w-4 h-4" />
          </button>
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="px-5 min-h-[46px] py-2.5 text-sm font-medium bg-white border border-[#E4E4E7] text-[#18181B] hover:bg-[#F4F4F5] rounded-lg transition-colors inline-flex items-center justify-center"
          >
            All Dimension Studio Tools
          </a>
        </div>

        <p className="text-xs text-[#71717A] flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
          <span>{page.targetHint}</span>
        </p>
      </header>

      {/* How It Works */}
      <section className="space-y-5">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#18181B]">
            How {page.shortName} Works
          </h2>
          <p className="text-sm text-[#71717A]">
            Complete your task in a few straightforward steps right inside your browser.
          </p>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {page.howItWorks.map((step, index) => (
            <li
              key={step}
              className="bg-white border border-[#E4E4E7] rounded-xl p-5 flex items-start gap-4"
            >
              <span className="w-7 h-7 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-mono text-xs font-semibold flex items-center justify-center shrink-0">
                {index + 1}
              </span>
              <p className="text-sm text-[#3F3F46] leading-relaxed">{step}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Key Features */}
      <section className="space-y-5">
        <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#18181B]">
          Key Features
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {page.features.map((feat) => (
            <div
              key={feat.title}
              className="bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-2"
            >
              <h3 className="text-sm font-semibold text-[#18181B]">{feat.title}</h3>
              <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
                {feat.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Use Cases & Disclaimer */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-[#E4E4E7] rounded-xl p-6 space-y-4">
          <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-[#18181B]">
            Common Ways People Use This Tool
          </h2>
          <ul className="space-y-3">
            {page.useCases.map((useCase) => (
              <li key={useCase} className="flex items-start gap-2.5 text-sm text-[#3F3F46] leading-relaxed">
                <Check className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <span>{useCase}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-5 space-y-4">
          {page.disclaimer && (
            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-5 flex items-start gap-3 text-xs sm:text-sm text-[#92400E] leading-relaxed">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <p>{page.disclaimer}</p>
            </div>
          )}

          <div className="bg-white border border-[#E4E4E7] rounded-xl p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#18181B]">
              Ready to prepare your files?
            </h2>
            <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
              Open {page.shortName} in Dimension Studio to start working immediately — no software installation required.
            </p>
            <button
              type="button"
              onClick={() => onLaunchTool(page.targetTab, page.targetTool)}
              className="w-full min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-medium bg-[#18181B] text-white hover:bg-[#27272A] rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {page.ctaLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="space-y-5">
        <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#18181B]">
          Frequently Asked Questions
        </h2>
        <div className="divide-y divide-[#E4E4E7] bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
          {page.faqs.map((faq) => (
            <details key={faq.question} className="group">
              <summary className="px-5 py-4 text-sm font-semibold text-[#18181B] flex items-center justify-between gap-4 cursor-pointer list-none hover:bg-[#FAFAFA]">
                <span>{faq.question}</span>
                <ChevronDown className="w-4 h-4 text-[#71717A] shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <div className="px-5 pb-5 text-sm text-[#52525B] leading-relaxed">
                {faq.answer}
              </div>
            </details>
          ))}
        </div>
      </section>

      {/* Related Tools */}
      {relatedPages.length > 0 && (
        <section className="space-y-5 border-t border-[#E4E4E7] pt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-[#18181B]">
              Related Dimension Studio Tools
            </h2>
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
            >
              Browse All Tools →
            </a>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {relatedPages.map((rel) => (
              <a
                key={rel.slug}
                href={rel.path}
                onClick={(e) => handleLinkClick(e, rel.path)}
                className="bg-white border border-[#E4E4E7] hover:border-[#2563EB] rounded-xl p-5 space-y-2 transition-colors group"
              >
                <div className="text-xs font-mono text-[#71717A]">
                  {rel.categoryLabel}
                </div>
                <div className="text-sm font-semibold text-[#18181B] group-hover:text-[#2563EB] transition-colors flex items-center justify-between gap-2">
                  <span>{rel.navLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </div>
                <p className="text-xs text-[#52525B] leading-relaxed">
                  {rel.metaDescription}
                </p>
              </a>
            ))}
          </div>
        </section>
      )}
    </article>
  );
};
