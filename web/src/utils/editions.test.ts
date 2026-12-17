import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_STATE_CODES,
  ALL_LANGUAGE_CODES,
  ALL_NEWS_COLLECTIONS,
  EDITIONS,
  validateLanguageForState,
  getCollectionForEdition,
  resolveStateCode,
  suggestStateFromCoords,
  isRtlLanguage,
  getMandalsForDistrict,
  getConstituencyForSubDistrict,
  getSiblingMandalsInConstituency,
  getHeadlineFontClass,
  getBodyFontClass,
  getLocalizedText,
  getSubDistrictLabelForLang,
  saveEditionLock,
  isRegionSetupDone,
  getStoredStateCode,
  getStoredMandal,
  isRegionalInchargeRole,
  getInchargeCollections,
  doesRecordMatchAssignedScope,
} from '../data/editions.ts';
import { isPostAllowedForHomeFeed } from './newsFeedBlender.ts';
import { isPostAllowedForState } from './newsFilter.ts';

test('Edition Registry covers all 36 Indian states & UTs, 13 languages, 13 collections, and 700+ districts', () => {
  assert.equal(ALL_STATE_CODES.length, 36);
  assert.equal(ALL_LANGUAGE_CODES.length, 13);
  assert.equal(ALL_NEWS_COLLECTIONS.length, 13);
  const totalDistricts = ALL_STATE_CODES.reduce(
    (sum, code) => sum + EDITIONS[code].districts.length,
    0
  );
  assert.ok(totalDistricts >= 700, `Expected >= 700 districts across 36 regions, got ${totalDistricts}`);
});

test('Strict state-bound language validation blocks cross-state translation across all 36 regions', () => {
  // Gujarat must NEVER allow Telugu — falls back to Gujarati
  assert.equal(validateLanguageForState('GJ', 'te'), 'gu');
  assert.equal(validateLanguageForState('GJ', 'gu'), 'gu');
  assert.equal(validateLanguageForState('GJ', 'en'), 'en');

  // Punjab allows Punjabi, Hindi, English only
  assert.equal(validateLanguageForState('PB', 'pa'), 'pa');
  assert.equal(validateLanguageForState('PB', 'hi'), 'hi');
  assert.equal(validateLanguageForState('PB', 'en'), 'en');
  assert.equal(validateLanguageForState('PB', 'te'), 'pa');

  // AP & TS allow Telugu and English only
  assert.equal(validateLanguageForState('AP', 'te'), 'te');
  assert.equal(validateLanguageForState('TS', 'en'), 'en');
  assert.equal(validateLanguageForState('TS', 'gu'), 'te');

  // Pan-India new native editions
  assert.equal(validateLanguageForState('TN', 'ta'), 'ta');
  assert.equal(validateLanguageForState('TN', 'hi'), 'ta');
  assert.equal(validateLanguageForState('KA', 'kn'), 'kn');
  assert.equal(validateLanguageForState('KL', 'ml'), 'ml');
  assert.equal(validateLanguageForState('MH', 'mr'), 'mr');
  assert.equal(validateLanguageForState('WB', 'bn'), 'bn');
  assert.equal(validateLanguageForState('TR', 'bn'), 'bn');
  assert.equal(validateLanguageForState('OD', 'or'), 'or');
  assert.equal(validateLanguageForState('AS', 'as'), 'as');
  assert.equal(validateLanguageForState('JK', 'ur'), 'ur');
  assert.equal(validateLanguageForState('DL', 'hi'), 'hi');
  assert.equal(validateLanguageForState('PY', 'ta'), 'ta');

  // RTL detection
  assert.equal(isRtlLanguage('ur'), true);
  assert.equal(isRtlLanguage('hi'), false);
  assert.equal(isRtlLanguage('te'), false);
});

test('Firestore collection partitioning maps all 13 editions and keeps AP/TS on legacy news collection', () => {
  assert.equal(getCollectionForEdition('AP', 'te'), 'news');
  assert.equal(getCollectionForEdition('AP', 'en'), 'news');
  assert.equal(getCollectionForEdition('TS', 'te'), 'news');
  assert.equal(getCollectionForEdition('TS', 'en'), 'news');

  assert.equal(getCollectionForEdition('UP', 'hi'), 'news_hi');
  assert.equal(getCollectionForEdition('UP', 'en'), 'news_en');
  assert.equal(getCollectionForEdition('DL', 'hi'), 'news_hi');
  assert.equal(getCollectionForEdition('BR', 'hi'), 'news_hi');
  assert.equal(getCollectionForEdition('PB', 'pa'), 'news_pa');
  assert.equal(getCollectionForEdition('GJ', 'gu'), 'news_gu');
  assert.equal(getCollectionForEdition('TN', 'ta'), 'news_ta');
  assert.equal(getCollectionForEdition('PY', 'ta'), 'news_ta');
  assert.equal(getCollectionForEdition('KA', 'kn'), 'news_kn');
  assert.equal(getCollectionForEdition('KL', 'ml'), 'news_ml');
  assert.equal(getCollectionForEdition('LD', 'ml'), 'news_ml');
  assert.equal(getCollectionForEdition('MH', 'mr'), 'news_mr');
  assert.equal(getCollectionForEdition('WB', 'bn'), 'news_bn');
  assert.equal(getCollectionForEdition('TR', 'bn'), 'news_bn');
  assert.equal(getCollectionForEdition('OD', 'or'), 'news_or');
  assert.equal(getCollectionForEdition('AS', 'as'), 'news_as');
  assert.equal(getCollectionForEdition('JK', 'ur'), 'news_ur');
  assert.equal(getCollectionForEdition('GA', 'en'), 'news_en');
  assert.equal(getCollectionForEdition('MN', 'en'), 'news_en');
});

test('Strict state isolation across AP/TS and shared-language Pan-India clusters', () => {
  const apStatePost: any = {
    id: 'ap-1',
    state: 'Andhra Pradesh',
    stateCode: 'AP',
    district: 'State',
    isGlobal: true,
    category: 'రాజకీయం',
    categories: ['రాజకీయం', 'Andhra Pradesh'],
    headline: { telugu: 'ఆంధ్రప్రదేశ్ ప్రభుత్వం కీలక నిర్ణయం' },
    content: { telugu: 'అమరావతిలో సమీక్షా సమావేశం జరిగింది.' },
  };

  const tsStatePost: any = {
    id: 'ts-1',
    state: 'Telangana',
    stateCode: 'TS',
    district: 'State',
    isGlobal: true,
    category: 'రాజకీయం',
    categories: ['రాజకీయం', 'Telangana'],
    headline: { telugu: 'తెలంగాణ అసెంబ్లీ బడ్జెట్ సమావేశాలు' },
    content: { telugu: 'హైదరాబాద్‌లో సీఎం సమీక్ష.' },
  };

  const nationalUniversalPost: any = {
    id: 'nat-1',
    state: '',
    district: 'National',
    isGlobal: true,
    category: 'జాతీయం',
    categories: ['జాతీయం', 'క్రీడలు'],
    headline: { telugu: 'భారత జట్టు ఘన విజయం' },
    content: { telugu: 'అంతర్జాతీయ క్రికెట్ టోర్నీలో భారత్ విజయం సాధించింది.' },
  };

  assert.equal(isPostAllowedForHomeFeed(tsStatePost, 'హైదరాబాద్', 'TS'), true);
  assert.equal(isPostAllowedForHomeFeed(nationalUniversalPost, 'హైదరాబాద్', 'TS'), true);
  assert.equal(isPostAllowedForHomeFeed(apStatePost, 'హైదరాబాద్', 'TS'), false);

  assert.equal(isPostAllowedForHomeFeed(apStatePost, 'విశాఖపట్నం', 'AP'), true);
  assert.equal(isPostAllowedForHomeFeed(nationalUniversalPost, 'విశాఖపట్నం', 'AP'), true);
  assert.equal(isPostAllowedForHomeFeed(tsStatePost, 'విశాఖపట్నం', 'AP'), false);

  // Shared Hindi collection: UP vs Bihar vs Rajasthan vs Delhi
  const biharPost: any = {
    id: 'br-1',
    state: 'Bihar',
    stateCode: 'BR',
    district: 'Patna',
    isGlobal: true,
    category: 'Politics',
    headline: { hi: 'पटना में बिहार कैबिनेट की बैठक' },
    content: { hi: 'बिहार सरकार ने नया बजट प्रस्ताव पास किया।' },
  };
  assert.equal(isPostAllowedForState(biharPost, 'BR'), true);
  assert.equal(isPostAllowedForState(biharPost, 'UP'), false);
  assert.equal(isPostAllowedForState(biharPost, 'RJ'), false);
  assert.equal(isPostAllowedForState(biharPost, 'DL'), false);

  // Shared Bengali collection: WB vs Tripura
  const tripuraPost: any = {
    id: 'tr-1',
    state: 'Tripura',
    stateCode: 'TR',
    district: 'West Tripura',
    category: 'Local',
    headline: { bn: 'আগরতলায় ত্রিপুরা সরকারের নতুন প্রকল্প' },
    content: { bn: 'ত্রিপুরার উন্নয়নে নতুন উদ্যোগ।' },
  };
  assert.equal(isPostAllowedForState(tripuraPost, 'TR'), true);
  assert.equal(isPostAllowedForState(tripuraPost, 'WB'), false);

  // Shared Tamil collection: TN vs Puducherry
  const pyPost: any = {
    id: 'py-1',
    state: 'Puducherry',
    stateCode: 'PY',
    district: 'Puducherry',
    category: 'Local',
    headline: { ta: 'புதுச்சேரி அரசு புதிய அறிவிப்பு' },
    content: { ta: 'புதுச்சேரி மக்களுக்கு புதிய திட்டம்.' },
  };
  assert.equal(isPostAllowedForState(pyPost, 'PY'), true);
  assert.equal(isPostAllowedForState(pyPost, 'TN'), false);
});

test('Ambiguous Indian districts never misroute without explicit stateCode', () => {
  // Without explicit state, ambiguous districts must return null (safe) rather than guessing wrong state
  assert.equal(resolveStateCode(undefined, 'Hamirpur'), null);
  assert.equal(resolveStateCode(undefined, 'Bilaspur'), null);
  assert.equal(resolveStateCode(undefined, 'Pratapgarh'), null);
  assert.equal(resolveStateCode(undefined, 'Aurangabad'), null);

  // With explicit state, disambiguates cleanly
  assert.equal(resolveStateCode('HP', 'Hamirpur'), 'HP');
  assert.equal(resolveStateCode('UP', 'Hamirpur'), 'UP');
  assert.equal(resolveStateCode('CG', 'Bilaspur'), 'CG');
  assert.equal(resolveStateCode('HP', 'Bilaspur'), 'HP');
  assert.equal(resolveStateCode('BR', 'Aurangabad'), 'BR');
  assert.equal(resolveStateCode('MH', 'Aurangabad'), 'MH');
});

test('Haversine GPS centroid tie-breaking accurately detects small UTs and coastal states', () => {
  assert.equal(suggestStateFromCoords(28.6139, 77.2090), 'DL'); // New Delhi
  assert.equal(suggestStateFromCoords(30.7333, 76.7794), 'CH'); // Chandigarh
  assert.equal(suggestStateFromCoords(15.4909, 73.8278), 'GA'); // Panaji, Goa
  assert.equal(suggestStateFromCoords(13.0827, 80.2707), 'TN'); // Chennai
  assert.equal(suggestStateFromCoords(34.0837, 74.7973), 'JK'); // Srinagar
  assert.equal(suggestStateFromCoords(11.9416, 79.8083), 'PY'); // Puducherry
});

test('3-tier Sub-District -> Constituency -> District hierarchy works for expansion states', () => {
  assert.equal(resolveStateCode('Lucknow'), 'UP');
  assert.equal(resolveStateCode('Amritsar'), 'PB');
  assert.equal(resolveStateCode('Ahmedabad'), 'GJ');
  assert.equal(resolveStateCode('North Goa'), 'GA');
  assert.equal(resolveStateCode('Chennai'), 'TN');
  assert.equal(resolveStateCode('Bengaluru Urban'), 'KA');
  assert.equal(resolveStateCode('Ernakulam'), 'KL');
  assert.equal(resolveStateCode('Kolkata'), 'WB');

  const lucknowTehsils = getMandalsForDistrict('Lucknow');
  assert.ok(lucknowTehsils.length >= 4);

  const constituency = getConstituencyForSubDistrict('North Goa', 'Tiswadi');
  assert.ok(constituency && constituency.length > 0);

  const siblings = getSiblingMandalsInConstituency('North Goa', 'Tiswadi');
  assert.ok(siblings.some((s) => s.includes('Tiswadi')));
});

test('Multi-script font helpers & localized text fallback across all 13 scripts', () => {
  assert.equal(getHeadlineFontClass('te'), 'font-ramabhadra');
  assert.equal(getBodyFontClass('te'), 'font-mallanna');
  assert.equal(getHeadlineFontClass('hi'), 'font-headline-hi');
  assert.equal(getHeadlineFontClass('ta'), 'font-headline-ta');
  assert.equal(getHeadlineFontClass('kn'), 'font-headline-kn');
  assert.equal(getHeadlineFontClass('ml'), 'font-headline-ml');
  assert.equal(getHeadlineFontClass('mr'), 'font-headline-mr');
  assert.equal(getHeadlineFontClass('bn'), 'font-headline-bn');
  assert.equal(getHeadlineFontClass('or'), 'font-headline-or');
  assert.equal(getHeadlineFontClass('as'), 'font-headline-as');
  assert.equal(getHeadlineFontClass('ur'), 'font-headline-ur');
  assert.equal(getBodyFontClass('ur'), 'font-body-ur');

  const multi = { local: 'லக்னோ செய்தி', ta: 'சென்னை செய்தி', english: 'Chennai Breaking' };
  assert.equal(getLocalizedText(multi, 'ta'), 'சென்னை செய்தி');
  assert.equal(getLocalizedText(multi, 'en'), 'Chennai Breaking');
});

test('Region setup lock persists state, district, mandal, and state-bound language', () => {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
  };

  assert.equal(isRegionSetupDone(), false);

  const savedLang = saveEditionLock({
    stateCode: 'PB',
    district: 'Amritsar',
    mandal: 'Ajnala',
    language: 'te',
  });
  assert.equal(savedLang, 'pa');
  assert.equal(isRegionSetupDone(), true);
  assert.equal(getStoredStateCode(), 'PB');
  assert.equal(getStoredMandal(), 'Ajnala');
  assert.equal(store.get('user_local_district'), 'Amritsar');
  assert.equal(store.get('app_language'), 'pa');

  assert.equal(getSubDistrictLabelForLang('PB', 'pa'), 'ਤਹਿਸੀਲ');
  assert.equal(getSubDistrictLabelForLang('PB', 'hi'), 'तहसील');
  assert.equal(getSubDistrictLabelForLang('AP', 'te'), 'మండలం');
  assert.equal(getSubDistrictLabelForLang('TN', 'ta'), 'வட்டம்');
  assert.equal(getSubDistrictLabelForLang('JK', 'ur'), 'تحصیل');
});

test('Shared link cross-language fallback never renders empty headline or story', () => {
  assert.equal(getLocalizedText({ hi: 'लखनऊ की ताज़ा खबर' }, 'te'), 'लखनऊ की ताज़ा खबर');
  assert.equal(getLocalizedText({ telugu: 'అమరావతి వార్త' }, 'hi'), 'అమరావతి వార్త');
  assert.equal(getLocalizedText({ pa: 'ਪੰਜਾਬ ਦੀ ਖ਼ਬਰ' }, 'gu'), 'ਪੰਜਾਬ ਦੀ ਖ਼ਬਰ');
  assert.equal(getLocalizedText({ ta: 'சென்னை செய்தி' }, 'kn'), 'சென்னை செய்தி');
  assert.equal(getLocalizedText({ ur: 'سری نگر کی تازہ خبر' }, 'en'), 'سری نگر کی تازہ خبر');
});

test('State In-Charge assignedState scoping filters all 13 collections & 36 states cleanly', () => {
  assert.equal(isRegionalInchargeRole('REGIONAL_INCHARGE'), true);
  assert.equal(isRegionalInchargeRole('REPORTER'), false);

  const upIncharge = { role: 'REGIONAL_INCHARGE', assignedState: 'UP', assignedDistricts: [] };
  assert.deepEqual(getInchargeCollections(upIncharge), ['news_hi']);
  assert.equal(doesRecordMatchAssignedScope({ stateCode: 'UP', district: 'Lucknow' }, upIncharge), true);
  assert.equal(doesRecordMatchAssignedScope({ stateCode: 'UK', district: 'Dehradun' }, upIncharge), false);
  assert.equal(doesRecordMatchAssignedScope({ stateCode: 'AP', district: 'Guntur' }, upIncharge), false);

  const tnIncharge = { role: 'REGIONAL_INCHARGE', assignedState: 'TN', assignedDistricts: [] };
  assert.deepEqual(getInchargeCollections(tnIncharge), ['news_ta']);
  assert.equal(doesRecordMatchAssignedScope({ stateCode: 'TN', district: 'Chennai' }, tnIncharge), true);
  assert.equal(doesRecordMatchAssignedScope({ stateCode: 'PY', district: 'Puducherry' }, tnIncharge), false);

  const allIncharge = { role: 'REGIONAL_INCHARGE', assignedState: 'ALL', assignedDistricts: [] };
  assert.equal(getInchargeCollections(allIncharge).length, 13);
  assert.equal(doesRecordMatchAssignedScope({ stateCode: 'GJ', district: 'Ahmedabad' }, allIncharge), true);

  const districtOnlyIncharge = { role: 'REGIONAL_INCHARGE', assignedDistricts: ['Amritsar'] };
  assert.deepEqual(getInchargeCollections(districtOnlyIncharge), ['news_pa']);
  assert.equal(doesRecordMatchAssignedScope({ stateCode: 'PB', district: 'Amritsar' }, districtOnlyIncharge), true);
  assert.equal(doesRecordMatchAssignedScope({ stateCode: 'PB', district: 'Ludhiana' }, districtOnlyIncharge), false);
});

test('Strict AP vs TS separation handles English district names and state-specific topical stories', () => {
  assert.equal(resolveStateCode(null, 'Guntur'), 'AP');
  assert.equal(resolveStateCode(null, 'Vijayawada'), 'AP');
  assert.equal(resolveStateCode(null, 'Hyderabad'), 'TS');
  assert.equal(resolveStateCode(null, 'Warangal'), 'TS');

  const gunturEnglishPost: any = {
    id: 'ap-gnt',
    district: 'Guntur',
    category: 'విద్య',
    headline: { telugu: 'గుంటూరులో విద్యా శాఖ కీలక ప్రకటన' },
  };
  assert.equal(isPostAllowedForState(gunturEnglishPost, 'AP'), true);
  assert.equal(isPostAllowedForState(gunturEnglishPost, 'TS'), false);

  const untaggedTsAgriPost: any = {
    id: 'ts-agri',
    state: '',
    district: 'State',
    category: 'వ్యవసాయం',
    headline: { telugu: 'తెలంగాణ రైతు భరోసా నిధుల విడుదలపై సీఎం రేవంత్ రెడ్డి సమీక్ష' },
  };
  assert.equal(isPostAllowedForState(untaggedTsAgriPost, 'TS'), true);
  assert.equal(isPostAllowedForState(untaggedTsAgriPost, 'AP'), false);

  const universalCinemaPost: any = {
    id: 'univ-cin',
    state: '',
    district: 'National',
    category: 'సినిమా',
    headline: { telugu: 'హైదరాబాద్‌లో భారీ సినిమా ఈవెంట్' },
  };
  assert.equal(isPostAllowedForState(universalCinemaPost, 'AP'), true);
  assert.equal(isPostAllowedForState(universalCinemaPost, 'TS'), true);
});
