import React from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import {
  PLANNED_GUIDE_TOPICS,
  SEO_CATEGORIES,
  SEO_PAGES,
} from '../data/seoPages';

interface SeoToolsDirectoryProps {
  onNavigatePath: (path: string) => void;
}

export const SeoToolsDirectory: React.FC<SeoToolsDirectoryProps> = ({
  onNavigatePath,
}) => {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigatePath(path);
  };

  return (
    <section
      aria-labelledby="tools-directory-heading"
      className="max-w-[1440px] mx-auto px-4 sm:px-6 pt-10 pb-6 border-t border-[#E4E4E7] mt-8 space-y-10"
    >
      <div className="space-y-2 max-w-3xl">
        <h2
          id="tools-directory-heading"
          className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18181B]"
        >
          Explore Every Image &amp; Document Tool
        </h2>
        <p className="text-sm sm:text-base text-[#52525B] leading-relaxed">
          Choose a dedicated workflow below to read how each tool works, supported formats, and common use cases before launching it in your browser.
        </p>
      </div>

      <div className="space-y-10">
        {SEO_CATEGORIES.map((category) => {
          const categoryPages = SEO_PAGES.filter((p) => p.category === category.id);
          return (
            <div key={category.id} className="space-y-4">
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-[#18181B]">
                  {category.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#71717A]">
                  {category.description}
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {categoryPages.map((page) => (
                  <a
                    key={page.slug}
                    href={page.path}
                    onClick={(e) => handleLinkClick(e, page.path)}
                    className="bg-white border border-[#E4E4E7] hover:border-[#2563EB] rounded-xl p-5 flex flex-col justify-between gap-3 transition-colors group"
                  >
                    <div className="space-y-1.5">
                      <h4 className="text-sm font-semibold text-[#18181B] group-hover:text-[#2563EB] transition-colors">
                        {page.navLabel}
                      </h4>
                      <p className="text-xs text-[#52525B] leading-relaxed">
                        {page.metaDescription}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-[#2563EB] inline-flex items-center gap-1">
                      Open {page.shortName} Guide
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </a>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Future Guides Architecture */}
      <div className="bg-white border border-[#E4E4E7] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#2563EB]" />
            <h3 className="text-base font-semibold text-[#18181B]">
              Upcoming Step-by-Step Guides
            </h3>
          </div>
          <span className="text-xs font-mono text-[#71717A]">
            Linked to live tools
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {PLANNED_GUIDE_TOPICS.map((topic) => (
            <a
              key={topic.title}
              href={`/${topic.targetSlug}`}
              onClick={(e) => handleLinkClick(e, `/${topic.targetSlug}`)}
              className="p-3.5 rounded-lg border border-[#F4F4F5] hover:border-[#E4E4E7] hover:bg-[#FAFAFA] transition-colors space-y-1"
            >
              <div className="text-xs font-semibold text-[#18181B]">
                {topic.title}
              </div>
              <p className="text-[11px] text-[#71717A] leading-relaxed">
                {topic.summary}
              </p>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
};
