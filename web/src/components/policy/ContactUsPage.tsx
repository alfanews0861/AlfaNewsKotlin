import React, { useState, useEffect } from 'react';
import { app } from '../../services/firebase';
import * as _functions from 'firebase/functions';
import { TS_DISTRICTS, AP_DISTRICTS, type Language } from '../../types';
import { MANDAL_DATA } from '../../data/mandalData';
import {
  ALL_EDITIONS_LIST,
  EDITIONS,
  ensureScriptFontLoaded,
  getBodyFontClass,
  getHeadlineFontClass,
  getMandalsForDistrict,
  getStoredStateCode,
  getSubDistrictLabelForLang,
  isRtlLanguage,
  type LanguageCode,
  type StateCode,
} from '../../data/editions';
import { CONTACT_STRINGS, resolvePolicyLang } from '../../data/policyTranslations';

const { getFunctions, httpsCallable } = _functions as any;

type InquiryKey = 'reporter' | 'general' | 'ads' | 'other';

interface ContactUsPageProps {
  language?: Language | LanguageCode;
}

const ContactUsPage: React.FC<ContactUsPageProps> = ({ language }) => {
  const lang = resolvePolicyLang(language);
  const copy = CONTACT_STRINGS[lang];
  const headlineFont = getHeadlineFontClass(lang);
  const bodyFont = getBodyFontClass(lang);
  const isRtl = isRtlLanguage(lang);

  const [inquiryKey, setInquiryKey] = useState<InquiryKey>('reporter');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [selectedState, setSelectedState] = useState<StateCode>(() => getStoredStateCode());
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedMandal, setSelectedMandal] = useState('');
  const [experience, setExperience] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    ensureScriptFontLoaded(lang);
  }, [lang]);

  useEffect(() => {
    if (window.location.hash.includes('apply-reporter')) {
      setInquiryKey('reporter');
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!name.trim() || !phone.trim() || !message.trim() || !selectedDistrict || !selectedMandal) {
      setFeedback({ type: 'error', text: copy.fillAllError });
      return;
    }

    setIsSubmitting(true);

    try {
      const functions = getFunctions(app, 'asia-south1');
      const sendEmail = httpsCallable(functions, 'sendContactEmail');

      const inquiryLabel = copy.inquiryTypes[inquiryKey];
      let compiledMessage = `Subject / Type: ${inquiryLabel} (${inquiryKey})\n\n`;
      compiledMessage += `Name: ${name}\n`;
      compiledMessage += `Phone: ${phone}\n`;
      if (email) compiledMessage += `Email: ${email}\n`;
      compiledMessage += `Location: ${selectedMandal}, ${selectedDistrict}, ${selectedState}\n`;
      if (experience) compiledMessage += `Experience: ${experience}\n`;
      compiledMessage += `\nMessage:\n${message}`;

      await sendEmail({
        name,
        phone,
        message: compiledMessage,
      });

      setFeedback({ type: 'success', text: copy.successMsg });
      setName('');
      setPhone('');
      setEmail('');
      setExperience('');
      setMessage('');
      setSelectedDistrict('');
      setSelectedMandal('');
    } catch (error: any) {
      console.error('Error sending message:', error);
      const text = error?.code === 'failed-precondition' ? copy.errorConfig : copy.errorGeneric;
      setFeedback({ type: 'error', text });
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeDistricts =
    EDITIONS[selectedState]?.districts || (selectedState === 'TS' ? TS_DISTRICTS : AP_DISTRICTS);
  const resolvedMandals = getMandalsForDistrict(selectedDistrict);
  const mandalsToDisplay =
    resolvedMandals.length > 0 ? resolvedMandals : MANDAL_DATA[selectedDistrict] || MANDAL_DATA['default'];
  const subDistrictLabel = getSubDistrictLabelForLang(selectedState, lang);

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`bg-white p-5 sm:p-8 rounded-2xl text-base sm:text-lg leading-relaxed text-slate-800 ${bodyFont}`}
    >
      <h1 className={`${headlineFont} text-2xl sm:text-3xl text-slate-900 border-b border-slate-200 pb-4 mb-6`}>
        {copy.title}
      </h1>

      <div className="space-y-8">
        <p className="text-slate-700">{copy.intro}</p>

        {/* Contact Form Section */}
        <div className="bg-slate-50 p-5 sm:p-6 rounded-xl border border-slate-200">
          <h2 className={`${headlineFont} text-xl sm:text-2xl text-red-700 mb-4`}>
            {copy.formTitle}
          </h2>

          {feedback && (
            <div
              role="status"
              className={`mb-4 p-3.5 rounded-xl border text-sm ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-slate-700 font-medium mb-1 text-sm sm:text-base">
                {copy.inquiryTypeLabel}
              </label>
              <select
                value={inquiryKey}
                onChange={(e) => setInquiryKey(e.target.value as InquiryKey)}
                className="w-full border border-slate-300 rounded-xl p-3 text-sm sm:text-base focus:ring-2 focus:ring-red-500 outline-none bg-white"
                disabled={isSubmitting}
              >
                {(['reporter', 'general', 'ads', 'other'] as InquiryKey[]).map((k) => (
                  <option key={k} value={k}>
                    {copy.inquiryTypes[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-medium mb-1 text-sm sm:text-base">
                {copy.nameLabel}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={copy.namePlaceholder}
                className="w-full border border-slate-300 rounded-xl p-3 text-sm sm:text-base bg-white focus:ring-2 focus:ring-red-500 outline-none"
                required
                disabled={isSubmitting}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-slate-700 font-medium mb-1 text-sm sm:text-base">
                  {copy.phoneLabel}
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={copy.phonePlaceholder}
                  className="w-full border border-slate-300 rounded-xl p-3 text-sm sm:text-base bg-white focus:ring-2 focus:ring-red-500 outline-none"
                  required
                  disabled={isSubmitting}
                />
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1 text-sm sm:text-base">
                  {copy.emailLabel}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={copy.emailPlaceholder}
                  className="w-full border border-slate-300 rounded-xl p-3 text-sm sm:text-base bg-white focus:ring-2 focus:ring-red-500 outline-none"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            {/* Location Selectors */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-slate-700 font-medium mb-1 text-sm sm:text-base">
                  {copy.stateLabel}
                </label>
                <select
                  className="w-full border border-slate-300 rounded-xl p-3 text-sm sm:text-base focus:ring-2 focus:ring-red-500 outline-none bg-white"
                  value={selectedState}
                  onChange={(e) => {
                    setSelectedState(e.target.value as StateCode);
                    setSelectedDistrict('');
                    setSelectedMandal('');
                  }}
                  disabled={isSubmitting}
                >
                  {ALL_EDITIONS_LIST.map((ed) => (
                    <option key={ed.code} value={ed.code}>
                      {ed.nativeName} ({ed.nameEn})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1 text-sm sm:text-base">
                  {copy.districtLabel}
                </label>
                <select
                  className="w-full border border-slate-300 rounded-xl p-3 text-sm sm:text-base focus:ring-2 focus:ring-red-500 outline-none bg-white"
                  value={selectedDistrict}
                  onChange={(e) => {
                    setSelectedDistrict(e.target.value);
                    setSelectedMandal('');
                  }}
                  required
                  disabled={isSubmitting}
                >
                  <option value="">{copy.districtPlaceholder}</option>
                  {activeDistricts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1 text-sm sm:text-base">
                  {subDistrictLabel}
                </label>
                <select
                  className="w-full border border-slate-300 rounded-xl p-3 text-sm sm:text-base focus:ring-2 focus:ring-red-500 outline-none bg-white"
                  value={selectedMandal}
                  onChange={(e) => setSelectedMandal(e.target.value)}
                  required
                  disabled={isSubmitting}
                >
                  <option value="">{copy.mandalPlaceholder}</option>
                  {mandalsToDisplay.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {inquiryKey === 'reporter' && (
              <div>
                <label className="block text-slate-700 font-medium mb-1 text-sm sm:text-base">
                  {copy.experienceLabel}
                </label>
                <input
                  type="text"
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                  placeholder={copy.experiencePlaceholder}
                  className="w-full border border-slate-300 rounded-xl p-3 text-sm sm:text-base bg-white focus:ring-2 focus:ring-red-500 outline-none"
                  disabled={isSubmitting}
                />
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-medium mb-1 text-sm sm:text-base">
                {inquiryKey === 'reporter' ? copy.messageLabelReporter : copy.messageLabelGeneral}
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
                placeholder={
                  inquiryKey === 'reporter'
                    ? copy.messagePlaceholderReporter
                    : copy.messagePlaceholderGeneral
                }
                className="w-full border border-slate-300 rounded-xl p-3 text-sm sm:text-base bg-white focus:ring-2 focus:ring-red-500 outline-none"
                required
                disabled={isSubmitting}
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full text-white font-semibold py-3 min-h-[48px] rounded-xl transition-colors text-base ${
                isSubmitting
                  ? 'bg-red-400 cursor-not-allowed'
                  : 'bg-red-600 hover:bg-red-700 shadow-sm active:scale-[0.99]'
              }`}
            >
              {isSubmitting ? copy.submittingBtn : copy.submitBtn}
            </button>
          </form>
        </div>

        <div className="space-y-2">
          <h2 className={`${headlineFont} text-xl text-red-700`}>
            {copy.generalInquiriesHeading}
          </h2>
          <p className="text-slate-700">{copy.generalInquiriesBody}</p>
          <p className="mt-1">
            <strong>{copy.emailPrefix}</strong>{' '}
            <a href="mailto:contact@alfanews.app" className="text-blue-600 hover:underline">
              contact@alfanews.app
            </a>
          </p>
        </div>

        <div className="space-y-2">
          <h2 className={`${headlineFont} text-xl text-red-700`}>
            {copy.officeHeading}
          </h2>
          <p className="text-slate-700">{copy.officeBody}</p>
          <address className="mt-2 not-italic bg-slate-50 p-4 rounded-xl border border-slate-200 text-sm sm:text-base text-slate-700">
            <strong>Alfa News,</strong>
            <br />
            Alfa New Gen Platforms,
            <br />
            Palam Najafgarh Road,
            <br />
            Sector 12 Dwarka,
            <br />
            Dwarka, Delhi, 110078
          </address>
        </div>

        <p className="pt-4 border-t border-slate-200 text-center text-sm text-slate-600">
          {copy.closingNote}
        </p>
      </div>
    </div>
  );
};

export default ContactUsPage;
