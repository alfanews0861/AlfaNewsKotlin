/**
 * Alfa News Backend Pan-India Edition Registry (28 States + 8 UTs = 36 Regions × 13 Languages)
 *
 * Strict State-Bound Languages (Zero Cross-State Translation or Bleed):
 * - AP, TS        -> te, en            -> 'news' (100% untouched for 98K+ legacy docs)
 * - UP, UK, HP, RJ, MP, CG, HR, BR, JH, DL -> hi, en -> 'news_hi' / 'news_en'
 * - PB            -> pa, hi, en        -> 'news_pa' / 'news_hi' / 'news_en'
 * - CH            -> hi, pa, en        -> 'news_hi' / 'news_pa' / 'news_en'
 * - GJ, DN        -> gu, en, hi        -> 'news_gu' / 'news_en' / 'news_hi'
 * - TN, PY        -> ta, en            -> 'news_ta' / 'news_en'
 * - KA            -> kn, en            -> 'news_kn' / 'news_en'
 * - KL, LD        -> ml, en            -> 'news_ml' / 'news_en'
 * - MH            -> mr, en, hi        -> 'news_mr' / 'news_en' / 'news_hi'
 * - GA            -> en, mr, hi        -> 'news_en' / 'news_mr' / 'news_hi'
 * - WB, TR        -> bn, en            -> 'news_bn' / 'news_en'
 * - OD            -> or, en            -> 'news_or' / 'news_en'
 * - AS            -> as, bn, en        -> 'news_as' / 'news_bn' / 'news_en'
 * - JK            -> ur, hi, en        -> 'news_ur' / 'news_hi' / 'news_en'
 * - LA            -> en, hi, ur        -> 'news_en' / 'news_hi' / 'news_ur'
 * - AN            -> en, hi, bn, ta    -> 'news_en' / 'news_hi' / 'news_bn' / 'news_ta'
 * - MN, AR, ML, MZ, NL, SK -> en, hi   -> 'news_en' / 'news_hi'
 */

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

export type ExpansionNewsCollectionName = Exclude<NewsCollectionName, 'news'>;

export const ALL_STATE_CODES: StateCode[] = [
  'AP', 'TS',
  'TN', 'KA', 'KL',
  'MH', 'GJ', 'GA', 'RJ', 'MP', 'CG',
  'UP', 'UK', 'HP', 'PB', 'HR',
  'BR', 'JH', 'WB', 'OD',
  'AS', 'TR', 'MN', 'AR', 'ML', 'MZ', 'NL', 'SK',
  'DL', 'JK', 'LA', 'CH', 'PY', 'DN', 'AN', 'LD',
];

export const ALL_LANGUAGE_CODES: LanguageCode[] = [
  'te', 'hi', 'pa', 'gu', 'en',
  'ta', 'kn', 'ml', 'mr', 'bn', 'or', 'as', 'ur',
];

export const ALL_NEWS_COLLECTIONS: NewsCollectionName[] = [
  'news', 'news_hi', 'news_pa', 'news_gu', 'news_en',
  'news_ta', 'news_kn', 'news_ml', 'news_mr', 'news_bn', 'news_or', 'news_as', 'news_ur',
];

export const EXPANSION_NEWS_COLLECTIONS: ExpansionNewsCollectionName[] = [
  'news_hi', 'news_pa', 'news_gu', 'news_en',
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

export function isRtlLanguage(lang?: string | null): boolean {
  return String(lang || '').trim().toLowerCase() === 'ur';
}

export interface BackendEditionConfig {
  stateCode: StateCode;
  nameEn: string;
  nameNative: string;
  isUnionTerritory?: boolean;
  regionGroup: 'south' | 'north' | 'west_central' | 'east' | 'northeast' | 'ut';
  primaryLanguage: LanguageCode;
  supportedLanguages: LanguageCode[];
  firestoreCollection: NewsCollectionName;
  stateAliases: string[];
  subDistrictLabel: string;
  districts: string[];
}

export const EDITIONS: Record<StateCode, BackendEditionConfig> = {
  // ======================= SOUTH INDIA =======================
  AP: {
    stateCode: 'AP',
    nameEn: 'Andhra Pradesh',
    nameNative: 'ఆంధ్రప్రదేశ్',
    regionGroup: 'south',
    primaryLanguage: 'te',
    supportedLanguages: ['te', 'en'],
    firestoreCollection: 'news',
    stateAliases: ['AP', 'Andhra Pradesh', 'Andhra', 'ఆంధ్రప్రదేశ్', 'ఆంధ్ర', 'ఏపీ'],
    subDistrictLabel: 'Mandal',
    districts: [
      'అల్లూరి సీతారామరాజు', 'అనకాపల్లి', 'అనంతపురం', 'అన్నమయ్య', 'బాపట్ల', 'చిత్తూరు', 'కోనసీమ',
      'తూర్పు గోదావరి', 'ఏలూరు', 'గుంటూరు', 'కాకినాడ', 'కృష్ణా', 'కర్నూలు', 'నంద్యాల', 'ఎన్టీఆర్',
      'పల్నాడు', 'పార్వతీపురం మన్యం', 'ప్రకాశం', 'మార్కాపురం', 'పోలవరం', 'మదనపల్లె',
      'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు', 'శ్రీ సత్యసాయి', 'శ్రీకాకుళం', 'తిరుపతి', 'విశాఖపట్నం',
      'విజయనగరం', 'పశ్చిమ గోదావరి', 'వైఎస్ఆర్ కడప',
    ],
  },
  TS: {
    stateCode: 'TS',
    nameEn: 'Telangana',
    nameNative: 'తెలంగాణ',
    regionGroup: 'south',
    primaryLanguage: 'te',
    supportedLanguages: ['te', 'en'],
    firestoreCollection: 'news',
    stateAliases: ['TS', 'TG', 'Telangana', 'తెలంగాణ', 'టీఎస్', 'టిఎస్'],
    subDistrictLabel: 'Mandal',
    districts: [
      'ఆదిలాబాద్', 'భద్రాద్రి కొత్తగూడెం', 'హన్మకొండ', 'హైదరాబాద్', 'జగిత్యాల', 'జనగాం',
      'జయశంకర్ భూపాలపల్లి', 'జోగులాంబ గద్వాల', 'కామారెడ్డి', 'కరీంనగర్', 'ఖమ్మం',
      'కుమ్రం భీమ్ ఆసిఫాబాద్', 'మహబూబాబాద్', 'మహబూబ్ నగర్', 'మంచిర్యాల', 'మెదక్',
      'మేడ్చల్ మల్కాజిగిరి', 'ములుగు', 'నాగర్ కర్నూల్', 'నల్గొండ', 'నారాయణపేట', 'నిర్మల్',
      'నిజామాబాద్', 'పెద్దపల్లి', 'రాజన్న సిరిసిల్ల', 'రంగారెడ్డి', 'సంగారెడ్డి', 'సిద్దిపేట',
      'సూర్యాపేట', 'వికారాబాద్', 'వనపర్తి', 'వరంగల్', 'యాదాద్రి భువనగిరి',
    ],
  },
  TN: {
    stateCode: 'TN',
    nameEn: 'Tamil Nadu',
    nameNative: 'தமிழ்நாடு',
    regionGroup: 'south',
    primaryLanguage: 'ta',
    supportedLanguages: ['ta', 'en'],
    firestoreCollection: 'news_ta',
    stateAliases: ['TN', 'Tamil Nadu', 'Tamilnadu', 'தமிழ்நாடு', 'तमिलनाडु'],
    subDistrictLabel: 'Taluk',
    districts: [
      'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore', 'Dharmapuri', 'Dindigul',
      'Erode', 'Kallakurichi', 'Kancheepuram', 'Kanniyakumari', 'Karur', 'Krishnagiri', 'Madurai',
      'Mayiladuthurai', 'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai',
      'Ramanathapuram', 'Ranipet', 'Salem', 'Sivaganga', 'Tenkasi', 'Thanjavur', 'Theni',
      'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli', 'Tirupathur', 'Tiruppur', 'Tiruvallur',
      'Tiruvannamalai', 'Tiruvarur', 'Vellore', 'Viluppuram', 'Virudhunagar',
    ],
  },
  KA: {
    stateCode: 'KA',
    nameEn: 'Karnataka',
    nameNative: 'ಕರ್ನಾಟಕ',
    regionGroup: 'south',
    primaryLanguage: 'kn',
    supportedLanguages: ['kn', 'en'],
    firestoreCollection: 'news_kn',
    stateAliases: ['KA', 'Karnataka', 'ಕರ್ನಾಟಕ', 'कर्नाटक'],
    subDistrictLabel: 'Taluk',
    districts: [
      'Bagalkot', 'Ballari', 'Belagavi', 'Bengaluru Rural', 'Bengaluru Urban', 'Bidar',
      'Chamarajanagar', 'Chikkaballapur', 'Chikkamagaluru', 'Chitradurga', 'Dakshina Kannada',
      'Davanagere', 'Dharwad', 'Gadag', 'Hassan', 'Haveri', 'Kalaburagi', 'Kodagu', 'Kolar',
      'Koppal', 'Mandya', 'Mysuru', 'Raichur', 'Ramanagara', 'Shivamogga', 'Tumakuru', 'Udupi',
      'Uttara Kannada', 'Vijayanagara', 'Vijayapura', 'Yadgir',
    ],
  },
  KL: {
    stateCode: 'KL',
    nameEn: 'Kerala',
    nameNative: 'കേരളം',
    regionGroup: 'south',
    primaryLanguage: 'ml',
    supportedLanguages: ['ml', 'en'],
    firestoreCollection: 'news_ml',
    stateAliases: ['KL', 'Kerala', 'കേരളം', 'केरल'],
    subDistrictLabel: 'Taluk',
    districts: [
      'Alappuzha', 'Ernakulam', 'Idukki', 'Kannur', 'Kasaragod', 'Kollam', 'Kottayam',
      'Kozhikode', 'Malappuram', 'Palakkad', 'Pathanamthitta', 'Thiruvananthapuram',
      'Thrissur', 'Wayanad',
    ],
  },

  // ======================= WEST & CENTRAL INDIA =======================
  MH: {
    stateCode: 'MH',
    nameEn: 'Maharashtra',
    nameNative: 'महाराष्ट्र',
    regionGroup: 'west_central',
    primaryLanguage: 'mr',
    supportedLanguages: ['mr', 'en', 'hi'],
    firestoreCollection: 'news_mr',
    stateAliases: ['MH', 'Maharashtra', 'महाराष्ट्र'],
    subDistrictLabel: 'Taluka',
    districts: [
      'Ahmednagar', 'Akola', 'Amravati', 'Beed', 'Bhandara', 'Buldhana', 'Chandrapur',
      'Chhatrapati Sambhajinagar', 'Dharashiv', 'Dhule', 'Gadchiroli', 'Gondia', 'Hingoli',
      'Jalgaon', 'Jalna', 'Kolhapur', 'Latur', 'Mumbai City', 'Mumbai Suburban', 'Nagpur',
      'Nanded', 'Nandurbar', 'Nashik', 'Palghar', 'Parbhani', 'Pune', 'Raigad', 'Ratnagiri',
      'Sangli', 'Satara', 'Sindhudurg', 'Solapur', 'Thane', 'Wardha', 'Washim', 'Yavatmal',
    ],
  },
  GJ: {
    stateCode: 'GJ',
    nameEn: 'Gujarat',
    nameNative: 'ગુજરાત',
    regionGroup: 'west_central',
    primaryLanguage: 'gu',
    supportedLanguages: ['gu', 'en'],
    firestoreCollection: 'news_gu',
    stateAliases: ['GJ', 'Gujarat', 'ગુજરાત', 'गुजरात'],
    subDistrictLabel: 'Taluka',
    districts: [
      'Ahmedabad', 'Amreli', 'Anand', 'Aravalli', 'Banaskantha', 'Bharuch', 'Bhavnagar', 'Botad',
      'Chhota Udaipur', 'Dahod', 'Dang', 'Devbhoomi Dwarka', 'Gandhinagar', 'Gir Somnath', 'Jamnagar',
      'Junagadh', 'Kheda', 'Kutch', 'Mahisagar', 'Mehsana', 'Morbi', 'Narmada', 'Navsari', 'Panchmahal',
      'Patan', 'Porbandar', 'Rajkot', 'Sabarkantha', 'Surat', 'Surendranagar', 'Tapi', 'Vadodara', 'Valsad',
    ],
  },
  GA: {
    stateCode: 'GA',
    nameEn: 'Goa',
    nameNative: 'Goa',
    regionGroup: 'west_central',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'mr', 'hi'],
    firestoreCollection: 'news_en',
    stateAliases: ['GA', 'Goa', 'गोवा'],
    subDistrictLabel: 'Taluka',
    districts: ['North Goa', 'South Goa'],
  },
  RJ: {
    stateCode: 'RJ',
    nameEn: 'Rajasthan',
    nameNative: 'राजस्थान',
    regionGroup: 'west_central',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    firestoreCollection: 'news_hi',
    stateAliases: ['RJ', 'Rajasthan', 'राजस्थान'],
    subDistrictLabel: 'Tehsil',
    districts: [
      'Ajmer', 'Alwar', 'Banswara', 'Baran', 'Barmer', 'Bharatpur', 'Bhilwara', 'Bikaner',
      'Bundi', 'Chittorgarh', 'Churu', 'Dausa', 'Dholpur', 'Dungarpur', 'Hanumangarh', 'Jaipur',
      'Jaisalmer', 'Jalore', 'Jhalawar', 'Jhunjhunu', 'Jodhpur', 'Karauli', 'Kota', 'Nagaur',
      'Pali', 'Pratapgarh', 'Rajsamand', 'Sawai Madhopur', 'Sikar', 'Sirohi', 'Sri Ganganagar',
      'Tonk', 'Udaipur',
    ],
  },
  MP: {
    stateCode: 'MP',
    nameEn: 'Madhya Pradesh',
    nameNative: 'मध्य प्रदेश',
    regionGroup: 'west_central',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    firestoreCollection: 'news_hi',
    stateAliases: ['MP', 'Madhya Pradesh', 'मध्य प्रदेश', 'एमपी'],
    subDistrictLabel: 'Tehsil',
    districts: [
      'Agar Malwa', 'Alirajpur', 'Anuppur', 'Ashoknagar', 'Balaghat', 'Barwani', 'Betul', 'Bhind',
      'Bhopal', 'Burhanpur', 'Chhatarpur', 'Chhindwara', 'Damoh', 'Datia', 'Dewas', 'Dhar',
      'Dindori', 'Guna', 'Gwalior', 'Harda', 'Indore', 'Jabalpur', 'Jhabua', 'Katni', 'Khandwa',
      'Khargone', 'Maihar', 'Mandla', 'Mandsaur', 'Mauganj', 'Morena', 'Narmadapuram', 'Narsinghpur',
      'Neemuch', 'Niwari', 'Pandhurna', 'Panna', 'Raisen', 'Rajgarh', 'Ratlam', 'Rewa', 'Sagar',
      'Satna', 'Sehore', 'Seoni', 'Shahdol', 'Shajapur', 'Sheopur', 'Shivpuri', 'Sidhi',
      'Singrauli', 'Tikamgarh', 'Ujjain', 'Umaria', 'Vidisha',
    ],
  },
  CG: {
    stateCode: 'CG',
    nameEn: 'Chhattisgarh',
    nameNative: 'छत्तीसगढ़',
    regionGroup: 'west_central',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    firestoreCollection: 'news_hi',
    stateAliases: ['CG', 'CT', 'Chhattisgarh', 'छत्तीसगढ़', 'छत्तीसगढ'],
    subDistrictLabel: 'Tehsil',
    districts: [
      'Balod', 'Baloda Bazar', 'Balrampur', 'Bastar', 'Bemetara', 'Bijapur', 'Bilaspur',
      'Dantewada', 'Dhamtari', 'Durg', 'Gariaband', 'Gaurela-Pendra-Marwahi', 'Janjgir-Champa',
      'Jashpur', 'Kabirdham', 'Kanker', 'Khairagarh-Chhuikhadan-Gandai', 'Kondagaon', 'Korba',
      'Korea', 'Mahasamund', 'Manendragarh-Chirmiri-Bharatpur', 'Mohla-Manpur-Ambagarh Chowki',
      'Mungeli', 'Narayanpur', 'Raigarh', 'Raipur', 'Rajnandgaon', 'Sakti', 'Sarangarh-Bilaigarh',
      'Sukma', 'Surajpur', 'Surguja',
    ],
  },

  // ======================= NORTH INDIA =======================
  UP: {
    stateCode: 'UP',
    nameEn: 'Uttar Pradesh',
    nameNative: 'उत्तर प्रदेश',
    regionGroup: 'north',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    firestoreCollection: 'news_hi',
    stateAliases: ['UP', 'Uttar Pradesh', 'उत्तर प्रदेश', 'यूपी'],
    subDistrictLabel: 'Tehsil',
    districts: [
      'Agra', 'Aligarh', 'Ambedkar Nagar', 'Amethi', 'Amroha', 'Auraiya', 'Ayodhya', 'Azamgarh',
      'Baghpat', 'Bahraich', 'Ballia', 'Balrampur', 'Banda', 'Barabanki', 'Bareilly', 'Basti',
      'Bhadohi', 'Bijnor', 'Budaun', 'Bulandshahr', 'Chandauli', 'Chitrakoot', 'Deoria', 'Etah',
      'Etawah', 'Farrukhabad', 'Fatehpur', 'Firozabad', 'Gautam Buddha Nagar', 'Ghaziabad', 'Ghazipur',
      'Gonda', 'Gorakhpur', 'Hamirpur', 'Hapur', 'Hardoi', 'Hathras', 'Jalaun', 'Jaunpur', 'Jhansi',
      'Kannauj', 'Kanpur Dehat', 'Kanpur Nagar', 'Kasganj', 'Kaushambi', 'Kushinagar', 'Lakhimpur Kheri',
      'Lalitpur', 'Lucknow', 'Maharajganj', 'Mahoba', 'Mainpuri', 'Mathura', 'Mau', 'Meerut', 'Mirzapur',
      'Moradabad', 'Muzaffarnagar', 'Pilibhit', 'Pratapgarh', 'Prayagraj', 'Raebareli', 'Rampur',
      'Saharanpur', 'Sambhal', 'Sant Kabir Nagar', 'Shahjahanpur', 'Shamli', 'Shravasti', 'Siddharthnagar',
      'Sitapur', 'Sonbhadra', 'Sultanpur', 'Unnao', 'Varanasi',
    ],
  },
  UK: {
    stateCode: 'UK',
    nameEn: 'Uttarakhand',
    nameNative: 'उत्तराखंड',
    regionGroup: 'north',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    firestoreCollection: 'news_hi',
    stateAliases: ['UK', 'UT', 'UA', 'Uttarakhand', 'उत्तराखंड', 'उत्तराखण्ड'],
    subDistrictLabel: 'Tehsil',
    districts: [
      'Almora', 'Bageshwar', 'Chamoli', 'Champawat', 'Dehradun', 'Haridwar', 'Nainital',
      'Pauri Garhwal', 'Pithoragarh', 'Rudraprayag', 'Tehri Garhwal', 'Udham Singh Nagar', 'Uttarkashi',
    ],
  },
  HP: {
    stateCode: 'HP',
    nameEn: 'Himachal Pradesh',
    nameNative: 'हिमाचल प्रदेश',
    regionGroup: 'north',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    firestoreCollection: 'news_hi',
    stateAliases: ['HP', 'Himachal Pradesh', 'Himachal', 'हिमाचल प्रदेश', 'हिमाचल'],
    subDistrictLabel: 'Tehsil',
    districts: [
      'Bilaspur', 'Chamba', 'Hamirpur', 'Kangra', 'Kinnaur', 'Kullu',
      'Lahaul and Spiti', 'Mandi', 'Shimla', 'Sirmaur', 'Solan', 'Una',
    ],
  },
  PB: {
    stateCode: 'PB',
    nameEn: 'Punjab',
    nameNative: 'ਪੰਜਾਬ',
    regionGroup: 'north',
    primaryLanguage: 'pa',
    supportedLanguages: ['pa', 'hi', 'en'],
    firestoreCollection: 'news_pa',
    stateAliases: ['PB', 'Punjab', 'ਪੰਜਾਬ', 'पंजाब'],
    subDistrictLabel: 'Tehsil',
    districts: [
      'Amritsar', 'Barnala', 'Bathinda', 'Faridkot', 'Fatehgarh Sahib', 'Fazilka', 'Ferozepur',
      'Gurdaspur', 'Hoshiarpur', 'Jalandhar', 'Kapurthala', 'Ludhiana', 'Malerkotla', 'Mansa',
      'Moga', 'Pathankot', 'Patiala', 'Rupnagar', 'Sahibzada Ajit Singh Nagar', 'Sangrur',
      'Shahid Bhagat Singh Nagar', 'Sri Muktsar Sahib', 'Tarn Taran',
    ],
  },
  HR: {
    stateCode: 'HR',
    nameEn: 'Haryana',
    nameNative: 'हरियाणा',
    regionGroup: 'north',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    firestoreCollection: 'news_hi',
    stateAliases: ['HR', 'Haryana', 'हरियाणा'],
    subDistrictLabel: 'Tehsil',
    districts: [
      'Ambala', 'Bhiwani', 'Charkhi Dadri', 'Faridabad', 'Fatehabad', 'Gurugram', 'Hisar',
      'Jhajjar', 'Jind', 'Kaithal', 'Karnal', 'Kurukshetra', 'Mahendragarh', 'Nuh', 'Palwal',
      'Panchkula', 'Panipat', 'Rewari', 'Rohtak', 'Sirsa', 'Sonipat', 'Yamunanagar',
    ],
  },

  // ======================= EAST INDIA =======================
  BR: {
    stateCode: 'BR',
    nameEn: 'Bihar',
    nameNative: 'बिहार',
    regionGroup: 'east',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'ur', 'en'],
    firestoreCollection: 'news_hi',
    stateAliases: ['BR', 'Bihar', 'बिहार'],
    subDistrictLabel: 'Block',
    districts: [
      'Araria', 'Arwal', 'Aurangabad', 'Banka', 'Begusarai', 'Bhagalpur', 'Bhojpur', 'Buxar',
      'Darbhanga', 'East Champaran', 'Gaya', 'Gopalganj', 'Jamui', 'Jehanabad', 'Kaimur',
      'Katihar', 'Khagaria', 'Kishanganj', 'Lakhisarai', 'Madhepura', 'Madhubani', 'Munger',
      'Muzaffarpur', 'Nalanda', 'Nawada', 'Patna', 'Purnia', 'Rohtas', 'Saharsa', 'Samastipur',
      'Saran', 'Sheikhpura', 'Sheohar', 'Sitamarhi', 'Siwan', 'Supaul', 'Vaishali', 'West Champaran',
    ],
  },
  JH: {
    stateCode: 'JH',
    nameEn: 'Jharkhand',
    nameNative: 'झारखंड',
    regionGroup: 'east',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en'],
    firestoreCollection: 'news_hi',
    stateAliases: ['JH', 'Jharkhand', 'झारखंड', 'झारखण्ड'],
    subDistrictLabel: 'Block',
    districts: [
      'Bokaro', 'Chatra', 'Deoghar', 'Dhanbad', 'Dumka', 'East Singhbhum', 'Garhwa', 'Giridih',
      'Godda', 'Gumla', 'Hazaribagh', 'Jamtara', 'Khunti', 'Koderma', 'Latehar', 'Lohardaga',
      'Pakur', 'Palamu', 'Ramgarh', 'Ranchi', 'Sahibganj', 'Seraikela Kharsawan', 'Simdega',
      'West Singhbhum',
    ],
  },
  WB: {
    stateCode: 'WB',
    nameEn: 'West Bengal',
    nameNative: 'পশ্চিমবঙ্গ',
    regionGroup: 'east',
    primaryLanguage: 'bn',
    supportedLanguages: ['bn', 'hi', 'en'],
    firestoreCollection: 'news_bn',
    stateAliases: ['WB', 'West Bengal', 'Bengal', 'পশ্চিমবঙ্গ', 'पश्चिम बंगाल'],
    subDistrictLabel: 'Sub-Division',
    districts: [
      'Alipurduar', 'Bankura', 'Birbhum', 'Cooch Behar', 'Dakshin Dinajpur', 'Darjeeling',
      'Hooghly', 'Howrah', 'Jalpaiguri', 'Jhargram', 'Kalimpong', 'Kolkata', 'Malda',
      'Murshidabad', 'Nadia', 'North 24 Parganas', 'Paschim Bardhaman', 'Paschim Medinipur',
      'Purba Bardhaman', 'Purba Medinipur', 'Purulia', 'South 24 Parganas', 'Uttar Dinajpur',
    ],
  },
  OD: {
    stateCode: 'OD',
    nameEn: 'Odisha',
    nameNative: 'ଓଡ଼ିଶା',
    regionGroup: 'east',
    primaryLanguage: 'or',
    supportedLanguages: ['or', 'en'],
    firestoreCollection: 'news_or',
    stateAliases: ['OD', 'OR', 'Odisha', 'Orissa', 'ଓଡ଼ିଶା', 'ओडिशा'],
    subDistrictLabel: 'Tehsil',
    districts: [
      'Angul', 'Balangir', 'Balasore', 'Bargarh', 'Bhadrak', 'Boudh', 'Cuttack', 'Deogarh',
      'Dhenkanal', 'Gajapati', 'Ganjam', 'Jagatsinghpur', 'Jajpur', 'Jharsuguda', 'Kalahandi',
      'Kandhamal', 'Kendrapara', 'Kendujhar', 'Khordha', 'Koraput', 'Malkangiri', 'Mayurbhanj',
      'Nabarangpur', 'Nayagarh', 'Nuapada', 'Puri', 'Rayagada', 'Sambalpur', 'Subarnapur', 'Sundargarh',
    ],
  },

  // ======================= NORTH-EAST INDIA =======================
  AS: {
    stateCode: 'AS',
    nameEn: 'Assam',
    nameNative: 'অসম',
    regionGroup: 'northeast',
    primaryLanguage: 'as',
    supportedLanguages: ['as', 'bn', 'en'],
    firestoreCollection: 'news_as',
    stateAliases: ['AS', 'Assam', 'অসম', 'असम'],
    subDistrictLabel: 'Revenue Circle',
    districts: [
      'Bajali', 'Baksa', 'Barpeta', 'Biswanath', 'Bongaigaon', 'Cachar', 'Charaideo', 'Chirang',
      'Darrang', 'Dhemaji', 'Dhubri', 'Dibrugarh', 'Dima Hasao', 'Goalpara', 'Golaghat',
      'Hailakandi', 'Hojai', 'Jorhat', 'Kamrup', 'Kamrup Metropolitan', 'Karbi Anglong',
      'Karimganj', 'Kokrajhar', 'Lakhimpur', 'Majuli', 'Morigaon', 'Nagaon', 'Nalbari',
      'Sivasagar', 'Sonitpur', 'South Salmara-Mankachar', 'Tamulpur', 'Tinsukia', 'Udalguri',
      'West Karbi Anglong',
    ],
  },
  TR: {
    stateCode: 'TR',
    nameEn: 'Tripura',
    nameNative: 'ত্রিপুরা',
    regionGroup: 'northeast',
    primaryLanguage: 'bn',
    supportedLanguages: ['bn', 'en'],
    firestoreCollection: 'news_bn',
    stateAliases: ['TR', 'Tripura', 'ত্রিপুরা', 'त्रिपुरा'],
    subDistrictLabel: 'Sub-Division',
    districts: [
      'Dhalai', 'Gomati', 'Khowai', 'North Tripura', 'Sepahijala', 'South Tripura', 'Unakoti', 'West Tripura',
    ],
  },
  MN: {
    stateCode: 'MN',
    nameEn: 'Manipur',
    nameNative: 'Manipur',
    regionGroup: 'northeast',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi'],
    firestoreCollection: 'news_en',
    stateAliases: ['MN', 'Manipur', 'मणिपुर'],
    subDistrictLabel: 'Sub-Division',
    districts: [
      'Bishnupur', 'Chandel', 'Churachandpur', 'Imphal East', 'Imphal West', 'Jiribam', 'Kakching',
      'Kamjong', 'Kangpokpi', 'Noney', 'Pherzawl', 'Senapati', 'Tamenglong', 'Tengnoupal', 'Thoubal', 'Ukhrul',
    ],
  },
  AR: {
    stateCode: 'AR',
    nameEn: 'Arunachal Pradesh',
    nameNative: 'Arunachal Pradesh',
    regionGroup: 'northeast',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi'],
    firestoreCollection: 'news_en',
    stateAliases: ['AR', 'Arunachal Pradesh', 'Arunachal', 'अरुणाचल प्रदेश'],
    subDistrictLabel: 'Circle',
    districts: [
      'Anjaw', 'Changlang', 'Dibang Valley', 'East Kameng', 'East Siang', 'Itanagar Capital Complex',
      'Kamle', 'Kra Daadi', 'Kurung Kumey', 'Lepa Rada', 'Lohit', 'Longding', 'Lower Dibang Valley',
      'Lower Siang', 'Lower Subansiri', 'Namsai', 'Pakke Kessang', 'Papum Pare', 'Shi Yomi',
      'Siang', 'Tawang', 'Tirap', 'Upper Siang', 'Upper Subansiri', 'West Kameng', 'West Siang',
    ],
  },
  ML: {
    stateCode: 'ML',
    nameEn: 'Meghalaya',
    nameNative: 'Meghalaya',
    regionGroup: 'northeast',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi'],
    firestoreCollection: 'news_en',
    stateAliases: ['ML', 'Meghalaya', 'मेघालय'],
    subDistrictLabel: 'Sub-Division',
    districts: [
      'East Garo Hills', 'East Jaintia Hills', 'East Khasi Hills', 'Eastern West Khasi Hills',
      'North Garo Hills', 'Ri Bhoi', 'South Garo Hills', 'South West Garo Hills',
      'South West Khasi Hills', 'West Garo Hills', 'West Jaintia Hills', 'West Khasi Hills',
    ],
  },
  MZ: {
    stateCode: 'MZ',
    nameEn: 'Mizoram',
    nameNative: 'Mizoram',
    regionGroup: 'northeast',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi'],
    firestoreCollection: 'news_en',
    stateAliases: ['MZ', 'Mizoram', 'मिजोरम'],
    subDistrictLabel: 'Sub-Division',
    districts: [
      'Aizawl', 'Champhai', 'Hnahthial', 'Khawzawl', 'Kolasib', 'Lawngtlai', 'Lunglei',
      'Mamit', 'Saiha', 'Saitual', 'Serchhip',
    ],
  },
  NL: {
    stateCode: 'NL',
    nameEn: 'Nagaland',
    nameNative: 'Nagaland',
    regionGroup: 'northeast',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi'],
    firestoreCollection: 'news_en',
    stateAliases: ['NL', 'Nagaland', 'नागालैंड'],
    subDistrictLabel: 'Circle',
    districts: [
      'Chumoukedima', 'Dimapur', 'Kiphire', 'Kohima', 'Longleng', 'Mokokchung', 'Mon',
      'Niuland', 'Noklak', 'Peren', 'Phek', 'Shamator', 'Tseminyu', 'Tuensang', 'Wokha', 'Zunheboto',
    ],
  },
  SK: {
    stateCode: 'SK',
    nameEn: 'Sikkim',
    nameNative: 'Sikkim',
    regionGroup: 'northeast',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi'],
    firestoreCollection: 'news_en',
    stateAliases: ['SK', 'Sikkim', 'सिक्किम'],
    subDistrictLabel: 'Sub-Division',
    districts: ['Gangtok', 'Gyalshing', 'Mangan', 'Namchi', 'Pakyong', 'Soreng'],
  },

  // ======================= UNION TERRITORIES (8) =======================
  DL: {
    stateCode: 'DL',
    nameEn: 'Delhi',
    nameNative: 'दिल्ली',
    isUnionTerritory: true,
    regionGroup: 'ut',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'en', 'ur', 'pa'],
    firestoreCollection: 'news_hi',
    stateAliases: ['DL', 'Delhi', 'New Delhi', 'NCT Delhi', 'दिल्ली', 'नई दिल्ली'],
    subDistrictLabel: 'Sub-Division',
    districts: [
      'Central Delhi', 'East Delhi', 'New Delhi', 'North Delhi', 'North East Delhi',
      'North West Delhi', 'Shahdara', 'South Delhi', 'South East Delhi', 'South West Delhi', 'West Delhi',
    ],
  },
  JK: {
    stateCode: 'JK',
    nameEn: 'Jammu & Kashmir',
    nameNative: 'جموں و کشمیر',
    isUnionTerritory: true,
    regionGroup: 'ut',
    primaryLanguage: 'ur',
    supportedLanguages: ['ur', 'hi', 'en'],
    firestoreCollection: 'news_ur',
    stateAliases: ['JK', 'J&K', 'Jammu and Kashmir', 'Jammu & Kashmir', 'Kashmir', 'جموں و کشمیر', 'जम्मू और कश्मीर'],
    subDistrictLabel: 'Tehsil',
    districts: [
      'Anantnag', 'Bandipora', 'Baramulla', 'Budgam', 'Doda', 'Ganderbal', 'Jammu', 'Kathua',
      'Kishtwar', 'Kulgam', 'Kupwara', 'Poonch', 'Pulwama', 'Rajouri', 'Ramban', 'Reasi',
      'Samba', 'Shopian', 'Srinagar', 'Udhampur',
    ],
  },
  LA: {
    stateCode: 'LA',
    nameEn: 'Ladakh',
    nameNative: 'Ladakh',
    isUnionTerritory: true,
    regionGroup: 'ut',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi', 'ur'],
    firestoreCollection: 'news_en',
    stateAliases: ['LA', 'Ladakh', 'लद्दाख', 'لداخ'],
    subDistrictLabel: 'Tehsil',
    districts: ['Kargil', 'Leh'],
  },
  CH: {
    stateCode: 'CH',
    nameEn: 'Chandigarh',
    nameNative: 'चंडीगढ़',
    isUnionTerritory: true,
    regionGroup: 'ut',
    primaryLanguage: 'hi',
    supportedLanguages: ['hi', 'pa', 'en'],
    firestoreCollection: 'news_hi',
    stateAliases: ['CH', 'Chandigarh', 'चंडीगढ़', 'ਚੰਡੀਗੜ੍ਹ'],
    subDistrictLabel: 'Sub-Division',
    districts: ['Chandigarh'],
  },
  PY: {
    stateCode: 'PY',
    nameEn: 'Puducherry',
    nameNative: 'புதுச்சேரி',
    isUnionTerritory: true,
    regionGroup: 'ut',
    primaryLanguage: 'ta',
    supportedLanguages: ['ta', 'en'],
    firestoreCollection: 'news_ta',
    stateAliases: ['PY', 'Puducherry', 'Pondicherry', 'புதுச்சேரி', 'पुदुचेरी'],
    subDistrictLabel: 'Commune',
    districts: ['Karaikal', 'Mahe', 'Puducherry', 'Yanam'],
  },
  DN: {
    stateCode: 'DN',
    nameEn: 'Dadra & Nagar Haveli and Daman & Diu',
    nameNative: 'દાદરા અને નગર હવેલી અને દમણ અને દીવ',
    isUnionTerritory: true,
    regionGroup: 'ut',
    primaryLanguage: 'gu',
    supportedLanguages: ['gu', 'hi', 'en'],
    firestoreCollection: 'news_gu',
    stateAliases: ['DN', 'DD', 'DNHDD', 'Daman', 'Diu', 'Silvassa', 'Dadra and Nagar Haveli', 'Daman and Diu'],
    subDistrictLabel: 'Taluka',
    districts: ['Dadra and Nagar Haveli', 'Daman', 'Diu'],
  },
  AN: {
    stateCode: 'AN',
    nameEn: 'Andaman & Nicobar Islands',
    nameNative: 'Andaman & Nicobar',
    isUnionTerritory: true,
    regionGroup: 'ut',
    primaryLanguage: 'en',
    supportedLanguages: ['en', 'hi', 'bn', 'ta'],
    firestoreCollection: 'news_en',
    stateAliases: ['AN', 'Andaman', 'Andaman and Nicobar', 'Andaman & Nicobar Islands', 'अंडमान और निकोबार'],
    subDistrictLabel: 'Tehsil',
    districts: ['Nicobar', 'North and Middle Andaman', 'South Andaman'],
  },
  LD: {
    stateCode: 'LD',
    nameEn: 'Lakshadweep',
    nameNative: 'ലക്ഷദ്വീപ്',
    isUnionTerritory: true,
    regionGroup: 'ut',
    primaryLanguage: 'ml',
    supportedLanguages: ['ml', 'en'],
    firestoreCollection: 'news_ml',
    stateAliases: ['LD', 'Lakshadweep', 'ലക്ഷദ്വീപ്', 'लक्षद्वीप'],
    subDistrictLabel: 'Island',
    districts: ['Lakshadweep'],
  },
};

// Build state-aware district index & explicit ambiguous district set to prevent cross-state misrouting
// (e.g. Hamirpur in UP vs HP; Bilaspur in HP vs CG; Balrampur in UP vs CG; Pratapgarh in UP vs RJ; Bijapur in CG vs KA)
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

const DISTRICT_TO_STATES = new Map<string, Set<StateCode>>();
const addDistrictStateToken = (token: string, code: StateCode) => {
  const low = token.trim().toLowerCase();
  if (!low) return;
  if (!DISTRICT_TO_STATES.has(low)) DISTRICT_TO_STATES.set(low, new Set<StateCode>());
  DISTRICT_TO_STATES.get(low)!.add(code);
};
for (const code of ALL_STATE_CODES) {
  for (const distName of EDITIONS[code].districts) {
    addDistrictStateToken(distName, code);
  }
}
for (const tok of AP_DISTRICT_ALIASES_FOR_INDEX) addDistrictStateToken(tok, 'AP');
for (const tok of TS_DISTRICT_ALIASES_FOR_INDEX) addDistrictStateToken(tok, 'TS');

export const AMBIGUOUS_DISTRICTS: ReadonlySet<string> = new Set([
  'hamirpur', 'bilaspur', 'balrampur', 'pratapgarh', 'bijapur', 'aurangabad', 'lakhimpur', 'raigarh',
  ...Array.from(DISTRICT_TO_STATES.entries())
    .filter(([, states]) => states.size > 1)
    .map(([name]) => name),
]);

export const EXPANSION_DISTRICT_ALIASES: Record<string, string> = {
  // UP
  'लखनऊ': 'Lucknow', 'वाराणसी': 'Varanasi', 'काशी': 'Varanasi', 'बनारस': 'Varanasi',
  'प्रयागराज': 'Prayagraj', 'इलाहाबाद': 'Prayagraj', 'allahabad': 'Prayagraj',
  'अयोध्या': 'Ayodhya', 'फैजाबाद': 'Ayodhya', 'faizabad': 'Ayodhya',
  'आगरा': 'Agra', 'कानपुर': 'Kanpur Nagar', 'kanpur': 'Kanpur Nagar',
  'नोएडा': 'Gautam Buddha Nagar', 'noida': 'Gautam Buddha Nagar', 'greater noida': 'Gautam Buddha Nagar',
  'गाजियाबाद': 'Ghaziabad', 'मेरठ': 'Meerut', 'गोरखपुर': 'Gorakhpur', 'मथुरा': 'Mathura',
  'बरेली': 'Bareilly', 'अलीगढ़': 'Aligarh', 'झांसी': 'Jhansi', 'मुरादाबाद': 'Moradabad',
  'सहारनपुर': 'Saharanpur', 'आजमगढ़': 'Azamgarh', 'मिर्जापुर': 'Mirzapur',
  // Punjab
  'ਅੰਮ੍ਰਿਤਸਰ': 'Amritsar', 'अमृतसर': 'Amritsar',
  'ਲੁਧਿਆਣਾ': 'Ludhiana', 'लुधियाना': 'Ludhiana',
  'ਜਲੰਧਰ': 'Jalandhar', 'जालंधर': 'Jalandhar',
  'ਪਟਿਆਲਾ': 'Patiala', 'पटियाला': 'Patiala',
  'ਬਠਿੰਡਾ': 'Bathinda', 'बठिंडा': 'Bathinda',
  'ਮੋਹਾਲੀ': 'Sahibzada Ajit Singh Nagar', 'mohali': 'Sahibzada Ajit Singh Nagar', 'sas nagar': 'Sahibzada Ajit Singh Nagar', 'sas nagar (mohali)': 'Sahibzada Ajit Singh Nagar',
  'ਨਵਾਂਸ਼ਹਿਰ': 'Shahid Bhagat Singh Nagar', 'nawanshahr': 'Shahid Bhagat Singh Nagar', 'sbs nagar': 'Shahid Bhagat Singh Nagar', 'sbs nagar (nawanshahr)': 'Shahid Bhagat Singh Nagar',
  'ਰੋਪੜ': 'Rupnagar', 'ropar': 'Rupnagar',
  'ਮੁਕਤਸਰ': 'Sri Muktsar Sahib', 'muktsar': 'Sri Muktsar Sahib',
  // Uttarakhand
  'देहरादून': 'Dehradun', 'हरिद्वार': 'Haridwar', 'नैनीताल': 'Nainital', 'हल्द्वानी': 'Nainital', 'haldwani': 'Nainital',
  'अल्मोड़ा': 'Almora', 'पौड़ी': 'Pauri Garhwal', 'टिहरी': 'Tehri Garhwal', 'रुद्रपुर': 'Udham Singh Nagar', 'rudrapur': 'Udham Singh Nagar',
  'ऋषिकेश': 'Dehradun', 'rishikesh': 'Dehradun', 'रूड़की': 'Haridwar', 'roorkee': 'Haridwar',
  // Goa
  'panaji': 'North Goa', 'panjim': 'North Goa', 'mapusa': 'North Goa', 'ponda': 'North Goa',
  'margao': 'South Goa', 'madgaon': 'South Goa', 'vasco': 'South Goa', 'vasco da gama': 'South Goa',
  // Manipur
  'imphal': 'Imphal West', 'lamphel': 'Imphal West', 'porompat': 'Imphal East', 'moirang': 'Bishnupur',
  // Himachal Pradesh
  'शिमला': 'Shimla', 'कांगड़ा': 'Kangra', 'धर्मशाला': 'Kangra', 'dharamshala': 'Kangra',
  'मंडी': 'Mandi', 'कुल्लू': 'Kullu', 'मनाली': 'Kullu', 'manali': 'Kullu',
  'सोलन': 'Solan', 'चंबा': 'Chamba', 'ऊना': 'Una', 'hamirpur (hp)': 'Hamirpur', 'hamirpur hp': 'Hamirpur',
  // Gujarat
  'અમદાવાદ': 'Ahmedabad', 'अहमदाबाद': 'Ahmedabad', 'સુરત': 'Surat', 'सूरत': 'Surat',
  'વડોદરા': 'Vadodara', 'वडोदरा': 'Vadodara', 'baroda': 'Vadodara',
  'રાજકોટ': 'Rajkot', 'राजकोट': 'Rajkot', 'ગાંધીનગર': 'Gandhinagar', 'गांधीनगर': 'Gandhinagar',
  'ભાવનગર': 'Bhavnagar', 'જામનગર': 'Jamnagar', 'જૂનાગઢ': 'Junagadh',
  'કચ્છ': 'Kutch', 'bhuj': 'Kutch', 'ભુજ': 'Kutch', 'kachchh': 'Kutch',
  'આણંદ': 'Anand', 'મહેસાણા': 'Mehsana', 'ભરૂચ': 'Bharuch', 'નવસારી': 'Navsari', 'વલસાડ': 'Valsad', 'vapi': 'Valsad',
  'દ્વારકા': 'Devbhoomi Dwarka', 'dwarka': 'Devbhoomi Dwarka', 'devbhumi dwarka': 'Devbhoomi Dwarka', 'સોમનાથ': 'Gir Somnath', 'veraval': 'Gir Somnath',
  'પાલનપુર': 'Banaskantha', 'palanpur': 'Banaskantha', 'હિંમતનગર': 'Sabarkantha', 'ગોધરા': 'Panchmahal', 'godhra': 'Panchmahal',
  // Tamil Nadu
  'சென்னை': 'Chennai', 'चेन्नई': 'Chennai', 'madras': 'Chennai', 'கோயம்புத்தூர்': 'Coimbatore', 'கோவை': 'Coimbatore', 'kovai': 'Coimbatore',
  'மதுரை': 'Madurai', 'திருச்சி': 'Tiruchirappalli', 'trichy': 'Tiruchirappalli', 'சேலம்': 'Salem',
  'திருநெல்வேலி': 'Tirunelveli', 'ஈரோடு': 'Erode', 'வேலூர்': 'Vellore', 'தஞ்சாவூர்': 'Thanjavur',
  'தூத்துக்குடி': 'Thoothukudi', 'tuticorin': 'Thoothukudi', 'திருப்பூர்': 'Tiruppur', 'கன்னியாகுமரி': 'Kanniyakumari', 'kanyakumari': 'Kanniyakumari',
  'காஞ்சிபுரம்': 'Kancheepuram', 'kanchipuram': 'Kancheepuram', 'ooty': 'Nilgiris', 'udhagamandalam': 'Nilgiris',
  // Karnataka
  'ಬೆಂಗಳೂರು': 'Bengaluru Urban', 'बेंगलुरु': 'Bengaluru Urban', 'बंगलौर': 'Bengaluru Urban', 'bangalore': 'Bengaluru Urban', 'bengaluru': 'Bengaluru Urban',
  'ಮೈಸೂರು': 'Mysuru', 'mysore': 'Mysuru', 'ಮಂಗಳೂರು': 'Dakshina Kannada', 'mangalore': 'Dakshina Kannada', 'mangaluru': 'Dakshina Kannada',
  'ಹುಬ್ಬಳ್ಳಿ': 'Dharwad', 'hubli': 'Dharwad', 'hubballi': 'Dharwad', 'ಬೆಳಗಾವಿ': 'Belagavi', 'belgaum': 'Belagavi',
  'ಕಲಬುರಗಿ': 'Kalaburagi', 'gulbarga': 'Kalaburagi', 'ಬಳ್ಳಾರಿ': 'Ballari', 'bellary': 'Ballari',
  'ಶಿವಮೊಗ್ಗ': 'Shivamogga', 'shimoga': 'Shivamogga', 'ತುಮಕೂರು': 'Tumakuru', 'tumkur': 'Tumakuru',
  'ಉಡುಪಿ': 'Udupi', 'ವಿಜಯಪುರ': 'Vijayapura', 'ದಾವಣಗೆರೆ': 'Davanagere',
  // Kerala
  'തിരുവനന്തപുരം': 'Thiruvananthapuram', 'trivandrum': 'Thiruvananthapuram',
  'കൊച്ചി': 'Ernakulam', 'kochi': 'Ernakulam', 'cochin': 'Ernakulam', 'എറണാകുളം': 'Ernakulam',
  'കോഴിക്കോട്': 'Kozhikode', 'calicut': 'Kozhikode', 'തൃശ്ശൂർ': 'Thrissur', 'trichur': 'Thrissur',
  'കൊല്ലം': 'Kollam', 'quilon': 'Kollam', 'ആലപ്പുഴ': 'Alappuzha', 'alleppey': 'Alappuzha',
  'കണ്ണൂർ': 'Kannur', 'കോട്ടയം': 'Kottayam', 'മലപ്പുറം': 'Malappuram', 'പാലക്കാട്': 'Palakkad', 'വയനാട്': 'Wayanad',
  // Maharashtra
  'मुंबई': 'Mumbai City', 'mumbai': 'Mumbai City', 'bombay': 'Mumbai City', 'पुणे': 'Pune', 'poona': 'Pune',
  'नागपूर': 'Nagpur', 'ठाणे': 'Thane', 'नाशिक': 'Nashik', 'छत्रपती संभाजीनगर': 'Chhatrapati Sambhajinagar',
  'sambhajinagar': 'Chhatrapati Sambhajinagar', 'सोलापूर': 'Solapur', 'कोल्हापूर': 'Kolhapur', 'अमरावती': 'Amravati',
  'नांदेड': 'Nanded', 'जळगाव': 'Jalgaon', 'सातारा': 'Satara', 'सांगली': 'Sangli', 'लातूर': 'Latur',
  'अहमदनगर': 'Ahmednagar', 'ahilyanagar': 'Ahmednagar', 'osmanabad': 'Dharashiv', 'धाराशिव': 'Dharashiv',
  'नवी मुंबई': 'Thane', 'navi mumbai': 'Thane', 'pimpri chinchwad': 'Pune',
  // Rajasthan
  'जयपुर': 'Jaipur', 'जोधपुर': 'Jodhpur', 'उदयपुर': 'Udaipur', 'कोटा': 'Kota', 'अजमेर': 'Ajmer',
  'बीकानेर': 'Bikaner', 'अलवर': 'Alwar', 'भरतपुर': 'Bharatpur', 'भीलवाड़ा': 'Bhilwara', 'सीकर': 'Sikar', 'जैसलमेर': 'Jaisalmer',
  // Madhya Pradesh
  'भोपाल': 'Bhopal', 'इंदौर': 'Indore', 'ग्वालियर': 'Gwalior', 'जबलपुर': 'Jabalpur', 'उज्जैन': 'Ujjain',
  'सागर': 'Sagar', 'रीवा': 'Rewa', 'सतना': 'Satna', 'रतलाम': 'Ratlam', 'देवास': 'Dewas', 'hoshangabad': 'Narmadapuram',
  // Chhattisgarh
  'रायपुर': 'Raipur', 'दुर्ग': 'Durg', 'bhilai': 'Durg', 'भिलाई': 'Durg', 'कोरबा': 'Korba', 'जगदलपुर': 'Bastar', 'jagdalpur': 'Bastar',
  // Haryana
  'गुरुग्राम': 'Gurugram', 'gurgaon': 'Gurugram', 'गुड़गांव': 'Gurugram', 'फरीदाबाद': 'Faridabad',
  'पानीपत': 'Panipat', 'अंबाला': 'Ambala', 'हिसार': 'Hisar', 'रोहतक': 'Rohtak', 'करनाल': 'Karnal', 'सोनीपत': 'Sonipat', 'पंचकूला': 'Panchkula',
  // Bihar
  'पटना': 'Patna', 'गया': 'Gaya', 'भागलपुर': 'Bhagalpur', 'मुजफ्फरपुर': 'Muzaffarpur', 'दरभंगा': 'Darbhanga',
  'पूर्णिया': 'Purnia', 'आरा': 'Bhojpur', 'arrah': 'Bhojpur', 'बेगूसराय': 'Begusarai', 'नालंदा': 'Nalanda',
  // Jharkhand
  'रांची': 'Ranchi', 'जमशेदपुर': 'East Singhbhum', 'jamshedpur': 'East Singhbhum', 'धनबाद': 'Dhanbad',
  'बोकारो': 'Bokaro', 'देवघर': 'Deoghar', 'हजारीबाग': 'Hazaribagh', 'दुमका': 'Dumka',
  // West Bengal
  'কলকাতা': 'Kolkata', 'calcutta': 'Kolkata', 'হাওড়া': 'Howrah', 'দার্জিলিং': 'Darjeeling',
  'siliguri': 'Darjeeling', 'শিলিগুড়ি': 'Darjeeling', 'আসানসোল': 'Paschim Bardhaman', 'asansol': 'Paschim Bardhaman',
  'durgapur': 'Paschim Bardhaman', 'দুর্গাপুর': 'Paschim Bardhaman', 'হুগলি': 'Hooghly', 'মুর্শিদাবাদ': 'Murshidabad', 'মালদা': 'Malda',
  // Odisha
  'ଭୁବନେଶ୍ୱର': 'Khordha', 'bhubaneswar': 'Khordha', 'କଟକ': 'Cuttack', 'ପୁରୀ': 'Puri',
  'ସମ୍ବଲପୁର': 'Sambalpur', 'rourkela': 'Sundargarh', 'ରାଉରକେଲା': 'Sundargarh', 'berhampur': 'Ganjam', 'ବ୍ରହ୍ମପୁର': 'Ganjam', 'ବାଲେଶ୍ୱର': 'Balasore',
  // Assam
  'গুৱাহাটী': 'Kamrup Metropolitan', 'guwahati': 'Kamrup Metropolitan', 'ডিব্ৰুগড়': 'Dibrugarh',
  'শিলচৰ': 'Cachar', 'silchar': 'Cachar', 'যোৰহাট': 'Jorhat', 'নগাঁও': 'Nagaon', 'তেজপুৰ': 'Sonitpur', 'tezpur': 'Sonitpur',
  // Tripura & NE Capitals
  'আগরতলা': 'West Tripura', 'agartala': 'West Tripura', 'shillong': 'East Khasi Hills',
  'itanagar': 'Itanagar Capital Complex', 'kohima': 'Kohima', 'dimapur': 'Dimapur', 'aizawl': 'Aizawl', 'gangtok': 'Gangtok',
  // UTs
  'سری نگر': 'Srinagar', 'श्रीनगर': 'Srinagar', 'جموں': 'Jammu', 'जम्मू': 'Jammu',
  'اننت ناگ': 'Anantnag', 'بارہمولہ': 'Baramulla', 'پلوامہ': 'Pulwama',
  'leh': 'Leh', 'kargil': 'Kargil', 'port blair': 'South Andaman', 'sri vijaya puram': 'South Andaman',
  'kavaratti': 'Lakshadweep', 'silvassa': 'Dadra and Nagar Haveli', 'pondicherry': 'Puducherry', 'புதுச்சேரி': 'Puducherry',
  'नई दिल्ली': 'New Delhi', 'द्वारका दिल्ली': 'South West Delhi',
};

export interface ExpansionSubDistrictEntry {
  stateCode: StateCode;
  district: string;
  subDistrict: string;
  constituency?: string;
  keywords: string[];
}

export const EXPANSION_SUBDISTRICT_LOOKUP: ExpansionSubDistrictEntry[] = [
  // UP
  { stateCode: 'UP', district: 'Lucknow', subDistrict: 'Lucknow Sadar', constituency: 'Lucknow Central', keywords: ['lucknow sadar', 'लखनऊ सदर', 'hazratganj', 'gomti nagar'] },
  { stateCode: 'UP', district: 'Lucknow', subDistrict: 'Bakshi Ka Talab', constituency: 'Bakshi Ka Talab', keywords: ['bakshi ka talab', 'bkt', 'बख्शी का तालाब'] },
  { stateCode: 'UP', district: 'Lucknow', subDistrict: 'Mohanlalganj', constituency: 'Mohanlalganj', keywords: ['mohanlalganj', 'मोहनलालगंज'] },
  { stateCode: 'UP', district: 'Lucknow', subDistrict: 'Malihabad', constituency: 'Malihabad', keywords: ['malihabad', 'मलिहाबाद'] },
  { stateCode: 'UP', district: 'Lucknow', subDistrict: 'Sarojini Nagar', constituency: 'Sarojini Nagar', keywords: ['sarojini nagar', 'सरोजिनी नगर'] },
  { stateCode: 'UP', district: 'Varanasi', subDistrict: 'Varanasi Sadar', constituency: 'Varanasi Cantt', keywords: ['varanasi sadar', 'वाराणसी सदर', 'kashi'] },
  { stateCode: 'UP', district: 'Varanasi', subDistrict: 'Pindra', constituency: 'Pindra', keywords: ['pindra', 'पिंडरा'] },
  { stateCode: 'UP', district: 'Varanasi', subDistrict: 'Raja Talab', constituency: 'Rohaniya', keywords: ['raja talab', 'rajatalab', 'राजातालाब'] },
  { stateCode: 'UP', district: 'Gautam Buddha Nagar', subDistrict: 'Dadri', constituency: 'Dadri', keywords: ['dadri', 'दादरी', 'noida', 'नोएडा'] },
  { stateCode: 'UP', district: 'Gautam Buddha Nagar', subDistrict: 'Jewar', constituency: 'Jewar', keywords: ['jewar', 'जेवर'] },
  { stateCode: 'UP', district: 'Prayagraj', subDistrict: 'Phulpur', constituency: 'Phulpur', keywords: ['phulpur', 'फूलपुर'] },
  { stateCode: 'UP', district: 'Prayagraj', subDistrict: 'Soraon', constituency: 'Soraon', keywords: ['soraon', 'सोरांव'] },
  { stateCode: 'UP', district: 'Ayodhya', subDistrict: 'Sohawal', constituency: 'Ayodhya', keywords: ['sohawal', 'सोहावल', 'ayodhya', 'अयोध्या'] },
  { stateCode: 'UP', district: 'Ayodhya', subDistrict: 'Bikapur', constituency: 'Bikapur', keywords: ['bikapur', 'बीकापुर'] },
  { stateCode: 'UP', district: 'Gorakhpur', subDistrict: 'Campierganj', constituency: 'Campierganj', keywords: ['campierganj', 'कैंपियरगंज'] },
  { stateCode: 'UP', district: 'Gorakhpur', subDistrict: 'Chauri Chaura', constituency: 'Chauri Chaura', keywords: ['chauri chaura', 'चौरी चौरा'] },
  // Punjab
  { stateCode: 'PB', district: 'Amritsar', subDistrict: 'Amritsar I', constituency: 'Amritsar North', keywords: ['amritsar i', 'amritsar 1', 'ਅੰਮ੍ਰਿਤਸਰ 1'] },
  { stateCode: 'PB', district: 'Amritsar', subDistrict: 'Ajnala', constituency: 'Ajnala', keywords: ['ajnala', 'ਅਜਨਾਲਾ'] },
  { stateCode: 'PB', district: 'Amritsar', subDistrict: 'Baba Bakala', constituency: 'Baba Bakala', keywords: ['baba bakala', 'ਬਾਬਾ ਬਕਾਲਾ'] },
  { stateCode: 'PB', district: 'Ludhiana', subDistrict: 'Ludhiana East', constituency: 'Ludhiana East', keywords: ['ludhiana east', 'ਲੁਧਿਆਣਾ ਪੂਰਬੀ'] },
  { stateCode: 'PB', district: 'Ludhiana', subDistrict: 'Khanna', constituency: 'Khanna', keywords: ['khanna', 'ਖੰਨਾ'] },
  { stateCode: 'PB', district: 'Ludhiana', subDistrict: 'Jagraon', constituency: 'Jagraon', keywords: ['jagraon', 'ਜਗਰਾਉਂ'] },
  { stateCode: 'PB', district: 'Jalandhar', subDistrict: 'Phillaur', constituency: 'Phillaur', keywords: ['phillaur', 'ਫਿਲੌਰ'] },
  { stateCode: 'PB', district: 'Jalandhar', subDistrict: 'Nakodar', constituency: 'Nakodar', keywords: ['nakodar', 'ਨਕੋਦਰ'] },
  { stateCode: 'PB', district: 'Patiala', subDistrict: 'Rajpura', constituency: 'Rajpura', keywords: ['rajpura', 'ਰਾਜਪੁਰਾ'] },
  { stateCode: 'PB', district: 'Patiala', subDistrict: 'Nabha', constituency: 'Nabha', keywords: ['nabha', 'ਨਾਭਾ'] },
  { stateCode: 'PB', district: 'Sahibzada Ajit Singh Nagar', subDistrict: 'Mohali', constituency: 'SAS Nagar', keywords: ['mohali', 'sas nagar', 'ਮੋਹਾਲੀ'] },
  { stateCode: 'PB', district: 'Sahibzada Ajit Singh Nagar', subDistrict: 'Kharar', constituency: 'Kharar', keywords: ['kharar', 'ਖਰੜ'] },
  { stateCode: 'PB', district: 'Sahibzada Ajit Singh Nagar', subDistrict: 'Dera Bassi', constituency: 'Dera Bassi', keywords: ['dera bassi', 'derabassi', 'ਡੇਰਾ ਬੱਸੀ'] },
  // Uttarakhand
  { stateCode: 'UK', district: 'Dehradun', subDistrict: 'Rishikesh', constituency: 'Rishikesh', keywords: ['rishikesh', 'ऋषिकेश'] },
  { stateCode: 'UK', district: 'Dehradun', subDistrict: 'Vikasnagar', constituency: 'Vikasnagar', keywords: ['vikasnagar', 'विकासनगर'] },
  { stateCode: 'UK', district: 'Dehradun', subDistrict: 'Doiwala', constituency: 'Doiwala', keywords: ['doiwala', 'डोईवाला'] },
  { stateCode: 'UK', district: 'Haridwar', subDistrict: 'Roorkee', constituency: 'Roorkee', keywords: ['roorkee', 'रुड़की'] },
  { stateCode: 'UK', district: 'Haridwar', subDistrict: 'Laksar', constituency: 'Laksar', keywords: ['laksar', 'लक्सर'] },
  { stateCode: 'UK', district: 'Nainital', subDistrict: 'Haldwani', constituency: 'Haldwani', keywords: ['haldwani', 'हल्द्वानी'] },
  { stateCode: 'UK', district: 'Nainital', subDistrict: 'Ramnagar', constituency: 'Ramnagar', keywords: ['ramnagar', 'रामनगर'] },
  // Goa
  { stateCode: 'GA', district: 'North Goa', subDistrict: 'Tiswadi', constituency: 'Panaji', keywords: ['tiswadi', 'panaji', 'panjim', 'old goa'] },
  { stateCode: 'GA', district: 'North Goa', subDistrict: 'Bardez', constituency: 'Mapusa', keywords: ['bardez', 'mapusa', 'calangute', 'porvorim'] },
  { stateCode: 'GA', district: 'North Goa', subDistrict: 'Pernem', constituency: 'Pernem', keywords: ['pernem', 'mandrem'] },
  { stateCode: 'GA', district: 'North Goa', subDistrict: 'Bicholim', constituency: 'Bicholim', keywords: ['bicholim', 'mayem'] },
  { stateCode: 'GA', district: 'North Goa', subDistrict: 'Sattari', constituency: 'Valpoi', keywords: ['sattari', 'valpoi'] },
  { stateCode: 'GA', district: 'North Goa', subDistrict: 'Ponda', constituency: 'Ponda', keywords: ['ponda', 'marcaim', 'priol'] },
  { stateCode: 'GA', district: 'South Goa', subDistrict: 'Salcete', constituency: 'Margao', keywords: ['salcete', 'margao', 'madgaon', 'fatorda'] },
  { stateCode: 'GA', district: 'South Goa', subDistrict: 'Mormugao', constituency: 'Vasco Da Gama', keywords: ['mormugao', 'vasco', 'dabolim'] },
  { stateCode: 'GA', district: 'South Goa', subDistrict: 'Quepem', constituency: 'Quepem', keywords: ['quepem', 'curchorem'] },
  { stateCode: 'GA', district: 'South Goa', subDistrict: 'Sanguem', constituency: 'Sanguem', keywords: ['sanguem'] },
  { stateCode: 'GA', district: 'South Goa', subDistrict: 'Canacona', constituency: 'Canacona', keywords: ['canacona'] },
  { stateCode: 'GA', district: 'South Goa', subDistrict: 'Dharbandora', constituency: 'Sanvordem', keywords: ['dharbandora', 'sanvordem'] },
  // Manipur
  { stateCode: 'MN', district: 'Imphal West', subDistrict: 'Lamphelpat', constituency: 'Thangmeiband', keywords: ['lamphelpat', 'lamphel', 'imphal west'] },
  { stateCode: 'MN', district: 'Imphal West', subDistrict: 'Wangoi', constituency: 'Wangoi', keywords: ['wangoi', 'mayang imphal'] },
  { stateCode: 'MN', district: 'Imphal East', subDistrict: 'Porompat', constituency: 'Wangkhei', keywords: ['porompat', 'imphal east'] },
  { stateCode: 'MN', district: 'Bishnupur', subDistrict: 'Moirang', constituency: 'Moirang', keywords: ['moirang', 'loktak'] },
  { stateCode: 'MN', district: 'Thoubal', subDistrict: 'Lilong', constituency: 'Lilong', keywords: ['lilong', 'thoubal'] },
  // Himachal Pradesh
  { stateCode: 'HP', district: 'Shimla', subDistrict: 'Shimla Urban', constituency: 'Shimla', keywords: ['shimla urban', 'शिमला शहर', 'shimla'] },
  { stateCode: 'HP', district: 'Shimla', subDistrict: 'Theog', constituency: 'Theog', keywords: ['theog', 'ठियोग'] },
  { stateCode: 'HP', district: 'Shimla', subDistrict: 'Rampur', constituency: 'Rampur', keywords: ['rampur bushahr', 'रामपुर'] },
  { stateCode: 'HP', district: 'Kangra', subDistrict: 'Dharamshala', constituency: 'Dharamshala', keywords: ['dharamshala', 'धर्मशाला'] },
  { stateCode: 'HP', district: 'Kangra', subDistrict: 'Palampur', constituency: 'Palampur', keywords: ['palampur', 'पालमपुर'] },
  { stateCode: 'HP', district: 'Kullu', subDistrict: 'Manali', constituency: 'Manali', keywords: ['manali', 'मनाली'] },
  { stateCode: 'HP', district: 'Mandi', subDistrict: 'Sundernagar', constituency: 'Sundernagar', keywords: ['sundernagar', 'सुंदरनगर'] },
  { stateCode: 'HP', district: 'Solan', subDistrict: 'Nalagarh', constituency: 'Nalagarh', keywords: ['nalagarh', 'नालागढ़', 'baddi'] },
  // Gujarat
  { stateCode: 'GJ', district: 'Ahmedabad', subDistrict: 'Ahmedabad City', constituency: 'Ellisbridge', keywords: ['ahmedabad city', 'અમદાવાદ શહેર', 'maninagar', 'ghatlodia'] },
  { stateCode: 'GJ', district: 'Ahmedabad', subDistrict: 'Daskroi', constituency: 'Daskroi', keywords: ['daskroi', 'દસક્રોઈ'] },
  { stateCode: 'GJ', district: 'Ahmedabad', subDistrict: 'Sanand', constituency: 'Sanand', keywords: ['sanand', 'સાણંદ'] },
  { stateCode: 'GJ', district: 'Ahmedabad', subDistrict: 'Dholka', constituency: 'Dholka', keywords: ['dholka', 'ધોળકા'] },
  { stateCode: 'GJ', district: 'Surat', subDistrict: 'Surat City', constituency: 'Majura', keywords: ['surat city', 'સુરત શહેર', 'katargam', 'varachha'] },
  { stateCode: 'GJ', district: 'Surat', subDistrict: 'Chorasi', constituency: 'Choryasi', keywords: ['chorasi', 'choryasi', 'ચોર્યાસી'] },
  { stateCode: 'GJ', district: 'Surat', subDistrict: 'Bardoli', constituency: 'Bardoli', keywords: ['bardoli', 'બારડોલી'] },
  { stateCode: 'GJ', district: 'Surat', subDistrict: 'Kamrej', constituency: 'Kamrej', keywords: ['kamrej', 'કામરેજ'] },
  { stateCode: 'GJ', district: 'Vadodara', subDistrict: 'Savli', constituency: 'Savli', keywords: ['savli', 'સાવલી'] },
  { stateCode: 'GJ', district: 'Vadodara', subDistrict: 'Padra', constituency: 'Padra', keywords: ['padra', 'પાદરા'] },
  { stateCode: 'GJ', district: 'Rajkot', subDistrict: 'Gondal', constituency: 'Gondal', keywords: ['gondal', 'ગોંડલ'] },
  { stateCode: 'GJ', district: 'Rajkot', subDistrict: 'Jetpur', constituency: 'Jetpur', keywords: ['jetpur', 'જેતપુર'] },
  { stateCode: 'GJ', district: 'Kutch', subDistrict: 'Bhuj', constituency: 'Bhuj', keywords: ['bhuj', 'ભુજ'] },
  { stateCode: 'GJ', district: 'Kutch', subDistrict: 'Gandhidham', constituency: 'Gandhidham', keywords: ['gandhidham', 'ગાંધીધામ'] },
  { stateCode: 'GJ', district: 'Kutch', subDistrict: 'Anjar', constituency: 'Anjar', keywords: ['anjar', 'અંજાર'] },
  { stateCode: 'GJ', district: 'Valsad', subDistrict: 'Vapi', constituency: 'Pardi', keywords: ['vapi', 'વાપી'] },
  // Pan-India Key Metro/Capital Sub-Districts
  { stateCode: 'TN', district: 'Chennai', subDistrict: 'Mylapore', constituency: 'Mylapore', keywords: ['mylapore', 'மயிலாப்பூர்'] },
  { stateCode: 'TN', district: 'Chennai', subDistrict: 'Egmore', constituency: 'Egmore', keywords: ['egmore', 'எழும்பூர்'] },
  { stateCode: 'TN', district: 'Coimbatore', subDistrict: 'Coimbatore North', constituency: 'Coimbatore North', keywords: ['coimbatore north', 'கோவை வடக்கு'] },
  { stateCode: 'TN', district: 'Madurai', subDistrict: 'Madurai South', constituency: 'Madurai South', keywords: ['madurai south', 'மதுரை தெற்கு'] },
  { stateCode: 'KA', district: 'Bengaluru Urban', subDistrict: 'Bengaluru North', constituency: 'Hebbal', keywords: ['bengaluru north', 'yelahanka', 'ಬೆಂಗಳೂರು ಉತ್ತರ'] },
  { stateCode: 'KA', district: 'Bengaluru Urban', subDistrict: 'Bengaluru South', constituency: 'Jayanagar', keywords: ['bengaluru south', 'jayanagar', 'ಬೆಂಗಳೂರು ದಕ್ಷಿಣ'] },
  { stateCode: 'KA', district: 'Mysuru', subDistrict: 'Mysuru', constituency: 'Chamaraja', keywords: ['mysuru', 'ಮೈಸೂರು'] },
  { stateCode: 'KL', district: 'Ernakulam', subDistrict: 'Kanayannur', constituency: 'Ernakulam', keywords: ['kanayannur', 'kochi', 'കൊച്ചി'] },
  { stateCode: 'KL', district: 'Thiruvananthapuram', subDistrict: 'Thiruvananthapuram', constituency: 'Thiruvananthapuram', keywords: ['thiruvananthapuram', 'തിരുവനന്തപുരം'] },
  { stateCode: 'MH', district: 'Mumbai City', subDistrict: 'Mumbai City', constituency: 'Colaba', keywords: ['colaba', 'dadar', 'वरळी', 'दादर'] },
  { stateCode: 'MH', district: 'Mumbai Suburban', subDistrict: 'Andheri', constituency: 'Andheri East', keywords: ['andheri', 'bandra', 'अंधेरी', 'वांद्रे'] },
  { stateCode: 'MH', district: 'Pune', subDistrict: 'Pune City', constituency: 'Kasba Peth', keywords: ['pune city', 'haveli', 'पुणे शहर'] },
  { stateCode: 'MH', district: 'Nagpur', subDistrict: 'Nagpur Urban', constituency: 'Nagpur South West', keywords: ['nagpur urban', 'नागपूर शहर'] },
  { stateCode: 'WB', district: 'Kolkata', subDistrict: 'Kolkata', constituency: 'Bhabanipur', keywords: ['bhabanipur', 'salt lake', 'কলকাতা'] },
  { stateCode: 'OD', district: 'Khordha', subDistrict: 'Bhubaneswar', constituency: 'Bhubaneswar Central', keywords: ['bhubaneswar', 'ଭୁବନେଶ୍ୱର'] },
  { stateCode: 'AS', district: 'Kamrup Metropolitan', subDistrict: 'Dispur', constituency: 'Dispur', keywords: ['dispur', 'guwahati', 'দিছপুৰ', 'গুৱাহাটী'] },
  { stateCode: 'BR', district: 'Patna', subDistrict: 'Patna Sadar', constituency: 'Bankipur', keywords: ['patna sadar', 'पटना सदर'] },
  { stateCode: 'RJ', district: 'Jaipur', subDistrict: 'Jaipur', constituency: 'Civil Lines', keywords: ['jaipur', 'जयपुर', 'sanganer'] },
  { stateCode: 'MP', district: 'Bhopal', subDistrict: 'Huzur', constituency: 'Bhopal Dakshin', keywords: ['huzur', 'bhopal', 'भोपाल'] },
  { stateCode: 'MP', district: 'Indore', subDistrict: 'Indore', constituency: 'Indore 1', keywords: ['indore', 'इंदौर'] },
  { stateCode: 'DL', district: 'New Delhi', subDistrict: 'Chanakyapuri', constituency: 'New Delhi', keywords: ['chanakyapuri', 'connaught place', 'नई दिल्ली'] },
  { stateCode: 'JK', district: 'Srinagar', subDistrict: 'Srinagar North', constituency: 'Habba Kadal', keywords: ['srinagar', 'سری نگر', 'lal chowk'] },
];

/**
 * Strictly enforce state-bound language selection.
 * Never returns an unsupported language for a state (e.g., TN never allows 'te' or 'hi').
 */
export function validateLanguageForState(
  stateCode: StateCode,
  requestedLang?: string | null
): LanguageCode {
  const edition = EDITIONS[stateCode] || EDITIONS.AP;
  const candidate = (requestedLang || '').toLowerCase().trim() as LanguageCode;
  if (edition.supportedLanguages.includes(candidate)) {
    return candidate;
  }
  return edition.primaryLanguage;
}

/**
 * Map a canonical LanguageCode directly to its Firestore collection name.
 */
export function getCollectionForLanguage(language?: LanguageCode | string | null): NewsCollectionName {
  switch (String(language || 'te').trim().toLowerCase()) {
    case 'hi': return 'news_hi';
    case 'pa': return 'news_pa';
    case 'gu': return 'news_gu';
    case 'en': return 'news_en';
    case 'ta': return 'news_ta';
    case 'kn': return 'news_kn';
    case 'ml': return 'news_ml';
    case 'mr': return 'news_mr';
    case 'bn': return 'news_bn';
    case 'or': return 'news_or';
    case 'as': return 'news_as';
    case 'ur': return 'news_ur';
    case 'te':
    default: return 'news';
  }
}

/**
 * Determine target Firestore news collection for an edition.
 * AP & TS ALWAYS return 'news' (100% backward compatible with 98K+ legacy docs).
 */
export function getCollectionForEdition(
  stateCode?: StateCode | string | null,
  language?: LanguageCode | string | null
): NewsCollectionName {
  const resolved = resolveStateCode(stateCode) || 'AP';
  if (resolved === 'AP' || resolved === 'TS') {
    return 'news';
  }
  const validLang = validateLanguageForState(resolved, language);
  return getCollectionForLanguage(validLang);
}

/**
 * Resolve any state name/alias or unambiguous district name into a canonical 2-letter StateCode.
 * Ambiguous district names shared across multiple states (e.g. Hamirpur, Bilaspur, Balrampur,
 * Pratapgarh, Bijapur) return null unless rawState is explicitly provided, preventing cross-state bleed.
 */
export function resolveStateCode(
  rawState?: string | null,
  rawDistrict?: string | null
): StateCode | null {
  const s = (rawState || '').trim();
  if (s) {
    const upper = s.toUpperCase();
    if ((ALL_STATE_CODES as string[]).includes(upper)) {
      return upper as StateCode;
    }
    if (upper === 'TG') return 'TS';
    if (upper === 'UT' || upper === 'UA') return 'UK';
    if (upper === 'OR') return 'OD';
    if (upper === 'CT') return 'CG';
    if (upper === 'DD' || upper === 'DNHDD') return 'DN';
    const lower = s.toLowerCase();
    for (const code of ALL_STATE_CODES) {
      if (EDITIONS[code].stateAliases.some((a) => a.toLowerCase() === lower)) {
        return code;
      }
    }
  }

  const d = (rawDistrict || '').trim();
  if (d) {
    const lowerD = d.toLowerCase();
    const mapped = EXPANSION_DISTRICT_ALIASES[d] || EXPANSION_DISTRICT_ALIASES[lowerD] || d;
    const mappedLower = mapped.toLowerCase();
    if (AMBIGUOUS_DISTRICTS.has(mappedLower)) {
      return null;
    }
    const owningStates = DISTRICT_TO_STATES.get(mappedLower);
    if (owningStates && owningStates.size === 1) {
      return Array.from(owningStates)[0];
    }
  }
  return null;
}

export function resolveExpansionDistrict(
  raw?: string | null,
  preferredStateCode?: StateCode | null
): { district: string; stateCode: StateCode } | null {
  if (!raw || typeof raw !== 'string') return null;
  const clean = raw.trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  const mapped = EXPANSION_DISTRICT_ALIASES[clean] || EXPANSION_DISTRICT_ALIASES[lower] || clean;
  const mappedLower = mapped.toLowerCase();

  // Check preferred state first so shared district names (Hamirpur, Bilaspur, Pratapgarh, Balrampur, Bijapur) resolve accurately
  if (preferredStateCode && preferredStateCode !== 'AP' && preferredStateCode !== 'TS') {
    const prefExact = EDITIONS[preferredStateCode]?.districts.find((d) => d.toLowerCase() === mappedLower);
    if (prefExact) return { district: prefExact, stateCode: preferredStateCode };
  }

  // If ambiguous and no matching preferredStateCode was given, avoid guessing wrong state
  if (AMBIGUOUS_DISTRICTS.has(mappedLower)) {
    return null;
  }

  for (const code of ALL_STATE_CODES) {
    if (code === 'AP' || code === 'TS') continue;
    const exact = EDITIONS[code].districts.find((d) => d.toLowerCase() === mappedLower);
    if (exact) return { district: exact, stateCode: code };
  }
  return null;
}

/**
 * Get edition-scoped FCM topic: e.g. edition_hi_up, edition_ta_tn, edition_ur_jk, edition_te_ts
 */
export function getEditionTopic(stateCode: StateCode, language?: LanguageCode | string): string {
  const lang = validateLanguageForState(stateCode, language);
  return `edition_${lang}_${stateCode.toLowerCase()}`;
}

/**
 * Get localized string from multi-language NewsPost map (`headline` / `content` / `fullStory`).
 */
export function getLocalizedField(
  field: any,
  language?: string | null
): string {
  if (!field) return '';
  if (typeof field === 'string') return field.trim();
  const lang = (language || 'te').toLowerCase();
  const anyFallback = (
    field.local || field.english || field.telugu ||
    field.hi || field.pa || field.gu || field.ta || field.kn ||
    field.ml || field.mr || field.bn || field.or || field.as || field.ur || ''
  ).trim();

  if (lang === 'en') {
    return (field.english || field.en || field.local || anyFallback).trim();
  }
  if (lang === 'te') {
    return (field.telugu || field.te || field.local || field.english || anyFallback).trim();
  }
  return (field[lang] || field.local || field.english || anyFallback).trim();
}

/**
 * All 13 Pan-India localized district/local category labels for strict local-post detection.
 */
export const LOCAL_DISTRICT_CATEGORY_LABELS: ReadonlySet<string> = new Set([
  'local', 'district', 'జిల్లా వార్త', 'స్థానిక',
  'जिला समाचार', 'ज़िला ख़बर', 'जिला', 'स्थानीय',
  'ਜ਼ਿਲ੍ਹਾ ਖ਼ਬਰ', 'ਜ਼ਿਲ੍ਹਾ', 'ਸਥਾਨਕ',
  'જિલ્લા સમાચાર', 'જિલ્લા', 'સ્થાનિક',
  'மாவட்ட செய்தி', 'மாவட்டம்', 'உள்ளூர்',
  'ಜಿಲ್ಲಾ ಸುದ್ದಿ', 'ಜಿಲ್ಲೆ', 'ಸ್ಥಳೀಯ',
  'ജില്ലാ വാർത്ത', 'ജില്ല', 'പ്രാദേശികം',
  'जिल्हा बातमी', 'जिल्हा', 'स्थानिक',
  'জেলার খবর', 'জেলা', 'স্থানীয়',
  'ଜିଲ୍ଲା ଖବର', 'ଜିଲ୍ଲା', 'ସ୍ଥାନୀୟ',
  'জিলাৰ বাতৰি', 'জিলা', 'স্থানীয়',
  'ضلعی خبریں', 'ضلع', 'مقامی',
]);

const AP_TEXT_IDENTIFIERS: string[] = [
  'ఆంధ్రప్రదేశ్', 'ఆంధ్ర ప్రదేశ్', 'ఆంధ్ర', 'ఏపీ', 'అమరావతి', 'విజయవాడ', 'విశాఖ', 'వైజాగ్',
  'విశాఖపట్నం', 'తిరుపతి', 'గుంటూరు', 'నెల్లూరు', 'కర్నూలు', 'కడప', 'కాకినాడ', 'రాజమండ్రి',
  'రాజమహేంద్రవరం', 'అనంతపురం', 'చిత్తూరు', 'ఒంగోలు', 'ఏలూరు', 'శ్రీకాకుళం', 'విజయనగరం',
  'మచిలీపట్నం', 'బాపట్ల', 'నంద్యాల', 'పోలవరం', 'వైసీపీ', 'వైఎస్ఆర్సిపి', 'వైఎస్ఆర్సీపీ',
  'వైఎస్ఆర్', 'టిడిపి', 'టీడీపీ', 'జనసేన', 'కూటమి', 'చంద్రబాబు', 'పవన్ కళ్యాణ్', 'జగన్',
  'జగన్మోహన్ రెడ్డి', 'లోకేష్', 'నారా లోకేష్', 'బొత్స', 'అచ్చెన్నాయుడు', 'అనిత',
  'apsrtc', 'andhra pradesh', 'amaravati', 'vijayawada', 'visakhapatnam', 'tirupati',
  'ysrcp', 'tdp', 'janasena', 'chandrababu',
];

const TS_TEXT_IDENTIFIERS: string[] = [
  'తెలంగాణ', 'తెలంగాణా', 'హైదరాబాద్', 'సికింద్రాబాద్', 'వరంగల్', 'ఖమ్మం', 'కరీంనగర్',
  'నిజామాబాద్', 'నల్గొండ', 'హన్మకొండ', 'హనుమకొండ', 'సంగారెడ్డి', 'సిద్దిపేట', 'మహబూబ్ నగర్',
  'మహబూబ్‌నగర్', 'ఆదిలాబాద్', 'మంచిర్యాల', 'సూర్యాపేట', 'వికారాబాద్', 'భువనగిరి', 'యాదాద్రి',
  'రంగారెడ్డి', 'మేడ్చల్', 'కొత్తగూడెం', 'జనగాం', 'ములుగు', 'గద్వాల', 'నిర్మల్', 'కామారెడ్డి',
  'జగిత్యాల', 'పెద్దపల్లి', 'సిరిసిల్ల', 'వనపర్తి', 'నారాయణపేట', 'భూపాలపల్లి', 'రామగుండం',
  'మిర్యాలగూడ', 'జిహెచ్ఎంసి', 'మూసీ', 'కాళేశ్వరం', 'ట్యాంక్ బండ్', 'రేవంత్', 'రేవంత్ రెడ్డి',
  'బిఆర్ఎస్', 'బీఆర్ఎస్', 'టీఆర్ఎస్', 'టిఆర్ఎస్', 'కెసిఆర్', 'కేసీఆర్', 'కేటీఆర్', 'హరీష్ రావు',
  'భట్టి విక్రమార్క', 'కోమటిరెడ్డి', 'ఈటల', 'బండి సంజయ్', 'కిషన్ రెడ్డి', 'పొంగులేటి',
  'కొండా సురేఖ', 'సీతక్క', 'ఉత్తమ్ కుమార్', 'కల్వకుంట్ల', 'కవిత', 'శ్రీధర్ బాబు', 'దామోదర్ రాజనర్సింహ',
  'ghmc', 'tsrtc', 'tgsrtc', 'telangana', 'hyderabad', 'secunderabad', 'warangal', 'karimnagar',
  'khammam', 'revanth reddy', 'brs', 'trs', 'kcr', 'ktr',
];

function joinBackendLocalizedField(field: any): string {
  if (!field) return '';
  if (typeof field === 'string') return field;
  return [
    field.telugu, field.english, field.local,
    field.hi, field.pa, field.gu, field.ta, field.kn, field.ml, field.mr, field.bn, field.or, field.as, field.ur,
  ].filter(Boolean).join(' ');
}

/**
 * Resolves the owning StateCode for a Firestore news post across all 36 regions,
 * including sole-match AP vs TS inference for legacy `news` posts missing explicit state/district tags.
 * Returns null for NATIONAL/universal or joint AP+TS stories.
 */
export function resolvePostEditionState(
  data: Record<string, any> | null | undefined
): StateCode | null {
  if (!data) return null;
  const rawStateCode = String(data.stateCode || data.state || '').trim().toUpperCase();
  if (rawStateCode === 'NATIONAL' || rawStateCode === 'ALL' || data.isNationalBroadcast === true) {
    return null;
  }

  const explicit = resolveStateCode(data.stateCode || data.state, data.district);
  if (explicit) return explicit;

  const tagCandidates: string[] = [];
  if (Array.isArray(data.categories)) tagCandidates.push(...data.categories);
  if (Array.isArray(data.tags)) tagCandidates.push(...data.tags);
  if (Array.isArray(data.keywords)) tagCandidates.push(...data.keywords);
  if (data.category) tagCandidates.push(String(data.category));
  if (data.location) tagCandidates.push(String(data.location));
  if (data.mandal) tagCandidates.push(String(data.mandal));

  for (const cand of tagCandidates) {
    const resolved = resolveStateCode(cand, cand);
    if (resolved) return resolved;
  }

  const isUniversalTopicOnly = (() => {
    const catStr = `${data.category || ''} ${Array.isArray(data.categories) ? data.categories.join(' ') : ''}`.toLowerCase();
    return [
      'national', 'జాతీయం', 'international', 'అంతర్జాతీయం', 'world',
      'cinema', 'సినిమా', 'వినోదం', 'entertainment', 'movie',
      'sports', 'క్రీడలు', 'స్పోర్ట్స్', 'cricket',
      'technology', 'టెక్నాలజీ', 'devotional', 'భక్తి', 'lifestyle', 'జీవనశైలి',
    ].some((kw) => catStr.includes(kw));
  })();
  if (isUniversalTopicOnly) {
    return null;
  }

  const headlineAndLoc = [
    joinBackendLocalizedField(data.headline),
    data.location || '',
    data.mandal || '',
    ...(Array.isArray(data.tags) ? data.tags : []),
    ...(Array.isArray(data.entities?.locations) ? data.entities.locations : []),
    ...(Array.isArray(data.entities?.people) ? data.entities.people : []),
  ].join(' ').toLowerCase();

  if (headlineAndLoc.trim()) {
    const hasAp = AP_TEXT_IDENTIFIERS.some((kw) => headlineAndLoc.includes(kw));
    const hasTs = TS_TEXT_IDENTIFIERS.some((kw) => headlineAndLoc.includes(kw));
    if (hasAp && !hasTs) return 'AP';
    if (hasTs && !hasAp) return 'TS';
    if (hasAp && hasTs) return null;
  }

  const bodySnippet = joinBackendLocalizedField(data.content).slice(0, 600).toLowerCase();
  if (bodySnippet.trim()) {
    const hasAp = AP_TEXT_IDENTIFIERS.some((kw) => bodySnippet.includes(kw));
    const hasTs = TS_TEXT_IDENTIFIERS.some((kw) => bodySnippet.includes(kw));
    if (hasAp && !hasTs) return 'AP';
    if (hasTs && !hasAp) return 'TS';
  }

  return null;
}

/**
 * Strict Single-State Isolation Helper:
 * - Posts explicitly marked stateCode === 'NATIONAL' or isNationalBroadcast === true are allowed for ALL states.
 * - Posts belonging to another state (resolvedState && resolvedState !== targetState) are STRICTLY blocked.
 * - Universal posts with no state tag pass through.
 */
export function isPostAllowedForStateEdition(
  data: Record<string, any> | null | undefined,
  targetState: StateCode | null
): boolean {
  if (!data || !targetState) return true;
  const rawStateCode = String(data.stateCode || data.state || '').trim().toUpperCase();
  if (rawStateCode === 'NATIONAL' || rawStateCode === 'ALL' || data.isNationalBroadcast === true) {
    return true;
  }
  const postState = resolvePostEditionState(data);
  if (postState && postState !== targetState) {
    return false;
  }
  return true;
}

export interface MultiStateConfig {
  enabledLanguages: LanguageCode[];
  nationalBroadcastEnabled: boolean;
  /** 0 = unlimited (paced by cooldown & quality gate), >0 = hard daily cap per IST day */
  maxDailyNationalBroadcasts: number;
  minBroadcastQualityScore: number;
  broadcastCooldownMs: number;
  notificationLanguages: LanguageCode[];
  autoContentLanguages: LanguageCode[];
}

export const DEFAULT_MULTI_STATE_CONFIG: MultiStateConfig = {
  enabledLanguages: [...ALL_LANGUAGE_CODES],
  nationalBroadcastEnabled: true,
  maxDailyNationalBroadcasts: 0,
  minBroadcastQualityScore: 60,
  broadcastCooldownMs: 4000,
  notificationLanguages: [...ALL_LANGUAGE_CODES],
  autoContentLanguages: ['te'],
};

let cachedMultiStateConfig: { value: MultiStateConfig; expiresAt: number } | null = null;
const MULTI_STATE_CONFIG_TTL_MS = 15 * 60 * 1000; // 15-min RAM cache (~96 reads/day max)

function sanitizeLangList(raw: unknown, fallback: LanguageCode[]): LanguageCode[] {
  if (!Array.isArray(raw)) return [...fallback];
  const valid = raw
    .map((v) => String(v || '').trim().toLowerCase())
    .filter((v): v is LanguageCode => (ALL_LANGUAGE_CODES as string[]).includes(v));
  return valid.length > 0 ? Array.from(new Set(valid)) : [...fallback];
}

export async function loadMultiStateConfig(db: { collection: (name: string) => any }): Promise<MultiStateConfig> {
  if (cachedMultiStateConfig && Date.now() < cachedMultiStateConfig.expiresAt) {
    return cachedMultiStateConfig.value;
  }
  try {
    const snap = await db.collection('settings').doc('multi_state_config').get();
    const raw = snap?.exists ? (snap.data() || {}) : {};
    const parsed: MultiStateConfig = {
      enabledLanguages: sanitizeLangList(raw.enabledLanguages, DEFAULT_MULTI_STATE_CONFIG.enabledLanguages),
      nationalBroadcastEnabled: raw.nationalBroadcastEnabled !== false,
      maxDailyNationalBroadcasts:
        typeof raw.maxDailyNationalBroadcasts === 'number' && raw.maxDailyNationalBroadcasts >= 0
          ? Math.floor(raw.maxDailyNationalBroadcasts)
          : DEFAULT_MULTI_STATE_CONFIG.maxDailyNationalBroadcasts,
      minBroadcastQualityScore:
        typeof raw.minBroadcastQualityScore === 'number' && raw.minBroadcastQualityScore >= 0 && raw.minBroadcastQualityScore <= 100
          ? raw.minBroadcastQualityScore
          : DEFAULT_MULTI_STATE_CONFIG.minBroadcastQualityScore,
      broadcastCooldownMs:
        typeof raw.broadcastCooldownMs === 'number' && raw.broadcastCooldownMs >= 1000
          ? Math.min(raw.broadcastCooldownMs, 30000)
          : DEFAULT_MULTI_STATE_CONFIG.broadcastCooldownMs,
      notificationLanguages: sanitizeLangList(raw.notificationLanguages, DEFAULT_MULTI_STATE_CONFIG.notificationLanguages),
      autoContentLanguages: sanitizeLangList(raw.autoContentLanguages, DEFAULT_MULTI_STATE_CONFIG.autoContentLanguages),
    };
    cachedMultiStateConfig = { value: parsed, expiresAt: Date.now() + MULTI_STATE_CONFIG_TTL_MS };
    return parsed;
  } catch {
    return { ...DEFAULT_MULTI_STATE_CONFIG };
  }
}

