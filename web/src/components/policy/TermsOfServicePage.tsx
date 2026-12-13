import React from 'react';
import type { Language } from '../../types';
import type { LanguageCode } from '../../data/editions';
import PolicyDocumentView from './PolicyDocumentView';

interface Props {
  language?: Language | LanguageCode;
}

const TermsOfServicePage: React.FC<Props> = ({ language }) => (
  <PolicyDocumentView policyKey="terms" language={language} />
);

export default TermsOfServicePage;