import React, { useState } from 'react';
import AdsterraNativeBanner from './AdsterraNativeBanner';
import ReporterRecruitmentAdCard from './ReporterRecruitmentAdCard';

interface AdCardProps {
  onFallbackApply?: () => void;
}

const AdCard: React.FC<AdCardProps> = ({ onFallbackApply }) => {
  const [adLoaded, setAdLoaded] = useState(false);
  const [adFailed, setAdFailed] = useState(false);

  if (adFailed) {
    return <ReporterRecruitmentAdCard onApplyClick={onFallbackApply} />;
  }

  return (
    <div className="w-full h-full snap-start snap-always shrink-0 bg-zinc-950 flex flex-col justify-between relative overflow-hidden border-b border-gray-900 select-none">
      {/* Subtle Top Sponsored Header */}
      <div className="px-4 pt-4 pb-2 flex items-center justify-between z-10">
        <div className="flex items-center gap-1.5 opacity-60">
          <span className="font-poppins font-bold text-lg text-white">alfa</span>
          <span className="font-poppins font-semibold text-lg text-red-600">news</span>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/10 text-[11px] font-bold text-gray-200 font-mallanna tracking-wide">
          ప్రకటన • Sponsored
        </span>
      </div>

      {/* Centered Native Ad Card Surface */}
      <div className="flex-1 flex items-center justify-center px-3 sm:px-5 py-2 overflow-y-auto">
        <div className="w-full max-w-[440px] bg-white rounded-2xl p-3 sm:p-4 shadow-2xl border border-gray-200/80 relative">
          {!adLoaded && (
            <div className="w-full py-10 flex flex-col items-center justify-center text-gray-400">
              <div className="w-6 h-6 border-2 border-red-500 border-t-transparent rounded-full animate-spin mb-2" />
              <p className="text-xs font-mallanna text-gray-500">ప్రకటన లోడ్ అవుతోంది...</p>
            </div>
          )}

          <AdsterraNativeBanner
            alwaysReserveSpace={true}
            onAdLoaded={() => setAdLoaded(true)}
            onAdFailed={() => setAdFailed(true)}
            className="w-full"
          />

          <p className="text-[10px] text-gray-400 mt-2.5 text-center font-mallanna border-t border-gray-100 pt-2">
            ప్రకటనలు మా ఉచిత వార్తా సేవలకు సహాయపడతాయి
          </p>
        </div>
      </div>

      {/* Clear Swipe Navigation Hint */}
      <div className="pb-5 pt-2 text-center z-10 pointer-events-none">
        <p className="text-[11px] text-gray-400 font-mallanna tracking-wide">
          ↑ తదుపరి వార్త కోసం పైకి స్వైప్ చేయండి
        </p>
      </div>
    </div>
  );
};

export default AdCard;
