import React, { useEffect, useState } from 'react';
import AdsterraNativeBanner, { getAdsterraStatus } from './AdsterraNativeBanner';
import {
  ensureScriptFontLoaded,
  getBodyFontClass,
  isRtlLanguage,
} from '../data/editions';
import { getActiveUiLanguage, getAdUiStrings } from '../data/adUiTranslations';

interface AdCardProps {
  onFallbackApply?: () => void;
}

const AdCard: React.FC<AdCardProps> = () => {
  const [adLoaded, setAdLoaded] = useState(() => getAdsterraStatus().loaded);
  const [adFailed, setAdFailed] = useState(() => getAdsterraStatus().failed);

  const activeLang = getActiveUiLanguage();
  const strings = getAdUiStrings(activeLang);
  const bodyFontClass = getBodyFontClass(activeLang);
  const rtl = isRtlLanguage(activeLang);

  useEffect(() => {
    ensureScriptFontLoaded(activeLang);
  }, [activeLang]);

  if (adFailed) {
    return null;
  }

  return (
    <div
      lang={activeLang}
      dir={rtl ? 'rtl' : 'ltr'}
      className="w-full h-full snap-start snap-always shrink-0 bg-zinc-950 flex flex-col justify-between relative overflow-hidden border-b border-gray-900 select-none"
    >
      {/* Subtle Top Sponsored Header */}
      <div className="px-4 pt-4 pb-2 flex items-center justify-between z-10">
        <div className="inline-flex items-baseline opacity-60 whitespace-nowrap lowercase" dir="ltr">
          <span className="brand-logo-alfa text-lg text-white tracking-tight">alfa</span>
          <span className="brand-logo-news text-lg text-red-600 tracking-tight">news</span>
        </div>
        <span className={`px-2.5 py-1 rounded-full bg-white/10 border border-white/10 text-[11px] font-bold text-gray-200 ${bodyFontClass} tracking-wide`}>
          {strings.sponsoredBadge}
        </span>
      </div>

      {/* Centered Native Ad Card Surface */}
      <div className="flex-1 flex items-center justify-center px-3 sm:px-5 py-2 overflow-y-auto">
        <div className="w-full max-w-[440px] bg-white rounded-2xl p-3 sm:p-4 shadow-2xl border border-gray-200/80 relative">
          {!adLoaded && (
            <div className="w-full py-10 flex flex-col items-center justify-center text-gray-400">
              <div className="w-6 h-6 border-2 border-red-500 border-t-transparent rounded-full animate-spin mb-2" />
              <p className={`text-xs ${bodyFontClass} text-gray-500`}>{strings.loadingAd}</p>
            </div>
          )}

          <AdsterraNativeBanner
            alwaysReserveSpace={true}
            onAdLoaded={() => setAdLoaded(true)}
            onAdFailed={() => setAdFailed(true)}
            className="w-full"
          />

          <p className={`text-[10px] text-gray-400 mt-2.5 text-center ${bodyFontClass} border-t border-gray-100 pt-2`}>
            {strings.supportFreeNews}
          </p>
        </div>
      </div>

      {/* Clear Swipe Navigation Hint */}
      <div className="pb-5 pt-2 text-center z-10 pointer-events-none">
        <p className={`text-[11px] text-gray-400 ${bodyFontClass} tracking-wide`}>
          {strings.swipeNextStory}
        </p>
      </div>
    </div>
  );
};

export default AdCard;
