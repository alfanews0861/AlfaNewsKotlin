import React from 'react';
import type { Language } from '../../types';
import type { LanguageCode } from '../../data/editions';
import PolicyDocumentView from './PolicyDocumentView';

interface Props {
  language?: Language | LanguageCode;
}

const PrivacyPolicyPage: React.FC<Props> = ({ language }) => (
  <PolicyDocumentView policyKey="privacy" language={language} />
);

export default PrivacyPolicyPage;
