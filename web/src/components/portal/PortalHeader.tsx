import React, { useState, useEffect, useRef, useMemo } from 'react';
import { User, Language } from '../../types';
import { Search, Flame, User as UserIcon, LogIn, Menu, X, Smartphone, ChevronDown, MapPin, Globe } from 'lucide-react';
import { ALL_DISTRICTS } from '../../utils/newsFilter';
import {
  ALL_EDITIONS_LIST,
  EDITIONS,
  LANGUAGE_LABELS,
  getBodyFontClass,
  getDistrictDisplayName,
  getHeadlineFontClass,
  getStoredStateCode,
  type LanguageCode,
  type StateCode,
} from '../../data/editions';
import { t } from '../../utils/translations';
import { formatLocalizedDate } from './portalUtils';
import { getPreferredPlayStoreUrl, openNativePlayStore } from '../../utils/playStoreHelper';
import PortalAdBanner from './PortalAdBanner';
import WebPushBellButton from '../WebPushBellButton';
import { syncWebDistrictTopic } from '../../services/pushNotificationService';

interface PortalHeaderProps {
  currentUser: User | null;
  language?: Language | LanguageCode;
  activeState?: StateCode;
  isRegionLocked?: boolean;
  onOpenRegionSetup?: () => void;
  onLoginClick: () => void;
  onAdminClick: () => void;
  onSpecialStoryClick?: () => void;
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  onSearchClick: () => void;
  onOpenClassifieds: () => void;
  selectedDistrict?: string;
  onSelectDistrict?: (dist: string, state?: string) => void;
}

const CATEGORY_DEFS: { id: string; tKey: string; hasDropdown?: boolean }[] = [
  { id: 'all', tKey: 'latest_news' },
  { id: 'ఆంధ్రప్రదేశ్', tKey: 'andhra_pradesh' },
  { id: 'తెలంగాణ', tKey: 'telangana' },
  { id: 'జిల్లా వార్తలు', tKey: 'district_news', hasDropdown: true },
  { id: 'రాజకీయం', tKey: 'politics' },
  { id: 'సినిమా', tKey: 'cinema' },
  { id: 'క్రీడలు', tKey: 'sports' },
  { id: 'క్రైమ్', tKey: 'crime' },
  { id: 'వ్యాపారం', tKey: 'business' },
  { id: 'జాతీయం', tKey: 'national' },
  { id: 'అంతర్జాతీయం', tKey: 'international' },
  { id: 'స్పెషల్ స్టోరీస్', tKey: 'special_stories' },
  { id: 'classifieds', tKey: 'classifieds_tab' },
];

export const PortalHeader: React.FC<PortalHeaderProps> = ({
  currentUser,
  language = Language.TELUGU,
  activeState,
  isRegionLocked = false,
  onOpenRegionSetup,
  onLoginClick,
  onAdminClick,
  selectedCategory,
  onSelectCategory,
  onSearchClick,
  selectedDistrict,
  onSelectDistrict,
}) => {
  const effectiveState: StateCode = activeState || getStoredStateCode();
  const langCode = String(language || 'te').toLowerCase() as LanguageCode;
  const headlineFont = getHeadlineFontClass(langCode);
  const bodyFont = getBodyFontClass(langCode);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentDateStr, setCurrentDateStr] = useState('');
  const [districtDropdownOpen, setDistrictDropdownOpen] = useState(false);
  const [dropdownPinned, setDropdownPinned] = useState(false);
  const [dropdownPos, setDropdownPos] = useState<{ left: number; width: number }>({ left: 0, width: 700 });
  const [activeDistrictTab, setActiveDistrictTab] = useState<StateCode>(effectiveState);
  const [mobileDistrictsOpen, setMobileDistrictsOpen] = useState(false);
  const [mobileStateExpanded, setMobileStateExpanded] = useState<StateCode | null>(effectiveState);

  useEffect(() => {
    setActiveDistrictTab(effectiveState);
    setMobileStateExpanded(effectiveState);
  }, [effectiveState]);

  const navContainerRef = useRef<HTMLDivElement>(null);
  const districtBtnRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const navCategories = useMemo(() => {
    const adminLabel = currentUser?.role === 'ADMIN'
      ? t(langCode, 'admin_label')
      : (currentUser?.role && ['STAFF_REPORTER', 'REGIONAL_INCHARGE', 'REPORTER'].includes(currentUser.role))
        ? t(langCode, 'reporter_desk')
        : t(langCode, 'admin_label');

    const localizedCats: { id: string; label: string; hasDropdown?: boolean }[] = [];
    for (const def of CATEGORY_DEFS) {
      if (def.id === 'ఆంధ్రప్రదేశ్' && effectiveState !== 'AP') continue;
      if (def.id === 'తెలంగాణ' && effectiveState !== 'TS') continue;
      localizedCats.push({
        id: def.id,
        label: t(langCode, def.tKey),
        hasDropdown: def.hasDropdown,
      });
      if (def.id === 'all' && effectiveState !== 'AP' && effectiveState !== 'TS') {
        localizedCats.push({
          id: effectiveState,
          label: EDITIONS[effectiveState]?.nativeName || EDITIONS[effectiveState]?.name || effectiveState,
        });
      }
    }

    return [
      ...localizedCats,
      { id: 'admin', label: adminLabel },
    ];
  }, [currentUser, isRegionLocked, effectiveState, langCode]);

  useEffect(() => {
    setCurrentDateStr(formatLocalizedDate(new Date(), langCode));
  }, [langCode]);

  const clearHoverTimer = () => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  const updateDropdownPosition = () => {
    const container = navContainerRef.current;
    const btn = districtBtnRef.current;
    if (!container || !btn) return;
    const containerRect = container.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    const maxAllowedWidth = Math.min(720, window.innerWidth - 24);
    const width = Math.max(280, Math.min(maxAllowedWidth, containerRect.width - 16));
    let left = btnRect.left - containerRect.left;
    if (left + width > containerRect.width - 8) {
      left = Math.max(8, containerRect.width - width - 8);
    }
    if (left < 8) left = 8;
    setDropdownPos({ left, width });
  };

  const openDropdownOnHover = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) return;
    clearHoverTimer();
    updateDropdownPosition();
    setDistrictDropdownOpen(true);
  };

  const scheduleHoverClose = () => {
    if (dropdownPinned) return;
    clearHoverTimer();
    hoverCloseTimerRef.current = setTimeout(() => {
      setDistrictDropdownOpen(false);
    }, 140);
  };

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inPanel = dropdownRef.current && dropdownRef.current.contains(target);
      const inBtn = districtBtnRef.current && districtBtnRef.current.contains(target);
      if (!inPanel && !inBtn) {
        setDistrictDropdownOpen(false);
        setDropdownPinned(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDistrictDropdownOpen(false);
        setDropdownPinned(false);
      }
    };
    const handleResize = () => {
      if (districtDropdownOpen) updateDropdownPosition();
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      clearHoverTimer();
    };
  }, [districtDropdownOpen]);

  const handleCategoryClick = (catId: string) => {
    if (catId === 'admin') {
      onAdminClick();
      setDistrictDropdownOpen(false);
      setDropdownPinned(false);
      setMobileMenuOpen(false);
      return;
    }
    if (catId === 'classifieds') {
      onSelectCategory('classifieds');
    } else if (catId === 'జిల్లా వార్తలు' || catId === 'districts_menu') {
      updateDropdownPosition();
      setDistrictDropdownOpen((prev) => !prev);
      setDropdownPinned((prev) => !prev);
      onSelectCategory('జిల్లా వార్తలు');
      return;
    } else {
      onSelectCategory(catId);
    }
    setDistrictDropdownOpen(false);
    setDropdownPinned(false);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDistrictSelect = (district: string, state: StateCode) => {
    setDistrictDropdownOpen(false);
    setDropdownPinned(false);
    setMobileMenuOpen(false);
    try {
      localStorage.setItem('user_selected_state', state);
      localStorage.setItem('user_local_district', district);
    } catch {}
    if (onSelectDistrict) {
      onSelectDistrict(district, state);
    } else {
      onSelectCategory(district);
    }
    syncWebDistrictTopic(district);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const trendingTags = effectiveState === 'AP'
    ? [
        { tag: '#అమరావతి', cat: 'ఆంధ్రప్రదేశ్' },
        { tag: '#సినిమా', cat: 'సినిమా' },
        { tag: '#రాజకీయం', cat: 'రాజకీయం' },
      ]
    : effectiveState === 'TS'
      ? [
          { tag: '#హైదరాబాద్', cat: 'తెలంగాణ' },
          { tag: '#సినిమా', cat: 'సినిమా' },
          { tag: '#రాజకీయం', cat: 'రాజకీయం' },
        ]
      : [
          { tag: `#${EDITIONS[effectiveState]?.nativeName || effectiveState}`, cat: effectiveState },
          { tag: `#${t(langCode, 'politics')}`, cat: 'రాజకీయం' },
          { tag: `#${t(langCode, 'cinema')}`, cat: 'సినిమా' },
        ];

  const brandName = langCode === 'te'
    ? { first: 'ఆల్ఫా', second: 'న్యూస్', sub: 'ALFA NEWS TELUGU' }
    : langCode === 'hi'
      ? { first: 'अल्फा', second: 'न्यूज़', sub: 'ALFA NEWS HINDI' }
      : langCode === 'pa'
        ? { first: 'ਅਲਫ਼ਾ', second: 'ਨਿਊਜ਼', sub: 'ALFA NEWS PUNJABI' }
        : langCode === 'gu'
          ? { first: 'આલ્ફા', second: 'ન્યૂઝ', sub: 'ALFA NEWS GUJARATI' }
          : { first: 'Alfa', second: 'News', sub: 'ALFA NEWS INDIA' };

  return (
    <header className={`w-full bg-white shadow-sm border-b border-gray-200 sticky top-0 z-40 transition-all ${bodyFont}`}>
      {/* 1. TOP SUB-BAR (Live Date, Editions, Social & App link) */}
      <div className="bg-slate-900 text-gray-300 text-xs py-1.5 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          {/* Left: Live Localized Date & Edition */}
          <div className={`flex items-center gap-3 ${bodyFont} text-sm`}>
            <span className="text-red-400 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping inline-block"></span>
              {t(langCode, 'live_broadcast')}
            </span>
            <span className="text-gray-400 hidden sm:inline">|</span>
            <span className="text-gray-200">{currentDateStr}</span>
            <span className="text-gray-400 hidden md:inline">|</span>
            <div className="hidden md:flex items-center gap-2 text-gray-300">
              <span className="text-gray-400">{t(langCode, 'edition_label')}</span>
              <span className="text-white font-semibold">
                {EDITIONS[effectiveState].nativeName} • {LANGUAGE_LABELS[(langCode as LanguageCode) || EDITIONS[effectiveState].primaryLanguage]?.nativeName}
              </span>
              {onOpenRegionSetup && (
                <button
                  type="button"
                  onClick={onOpenRegionSetup}
                  className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 underline underline-offset-2 transition-colors cursor-pointer"
                >
                  <Globe className="w-3 h-3" />
                  <span>{t(langCode, 'change_region_language')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Right: Trending tags & App download link */}
          <div className="flex items-center gap-3">
            <div className={`hidden lg:flex items-center gap-2 text-xs ${bodyFont} text-gray-400`}>
              <Flame className="w-3.5 h-3.5 text-orange-400 fill-orange-400" />
              <span>{t(langCode, 'trending_label')}</span>
              {trendingTags.map((item, idx) => (
                <React.Fragment key={item.tag}>
                  {idx > 0 && <span>•</span>}
                  <span className="text-white hover:text-red-400 cursor-pointer" onClick={() => onSelectCategory(item.cat)}>{item.tag}</span>
                </React.Fragment>
              ))}
            </div>

            <a
              href={getPreferredPlayStoreUrl()}
              onClick={(e) => {
                e.preventDefault();
                openNativePlayStore();
              }}
              className="inline-flex items-center gap-1 bg-red-600 hover:bg-red-700 text-white px-2.5 py-0.5 rounded text-xs transition-colors cursor-pointer"
            >
              <Smartphone className="w-3 h-3" />
              <span>{t(langCode, 'alfa_app')}</span>
            </a>
          </div>
        </div>
      </div>

      {/* 2. MAIN LOGO & AD BANNER SECTION */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col md:flex-row items-center justify-between gap-4">
        {/* LOGO - Official Android App Icon */}
        <div className="flex items-center justify-between w-full md:w-auto">
          <div 
            onClick={() => handleCategoryClick('all')} 
            className="cursor-pointer flex items-center gap-3 group select-none"
          >
            {/* App Icon */}
            <img
              src="/app_icon.png"
              alt={brandName.sub}
              className="w-12 h-12 md:w-14 md:h-14 rounded-2xl object-cover shadow-sm group-hover:scale-105 transition-transform border border-red-100"
            />

            {/* Logo Text */}
            <div className="flex flex-col">
              <div className="flex items-baseline gap-2">
                <span className={`${headlineFont} text-3xl md:text-4xl text-red-600 tracking-tight leading-none`}>
                  {brandName.first}
                </span>
                <span className={`${headlineFont} text-2xl md:text-3xl text-slate-800 leading-none`}>
                  {brandName.second}
                </span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-[10px] md:text-xs tracking-widest text-slate-500 uppercase font-poppins">
                  {brandName.sub}
                </span>
                <span className={`text-[10px] text-red-600 ${bodyFont} bg-red-50 px-1.5 py-0.2 rounded border border-red-200`}>
                  {t(langCode, 'tagline')}
                </span>
              </div>
            </div>
          </div>

          {/* Mobile menu hamburger button */}
          <div className="flex items-center gap-2 md:hidden">
            <button
              onClick={onSearchClick}
              className="p-2 text-gray-700 hover:text-red-600 rounded-lg hover:bg-gray-100"
              aria-label="Search"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-gray-700 hover:text-red-600 rounded-lg hover:bg-gray-100"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* TOP HEADER ADSENSE BANNER (728x90 Leaderboard / Responsive) */}
        <PortalAdBanner
          slot="7964147976"
          format="horizontal"
          variant="header"
        />
      </div>

      {/* 3. TOP MENU BAR (Category navigation & District Dropdown) */}
      <nav className="bg-red-700 text-white border-t border-red-800 shadow-inner relative">
        <div ref={navContainerRef} className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between relative">
          {/* Categories List */}
          <div className="flex-1 min-w-0 flex items-center space-x-1 sm:space-x-1.5 overflow-x-auto no-scrollbar py-1 pr-2">
            {navCategories.map((cat) => {
              const isSelected =
                selectedCategory === cat.id ||
                (cat.hasDropdown &&
                  (ALL_DISTRICTS.includes(selectedCategory) ||
                    (EDITIONS[effectiveState]?.districts || []).includes(selectedCategory)));

              if (cat.hasDropdown) {
                return (
                  <button
                    key={cat.id}
                    ref={districtBtnRef}
                    onMouseEnter={openDropdownOnHover}
                    onMouseLeave={scheduleHoverClose}
                    onClick={() => {
                      clearHoverTimer();
                      if (districtDropdownOpen && dropdownPinned) {
                        setDistrictDropdownOpen(false);
                        setDropdownPinned(false);
                      } else {
                        updateDropdownPosition();
                        setDistrictDropdownOpen(true);
                        setDropdownPinned(true);
                        onSelectCategory('జిల్లా వార్తలు');
                      }
                    }}
                    title={
                      isSelected && selectedCategory !== 'జిల్లా వార్తలు'
                        ? getDistrictDisplayName(selectedCategory, langCode)
                        : cat.label
                    }
                    className={`px-3 py-2 text-sm sm:text-base ${headlineFont} whitespace-nowrap transition-all rounded-md flex items-center gap-1 ${
                      isSelected || districtDropdownOpen
                        ? 'bg-white text-red-700 shadow-sm'
                        : 'text-white/95 hover:bg-red-800/80 hover:text-white'
                    }`}
                  >
                    <span>{cat.label}</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${districtDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>
                );
              }

              return (
                <button
                  key={cat.id}
                  onClick={() => handleCategoryClick(cat.id)}
                  className={`px-3 py-2 text-sm sm:text-base ${headlineFont} whitespace-nowrap transition-all rounded-md flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-white text-red-700 shadow-sm'
                      : 'text-white/95 hover:bg-red-800/80 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* DISTRICTS DROPDOWN PANEL (Rendered outside overflow-x-auto so it is never clipped) */}
          {districtDropdownOpen && (() => {
            const shownStateCode = isRegionLocked ? effectiveState : activeDistrictTab;
            const shownEdition = EDITIONS[shownStateCode] || EDITIONS.AP;
            const distLang = langCode === 'en' ? 'en' : shownEdition.primaryLanguage;
            return (
              <div
                ref={dropdownRef}
                onMouseEnter={openDropdownOnHover}
                onMouseLeave={scheduleHoverClose}
                style={{ left: `${dropdownPos.left}px`, width: `${dropdownPos.width}px` }}
                className="absolute top-full pt-1.5 z-50"
              >
                <div className="bg-white text-gray-900 rounded-2xl shadow-2xl border border-gray-200 p-4 sm:p-5 animate-fade-in font-mallanna">
                  {!isRegionLocked && (
                    <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-gray-200 mb-3 max-h-36 overflow-y-auto pr-1">
                      {ALL_EDITIONS_LIST.map((ed) => (
                        <button
                          key={ed.code}
                          onClick={() => setActiveDistrictTab(ed.code)}
                          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-ramabhadra transition-all ${
                            activeDistrictTab === ed.code
                              ? 'bg-red-600 text-white shadow-sm'
                              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                          }`}
                        >
                          <MapPin className="w-3 h-3" />
                          <span>{ed.nativeName} ({ed.districts.length})</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Header Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-red-600 shrink-0" />
                      <span className="text-sm font-ramabhadra text-gray-900">
                        {shownEdition.nativeName} ({shownEdition.name})
                      </span>
                      <span className="text-xs text-gray-500">
                        — {shownEdition.districts.length}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setDistrictDropdownOpen(false);
                          setDropdownPinned(false);
                          onSelectCategory('జిల్లా వార్తలు');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`text-xs px-2.5 py-1 rounded-lg transition-colors font-ramabhadra ${
                          selectedCategory === 'జిల్లా వార్తలు'
                            ? 'bg-red-600 text-white'
                            : 'bg-red-50 text-red-700 hover:bg-red-100'
                        }`}
                      >
                        {t(langCode, 'view_all')}
                      </button>
                      {isRegionLocked && onOpenRegionSetup && (
                        <button
                          type="button"
                          onClick={() => {
                            setDistrictDropdownOpen(false);
                            setDropdownPinned(false);
                            onOpenRegionSetup();
                          }}
                          className="text-xs text-red-600 hover:underline font-ramabhadra"
                        >
                          {t(langCode, 'change_region_language')}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Districts Grid (All districts visible in multi-column grid) */}
                  <div className="max-h-[380px] overflow-y-auto pr-1">
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
                      {shownEdition.districts.map((district) => {
                        const isDistActive = selectedCategory === district;
                        const label = getDistrictDisplayName(district, distLang);
                        return (
                          <button
                            key={district}
                            onClick={() => handleDistrictSelect(district, shownStateCode)}
                            className={`text-left px-3 py-2 rounded-xl text-xs sm:text-sm font-ramabhadra transition-all truncate ${
                              isDistActive
                                ? 'bg-red-600 text-white shadow-sm'
                                : 'bg-gray-50/80 hover:bg-red-50 hover:text-red-700 text-gray-800'
                            }`}
                            title={`${label} (${district})`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Dropdown Footer */}
                  <div className="pt-2.5 mt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                    <span>{t(langCode, 'app_name')} — {t(langCode, 'district_news')}</span>
                    <button
                      onClick={() => {
                        setDistrictDropdownOpen(false);
                        setDropdownPinned(false);
                      }}
                      className={`text-red-600 hover:underline ${headlineFont}`}
                    >
                      {t(langCode, 'close')} ✕
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

           {/* Right Action Buttons */}
           <div className="hidden md:flex items-center gap-2 pl-3 border-l border-red-800/60 shrink-0">
             {/* Web Push Alerts Bell */}
             <WebPushBellButton
               userId={currentUser?.id || null}
               district={selectedDistrict || currentUser?.district || null}
               variant="desktop"
             />

             {/* Search Button */}
             <button
               onClick={onSearchClick}
               className="p-2 text-white/90 hover:text-white hover:bg-red-800 rounded-lg transition-colors"
               title={t(langCode, 'search_placeholder')}
               aria-label={t(langCode, 'search_placeholder')}
             >
               <Search className="w-4 h-4" />
             </button>

             {/* Login / Profile Button */}
             {currentUser ? (
               <button
                 onClick={onAdminClick}
                 className={`flex items-center gap-1.5 bg-red-800 hover:bg-red-900 text-white px-3 py-1.5 rounded-lg text-xs ${headlineFont} transition-colors`}
               >
                 {currentUser.photoUrl ? (
                   <img src={currentUser.photoUrl} alt={currentUser.name} className="w-4 h-4 rounded-full" />
                 ) : (
                   <UserIcon className="w-3.5 h-3.5" />
                 )}
                 <span className="max-w-[80px] truncate">{currentUser.name}</span>
               </button>
             ) : (
               <button
                 onClick={onLoginClick}
                 className={`flex items-center gap-1 bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-lg text-xs ${headlineFont} transition-colors`}
               >
                 <LogIn className="w-3.5 h-3.5" />
                 <span>{t(langCode, 'login')}</span>
               </button>
             )}
           </div>
         </div>
       </nav>

       {/* 4. MOBILE DRAWER MENU */}
       {mobileMenuOpen && (
         <div className={`md:hidden bg-slate-900 text-white border-t border-slate-800 px-4 py-4 animate-fade-in space-y-4 max-h-[85vh] overflow-y-auto ${bodyFont}`}>
           <div className="flex items-center justify-between pb-2 border-b border-slate-800">
             <span className={`text-xs text-gray-400 ${bodyFont}`}>{currentDateStr}</span>
             <button
               onClick={() => { setMobileMenuOpen(false); onSearchClick(); }}
               className={`flex items-center gap-1 text-xs text-red-400 ${headlineFont}`}
             >
               <Search className="w-3.5 h-3.5" />
               <span>{t(langCode, 'search_placeholder')}</span>
             </button>
           </div>

           {/* Mobile Categories Grid */}
           <div className={`space-y-2 ${headlineFont} text-sm`}>
             {navCategories.map((cat) => {
               if (cat.hasDropdown) {
                 return (
                   <div key={cat.id} className="border border-slate-800 rounded-xl overflow-hidden">
                     <div className="flex items-center justify-between bg-slate-800/80">
                       <button
                         onClick={() => {
                           onSelectCategory('జిల్లా వార్తలు');
                           setMobileMenuOpen(false);
                           window.scrollTo({ top: 0, behavior: 'smooth' });
                         }}
                         className="flex-1 flex items-center gap-1.5 px-3 py-2.5 text-left text-white"
                       >
                         <MapPin className="w-4 h-4 text-red-400" />
                         <span>{t(langCode, 'district_news')}</span>
                       </button>
                      <button
                        onClick={() => setMobileDistrictsOpen(!mobileDistrictsOpen)}
                        className="p-2.5 text-gray-300 hover:text-white"
                        aria-label="జిల్లాల జాబితా"
                      >
                        <ChevronDown className={`w-4 h-4 transition-transform ${mobileDistrictsOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </div>

                    {/* Expandable districts for locked state (or all 9 states for Admin/Editor) */}
                    {mobileDistrictsOpen && (
                      <div className="p-3 bg-slate-950/70 space-y-3">
                        {(isRegionLocked ? [EDITIONS[effectiveState]] : ALL_EDITIONS_LIST).map((ed) => (
                          <div key={ed.code}>
                            <button
                              onClick={() => setMobileStateExpanded(mobileStateExpanded === ed.code ? null : ed.code)}
                              className="w-full flex items-center justify-between px-3 py-1.5 bg-slate-800 text-xs text-amber-300 rounded-lg"
                            >
                              <span>{ed.nativeName} ({ed.districts.length})</span>
                              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${mobileStateExpanded === ed.code ? 'rotate-180' : ''}`} />
                            </button>
                            {(isRegionLocked || mobileStateExpanded === ed.code) && (
                              <div className="grid grid-cols-2 gap-1.5 mt-2 max-h-48 overflow-y-auto pl-1">
                                {ed.districts.map((d) => (
                                  <button
                                    key={d}
                                    onClick={() => handleDistrictSelect(d, ed.code)}
                                    className="text-left text-xs text-gray-300 hover:text-white hover:bg-slate-800 px-2 py-1.5 rounded truncate"
                                  >
                                    {getDistrictDisplayName(d, ed.primaryLanguage)}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                        {isRegionLocked && onOpenRegionSetup && (
                          <button
                            type="button"
                            onClick={() => {
                              setMobileMenuOpen(false);
                              onOpenRegionSetup();
                            }}
                            className="w-full text-center text-xs text-red-400 hover:text-red-300 py-1.5"
                          >
                            {t(language, 'change_region_language')}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <button
                  key={cat.id}
                  onClick={() => handleCategoryClick(cat.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                    selectedCategory === cat.id
                      ? 'bg-red-600 text-white'
                      : 'text-gray-300 hover:bg-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
            {currentUser ? (
              <button
                onClick={() => { setMobileMenuOpen(false); onAdminClick(); }}
                className="flex items-center gap-2 text-sm text-gray-200"
              >
                <UserIcon className="w-4 h-4 text-red-400" />
                <span>{currentUser.name} ({t(langCode, 'profile_tab')})</span>
              </button>
            ) : (
              <button
                onClick={() => { setMobileMenuOpen(false); onLoginClick(); }}
                className={`flex items-center gap-2 text-sm text-red-400 ${headlineFont}`}
              >
                <LogIn className="w-4 h-4" />
                <span>{t(langCode, 'login')}</span>
              </button>
            )}

            <button
              onClick={() => { setMobileMenuOpen(false); onSearchClick(); }}
              className="p-2 text-gray-400 hover:text-white"
            >
              <Search className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </header>
  );
};

export default PortalHeader;
