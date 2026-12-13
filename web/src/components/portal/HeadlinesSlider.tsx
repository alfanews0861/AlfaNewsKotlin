import React, { useState, useEffect, useRef } from 'react';
import { NewsPost, Language } from '../../types';
import { ChevronLeft, ChevronRight, Clock, MapPin, Sparkles } from 'lucide-react';
import { formatRelativeTime, FALLBACK_NEWS_IMAGE, getPortalImageUrl } from './portalUtils';
import { getLocalizedText, getHeadlineFontClass, getBodyFontClass, type LanguageCode } from '../../data/editions';
import { t } from '../../utils/translations';
import PortalAdBanner from './PortalAdBanner';

interface HeadlinesSliderProps {
  posts: NewsPost[];
  language?: Language | LanguageCode;
  onSelectPost: (post: NewsPost) => void;
}

export const HeadlinesSlider: React.FC<HeadlinesSliderProps> = ({ posts, language = 'te', onSelectPost }) => {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const timerRef = useRef<any>(null);

  const langCode = String(language || 'te').toLowerCase() as LanguageCode;
  const headlineFont = getHeadlineFontClass(langCode);
  const bodyFont = getBodyFontClass(langCode);

  // Take first 5 posts for carousel, and next 2 for side hot news
  const sliderPosts = posts.slice(0, 5);
  const sidePosts = posts.slice(5, 7);

  useEffect(() => {
    if (sliderPosts.length <= 1 || isPaused) return;
    timerRef.current = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % sliderPosts.length);
    }, 5000);
    return () => clearInterval(timerRef.current);
  }, [sliderPosts.length, isPaused]);

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveSlide((prev) => (prev - 1 + sliderPosts.length) % sliderPosts.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveSlide((prev) => (prev + 1) % sliderPosts.length);
  };

  if (sliderPosts.length === 0) return null;

  const currentSlide = sliderPosts[activeSlide];
  const slideHeadline = getLocalizedText(currentSlide?.headline, langCode);
  const rawSummary = getLocalizedText(currentSlide?.content, langCode) || getLocalizedText(currentSlide?.fullStory, langCode);
  const cleanSummary = rawSummary.replace(/<[^>]*>/g, '').trim();
  const slideExcerpt = cleanSummary.length > 120 ? cleanSummary.slice(0, 120) + '...' : cleanSummary;
  const slideImage = getPortalImageUrl(currentSlide?.mediaUrl || currentSlide?.mediaUrls?.[0], 960, FALLBACK_NEWS_IMAGE);
  const slideCategory = currentSlide?.category || currentSlide?.categories?.[0] || t(langCode, 'main_news');

  return (
    <div className="w-full mb-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT / MAIN: Top Headlines Slider & Under-Slider Ad (8 Cols on Desktop) */}
        <div className="lg:col-span-8 flex flex-col justify-between gap-4">
          <div 
            className="relative bg-slate-900 rounded-2xl overflow-hidden shadow-lg group cursor-pointer aspect-[16/10] sm:aspect-[16/9] flex flex-col justify-end w-full"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onClick={() => onSelectPost(currentSlide)}
          >
          {/* Slide Background Image */}
          <div className="absolute inset-0">
            <img
              src={slideImage}
              alt={slideHeadline}
              className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
              onError={(e: any) => { e.target.src = FALLBACK_NEWS_IMAGE; }}
            />
            {/* Black Gradient ONLY at the bottom 50% so upper image is completely clear */}
            <div className="absolute inset-x-0 bottom-0 h-1/2 sm:h-3/5 bg-gradient-to-t from-black via-black/85 to-transparent pointer-events-none"></div>
          </div>

          {/* Slider Arrows */}
          <button
            onClick={handlePrev}
            className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/40 hover:bg-black/80 text-white flex items-center justify-center transition-all opacity-0 group-hover:opacity-100"
            aria-label="Previous slide"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            onClick={handleNext}
            className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/40 hover:bg-black/80 text-white flex items-center justify-center transition-all opacity-0 group-hover:opacity-100"
            aria-label="Next slide"
          >
            <ChevronRight className="w-6 h-6" />
          </button>

          {/* Slide Content Box - Aligned at bottom */}
          <div className="relative z-10 p-4 sm:p-6 text-white animate-fade-in flex flex-col justify-end">
            {/* Metadata (Category, Time & Location) */}
            <div className={`flex items-center gap-2 sm:gap-3 text-xs text-gray-300 ${bodyFont} mb-1.5`}>
              <span className={`bg-red-600 text-white text-[11px] sm:text-xs ${headlineFont} px-2.5 py-0.5 rounded-full shadow-sm`}>
                {slideCategory}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3 text-red-400" />
                {formatRelativeTime(currentSlide.timestamp, langCode)}
              </span>
              {currentSlide.location && (
                <>
                  <span>•</span>
                  <span className="flex items-center gap-1 truncate max-w-[140px]">
                    <MapPin className="w-3 h-3 text-red-400 shrink-0" />
                    <span>{currentSlide.location}</span>
                  </span>
                </>
              )}
            </div>

            {/* Headline (2 lines max) */}
            <h2 className={`${headlineFont} text-lg sm:text-2xl md:text-2xl lg:text-3xl text-white group-hover:text-yellow-300 transition-colors leading-snug line-clamp-2 mb-1.5`}>
              {slideHeadline}
            </h2>

            {/* Brief Excerpt (1-2 lines max, ~120 chars) */}
            {slideExcerpt && (
              <p className={`${bodyFont} text-xs sm:text-sm text-gray-200 line-clamp-2 hidden sm:block max-w-2xl leading-relaxed opacity-95`}>
                {slideExcerpt}
              </p>
            )}

            {/* Slide Dots Indicator */}
            <div className="flex items-center gap-1.5 mt-3" onClick={(e) => e.stopPropagation()}>
              {sliderPosts.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveSlide(idx)}
                  className={`h-1.5 rounded-full transition-all ${
                    activeSlide === idx ? 'w-8 bg-red-500' : 'w-2 bg-white/50 hover:bg-white'
                  }`}
                  aria-label={`Go to slide ${idx + 1}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* AdSense Ad Banner Directly Under Top Slider */}
        <PortalAdBanner
          slot="7964147976"
          format="auto"
          variant="under-slider"
        />
      </div>

        {/* RIGHT: Top Stories / Side Cards (4 Cols on Desktop) */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="bg-red-700 text-white px-4 py-2 rounded-xl flex items-center justify-between">
            <span className={`${headlineFont} text-base flex items-center gap-1.5`}>
              🔥 {t(langCode, 'latest_hot_news')}
            </span>
            <span className={`text-xs ${bodyFont} text-red-100`}>{t(langCode, 'top_stories')}</span>
          </div>

          {sidePosts.map((post) => {
            const hLine = getLocalizedText(post.headline, langCode);
            const img = getPortalImageUrl(post.mediaUrl || post.mediaUrls?.[0], 480, FALLBACK_NEWS_IMAGE);
            const cat = post.category || post.categories?.[0] || t(langCode, 'main_news');
            return (
              <div
                key={post.id}
                onClick={() => onSelectPost(post)}
                className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all group cursor-pointer flex flex-col sm:flex-row lg:flex-col flex-1"
              >
                {/* Medium-sized thumbnail */}
                <div className="relative aspect-[16/9] sm:w-48 lg:w-full overflow-hidden bg-gray-100 shrink-0">
                  <img
                    src={img}
                    alt={hLine}
                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                    onError={(e: any) => { e.target.src = FALLBACK_NEWS_IMAGE; }}
                  />
                  <span className={`absolute top-2 left-2 bg-slate-900/80 backdrop-blur-sm text-white text-[11px] ${headlineFont} px-2 py-0.5 rounded`}>
                    {cat}
                  </span>
                </div>

                {/* Content */}
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <h3 className={`${headlineFont} text-base text-gray-900 group-hover:text-red-600 transition-colors line-clamp-2 leading-snug`}>
                    {hLine}
                  </h3>
                  <div className={`flex items-center justify-between mt-3 text-xs text-gray-500 ${bodyFont}`}>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-red-500" />
                      {formatRelativeTime(post.timestamp, langCode)}
                    </span>
                    <span className="text-red-600 group-hover:underline">
                      {t(langCode, 'read_full_story')} →
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default HeadlinesSlider;
