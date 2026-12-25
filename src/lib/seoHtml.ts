import {
  HOMEPAGE_SEO,
  SEO_CATEGORIES,
  SEO_PAGE_MAP,
  SEO_PAGES,
  SITE_NAME,
  SITE_URL,
  type SeoPageDefinition,
} from "../data/seoPages.ts";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeJsonLd(payload: Record<string, unknown>): string {
  return JSON.stringify(payload).replace(/</g, "\\u003c");
}

function buildHeadTags(params: {
  title: string;
  description: string;
  keywords?: string[];
  canonical: string;
  ogImage: string;
  robots: string;
  jsonLd: Record<string, unknown>;
}): string {
  const kwTag =
    params.keywords && params.keywords.length > 0
      ? `\n    <meta name="keywords" content="${escapeHtml(params.keywords.join(", "))}" />`
      : "";

  return [
    `<title>${escapeHtml(params.title)}</title>`,
    `    <meta name="description" content="${escapeHtml(params.description)}" />${kwTag}`,
    `    <meta name="robots" content="${escapeHtml(params.robots)}" />`,
    `    <link rel="canonical" href="${escapeHtml(params.canonical)}" />`,
    `    <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />`,
    `    <meta property="og:type" content="website" />`,
    `    <meta property="og:title" content="${escapeHtml(params.title)}" />`,
    `    <meta property="og:description" content="${escapeHtml(params.description)}" />`,
    `    <meta property="og:url" content="${escapeHtml(params.canonical)}" />`,
    `    <meta property="og:image" content="${escapeHtml(params.ogImage)}" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${escapeHtml(params.title)}" />`,
    `    <meta name="twitter:description" content="${escapeHtml(params.description)}" />`,
    `    <meta name="twitter:image" content="${escapeHtml(params.ogImage)}" />`,
    `    <script type="application/ld+json">${safeJsonLd(params.jsonLd)}</script>`,
  ].join("\n");
}

function buildHomepageFallbackHtml(): string {
  const sections = SEO_CATEGORIES.map((category) => {
    const items = SEO_PAGES.filter((page) => page.category === category.id)
      .map(
        (page) =>
          `<li><a href="${escapeHtml(page.path)}">${escapeHtml(page.navLabel)}</a> — ${escapeHtml(page.metaDescription)}</li>`
      )
      .join("");
    return `<section><h3>${escapeHtml(category.title)}</h3><p>${escapeHtml(category.description)}</p><ul>${items}</ul></section>`;
  }).join("");

  return `<main><h1>${escapeHtml(HOMEPAGE_SEO.h1)}</h1><p>${escapeHtml(HOMEPAGE_SEO.intro)}</p><h2>Explore Every Image and Document Tool</h2>${sections}</main>`;
}

function buildLandingFallbackHtml(page: SeoPageDefinition): string {
  const steps = page.howItWorks.map((s) => `<li>${escapeHtml(s)}</li>`).join("");
  const features = page.features
    .map((f) => `<li><strong>${escapeHtml(f.title)}:</strong> ${escapeHtml(f.description)}</li>`)
    .join("");
  const useCases = page.useCases.map((u) => `<li>${escapeHtml(u)}</li>`).join("");
  const faqs = page.faqs
    .map((faq) => `<h3>${escapeHtml(faq.question)}</h3><p>${escapeHtml(faq.answer)}</p>`)
    .join("");
  const related = page.relatedSlugs
    .map((slug) => SEO_PAGE_MAP[slug])
    .filter((p): p is SeoPageDefinition => Boolean(p))
    .map((rel) => `<li><a href="${escapeHtml(rel.path)}">${escapeHtml(rel.navLabel)}</a></li>`)
    .join("");
  const disclaimerHtml = page.disclaimer
    ? `<p><strong>Note:</strong> ${escapeHtml(page.disclaimer)}</p>`
    : "";

  return [
    `<nav aria-label="Breadcrumb"><a href="/">Home</a> / ${escapeHtml(page.shortName)}</nav>`,
    `<main><article>`,
    `<h1>${escapeHtml(page.h1)}</h1>`,
    `<p>${escapeHtml(page.intro)}</p>`,
    `<section><h2>How ${escapeHtml(page.shortName)} Works</h2><ol>${steps}</ol></section>`,
    `<section><h2>Key Features</h2><ul>${features}</ul></section>`,
    `<section><h2>Common Use Cases</h2><ul>${useCases}</ul>${disclaimerHtml}</section>`,
    `<section><h2>Frequently Asked Questions</h2>${faqs}</section>`,
    `<section><h2>Related Tools</h2><ul><li><a href="/">Dimension Studio Home</a></li>${related}</ul></section>`,
    `</article></main>`,
  ].join("");
}

function replaceSeoBlock(templateHtml: string, headTags: string, fallbackHtml: string): string {
  const startMarker = "<!-- DS_SEO_START -->";
  const endMarker = "<!-- DS_SEO_END -->";
  let result = templateHtml;

  const startIdx = result.indexOf(startMarker);
  const endIdx = result.indexOf(endMarker);
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    result =
      result.slice(0, startIdx + startMarker.length) +
      "\n    " +
      headTags +
      "\n    " +
      result.slice(endIdx);
  }

  result = result.replace(
    '<div id="root"></div>',
    `<div id="root">${fallbackHtml}</div>`
  );
  return result;
}

export function renderHomepageHtml(templateHtml: string): string {
  const headTags = buildHeadTags({
    title: HOMEPAGE_SEO.title,
    description: HOMEPAGE_SEO.metaDescription,
    canonical: HOMEPAGE_SEO.canonical,
    ogImage: HOMEPAGE_SEO.ogImage,
    robots: "index, follow",
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebSite",
          name: SITE_NAME,
          url: `${SITE_URL}/`,
          description: HOMEPAGE_SEO.metaDescription,
        },
        {
          "@type": "Organization",
          name: SITE_NAME,
          url: `${SITE_URL}/`,
          logo: HOMEPAGE_SEO.ogImage,
        },
        {
          "@type": "WebApplication",
          name: SITE_NAME,
          url: `${SITE_URL}/`,
          applicationCategory: "MultimediaApplication",
          operatingSystem: "All",
          description: HOMEPAGE_SEO.metaDescription,
          offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "USD",
          },
        },
      ],
    },
  });

  return replaceSeoBlock(templateHtml, headTags, buildHomepageFallbackHtml());
}

export function renderLandingPageHtml(
  templateHtml: string,
  page: SeoPageDefinition
): string {
  const pageUrl = `${SITE_URL}${page.path}`;
  const headTags = buildHeadTags({
    title: page.title,
    description: page.metaDescription,
    keywords: page.keywords,
    canonical: pageUrl,
    ogImage: HOMEPAGE_SEO.ogImage,
    robots: "index, follow",
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "SoftwareApplication",
          name: `${page.shortName} – ${SITE_NAME}`,
          url: pageUrl,
          applicationCategory: "MultimediaApplication",
          applicationSubCategory: page.applicationSubCategory,
          operatingSystem: "All",
          description: page.metaDescription,
          offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "USD",
          },
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "Home",
              item: `${SITE_URL}/`,
            },
            {
              "@type": "ListItem",
              position: 2,
              name: page.shortName,
              item: pageUrl,
            },
          ],
        },
        {
          "@type": "FAQPage",
          mainEntity: page.faqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: {
              "@type": "Answer",
              text: faq.answer,
            },
          })),
        },
      ],
    },
  });

  return replaceSeoBlock(templateHtml, headTags, buildLandingFallbackHtml(page));
}

export function renderNotFoundSpaHtml(templateHtml: string): string {
  const headTags = buildHeadTags({
    title: `Page Not Found | ${SITE_NAME}`,
    description: HOMEPAGE_SEO.metaDescription,
    canonical: `${SITE_URL}/`,
    ogImage: HOMEPAGE_SEO.ogImage,
    robots: "noindex, follow",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
    },
  });

  return replaceSeoBlock(
    templateHtml,
    headTags,
    `<main><h1>Page Not Found</h1><p>Return to <a href="/">Dimension Studio</a> to use our free image and document tools.</p></main>`
  );
}
