import {
  HOMEPAGE_SEO,
  SITE_NAME,
  SITE_URL,
  type SeoPageDefinition,
} from '../data/seoPages';

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertJsonLd(schemas: Record<string, unknown>[]): void {
  const existing = document.querySelectorAll('script[type="application/ld+json"]');
  existing.forEach((node) => node.remove());

  const script = document.createElement('script');
  script.type = 'application/ld+json';
  script.id = 'ds-dynamic-jsonld';
  script.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': schemas,
  });
  document.head.appendChild(script);
}

export function buildHomepageSchemas(): Record<string, unknown>[] {
  return [
    {
      '@type': 'WebSite',
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: HOMEPAGE_SEO.metaDescription,
    },
    {
      '@type': 'Organization',
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      logo: HOMEPAGE_SEO.ogImage,
    },
    {
      '@type': 'WebApplication',
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      applicationCategory: 'MultimediaApplication',
      operatingSystem: 'All',
      description: HOMEPAGE_SEO.metaDescription,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    },
  ];
}

export function buildLandingPageSchemas(page: SeoPageDefinition): Record<string, unknown>[] {
  const pageUrl = `${SITE_URL}${page.path}`;
  return [
    {
      '@type': 'SoftwareApplication',
      name: `${page.shortName} – ${SITE_NAME}`,
      url: pageUrl,
      applicationCategory: 'MultimediaApplication',
      applicationSubCategory: page.applicationSubCategory,
      operatingSystem: 'All',
      description: page.metaDescription,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: `${SITE_URL}/`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: page.shortName,
          item: pageUrl,
        },
      ],
    },
    {
      '@type': 'FAQPage',
      mainEntity: page.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    },
  ];
}

export function applySeoForHomepage(): void {
  if (typeof document === 'undefined') return;
  document.title = HOMEPAGE_SEO.title;
  upsertMeta('name', 'description', HOMEPAGE_SEO.metaDescription);
  upsertMeta('name', 'robots', 'index, follow');
  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:title', HOMEPAGE_SEO.title);
  upsertMeta('property', 'og:description', HOMEPAGE_SEO.metaDescription);
  upsertMeta('property', 'og:url', HOMEPAGE_SEO.canonical);
  upsertMeta('property', 'og:image', HOMEPAGE_SEO.ogImage);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', HOMEPAGE_SEO.title);
  upsertMeta('name', 'twitter:description', HOMEPAGE_SEO.metaDescription);
  upsertMeta('name', 'twitter:image', HOMEPAGE_SEO.ogImage);
  upsertCanonical(HOMEPAGE_SEO.canonical);
  upsertJsonLd(buildHomepageSchemas());
}

export function applySeoForLandingPage(page: SeoPageDefinition): void {
  if (typeof document === 'undefined') return;
  const pageUrl = `${SITE_URL}${page.path}`;
  document.title = page.title;
  upsertMeta('name', 'description', page.metaDescription);
  upsertMeta('name', 'keywords', page.keywords.join(', '));
  upsertMeta('name', 'robots', 'index, follow');
  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:title', page.title);
  upsertMeta('property', 'og:description', page.metaDescription);
  upsertMeta('property', 'og:url', pageUrl);
  upsertMeta('property', 'og:image', HOMEPAGE_SEO.ogImage);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', page.title);
  upsertMeta('name', 'twitter:description', page.metaDescription);
  upsertMeta('name', 'twitter:image', HOMEPAGE_SEO.ogImage);
  upsertCanonical(pageUrl);
  upsertJsonLd(buildLandingPageSchemas(page));
}
