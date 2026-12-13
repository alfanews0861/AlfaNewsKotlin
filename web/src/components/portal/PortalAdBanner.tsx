import React, { useEffect, useState } from 'react';
import AdsterraNativeBanner, { getAdsterraStatus } from '../AdsterraNativeBanner';
import {
  ensureScriptFontLoaded,
  getBodyFontClass,
  isRtlLanguage,
} from '../../data/editions';
import { getActiveUiLanguage, getAdUiStrings } from '../../data/adUiTranslations';

interface PortalAdBannerProps {
  slot?: string;
  format?: 'auto' | 'horizontal' | 'rectangle';
  variant?: 'under-slider' | 'sidebar' | 'in-feed' | 'in-article' | 'header';
  className?: string;
}

export const PortalAdBanner: React.FC<PortalAdBannerProps> = ({
  variant = 'under-slider',
  className = '',
}) => {
  const [adLoaded, setAdLoaded] = useState(() => getAdsterraStatus().loaded);
  const [adFailed, setAdFailed] = useState(() => getAdsterraStatus().failed);

  const activeLang = getActiveUiLanguage();
  const strings = getAdUiStrings(activeLang);
  const bodyFontClass = getBodyFontClass(activeLang);
  const rtl = isRtlLanguage(activeLang);

  useEffect(() => {
    ensureScriptFontLoaded(activeLang);
  }, [activeLang]);

  // Keep header navigation, sticky sidebar, and mid-article reading 100% unobstructed.
  if (variant === 'header' || variant === 'sidebar' || variant === 'in-article') {
    return null;
  }

  const wrapperSpacing =
    variant === 'under-slider' ? 'p-2.5 sm:p-3.5' : 'p-2.5 sm:p-3.5 my-6';

  return (
    <div
      lang={activeLang}
      dir={rtl ? 'rtl' : 'ltr'}
      className={`relative z-0 isolate w-full bg-white border border-gray-200/90 rounded-2xl shadow-sm overflow-hidden flex flex-col items-center justify-center transition-all ${wrapperSpacing} ${className}`}
    >
      <div className="w-full flex items-center justify-between text-[10px] text-gray-400 font-poppins uppercase tracking-wider mb-1.5 px-1">
        <span className={`${bodyFontClass} text-[11px] text-gray-500 normal-case`}>{strings.adLabel}</span>
        <span>SPONSORED / ADVERTISEMENT</span>
      </div>

      <div className="w-full min-h-[110px] flex flex-col items-center justify-center relative">
        {!adLoaded && !adFailed && (
          <div className="w-full py-6 flex items-center justify-center gap-2 text-gray-400 pointer-events-none">
            <div className="w-4 h-4 border-2 border-red-500 border-t-transparent rounded-full animate-spin" />
            <span className={`text-xs ${bodyFontClass}`}>{strings.loadingAd}</span>
          </div>
        )}

        {!adLoaded && adFailed && (
          <div className="w-full py-5 px-4 rounded-xl bg-slate-50 border border-dashed border-gray-200 text-center">
            <p className={`text-xs ${bodyFontClass} text-gray-500`}>
              {strings.partnerSlotFallback}
            </p>
          </div>
        )}

        <AdsterraNativeBanner
          onAdStateChange={(loaded, failed) => {
            setAdLoaded(loaded);
            setAdFailed(Boolean(failed && !loaded));
          }}
          className="w-full"
        />
      </div>
    </div>
  );
};

export default PortalAdBanner;
