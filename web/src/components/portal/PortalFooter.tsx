import React from 'react';
import { Smartphone, Mail, MapPin, Heart } from 'lucide-react';
import { Language } from '../../types';
import { getPreferredPlayStoreUrl, openNativePlayStore } from '../../utils/playStoreHelper';
import {
  EDITIONS,
  getBodyFontClass,
  getHeadlineFontClass,
  getStoredStateCode,
  type LanguageCode,
  type StateCode,
} from '../../data/editions';
import { t } from '../../utils/translations';

interface PortalFooterProps {
  language?: Language | LanguageCode;
  activeState?: StateCode;
  isRegionLocked?: boolean;
  onSelectCategory: (category: string) => void;
  onOpenPolicyPage: (route: string) => void;
  onOpenClassifieds: () => void;
}

export const PortalFooter: React.FC<PortalFooterProps> = ({
  language = 'te',
  activeState,
  isRegionLocked = false,
  onSelectCategory,
  onOpenPolicyPage,
  onOpenClassifieds,
}) => {
  const effectiveState: StateCode = activeState || getStoredStateCode();
  const langCode = String(language || 'te').toLowerCase() as LanguageCode;
  const headlineFont = getHeadlineFontClass(langCode);
  const bodyFont = getBodyFontClass(langCode);

  const brandPair = langCode === 'te'
    ? { first: 'ఆల్ఫా', second: 'న్యూస్', sub: 'ALFA NEWS TELUGU' }
    : langCode === 'hi'
      ? { first: 'अल्फा', second: 'न्यूज़', sub: 'ALFA NEWS HINDI' }
      : langCode === 'pa'
        ? { first: 'ਅਲਫ਼ਾ', second: 'ਨਿਊਜ਼', sub: 'ALFA NEWS PUNJABI' }
        : langCode === 'gu'
          ? { first: 'આલ્ફા', second: 'ન્યૂઝ', sub: 'ALFA NEWS GUJARATI' }
          : { first: 'Alfa', second: 'News', sub: 'ALFA NEWS INDIA' };

  const aboutDesc = langCode === 'te'
    ? 'ఆల్ఫా న్యూస్ - తెలుగు ప్రజల కోసం నిరంతరం శ్రమించే స్వతంత్ర వార్తా మాధ్యమం. తాజా వార్తలు, వాస్తవ నివేదికలు, లోతైన విశ్లేషణలను ప్రజలకు నిష్పాక్షికంగా అందించడమే మా ధ్యేయం.'
    : langCode === 'hi'
      ? 'अल्फा न्यूज़ - आपके क्षेत्र की हर बड़ी और विश्वसनीय खबर आप तक पहुँचाने वाला स्वतंत्र समाचार मंच।'
      : langCode === 'pa'
        ? 'ਅਲਫ਼ਾ ਨਿਊਜ਼ - ਤੁਹਾਡੇ ਇਲਾਕੇ ਦੀਆਂ ਤਾਜ਼ਾ ਅਤੇ ਸੱਚੀਆਂ ਖ਼ਬਰਾਂ ਪਹੁੰਚਾਉਣ ਵਾਲਾ ਭਰੋਸੇਮੰਦ ਨਿਊਜ਼ ਪੋਰਟल।'
        : langCode === 'gu'
          ? 'આલ્ફા ન્યૂઝ - તમારા વિસ્તારના તાજા અને વિશ્વસનીય સમાચાર પહોંચાડતું સ્વતંત્ર ન્યૂઝ માધ્યમ.'
          : 'Alfa News - Independent hyper-local digital news network delivering verified reporting across Indian states.';

  const colHeaders = langCode === 'te'
    ? { cats: 'వార్తా వర్గాలు', links: 'ముఖ్యమైన లింకులు', contact: 'సంప్రదింపులు', follow: 'మమ్మల్ని అనుసరించండి:', rights: 'సర్వహక్కులు ప్రత్యేకించబడినవి.', madeFor: 'భారతీయ పాఠకుల కోసం రూపొందించబడింది', net: 'ఆల్ఫా న్యూస్ నెట్‌వర్క్' }
    : langCode === 'hi'
      ? { cats: 'समाचार श्रेणियाँ', links: 'महत्वपूर्ण लिंक', contact: 'संपर्क सूत्र', follow: 'हमें फ़ॉलो करें:', rights: 'सर्वाधिकार सुरक्षित।', madeFor: 'भारत के पाठकों के लिए निर्मित', net: 'अल्फा न्यूज़ नेटवर्क' }
      : langCode === 'pa'
        ? { cats: 'ਖ਼ਬਰ ਸ਼੍ਰੇਣੀਆਂ', links: 'ਮਹੱਤਵਪੂਰਨ ਲਿੰਕ', contact: 'ਸੰਪਰਕ ਕਰੋ', follow: 'ਸਾਨੂੰ ਫ਼ਾਲੋ ਕਰੋ:', rights: 'ਸਾਰੇ ਹੱਕ ਰਾਖਵੇਂ ਹਨ।', madeFor: 'ਤੁਹਾਡੇ ਇਲਾਕੇ ਦੀਆਂ ਖ਼ਬਰਾਂ ਲਈ', net: 'ਅਲਫ਼ਾ ਨਿਊਜ਼ ਨੈੱਟਵਰਕ' }
        : langCode === 'gu'
          ? { cats: 'સમાચાર શ્રેણીઓ', links: 'મહત્વની લિંક્સ', contact: 'સંપર્ક વિગતો', follow: 'અમને ફોલો કરો:', rights: 'સર્વાધિકાર સુરક્ષિત.', madeFor: 'વાચકો માટે વિશ્વસનીય સમાચાર', net: 'આલ્ફા ન્યૂઝ નેટવર્ક' }
          : { cats: 'News Sections', links: 'Quick Links', contact: 'Contact Us', follow: 'Follow Us:', rights: 'All rights reserved.', madeFor: 'Built for regional readers across India', net: 'Alfa News Network' };

  return (
    <footer className={`w-full bg-slate-950 text-gray-300 pt-12 pb-8 border-t-4 border-red-600 mt-16 ${bodyFont}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Top 4-Column Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-slate-800">
          {/* COLUMN 1: BRAND & ABOUT */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <img
                src="/app_icon.png"
                alt={brandPair.sub}
                className="w-11 h-11 rounded-2xl object-cover shadow-md border border-slate-700"
              />
              <div>
                <span className={`${headlineFont} text-2xl text-white tracking-tight`}>
                  {brandPair.first} <span className="text-red-500">{brandPair.second}</span>
                </span>
                <p className="text-[10px] text-gray-400 font-poppins tracking-widest uppercase">
                  {brandPair.sub}
                </p>
              </div>
            </div>

            <p className={`text-xs sm:text-sm text-gray-400 leading-relaxed ${bodyFont}`}>
              {aboutDesc}
            </p>

            {/* Mobile App Download Card */}
            <div className="pt-2">
              <a
                href={getPreferredPlayStoreUrl()}
                onClick={(e) => {
                  e.preventDefault();
                  openNativePlayStore();
                }}
                className="inline-flex items-center gap-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white px-3.5 py-2 rounded-xl transition-all hover:scale-105 group cursor-pointer"
              >
                <Smartphone className="w-5 h-5 text-red-500" />
                <div className="text-left font-poppins">
                  <span className="block text-[9px] uppercase tracking-wider text-gray-400">GET IT ON</span>
                  <span className="block text-xs text-gray-100 group-hover:text-red-400">Google Play</span>
                </div>
              </a>
            </div>
          </div>

          {/* COLUMN 2: CATEGORIES */}
          <div>
            <h3 className={`${headlineFont} text-base text-white border-b-2 border-red-600 pb-1.5 mb-4 inline-block`}>
              {colHeaders.cats}
            </h3>
            <ul className={`space-y-2 text-sm ${bodyFont}`}>
              <li>
                <button onClick={() => onSelectCategory('all')} className="hover:text-red-400 transition-colors text-left">
                  • {t(langCode, 'latest_news')}
                </button>
              </li>
              {(effectiveState === 'AP' || (!isRegionLocked && effectiveState === 'TS')) && (
                <li>
                  <button onClick={() => onSelectCategory('ఆంధ్రప్రదేశ్')} className="hover:text-red-400 transition-colors text-left">
                    • {t(langCode, 'andhra_pradesh')}
                  </button>
                </li>
              )}
              {(effectiveState === 'TS' || (!isRegionLocked && effectiveState === 'AP')) && (
                <li>
                  <button onClick={() => onSelectCategory('తెలంగాణ')} className="hover:text-red-400 transition-colors text-left">
                    • {t(langCode, 'telangana')}
                  </button>
                </li>
              )}
              {effectiveState !== 'AP' && effectiveState !== 'TS' && (
                <li>
                  <button onClick={() => onSelectCategory(effectiveState)} className="hover:text-red-400 transition-colors text-left">
                    • {EDITIONS[effectiveState]?.nativeName || effectiveState}
                  </button>
                </li>
              )}
              <li>
                <button onClick={() => onSelectCategory('జిల్లా వార్తలు')} className="hover:text-red-400 transition-colors text-left">
                  • {t(langCode, 'district_news')}
                </button>
              </li>
              <li>
                <button onClick={() => onSelectCategory('రాజకీయం')} className="hover:text-red-400 transition-colors text-left">
                  • {t(langCode, 'politics')}
                </button>
              </li>
              <li>
                <button onClick={() => onSelectCategory('సినిమా')} className="hover:text-red-400 transition-colors text-left">
                  • {t(langCode, 'cinema')}
                </button>
              </li>
              <li>
                <button onClick={() => onSelectCategory('క్రీడలు')} className="hover:text-red-400 transition-colors text-left">
                  • {t(langCode, 'sports')}
                </button>
              </li>
              <li>
                <button onClick={() => onSelectCategory('క్రైమ్')} className="hover:text-red-400 transition-colors text-left">
                  • {t(langCode, 'crime')}
                </button>
              </li>
              <li>
                <button onClick={() => onSelectCategory('వ్యాపారం')} className="hover:text-red-400 transition-colors text-left">
                  • {t(langCode, 'business')}
                </button>
              </li>
              <li>
                <button onClick={() => onSelectCategory('స్పెషల్ స్టోరీస్')} className="hover:text-red-400 transition-colors text-left">
                  • {t(langCode, 'special_stories')}
                </button>
              </li>
              <li>
                <button onClick={onOpenClassifieds} className="hover:text-red-400 transition-colors text-left">
                  • {t(langCode, 'classifieds_tab')}
                </button>
              </li>
            </ul>
          </div>

          {/* COLUMN 3: POLICY & LEGAL PAGES */}
          <div>
            <h3 className={`${headlineFont} text-base font-bold text-white border-b-2 border-red-600 pb-1.5 mb-4 inline-block`}>
              {colHeaders.links}
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <a href="/about" onClick={(e) => { e.preventDefault(); onOpenPolicyPage('about'); }} className="hover:text-red-400 transition-colors block">
                  • {t(langCode, 'about_portal')}
                </a>
              </li>
              <li>
                <a href="/contact" onClick={(e) => { e.preventDefault(); onOpenPolicyPage('contact'); }} className="hover:text-red-400 transition-colors block">
                  • {t(langCode, 'contact_us')}
                </a>
              </li>
              <li>
                <a href="/privacy-policy" onClick={(e) => { e.preventDefault(); onOpenPolicyPage('privacy-policy'); }} className="hover:text-red-400 transition-colors block">
                  • {t(langCode, 'privacy_policy')}
                </a>
              </li>
              <li>
                <a href="/terms" onClick={(e) => { e.preventDefault(); onOpenPolicyPage('terms'); }} className="hover:text-red-400 transition-colors block">
                  • {t(langCode, 'terms_of_use')}
                </a>
              </li>
              <li>
                <a href="/disclaimer" onClick={(e) => { e.preventDefault(); onOpenPolicyPage('disclaimer'); }} className="hover:text-red-400 transition-colors block">
                  • Disclaimer
                </a>
              </li>
              <li>
                <a href="/ad-policy" onClick={(e) => { e.preventDefault(); onOpenPolicyPage('ad-policy'); }} className="hover:text-red-400 transition-colors block">
                  • Ad Policy
                </a>
              </li>
              <li>
                <a href="/content-policy" onClick={(e) => { e.preventDefault(); onOpenPolicyPage('content-policy'); }} className="hover:text-red-400 transition-colors block">
                  • Content Policy
                </a>
              </li>
            </ul>
          </div>

          {/* COLUMN 4: CONTACT & SOCIAL CHANNELS */}
          <div className="space-y-4">
            <h3 className={`${headlineFont} text-base font-bold text-white border-b-2 border-red-600 pb-1.5 mb-4 inline-block`}>
              {colHeaders.contact}
            </h3>

            <div className="space-y-3 text-xs sm:text-sm text-gray-400">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span>{colHeaders.net} — {EDITIONS[effectiveState]?.nativeName || 'India'}.</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-red-500 shrink-0" />
                <a href="mailto:contact@alfanews.app" className="hover:text-white transition-colors">
                  contact@alfanews.app
                </a>
              </div>
            </div>

            {/* Social Media Links */}
            <div className="pt-2">
              <span className={`block text-xs ${headlineFont} text-gray-300 font-bold mb-2`}>
                {colHeaders.follow}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href="https://whatsapp.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-8 h-8 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center transition-transform hover:scale-110 shadow"
                  title="WhatsApp"
                >
                  💬
                </a>
                <a
                  href="https://youtube.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-transform hover:scale-110 shadow"
                  title="YouTube"
                >
                  ▶
                </a>
                <a
                  href="https://facebook.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center transition-transform hover:scale-110 shadow"
                  title="Facebook"
                >
                  f
                </a>
                <a
                  href="https://twitter.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center transition-transform hover:scale-110 shadow"
                  title="Twitter / X"
                >
                  𝕏
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Disclaimer */}
        <div className="pt-6 flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-gray-500">
          <p>© 2026 {brandPair.sub}. {colHeaders.rights}</p>
          <p className="flex items-center gap-1">
            {colHeaders.madeFor} <Heart className="w-3.5 h-3.5 text-red-500 fill-red-500" />
          </p>
        </div>
      </div>
    </footer>
  );
};

export default PortalFooter;
