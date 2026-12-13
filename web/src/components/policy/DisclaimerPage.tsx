import React from 'react';
import type { Language } from '../../types';
import type { LanguageCode } from '../../data/editions';
import PolicyDocumentView from './PolicyDocumentView';

interface Props {
  language?: Language | LanguageCode;
}

const DisclaimerPage: React.FC<Props> = ({ language }) => (
  <PolicyDocumentView policyKey="disclaimer" language={language} />
);

export default DisclaimerPage;
