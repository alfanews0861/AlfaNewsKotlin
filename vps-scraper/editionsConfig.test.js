'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  EDITIONS_CONFIG,
  ALL_LANGUAGE_CODES,
  ALL_NEWS_COLLECTIONS,
  resolveStateCode,
  validateLanguageForState,
  isTargetLanguageScript,
  resolveScraperTarget,
  parseScraperStatesFilter,
  isCollectionActiveForStates,
  doesSourceMatchStateFilter,
  buildLocalizedTextMap,
  getReporterForLanguage,
  detectExpansionDistrict,
} = require('./editionsConfig');

test('Pan-India VPS scraper config covers all 36 states/UTs, 13 languages, and 13 collections', () => {
  assert.equal(Object.keys(EDITIONS_CONFIG).length, 36);
  assert.equal(ALL_LANGUAGE_CODES.length, 13);
  assert.equal(ALL_NEWS_COLLECTIONS.length, 13);
});

test('resolveScraperTarget routes all 13 language editions cleanly while preserving AP/TS on news', () => {
  assert.deepEqual(resolveScraperTarget({ stateCode: 'AP' }), { stateCode: 'AP', language: 'te', collectionName: 'news' });
  assert.deepEqual(resolveScraperTarget({ stateCode: 'TS' }), { stateCode: 'TS', language: 'te', collectionName: 'news' });
  assert.deepEqual(resolveScraperTarget({ stateCode: 'TN' }), { stateCode: 'TN', language: 'ta', collectionName: 'news_ta' });
  assert.deepEqual(resolveScraperTarget({ stateCode: 'KA' }), { stateCode: 'KA', language: 'kn', collectionName: 'news_kn' });
  assert.deepEqual(resolveScraperTarget({ stateCode: 'KL' }), { stateCode: 'KL', language: 'ml', collectionName: 'news_ml' });
  assert.deepEqual(resolveScraperTarget({ stateCode: 'MH' }), { stateCode: 'MH', language: 'mr', collectionName: 'news_mr' });
  assert.deepEqual(resolveScraperTarget({ stateCode: 'WB' }), { stateCode: 'WB', language: 'bn', collectionName: 'news_bn' });
  assert.deepEqual(resolveScraperTarget({ stateCode: 'OD' }), { stateCode: 'OD', language: 'or', collectionName: 'news_or' });
  assert.deepEqual(resolveScraperTarget({ stateCode: 'AS' }), { stateCode: 'AS', language: 'as', collectionName: 'news_as' });
  assert.deepEqual(resolveScraperTarget({ stateCode: 'JK' }), { stateCode: 'JK', language: 'ur', collectionName: 'news_ur' });
  assert.deepEqual(resolveScraperTarget({ stateCode: 'DL' }), { stateCode: 'DL', language: 'hi', collectionName: 'news_hi' });
  assert.equal(validateLanguageForState('TN', 'hi'), 'ta');
  assert.equal(resolveStateCode('Orissa'), 'OD');
  assert.equal(resolveStateCode('Pondicherry'), 'PY');
});

test('Region-based SCRAPER_STATES filter isolates PM2 workers cleanly', () => {
  const south = parseScraperStatesFilter('SOUTH');
  assert.equal(south.has('TN'), true);
  assert.equal(south.has('KA'), true);
  assert.equal(south.has('KL'), true);
  assert.equal(south.has('UP'), false);
  assert.equal(isCollectionActiveForStates('news_ta', south), true);
  assert.equal(isCollectionActiveForStates('news_kn', south), true);
  assert.equal(isCollectionActiveForStates('news_hi', south), false);
  assert.equal(doesSourceMatchStateFilter({ stateCode: 'TN' }, south), true);
  assert.equal(doesSourceMatchStateFilter({ stateCode: 'BR' }, south), false);
});

test('Cross-script purity validation accepts valid scripts and rejects contamination', () => {
  assert.equal(isTargetLanguageScript('சென்னை மெட்ரோ புதிய வழித்தடப் பணிகள்', 'ta'), true);
  assert.equal(isTargetLanguageScript('ಬೆಂಗಳೂರು ಮೆಟ್ರೋ ಹೊಸ ಮಾರ್ಗಕ್ಕೆ ಚಾಲನೆ', 'kn'), true);
  assert.equal(isTargetLanguageScript('കൊച്ചി മെട്രോ രണ്ടാം ഘട്ട നിർമ്മാണം', 'ml'), true);
  assert.equal(isTargetLanguageScript('কলকাতা মেট্রোর নতুন রুটে পরিষেবা', 'bn'), true);
  assert.equal(isTargetLanguageScript('ଭୁବନେଶ୍ୱରରେ ନୂତନ ପାନୀୟ ଜଳ ପ୍ରକଳ୍ପ', 'or'), true);
  assert.equal(isTargetLanguageScript('سری نگر میں نئے ترقیاتی منصوبے', 'ur'), true);
  // Reject Telugu contaminating Tamil
  assert.equal(isTargetLanguageScript('சென்னை వార్తలు చెన్నైలో భారీ వర్షం', 'ta'), false);
});

test('Ambiguous district detection never cross-routes without stateCodeHint', () => {
  assert.equal(detectExpansionDistrict('Bilaspur', '', '')?.state || null, null);
  assert.equal(detectExpansionDistrict('Bilaspur', '', 'CG')?.state, 'CG');
  assert.equal(detectExpansionDistrict('Bilaspur', '', 'HP')?.state, 'HP');
  assert.equal(detectExpansionDistrict('Chennai', '', 'TN')?.state, 'TN');
  assert.equal(detectExpansionDistrict('Patna', '', 'BR')?.state, 'BR');
});

test('Localized text map and culturally native reporters exist for all 12 non-Telugu languages', () => {
  for (const lang of ALL_LANGUAGE_CODES.filter((l) => l !== 'te')) {
    const rep = getReporterForLanguage(lang);
    assert.ok(rep && rep.id && rep.name, `Missing reporter pool for ${lang}`);
  }
  const taMap = buildLocalizedTextMap('சென்னை செய்தி', 'Chennai News', 'ta');
  assert.equal(taMap.ta, 'சென்னை செய்தி');
  assert.equal(taMap.local, 'சென்னை செய்தி');
  assert.equal(taMap.english, 'Chennai News');
  assert.equal(taMap.telugu, '');
});
