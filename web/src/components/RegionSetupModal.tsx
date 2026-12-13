import React, { useMemo, useState, useEffect } from 'react';
import { ArrowLeft, CheckCircle2, Info, MapPin, Search, X } from 'lucide-react';
import {
  ALL_EDITIONS_LIST,
  EDITIONS,
  LANGUAGE_LABELS,
  ensureScriptFontLoaded,
  getBodyFontClass,
  getDistrictDisplayName,
  getHeadlineFontClass,
  getMandalsForDistrict,
  getStoredMandal,
  getStoredStateCode,
  getSubDistrictLabelForLang,
  isRegionSetupDone,
  isRtlLanguage,
  resolveStateCode,
  saveEditionLock,
  validateLanguageForState,
  type LanguageCode,
  type RegionGroup,
  type StateCode,
} from '../data/editions';
import { Language } from '../types';
import { t } from '../utils/translations';
import StateIcon from './StateIcon';

interface RegionSetupModalProps {
  isMandatory: boolean;
  initialState?: StateCode | string | null;
  initialDistrict?: string | null;
  initialMandal?: string | null;
  initialLanguage?: Language | LanguageCode | null;
  onCompleted: (selection: {
    stateCode: StateCode;
    district: string;
    mandal: string;
    language: Language;
  }) => void;
  onClose: () => void;
}

type RegionFilterKey = 'all' | RegionGroup;

const REGION_TABS: Array<{ key: RegionFilterKey; labelKey: string }> = [
  { key: 'all', labelKey: 'region_all' },
  { key: 'south', labelKey: 'region_south' },
  { key: 'north', labelKey: 'region_north' },
  { key: 'west_central', labelKey: 'region_west_central' },
  { key: 'east', labelKey: 'region_east' },
  { key: 'northeast', labelKey: 'region_northeast' },
  { key: 'ut', labelKey: 'region_ut' },
];

const SWITCH_TO_ENGLISH_HINT: Record<LanguageCode, string> = {
  te: 'మీ రాష్ట్ర భాష ఆటోమేటిక్‌గా ఎంచుకోబడింది. ఇంగ్లీష్‌లో చదవాలంటే సెట్టింగ్స్‌లో ఎప్పుడైనా భాష మార్చుకోవచ్చు.',
  hi: 'आपके राज्य की भाषा अपने आप चुनी गई है। यदि आप अंग्रेजी में पढ़ना चाहते हैं, तो सेटिंग्स में कभी भी भाषा बदल सकते हैं।',
  pa: 'ਤੁਹਾਡੇ ਰਾਜ ਦੀ ਭਾਸ਼ਾ ਆਪਣੇ ਆਪ ਚੁਣੀ ਗਈ ਹੈ। ਜੇ ਤੁਸੀਂ ਅੰਗਰੇਜ਼ੀ ਵਿੱਚ ਪੜ੍ਹਨਾ ਚਾਹੁੰਦੇ ਹੋ, ਤਾਂ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਕਦੇ ਵੀ ਭਾਸ਼ਾ ਬਦਲ ਸਕਦੇ ਹੋ।',
  gu: 'તમારા રાજ્યની ભાષા આપમેળે પસંદ થઈ છે. જો તમારે અંગ્રેજીમાં વાંચવું હોય, તો સેટિંગ્સમાં ગમે ત્યારે ભાષા બદલી શકો છો.',
  ta: 'உங்கள் மாநில மொழி தானாகத் தேர்ந்தெடுக்கப்பட்டது. ஆங்கிலம் வேண்டுமெனில் அமைப்புகளில் (Settings) எப்போது வேண்டுமானாலும் மாற்றலாம்.',
  kn: 'ನಿಮ್ಮ ರಾಜ್ಯದ ಭಾಷೆ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಆಯ್ಕೆಯಾಗಿದೆ. ಇಂಗ್ಲಿಷ್ ಬೇಕಿದ್ದರೆ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಯಾವಾಗ ಬೇಕಾದರೂ ಭಾಷೆ ಬದಲಿಸಬಹುದು.',
  ml: 'നിങ്ങളുടെ സംസ്ഥാന ഭാഷ സ്വയമേവ തിരഞ്ഞെടുത്തു. ഇംഗ്ലീഷ് വേണമെങ്കിൽ സെറ്റിംഗ്സിൽ എപ്പോൾ വേണമെങ്കിലും ഭാഷ മാറ്റാം.',
  mr: 'तुमच्या राज्याची भाषा आपोआप निवडली गेली आहे. इंग्रजी हवी असल्यास तुम्ही सेटिंग्जमध्ये कधीही भाषा बदलू शकता.',
  bn: 'আপনার রাজ্যের ভাষা স্বয়ংক্রিয়ভাবে নির্বাচিত হয়েছে। ইংরেজি চাইলে সেটিংস থেকে যেকোনো সময় ভাষা পরিবর্তন করতে পারবেন।',
  or: 'ଆପଣଙ୍କ ରାଜ୍ୟର ଭାଷା ସ୍ୱୟଂଚାଳିତ ଭାବେ ବଛାଯାଇଛି। ଇଂରାଜୀ ଚାହୁଁଥିଲେ ସେଟିଂସ୍‌ରେ ଯେକୌଣସି ସମୟରେ ଭାଷା ବଦଳାଇପାରିବେ।',
  as: 'আপোনাৰ ৰাজ্যৰ ভাষা স্বয়ংক্ৰিয়ভাৱে বাছনি কৰা হৈছে। ইংৰাজী বিচাৰিলে ছেটিঙত যিকোনো সময়তে ভাষা সলনি কৰিব পাৰে।',
  ur: 'آپ کی ریاست کی زبان خودکار طور پر منتخب ہو گئی ہے۔ اگر آپ انگریزی چاہتے ہیں تو سیٹنگز میں کبھی بھی زبان تبدیل کر سکتے ہیں۔',
  en: 'Your state language is selected by default. You can switch to English or change language anytime in Settings.',
};

const RegionSetupModal: React.FC<RegionSetupModalProps> = ({
  isMandatory,
  initialState,
  initialDistrict,
  initialMandal,
  initialLanguage,
  onCompleted,
  onClose,
}) => {
  const isFirstInstallSetup = isMandatory && !isRegionSetupDone();

  const resolvedInitialState: StateCode =
    resolveStateCode(initialState) ||
    resolveStateCode(initialDistrict) ||
    getStoredStateCode();

  const [step, setStep] = useState<1 | 2>(1);
  const [stateSearch, setStateSearch] = useState('');
  const [activeRegionTab, setActiveRegionTab] = useState<RegionFilterKey>('all');
  const [selectedState, setSelectedState] = useState<StateCode>(resolvedInitialState);
  const [hasPickedState, setHasPickedState] = useState<boolean>(!isFirstInstallSetup);
  const [selectedLang, setSelectedLang] = useState<LanguageCode>(() =>
    isFirstInstallSetup
      ? 'en'
      : validateLanguageForState(resolvedInitialState, initialLanguage)
  );
  const [selectedDistrict, setSelectedDistrict] = useState<string>(() => {
    if (isFirstInstallSetup) return '';
    const validDistricts = EDITIONS[resolvedInitialState]?.districts || [];
    const candidate = initialDistrict || '';
    if (candidate && validDistricts.includes(candidate)) return candidate;
    return '';
  });
  const [selectedMandal, setSelectedMandal] = useState<string>(() => {
    if (isFirstInstallSetup) return '';
    return initialMandal || getStoredMandal() || '';
  });

  // First-time onboarding Step 1 always renders in English so every user across India understands it immediately.
  const uiLang: LanguageCode = isFirstInstallSetup && step === 1 ? 'en' : selectedLang;

  useEffect(() => {
    ensureScriptFontLoaded(uiLang);
  }, [uiLang]);

  const activeEdition = EDITIONS[selectedState] || EDITIONS.TS;
  const headlineFont = getHeadlineFontClass(uiLang);
  const bodyFont = getBodyFontClass(uiLang);
  const isRtl = isRtlLanguage(uiLang);

  const filteredEditions = useMemo(() => {
    const q = stateSearch.trim().toLowerCase();
    return ALL_EDITIONS_LIST.filter((ed) => {
      if (activeRegionTab !== 'all' && ed.regionGroup !== activeRegionTab) {
        return false;
      }
      if (!q) return true;
      return (
        ed.code.toLowerCase().includes(q) ||
        ed.name.toLowerCase().includes(q) ||
        ed.nativeName.toLowerCase().includes(q) ||
        ed.capitalCity.toLowerCase().includes(q) ||
        ed.stateAliases.some((a) => a.toLowerCase().includes(q)) ||
        (ed.majorCities || []).some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [stateSearch, activeRegionTab]);

  const districtsList = activeEdition.districts;
  const mandalsList = useMemo(() => {
    if (!selectedDistrict) return [];
    return getMandalsForDistrict(selectedDistrict);
  }, [selectedDistrict]);

  useEffect(() => {
    if (
      selectedMandal &&
      mandalsList.length > 0 &&
      !mandalsList.some((m) => m.toLowerCase() === selectedMandal.toLowerCase())
    ) {
      setSelectedMandal('');
    }
  }, [mandalsList, selectedMandal]);

  const handleStateTap = (code: StateCode) => {
    const switched = !hasPickedState || code !== selectedState;
    const primary = EDITIONS[code].primaryLanguage;
    ensureScriptFontLoaded(primary);
    setHasPickedState(true);
    setSelectedState(code);
    setSelectedLang(primary);
    if (switched) {
      setSelectedDistrict('');
      setSelectedMandal('');
    }
    setStep(2);
  };

  const canConfirm =
    Boolean(selectedDistrict) && (mandalsList.length === 0 || Boolean(selectedMandal));

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirm) return;
    const validLang = saveEditionLock({
      stateCode: selectedState,
      district: selectedDistrict,
      mandal: selectedMandal,
      language: selectedLang,
      markSetupDone: true,
    }) as Language;

    onCompleted({
      stateCode: selectedState,
      district: selectedDistrict,
      mandal: selectedMandal,
      language: validLang,
    });
  };

  const subDistLabel = getSubDistrictLabelForLang(selectedState, selectedLang);

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in ${bodyFont}`}
      onClick={() => {
        if (!isMandatory) onClose();
      }}
    >
      <div
        className="w-full max-w-xl bg-white text-gray-900 border border-gray-200 rounded-t-3xl sm:rounded-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-gradient-to-r from-red-50/80 to-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {step === 2 ? (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-red-100 text-red-600 transition-colors shrink-0"
                aria-label={t(uiLang, 'change_state')}
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <MapPin className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className={`${headlineFont} text-lg sm:text-xl text-gray-900 truncate`}>
                {step === 1
                  ? t(uiLang, 'choose_your_state')
                  : t(uiLang, 'region_and_language')}
              </h2>
              <p className="text-xs text-gray-500 truncate">
                {step === 1
                  ? t(uiLang, 'choose_state_subtitle')
                  : `${activeEdition.nativeName} (${activeEdition.name})`}
              </p>
            </div>
          </div>

          {!isMandatory && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-500 hover:text-gray-800 transition-colors"
              aria-label={t(uiLang, 'close')}
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Search & Region Filter (Step 1) */}
        {step === 1 && (
          <div className="px-5 pt-3.5 pb-2 border-b border-gray-100 bg-white space-y-2.5 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={stateSearch}
                onChange={(e) => setStateSearch(e.target.value)}
                placeholder={t(uiLang, 'search_state_placeholder')}
                className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm text-gray-900 placeholder:text-gray-400 focus:bg-white focus:border-red-500 focus:ring-1 focus:ring-red-500 outline-none transition-colors"
              />
              {stateSearch && (
                <button
                  type="button"
                  onClick={() => setStateSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1.5"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {REGION_TABS.map((tab) => {
                const active = activeRegionTab === tab.key;
                const count =
                  tab.key === 'all'
                    ? ALL_EDITIONS_LIST.length
                    : ALL_EDITIONS_LIST.filter((e) => e.regionGroup === tab.key).length;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveRegionTab(tab.key)}
                    className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs whitespace-nowrap shrink-0 border transition-colors ${
                      active
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-red-50 hover:border-red-200'
                    }`}
                  >
                    {t(uiLang, tab.labelKey)} ({count})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          {step === 1 ? (
            filteredEditions.length > 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 sm:gap-3">
                {filteredEditions.map((ed) => {
                  const isSelected = hasPickedState && ed.code === selectedState;
                  const stateHeadline = getHeadlineFontClass(ed.primaryLanguage);
                  return (
                    <button
                      key={ed.code}
                      type="button"
                      onClick={() => handleStateTap(ed.code)}
                      className={`group flex flex-col items-center justify-center text-center p-2.5 sm:p-3 min-h-[96px] rounded-2xl border transition-all active:scale-[0.98] ${
                        isSelected
                          ? 'bg-red-50/90 border-red-500 shadow-sm'
                          : 'bg-gray-50 hover:bg-red-50/50 border-gray-200 hover:border-red-300'
                      }`}
                    >
                      <StateIcon
                        stateCode={ed.code}
                        className="w-11 h-11 mb-1.5 group-hover:scale-105 transition-transform"
                      />
                      <span className={`${stateHeadline} text-xs sm:text-sm text-gray-900 leading-snug line-clamp-1`}>
                        {ed.nativeName}
                      </span>
                      {ed.nativeName !== ed.name && (
                        <span className="text-[10px] sm:text-[11px] text-gray-500 mt-0.5 line-clamp-1">
                          {ed.name}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm text-gray-500">
                  No matching State or Union Territory found.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setStateSearch('');
                    setActiveRegionTab('all');
                  }}
                  className="px-4 py-2 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                >
                  Reset Search
                </button>
              </div>
            )
          ) : (
            <form onSubmit={handleConfirm} className="space-y-4">
              {/* Selected State Summary Card */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-red-50/70 border border-red-200">
                <div className="flex items-center gap-3 min-w-0">
                  <StateIcon stateCode={selectedState} className="w-11 h-11 shrink-0" />
                  <div className="min-w-0">
                    <div className={`${getHeadlineFontClass(activeEdition.primaryLanguage)} text-base text-gray-900 truncate`}>
                      {activeEdition.nativeName}
                    </div>
                    {activeEdition.nativeName !== activeEdition.name && (
                      <div className="text-xs text-gray-500 truncate">{activeEdition.name}</div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs text-red-600 hover:text-red-700 px-3 py-2 min-h-[36px] rounded-lg hover:bg-red-100/60 transition-colors shrink-0 whitespace-nowrap"
                >
                  {t(selectedLang, 'change_state')}
                </button>
              </div>

              {/* 1. District Dropdown */}
              <div>
                <label className="block text-xs text-gray-600 mb-1.5">
                  {t(selectedLang, 'select_district')} <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={selectedDistrict}
                  onChange={(e) => {
                    setSelectedDistrict(e.target.value);
                    setSelectedMandal('');
                  }}
                  className="w-full px-3.5 py-3 rounded-xl border border-gray-300 bg-white text-gray-900 text-sm focus:border-red-500 focus:ring-1 focus:ring-red-500 outline-none"
                >
                  <option value="">{t(selectedLang, 'select_district')}</option>
                  {districtsList.map((d) => {
                    const display = getDistrictDisplayName(d, selectedLang);
                    return (
                      <option key={d} value={d}>
                        {display !== d ? `${display} (${d})` : d}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* 2. Sub-District (Mandal / Tehsil / Taluka / Block / Sub-Division) Dropdown */}
              <div>
                <label className="block text-xs text-gray-600 mb-1.5">
                  {subDistLabel} {mandalsList.length > 0 && <span className="text-red-500">*</span>}
                </label>
                <select
                  required={mandalsList.length > 0}
                  disabled={!selectedDistrict || mandalsList.length === 0}
                  value={selectedMandal}
                  onChange={(e) => setSelectedMandal(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-xl border border-gray-300 bg-white text-gray-900 text-sm focus:border-red-500 focus:ring-1 focus:ring-red-500 outline-none disabled:bg-gray-100 disabled:text-gray-400"
                >
                  <option value="">
                    {t(selectedLang, 'select_mandal_placeholder')}
                  </option>
                  {mandalsList.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. Language Dropdown (Strictly State-Bound Languages ONLY) */}
              <div>
                <label className="block text-xs text-gray-600 mb-1.5">
                  {t(selectedLang, 'select_language')}
                </label>
                <select
                  value={selectedLang}
                  onChange={(e) => setSelectedLang(e.target.value as LanguageCode)}
                  className="w-full px-3.5 py-3 rounded-xl border border-gray-300 bg-white text-gray-900 text-sm focus:border-red-500 focus:ring-1 focus:ring-red-500 outline-none"
                >
                  {activeEdition.supportedLanguages.map((code) => (
                    <option key={code} value={code}>
                      {LANGUAGE_LABELS[code].nativeName} ({LANGUAGE_LABELS[code].name})
                    </option>
                  ))}
                </select>
              </div>

              {/* Bilingual Settings Hint Banner */}
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
                <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs leading-relaxed">
                  <p className="text-slate-800">{SWITCH_TO_ENGLISH_HINT[selectedLang]}</p>
                  {selectedLang !== 'en' && (
                    <p className="text-[11px] text-slate-500">
                      You can switch to English or change language anytime in Settings.
                    </p>
                  )}
                </div>
              </div>

              {/* Confirm Button */}
              <button
                type="submit"
                disabled={!canConfirm}
                className={`w-full py-3.5 px-5 min-h-[48px] rounded-2xl text-white text-base flex items-center justify-center gap-2 transition-all shadow-md ${headlineFont} ${
                  canConfirm
                    ? 'bg-red-600 hover:bg-red-700 active:scale-[0.99] cursor-pointer'
                    : 'bg-gray-300 text-gray-500 cursor-not-allowed shadow-none'
                }`}
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>{t(selectedLang, 'confirm_edition')}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default RegionSetupModal;
