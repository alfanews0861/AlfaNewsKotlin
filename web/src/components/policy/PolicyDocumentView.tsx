import React, { useEffect } from 'react';
import {
  ensureScriptFontLoaded,
  getBodyFontClass,
  getHeadlineFontClass,
  isRtlLanguage,
  type LanguageCode,
} from '../../data/editions';
import { POLICY_DOCS, resolvePolicyLang, type StaticPolicyKey } from '../../data/policyTranslations';
import type { Language } from '../../types';

interface PolicyDocumentViewProps {
  policyKey: StaticPolicyKey;
  language?: Language | LanguageCode;
}

const PolicyDocumentView: React.FC<PolicyDocumentViewProps> = ({ policyKey, language }) => {
  const lang = resolvePolicyLang(language);
  const doc = POLICY_DOCS[lang][policyKey];
  const headlineFont = getHeadlineFontClass(lang);
  const bodyFont = getBodyFontClass(lang);
  const isRtl = isRtlLanguage(lang);

  useEffect(() => {
    ensureScriptFontLoaded(lang);
  }, [lang]);

  return (
    <article
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`bg-white p-5 sm:p-8 rounded-2xl text-base sm:text-lg leading-relaxed text-slate-800 ${bodyFont}`}
    >
      <h1 className={`${headlineFont} text-2xl sm:text-3xl text-slate-900 border-b border-slate-200 pb-4 mb-6`}>
        {doc.title}
      </h1>

      <div className="space-y-7">
        <p className="text-slate-700 leading-relaxed">{doc.intro}</p>

        {doc.sections.map((section, idx) => (
          <section key={idx} className="space-y-3 pt-2 border-t border-slate-100 first:border-t-0 first:pt-0">
            <h2 className={`${headlineFont} text-xl sm:text-2xl text-red-700`}>
              {section.heading}
            </h2>

            {section.paragraphs?.map((p, pIdx) => (
              <p key={pIdx} className="text-slate-700">
                {p}
              </p>
            ))}

            {section.bullets && section.bullets.length > 0 && (
              <ul className="list-disc list-inside space-y-2 text-slate-700 ps-2">
                {section.bullets.map((b, bIdx) => (
                  <li key={bIdx}>{b}</li>
                ))}
              </ul>
            )}

            {section.highlightBox && (
              <div className="bg-slate-50 p-4 sm:p-5 rounded-xl border border-slate-200 space-y-3">
                {section.highlightBox.title && (
                  <h3 className={`${headlineFont} text-lg text-slate-900`}>
                    {section.highlightBox.title}
                  </h3>
                )}
                <p className="text-sm sm:text-base text-slate-700">{section.highlightBox.body}</p>
                {section.highlightBox.email && (
                  <div className="flex flex-wrap items-center gap-2 bg-white px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm">
                    <span className="font-semibold text-red-600">Email:</span>
                    <a
                      href={`mailto:${section.highlightBox.email}`}
                      className="text-blue-600 font-medium hover:underline break-all"
                    >
                      {section.highlightBox.email}
                    </a>
                  </div>
                )}
                {section.highlightBox.note && (
                  <p className="text-xs sm:text-sm text-slate-600">{section.highlightBox.note}</p>
                )}
              </div>
            )}
          </section>
        ))}

        {doc.closing && (
          <p className="pt-5 border-t border-slate-200 text-slate-600 text-sm sm:text-base">
            {doc.closing}
          </p>
        )}
      </div>
    </article>
  );
};

export default PolicyDocumentView;
