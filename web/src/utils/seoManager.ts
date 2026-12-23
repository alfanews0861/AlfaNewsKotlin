/**
 * SEO Manager for Alfa News Telugu
 * Manages Dynamic Meta Tags, Social OpenGraph, and Schema.org JSON-LD Structured Data
 */

export interface SeoProps {
  title?: string;
  description?: string;
  keywords?: string;
  image?: string;
  url?: string;
  type?: 'website' | 'article';
  publishedTime?: string;
  modifiedTime?: string;
  author?: string;
  category?: string;
  breadcrumbs?: Array<{ name: string; url: string }>;
  tags?: string[];
  people?: string[];
  locations?: string[];
  organizations?: string[];
  language?: string;
  wordCount?: number;
  isAccessibleForFree?: boolean;
}

import { t } from './translations';
import type { LanguageCode } from '../data/editions';

function resolveSeoLocale(lang?: string): { htmlLang: string; ogLocale: string; inLanguage: string } {
  const code = String(lang || (typeof document !== 'undefined' ? document.documentElement.lang : '') || 'te')
    .trim()
    .toLowerCase();
  const localeMap: Record<string, { htmlLang: string; ogLocale: string; inLanguage: string }> = {
    hi: { htmlLang: 'hi', ogLocale: 'hi_IN', inLanguage: 'hi-IN' },
    pa: { htmlLang: 'pa', ogLocale: 'pa_IN', inLanguage: 'pa-IN' },
    gu: { htmlLang: 'gu', ogLocale: 'gu_IN', inLanguage: 'gu-IN' },
    ta: { htmlLang: 'ta', ogLocale: 'ta_IN', inLanguage: 'ta-IN' },
    kn: { htmlLang: 'kn', ogLocale: 'kn_IN', inLanguage: 'kn-IN' },
    ml: { htmlLang: 'ml', ogLocale: 'ml_IN', inLanguage: 'ml-IN' },
    mr: { htmlLang: 'mr', ogLocale: 'mr_IN', inLanguage: 'mr-IN' },
    bn: { htmlLang: 'bn', ogLocale: 'bn_IN', inLanguage: 'bn-IN' },
    or: { htmlLang: 'or', ogLocale: 'or_IN', inLanguage: 'or-IN' },
    as: { htmlLang: 'as', ogLocale: 'as_IN', inLanguage: 'as-IN' },
    ur: { htmlLang: 'ur', ogLocale: 'ur_IN', inLanguage: 'ur-IN' },
    en: { htmlLang: 'en', ogLocale: 'en_IN', inLanguage: 'en-IN' },
    te: { htmlLang: 'te', ogLocale: 'te_IN', inLanguage: 'te-IN' },
  };
  return localeMap[code] || localeMap.te;
}

export function updatePageSeo(props: SeoProps) {
  if (typeof document === 'undefined') return;

  const { htmlLang, ogLocale, inLanguage } = resolveSeoLocale(props.language);
  document.documentElement.lang = htmlLang;

  const siteName = htmlLang === 'te' ? 'ఆల్ఫా న్యూస్ | Alfa News' : 'Alfa News';
  const defaultDesc = 'Alfa News - ఆంధ్రప్రదేశ్, తెలంగాణ, ఉత్తరప్రదేశ్, పంజాబ్, ఉత్తరాఖండ్, గోవా, మణిపూర్, హిమాచల్ ప్రదేశ్, గుజరాత్ రాష్ట్రాల హైపర్ లోకల్ & జాతీయ వార్తలు.';
  const defaultImage = 'https://alfanews.app/app_icon.png';
  const defaultUrl = 'https://alfanews.app/';

  const finalTitle = props.title ? `${props.title} | ${siteName}` : siteName;
  const finalDesc = props.description || defaultDesc;
  const finalImage = props.image || defaultImage;
  const finalUrl = props.url || defaultUrl;
  const finalType = props.type || 'website';

  // 1. Title
  document.title = finalTitle;

  // 2. Helper to set or create meta tags
  const setMeta = (nameOrProperty: string, content: string, isProperty = false) => {
    const attr = isProperty ? 'property' : 'name';
    let el = document.querySelector(`meta[${attr}="${nameOrProperty}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, nameOrProperty);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  // Build comprehensive keywords combining tags, people, locations, and organizations
  const keywordSet = new Set<string>();
  if (props.category) keywordSet.add(props.category);
  if (props.tags) props.tags.forEach((t) => keywordSet.add(t.replace(/^#/, '')));
  if (props.people) props.people.forEach((p) => keywordSet.add(p));
  if (props.locations) props.locations.forEach((l) => keywordSet.add(l));
  if (props.organizations) props.organizations.forEach((o) => keywordSet.add(o));
  keywordSet.add('ఆల్ఫా న్యూస్');
  keywordSet.add('Alfa News');
  keywordSet.add('తెలుగు వార్తలు');
  keywordSet.add('Telugu News');
  if (props.keywords) {
    props.keywords.split(',').forEach((k) => keywordSet.add(k.trim()));
  }
  const finalKeywords = Array.from(keywordSet).filter(Boolean).join(', ');

  // Standard Meta Tags
  setMeta('description', finalDesc);
  if (finalKeywords) {
    setMeta('keywords', finalKeywords);
    if (props.type === 'article') {
      setMeta('news_keywords', finalKeywords);
    }
  }

  // Open Graph (Facebook, WhatsApp, LinkedIn)
  setMeta('og:site_name', 'Alfa News Telugu', true);
  setMeta('og:title', props.title || siteName, true);
  setMeta('og:description', finalDesc, true);
  setMeta('og:image', finalImage, true);
  setMeta('og:url', finalUrl, true);
  setMeta('og:type', finalType, true);
  setMeta('og:locale', ogLocale, true);

  // Twitter Card
  setMeta('twitter:card', 'summary_large_image');
  setMeta('twitter:title', props.title || siteName);
  setMeta('twitter:description', finalDesc);
  setMeta('twitter:image', finalImage);

  // Canonical Link
  let canonicalEl = document.querySelector('link[rel="canonical"]');
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', finalUrl);

  // 3. Schema.org JSON-LD structured data
  let schemaScript = document.getElementById('alfa-seo-schema') as HTMLScriptElement | null;
  if (!schemaScript) {
    schemaScript = document.createElement('script');
    schemaScript.id = 'alfa-seo-schema';
    schemaScript.type = 'application/ld+json';
    document.head.appendChild(schemaScript);
  }

  if (props.type === 'article') {
    const publisherName = htmlLang === 'te' ? 'Alfa News Telugu' : 'Alfa News';
    const articleSchema: any = {
      '@context': 'https://schema.org',
      '@type': 'NewsArticle',
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': finalUrl,
      },
      headline: props.title || publisherName,
      image: [finalImage],
      datePublished: props.publishedTime || new Date().toISOString(),
      dateModified: props.modifiedTime || props.publishedTime || new Date().toISOString(),
      author: {
        '@type': 'Organization',
        name: props.author || 'ఆల్ఫా న్యూస్ డెస్క్',
      },
      publisher: {
        '@type': 'NewsMediaOrganization',
        name: publisherName,
        url: 'https://alfanews.app',
        logo: {
          '@type': 'ImageObject',
          url: 'https://alfanews.app/app_icon.png',
        },
      },
      description: finalDesc,
      articleSection: props.category || 'వార్తలు',
      keywords: finalKeywords,
      inLanguage,
      isAccessibleForFree: props.isAccessibleForFree !== false,
      ...(typeof props.wordCount === 'number' && props.wordCount > 0 ? { wordCount: props.wordCount } : {}),
    };

    // Google Knowledge Graph & Discovery Entity Enrichment
    const aboutEntities: any[] = [];
    if (props.people && props.people.length > 0) {
      props.people.forEach((p) => {
        aboutEntities.push({
          '@type': 'Person',
          name: p,
        });
      });
    }
    if (props.locations && props.locations.length > 0) {
      props.locations.forEach((l) => {
        aboutEntities.push({
          '@type': 'Place',
          name: l,
        });
      });
    }
    if (props.organizations && props.organizations.length > 0) {
      props.organizations.forEach((o) => {
        aboutEntities.push({
          '@type': 'Organization',
          name: o,
        });
      });
    }

    if (aboutEntities.length > 0) {
      articleSchema.about = aboutEntities;
      articleSchema.mentions = aboutEntities;
    }

    if (props.locations && props.locations.length > 0) {
      articleSchema.contentLocation = {
        '@type': 'Place',
        name: props.locations[0],
      };
    }

    schemaScript.textContent = JSON.stringify(articleSchema);
  } else {
    const schemas: any[] = [
      {
        '@context': 'https://schema.org',
        '@type': 'NewsMediaOrganization',
        name: 'Alfa News Telugu',
        url: 'https://alfanews.app',
        logo: 'https://alfanews.app/app_icon.png',
        sameAs: [
          'https://play.google.com/store/apps/details?id=com.alfanews.telugu',
        ],
        potentialAction: {
          '@type': 'SearchAction',
          target: 'https://alfanews.app/?q={search_term_string}',
          'query-input': 'required name=search_term_string',
        },
      },
    ];

    if (props.breadcrumbs && props.breadcrumbs.length > 0) {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: props.breadcrumbs.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: item.name,
          item: item.url,
        })),
      });
    }

    schemaScript.textContent = JSON.stringify(schemas.length === 1 ? schemas[0] : schemas);
  }
}

export function updateHomeSeo(language: LanguageCode | string = 'te') {
  const lang = (String(language || 'te').toLowerCase() as LanguageCode);
  const title = lang === 'te'
    ? 'తాజా తెలుగు వార్తలు, బ్రేకింగ్ న్యూస్, జిల్లా వార్తలు'
    : `${t(lang, 'latest_news')} | ${t(lang, 'app_name')}`;
  const description = lang === 'te'
    ? 'ఆల్ఫా న్యూస్ తెలుగు - ఆంధ్రప్రదేశ్, తెలంగాణ సమగ్ర జిల్లా వార్తలు, బ్రేకింగ్ న్యూస్, ప్రత్యక్ష ప్రసారం, రాజకీయాలు, సినిమా, వినోదం మరియు ప్రత్యేక కథనాలు.'
    : `${t(lang, 'app_name')} - ${t(lang, 'latest_news')}, ${t(lang, 'district_news')}, ${t(lang, 'politics')}, ${t(lang, 'sports')}`;
  updatePageSeo({
    title,
    description,
    url: 'https://alfanews.app/',
    type: 'website',
    language: lang,
  });
}

export function updateCategorySeo(categoryName: string, path: string, language: LanguageCode | string = 'te') {
  const lang = (String(language || 'te').toLowerCase() as LanguageCode);
  const latestLabel = t(lang, 'latest_news');
  const appName = t(lang, 'app_name');
  const catTitle = `${categoryName} - ${latestLabel}`;
  const url = `https://alfanews.app${path}`;
  updatePageSeo({
    title: catTitle,
    description: lang === 'te'
      ? `${categoryName} కు సంబంధించిన సమగ్ర తాజా వార్తలు, బ్రేకింగ్ అప్‌డేట్స్ మరియు విశ్లేషణలు - ఆల్ఫా న్యూస్ తెలుగు.`
      : `${categoryName} - ${latestLabel} | ${appName}`,
    url: url,
    type: 'website',
    language: lang,
    category: categoryName,
    breadcrumbs: [
      { name: t(lang, 'home_tab'), url: 'https://alfanews.app/' },
      { name: categoryName, url: url },
    ],
  });
}

export function updateDistrictSeo(districtName: string, path: string, language: LanguageCode | string = 'te') {
  const lang = (String(language || 'te').toLowerCase() as LanguageCode);
  const latestLabel = t(lang, 'latest_news');
  const appName = t(lang, 'app_name');
  const distTitle = lang === 'te'
    ? `${districtName} జిల్లా తాజా వార్తలు`
    : `${districtName} - ${latestLabel}`;
  const url = `https://alfanews.app${path}`;
  updatePageSeo({
    title: distTitle,
    description: lang === 'te'
      ? `${districtName} జిల్లా సమగ్ర తాజా వార్తలు, మండల సమాచారం, తాజా సంఘటనలు మరియు ప్రత్యేక కథనాలు - ఆల్ఫా న్యూస్ తెలుగు.`
      : `${districtName} - ${latestLabel} | ${appName}`,
    url: url,
    type: 'website',
    language: lang,
    locations: [districtName],
    breadcrumbs: [
      { name: t(lang, 'home_tab'), url: 'https://alfanews.app/' },
      { name: t(lang, 'district_news'), url: 'https://alfanews.app/category/districts' },
      { name: districtName, url: url },
    ],
  });
}
