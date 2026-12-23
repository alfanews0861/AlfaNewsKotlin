import React, { useEffect, useState } from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import type { User } from '../types';
import {
  EDITIONS,
  ensureScriptFontLoaded,
  getBodyFontClass,
  getDistrictDisplayName,
  getHeadlineFontClass,
  getStoredStateCode,
  getSubDistrictLabelForLang,
  isRtlLanguage,
  resolveStateCode,
  type LanguageCode,
  type StateCode,
} from '../data/editions';
import {
  getCachedRecruitmentVacancy,
  resolveDynamicRecruitmentVacancy,
  type RecruitmentVacancyResult,
} from '../services/mandalVacancyService';
import { getRecruitmentAdCopy } from '../utils/mandalVacancyResolver';

export interface ReporterApplyPrefill {
  stateCode?: StateCode;
  district?: string;
  mandal?: string;
}

interface ReporterRecruitmentAdCardProps {
  currentUser?: User | null;
  selectedState?: StateCode | null;
  selectedDistrict?: string | null;
  onApplyClick?: (prefill?: ReporterApplyPrefill) => void;
}

const ReporterRecruitmentAdCard: React.FC<ReporterRecruitmentAdCardProps> = ({
  currentUser,
  selectedState,
  selectedDistrict,
  onApplyClick,
}) => {
  const [vacancy, setVacancy] = useState<RecruitmentVacancyResult | null>(() =>
    getCachedRecruitmentVacancy({ currentUser, selectedState, selectedDistrict })
  );
  const [resolving, setResolving] = useState(() =>
    !getCachedRecruitmentVacancy({ currentUser, selectedState, selectedDistrict })
  );

  useEffect(() => {
    let cancelled = false;
    const preloaded = getCachedRecruitmentVacancy({
      currentUser,
      selectedState,
      selectedDistrict,
    });
    if (preloaded) {
      setVacancy(preloaded);
      setResolving(false);
      return;
    }

    setResolving(true);

    resolveDynamicRecruitmentVacancy({
      currentUser,
      selectedState,
      selectedDistrict,
    })
      .then((res) => {
        if (!cancelled) {
          setVacancy(res);
          setResolving(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResolving(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    currentUser?.id,
    currentUser?.district,
    currentUser?.assignedMandal,
    currentUser?.mandal,
    selectedState,
    selectedDistrict,
  ]);

  const handleApply = () => {
    if (!onApplyClick) return;
    if (vacancy) {
      onApplyClick({
        stateCode: vacancy.stateCode,
        district: vacancy.district || undefined,
        mandal: vacancy.targetMandal || undefined,
      });
    } else {
      onApplyClick();
    }
  };

  // Resolve the state's native local language:
  // AP/TS -> Telugu, UP/UK/HP -> Hindi, PB -> Punjabi, GJ -> Gujarati, GA/MN -> English
  const effectiveStateCode: StateCode =
    vacancy?.stateCode ||
    resolveStateCode(selectedState) ||
    resolveStateCode(selectedDistrict) ||
    resolveStateCode(currentUser?.stateCode) ||
    resolveStateCode(currentUser?.state) ||
    getStoredStateCode();

  const localLang: LanguageCode = EDITIONS[effectiveStateCode]?.primaryLanguage || 'te';
  const subDistrictLabel = getSubDistrictLabelForLang(effectiveStateCode, localLang);
  const rtl = isRtlLanguage(localLang);

  useEffect(() => {
    ensureScriptFontLoaded(localLang);
  }, [localLang]);

  // Use Ramabhadra + Anek Telugu for Telugu states, and native script rounded fonts for other states
  const displayFontClass = localLang === 'te' ? 'font-ramabhadra' : getHeadlineFontClass(localLang);
  const bodyFontClass = localLang === 'te' ? 'font-anek' : getBodyFontClass(localLang);

  const targetMandal = vacancy?.targetMandal || '';
  const rawDistrict = vacancy?.district || selectedDistrict || '';
  const districtDisplay = rawDistrict ? getDistrictDisplayName(rawDistrict, localLang) : '';
  const isNeighbor = Boolean(vacancy?.isNeighborMandal);
  const userMandal = vacancy?.userMandal || '';

  const copy = getRecruitmentAdCopy({
    lang: localLang,
    subDistrictLabel,
    districtDisplay,
    targetMandal,
    userMandal,
    isNeighbor,
  });

  return (
    <section
      lang={localLang}
      dir={rtl ? 'rtl' : 'ltr'}
      aria-label={copy.ariaLabel}
      className="w-full h-full snap-start snap-always shrink-0 relative overflow-hidden flex flex-col justify-between bg-gradient-to-br from-[#08205C] via-[#0F3F9E] to-[#061844] text-white border-b border-blue-950/80 select-none"
    >
      {/* Subtle atmospheric depth layers on blue gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-blue-400/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-20 w-72 h-72 rounded-full bg-sky-300/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-[72px] h-px bg-white/15"
      />

      {/* Top Editorial Header Bar */}
      <header className="relative z-10 px-6 pt-5 pb-3 flex items-center justify-between">
        <div className="inline-flex items-baseline whitespace-nowrap shrink-0 lowercase" dir="ltr">
          <span className="brand-logo-alfa text-xl tracking-tight text-white">alfa</span>
          <span className="brand-logo-news text-xl tracking-tight text-white/85">news</span>
        </div>
        <span className={`${bodyFontClass} text-xs text-white/80 tracking-wide whitespace-nowrap shrink-0`}>
          {copy.topTag}
        </span>
      </header>

      {/* Center Editorial Announcement */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-4 text-center max-w-md mx-auto w-full">
        {resolving ? (
          <div className="flex flex-col items-center justify-center gap-4 w-full py-8">
            <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            <p className={`${bodyFontClass} text-base text-white/85`}>
              {copy.loadingText}
            </p>
          </div>
        ) : (
          <>
            {/* Quiet Location Kicker (unboxed text, zero pills) */}
            <div className={`flex items-center justify-center gap-1.5 text-white/85 ${bodyFontClass} text-sm mb-3`}>
              <MapPin className="w-4 h-4 text-white shrink-0" aria-hidden="true" />
              <span>{copy.kicker}</span>
            </div>

            <div aria-hidden="true" className="w-12 h-px bg-white/40 mb-5" />

            {/* Giant Focal Anchor: Vacant Mandal / Tehsil / Taluka Name */}
            {targetMandal ? (
              <>
                <h2 className={`${displayFontClass} text-4xl sm:text-5xl text-white leading-[1.2] tracking-normal text-balance mb-2 drop-shadow-sm`}>
                  {targetMandal}
                </h2>
                <h3 className={`${displayFontClass} text-2xl sm:text-3xl text-white/95 leading-snug text-balance mb-5`}>
                  {copy.subHeadline}
                </h3>
              </>
            ) : (
              <h2 className={`${displayFontClass} text-3xl sm:text-4xl text-white leading-snug text-balance mb-5`}>
                {copy.fallbackHeadline}
              </h2>
            )}

            {/* Dynamic News-Style Recruitment Copy in State Local Language */}
            <p className={`${bodyFontClass} text-base sm:text-[17px] text-white/90 leading-relaxed max-w-sm mb-6`}>
              {copy.bodyText}
            </p>

            {/* Unboxed Editorial Highlights */}
            <div className={`${bodyFontClass} text-xs sm:text-sm text-white/80 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 max-w-sm`}>
              <span>{copy.highlights[0]}</span>
              <span aria-hidden="true">·</span>
              <span>{copy.highlights[1]}</span>
              <span aria-hidden="true">·</span>
              <span>{copy.highlights[2]}</span>
            </div>
          </>
        )}
      </div>

      {/* Bottom Thumb-Zone Action & Swipe Hint */}
      <footer className="relative z-10 px-6 pb-6 pt-3 flex flex-col items-center gap-3.5">
        <button
          type="button"
          onClick={handleApply}
          className={`w-full max-w-xs min-h-[52px] px-6 py-3 rounded-xl bg-[#1A56DB] hover:bg-[#1E40AF] active:scale-[0.98] border border-white/55 text-white ${displayFontClass} text-lg tracking-normal shadow-xl shadow-black/25 transition-all duration-150 flex items-center justify-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#08205C] whitespace-nowrap`}
        >
          <span>{copy.ctaLabel}</span>
          <ArrowRight className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
        </button>

        <p className={`${bodyFontClass} text-xs text-white/70 tracking-wide pointer-events-none`}>
          {copy.swipeHint}
        </p>
      </footer>
    </section>
  );
};

export default ReporterRecruitmentAdCard;
