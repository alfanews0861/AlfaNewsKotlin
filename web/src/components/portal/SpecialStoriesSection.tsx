import React from 'react';
import { NewsPost, Language } from '../../types';
import { Sparkles, Clock, ArrowRight, ShieldCheck } from 'lucide-react';
import { formatRelativeTime, FALLBACK_SPECIAL_IMAGE, getPortalImageUrl } from './portalUtils';
import { getLocalizedText, getHeadlineFontClass, getBodyFontClass, type LanguageCode } from '../../data/editions';
import { t } from '../../utils/translations';

interface SpecialStoriesSectionProps {
  posts: NewsPost[];
  language?: Language | LanguageCode;
  onSelectPost: (post: NewsPost) => void;
  onOpenComposer?: () => void;
}

export const SpecialStoriesSection: React.FC<SpecialStoriesSectionProps> = ({
  posts,
  language = 'te',
  onSelectPost,
}) => {
  const langCode = String(language || 'te').toLowerCase() as LanguageCode;
  const headlineFont = getHeadlineFontClass(langCode);
  const bodyFont = getBodyFontClass(langCode);

  // Filter special stories
  const specialStories = posts.filter(
    (p) =>
      p.isSpecialStory === true ||
      p.webOnly === true ||
      p.category === 'స్పెషల్ స్టోరీస్' ||
      p.categories?.includes('స్పెషల్ స్టోరీస్')
  );

  // If no special stories exist, do not clutter the homepage
  if (specialStories.length === 0) {
    return null;
  }

  const readTimeLabel = langCode === 'te'
    ? '3 నిమిషాల పఠనం'
    : langCode === 'hi'
      ? '3 मिनट का पठन'
      : langCode === 'pa'
        ? '3 ਮਿੰਟ ਦੀ ਪੜ੍ਹਤ'
        : langCode === 'gu'
          ? '3 મિનિટનું વાંચન'
          : '3 min read';

  return (
    <section className={`w-full mb-8 ${bodyFont}`}>
      {/* Section Header */}
      <div className="flex items-center justify-between pb-3 mb-5 border-b-2 border-red-600">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-red-600" />
          <h2 className={`${headlineFont} text-xl sm:text-2xl text-gray-900`}>
            {t(langCode, 'special_stories')}
          </h2>
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {specialStories.slice(0, 6).map((post) => {
          const headline = getLocalizedText(post.headline, langCode);
          const story = getLocalizedText(post.fullStory, langCode) || getLocalizedText(post.content, langCode);
          const image = getPortalImageUrl(post.mediaUrl || post.mediaUrls?.[0], 640, FALLBACK_SPECIAL_IMAGE);
          const author = post.reporter?.name || 'Alfa News Desk';
          const mins = typeof post.readingTimeMinutes === 'number' && post.readingTimeMinutes > 0
            ? post.readingTimeMinutes
            : null;
          const cardReadTime = mins
            ? (langCode === 'te'
              ? `${mins} నిమిషాల పఠనం`
              : langCode === 'hi'
                ? `${mins} मिनट का पठन`
                : langCode === 'pa'
                  ? `${mins} ਮਿੰਟ ਦੀ ਪੜ੍ਹਤ`
                  : langCode === 'gu'
                    ? `${mins} મિનિટનું વાંચન`
                    : `${mins} min read`)
            : readTimeLabel;
          const editionLabel = post.editionSlot === 'afternoon_1pm'
            ? (langCode === 'te' ? '1:00 PM ఎడిషన్' : '1 PM Edition')
            : post.editionSlot === 'evening_8pm'
              ? (langCode === 'te' ? '8:00 PM ఎడిషన్' : '8 PM Edition')
              : '';

          return (
            <div
              key={post.id}
              onClick={() => onSelectPost(post)}
              className="bg-white rounded-2xl overflow-hidden border border-gray-200 shadow-sm hover:shadow-md transition-all group cursor-pointer flex flex-col justify-between"
            >
              <div>
                {/* Thumbnail Image */}
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-900">
                  <img
                    src={image}
                    alt={headline}
                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                    onError={(e: any) => {
                      e.target.src = FALLBACK_SPECIAL_IMAGE;
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent"></div>

                  {/* Author Byline */}
                  <div className={`absolute bottom-2 left-3 right-3 flex items-center justify-between text-white text-xs ${bodyFont}`}>
                    <span className="flex items-center gap-1 text-yellow-300 truncate">
                      <ShieldCheck className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
                      <span className="truncate">{author}</span>
                    </span>
                    <span className="text-gray-300 shrink-0">
                      {formatRelativeTime(post.timestamp, langCode)}
                    </span>
                  </div>
                </div>

                {/* Body Content */}
                <div className="p-4">
                  {(post.articleFormat === 'deep_analysis' && (post.state || editionLabel)) && (
                    <div className={`text-[11px] text-red-700 font-semibold tracking-wide mb-1.5 ${bodyFont}`}>
                      {[post.state, editionLabel].filter(Boolean).join(' · ')}
                    </div>
                  )}
                  <h3 className={`${headlineFont} text-base sm:text-lg text-gray-900 group-hover:text-red-700 transition-colors line-clamp-2 leading-snug mb-1.5`}>
                    {headline}
                  </h3>
                  <p className={`${bodyFont} text-xs sm:text-sm text-gray-600 line-clamp-3 leading-relaxed`}>
                    {story}
                  </p>
                </div>
              </div>

              {/* Footer read link */}
              <div className={`px-4 pb-3 pt-2 border-t border-gray-100 flex items-center justify-between text-xs ${bodyFont} text-red-700 group-hover:text-red-800`}>
                <span className="flex items-center gap-1 text-gray-500 tabular-nums">
                  <Clock className="w-3.5 h-3.5" /> {cardReadTime}
                </span>
                <span className={`flex items-center gap-1 ${headlineFont}`}>
                  {t(langCode, 'read_full_story')} <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default SpecialStoriesSection;
