import {
  ALL_STATE_CODES,
  ALL_LANGUAGE_CODES,
  ALL_NEWS_COLLECTIONS,
  AMBIGUOUS_DISTRICTS,
  EDITIONS,
  validateLanguageForState,
  getCollectionForEdition,
  resolveStateCode,
  resolveExpansionDistrict,
  getEditionTopic,
  getLocalizedField,
  isPostAllowedForStateEdition,
  isRtlLanguage,
} from './editions';
import { areMandalsMatching, extractDistrictAndMandal } from './location_data';

describe('Backend 36-Region Pan-India Multi-Edition Registry & Location Hierarchy', () => {
  test('registers all 36 states/UTs, 13 languages, and 13 collections with full district coverage', () => {
    expect(ALL_STATE_CODES).toHaveLength(36);
    expect(ALL_LANGUAGE_CODES).toHaveLength(13);
    expect(ALL_NEWS_COLLECTIONS).toHaveLength(13);

    const totalDistricts = ALL_STATE_CODES.reduce(
      (sum, code) => sum + EDITIONS[code].districts.length,
      0
    );
    expect(totalDistricts).toBeGreaterThanOrEqual(700);
    expect(isRtlLanguage('ur')).toBe(true);
    expect(isRtlLanguage('hi')).toBe(false);
    expect(isRtlLanguage('te')).toBe(false);
  });

  test('enforces strict state-bound languages with zero cross-state translation across all 36 regions', () => {
    expect(validateLanguageForState('GJ', 'te')).toBe('gu');
    expect(validateLanguageForState('GJ', 'gu')).toBe('gu');
    expect(validateLanguageForState('GJ', 'en')).toBe('en');

    expect(validateLanguageForState('PB', 'pa')).toBe('pa');
    expect(validateLanguageForState('PB', 'hi')).toBe('hi');
    expect(validateLanguageForState('PB', 'en')).toBe('en');
    expect(validateLanguageForState('PB', 'te')).toBe('pa');

    expect(validateLanguageForState('AP', 'te')).toBe('te');
    expect(validateLanguageForState('TS', 'en')).toBe('en');
    expect(validateLanguageForState('TS', 'hi')).toBe('te');

    expect(validateLanguageForState('TN', 'ta')).toBe('ta');
    expect(validateLanguageForState('TN', 'te')).toBe('ta');
    expect(validateLanguageForState('KA', 'kn')).toBe('kn');
    expect(validateLanguageForState('KL', 'ml')).toBe('ml');
    expect(validateLanguageForState('MH', 'mr')).toBe('mr');
    expect(validateLanguageForState('MH', 'hi')).toBe('hi');
    expect(validateLanguageForState('WB', 'bn')).toBe('bn');
    expect(validateLanguageForState('TR', 'bn')).toBe('bn');
    expect(validateLanguageForState('OD', 'or')).toBe('or');
    expect(validateLanguageForState('AS', 'as')).toBe('as');
    expect(validateLanguageForState('JK', 'ur')).toBe('ur');
    expect(validateLanguageForState('JK', 'ta')).toBe('ur');
    expect(validateLanguageForState('DL', 'hi')).toBe('hi');
    expect(validateLanguageForState('DL', 'en')).toBe('en');
    expect(validateLanguageForState('PY', 'ta')).toBe('ta');
  });

  test('routes AP & TS strictly to legacy news collection and all 34 other regions to language collections', () => {
    expect(getCollectionForEdition('AP', 'te')).toBe('news');
    expect(getCollectionForEdition('AP', 'en')).toBe('news');
    expect(getCollectionForEdition('TS', 'te')).toBe('news');
    expect(getCollectionForEdition('TS', 'en')).toBe('news');

    expect(getCollectionForEdition('UP', 'hi')).toBe('news_hi');
    expect(getCollectionForEdition('DL', 'hi')).toBe('news_hi');
    expect(getCollectionForEdition('PB', 'pa')).toBe('news_pa');
    expect(getCollectionForEdition('GJ', 'gu')).toBe('news_gu');
    expect(getCollectionForEdition('GA', 'en')).toBe('news_en');
    expect(getCollectionForEdition('TN', 'ta')).toBe('news_ta');
    expect(getCollectionForEdition('KA', 'kn')).toBe('news_kn');
    expect(getCollectionForEdition('KL', 'ml')).toBe('news_ml');
    expect(getCollectionForEdition('MH', 'mr')).toBe('news_mr');
    expect(getCollectionForEdition('WB', 'bn')).toBe('news_bn');
    expect(getCollectionForEdition('OD', 'or')).toBe('news_or');
    expect(getCollectionForEdition('AS', 'as')).toBe('news_as');
    expect(getCollectionForEdition('JK', 'ur')).toBe('news_ur');
  });

  test('disambiguates colliding Indian district names safely using explicit state context', () => {
    expect(AMBIGUOUS_DISTRICTS.has('hamirpur')).toBe(true);
    expect(AMBIGUOUS_DISTRICTS.has('bilaspur')).toBe(true);
    expect(AMBIGUOUS_DISTRICTS.has('balrampur')).toBe(true);
    expect(AMBIGUOUS_DISTRICTS.has('pratapgarh')).toBe(true);
    expect(AMBIGUOUS_DISTRICTS.has('bijapur')).toBe(true);

    // Without state hint, ambiguous districts must NOT guess an arbitrary state
    expect(resolveStateCode(null, 'Hamirpur')).toBeNull();
    expect(resolveStateCode(null, 'Bilaspur')).toBeNull();

    // With explicit state context, resolution is exact
    expect(resolveStateCode('HP', 'Hamirpur')).toBe('HP');
    expect(resolveStateCode('UP', 'Hamirpur')).toBe('UP');
    expect(resolveStateCode('CG', 'Bilaspur')).toBe('CG');
    expect(resolveStateCode('HP', 'Bilaspur')).toBe('HP');

    expect(resolveExpansionDistrict('Hamirpur', 'HP')).toEqual({ district: 'Hamirpur', stateCode: 'HP' });
    expect(resolveExpansionDistrict('Hamirpur', 'UP')).toEqual({ district: 'Hamirpur', stateCode: 'UP' });
    expect(resolveExpansionDistrict('Bilaspur', 'CG')).toEqual({ district: 'Bilaspur', stateCode: 'CG' });
  });

  test('resolves pan-India state codes, aliases, FCM topics, and localized fields across 13 languages', () => {
    expect(resolveStateCode('Andhra Pradesh')).toBe('AP');
    expect(resolveStateCode('తెలంగాణ')).toBe('TS');
    expect(resolveStateCode('उत्तर प्रदेश')).toBe('UP');
    expect(resolveStateCode('ગુજરાત')).toBe('GJ');
    expect(resolveStateCode('தமிழ்நாடு')).toBe('TN');
    expect(resolveStateCode('कर्नाटक')).toBe('KA');
    expect(resolveStateCode('महाराष्ट्र')).toBe('MH');
    expect(resolveStateCode('পশ্চিমবঙ্গ')).toBe('WB');
    expect(resolveStateCode('ଓଡ଼ିଶା')).toBe('OD');
    expect(resolveStateCode('Jammu and Kashmir')).toBe('JK');
    expect(resolveStateCode('Delhi')).toBe('DL');
    expect(resolveStateCode(null, 'Noida')).toBe('UP');
    expect(resolveStateCode(null, 'Mohali')).toBe('PB');
    expect(resolveStateCode(null, 'Chennai')).toBe('TN');
    expect(resolveStateCode(null, 'Kolkata')).toBe('WB');

    expect(resolveExpansionDistrict('नोएडा')).toEqual({ district: 'Gautam Buddha Nagar', stateCode: 'UP' });
    expect(resolveExpansionDistrict('અમદાવાદ')).toEqual({ district: 'Ahmedabad', stateCode: 'GJ' });
    expect(resolveExpansionDistrict('சென்னை')).toEqual({ district: 'Chennai', stateCode: 'TN' });
    expect(resolveExpansionDistrict('बेंगलुरु')).toEqual({ district: 'Bengaluru Urban', stateCode: 'KA' });

    expect(getEditionTopic('UP', 'hi')).toBe('edition_hi_up');
    expect(getEditionTopic('TN', 'ta')).toBe('edition_ta_tn');
    expect(getEditionTopic('JK', 'ur')).toBe('edition_ur_jk');
    expect(getEditionTopic('GJ', 'te')).toBe('edition_gu_gj');

    expect(getLocalizedField({ hi: 'ताज़ा खबर', english: 'Breaking News' }, 'hi')).toBe('ताज़ा खबर');
    expect(getLocalizedField({ ta: 'முக்கிய செய்தி', english: 'Breaking News' }, 'ta')).toBe('முக்கிய செய்தி');
    expect(getLocalizedField({ kn: 'ತಾಜಾ ಸುದ್ದಿ', english: 'Breaking News' }, 'kn')).toBe('ತಾಜಾ ಸುದ್ದಿ');
    expect(getLocalizedField({ ml: 'പ്രധാന വാർത്ത', english: 'Breaking News' }, 'ml')).toBe('പ്രധാന വാർത്ത');
    expect(getLocalizedField({ mr: 'ताज्या बातम्या', english: 'Breaking News' }, 'mr')).toBe('ताज्या बातम्या');
    expect(getLocalizedField({ bn: 'তাজা খবর', english: 'Breaking News' }, 'bn')).toBe('তাজা খবর');
    expect(getLocalizedField({ or: 'ତାଜା ଖବର', english: 'Breaking News' }, 'or')).toBe('ତାଜା ଖବର');
    expect(getLocalizedField({ as: 'তাজা খবৰ', english: 'Breaking News' }, 'as')).toBe('তাজা খবৰ');
    expect(getLocalizedField({ ur: 'تازہ خبر', english: 'Breaking News' }, 'ur')).toBe('تازہ خبر');
  });

  test('supports 3-tier Tehsil/Taluka/Sub-Division matching across expansion states for cross-mandal reporter attribution', () => {
    expect(areMandalsMatching('Tiswadi', 'Panaji')).toBe(true);
    expect(areMandalsMatching('Mohali', 'SAS Nagar')).toBe(true);
    expect(areMandalsMatching('Sanand', 'સાણંદ')).toBe(true);
    expect(areMandalsMatching('Tiswadi', 'Bardez')).toBe(false);

    const goaExtracted = extractDistrictAndMandal('Panaji smart city road work begins in Tiswadi taluka', '');
    expect(goaExtracted.district).toBe('North Goa');
    expect(goaExtracted.mandal).toBe('Tiswadi');

    const gjExtracted = extractDistrictAndMandal('સુરતના બારડોલી તાલુકામાં ભારે વરસાદ', '');
    expect(gjExtracted.district).toBe('Surat');
    expect(gjExtracted.mandal).toBe('Bardoli');
  });

  test('generates unique primary edition FCM topics for all 34 non-AP/TS states & UTs', () => {
    const seenTopics = new Set<string>();
    for (const code of ALL_STATE_CODES) {
      if (code === 'AP' || code === 'TS') continue;
      const computed = getEditionTopic(code, EDITIONS[code].primaryLanguage);
      expect(computed).toBe(`edition_${EDITIONS[code].primaryLanguage}_${code.toLowerCase()}`);
      seenTopics.add(computed);
    }
    expect(seenTopics.size).toBe(34);
  });

  test('strictly isolates AP vs TS even with English district names or missing state fields', () => {
    expect(resolveStateCode(null, 'Guntur')).toBe('AP');
    expect(resolveStateCode(null, 'Vijayawada')).toBe('AP');
    expect(resolveStateCode(null, 'Hyderabad')).toBe('TS');
    expect(resolveStateCode(null, 'Warangal')).toBe('TS');

    const englishGunturPost = {
      district: 'Guntur',
      category: 'Politics',
      headline: { telugu: 'గుంటూరులో కీలక సమావేశం' },
    };
    expect(isPostAllowedForStateEdition(englishGunturPost, 'AP')).toBe(true);
    expect(isPostAllowedForStateEdition(englishGunturPost, 'TS')).toBe(false);

    const englishHydPost = {
      district: 'Hyderabad',
      category: 'Politics',
      headline: { telugu: 'హైదరాబాద్‌లో సీఎం సమీక్ష' },
    };
    expect(isPostAllowedForStateEdition(englishHydPost, 'TS')).toBe(true);
    expect(isPostAllowedForStateEdition(englishHydPost, 'AP')).toBe(false);

    const untaggedApPolitics = {
      state: '',
      district: 'State',
      category: 'రాజకీయం',
      headline: { telugu: 'అమరావతిలో మంత్రి నారా లోకేష్ కీలక ప్రకటన' },
    };
    expect(isPostAllowedForStateEdition(untaggedApPolitics, 'AP')).toBe(true);
    expect(isPostAllowedForStateEdition(untaggedApPolitics, 'TS')).toBe(false);

    const nationalCinema = {
      state: '',
      district: 'National',
      category: 'సినిమా',
      headline: { telugu: 'హైదరాబాద్‌లో పాన్ ఇండియా సినిమా ఈవెంట్' },
    };
    expect(isPostAllowedForStateEdition(nationalCinema, 'AP')).toBe(true);
    expect(isPostAllowedForStateEdition(nationalCinema, 'TS')).toBe(true);
  });
});
