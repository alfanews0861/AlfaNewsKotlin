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

  const activeEdition = viewMode === 'english' && hasSeparateEnglish ? analysis.english : analysis.native;
  const activeLang = viewMode === 'english' && hasSeparateEnglish ? 'en' : primaryLang;
  const isRtl = activeLang === 'ur';
  const headlineFont = getHeadlineFontClass(activeLang as any);
  const bodyFont = getBodyFontClass(activeLang as any);

  const image = post.mediaUrl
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
      ...activeEdition.sections.flatMap((s) => [s.heading, ...s.paragraphs]),
      activeEdition.editorialVerdict,
    ];
    return chunks.filter(Boolean).join('. ');
  }, [activeEdition]);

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
        takeaways: 'ప్రధాన అంశాలు',
        toc: 'ఈ విశ్లేషణలో',
        dataTitle: 'ముఖ్యాంశాలు & గణాంకాలు',
        verdictTitle: 'ఎడిటోరియల్ ముగింపు',
        impactTitle: 'ప్రజలపై ప్రభావం',
        sourcesTitle: 'సమీక్షించిన వార్తా వనరులు',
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
        takeaways: 'Key Takeaways',
        toc: 'In This Analysis',
        dataTitle: 'Key Data Points & Ground Reality',
        verdictTitle: 'Editorial Verdict',
        impactTitle: 'Stakeholder & Public Impact',
        sourcesTitle: 'Sources Reviewed by Our Desk',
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

  const stanceTextColor = analysis.stance === 'positive'
    ? 'text-emerald-800'
    : 'text-red-800';

  const stanceSurface = analysis.stance === 'positive'
    ? 'bg-emerald-50/60 border-emerald-200'
    : 'bg-red-50/60 border-red-200';

  const safeSources = useMemo(
    () => (Array.isArray(analysis.sources) ? analysis.sources.filter((s) => isSafeHttpUrl(s?.url)) : []),
    [analysis.sources]
  );

  return (
    <article
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`w-full bg-white border border-stone-200 rounded-xl overflow-hidden ${bodyFont}`}
      itemScope
      itemType="https://schema.org/NewsArticle"
    >
      {/* Top Breadcrumb & Language Bar */}
      <div className="px-5 sm:px-8 py-3.5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3 bg-stone-50/70">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-stone-600 min-w-0">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-stone-700 hover:text-red-700 transition-colors shrink-0 font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{labels.home}</span>
          </button>
          <span className="text-stone-400">·</span>
          <span className="text-stone-900 font-medium truncate">{post.state || post.location}</span>
          <span className="text-stone-400 hidden sm:inline">·</span>
          <span className="text-stone-600 truncate hidden sm:inline">{post.category}</span>
        </div>

        {/* Clean Two-State Bilingual Switcher */}
        {hasSeparateEnglish && (
          <div className="inline-flex border border-stone-300 rounded-md overflow-hidden bg-white text-xs font-semibold shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('native')}
              className={`px-3 py-1.5 transition-colors ${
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
              className={`px-3 py-1.5 transition-colors border-l border-stone-300 ${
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
      <div className="px-5 sm:px-8 md:px-12 pt-8 pb-6 max-w-[74ch] mx-auto">
        <div className={`text-xs uppercase tracking-[0.14em] font-semibold mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 ${stanceTextColor}`}>
          <span>{stanceLabel}</span>
          <span className="text-stone-300">·</span>
          <span className="text-stone-600">{post.state || post.location}</span>
          <span className="text-stone-300">·</span>
          <span className="text-stone-600">{editionSlotLabel}</span>
        </div>

        <h1
          itemProp="headline"
          className={`${headlineFont} text-2xl sm:text-3xl md:text-[2.25rem] text-stone-950 font-semibold leading-[1.22] tracking-tight mb-4`}
        >
          {activeEdition.headline}
        </h1>

        <p className="text-base sm:text-lg text-stone-700 leading-relaxed mb-6">
          {activeEdition.deck}
        </p>

        {/* Quiet Metadata Row & Controls */}
        <div className="py-3.5 border-y border-stone-200 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-stone-600">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
            <span className="font-semibold text-stone-900" itemProp="author">
              {deskByline}
            </span>
            <span className="text-stone-300">·</span>
            <time itemProp="datePublished" dateTime={publishedIso}>
              {formatRelativeTime(post.timestamp, activeLang)}
            </time>
            <span className="text-stone-300">·</span>
            <span>{activeEdition.readingTimeMinutes} {labels.minRead}</span>
            <span className="text-stone-300 hidden sm:inline">·</span>
            <span className="hidden sm:inline">{activeEdition.wordCount.toLocaleString()} {labels.words}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSpeech}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-stone-200 hover:bg-stone-100 text-stone-700 text-xs font-medium transition-colors"
            >
              {isSpeaking ? <VolumeX className="w-3.5 h-3.5 text-red-700" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{isSpeaking ? labels.stop : labels.listen}</span>
            </button>
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-stone-200 hover:bg-stone-100 text-stone-700 text-xs font-medium transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{labels.share}</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-stone-200 hover:bg-stone-100 text-stone-700 text-xs font-medium transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Bookmark className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? labels.copied : labels.copy}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Hero Editorial Visual (only when verified proxied image exists) */}
      {image && (
        <figure className="px-5 sm:px-8 md:px-12 pb-6 max-w-[82ch] mx-auto">
          <div className="aspect-[16/9] w-full overflow-hidden rounded-lg bg-stone-100 border border-stone-200">
            <img
              itemProp="image"
              src={image}
              alt={activeEdition.headline}
              className="w-full h-full object-cover object-top"
              onError={(e) => {
                (e.currentTarget.parentElement as HTMLElement | null)?.classList.add('hidden');
              }}
            />
          </div>
        </figure>
      )}

      {/* Main Long-Form Prose Container */}
      <div className="px-5 sm:px-8 md:px-12 pb-10 max-w-[74ch] mx-auto">
        {/* Executive Key Takeaways */}
        {activeEdition.keyTakeaways?.length > 0 && (
          <section className="mb-8 p-5 sm:p-6 bg-stone-50 border border-stone-200 rounded-lg">
            <h2 className={`${headlineFont} text-sm uppercase tracking-[0.12em] font-semibold text-stone-900 mb-3`}>
              {labels.takeaways}
            </h2>
            <ul className="space-y-2.5 text-stone-800 text-[15px] sm:text-base leading-relaxed list-disc list-inside">
              {activeEdition.keyTakeaways.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Collapsible Table of Contents */}
        {activeEdition.sections?.length > 2 && (
          <nav className="mb-8 border-y border-stone-200 py-3">
            <button
              type="button"
              onClick={() => setTocOpen((v) => !v)}
              className="w-full flex items-center justify-between text-xs uppercase tracking-[0.12em] font-semibold text-stone-700 hover:text-stone-950"
            >
              <span>{labels.toc} ({activeEdition.sections.length})</span>
              {tocOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {tocOpen && (
              <ol className="mt-3 space-y-2 text-sm text-stone-700 list-decimal list-inside">
                {activeEdition.sections.map((sec) => (
                  <li key={sec.id}>
                    <a
                      href={`#${sec.id}`}
                      onClick={() => setTocOpen(false)}
                      className="hover:text-red-700 hover:underline underline-offset-2"
                    >
                      {sec.heading}
                    </a>
                  </li>
                ))}
              </ol>
            )}
          </nav>
        )}

        {/* Body Sections with Clean AdSense Spacing */}
        <div itemProp="articleBody" className="space-y-9 text-stone-800">
          {activeEdition.sections.map((sec, idx) => (
            <React.Fragment key={sec.id}>
              <section id={sec.id} className="scroll-mt-24">
                <h2 className={`${headlineFont} text-xl sm:text-2xl font-semibold text-stone-950 leading-snug mb-4 pb-2 border-b border-stone-200`}>
                  {sec.heading}
                </h2>
                <div className="space-y-5 text-[16.5px] sm:text-[17.5px] leading-[1.82]">
                  {sec.paragraphs.map((p, pIdx) => (
                    <p key={pIdx}>{p}</p>
                  ))}
                </div>
                {sec.subpoints && sec.subpoints.length > 0 && (
                  <ul className="mt-4 space-y-2 text-[15.5px] sm:text-base leading-[1.7] text-stone-700 list-disc pl-5">
                    {sec.subpoints.map((pt, ptIdx) => (
                      <li key={ptIdx}>{pt}</li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Generously Spaced Ad Slot after Section 1 */}
              {idx === 0 && (
                <div className="py-4">
                  <PortalAdBanner slot="7964147976" format="auto" variant="in-article" />
                </div>
              )}

              {/* Structured Data Points Matrix placed mid-article after Section 2 */}
              {idx === 1 && activeEdition.dataPoints?.length > 0 && (
                <section className="my-8 py-6 border-y border-stone-200">
                  <h2 className={`${headlineFont} text-base sm:text-lg font-semibold text-stone-950 mb-4`}>
                    {labels.dataTitle}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {activeEdition.dataPoints.map((dp, dpIdx) => (
                      <div key={dpIdx} className="p-4 bg-stone-50 border border-stone-200 rounded-lg">
                        <div className="text-xs text-stone-500 font-medium mb-1">{dp.label}</div>
                        <div className="text-xl sm:text-2xl font-semibold text-stone-950 tabular-nums leading-tight mb-1.5">
                          {dp.value}
                        </div>
                        {dp.context && (
                          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">{dp.context}</p>
                        )}
                        {dp.source && (
                          <div className="mt-2 text-[11px] text-stone-500">
                            {dp.source}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Generously Spaced Ad Slot after Section 3 */}
              {idx === 2 && activeEdition.sections.length >= 4 && (
                <div className="py-4">
                  <PortalAdBanner slot="7964147976" format="auto" variant="in-article" />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Stakeholder Impact */}
        {activeEdition.stakeholderImpact && activeEdition.stakeholderImpact.length > 0 && (
          <section className="mt-9 pt-6 border-t border-stone-200">
            <h2 className={`${headlineFont} text-base sm:text-lg font-semibold text-stone-950 mb-3`}>
              {labels.impactTitle}
            </h2>
            <ul className="space-y-2.5 text-[15.5px] leading-relaxed text-stone-700 list-disc pl-5">
              {activeEdition.stakeholderImpact.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Editorial Verdict */}
        {activeEdition.editorialVerdict && (
          <section className={`mt-9 p-5 sm:p-6 border rounded-lg ${stanceSurface}`}>
            <div className={`text-xs uppercase tracking-[0.14em] font-semibold mb-2 ${stanceTextColor}`}>
              {labels.verdictTitle} · {stanceLabel}
            </div>
            <p className="text-[16px] sm:text-[17px] leading-[1.78] text-stone-900 font-medium">
              {activeEdition.editorialVerdict}
            </p>
          </section>
        )}

        {/* Transparent Cited Regional Sources */}
        {safeSources.length > 0 && (
          <section className="mt-8 pt-6 border-t border-stone-200">
            <h2 className="text-xs uppercase tracking-[0.12em] font-semibold text-stone-600 mb-3">
              {labels.sourcesTitle}
            </h2>
            <ul className="space-y-2 text-sm">
              {safeSources.map((src, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <ExternalLink className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-1" />
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-stone-800 hover:text-red-700 hover:underline underline-offset-2"
                  >
                    <span className="font-semibold">{src.name}</span>
                    {src.title ? ` — ${src.title}` : ''}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Engagement Footer */}
        <div className="mt-8 pt-5 border-t border-stone-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setIsLiked((v) => !v);
                setLikeCount((c) => (isLiked ? Math.max(0, c - 1) : c + 1));
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border text-xs sm:text-sm font-medium transition-colors ${
                isLiked
                  ? 'border-red-300 bg-red-50 text-red-700'
                  : 'border-stone-200 hover:bg-stone-100 text-stone-700'
              }`}
            >
              <Heart className={`w-4 h-4 ${isLiked ? 'fill-red-600 text-red-600' : ''}`} />
              <span className="tabular-nums">{likeCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowComments((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-stone-200 hover:bg-stone-100 text-stone-700 text-xs sm:text-sm font-medium transition-colors"
            >
              <MessageSquare className="w-4 h-4" />
              <span>{labels.comments}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="text-xs sm:text-sm font-semibold text-red-700 hover:underline underline-offset-2 inline-flex items-center gap-1.5"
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
            <h3 className={`${headlineFont} text-lg font-semibold text-stone-950 mb-4`}>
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
