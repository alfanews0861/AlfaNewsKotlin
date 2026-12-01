import React, { useState } from 'react';

interface ReporterRecruitmentAdCardProps {
  onApplyClick?: () => void;
}

const ReporterRecruitmentAdCard: React.FC<ReporterRecruitmentAdCardProps> = ({ onApplyClick }) => {
  const [imageError, setImageError] = useState(false);

  const handleClick = () => {
    if (onApplyClick) {
      onApplyClick();
    }
  };

  return (
    <div
      role={onApplyClick ? 'button' : undefined}
      tabIndex={onApplyClick ? 0 : undefined}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (onApplyClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handleClick();
        }
      }}
      aria-label="మండలాల వారీగా విలేకరులు కావలెను - ఇప్పుడే అప్లై చేయండి"
      className={`w-full h-full snap-start snap-always shrink-0 bg-[#000516] relative overflow-hidden flex items-center justify-center border-b border-gray-900 select-none ${
        onApplyClick ? 'cursor-pointer active:opacity-95 transition-opacity' : ''
      }`}
    >
      {/* Subtle Sponsored Tag */}
      <div className="absolute top-3 right-3 z-20 pointer-events-none px-2.5 py-1 rounded bg-black/60 backdrop-blur-sm border border-white/10">
        <span className="text-[11px] font-bold text-white/90 font-mallanna tracking-wide">
          ప్రకటన
        </span>
      </div>

      {!imageError ? (
        <img
          src="/reporter_recruitment_ad.webp"
          alt="ఆల్ఫా న్యూస్ యాప్ కి మండలాల వారీగా విలేకరులు కావలెను"
          className="w-full h-full object-contain pointer-events-none"
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImageError(true)}
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#040c24] via-[#071538] to-[#020714] text-white">
          <div className="flex items-center mb-4">
            <span className="font-poppins font-bold text-3xl text-white">alfa</span>
            <span className="font-poppins font-semibold text-3xl text-red-600">news</span>
          </div>
          <p className="font-mallanna text-lg text-gray-200 mb-1">ఆల్ఫా న్యూస్ యాప్ కి</p>
          <h2 className="font-ramabhadra text-3xl text-yellow-400 leading-snug">
            మండలాల వారీగా
          </h2>
          <h3 className="font-ramabhadra text-3xl text-white leading-snug mb-4">
            విలేకరులు కావలెను
          </h3>
          <p className="font-mallanna text-base text-gray-300 max-w-xs mb-6">
            క్రింద + గుర్తు నొక్కి అప్లికేషన్ నింపి ఇప్పుడే జాయిన్ అవ్వండి.
          </p>
          {onApplyClick && (
            <span className="inline-flex items-center justify-center px-6 py-3 rounded-xl bg-red-600 text-white font-ramabhadra text-lg shadow-lg">
              ఇప్పుడే అప్లై చేయండి
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default ReporterRecruitmentAdCard;
