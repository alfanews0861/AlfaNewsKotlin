/**
 * Alfa News — Unified Pan-India 36-Region (28 States + 8 UTs) × 13-Language Edition Registry
 *
 * Strict Rules:
 * 1. Zero Cross-State Mixing: Every state/UT receives strictly own-state + National/Universal news only.
 * 2. Strict State-Bound Languages: NO cross-state translation (e.g., TN -> ta/en, GJ -> gu/en, AP/TS -> te/en).
 * 3. Collection Partitioning (13 collections):
 *    - `news`    -> Telugu (AP, TS) [100% UNTOUCHED for 98,000+ legacy articles]
 *    - `news_hi` -> Hindi (UP, UK, HP, RJ, MP, CG, HR, BR, JH, DL, CH)
 *    - `news_pa` -> Punjabi (PB, CH)
 *    - `news_gu` -> Gujarati (GJ, DN)
 *    - `news_en` -> English (GA, MN, AR, ML, MZ, NL, SK, LA, AN & English mode for non-AP/TS)
 *    - `news_ta` -> Tamil (TN, PY, AN)
 *    - `news_kn` -> Kannada (KA)
 *    - `news_ml` -> Malayalam (KL, LD)
 *    - `news_mr` -> Marathi (MH, GA)
 *    - `news_bn` -> Bengali (WB, TR, AS, AN)
 *    - `news_or` -> Odia (OD)
 *    - `news_as` -> Assamese (AS)
 *    - `news_ur` -> Urdu — RTL (JK, LA)
 * 4. Zero-Bold rounded Ek Type / Noto script typography with lazy on-demand font loading for the 8 new scripts.
 */

import { AP_DISTRICTS, TS_DISTRICTS, MANDAL_DATA, Language } from '../types.ts';
import { EXPANSION_LOCATIONS, type ExpansionStateCode } from './expansionLocations.ts';

export type StateCode =
  | 'AP' | 'TS'
  | 'TN' | 'KA' | 'KL'
  | 'MH' | 'GJ' | 'GA' | 'RJ' | 'MP' | 'CG'
  | 'UP' | 'UK' | 'HP' | 'PB' | 'HR'
  | 'BR' | 'JH' | 'WB' | 'OD'
  | 'AS' | 'TR' | 'MN' | 'AR' | 'ML' | 'MZ' | 'NL' | 'SK'
  | 'DL' | 'JK' | 'LA' | 'CH' | 'PY' | 'DN' | 'AN' | 'LD';

export type LanguageCode =
  | 'te' | 'hi' | 'pa' | 'gu' | 'en'
  | 'ta' | 'kn' | 'ml' | 'mr' | 'bn' | 'or' | 'as' | 'ur';

export type NewsCollectionName =
  | 'news' | 'news_hi' | 'news_pa' | 'news_gu' | 'news_en'
  | 'news_ta' | 'news_kn' | 'news_ml' | 'news_mr' | 'news_bn' | 'news_or' | 'news_as' | 'news_ur';

export type RegionGroup = 'south' | 'north' | 'west_central' | 'east' | 'northeast' | 'ut';

export const ALL_LANGUAGE_CODES: LanguageCode[] = [
  'te', 'hi', 'pa', 'gu', 'en',
  'ta', 'kn', 'ml', 'mr', 'bn', 'or', 'as', 'ur',
];

export const ALL_NEWS_COLLECTIONS: NewsCollectionName[] = [
  'news', 'news_hi', 'news_pa', 'news_gu', 'news_en',
  'news_ta', 'news_kn', 'news_ml', 'news_mr', 'news_bn', 'news_or', 'news_as', 'news_ur',
];

export const COLLECTION_TO_DEFAULT_LANG: Record<NewsCollectionName, LanguageCode> = {
  news: 'te',
  news_hi: 'hi',
  news_pa: 'pa',
  news_gu: 'gu',
  news_en: 'en',
  news_ta: 'ta',
  news_kn: 'kn',
  news_ml: 'ml',
  news_mr: 'mr',
  news_bn: 'bn',
  news_or: 'or',
  news_as: 'as',
  news_ur: 'ur',
};

export interface EditionConfig {
  code: StateCode;
  name: string;
  nativeName: string;
  nameEn: string;
  nameNative: string;
  regionGroup: RegionGroup;
  isUnionTerritory?: boolean;
  primaryLanguage: LanguageCode;
  supportedLanguages: LanguageCode[];
  collectionName: NewsCollectionName;
  subDistrictLabel: string;
  subDistrictNativeLabel: string;
  districts: string[];
  stateAliases: string[];
  /** Strong state-specific keywords used to block cross-state bleed */
  stateIdentifiers: string[];
  /** Approximate geographic bounds + centroid for accurate GPS suggestion */
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number };
  centroid: { lat: number; lng: number };
  capitalCity: string;
  majorCities?: string[];
}

export const LANGUAGE_LABELS: Record<LanguageCode, { name: string; nativeName: string }> = {
  te: { name: 'Telugu', nativeName: 'తెలుగు' },
  hi: { name: 'Hindi', nativeName: 'हिन्दी' },
  pa: { name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ' },
  gu: { name: 'Gujarati', nativeName: 'ગુજરાતી' },
  ta: { name: 'Tamil', nativeName: 'தமிழ்' },
  kn: { name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  ml: { name: 'Malayalam', nativeName: 'മലയാളം' },
  mr: { name: 'Marathi', nativeName: 'मराठी' },
  bn: { name: 'Bengali', nativeName: 'বাংলা' },
  or: { name: 'Odia', nativeName: 'ଓଡ଼ିଆ' },
  as: { name: 'Assamese', nativeName: 'অসমীয়া' },
  ur: { name: 'Urdu', nativeName: 'اردو' },
  en: { name: 'English', nativeName: 'English' },
};

export function isRtlLanguage(language?: LanguageCode | Language | string | null): boolean {
  return String(language || '').trim().toLowerCase() === 'ur';
}

function getExpansionDistrictNames(code: ExpansionStateCode): string[] {
  return (EXPANSION_LOCATIONS[code] || []).map((d) => d.name);
}

export const EDITIONS: Record<StateCode, EditionConfig> = {
  // ======================= SOUTH INDIA =======================
  AP: {
    code: 'AP',
    name: 'Andhra Pradesh',
    nativeName: 'ఆంధ్రప్రదేశ్',
    nameEn: 'Andhra Pradesh',
    nameNative: 'ఆంధ్రప్రదేశ్',
    regionGroup: 'south',
    primaryLanguage: 'te',
    supportedLanguages: ['te', 'en'],
    collectionName: 'news',
    subDistrictLabel: 'Mandal',
    subDistrictNativeLabel: 'మండలం',
    districts: AP_DISTRICTS,
    stateAliases: ['ap', 'andhra pradesh', 'andhrapradesh', 'andhra', 'ఆంధ్రప్రదేశ్', 'ఆంధ్ర', 'ఏపీ'],
    stateIdentifiers: [
      'ఆంధ్రప్రదేశ్', 'ఆంధ్ర', 'ఏపీ', 'అమరావతి', 'విజయవాడ', 'విశాఖ', 'వైజాగ్', 'విశాఖపట్నం',
      'తిరుపతి', 'గుంటూరు', 'నెల్లూరు', 'కర్నూలు', 'కడప', 'కాకినాడ', 'రాజమండ్రి', 'రాజమహేంద్రవరం',
      'అనంతపురం', 'చిత్తూరు', 'ఒంగోలు', 'ఏలూరు', 'శ్రీకాకుళం', 'విజయనగరం', 'మచిలీపట్నం', 'బాపట్ల', 'నంద్యాల',
      'పోలవరం', 'వైసీపీ', 'వైఎస్ఆర్సిపి', 'వైఎస్ఆర్సీపీ', 'వైఎస్ఆర్', 'టిడిపి', 'టీడీపీ', 'జనసేన', 'కూటమి',
      'చంద్రబాబు', 'పవన్ కళ్యాణ్', 'జగన్', 'జగన్మోహన్ రెడ్డి', 'లోకేష్', 'నారా లోకేష్', 'బొత్స', 'అచ్చెన్నాయుడు', 'అనిత',
      'apsrtc', 'andhra pradesh', 'amaravati', 'vijayawada', 'visakhapatnam', 'tirupati', 'ysrcp', 'tdp', 'janasena', 'chandrababu',
    ],
    bounds: { minLat: 12.6, maxLat: 19.2, minLng: 76.7, maxLng: 84.8 },
    centroid: { lat: 15.91, lng: 79.74 },
    capitalCity: 'Amaravati',
    majorCities: ['Vijayawada', 'Visakhapatnam', 'Tirupati', 'Guntur', 'Kakinada'],
  },
  TS: {
    code: 'TS',
    name: 'Telangana',
    nativeName: 'తెలంగాణ',
    nameEn: 'Telangana',
    nameNative: 'తెలంగాణ',
    regionGroup: 'south',
    primaryLanguage: 'te',
    supportedLanguages: ['te', 'en'],
    collectionName: 'news',
    subDistrictLabel: 'Mandal',
    subDistrictNativeLabel: 'మండలం',
    districts: TS_DISTRICTS,
    stateAliases: ['ts', 'tg', 'telangana', 'telangana state', 'తెలంగాణ', 'టీఎస్', 'టిజి'],
    stateIdentifiers: [
      'తెలంగాణ', 'తెలంగాణా', 'హైదరాబాద్', 'సికింద్రాబాద్', 'వరంగల్', 'ఖమ్మం', 'కరీంనగర్', 'నిజామాబాద్', 'నల్గొండ',
      'హన్మకొండ', 'హనుమకొండ', 'సంగారెడ్డి', 'సిద్దిపేట', 'మహబూబ్ నగర్', 'మహబూబ్‌నగర్', 'ఆదిలాబాద్', 'మంచిర్యాల',
      'సూర్యాపేట', 'వికారాబాద్', 'భువనగిరి', 'యాదాద్రి', 'రంగారెడ్డి', 'మేడ్చల్', 'కొత్తగూడెం', 'జనగాం', 'ములుగు',
      'గద్వాల', 'నిర్మల్', 'కామారెడ్డి', 'జగిత్యాల', 'పెద్దపల్లి', 'సిరిసిల్ల', 'వనపర్తి', 'నారాయణపేట', 'భూపాలపల్లి',
      'రామగుండం', 'మిర్యాలగూడ', 'జిహెచ్ఎంసి', 'మూసీ', 'కాళేశ్వరం', 'ట్యాంక్ బండ్', 'సచివాలయం హైదరాబాద్',
      'రేవంత్', 'రేవంత్ రెడ్డి', 'బిఆర్ఎస్', 'బీఆర్ఎస్', 'టీఆర్ఎస్', 'టిఆర్ఎస్', 'కెసిఆర్', 'కేసీఆర్', 'కేటీఆర్',
      'హరీష్ రావు', 'భట్టి విక్రమార్క', 'కోమటిరెడ్డి', 'ఈటల', 'బండి సంజయ్', 'కిషన్ రెడ్డి', 'పొంగులేటి',
      'కొండా సురేఖ', 'సీతక్క', 'ఉత్తమ్ కుమార్', 'కల్వకుంట్ల', 'కవిత', 'శ్రీధర్ బాబు', 'దామోదర్ రాజనర్సింహ',
      'ghmc', 'tsrtc', 'tgsrtc', 'telangana', 'hyderabad', 'secunderabad', 'warangal', 'karimnagar', 'khammam',
      'revanth reddy', 'brs', 'trs', 'kcr', 'ktr',
    ],
    bounds: { minLat: 15.8, maxLat: 19.9, minLng: 77.2, maxLng: 81.3 },
    centroid: { lat: 17.85, lng: 79.1 },
    capitalCity: 'Hyderabad',
    majorCities: ['Hyderabad', 'Warangal', 'Karimnagar', 'Khammam', 'Nizamabad'],
  },
  TN: {
    code: 'TN',
    name: 'Tamil Nadu',
    nativeName: 'தமிழ்நாடு',
    nameEn: 'Tamil Nadu',
    nameNative: 'தமிழ்நாடு',
    regionGroup: 'south',
    primaryLanguage: 'ta',
    supportedLanguages: ['ta', 'en'],
    collectionName: 'news_ta',
    subDistrictLabel: 'Taluk',
    subDistrictNativeLabel: 'வட்டம்',
    districts: getExpansionDistrictNames('TN'),
    stateAliases: ['tn', 'tamil nadu', 'tamilnadu', 'தமிழ்நாடு', 'तमिलनाडु'],
    stateIdentifiers: [
      'தமிழ்நாடு', 'தமிழகம்', 'சென்னை', 'கோயம்புத்தூர்', 'மதுரை', 'திருச்சி', 'சேலம்', 'நெல்லை', 'திருநெல்வேலி',
      'ஈரோடு', 'வேலூர்', 'தூத்துக்குடி', 'தஞ்சாவூர்', 'மு.க.ஸ்டாலின்', 'திமுக', 'அதிமுக',
      'tamil nadu', 'tamilnadu', 'chennai', 'coimbatore', 'madurai', 'trichy', 'tiruchirappalli', 'salem', 'mk stalin', 'dmk', 'aiadmk',
    ],
    bounds: { minLat: 8.0, maxLat: 13.6, minLng: 76.2, maxLng: 80.4 },
    centroid: { lat: 11.12, lng: 78.65 },
    capitalCity: 'Chennai',
    majorCities: ['Chennai', 'Coimbatore', 'Madurai', 'Trichy', 'Salem'],
  },
  KA: {
    code: 'KA',
    name: 'Karnataka',
    nativeName: 'ಕರ್ನಾಟಕ',
    nameEn: 'Karnataka',
    nameNative: 'ಕರ್ನಾಟಕ',
    regionGroup: 'south',
    primaryLanguage: 'kn',
    supportedLanguages: ['kn', 'en'],
    collectionName: 'news_kn',
    subDistrictLabel: 'Taluk',
    subDistrictNativeLabel: 'ತಾಲೂಕು',
    districts: getExpansionDistrictNames('KA'),
    stateAliases: ['ka', 'karnataka', 'ಕರ್ನಾಟಕ', 'कर्नाटक'],
    stateIdentifiers: [
      'ಕರ್ನಾಟಕ', 'ಬೆಂಗಳೂರು', 'ಮೈಸೂರು', 'ಮಂಗಳೂರು', 'ಹುಬ್ಬಳ್ಳಿ', 'ಬೆಳಗಾವಿ', 'ಕಲಬುರಗಿ', 'ಶಿವಮೊಗ್ಗ', 'ಉಡುಪಿ',
      'ಸಿದ್ದರಾಮಯ್ಯ', 'ಡಿ.ಕೆ.ಶಿವಕುಮಾರ್', 'ಬಿಬಿಎಂಪಿ',
      'karnataka', 'bengaluru', 'bangalore', 'mysuru', 'mysore', 'mangaluru', 'hubballi', 'belagavi', 'siddaramaiah', 'bbmp',
    ],
    bounds: { minLat: 11.5, maxLat: 18.5, minLng: 74.0, maxLng: 78.6 },
    centroid: { lat: 14.52, lng: 75.71 },
    capitalCity: 'Bengaluru',
    majorCities: ['Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi', 'Belagavi'],
  },
  KL: {
    code: 'KL',
    name: 'Kerala',
    nativeName: 'കേരളം',
    nameEn: 'Kerala',
    nameNative: 'കേരളം',
    regionGroup: 'south',
    primaryLanguage: 'ml',
    supportedLanguages: ['ml', 'en'],
    collectionName: 'news_ml',
    subDistrictLabel: 'Taluk',
    subDistrictNativeLabel: 'താലൂക്ക്',
    districts: getExpansionDistrictNames('KL'),
    stateAliases: ['kl', 'kerala', 'കേരളം', 'केरल'],
    stateIdentifiers: [
      'കേരളം', 'തിരുവനന്തപുരം', 'കൊച്ചി', 'എറണാകുളം', 'കോഴിക്കോട്', 'തൃശ്ശൂർ', 'കണ്ണൂർ', 'കൊല്ലം', 'മലപ്പുറം', 'പിണറായി വിജയൻ',
      'kerala', 'thiruvananthapuram', 'trivandrum', 'kochi', 'ernakulam', 'kozhikode', 'thrissur', 'pinarayi vijayan', 'ksrtc kerala',
    ],
    bounds: { minLat: 8.1, maxLat: 12.8, minLng: 74.8, maxLng: 77.5 },
    centroid: { lat: 10.52, lng: 76.27 },
    capitalCity: 'Thiruvananthapuram',
    majorCities: ['Thiruvananthapuram', 'Kochi', 'Kozhikode', 'Thrissur', 'Kannur'],
  },

  // ======================= WEST & CENTRAL INDIA =======================
  MH: {
    code: 'MH',
    name: 'Maharashtra',
    nativeName: 'महाराष्ट्र',
    nameEn: 'Maharashtra',
    nameNative: 'महाराष्ट्र',
    regionGroup: 'west_central',
    primaryLanguage: 'mr',
    supportedLanguages: ['mr', 'en', 'hi'],
    collectionName: 'news_mr',
    subDistrictLabel: 'Taluka',
    subDistrictNativeLabel: 'तालुका',
    districts: getExpansionDistrictNames('MH'),
    stateAliases: ['mh', 'maharashtra', 'महाराष्ट्र'],
    stateIdentifiers: [
      'महाराष्ट्र', 'मुंबई', 'पुणे', 'नागपूर', 'ठाणे', 'नाशिक', 'सोलापूर', 'कोल्हापूर', 'संभाजीनगर', 'बीएमसी', 'शिवसेना',
      'maharashtra', 'mumbai', 'pune', 'nagpur', 'thane', 'nashik', 'kolhapur', 'solapur', 'bmc mumbai', 'shiv sena', 'devendra fadnavis',
    ],
    bounds: { minLat: 15.6, maxLat: 22.1, minLng: 72.6, maxLng: 80.9 },
    centroid: { lat: 19.75, lng: 75.71 },
    capitalCity: 'Mumbai',
    majorCities: ['Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Thane'],
  },
  GJ: {
    code: 'GJ',
    name: 'Gujarat',
    nativeName: 'ગુજરાત',
    nameEn: 'Gujarat',
    nameNative: 'ગુજરાત',
    regionGroup: 'west_central',
    primaryLanguage: 'gu',
    supportedLanguages: ['gu', 'en'],
    collectionName: 'news_gu',
    subDistrictLabel: 'Taluka',
    subDistrictNativeLabel: 'તાલુકો',
    districts: getExpansionDistrictNames('GJ'),
    stateAliases: ['gj', 'gujarat', 'ગુજરાત', 'गुजरात'],
    stateIdentifiers: [
      'ગુજરાત', 'અમદાવાદ', 'સુરત', 'વડોદરા', 'રાજકોટ', 'ગાંધીનગર', 'ભાવનગર', 'જામનગર', 'ભૂપેન્દ્ર પટેલ',
      'gujarat', 'ahmedabad', 'surat', 'vadodara', 'rajkot', 'gandhinagar', 'bhupendra patel', 'गुजरात',
    ],
    bounds: { minLat: 20.1, maxLat: 24.7, minLng: 68.1, maxLng: 74.5 },
    centroid: { lat: 22.26, lng: 71.19 },
    capitalCity: 'Gandhinagar',
    majorCities: ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Gandhinagar'],
  },
  GA: {
    code: 'GA',
    name: 'Goa',
    nativeName: 'Goa',
    nameEn: 'Goa',
    nameNative: 'Goa',
    regionGroup: 'west_central',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'mr', 'hi'],
    collectionName: 'news_en',
    subDistrictLabel: 'Taluka',
    subDistrictNativeLabel: 'Taluka',
    districts: getExpansionDistrictNames('GA'),
    stateAliases: ['ga', 'goa', 'गोवा'],
    stateIdentifiers: ['goa', 'panaji', 'panjim', 'margao', 'mapusa', 'vasco da gama', 'pramod sawant', 'गोवा', 'पणजी'],
    bounds: { minLat: 14.8, maxLat: 15.8, minLng: 73.6, maxLng: 74.4 },
    centroid: { lat: 15.3, lng: 74.02 },
    capitalCity: 'Panaji',
    majorCities: ['Panaji', 'Margao', 'Mapusa', 'Vasco'],
  },
  RJ: {
    code: 'RJ',
    name: 'Rajasthan',
    nativeName: 'राजस्थान',
    nameEn: 'Rajasthan',
    nameNative: 'राजस्थान',
    regionGroup: 'west_central',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    collectionName: 'news_hi',
    subDistrictLabel: 'Tehsil',
    subDistrictNativeLabel: 'तहसील',
    districts: getExpansionDistrictNames('RJ'),
    stateAliases: ['rj', 'rajasthan', 'राजस्थान'],
    stateIdentifiers: [
      'राजस्थान', 'जयपुर', 'जोधपुर', 'उदयपुर', 'कोटा', 'अजमेर', 'बीकानेर', 'अलवर', 'भरतपुर', 'भजनलाल शर्मा',
      'rajasthan', 'jaipur', 'jodhpur', 'udaipur', 'kota', 'ajmer', 'bikaner', 'bhajanlal sharma',
    ],
    bounds: { minLat: 23.0, maxLat: 30.2, minLng: 69.5, maxLng: 78.3 },
    centroid: { lat: 26.91, lng: 73.85 },
    capitalCity: 'Jaipur',
    majorCities: ['Jaipur', 'Jodhpur', 'Udaipur', 'Kota', 'Ajmer'],
  },
  MP: {
    code: 'MP',
    name: 'Madhya Pradesh',
    nativeName: 'मध्य प्रदेश',
    nameEn: 'Madhya Pradesh',
    nameNative: 'मध्य प्रदेश',
    regionGroup: 'west_central',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    collectionName: 'news_hi',
    subDistrictLabel: 'Tehsil',
    subDistrictNativeLabel: 'तहसील',
    districts: getExpansionDistrictNames('MP'),
    stateAliases: ['mp', 'madhya pradesh', 'मध्य प्रदेश', 'एमपी'],
    stateIdentifiers: [
      'मध्य प्रदेश', 'मध्यप्रदेश', 'भोपाल', 'इंदौर', 'ग्वालियर', 'जबलपुर', 'उज्जैन', 'रीवा', 'सतना', 'मोहन यादव',
      'madhya pradesh', 'bhopal', 'indore', 'gwalior', 'jabalpur', 'ujjain', 'mohan yadav',
    ],
    bounds: { minLat: 21.0, maxLat: 26.9, minLng: 74.0, maxLng: 82.8 },
    centroid: { lat: 23.25, lng: 77.9 },
    capitalCity: 'Bhopal',
    majorCities: ['Bhopal', 'Indore', 'Gwalior', 'Jabalpur', 'Ujjain'],
  },
  CG: {
    code: 'CG',
    name: 'Chhattisgarh',
    nativeName: 'छत्तीसगढ़',
    nameEn: 'Chhattisgarh',
    nameNative: 'छत्तीसगढ़',
    regionGroup: 'west_central',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    collectionName: 'news_hi',
    subDistrictLabel: 'Tehsil',
    subDistrictNativeLabel: 'तहसील',
    districts: getExpansionDistrictNames('CG'),
    stateAliases: ['cg', 'ct', 'chhattisgarh', 'छत्तीसगढ़', 'छत्तीसगढ'],
    stateIdentifiers: [
      'छत्तीसगढ़', 'छत्तीसगढ', 'रायपुर', 'भिलाई', 'दुर्ग', 'कोरबा', 'बस्तर', 'जगदलपुर', 'विष्णु देव साय',
      'chhattisgarh', 'raipur', 'bhilai', 'durg', 'korba', 'bastar', 'jagdalpur', 'vishnu deo sai',
    ],
    bounds: { minLat: 17.7, maxLat: 24.1, minLng: 80.2, maxLng: 84.4 },
    centroid: { lat: 21.27, lng: 81.86 },
    capitalCity: 'Raipur',
    majorCities: ['Raipur', 'Bhilai', 'Bilaspur', 'Korba', 'Jagdalpur'],
  },

  // ======================= NORTH INDIA =======================
  UP: {
    code: 'UP',
    name: 'Uttar Pradesh',
    nativeName: 'उत्तर प्रदेश',
    nameEn: 'Uttar Pradesh',
    nameNative: 'उत्तर प्रदेश',
    regionGroup: 'north',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    collectionName: 'news_hi',
    subDistrictLabel: 'Tehsil',
    subDistrictNativeLabel: 'तहसील',
    districts: getExpansionDistrictNames('UP'),
    stateAliases: ['up', 'uttar pradesh', 'uttarpradesh', 'उत्तर प्रदेश', 'यूपी'],
    stateIdentifiers: [
      'उत्तर प्रदेश', 'यूपी', 'लखनऊ', 'नोएडा', 'वाराणसी', 'प्रयागराज', 'अयोध्या', 'कानपुर', 'गोरखपुर', 'आगरा',
      'मेरठ', 'गाजियाबाद', 'योगी आदित्यनाथ', 'अखिलेश यादव', 'सपा', 'बसपा',
      'uttar pradesh', 'lucknow', 'noida', 'varanasi', 'prayagraj', 'ayodhya', 'kanpur', 'gorakhpur', 'yogi adityanath',
    ],
    bounds: { minLat: 23.8, maxLat: 30.4, minLng: 77.0, maxLng: 84.7 },
    centroid: { lat: 26.85, lng: 80.95 },
    capitalCity: 'Lucknow',
    majorCities: ['Lucknow', 'Noida', 'Varanasi', 'Kanpur', 'Prayagraj', 'Agra'],
  },
  UK: {
    code: 'UK',
    name: 'Uttarakhand',
    nativeName: 'उत्तराखंड',
    nameEn: 'Uttarakhand',
    nameNative: 'उत्तराखंड',
    regionGroup: 'north',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    collectionName: 'news_hi',
    subDistrictLabel: 'Tehsil',
    subDistrictNativeLabel: 'तहसील',
    districts: getExpansionDistrictNames('UK'),
    stateAliases: ['uk', 'ut', 'ua', 'uttarakhand', 'उत्तराखंड', 'उत्तराखण्ड'],
    stateIdentifiers: [
      'उत्तराखंड', 'उत्तराखण्ड', 'देहरादून', 'हरिद्वार', 'नैनीताल', 'हल्द्वानी', 'केदारनाथ', 'बद्रीनाथ', 'पुष्कर सिंह धामी',
      'uttarakhand', 'dehradun', 'haridwar', 'nainital', 'haldwani', 'pushkar singh dhami',
    ],
    bounds: { minLat: 28.7, maxLat: 31.5, minLng: 77.5, maxLng: 81.1 },
    centroid: { lat: 30.07, lng: 79.02 },
    capitalCity: 'Dehradun',
    majorCities: ['Dehradun', 'Haridwar', 'Nainital', 'Haldwani', 'Rishikesh'],
  },
  HP: {
    code: 'HP',
    name: 'Himachal Pradesh',
    nativeName: 'हिमाचल प्रदेश',
    nameEn: 'Himachal Pradesh',
    nameNative: 'हिमाचल प्रदेश',
    regionGroup: 'north',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    collectionName: 'news_hi',
    subDistrictLabel: 'Tehsil',
    subDistrictNativeLabel: 'तहसील',
    districts: getExpansionDistrictNames('HP'),
    stateAliases: ['hp', 'himachal pradesh', 'himachal', 'हिमाचल प्रदेश', 'हिमाचल'],
    stateIdentifiers: [
      'हिमाचल प्रदेश', 'हिमाचल', 'शिमला', 'धर्मशाला', 'मनाली', 'कुल्लू', 'कांगड़ा', 'मंडी', 'सुखविंदर सिंह सुक्खू',
      'himachal pradesh', 'shimla', 'dharamshala', 'manali', 'kullu', 'sukhvinder singh sukhu',
    ],
    bounds: { minLat: 30.3, maxLat: 33.3, minLng: 75.5, maxLng: 79.1 },
    centroid: { lat: 31.85, lng: 77.17 },
    capitalCity: 'Shimla',
    majorCities: ['Shimla', 'Dharamshala', 'Manali', 'Mandi', 'Solan'],
  },
  PB: {
    code: 'PB',
    name: 'Punjab',
    nativeName: 'ਪੰਜਾਬ',
    nameEn: 'Punjab',
    nameNative: 'ਪੰਜਾਬ',
    regionGroup: 'north',
    primaryLanguage: 'pa',
    supportedLanguages: ['pa', 'hi', 'en'],
    collectionName: 'news_pa',
    subDistrictLabel: 'Tehsil',
    subDistrictNativeLabel: 'ਤਹਿਸੀਲ',
    districts: getExpansionDistrictNames('PB'),
    stateAliases: ['pb', 'punjab', 'ਪੰਜਾਬ', 'पंजाब'],
    stateIdentifiers: [
      'ਪੰਜਾਬ', 'पंजाब', 'ਅੰਮ੍ਰਿਤਸਰ', 'ਲੁਧਿਆਣਾ', 'ਜਲੰਧਰ', 'ਪਟਿਆਲਾ', 'ਮੋਹਾਲੀ', 'ਭਗਵੰਤ ਮਾਨ',
      'punjab', 'amritsar', 'ludhiana', 'jalandhar', 'patiala', 'mohali', 'bhagwant mann',
    ],
    bounds: { minLat: 29.5, maxLat: 32.6, minLng: 73.8, maxLng: 76.9 },
    centroid: { lat: 31.15, lng: 75.34 },
    capitalCity: 'Chandigarh',
    majorCities: ['Amritsar', 'Ludhiana', 'Jalandhar', 'Patiala', 'Mohali'],
  },
  HR: {
    code: 'HR',
    name: 'Haryana',
    nativeName: 'हरियाणा',
    nameEn: 'Haryana',
    nameNative: 'हरियाणा',
    regionGroup: 'north',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    collectionName: 'news_hi',
    subDistrictLabel: 'Tehsil',
    subDistrictNativeLabel: 'तहसील',
    districts: getExpansionDistrictNames('HR'),
    stateAliases: ['hr', 'haryana', 'हरियाणा'],
    stateIdentifiers: [
      'हरियाणा', 'गुरुग्राम', 'गुड़गांव', 'फरीदाबाद', 'पानीपत', 'अंबाला', 'रोहतक', 'हिसार', 'करनाल', 'पंचकूला', 'नायब सिंह सैनी',
      'haryana', 'gurugram', 'gurgaon', 'faridabad', 'panipat', 'ambala', 'rohtak', 'hisar', 'karnal', 'nayab singh saini',
    ],
    bounds: { minLat: 27.6, maxLat: 30.9, minLng: 74.4, maxLng: 77.6 },
    centroid: { lat: 29.06, lng: 76.09 },
    capitalCity: 'Chandigarh',
    majorCities: ['Gurugram', 'Faridabad', 'Panipat', 'Ambala', 'Hisar'],
  },

  // ======================= EAST INDIA =======================
  BR: {
    code: 'BR',
    name: 'Bihar',
    nativeName: 'बिहार',
    nameEn: 'Bihar',
    nameNative: 'बिहार',
    regionGroup: 'east',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'ur', 'en'],
    collectionName: 'news_hi',
    subDistrictLabel: 'Block',
    subDistrictNativeLabel: 'प्रखंड',
    districts: getExpansionDistrictNames('BR'),
    stateAliases: ['br', 'bihar', 'बिहार'],
    stateIdentifiers: [
      'बिहार', 'पटना', 'गया', 'मुजफ्फरपुर', 'भागलपुर', 'दरभंगा', 'पूर्णिया', 'नालंदा', 'नीतीश कुमार', 'तेजस्वी यादव', 'जदयू', 'राजद',
      'bihar', 'patna', 'gaya', 'muzaffarpur', 'bhagalpur', 'darbhanga', 'nitish kumar', 'tejashwi yadav',
    ],
    bounds: { minLat: 24.2, maxLat: 27.6, minLng: 83.3, maxLng: 88.3 },
    centroid: { lat: 25.6, lng: 85.13 },
    capitalCity: 'Patna',
    majorCities: ['Patna', 'Gaya', 'Muzaffarpur', 'Bhagalpur', 'Darbhanga'],
  },
  JH: {
    code: 'JH',
    name: 'Jharkhand',
    nativeName: 'झारखंड',
    nameEn: 'Jharkhand',
    nameNative: 'झारखंड',
    regionGroup: 'east',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    collectionName: 'news_hi',
    subDistrictLabel: 'Block',
    subDistrictNativeLabel: 'प्रखंड',
    districts: getExpansionDistrictNames('JH'),
    stateAliases: ['jh', 'jharkhand', 'झारखंड', 'झारखण्ड'],
    stateIdentifiers: [
      'झारखंड', 'झारखण्ड', 'रांची', 'जमशेदपुर', 'धनबाद', 'बोकारो', 'हजारीबाग', 'देवघर', 'हेमंत सोरेन', 'झामुमो',
      'jharkhand', 'ranchi', 'jamshedpur', 'dhanbad', 'bokaro', 'hazaribagh', 'hemant soren', 'jmm',
    ],
    bounds: { minLat: 21.9, maxLat: 25.4, minLng: 83.3, maxLng: 87.9 },
    centroid: { lat: 23.61, lng: 85.28 },
    capitalCity: 'Ranchi',
    majorCities: ['Ranchi', 'Jamshedpur', 'Dhanbad', 'Bokaro', 'Deoghar'],
  },
  WB: {
    code: 'WB',
    name: 'West Bengal',
    nativeName: 'পশ্চিমবঙ্গ',
    nameEn: 'West Bengal',
    nameNative: 'পশ্চিমবঙ্গ',
    regionGroup: 'east',
    primaryLanguage: 'bn',
    supportedLanguages: ['bn', 'hi', 'en'],
    collectionName: 'news_bn',
    subDistrictLabel: 'Sub-Division',
    subDistrictNativeLabel: 'মহকুমা',
    districts: getExpansionDistrictNames('WB'),
    stateAliases: ['wb', 'west bengal', 'bengal', 'পশ্চিমবঙ্গ', 'पश्चिम बंगाल'],
    stateIdentifiers: [
      'পশ্চিমবঙ্গ', 'কলকাতা', 'হাওড়া', 'শিলিগুড়ি', 'দার্জিলিং', 'আসানসোল', 'দুর্গাপুর', 'মমতা বন্দ্যোপাধ্যায়', 'তৃণমূল',
      'west bengal', 'kolkata', 'howrah', 'siliguri', 'darjeeling', 'asansol', 'durgapur', 'mamata banerjee', 'tmc',
    ],
    bounds: { minLat: 21.5, maxLat: 27.3, minLng: 85.8, maxLng: 89.9 },
    centroid: { lat: 22.99, lng: 87.85 },
    capitalCity: 'Kolkata',
    majorCities: ['Kolkata', 'Howrah', 'Siliguri', 'Durgapur', 'Asansol'],
  },
  OD: {
    code: 'OD',
    name: 'Odisha',
    nativeName: 'ଓଡ଼ିଶା',
    nameEn: 'Odisha',
    nameNative: 'ଓଡ଼ିଶା',
    regionGroup: 'east',
    primaryLanguage: 'or',
    supportedLanguages: ['or', 'en'],
    collectionName: 'news_or',
    subDistrictLabel: 'Tehsil',
    subDistrictNativeLabel: 'ତହସିଲ',
    districts: getExpansionDistrictNames('OD'),
    stateAliases: ['od', 'or', 'odisha', 'orissa', 'ଓଡ଼ିଶା', 'ओडिशा'],
    stateIdentifiers: [
      'ଓଡ଼ିଶା', 'ଭୁବନେଶ୍ୱର', 'କଟକ', 'ପୁରୀ', 'ରାଉରକେଲା', 'ସମ୍ବଲପୁର', 'ବ୍ରହ୍ମପୁର', 'ମୋହନ ଚରଣ ମାଝୀ', 'ବିଜେଡି',
      'odisha', 'orissa', 'bhubaneswar', 'cuttack', 'puri', 'rourkela', 'sambalpur', 'berhampur', 'mohan charan majhi',
    ],
    bounds: { minLat: 17.7, maxLat: 22.6, minLng: 81.3, maxLng: 87.5 },
    centroid: { lat: 20.5, lng: 84.45 },
    capitalCity: 'Bhubaneswar',
    majorCities: ['Bhubaneswar', 'Cuttack', 'Puri', 'Rourkela', 'Sambalpur'],
  },

  // ======================= NORTH-EAST INDIA =======================
  AS: {
    code: 'AS',
    name: 'Assam',
    nativeName: 'অসম',
    nameEn: 'Assam',
    nameNative: 'অসম',
    regionGroup: 'northeast',
    primaryLanguage: 'as',
    supportedLanguages: ['as', 'bn', 'en'],
    collectionName: 'news_as',
    subDistrictLabel: 'Revenue Circle',
    subDistrictNativeLabel: 'ৰাজহ চক্ৰ',
    districts: getExpansionDistrictNames('AS'),
    stateAliases: ['as', 'assam', 'অসম', 'असम'],
    stateIdentifiers: [
      'অসম', 'গুৱাহাটী', 'দিছপুৰ', 'ডিব্ৰুগড়', 'যোৰহাট', 'শিলচৰ', 'তেজপুৰ', 'হিমন্ত বিশ্ব শৰ্মা',
      'assam', 'guwahati', 'dispur', 'dibrugarh', 'jorhat', 'silchar', 'tezpur', 'himanta biswa sarma',
    ],
    bounds: { minLat: 24.1, maxLat: 28.0, minLng: 89.7, maxLng: 96.1 },
    centroid: { lat: 26.2, lng: 92.94 },
    capitalCity: 'Dispur',
    majorCities: ['Guwahati', 'Dispur', 'Dibrugarh', 'Silchar', 'Jorhat'],
  },
  TR: {
    code: 'TR',
    name: 'Tripura',
    nativeName: 'ত্রিপুরা',
    nameEn: 'Tripura',
    nameNative: 'ত্রিপুরা',
    regionGroup: 'northeast',
    primaryLanguage: 'bn',
    supportedLanguages: ['bn', 'en'],
    collectionName: 'news_bn',
    subDistrictLabel: 'Sub-Division',
    subDistrictNativeLabel: 'মহকুমা',
    districts: getExpansionDistrictNames('TR'),
    stateAliases: ['tr', 'tripura', 'ত্রিপুরা', 'त्रिपुरा'],
    stateIdentifiers: ['ত্রিপুরা', 'আগরতলা', 'ধর্মনগর', 'মানিক সাহা', 'tripura', 'agartala', 'manik saha', 'dharmanagar'],
    bounds: { minLat: 22.9, maxLat: 24.6, minLng: 91.1, maxLng: 92.4 },
    centroid: { lat: 23.83, lng: 91.29 },
    capitalCity: 'Agartala',
    majorCities: ['Agartala', 'Dharmanagar', 'Udaipur', 'Belonia'],
  },
  MN: {
    code: 'MN',
    name: 'Manipur',
    nativeName: 'Manipur',
    nameEn: 'Manipur',
    nameNative: 'Manipur',
    regionGroup: 'northeast',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi'],
    collectionName: 'news_en',
    subDistrictLabel: 'Sub-Division',
    subDistrictNativeLabel: 'Sub-Division',
    districts: getExpansionDistrictNames('MN'),
    stateAliases: ['mn', 'manipur', 'मणिपुर'],
    stateIdentifiers: ['manipur', 'imphal', 'churachandpur', 'thoubal', 'bishnupur', 'ukhrul', 'मणिपुर', 'इंफाल'],
    bounds: { minLat: 23.8, maxLat: 25.7, minLng: 93.0, maxLng: 94.8 },
    centroid: { lat: 24.81, lng: 93.94 },
    capitalCity: 'Imphal',
    majorCities: ['Imphal', 'Churachandpur', 'Thoubal', 'Ukhrul'],
  },
  AR: {
    code: 'AR',
    name: 'Arunachal Pradesh',
    nativeName: 'Arunachal Pradesh',
    nameEn: 'Arunachal Pradesh',
    nameNative: 'Arunachal Pradesh',
    regionGroup: 'northeast',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi'],
    collectionName: 'news_en',
    subDistrictLabel: 'Circle',
    subDistrictNativeLabel: 'Circle',
    districts: getExpansionDistrictNames('AR'),
    stateAliases: ['ar', 'arunachal pradesh', 'arunachal', 'अरुणाचल प्रदेश'],
    stateIdentifiers: ['arunachal pradesh', 'arunachal', 'itanagar', 'tawang', 'pasighat', 'pema khandu', 'अरुणाचल प्रदेश', 'ईटानगर'],
    bounds: { minLat: 26.6, maxLat: 29.5, minLng: 91.5, maxLng: 97.5 },
    centroid: { lat: 28.22, lng: 94.73 },
    capitalCity: 'Itanagar',
    majorCities: ['Itanagar', 'Tawang', 'Pasighat', 'Ziro'],
  },
  ML: {
    code: 'ML',
    name: 'Meghalaya',
    nativeName: 'Meghalaya',
    nameEn: 'Meghalaya',
    nameNative: 'Meghalaya',
    regionGroup: 'northeast',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi'],
    collectionName: 'news_en',
    subDistrictLabel: 'Sub-Division',
    subDistrictNativeLabel: 'Sub-Division',
    districts: getExpansionDistrictNames('ML'),
    stateAliases: ['ml', 'meghalaya', 'मेघालय'],
    stateIdentifiers: ['meghalaya', 'shillong', 'tura', 'cherrapunji', 'conrad sangma', 'मेघालय', 'शिलांग'],
    bounds: { minLat: 25.0, maxLat: 26.2, minLng: 89.8, maxLng: 92.8 },
    centroid: { lat: 25.57, lng: 91.37 },
    capitalCity: 'Shillong',
    majorCities: ['Shillong', 'Tura', 'Jowai', 'Nongpoh'],
  },
  MZ: {
    code: 'MZ',
    name: 'Mizoram',
    nativeName: 'Mizoram',
    nameEn: 'Mizoram',
    nameNative: 'Mizoram',
    regionGroup: 'northeast',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi'],
    collectionName: 'news_en',
    subDistrictLabel: 'Sub-Division',
    subDistrictNativeLabel: 'Sub-Division',
    districts: getExpansionDistrictNames('MZ'),
    stateAliases: ['mz', 'mizoram', 'मिजोरम'],
    stateIdentifiers: ['mizoram', 'aizawl', 'lunglei', 'champhai', 'lalduhoma', 'मिजोरम', 'आइजोल'],
    bounds: { minLat: 21.9, maxLat: 24.6, minLng: 92.2, maxLng: 93.5 },
    centroid: { lat: 23.36, lng: 92.83 },
    capitalCity: 'Aizawl',
    majorCities: ['Aizawl', 'Lunglei', 'Champhai', 'Kolasib'],
  },
  NL: {
    code: 'NL',
    name: 'Nagaland',
    nativeName: 'Nagaland',
    nameEn: 'Nagaland',
    nameNative: 'Nagaland',
    regionGroup: 'northeast',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi'],
    collectionName: 'news_en',
    subDistrictLabel: 'Circle',
    subDistrictNativeLabel: 'Circle',
    districts: getExpansionDistrictNames('NL'),
    stateAliases: ['nl', 'nagaland', 'नागालैंड'],
    stateIdentifiers: ['nagaland', 'kohima', 'dimapur', 'mokokchung', 'neiphiu rio', 'नागालैंड', 'कोहिमा'],
    bounds: { minLat: 25.1, maxLat: 27.1, minLng: 93.3, maxLng: 95.3 },
    centroid: { lat: 26.16, lng: 94.56 },
    capitalCity: 'Kohima',
    majorCities: ['Kohima', 'Dimapur', 'Mokokchung', 'Tuensang'],
  },
  SK: {
    code: 'SK',
    name: 'Sikkim',
    nativeName: 'Sikkim',
    nameEn: 'Sikkim',
    nameNative: 'Sikkim',
    regionGroup: 'northeast',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi'],
    collectionName: 'news_en',
    subDistrictLabel: 'Sub-Division',
    subDistrictNativeLabel: 'Sub-Division',
    districts: getExpansionDistrictNames('SK'),
    stateAliases: ['sk', 'sikkim', 'सिक्किम'],
    stateIdentifiers: ['sikkim', 'gangtok', 'namchi', 'pelling', 'prem singh tamang', 'सिक्किम', 'गंगटोक'],
    bounds: { minLat: 27.0, maxLat: 28.2, minLng: 88.0, maxLng: 89.0 },
    centroid: { lat: 27.53, lng: 88.51 },
    capitalCity: 'Gangtok',
    majorCities: ['Gangtok', 'Namchi', 'Gyalshing', 'Mangan'],
  },

  // ======================= UNION TERRITORIES (8) =======================
  DL: {
    code: 'DL',
    name: 'Delhi',
    nativeName: 'दिल्ली',
    nameEn: 'Delhi',
    nameNative: 'दिल्ली',
    regionGroup: 'ut',
    isUnionTerritory: true,
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en', 'ur', 'pa'],
    collectionName: 'news_hi',
    subDistrictLabel: 'Sub-Division',
    subDistrictNativeLabel: 'उप-मंडल',
    districts: getExpansionDistrictNames('DL'),
    stateAliases: ['dl', 'delhi', 'new delhi', 'nct delhi', 'दिल्ली', 'नई दिल्ली'],
    stateIdentifiers: [
      'दिल्ली', 'नई दिल्ली', 'दिल्ली एनसीआर', 'डीएमआरसी', 'एमसीडी', 'डीटीसी', 'अरविंद केजरीवाल', 'रेखा गुप्ता',
      'delhi ncr', 'new delhi', 'dmrc', 'mcd delhi', 'delhi police', 'dtc delhi',
    ],
    bounds: { minLat: 28.4, maxLat: 28.9, minLng: 76.8, maxLng: 77.4 },
    centroid: { lat: 28.61, lng: 77.21 },
    capitalCity: 'New Delhi',
    majorCities: ['New Delhi', 'Dwarka', 'Rohini', 'Saket', 'Shahdara'],
  },
  JK: {
    code: 'JK',
    name: 'Jammu & Kashmir',
    nativeName: 'جموں و کشمیر',
    nameEn: 'Jammu & Kashmir',
    nameNative: 'جموں و کشمیر',
    regionGroup: 'ut',
    isUnionTerritory: true,
    primaryLanguage: 'ur',
    supportedLanguages: ['ur', 'hi', 'en'],
    collectionName: 'news_ur',
    subDistrictLabel: 'Tehsil',
    subDistrictNativeLabel: 'تحصیل',
    districts: getExpansionDistrictNames('JK'),
    stateAliases: ['jk', 'j&k', 'jammu and kashmir', 'jammu & kashmir', 'kashmir', 'جموں و کشمیر', 'जम्मू और कश्मीर'],
    stateIdentifiers: [
      'جموں و کشمیر', 'سری نگر', 'جموں', 'کشمیر', 'پلوامہ', 'اننت ناگ', 'بارہمولہ', 'عمر عبداللہ',
      'जम्मू और कश्मीर', 'श्रीनगर', 'जम्मू', 'कश्मीर',
      'jammu and kashmir', 'jammu & kashmir', 'srinagar', 'jammu', 'kashmir', 'pulwama', 'anantnag', 'baramulla', 'omar abdullah',
    ],
    bounds: { minLat: 32.2, maxLat: 35.0, minLng: 73.7, maxLng: 76.9 },
    centroid: { lat: 33.77, lng: 75.34 },
    capitalCity: 'Srinagar',
    majorCities: ['Srinagar', 'Jammu', 'Anantnag', 'Baramulla', 'Udhampur'],
  },
  LA: {
    code: 'LA',
    name: 'Ladakh',
    nativeName: 'Ladakh',
    nameEn: 'Ladakh',
    nameNative: 'Ladakh',
    regionGroup: 'ut',
    isUnionTerritory: true,
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi', 'ur'],
    collectionName: 'news_en',
    subDistrictLabel: 'Tehsil',
    subDistrictNativeLabel: 'Tehsil',
    districts: getExpansionDistrictNames('LA'),
    stateAliases: ['la', 'ladakh', 'लद्दाख', 'لداخ'],
    stateIdentifiers: ['ladakh', 'leh', 'kargil', 'pangong', 'drass', 'लद्दाख', 'लेह', 'करगिल', 'لداخ'],
    bounds: { minLat: 32.3, maxLat: 36.8, minLng: 75.8, maxLng: 79.9 },
    centroid: { lat: 34.15, lng: 77.58 },
    capitalCity: 'Leh',
    majorCities: ['Leh', 'Kargil', 'Drass'],
  },
  CH: {
    code: 'CH',
    name: 'Chandigarh',
    nativeName: 'चंडीगढ़',
    nameEn: 'Chandigarh',
    nameNative: 'चंडीगढ़',
    regionGroup: 'ut',
    isUnionTerritory: true,
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'pa', 'en'],
    collectionName: 'news_hi',
    subDistrictLabel: 'Sub-Division',
    subDistrictNativeLabel: 'उप-मंडल',
    districts: getExpansionDistrictNames('CH'),
    stateAliases: ['ch', 'chandigarh', 'चंडीगढ़', 'ਚੰਡੀਗੜ੍ਹ'],
    stateIdentifiers: ['चंडीगढ़', 'ਚੰਡੀਗੜ੍ਹ', 'chandigarh', 'sukhna lake', 'sector 17 chandigarh'],
    bounds: { minLat: 30.65, maxLat: 30.82, minLng: 76.7, maxLng: 76.86 },
    centroid: { lat: 30.73, lng: 76.78 },
    capitalCity: 'Chandigarh',
    majorCities: ['Chandigarh'],
  },
  PY: {
    code: 'PY',
    name: 'Puducherry',
    nativeName: 'புதுச்சேரி',
    nameEn: 'Puducherry',
    nameNative: 'புதுச்சேரி',
    regionGroup: 'ut',
    isUnionTerritory: true,
    primaryLanguage: 'ta',
    supportedLanguages: ['ta', 'en'],
    collectionName: 'news_ta',
    subDistrictLabel: 'Commune',
    subDistrictNativeLabel: 'கொம்யூன்',
    districts: getExpansionDistrictNames('PY'),
    stateAliases: ['py', 'puducherry', 'pondicherry', 'புதுச்சேரி', 'पुदुचेरी'],
    stateIdentifiers: ['புதுச்சேரி', 'பாண்டிச்சேரி', 'காரைக்கால்', 'puducherry', 'pondicherry', 'karaikal', 'rangasamy'],
    bounds: { minLat: 11.7, maxLat: 12.1, minLng: 79.6, maxLng: 79.95 },
    centroid: { lat: 11.94, lng: 79.81 },
    capitalCity: 'Puducherry',
    majorCities: ['Puducherry', 'Karaikal', 'Mahe', 'Yanam'],
  },
  DN: {
    code: 'DN',
    name: 'Dadra & Nagar Haveli and Daman & Diu',
    nativeName: 'દાદરા અને નગર હવેલી અને દમણ અને દીવ',
    nameEn: 'Dadra & Nagar Haveli and Daman & Diu',
    nameNative: 'દમણ, દીવ અને દાદરા નગર હવેલી',
    regionGroup: 'ut',
    isUnionTerritory: true,
    primaryLanguage: 'gu',
    supportedLanguages: ['gu', 'hi', 'en'],
    collectionName: 'news_gu',
    subDistrictLabel: 'Taluka',
    subDistrictNativeLabel: 'તાલુકો',
    districts: getExpansionDistrictNames('DN'),
    stateAliases: ['dn', 'dd', 'dnhdd', 'daman', 'diu', 'silvassa', 'dadra and nagar haveli', 'daman and diu'],
    stateIdentifiers: ['silvassa', 'daman', 'diu', 'dadra and nagar haveli', 'દમણ', 'દીવ', 'સિલવાસા'],
    bounds: { minLat: 20.0, maxLat: 20.8, minLng: 70.8, maxLng: 73.3 },
    centroid: { lat: 20.27, lng: 73.01 },
    capitalCity: 'Daman',
    majorCities: ['Daman', 'Silvassa', 'Diu'],
  },
  AN: {
    code: 'AN',
    name: 'Andaman & Nicobar Islands',
    nativeName: 'Andaman & Nicobar',
    nameEn: 'Andaman & Nicobar Islands',
    nameNative: 'Andaman & Nicobar',
    regionGroup: 'ut',
    isUnionTerritory: true,
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi', 'bn', 'ta'],
    collectionName: 'news_en',
    subDistrictLabel: 'Tehsil',
    subDistrictNativeLabel: 'Tehsil',
    districts: getExpansionDistrictNames('AN'),
    stateAliases: ['an', 'andaman', 'andaman and nicobar', 'andaman & nicobar islands', 'अंडमान और निकोबार'],
    stateIdentifiers: ['andaman', 'nicobar', 'port blair', 'sri vijaya puram', 'अंडमान', 'पोर्ट ब्लेयर'],
    bounds: { minLat: 6.7, maxLat: 13.7, minLng: 92.1, maxLng: 94.0 },
    centroid: { lat: 11.67, lng: 92.74 },
    capitalCity: 'Sri Vijaya Puram (Port Blair)',
    majorCities: ['Port Blair', 'Diglipur', 'Car Nicobar'],
  },
  LD: {
    code: 'LD',
    name: 'Lakshadweep',
    nativeName: 'ലക്ഷദ്വീപ്',
    nameEn: 'Lakshadweep',
    nameNative: 'ലക്ഷദ്വീപ്',
    regionGroup: 'ut',
    isUnionTerritory: true,
    primaryLanguage: 'ml',
    supportedLanguages: ['ml', 'en'],
    collectionName: 'news_ml',
    subDistrictLabel: 'Island',
    subDistrictNativeLabel: 'ദ്വീപ്',
    districts: getExpansionDistrictNames('LD'),
    stateAliases: ['ld', 'lakshadweep', 'ലക്ഷദ്വീപ്', 'लक्षद्वीप'],
    stateIdentifiers: ['lakshadweep', 'kavaratti', 'agatti', 'minicoy', 'ലക്ഷദ്വീപ്', 'കവരത്തി'],
    bounds: { minLat: 8.2, maxLat: 12.3, minLng: 71.6, maxLng: 74.0 },
    centroid: { lat: 10.57, lng: 72.64 },
    capitalCity: 'Kavaratti',
    majorCities: ['Kavaratti', 'Agatti', 'Minicoy'],
  },
};

export const ALL_STATE_CODES: StateCode[] = [
  'AP', 'TS',
  'TN', 'KA', 'KL',
  'MH', 'GJ', 'GA', 'RJ', 'MP', 'CG',
  'UP', 'UK', 'HP', 'PB', 'HR',
  'BR', 'JH', 'WB', 'OD',
  'AS', 'TR', 'MN', 'AR', 'ML', 'MZ', 'NL', 'SK',
  'DL', 'JK', 'LA', 'CH', 'PY', 'DN', 'AN', 'LD',
];

export const ALL_EDITIONS_LIST: EditionConfig[] = ALL_STATE_CODES.map((c) => EDITIONS[c]);

// Build state-aware district index & explicit ambiguous district set to prevent cross-state misrouting
const DISTRICT_TO_STATES = new Map<string, Set<StateCode>>();
const DISTRICT_TO_STATE = new Map<string, StateCode>();
const EXPANSION_DISTRICT_ALIASES: Record<string, string[]> = {};
const EXPANSION_MANDAL_MAP: Record<string, string[]> = {};
const EXPANSION_CONSTITUENCY_BY_MANDAL = new Map<string, string>();
const EXPANSION_DISTRICT_NATIVE: Record<string, string> = {};

function indexDistrictToken(token: string, stateCode: StateCode) {
  const low = token.trim().toLowerCase();
  if (!low) return;
  let set = DISTRICT_TO_STATES.get(low);
  if (!set) {
    set = new Set<StateCode>();
    DISTRICT_TO_STATES.set(low, set);
  }
  set.add(stateCode);
}

const AP_DISTRICT_ALIASES_FOR_INDEX: string[] = [
  'guntur', 'vijayawada', 'ntr', 'visakhapatnam', 'vizag', 'tirupati', 'tirumala', 'kakinada',
  'east godavari', 'rajahmundry', 'rajamahendravaram', 'west godavari', 'bhimavaram', 'konaseema',
  'dr br ambedkar konaseema', 'amalapuram', 'eluru', 'krishna', 'machilipatnam', 'prakasam', 'ongole',
  'markapur', 'markapuram', 'polavaram', 'madanapalle', 'madanapalli', 'bapatla', 'palnadu',
  'narasaraopet', 'sri sathya sai', 'puttaparthi', 'annamayya', 'rayachoti', 'chittoor', 'nandyal',
  'kurnool', 'kadapa', 'ysr kadapa', 'anantapur', 'ananthapur', 'srikakulam', 'vizianagaram',
  'alluri sitharama raju', 'alluri sitarama raju', 'asr district', 'paderu', 'araku',
  'parvathipuram manyam', 'parvathipuram', 'nellore', 'spsr nellore', 'sri potti sriramulu nellore',
  'విజయవాడ', 'రాజమండ్రి', 'రాజమహేంద్రవరం', 'భీమవరం', 'అమలాపురం', 'డాక్టర్ బి.ఆర్. అంబేద్కర్ కోనసీమ',
  'మచిలీపట్నం', 'ఒంగోలు', 'నరసరావుపేట', 'పుట్టపర్తి', 'రాయచోటి', 'నెల్లూరు', 'కడప', 'వైఎస్సార్ కడప',
  'విశాఖ', 'వైజాగ్', 'తిరుమల', 'పాడేరు', 'తూర్పుగోదావరి', 'పశ్చిమగోదావరి',
];

const TS_DISTRICT_ALIASES_FOR_INDEX: string[] = [
  'hyderabad', 'secunderabad', 'cyberabad', 'warangal', 'hanamkonda', 'hanumakonda', 'khammam',
  'karimnagar', 'nizamabad', 'nalgonda', 'mancherial', 'siddipet', 'suryapet', 'mahbubnagar',
  'mahboobnagar', 'mahabubnagar', 'rangareddy', 'ranga reddy', 'medchal', 'medchal malkajgiri',
  'malkajgiri', 'sangareddy', 'adilabad', 'bhadradri', 'bhadradri kothagudem', 'kothagudem',
  'bhadrachalam', 'jagtial', 'jangaon', 'jayashankar bhupalpally', 'bhupalpally', 'jogulamba gadwal',
  'gadwal', 'kamareddy', 'kumram bheem asifabad', 'asifabad', 'mahabubabad', 'medak', 'mulugu',
  'nagarkurnool', 'nagar kurnool', 'narayanpet', 'nirmal', 'peddapalli', 'ramagundam',
  'rajanna sircilla', 'sircilla', 'vikarabad', 'wanaparthy', 'yadadri bhuvanagiri', 'yadadri', 'bhuvanagiri',
  'సికింద్రాబాద్', 'సైబరాబాద్', 'హనుమకొండ', 'కొత్తగూడెం', 'భద్రాచలం', 'భద్రాద్రి', 'భూపాలపల్లి',
  'గద్వాల', 'ఆసిఫాబాద్', 'మహబూబ్‌నగర్', 'సిరిసిల్ల', 'భువనగిరి', 'యాదాద్రి', 'నల్లగొండ',
  'నాగర్‌కర్నూల్', 'మేడ్చల్', 'మల్కాజిగిరి', 'రామగుండం',
];

for (const d of AP_DISTRICTS) indexDistrictToken(d, 'AP');
for (const d of TS_DISTRICTS) indexDistrictToken(d, 'TS');
for (const tok of AP_DISTRICT_ALIASES_FOR_INDEX) indexDistrictToken(tok, 'AP');
for (const tok of TS_DISTRICT_ALIASES_FOR_INDEX) indexDistrictToken(tok, 'TS');

for (const stateCode of Object.keys(EXPANSION_LOCATIONS) as ExpansionStateCode[]) {
  for (const entry of EXPANSION_LOCATIONS[stateCode]) {
    const keyLow = entry.name.trim().toLowerCase();
    indexDistrictToken(entry.name, stateCode);
    indexDistrictToken(entry.nativeName, stateCode);
    EXPANSION_DISTRICT_NATIVE[entry.name] = entry.nativeName;
    const allAliases = Array.from(new Set([entry.name, entry.nativeName, ...entry.aliases]));
    EXPANSION_DISTRICT_ALIASES[entry.name] = allAliases;
    for (const alias of allAliases) {
      indexDistrictToken(alias, stateCode);
    }

    const tehsils: string[] = [];
    for (const [constName, subList] of Object.entries(entry.constituencies)) {
      for (const sub of subList) {
        tehsils.push(sub);
        EXPANSION_CONSTITUENCY_BY_MANDAL.set(`${keyLow}::${sub.trim().toLowerCase()}`, constName);
      }
    }
    EXPANSION_MANDAL_MAP[entry.name] = Array.from(new Set(tehsils));
  }
}

export const AMBIGUOUS_DISTRICTS = new Set<string>([
  'hamirpur', 'bilaspur', 'balrampur', 'pratapgarh', 'bijapur', 'aurangabad', 'lakhimpur', 'raigarh',
]);

for (const [token, states] of DISTRICT_TO_STATES.entries()) {
  if (states.size > 1) {
    AMBIGUOUS_DISTRICTS.add(token);
  } else if (states.size === 1 && !AMBIGUOUS_DISTRICTS.has(token)) {
    DISTRICT_TO_STATE.set(token, Array.from(states)[0]);
  }
}

export function getExpansionDistrictAliases(): Record<string, string[]> {
  return EXPANSION_DISTRICT_ALIASES;
}

export function getDistrictDisplayName(district: string, language?: LanguageCode | Language): string {
  if (!district) return '';
  if (language === 'en') return district;
  return EXPANSION_DISTRICT_NATIVE[district] || district;
}

const STATE_ALIAS_TO_CODE = new Map<string, StateCode>();
for (const code of ALL_STATE_CODES) {
  const ed = EDITIONS[code];
  STATE_ALIAS_TO_CODE.set(code.toLowerCase(), code);
  STATE_ALIAS_TO_CODE.set(ed.name.toLowerCase(), code);
  STATE_ALIAS_TO_CODE.set(ed.nativeName.toLowerCase(), code);
  for (const alias of ed.stateAliases) {
    STATE_ALIAS_TO_CODE.set(alias.toLowerCase(), code);
  }
}

const NON_LOCATION_TOKENS = new Set<string>([
  'general', 'general news', 'news', 'breaking', 'latest', 'state', 'local', 'district', 'greetings',
  'politics', 'political', 'cinema', 'entertainment', 'movies', 'sports', 'cricket', 'crime', 'business',
  'technology', 'tech', 'health', 'education', 'jobs', 'devotional', 'agriculture', 'national',
  'international', 'world', 'lifestyle', 'special', 'special stories', 'special-stories',
  'జనరల్', 'తాజా వార్తలు', 'బ్రేకింగ్', 'రాష్ట్రం', 'జిల్లా', 'జిల్లా వార్త', 'జిల్లా వార్తలు', 'స్థానిక',
  'రాజకీయం', 'రాజకీయాలు', 'సినిమా', 'వినోదం', 'క్రీడలు', 'స్పోర్ట్స్', 'క్రైమ్', 'నేరాలు',
  'వ్యాపారం', 'బిజినెస్', 'టెక్నాలజీ', 'ఆరోగ్యం', 'విద్య', 'విద్య/ఉద్యోగాలు', 'భక్తి',
  'వ్యవసాయం', 'జాతీయం', 'అంతర్జాతీయం', 'జీవనశైలి', 'లైఫ్ స్టైల్', 'స్పెషల్ స్టోరీస్',
  'राष्ट्रीय', 'अंतर्राष्ट्रीय', 'राजनीति', 'मनोरंजन', 'खेल', 'अपराध', 'व्यापार', 'शिक्षा', 'स्वास्थ्य', 'कृषि',
]);

const NON_AMBIGUOUS_DISTRICT_ENTRIES: Array<[string, StateCode]> = Array.from(DISTRICT_TO_STATE.entries()).filter(
  ([alias]) => alias.length >= 4 && !AMBIGUOUS_DISTRICTS.has(alias)
);

const RESOLVE_STATE_CACHE = new Map<string, StateCode | null>();

function resolveSingleStateToken(raw?: string | null): StateCode | null {
  if (!raw || !raw.trim()) return null;
  const clean = raw.trim().toLowerCase();

  const cached = RESOLVE_STATE_CACHE.get(clean);
  if (cached !== undefined) return cached;

  // O(1) fast-reject generic/category tokens without scanning Pan-India district aliases
  if (NON_LOCATION_TOKENS.has(clean)) {
    if (RESOLVE_STATE_CACHE.size < 3000) RESOLVE_STATE_CACHE.set(clean, null);
    return null;
  }

  // O(1) Direct state code or state alias always wins
  const stateDirect = STATE_ALIAS_TO_CODE.get(clean);
  if (stateDirect) {
    if (RESOLVE_STATE_CACHE.size < 3000) RESOLVE_STATE_CACHE.set(clean, stateDirect);
    return stateDirect;
  }

  const distNorm = clean.replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();

  // Never guess state from an ambiguous district name alone (e.g., Hamirpur, Bilaspur, Pratapgarh)
  if (AMBIGUOUS_DISTRICTS.has(clean) || (distNorm !== clean && AMBIGUOUS_DISTRICTS.has(distNorm))) {
    if (RESOLVE_STATE_CACHE.size < 3000) RESOLVE_STATE_CACHE.set(clean, null);
    return null;
  }

  const distDirect = DISTRICT_TO_STATE.get(clean) || (distNorm !== clean ? DISTRICT_TO_STATE.get(distNorm) : undefined);
  if (distDirect) {
    if (RESOLVE_STATE_CACHE.size < 3000) RESOLVE_STATE_CACHE.set(clean, distDirect);
    return distDirect;
  }

  // Safe substring fallback only on non-ambiguous districts
  let matched: StateCode | null = null;
  if (distNorm.length >= 3) {
    for (let i = 0; i < NON_AMBIGUOUS_DISTRICT_ENTRIES.length; i++) {
      const [alias, code] = NON_AMBIGUOUS_DISTRICT_ENTRIES[i];
      if (clean.includes(alias) || alias.includes(clean) || distNorm.includes(alias) || alias.includes(distNorm)) {
        matched = code;
        break;
      }
    }
  }

  if (RESOLVE_STATE_CACHE.size < 3000) RESOLVE_STATE_CACHE.set(clean, matched);
  return matched;
}

export function resolveStateCode(raw?: string | null, rawDistrict?: string | null): StateCode | null {
  return resolveSingleStateToken(raw) || resolveSingleStateToken(rawDistrict);
}

export function getEdition(stateCode?: StateCode | string | null): EditionConfig {
  const resolved = resolveStateCode(stateCode) || 'TS';
  return EDITIONS[resolved];
}

/**
 * STRICT STATE-BOUND LANGUAGE VALIDATION:
 * Ensures every state/UT can only select its own native/supported languages (zero cross-state translation).
 */
export function validateLanguageForState(stateCode: StateCode, requestedLang?: string | null): LanguageCode {
  const ed = EDITIONS[stateCode] || EDITIONS.TS;
  const normalized = (requestedLang || '').trim().toLowerCase() as LanguageCode;
  if (ed.supportedLanguages.includes(normalized)) {
    return normalized;
  }
  return ed.primaryLanguage;
}

export function getEditionTopic(stateCode: StateCode, requestedLang?: LanguageCode | Language | string | null): string {
  const validLang = validateLanguageForState(stateCode, requestedLang ? String(requestedLang) : null);
  return `edition_${validLang}_${stateCode.toLowerCase()}`;
}

export function getLanguageTopic(stateCode: StateCode, requestedLang?: LanguageCode | Language | string | null): string {
  const validLang = validateLanguageForState(stateCode, requestedLang ? String(requestedLang) : null);
  return `news_lang_${validLang}`;
}

/**
 * Resolves the exact Firestore news collection for a given state + language (13 collections).
 * AP & TS ALWAYS read from `news` (100% untouched legacy).
 */
export function getCollectionForEdition(stateCode: StateCode, language?: LanguageCode | Language): NewsCollectionName {
  if (stateCode === 'AP' || stateCode === 'TS') {
    return 'news';
  }
  const effectiveLang = validateLanguageForState(stateCode, language);
  switch (effectiveLang) {
    case 'hi': return 'news_hi';
    case 'pa': return 'news_pa';
    case 'gu': return 'news_gu';
    case 'ta': return 'news_ta';
    case 'kn': return 'news_kn';
    case 'ml': return 'news_ml';
    case 'mr': return 'news_mr';
    case 'bn': return 'news_bn';
    case 'or': return 'news_or';
    case 'as': return 'news_as';
    case 'ur': return 'news_ur';
    case 'en': return 'news_en';
    case 'te':
    default:
      return 'news';
  }
}

export function getMandalsForDistrict(district?: string | null): string[] {
  if (!district) return [];
  if (MANDAL_DATA[district]) return MANDAL_DATA[district];
  if (EXPANSION_MANDAL_MAP[district]) return EXPANSION_MANDAL_MAP[district];
  const low = district.trim().toLowerCase();
  const matchedKey = Object.keys(EXPANSION_MANDAL_MAP).find((k) => k.toLowerCase() === low);
  return matchedKey ? EXPANSION_MANDAL_MAP[matchedKey] : [];
}

export function getConstituencyForSubDistrict(district?: string | null, mandal?: string | null): string | null {
  if (!district || !mandal) return null;
  const distLow = district.trim().toLowerCase();
  const mandalLow = mandal.trim().toLowerCase();
  const exact = EXPANSION_CONSTITUENCY_BY_MANDAL.get(`${distLow}::${mandalLow}`);
  if (exact) return exact;
  const prefix = `${distLow}::`;
  for (const [k, constName] of EXPANSION_CONSTITUENCY_BY_MANDAL.entries()) {
    if (!k.startsWith(prefix)) continue;
    const sub = k.slice(prefix.length);
    if (sub.includes(mandalLow) || mandalLow.includes(sub)) {
      return constName;
    }
  }
  return null;
}

export function getSiblingMandalsInConstituency(
  district?: string | null,
  mandal?: string | null,
  stateHint?: StateCode | null
): string[] {
  if (!district || !mandal) return [];
  const stateCode = stateHint || resolveStateCode(district);
  if (!stateCode || stateCode === 'AP' || stateCode === 'TS') return [];
  const entries = EXPANSION_LOCATIONS[stateCode as ExpansionStateCode] || [];
  const distEntry = entries.find(
    (e) =>
      e.name.toLowerCase() === district.trim().toLowerCase() ||
      e.nativeName.toLowerCase() === district.trim().toLowerCase()
  );
  if (!distEntry) return [];
  const targetConst = getConstituencyForSubDistrict(distEntry.name, mandal);
  if (!targetConst) return [];
  return distEntry.constituencies[targetConst] || [];
}

export interface LocalizedTextMap {
  telugu?: string;
  english?: string;
  local?: string;
  hi?: string;
  pa?: string;
  gu?: string;
  ta?: string;
  kn?: string;
  ml?: string;
  mr?: string;
  bn?: string;
  or?: string;
  as?: string;
  ur?: string;
  te?: string;
  en?: string;
}

/**
 * Backward-compatible localized text resolver across all 13 Pan-India languages.
 */
export function getLocalizedText(
  field: LocalizedTextMap | string | undefined | null,
  language: LanguageCode | Language = 'te'
): string {
  if (!field) return '';
  if (typeof field === 'string') return field;
  const anyScriptFallback =
    field.local || field.telugu || field.hi || field.pa || field.gu ||
    field.ta || field.kn || field.ml || field.mr || field.bn || field.or || field.as || field.ur ||
    field.english || field.en || '';
  const lang = String(language || 'te').toLowerCase() as LanguageCode;
  if (lang === 'te') {
    return field.telugu || field.te || field.local || field.english || field.en || anyScriptFallback;
  }
  if (lang === 'en') {
    return field.english || field.en || field.local || anyScriptFallback;
  }
  const direct = field[lang as keyof LocalizedTextMap];
  if (direct) return direct;
  if (lang === 'pa' && field.hi) return field.local || field.hi || field.english || field.en || anyScriptFallback;
  if (lang === 'as' && field.bn) return field.local || field.bn || field.english || field.en || anyScriptFallback;
  return field.local || field.english || field.en || anyScriptFallback;
}

const LAZY_SCRIPT_FONT_URLS: Partial<Record<LanguageCode, string>> = {
  ta: 'https://fonts.googleapis.com/css2?family=Baloo+Thambi+2:wght@400&family=Hind+Madurai:wght@400&display=swap',
  kn: 'https://fonts.googleapis.com/css2?family=Baloo+Tamma+2:wght@400&family=Noto+Sans+Kannada:wght@400&display=swap',
  ml: 'https://fonts.googleapis.com/css2?family=Baloo+Chettan+2:wght@400&family=Noto+Sans+Malayalam:wght@400&display=swap',
  bn: 'https://fonts.googleapis.com/css2?family=Baloo+Da+2:wght@400&family=Hind+Siliguri:wght@400&display=swap',
  as: 'https://fonts.googleapis.com/css2?family=Baloo+Da+2:wght@400&family=Hind+Siliguri:wght@400&display=swap',
  or: 'https://fonts.googleapis.com/css2?family=Baloo+Bhaina+2:wght@400&family=Noto+Sans+Oriya:wght@400&display=swap',
  ur: 'https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400&display=swap',
};

const LOADED_SCRIPT_FONTS = new Set<string>();

/**
 * Lazy-loads the Google Font stylesheet for any of the 8 new Indic/Urdu scripts on demand.
 * Keeps initial bundle & page load super fast for Telugu/Hindi/English users.
 */
export function ensureScriptFontLoaded(language?: LanguageCode | Language | string | null): void {
  if (typeof document === 'undefined') return;
  const lang = String(language || '').trim().toLowerCase() as LanguageCode;
  const href = LAZY_SCRIPT_FONT_URLS[lang];
  if (!href || LOADED_SCRIPT_FONTS.has(href)) return;
  LOADED_SCRIPT_FONTS.add(href);
  try {
    const existing = document.querySelector(`link[data-alfa-script-font="${lang}"]`);
    if (existing) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.setAttribute('data-alfa-script-font', lang);
    document.head.appendChild(link);
  } catch {}
}

/**
 * Script-specific rounded Ek Type / Noto heading font classes (ZERO BOLD).
 */
export function getHeadlineFontClass(language: LanguageCode | Language = 'te'): string {
  switch (String(language || 'te').toLowerCase()) {
    case 'hi': return 'font-headline-hi';
    case 'pa': return 'font-headline-pa';
    case 'gu': return 'font-headline-gu';
    case 'ta': return 'font-headline-ta';
    case 'kn': return 'font-headline-kn';
    case 'ml': return 'font-headline-ml';
    case 'mr': return 'font-headline-mr';
    case 'bn': return 'font-headline-bn';
    case 'or': return 'font-headline-or';
    case 'as': return 'font-headline-as';
    case 'ur': return 'font-headline-ur';
    case 'en': return 'font-headline-en';
    case 'te':
    default:
      return 'font-ramabhadra';
  }
}

/**
 * Script-specific compact rounded body font classes (ZERO BOLD).
 */
export function getBodyFontClass(language: LanguageCode | Language = 'te'): string {
  switch (String(language || 'te').toLowerCase()) {
    case 'hi': return 'font-body-hi';
    case 'pa': return 'font-body-pa';
    case 'gu': return 'font-body-gu';
    case 'ta': return 'font-body-ta';
    case 'kn': return 'font-body-kn';
    case 'ml': return 'font-body-ml';
    case 'mr': return 'font-body-mr';
    case 'bn': return 'font-body-bn';
    case 'or': return 'font-body-or';
    case 'as': return 'font-body-as';
    case 'ur': return 'font-body-ur';
    case 'en': return 'font-body-en';
    case 'te':
    default:
      return 'font-mallanna';
  }
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Accurate Pan-India GPS suggestion using bounding-box match + Haversine centroid distance tie-breaker.
 * Resolves tight overlaps (Delhi vs HR/UP, Chandigarh vs PB/HR, Goa vs KA/MH, Puducherry vs TN, NE states).
 */
export function suggestStateFromCoords(lat: number, lng: number): StateCode | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  // Rough India envelope check
  if (lat < 6.0 || lat > 37.5 || lng < 67.5 || lng > 98.0) return null;

  const candidates: Array<{ code: StateCode; area: number; distKm: number }> = [];
  for (const code of ALL_STATE_CODES) {
    const ed = EDITIONS[code];
    const { minLat, maxLat, minLng, maxLng } = ed.bounds;
    if (lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng) {
      const area = Math.max(0.01, (maxLat - minLat) * (maxLng - minLng));
      const distKm = haversineKm(lat, lng, ed.centroid.lat, ed.centroid.lng);
      candidates.push({ code, area, distKm });
    }
  }

  if (candidates.length === 1) return candidates[0].code;
  if (candidates.length > 1) {
    // Tight city-UT / micro-state match (within 45km of centroid & compact box) wins first
    const tightMatch = candidates
      .filter((c) => c.area <= 1.2 && c.distKm <= 45)
      .sort((a, b) => a.distKm - b.distKm)[0];
    if (tightMatch) return tightMatch.code;

    // Otherwise nearest centroid among bounding-box matches wins
    candidates.sort((a, b) => a.distKm - b.distKm);
    return candidates[0].code;
  }

  // Nearest centroid fallback inside India envelope
  let bestCode: StateCode | null = null;
  let bestDist = Infinity;
  for (const code of ALL_STATE_CODES) {
    const d = haversineKm(lat, lng, EDITIONS[code].centroid.lat, EDITIONS[code].centroid.lng);
    if (d < bestDist) {
      bestDist = d;
      bestCode = code;
    }
  }
  return bestDist <= 350 ? bestCode : null;
}

export function getStateFirestoreAliases(stateCode: StateCode): string[] {
  const ed = EDITIONS[stateCode];
  if (!ed) return [];
  const core = [ed.code, ed.name, ed.nativeName];
  if (stateCode === 'TS') core.push('TG');
  if (stateCode === 'AP') core.push('Andhra');
  if (stateCode === 'UK') core.push('UT', 'UA');
  if (stateCode === 'OD') core.push('OR', 'Orissa');
  if (stateCode === 'CG') core.push('CT');
  if (stateCode === 'DN') core.push('DD', 'DNHDD');
  return Array.from(new Set(core)).slice(0, 10);
}

export const REGION_SETUP_DONE_KEY = 'alfa_region_setup_done';
export const USER_MANDAL_KEY = 'user_local_mandal';

export function isRegionSetupDone(): boolean {
  try {
    return localStorage.getItem(REGION_SETUP_DONE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function getStoredStateCode(): StateCode {
  try {
    const savedState = localStorage.getItem('user_selected_state');
    const resolvedSaved = resolveStateCode(savedState);
    if (resolvedSaved) return resolvedSaved;

    const savedDistrict = localStorage.getItem('user_local_district');
    const resolvedDist = resolveStateCode(savedDistrict);
    if (resolvedDist) return resolvedDist;
  } catch {}
  return 'TS';
}

export function getStoredMandal(): string {
  try {
    return localStorage.getItem(USER_MANDAL_KEY) || '';
  } catch {
    return '';
  }
}

export function saveEditionLock(selection: {
  stateCode: StateCode;
  district?: string | null;
  mandal?: string | null;
  language?: LanguageCode | Language | null;
  markSetupDone?: boolean;
}): LanguageCode {
  const validLang = validateLanguageForState(selection.stateCode, selection.language);
  ensureScriptFontLoaded(validLang);
  try {
    localStorage.setItem('user_selected_state', selection.stateCode);
    localStorage.setItem('app_language', validLang);
    if (selection.district && selection.district.trim()) {
      localStorage.setItem('user_local_district', selection.district.trim());
    } else {
      localStorage.removeItem('user_local_district');
    }
    if (selection.mandal && selection.mandal.trim()) {
      localStorage.setItem(USER_MANDAL_KEY, selection.mandal.trim());
    } else {
      localStorage.removeItem(USER_MANDAL_KEY);
    }
    if (selection.markSetupDone !== false) {
      localStorage.setItem(REGION_SETUP_DONE_KEY, 'true');
    }
  } catch {}
  return validLang;
}

export function getSubDistrictLabelForLang(stateCode: StateCode, lang?: LanguageCode | Language): string {
  const code = String(lang || 'te').toLowerCase();
  const ed = EDITIONS[stateCode];
  if (code === 'en') return ed?.subDistrictLabel || 'Mandal';
  if (code === 'te') {
    if (stateCode === 'AP' || stateCode === 'TS') return 'మండలం';
    if (stateCode === 'GA' || stateCode === 'GJ' || stateCode === 'MH' || stateCode === 'DN' || stateCode === 'TN' || stateCode === 'KA' || stateCode === 'KL') return 'తాలూకా';
    if (stateCode === 'BR' || stateCode === 'JH') return 'బ్లాక్';
    if (stateCode === 'MN' || stateCode === 'WB' || stateCode === 'TR' || stateCode === 'DL' || stateCode === 'CH') return 'సబ్-డివిజన్';
    return 'తహసీల్';
  }
  if (code === 'hi') {
    if (stateCode === 'GA' || stateCode === 'GJ' || stateCode === 'MH' || stateCode === 'DN') return 'तालुका';
    if (stateCode === 'BR' || stateCode === 'JH') return 'प्रखंड';
    if (stateCode === 'MN' || stateCode === 'TR' || stateCode === 'WB' || stateCode === 'DL' || stateCode === 'CH') return 'उप-मंडल';
    if (stateCode === 'AP' || stateCode === 'TS') return 'मंडल';
    return 'तहसील';
  }
  if (code === 'pa') {
    if (stateCode === 'GA' || stateCode === 'GJ' || stateCode === 'MH') return 'ਤਾਲੁਕਾ';
    if (stateCode === 'MN' || stateCode === 'CH') return 'ਸਬ-ਡਿਵੀਜ਼ਨ';
    if (stateCode === 'AP' || stateCode === 'TS') return 'ਮੰਡਲ';
    return 'ਤਹਿਸੀਲ';
  }
  if (code === 'gu') {
    if (stateCode === 'GA' || stateCode === 'GJ' || stateCode === 'DN' || stateCode === 'MH') return 'તાલુકો';
    if (stateCode === 'MN') return 'સબ-ડિવિઝન';
    if (stateCode === 'AP' || stateCode === 'TS') return 'મંડલ';
    return 'તહસીલ';
  }
  return ed?.subDistrictNativeLabel || ed?.subDistrictLabel || 'Tehsil';
}

export function isRegionalInchargeRole(role?: string | number | null): boolean {
  return String(role ?? '').trim().toUpperCase() === 'REGIONAL_INCHARGE';
}

export function getInchargeCollections(
  manager?: { role?: string | number; assignedState?: string; assignedDistricts?: string[] } | null
): NewsCollectionName[] {
  if (!manager || !isRegionalInchargeRole(manager.role)) {
    return ALL_NEWS_COLLECTIONS;
  }
  const rawState = String(manager.assignedState || '').trim().toUpperCase();
  if (rawState === 'ALL') return ALL_NEWS_COLLECTIONS;
  const resolvedState = rawState ? resolveStateCode(rawState) : null;
  if (resolvedState) {
    return [EDITIONS[resolvedState].collectionName];
  }
  const districts = Array.isArray(manager.assignedDistricts) ? manager.assignedDistricts : [];
  const cols = new Set<NewsCollectionName>();
  for (const dist of districts) {
    const st = resolveStateCode(null, dist);
    if (st) cols.add(EDITIONS[st].collectionName);
  }
  return cols.size > 0 ? Array.from(cols) : ALL_NEWS_COLLECTIONS;
}

export function doesRecordMatchAssignedScope(
  record: { stateCode?: string; state?: string; district?: string; targetDistrict?: string } | null | undefined,
  manager?: { role?: string | number; assignedState?: string; assignedDistricts?: string[] } | null
): boolean {
  if (!manager || !isRegionalInchargeRole(manager.role)) return true;
  const rawState = String(manager.assignedState || '').trim().toUpperCase();
  if (rawState === 'ALL') return true;

  const districts = Array.isArray(manager.assignedDistricts)
    ? manager.assignedDistricts.map((d) => String(d).trim().toLowerCase()).filter(Boolean)
    : [];
  const assignedStateCode = rawState ? resolveStateCode(rawState) : null;
  if (!assignedStateCode && districts.length === 0) return true;
  if (!record) return false;

  const recDistrict = String(record.district || record.targetDistrict || '').trim();
  const recStateCode = resolveStateCode(record.stateCode || record.state, recDistrict);

  if (assignedStateCode) {
    if (recStateCode !== assignedStateCode) return false;
    const sameStateDistricts = districts.filter((d) =>
      EDITIONS[assignedStateCode].districts.some((ed) => ed.toLowerCase() === d)
    );
    if (sameStateDistricts.length > 0) {
      return Boolean(recDistrict && sameStateDistricts.includes(recDistrict.toLowerCase()));
    }
    return true;
  }

  return Boolean(recDistrict && districts.includes(recDistrict.toLowerCase()));
}
