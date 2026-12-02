import React, { useMemo, useState, useEffect } from 'react';
import { ArrowLeft, CheckCircle2, MapPin, X } from 'lucide-react';
import {
  ALL_EDITIONS_LIST,
  EDITIONS,
  LANGUAGE_LABELS,
  getBodyFontClass,
  getDistrictDisplayName,
  getHeadlineFontClass,
  getMandalsForDistrict,
  getStoredMandal,
  getStoredStateCode,
  getSubDistrictLabelForLang,
  resolveStateCode,
  saveEditionLock,
  validateLanguageForState,
  type LanguageCode,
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

const RegionSetupModal: React.FC<RegionSetupModalProps> = ({
  isMandatory,
  initialState,
  initialDistrict,
  initialMandal,
  initialLanguage,
  onCompleted,
  onClose,
}) => {
  const resolvedInitialState: StateCode =
    resolveStateCode(initialState) ||
    resolveStateCode(initialDistrict) ||
    getStoredStateCode();

  const [step, setStep] = useState<1 | 2>(1);
  const [selectedState, setSelectedState] = useState<StateCode>(resolvedInitialState);
  const [selectedLang, setSelectedLang] = useState<LanguageCode>(() =>
    validateLanguageForState(resolvedInitialState, initialLanguage)
  );
  const [selectedDistrict, setSelectedDistrict] = useState<string>(() => {
    const validDistricts = EDITIONS[resolvedInitialState]?.districts || [];
    const candidate = initialDistrict || '';
    if (candidate && validDistricts.includes(candidate)) return candidate;
    return '';
  });
  const [selectedMandal, setSelectedMandal] = useState<string>(() => {
    return initialMandal || getStoredMandal() || '';
  });

  const activeEdition = EDITIONS[selectedState] || EDITIONS.TS;
  const headlineFont = getHeadlineFontClass(selectedLang);
  const bodyFont = getBodyFontClass(selectedLang);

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
    const switched = code !== selectedState;
    setSelectedState(code);
    setSelectedLang(EDITIONS[code].primaryLanguage);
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
      className={`fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in ${bodyFont}`}
      onClick={() => {
        if (!isMandatory) onClose();
      }}
    >
      <div
        className="w-full max-w-lg bg-white text-gray-900 border border-gray-200 rounded-t-3xl sm:rounded-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-gradient-to-r from-red-50/80 to-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {step === 2 ? (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="p-2 rounded-full hover:bg-red-100 text-red-600 transition-colors shrink-0"
                aria-label={t(selectedLang, 'change_state')}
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
                  ? t(selectedLang, 'choose_your_state')
                  : t(selectedLang, 'region_and_language')}
              </h2>
              <p className="text-xs text-gray-500 truncate">
                {step === 1
                  ? t(selectedLang, 'choose_state_subtitle')
                  : `${activeEdition.nativeName} (${activeEdition.name})`}
              </p>
            </div>
          </div>

          {!isMandatory && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-500 hover:text-gray-800 transition-colors"
              aria-label={t(selectedLang, 'close')}
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {step === 1 ? (
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              {ALL_EDITIONS_LIST.map((ed) => {
                const isSelected = ed.code === selectedState;
                const stateHeadline = getHeadlineFontClass(ed.primaryLanguage);
                return (
                  <button
                    key={ed.code}
                    type="button"
                    onClick={() => handleStateTap(ed.code)}
                    className={`group flex flex-col items-center justify-center text-center p-3 rounded-2xl border transition-all active:scale-[0.98] ${
                      isSelected
                        ? 'bg-red-50/90 border-red-500 shadow-sm'
                        : 'bg-gray-50 hover:bg-red-50/50 border-gray-200 hover:border-red-300'
                    }`}
                  >
                    <StateIcon
                      stateCode={ed.code}
                      className="w-11 h-11 sm:w-12 sm:h-12 mb-2 group-hover:scale-105 transition-transform"
                    />
                    <span className={`${stateHeadline} text-sm text-gray-900 leading-snug line-clamp-1`}>
                      {ed.nativeName}
                    </span>
                    {ed.nativeName !== ed.name && (
                      <span className="text-[11px] text-gray-500 mt-0.5 line-clamp-1">
                        {ed.name}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <form onSubmit={handleConfirm} className="space-y-4">
              {/* Selected State Summary Card */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-red-50/70 border border-red-200">
                <div className="flex items-center gap-3 min-w-0">
                  <StateIcon stateCode={selectedState} className="w-10 h-10 shrink-0" />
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
                  className="text-xs text-red-600 hover:text-red-700 px-2.5 py-1.5 rounded-lg hover:bg-red-100/60 transition-colors shrink-0"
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

              {/* 2. Sub-District (Mandal / Tehsil / Taluka / Sub-Division) Dropdown */}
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

              {/* Confirm Button */}
              <button
                type="submit"
                disabled={!canConfirm}
                className={`w-full py-3.5 px-5 rounded-2xl text-white text-base flex items-center justify-center gap-2 transition-all shadow-md ${headlineFont} ${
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
