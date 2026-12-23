import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Heart,
  MessageSquare,
  Share2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { NewsPost, User } from '../../types';
import { getBodyFontClass, getCollectionForEdition, getHeadlineFontClass, resolveStateCode, getLocalizedText } from '../../data/editions';
import { FALLBACK_NEWS_IMAGE, formatRelativeTime, getPortalImageUrl } from './portalUtils';
import { updatePageSeo } from '../../utils/seoManager';
import { getNewsUrl } from '../../utils/router';
import CommentSection from '../CommentSection';
import PortalAdBanner from './PortalAdBanner';

interface DeepAnalysisArticleViewProps {
  post: NewsPost;
  currentUser: User | null;
  onBack: () => void;
  onSelectRelatedPost: (post: NewsPost) => void;
  relatedPosts: NewsPost[];
}

const LANG_NATIVE_LABELS: Record<string, string> = {
  te: 'తెలుగు',
  hi: 'हिन्दी',
  pa: 'ਪੰਜਾਬੀ',
  gu: 'ગુજરાતી',
  ta: 'தமிழ்',
  kn: 'ಕನ್ನಡ',
  ml: 'മലയാളം',
  mr: 'मराठी',
  bn: 'বাংলা',
  or: 'ଓଡ଼ିଆ',
  as: 'অসমীয়া',
  ur: 'اردو',
  en: 'English',
};

function isSafeHttpUrl(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Cleans legacy/accidental section labels and numeric prefixes from subheadings on display
 * (e.g. "Section 1: Context", "విభాగం 2 - వాస్తవాలు", "1. అసలు కారణం") while keeping genuine
 * numeric titles like "100 రోజుల్లో..." or "2026 బడ్జెట్...".
 */
function cleanDisplayHeading(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  let out = raw.trim();
  const labeledPrefixRe =
    /^(?:section|part|chapter|point|విభాగం|అధ్యాయం|భాగం|అంశం|విషయం|खंड|भाग|अध्याय|बिंदु|ਅਧਿਆਇ|ਭਾਗ|ਵਿਭਾਗ|વિભાગ|અધ્યાય|ભાગ|பகுதி|அத்தியாயம்|ವಿಭಾಗ|ಅಧ್ಯಾಯ|വിഭാഗം|അധ്യായം|অধ্যায়|বিভাগ|ଅଧ୍ୟାୟ|ବିଭାଗ|অধ্যায়)\s*[0-9౦-౯०-९০-৯੦-੯૦-૯௦-௯೦-೯൦-൯୦-୯ivxlcdm]*\s*[:\-–—./|]+\s*/i;
  out = out.replace(labeledPrefixRe, '');
  const bareNumberPrefixRe =
    /^\s*(?:\(?[0-9౦-౯०-९০-৯੦-੯૦-૯௦-௯೦-೯൦-൯୦-୯]{1,2}\s*[.):\-–—/|]+)\s*/;
  out = out.replace(bareNumberPrefixRe, '');
  out = out.replace(/^[:\-–—.|/]+\s*/, '').replace(/\s{2,}/g, ' ').trim();
  return out || raw.trim();
}

/**
 * Splits a bullet formatted as "Lead Phrase: explanation" so the lead phrase renders bold
 * inside editorial highlight boxes.
 */
function renderFormattedBullet(raw: string): React.ReactNode {
  const text = String(raw || '').replace(/^[•\-–—*]\s*/, '').trim();
  const colonIdx = text.indexOf(':');
  if (colonIdx > 1 && colonIdx <= 48 && colonIdx < text.length - 4) {
    const lead = text.slice(0, colonIdx).trim();
    const rest = text.slice(colonIdx + 1).trim();
    return (
      <>
        <strong className="da-bold text-stone-950">{lead}:</strong>{' '}
        <span className="text-stone-800">{rest}</span>
      </>
    );
  }
  return <span className="text-stone-800">{text}</span>;
}

interface SourceBacklink {
  name: string;
  domain: string;
  url: string;
  title?: string;
}

const OUTLET_ALIASES: Array<{ match: string[]; aliases: string[] }> = [
  { match: ['eenadu'], aliases: ['ఈనాడు', 'Eenadu'] },
  { match: ['sakshi'], aliases: ['సాక్షి', 'Sakshi'] },
  { match: ['andhrajyothy', 'andhra jyothy'], aliases: ['ఆంధ్రజ్యోతి', 'Andhra Jyothy', 'Andhrajyothy'] },
  { match: ['ntnews', 'namasthe telangana'], aliases: ['నమస్తే తెలంగాణ', 'Namasthe Telangana'] },
  { match: ['tv9telugu', 'tv9'], aliases: ['టీవీ9', 'TV9 Telugu', 'TV9'] },
  { match: ['ntvtelugu', 'ntv'], aliases: ['ఎన్‌టీవీ', 'NTV'] },
  { match: ['thehindu', 'the hindu'], aliases: ['ది హిందూ', 'The Hindu'] },
  { match: ['indianexpress', 'indian express'], aliases: ['ఇండియన్ ఎక్స్‌ప్రెస్', 'Indian Express'] },
  { match: ['timesofindia', 'times of india'], aliases: ['టైమ్స్ ఆఫ్ ఇండియా', 'Times of India'] },
  { match: ['deccanchronicle', 'deccan chronicle'], aliases: ['డెక్కన్ క్రానికల్', 'Deccan Chronicle'] },
  { match: ['thenewsminute', 'the news minute'], aliases: ['ది న్యూస్ మినిట్', 'The News Minute'] },
  { match: ['ndtv'], aliases: ['ఎన్‌డీటీవీ', 'NDTV'] },
  { match: ['scroll.in', 'scroll'], aliases: ['స్క్రోల్', 'Scroll'] },
  { match: ['altnews', 'alt news'], aliases: ['ఆల్ట్ న్యూస్', 'Alt News'] },
  { match: ['boomlive', 'boom'], aliases: ['బూమ్ లైవ్', 'BOOM'] },
  { match: ['factly'], aliases: ['ఫ్యాక్ట్లీ', 'Factly'] },
  { match: ['pib.gov.in', 'pib'], aliases: ['పీఐబీ', 'PIB'] },
  { match: ['rbi.org.in', 'rbi'], aliases: ['ఆర్‌బీఐ', 'RBI'] },
  { match: ['cag.gov.in', 'cag'], aliases: ['కాగ్', 'CAG'] },
  { match: ['sansad.in', 'sansad'], aliases: ['పార్లమెంట్', 'Sansad'] },
];

function getCleanHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

function getSourceAliases(src: SourceBacklink): string[] {
  const hay = `${src.name} ${src.domain}`.toLowerCase();
  const extra: string[] = [];
  for (const entry of OUTLET_ALIASES) {
    if (entry.match.some((m) => hay.includes(m))) {
      extra.push(...entry.aliases);
    }
  }
  const cleanName = src.name.replace(/\s*\(Official\)\s*/i, '').trim();
  if (cleanName.length >= 3 && !cleanName.includes('[object')) {
    extra.push(cleanName);
  }
  return Array.from(new Set(extra.filter((a) => a.length >= 3)));
}

function matchSourceForLabel(label: string, sources: SourceBacklink[]): SourceBacklink | undefined {
  const low = String(label || '').toLowerCase();
  if (!low) return undefined;
  return sources.find((src) => {
    const cleanName = src.name.replace(/\s*\(Official\)\s*/i, '').trim().toLowerCase();
    const domBase = src.domain.split('.')[0]?.toLowerCase() || '';
    if (cleanName.length >= 3 && (low.includes(cleanName) || cleanName.includes(low))) return true;
    if (domBase.length >= 3 && low.includes(domBase)) return true;
    return getSourceAliases(src).some((alias) => low.includes(alias.toLowerCase()));
  });
}

function linkifyParagraphSources(
  paragraph: string,
  sources: SourceBacklink[],
  linkedUrls: Set<string>
): React.ReactNode {
  if (!paragraph || sources.length === 0) return paragraph;
  const parts: Array<string | React.ReactNode> = [paragraph];

  for (const src of sources) {
    if (linkedUrls.has(src.url)) continue;
    const aliases = getSourceAliases(src);
    let matched = false;

    for (let i = 0; i < parts.length && !matched; i++) {
      const chunk = parts[i];
      if (typeof chunk !== 'string') continue;

      for (const alias of aliases) {
        const idx = chunk.toLowerCase().indexOf(alias.toLowerCase());
        if (idx >= 0) {
          const before = chunk.slice(0, idx);
          const hit = chunk.slice(idx, idx + alias.length);
          const after = chunk.slice(idx + alias.length);
          const linkNode = (
            <a
              key={`${src.url}-${idx}`}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              title={src.title ? `${src.name} — ${src.title}` : src.name}
              className="da-semibold text-red-800 underline decoration-red-300 underline-offset-4 hover:decoration-red-700 hover:text-red-900 transition-colors"
            >
              {hit}
            </a>
          );
          parts.splice(i, 1, before, linkNode, after);
          linkedUrls.add(src.url);
          matched = true;
          break;
        }
      }
    }
  }

  return parts.length === 1 ? paragraph : parts;
}

export const DeepAnalysisArticleView: React.FC<DeepAnalysisArticleViewProps> = ({
  post,
  currentUser,
  onBack,
  onSelectRelatedPost,
  relatedPosts,
}) => {
  const analysis = post.analysis!;
  const primaryLang = (analysis.primaryLanguage || post.language || 'en').toLowerCase();
  const hasSeparateEnglish = primaryLang !== 'en' && Boolean(analysis.english?.sections?.length);

  const [viewMode, setViewMode] = useState<'native' | 'english'>('native');
  const [tocOpen, setTocOpen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [likeCount, setLikeCount] = useState(post.likes || 0);
  const [isLiked, setIsLiked] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [readProgress, setReadProgress] = useState(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const activeEdition = viewMode === 'english' && hasSeparateEnglish ? analysis.english : analysis.native;
  const activeLang = viewMode === 'english' && hasSeparateEnglish ? 'en' : primaryLang;
  const isRtl = activeLang === 'ur';
  const headlineFont = getHeadlineFontClass(activeLang as any);
  const bodyFont = getBodyFontClass(activeLang as any);
  const proseClass = activeLang === 'en' ? 'da-prose-en' : activeLang === 'te' ? 'da-prose' : bodyFont;

  const cleanedSections = useMemo(
    () =>
      (activeEdition.sections || []).map((sec) => ({
        ...sec,
        heading: cleanDisplayHeading(sec.heading),
      })),
    [activeEdition.sections]
  );

  const image = post.mediaUrl && !heroImgFailed
    ? getPortalImageUrl(post.mediaUrl, 960, FALLBACK_NEWS_IMAGE)
    : '';
  const articleUrl = `https://alfanews.app${getNewsUrl(post)}`;
  const deskByline = activeLang === 'en' ? analysis.deskBylineEn : analysis.deskBylineNative;
  const stanceLabel = activeLang === 'en' ? analysis.stanceLabelEn : analysis.stanceLabelNative;
  const editionSlotLabel = analysis.editionSlot === 'afternoon_1pm'
    ? (activeLang === 'te' ? 'మధ్యాహ్నం 1:00 ఎడిషన్' : 'Afternoon Edition · 1:00 PM IST')
    : (activeLang === 'te' ? 'రాత్రి 8:00 ఎడిషన్' : 'Evening Edition · 8:00 PM IST');

  const publishedIso = useMemo(() => {
    const ms = typeof post.timestamp === 'number' ? post.timestamp : Date.now();
    return new Date(ms).toISOString();
  }, [post.timestamp]);

  useEffect(() => {
    setHeroImgFailed(false);
  }, [post.id]);

  // GPU-composited scroll progress indicator
  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setReadProgress(0);
        return;
      }
      setReadProgress(Math.min(1, Math.max(0, scrollTop / docHeight)));
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [post.id, viewMode]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    updatePageSeo({
      title: activeEdition.headline,
      description: activeEdition.deck.slice(0, 160),
      image: image || 'https://alfanews.app/app_icon.png',
      url: articleUrl,
      type: 'article',
      language: activeLang,
      publishedTime: publishedIso,
      modifiedTime: publishedIso,
      author: deskByline,
      category: post.category || post.state || 'Analysis',
      tags: Array.isArray(post.tags) ? post.tags : [],
      people: Array.isArray(post.entities?.people) ? post.entities.people : [],
      locations: Array.isArray(post.entities?.locations) ? post.entities.locations : [],
      organizations: Array.isArray(post.entities?.organizations) ? post.entities.organizations : [],
      wordCount: activeEdition.wordCount,
      isAccessibleForFree: true,
    });
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, [
    post.id,
    activeLang,
    activeEdition.headline,
    activeEdition.deck,
    activeEdition.wordCount,
    articleUrl,
    deskByline,
    image,
    post.category,
    post.state,
    publishedIso,
  ]);

  const plainReadText = useMemo(() => {
    const chunks = [
      activeEdition.headline,
      activeEdition.deck,
      ...cleanedSections.flatMap((s) => [s.heading, ...s.paragraphs]),
      activeEdition.editorialVerdict,
    ];
    return chunks.filter(Boolean).join('. ');
  }, [activeEdition, cleanedSections]);

  const toggleSpeech = () => {
    if (!('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(plainReadText);
    utterance.lang = activeLang === 'en' ? 'en-IN' : `${activeLang}-IN`;
    utterance.rate = 0.94;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
    setIsSpeaking(true);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(articleUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShareWhatsApp = () => {
    const text = `*${activeEdition.headline}*\n\n${activeEdition.deck}\n\n${articleUrl}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const labels = activeLang === 'te'
    ? {
        back: 'వెనుకకు',
        home: 'హోమ్',
        specialStory: 'ప్రత్యేక కథనం',
        takeaways: 'ఒక్క చూపులో ముఖ్య అంశాలు',
        subpointsTitle: 'ప్రధాన అంశాలు',
        toc: 'ఈ కథనంలో చదవండి',
        dataTitle: 'గణాంకాలు & వాస్తవాలు',
        verdictTitle: 'ఎడిటోరియల్ తీర్పు',
        impactTitle: 'ప్రజలపై ప్రత్యక్ష ప్రభావం',
        sourcesTitle: 'సమీక్షించిన అధికారిక & వార్తా వనరులు',
        listen: 'వినండి',
        stop: 'ఆపండి',
        copy: 'లింక్ కాపీ',
        copied: 'కాపీ అయింది',
        share: 'షేర్',
        words: 'పదాలు',
        minRead: 'నిమిషాల పఠనం',
        related: 'మరిన్ని వార్తలు',
        comments: 'కామెంట్లు',
      }
    : {
        back: 'Back',
        home: 'Home',
        specialStory: 'Special Report',
        takeaways: 'At a Glance — Key Takeaways',
        subpointsTitle: 'Key Highlights',
        toc: 'Inside This Analysis',
        dataTitle: 'Verified Numbers & Ground Reality',
        verdictTitle: 'Editorial Verdict',
        impactTitle: 'Who Gains, Who Pays — Public Impact',
        sourcesTitle: 'Official Records & Sources Reviewed',
        listen: 'Listen',
        stop: 'Stop',
        copy: 'Copy Link',
        copied: 'Copied',
        share: 'Share',
        words: 'words',
        minRead: 'min read',
        related: 'Related Coverage',
        comments: 'Comments',
      };

  const isPositive = analysis.stance === 'positive';
  const isNegative = analysis.stance === 'negative';
  const stanceTextColor = isPositive
    ? 'text-emerald-800'
    : isNegative
      ? 'text-red-800'
      : 'text-slate-700';
  const verdictSurface = isPositive
    ? 'bg-emerald-50/70 border-y-2 border-emerald-700'
    : isNegative
      ? 'bg-red-50/60 border-y-2 border-red-700'
      : 'bg-[#F4F6F9] border-y-2 border-slate-700';

  const safeSources: SourceBacklink[] = useMemo(() => {
    const rawList: Array<any> = [
      ...(Array.isArray(analysis.sources) ? analysis.sources : []),
      ...(Array.isArray(post.sources) ? post.sources : []),
    ];
    if (rawList.length === 0 && isSafeHttpUrl(post.originalUrl)) {
      rawList.push({
        name: getCleanHostname(post.originalUrl!) || 'Original Source',
        domain: getCleanHostname(post.originalUrl!),
        url: post.originalUrl!,
      });
    }
    const seen = new Set<string>();
    const out: SourceBacklink[] = [];
    for (const s of rawList) {
      const url = String(s?.url || '').trim();
      if (!isSafeHttpUrl(url) || seen.has(url)) continue;
      seen.add(url);
      const host = getCleanHostname(url);
      const cleanDomain = String(s?.domain || '').trim();
      const displayDomain = cleanDomain && cleanDomain !== 'web' && cleanDomain !== 'news.google.com'
        ? cleanDomain.replace(/^www\./, '')
        : host;
      const rawName = String(s?.name || '').trim();
      const displayName = rawName && !rawName.includes('[object') ? rawName : (displayDomain || 'Verified Source');
      out.push({
        name: displayName,
        domain: displayDomain,
        url,
        title: s?.title ? String(s.title).trim() : undefined,
      });
    }
    return out;
  }, [analysis.sources, post.sources, post.originalUrl]);

  return (
    <article
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`deep-analysis-article w-full bg-white border border-stone-200 rounded-xl overflow-hidden ${proseClass}`}
      itemScope
      itemType="https://schema.org/NewsArticle"
    >
      {/* Thin GPU-composited reading progress bar */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-[3px] z-50 bg-transparent pointer-events-none"
      >
        <div
          className="h-full bg-red-700 origin-left transition-transform duration-100 ease-out"
          style={{ transform: `scaleX(${readProgress})` }}
        />
      </div>

      {/* Top Breadcrumb & Language Bar */}
      <div className="px-5 sm:px-8 py-3.5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3 bg-[#FAF7F2]">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-stone-600 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-stone-800 hover:text-red-700 transition-colors shrink-0 da-semibold whitespace-nowrap min-h-[36px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{labels.home}</span>
          </button>
          <span className="text-stone-400" aria-hidden="true">·</span>
          <span className="text-stone-900 da-semibold truncate">{post.state || post.location}</span>
          <span className="text-stone-400 hidden sm:inline" aria-hidden="true">·</span>
          <span className="text-stone-600 truncate hidden sm:inline">{post.category}</span>
        </div>

        {/* Clean Two-State Bilingual Switcher */}
        {hasSeparateEnglish && (
          <div className="inline-flex border border-stone-300 rounded-md overflow-hidden bg-white text-xs shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('native')}
              className={`px-3.5 py-2 transition-colors da-semibold whitespace-nowrap min-h-[36px] ${
                viewMode === 'native'
                  ? 'bg-stone-900 text-white'
                  : 'text-stone-700 hover:bg-stone-100'
              }`}
            >
              {LANG_NATIVE_LABELS[primaryLang] || primaryLang.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('english')}
              className={`px-3.5 py-2 transition-colors border-l border-stone-300 da-semibold whitespace-nowrap min-h-[36px] ${
                viewMode === 'english'
                  ? 'bg-stone-900 text-white'
                  : 'text-stone-700 hover:bg-stone-100'
              }`}
            >
              English
            </button>
          </div>
        )}
      </div>

      {/* Main Editorial Header */}
      <header className="px-5 sm:px-8 md:px-12 pt-8 sm:pt-10 pb-6 max-w-[74ch] mx-auto">
        <div className="text-xs sm:text-[13px] mb-3.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="da-kicker text-red-700">{labels.specialStory}</span>
          <span className="text-stone-300" aria-hidden="true">·</span>
          <span className={`da-semibold ${stanceTextColor}`}>{stanceLabel}</span>
          <span className="text-stone-300" aria-hidden="true">·</span>
          <span className="text-stone-600">{editionSlotLabel}</span>
        </div>

        <h1
          itemProp="headline"
          className="da-headline text-[1.7rem] sm:text-[2.15rem] md:text-[2.5rem] text-stone-950 leading-[1.24] tracking-tight mb-4"
        >
          {activeEdition.headline}
        </h1>

        <p className="text-[17px] sm:text-[19px] text-stone-700 leading-[1.68] mb-6">
          {activeEdition.deck}
        </p>

        {/* Clean Metadata Strip & Reader Actions */}
        <div className="py-3.5 border-y border-stone-200 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-stone-600">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
            <span className="da-bold text-stone-900" itemProp="author">
              {deskByline}
            </span>
            <span className="text-stone-300" aria-hidden="true">·</span>
            <time itemProp="datePublished" dateTime={publishedIso}>
              {formatRelativeTime(post.timestamp, activeLang)}
            </time>
            <span className="text-stone-300" aria-hidden="true">·</span>
            <span>{activeEdition.readingTimeMinutes} {labels.minRead}</span>
            <span className="text-stone-300 hidden sm:inline" aria-hidden="true">·</span>
            <span className="hidden sm:inline">{activeEdition.wordCount.toLocaleString()} {labels.words}</span>
            {safeSources.length > 0 && (
              <>
                <span className="text-stone-300" aria-hidden="true">·</span>
                <a
                  href="#article-sources"
                  className="da-semibold text-red-700 hover:underline underline-offset-2 whitespace-nowrap"
                >
                  {safeSources.length} {activeLang === 'te' ? 'మూలాలు' : 'sources'} ↓
                </a>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSpeech}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-stone-200 hover:bg-stone-100 text-stone-800 text-xs da-semibold transition-colors whitespace-nowrap min-h-[38px]"
            >
              {isSpeaking ? <VolumeX className="w-3.5 h-3.5 text-red-700" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{isSpeaking ? labels.stop : labels.listen}</span>
            </button>
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-stone-200 hover:bg-stone-100 text-stone-800 text-xs da-semibold transition-colors whitespace-nowrap min-h-[38px]"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{labels.share}</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-stone-200 hover:bg-stone-100 text-stone-800 text-xs da-semibold transition-colors whitespace-nowrap min-h-[38px]"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Bookmark className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? labels.copied : labels.copy}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Editorial Visual */}
      {image && (
        <figure className="px-5 sm:px-8 md:px-12 pb-8 max-w-[82ch] mx-auto">
          <div className="aspect-[16/9] w-full overflow-hidden rounded-lg bg-stone-100 border border-stone-200">
            <img
              itemProp="image"
              src={image}
              alt={activeEdition.headline}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
              onError={() => setHeroImgFailed(true)}
            />
          </div>
        </figure>
      )}

      {/* Main Long-Form Prose Container */}
      <div className="px-5 sm:px-8 md:px-12 pb-12 max-w-[74ch] mx-auto">
        {/* Highlight Box 1: Key Takeaways (Warm Archival Broadsheet Box) */}
        {activeEdition.keyTakeaways?.length > 0 && (
          <section
            aria-label={labels.takeaways}
            className="mb-9 p-5 sm:p-7 bg-[#FAF7F2] border border-stone-200 border-t-2 border-t-red-700 rounded-md"
          >
            <h2 className="da-kicker text-[15px] sm:text-base text-red-800 pb-3 mb-4 border-b border-stone-200/90">
              {labels.takeaways}
            </h2>
            <ul className="space-y-3.5 text-[15.5px] sm:text-[16.5px] leading-[1.72]">
              {activeEdition.keyTakeaways.map((item, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-2.5 w-2 h-2 shrink-0 bg-red-700 rounded-[1px]"
                  />
                  <span className="flex-1">{renderFormattedBullet(item)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Collapsible Unnumbered Section Index */}
        {cleanedSections.length > 2 && (
          <nav className="mb-9 border-y border-stone-200 py-3.5">
            <button
              type="button"
              onClick={() => setTocOpen((v) => !v)}
              className="w-full flex items-center justify-between text-xs sm:text-sm da-semibold text-stone-800 hover:text-stone-950 min-h-[36px]"
            >
              <span>{labels.toc} ({cleanedSections.length})</span>
              {tocOpen ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
            </button>
            {tocOpen && (
              <ul className="mt-3 space-y-2.5 pt-2 border-t border-stone-100 text-sm sm:text-[15px] text-stone-700">
                {cleanedSections.map((sec) => (
                  <li key={sec.id} className="flex items-start gap-2.5">
                    <span aria-hidden="true" className="mt-2 w-1.5 h-1.5 shrink-0 bg-stone-400 rounded-[1px]" />
                    <a
                      href={`#${sec.id}`}
                      onClick={() => setTocOpen(false)}
                      className="da-semibold hover:text-red-700 hover:underline underline-offset-2"
                    >
                      {sec.heading}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </nav>
        )}

        {/* Body Sections with Broadsheet Typography & Callout Boxes */}
        <div itemProp="articleBody" className="space-y-11 text-stone-800">
          {(() => {
            const linkedInlineUrls = new Set<string>();
            return cleanedSections.map((sec, idx) => (
            <React.Fragment key={sec.id}>
              <section id={sec.id} className="scroll-mt-24">
                <h2 className="da-subheading text-[21px] sm:text-[25px] text-stone-950 leading-[1.35] mb-5 pb-2.5 border-b border-stone-200">
                  {sec.heading}
                </h2>

                <div className="space-y-5 text-[17px] sm:text-[18px] leading-[1.86]">
                  {sec.paragraphs.map((p, pIdx) => {
                    const isOpeningLead = idx === 0 && pIdx === 0;
                    return (
                      <p
                        key={pIdx}
                        className={
                          isOpeningLead
                            ? 'text-[18.5px] sm:text-[20px] leading-[1.78] text-stone-950'
                            : 'text-stone-800'
                        }
                      >
                        {linkifyParagraphSources(p, safeSources, linkedInlineUrls)}
                      </p>
                    );
                  })}
                </div>

                {/* Highlight Box 2: Section Subpoints Callout Box */}
                {sec.subpoints && sec.subpoints.length > 0 && (
                  <aside
                    aria-label={labels.subpointsTitle}
                    className="mt-7 p-5 sm:p-6 bg-stone-50 border border-stone-200 border-t-2 border-t-stone-800 rounded-md"
                  >
                    <h3 className="da-kicker text-[13.5px] sm:text-sm text-stone-900 mb-3.5 pb-2 border-b border-stone-200/80">
                      {labels.subpointsTitle}
                    </h3>
                    <ul className="space-y-3 text-[15.5px] sm:text-[16px] leading-[1.72]">
                      {sec.subpoints.map((pt, ptIdx) => (
                        <li key={ptIdx} className="flex items-start gap-3">
                          <span
                            aria-hidden="true"
                            className="mt-2.5 w-1.5 h-1.5 shrink-0 bg-stone-800 rounded-[1px]"
                          />
                          <span className="flex-1">{renderFormattedBullet(pt)}</span>
                        </li>
                      ))}
                    </ul>
                  </aside>
                )}
              </section>

              {/* Generously Spaced Ad Slot after Section 1 */}
              {idx === 0 && (
                <div className="py-3">
                  <PortalAdBanner slot="7964147976" format="auto" variant="in-article" />
                </div>
              )}

              {/* Highlight Box 3: Structured Data Points Matrix */}
              {idx === 1 && activeEdition.dataPoints?.length > 0 && (
                <section className="my-10 p-5 sm:p-7 bg-[#F7F4EE] border border-stone-200 rounded-md">
                  <h2 className="da-subheading text-[18px] sm:text-[20px] text-stone-950 mb-5 pb-2.5 border-b border-stone-300/70">
                    {labels.dataTitle}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {activeEdition.dataPoints.map((dp, dpIdx) => (
                      <div key={dpIdx} className="p-4 sm:p-5 bg-white border border-stone-200 rounded-md">
                        <div className="text-xs sm:text-[13px] da-semibold text-stone-600 mb-1.5">
                          {dp.label}
                        </div>
                        <div className="da-stat-value text-2xl sm:text-[27px] text-red-800 leading-tight mb-2">
                          {dp.value}
                        </div>
                        {dp.context && (
                          <p className="text-[13.5px] sm:text-sm text-stone-700 leading-relaxed">
                            {dp.context}
                          </p>
                        )}
                        {dp.source && (() => {
                          const matchedSrc = matchSourceForLabel(dp.source, safeSources);
                          return (
                            <div className="mt-2.5 pt-2 border-t border-stone-100 text-[11.5px] text-stone-500">
                              {matchedSrc ? (
                                <a
                                  href={matchedSrc.url}
                                  target="_blank"
                                  rel="noopener noreferrer nofollow"
                                  className="inline-flex items-center gap-1 da-semibold text-red-700 hover:underline underline-offset-2"
                                >
                                  <span>{dp.source}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                </a>
                              ) : (
                                <span>{dp.source}</span>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Generously Spaced Ad Slot after Section 3 */}
              {idx === 2 && cleanedSections.length >= 4 && (
                <div className="py-3">
                  <PortalAdBanner slot="7964147976" format="auto" variant="in-article" />
                </div>
              )}
            </React.Fragment>
            ));
          })()}
        </div>

        {/* Highlight Box 4: Stakeholder & Public Impact Box */}
        {activeEdition.stakeholderImpact && activeEdition.stakeholderImpact.length > 0 && (
          <section
            aria-label={labels.impactTitle}
            className="mt-10 p-5 sm:p-7 bg-[#F4F6F9] border border-slate-200 border-t-2 border-t-slate-700 rounded-md"
          >
            <h2 className="da-subheading text-[17px] sm:text-[19px] text-slate-950 mb-4 pb-2 border-b border-slate-200">
              {labels.impactTitle}
            </h2>
            <ul className="space-y-3 text-[15.5px] sm:text-[16.5px] leading-[1.72]">
              {activeEdition.stakeholderImpact.map((line, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-2.5 w-2 h-2 shrink-0 bg-slate-700 rounded-[1px]"
                  />
                  <span className="flex-1">{renderFormattedBullet(line)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Highlight Box 5: Authoritative Editorial Verdict Pull-Quote */}
        {activeEdition.editorialVerdict && (
          <blockquote
            aria-label={labels.verdictTitle}
            className={`mt-10 px-6 sm:px-8 py-7 sm:py-8 ${verdictSurface}`}
          >
            <div className={`da-kicker text-xs sm:text-[13px] mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 ${stanceTextColor}`}>
              <span>{labels.verdictTitle}</span>
              <span aria-hidden="true">·</span>
              <span>{stanceLabel}</span>
            </div>
            <p className="da-semibold text-[18px] sm:text-[20px] leading-[1.75] text-stone-950">
              “{activeEdition.editorialVerdict}”
            </p>
          </blockquote>
        )}

        {/* Prominent Cited Regional & Official Sources / Backlinks Box */}
        {safeSources.length > 0 && (
          <section
            id="article-sources"
            aria-label={labels.sourcesTitle}
            className="mt-10 p-5 sm:p-7 bg-[#FAF7F2] border border-stone-200 border-t-2 border-t-stone-800 rounded-md scroll-mt-24"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-200">
              <h2 className="da-kicker text-sm sm:text-[15px] text-stone-900">
                {labels.sourcesTitle}
              </h2>
              <span className="text-xs text-stone-600 tabular-nums">
                {safeSources.length} {activeLang === 'te' ? 'రిఫరెన్స్ లింకులు' : 'verified links'}
              </span>
            </div>
            <ul className="space-y-3">
              {safeSources.map((src, idx) => (
                <li key={idx}>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="flex items-start justify-between gap-3 p-3.5 bg-white border border-stone-200 rounded-md hover:border-red-300 hover:bg-red-50/30 transition-colors group"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-0.5">
                        <span className="da-bold text-sm text-stone-950 group-hover:text-red-800">
                          {src.name}
                        </span>
                        {src.domain && (
                          <span className="text-[11.5px] text-stone-500 truncate">
                            {src.domain}
                          </span>
                        )}
                      </div>
                      {src.title && (
                        <p className="text-[13px] sm:text-sm text-stone-700 leading-snug line-clamp-2">
                          {src.title}
                        </p>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs da-semibold text-red-700 shrink-0 mt-0.5 whitespace-nowrap">
                      <span>{activeLang === 'te' ? 'చదవండి' : 'Open'}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Engagement Footer */}
        <div className="mt-9 pt-5 border-t border-stone-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setIsLiked((v) => !v);
                setLikeCount((c) => (isLiked ? Math.max(0, c - 1) : c + 1));
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md border text-xs sm:text-sm da-semibold transition-colors min-h-[40px] ${
                isLiked
                  ? 'border-red-300 bg-red-50 text-red-700'
                  : 'border-stone-200 hover:bg-stone-100 text-stone-800'
              }`}
            >
              <Heart className={`w-4 h-4 ${isLiked ? 'fill-red-600 text-red-600' : ''}`} />
              <span className="tabular-nums">{likeCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowComments((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-stone-200 hover:bg-stone-100 text-stone-800 text-xs sm:text-sm da-semibold transition-colors min-h-[40px]"
            >
              <MessageSquare className="w-4 h-4" />
              <span>{labels.comments}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="text-xs sm:text-sm da-bold text-red-700 hover:underline underline-offset-2 inline-flex items-center gap-1.5 min-h-[40px]"
          >
            <Share2 className="w-4 h-4" />
            <span>{labels.share}</span>
          </button>
        </div>

        {showComments && (
          <div className="mt-6">
            <CommentSection
              postId={post.id}
              collectionName={getCollectionForEdition(resolveStateCode(post.stateCode || post.state, post.district) || 'AP', primaryLang as any)}
              initialCommentCount={post.comments || 0}
              currentUser={currentUser}
              onClose={() => setShowComments(false)}
              onCommentPosted={() => {}}
              onLoginRequest={() => {}}
            />
          </div>
        )}
      </div>

      {/* Bottom Ad Banner + Related Coverage */}
      <div className="px-5 sm:px-8 md:px-12 pb-10 border-t border-stone-200 pt-8 bg-stone-50/50">
        <PortalAdBanner slot="7964147976" format="auto" variant="in-feed" className="mb-8" />

        {relatedPosts.length > 0 && (
          <section>
            <h3 className="da-subheading text-lg text-stone-950 mb-4">
              {labels.related}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {relatedPosts.slice(0, 3).map((rp) => {
                const rpHeadline = getLocalizedText(rp.headline, activeLang as any);
                const rpImg = getPortalImageUrl(rp.mediaUrl || rp.mediaUrls?.[0], 640, FALLBACK_NEWS_IMAGE);
                return (
                  <button
                    key={rp.id}
                    type="button"
                    onClick={() => onSelectRelatedPost(rp)}
                    className="text-left bg-white border border-stone-200 rounded-lg overflow-hidden hover:border-stone-400 transition-colors group"
                  >
                    <div className="aspect-[16/9] w-full overflow-hidden bg-stone-100">
                      <img
                        src={rpImg}
                        alt={rpHeadline}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_NEWS_IMAGE;
                        }}
                      />
                    </div>
                    <div className="p-3.5">
                      <div className="text-[11px] text-stone-500 mb-1">
                        {formatRelativeTime(rp.timestamp, activeLang)}
                      </div>
                      <h4 className={`${headlineFont} text-sm text-stone-900 group-hover:text-red-700 line-clamp-2 leading-snug`}>
                        {rpHeadline}
                      </h4>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </article>
  );
};

export default DeepAnalysisArticleView;
