import React from 'react';
import { NewsPost, Language } from '../../types';
import { Clock, MapPin, ChevronRight } from 'lucide-react';
import { formatRelativeTime, FALLBACK_NEWS_IMAGE, getPortalImageUrl } from './portalUtils';
import { getLocalizedText, getHeadlineFontClass, getBodyFontClass, type LanguageCode } from '../../data/editions';
import { t } from '../../utils/translations';

interface CategorySectionProps {
  title: string;
  categoryKey: string;
  posts: NewsPost[];
  language?: Language | LanguageCode;
  onSelectPost: (post: NewsPost) => void;
  onViewMore: (categoryKey: string) => void;
}

export const CategorySection: React.FC<CategorySectionProps> = ({
  title,
  categoryKey,
  posts,
  language = 'te',
  onSelectPost,
  onViewMore,
}) => {
  if (posts.length === 0) return null;

  const langCode = String(language || 'te').toLowerCase() as LanguageCode;
  const headlineFont = getHeadlineFontClass(langCode);
  const bodyFont = getBodyFontClass(langCode);

  const leadPost = posts[0];
  const sidePosts = posts.slice(1, 5);
  const leadHeadline = getLocalizedText(leadPost?.headline, langCode);
  const leadStoryText = (
    getLocalizedText(leadPost?.fullStory, langCode) ||
    getLocalizedText(leadPost?.content, langCode)
  ).replace(/<[^>]*>/g, '').trim();
  const isShortStory = leadStoryText.length < 180;

  const adText = langCode === 'te'
    ? { badge: 'ప్రకటన', msg: 'మీ వ్యాపార ప్రకటనల కోసం ఆల్ఫా న్యూస్‌ను ఎంచుకోండి', cta: 'సంప్రదించండి →' }
    : langCode === 'hi'
      ? { badge: 'विज्ञापन', msg: 'अपने व्यवसाय के विज्ञापन के लिए अल्फा न्यूज़ चुनें', cta: 'संपर्क करें →' }
      : langCode === 'pa'
        ? { badge: 'ਇਸ਼ਤਿਹਾਰ', msg: 'ਆਪਣੇ ਵਪਾਰ ਦੇ ਇਸ਼ਤਿਹਾਰ ਲਈ ਅਲਫ਼ਾ ਨਿਊਜ਼ ਚੁਣੋ', cta: 'ਸੰਪਰਕ ਕਰੋ →' }
        : langCode === 'gu'
          ? { badge: 'જાહેરાત', msg: 'તમારા વ્યવસાયની જાહેરાત માટે આલ્ફા ન્યૂઝ પસંદ કરો', cta: 'સંપર્ક કરો →' }
          : { badge: 'AD', msg: 'Promote your business with Alfa News', cta: 'Contact Us →' };

  return (
    <div className="w-full mb-10">
      {/* Category Header */}
      <div className="flex items-center justify-between border-b-2 border-red-600 pb-2 mb-5">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-6 bg-red-600 rounded-sm"></span>
          <h2 className={`${headlineFont} text-xl sm:text-2xl text-gray-900`}>
            {title}
          </h2>
        </div>
        <button
          onClick={() => onViewMore(categoryKey)}
          className={`text-xs sm:text-sm ${headlineFont} text-red-600 hover:text-red-800 flex items-center gap-0.5 group`}
        >
          <span>{t(langCode, 'see_more')}</span>
          <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>

      {/* Grid: 1 Primary Card (Medium-Large) + 3-4 Grid Cards (Medium Thumbnails) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        {/* Lead Card (Desktop 5 cols) */}
        {leadPost && (
          <div
            onClick={() => onSelectPost(leadPost)}
            className="md:col-span-5 bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all group cursor-pointer flex flex-col justify-between"
          >
            <div>
              {/* Medium-sized 16:9 Thumbnail */}
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-gray-100">
                <img
                  src={getPortalImageUrl(leadPost.mediaUrl || leadPost.mediaUrls?.[0], 640, FALLBACK_NEWS_IMAGE)}
                  alt={leadHeadline}
                  className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                  onError={(e: any) => { e.target.src = FALLBACK_NEWS_IMAGE; }}
                />
                <span className={`absolute top-2.5 left-2.5 bg-red-600 text-white text-[11px] ${headlineFont} px-2.5 py-0.5 rounded-full shadow`}>
                  {leadPost.category || title}
                </span>
              </div>

              <div className="p-4">
                <div className={`flex items-center gap-2 text-xs text-gray-500 ${bodyFont} mb-1.5`}>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-red-500" />
                    {formatRelativeTime(leadPost.timestamp, langCode)}
                  </span>
                  {leadPost.location && (
                    <>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-red-500" />
                        {leadPost.location}
                      </span>
                    </>
                  )}
                </div>

                <h3 className={`${headlineFont} text-lg sm:text-xl text-gray-900 group-hover:text-red-600 transition-colors leading-snug line-clamp-2 mb-2`}>
                  {leadHeadline}
                </h3>

                <p className={`${bodyFont} text-sm sm:text-[15px] text-gray-600 line-clamp-5 md:line-clamp-7 lg:line-clamp-8 leading-relaxed`}>
                  {leadStoryText}
                </p>

                {isShortStory && (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      window.location.href = 'mailto:contact@alfanews.app?subject=Portal%20Advertisement%20Enquiry';
                    }}
                    className="mt-3.5 p-2.5 bg-gradient-to-r from-red-50 via-amber-50/70 to-red-50 border border-red-200/80 rounded-xl flex items-center justify-between text-xs hover:border-red-400 transition-all shadow-2xs group/ad"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`text-[10px] ${headlineFont} bg-red-600 text-white px-2 py-0.5 rounded uppercase tracking-wider shrink-0`}>
                        {adText.badge}
                      </span>
                      <span className={`${bodyFont} text-xs sm:text-[13px] text-gray-800 truncate`}>
                        {adText.msg}
                      </span>
                    </div>
                    <span className={`text-red-600 ${headlineFont} text-xs shrink-0 font-medium ml-2 group-hover/ad:underline`}>
                      {adText.cta}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 pt-0">
              <span className={`text-xs ${headlineFont} text-red-600 group-hover:underline`}>
                {t(langCode, 'read_full_story')} →
              </span>
            </div>
          </div>
        )}

        {/* Side Grid Cards with Medium Thumbnails (Desktop 7 cols: 2x2 grid) */}
        <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {sidePosts.map((post) => {
            const hLine = getLocalizedText(post.headline, langCode);
            const img = getPortalImageUrl(post.mediaUrl || post.mediaUrls?.[0], 480, FALLBACK_NEWS_IMAGE);
            return (
              <div
                key={post.id}
                onClick={() => onSelectPost(post)}
                className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all group cursor-pointer flex flex-col justify-between"
              >
                <div>
                  {/* Medium Thumbnail (16:9 ratio) */}
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-gray-100">
                    <img
                      src={img}
                      alt={hLine}
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      onError={(e: any) => { e.target.src = FALLBACK_NEWS_IMAGE; }}
                    />
                  </div>

                  <div className="p-3">
                    <div className={`flex items-center gap-2 text-[11px] text-gray-500 ${bodyFont} mb-1`}>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-red-500" />
                        {formatRelativeTime(post.timestamp, langCode)}
                      </span>
                      {post.location && (
                        <>
                          <span>•</span>
                          <span className="truncate">{post.location}</span>
                        </>
                      )}
                    </div>

                    <h4 className={`${headlineFont} text-sm sm:text-base text-gray-900 group-hover:text-red-600 transition-colors line-clamp-2 leading-snug`}>
                      {hLine}
                    </h4>
                  </div>
                </div>

                <div className="px-3 pb-3">
                  <span className={`text-xs text-red-600 ${bodyFont} group-hover:underline`}>
                    {t(langCode, 'read_short')} →
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default CategorySection;
