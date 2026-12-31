
export enum UserRole {
  GUEST = 'GUEST',
  SUBSCRIBER = 'SUBSCRIBER',
  REPORTER = 'REPORTER',
  STAFF_REPORTER = 'STAFF_REPORTER',
  REGIONAL_INCHARGE = 'REGIONAL_INCHARGE',
  ADMIN = 'ADMIN',
}

export interface UserInterest {
  [key: string]: number; // key is category/keyword, value is weight
}

export type ReporterInactivityStage =
  | 'ACTIVE'
  | 'REMINDED_3D'
  | 'REMINDED_7D'
  | 'ADMIN_ALERTED_10D'
  | 'EXEMPT';

export type ReporterReminderStage = 'DAY_3' | 'DAY_7' | 'DAY_10_ADMIN';

export interface ReporterActivityStats {
  totalApprovedPosts: number;
  lastApprovedPostAt?: number | null;
  dailyCounts?: Record<string, number>;
  inactivityStage?: ReporterInactivityStage;
  lastReminderSentAt?: number | null;
  lastReminderStage?: ReporterReminderStage | null;
  lastAdminAlertAt?: number | null;
  lastSyncedAt?: number | null;
}

export interface ReporterTrackingConfig {
  enabled: boolean;
  firstReminderDays: number;
  secondReminderDays: number;
  adminAlertDays: number;
  adminAlertRepeatDays: number;
  day3Title: string;
  day3Body: string;
  day7Title: string;
  day7Body: string;
  updatedAt?: number;
  updatedBy?: string;
}

export interface ReporterReminderLog {
  id: string;
  reporterId: string;
  reporterName: string;
  district?: string;
  mandal?: string;
  stage: ReporterReminderStage;
  daysInactive: number;
  channel: 'PUSH' | 'PUSH_ONLY' | 'ADMIN_ALERT';
  status?: 'SENT' | 'NO_TOKENS' | 'FAILED' | 'DRY_RUN';
  deliveryStatus?: 'SENT' | 'NO_TOKENS' | 'FAILED' | 'DRY_RUN';
  tokensTargeted?: number;
  sentCount?: number;
  title?: string;
  body?: string;
  timestamp: number;
  triggeredBy?: 'SCHEDULED' | 'MANUAL_ADMIN';
}

export interface User {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  alternatePhone?: string;
  photoUrl?: string;
  role: UserRole;
  address?: string;
  constituency?: string;
  promotedBy?: string;
  signatureUrl?: string;
  idCardUrl?: string;
  state?: string;
  stateCode?: string;
  district?: string;
  assignedMandal?: string;
  mandal?: string;
  language?: Language | string;
  assignedState?: string;
  assignedDistricts?: string[];
  pushEnabled?: boolean;
  notificationsEnabled?: boolean;
  fcmTokens?: string[];
  lastTokenUpdate?: number;
  preferredCategories?: string[];
  categoryScores?: { [key: string]: number };
  interests?: UserInterest;
  points?: number;
  badges?: string[];
  createdAt?: number;
  promotedAt?: any;
  rejoinedAt?: any;
  lastLogin?: number;
  lastActive?: any;
  lastPostTimestamp?: any;
  totalNewsCount?: number;
  todayNewsCount?: number;
  referralCount?: number;
  exemptFromInactivity?: boolean;
  canPostSpecialStory?: boolean;
  reporterActivity?: ReporterActivityStats;
}

export enum PostFormat {
  VERTICAL = '9:16',
  HORIZONTAL = '16:9',
}

export interface NewsPost {
  id: string;
  headline: {
    telugu: string;
    english: string;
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
  };
  content: {
    telugu: string;
    english: string;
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
  };
  fullStory?: {
    telugu: string;
    english: string;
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
  };
  mediaUrl: string;
  mediaUrls?: string[];
  mediaType: 'image' | 'video' | 'IMAGE' | 'VIDEO';
  mediaTypes?: string[];
  postFormat: PostFormat;
  reporter: {
    id: string;
    name: string;
  };
  location: string;
  state?: string;
  stateCode?: string;
  district?: string;
  constituency?: string;
  mandal?: string;
  language?: string;
  timestamp: number;
  categories: string[];
  likes: number;
  comments: number;
  shares: number;
  originalUrl?: string;
  tags?: string[];
  keywords?: string[];
  entities?: {
    people: string[];
    organizations: string[];
    locations: string[];
  };
  category?: string;
  youtubeUrl?: string;
  tone?: string;
  type?: string;
  approved?: boolean;
  status?: string;
  isGlobal?: boolean;
  isCitizen?: boolean;
  isReporter?: boolean;
  isSpecialStory?: boolean;
  isNationalBroadcast?: boolean;
  broadcastGroupId?: string;
  qualityScore?: number;
  webOnly?: boolean;
  articleFormat?: 'deep_analysis';
  editionSlot?: DeepAnalysisSlot;
  editionDateKey?: string;
  readingTimeMinutes?: number;
  wordCount?: number;
  stance?: DeepAnalysisStance;
  analysis?: DeepAnalysisMeta;
  sources?: DeepAnalysisSource[];
  originalReporterId?: string;
  surveyQuestions?: SurveyQuestion[];
  isMultiPage?: boolean;
  votes?: Record<string, number>;
  realVotesCount?: number;
  fakeVotesBase?: number;
  surveyCreatedAt?: number;
  expiryTimestamp?: number;
  rejectionReason?: string;
  isDuplicate?: boolean;
  error?: string;
}

export type DeepAnalysisSlot = 'afternoon_1pm' | 'evening_8pm';
export type DeepAnalysisStance = 'positive' | 'negative' | 'critical_balanced';

export interface DeepAnalysisSource {
  name: string;
  domain: string;
  url: string;
  title?: string;
}

export interface DeepAnalysisDataPoint {
  label: string;
  value: string;
  context: string;
  source?: string;
}

export interface DeepAnalysisSection {
  id: string;
  heading: string;
  paragraphs: string[];
  subpoints?: string[];
}

export interface DeepAnalysisLanguageContent {
  lang: string;
  headline: string;
  deck: string;
  keyTakeaways: string[];
  sections: DeepAnalysisSection[];
  dataPoints: DeepAnalysisDataPoint[];
  editorialVerdict: string;
  stakeholderImpact?: string[];
  wordCount: number;
  readingTimeMinutes: number;
}

export interface DeepAnalysisMeta {
  format: 'deep_analysis';
  editionSlot: DeepAnalysisSlot;
  editionDateKey: string;
  primaryLanguage: string;
  stance: DeepAnalysisStance;
  stanceLabelNative: string;
  stanceLabelEn: string;
  deskBylineNative: string;
  deskBylineEn: string;
  native: DeepAnalysisLanguageContent;
  english: DeepAnalysisLanguageContent;
  sources: DeepAnalysisSource[];
  wordCountTotal: number;
  readingTimeMinutes: number;
  targetPublishAtMs: number;
}

export interface StateNewsOutlet {
  name: string;
  domain: string;
  rssUrl?: string;
}

export interface StateEditorialConfig {
  stateCode: string;
  enabled: boolean;
  outlets: StateNewsOutlet[];
  customTopics?: string[];
}

export interface EditorialAutomationConfig {
  globalEnabled: boolean;
  afternoonEnabled: boolean;
  eveningEnabled: boolean;
  waveBatchSize: number;
  minWordsPerLang: number;
  maxWordsPerLang: number;
  states: Record<string, StateEditorialConfig>;
  updatedAt?: any;
  updatedBy?: string;
}

export interface EditorialAutomationRunLog {
  id: string;
  stateCode: string;
  stateNameEn: string;
  collectionName: string;
  editionDateKey: string;
  editionSlot: DeepAnalysisSlot;
  status: 'published' | 'skipped_duplicate' | 'failed' | 'running';
  postId?: string;
  headlineEn?: string;
  headlineNative?: string;
  stance?: DeepAnalysisStance;
  wordCountNative?: number;
  wordCountEn?: number;
  sourcesConsulted?: string[];
  attemptCount: number;
  durationMs: number;
  error?: string;
  triggeredBy: 'SCHEDULED' | 'MANUAL_ADMIN';
  createdAt: number;
}

export interface SurveyOption {
  id: string;
  text: string;
  votes?: number;
  nextQuestionId?: string | null;
}

export interface SurveyQuestion {
  id: string;
  questionText: string;
  options: SurveyOption[];
}

export enum Language {
    TELUGU = 'te',
    HINDI = 'hi',
    PUNJABI = 'pa',
    GUJARATI = 'gu',
    TAMIL = 'ta',
    KANNADA = 'kn',
    MALAYALAM = 'ml',
    MARATHI = 'mr',
    BENGALI = 'bn',
    ODIA = 'or',
    ASSAMESE = 'as',
    URDU = 'ur',
    ENGLISH = 'en'
}

export interface Comment {
  id: string;
  user: {
    id?: string;
    name: string;
    photoUrl?: string;
  };
  text: string;
  timestamp: number;
}

export interface ClassifiedAd {
  id: string;
  userId: string;
  userName: string;
  title: string;
  description: string;
  price: number;
  category: string;
  location: string;
  stateCode?: string;
  district?: string;
  imageUrl: string;
  contactPhone: string;
  whatsappNumber?: string;
  timestamp: number;
}

export const ClassifiedCategories = [
  'స్థిరాస్తి (Real Estate)',
  'వాహనాలు (Vehicles)',
  'ఎలక్ట్రానిక్స్ (Electronics)',
  'ఉద్యోగాలు (Jobs)',
  'సేవలు (Services)',
  'ఫర్నిచర్ (Furniture)',
  'ఇతర (Others)'
];

export const TS_DISTRICTS = [
    'ఆదిలాబాద్', 'భద్రాద్రి కొత్తగూడెం', 'హన్మకొండ', 'హైదరాబాద్', 'జగిత్యాల', 'జనగాం', 'జయశంకర్ భూపాలపల్లి', 
    'జోగులాంబ గద్వాల', 'కామారెడ్డి', 'కరీంనగర్', 'ఖమ్మం', 'కుమ్రం భీమ్ ఆసిఫాబాద్', 'మహబూబాబాద్', 'మహబూబ్ నగర్', 
    'మంచిర్యాల', 'మెదక్', 'మేడ్చల్ మల్కాజిగిరి', 'ములుగు', 'నాగర్ కర్నూల్', 'నల్గొండ', 'నారాయణపేట', 'నిర్మల్', 
    'నిజామాబాద్', 'పెద్దపల్లి', 'రాజన్న సిరిసిల్ల', 'రంగారెడ్డి', 'సంగారెడ్డి', 'సిద్దిపేట', 'సూర్యాపేట', 
    'వికారాబాద్', 'వనపర్తి', 'వరంగల్', 'యాదాద్రి భువనగిరి'
];

export const AP_DISTRICTS = [
    'అల్లూరి సీతారామరాజు', 'అనకాపల్లి', 'అనంతపురం', 'అన్నమయ్య', 'బాపట్ల', 'చిత్తూరు', 'కోనసీమ', 
    'తూర్పు గోదావరి', 'ఏలూరు', 'గుంటూరు', 'కాకినాడ', 'కృష్ణా', 'కర్నూలు', 'నంద్యాల', 'ఎన్టీఆర్', 
    'పల్నాడు', 'పార్వతీపురం మన్యం', 'ప్రకాశం', 'మార్కాపురం', 'పోలవరం', 'మదనపల్లె', 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు', 'శ్రీ సత్యసాయి', 
    'శ్రీకాకుళం', 'తిరుపతి', 'విశాఖపట్నం', 'విజయనగరం', 'పశ్చిమ గోదావరి', 'వైఎస్ఆర్ కడప'
];

export const ALL_DISTRICTS = [...TS_DISTRICTS, ...AP_DISTRICTS];

export const CATEGORIES = [
    "జిల్లా వార్త", "రాజకీయం", "క్రైమ్", "వినోదం", "క్రీడలు", "వ్యాపారం", "టెక్నాలజీ", "భక్తి", "వ్యవసాయం",
    "విద్య/ఉద్యోగాలు", "ఆరోగ్యం", "ఇతరాలు"
];

export const MANDAL_DATA: Record<string, string[]> = {
    // --- TELANGANA DISTRICTS ---
    "ఆదిలాబాద్": [
        "ఆదిలాబాద్ అర్బన్", "ఆదిలాబాద్ రూరల్", "మావల", "గుడిహత్నూర్", "బజార్ హత్నూర్", "బేల", "బోథ్", "నేరడిగొండ", "ఇచ్చోడ", "సిరికొండ", "ఇంద్రవెల్లి", "నార్నూర్", "గాడిగూడ", "ఉట్నూరు", "జైనథ్", "తాలమడుగు", "తామ్సి", "భీంపూర్"
    ],
    "భద్రాద్రి కొత్తగూడెం": [
        "కొత్తగూడెం", "పాల్వంచ", "టేకులపల్లి", "ఇల్లందు", "చండ్రుగొండ", "అశ్వారావుపేట", "ములకలపల్లి", "దమ్మపేట", "గుండాల", "అల్లపల్లి", "పినపాక", "మణుగూరు", "అశ్వాపురం", "బూర్గంపాడు", "భద్రాచలం", "చెర్ల", "దుమ్ముగూడెం", "కారకగూడెం", "లక్ష్మిదేవిపల్లి", "సుజాతనగర్", "జులూరుపాడు", "అన్నపురెడ్డిపల్లి", "చూంచుపల్లి"
    ],
    "హన్మకొండ": [
        "హన్మకొండ", "కాజీపేట", "ఐనవోలు", "ధర్మసాగర్", "వేలేర్", "ఎల్కతుర్తి", "భీమదేవరపల్లి", "కమలాపూర్", "హసన్పర్తి", "నడికూడ", "పరకాల", "శాయంపేట", "దామెర", "ఆత్మకూరు"
    ],
    "హైదరాబాద్": [
        "అంబర్‌పేట్", "అమీర్‌పేట్", "ఆసిఫ్ నగర్", "బహదూర్‌పురా", "బండ్లగూడ", "చార్మినార్", "గోల్కొండ", "హిమాయత్ నగర్", "నాంపల్లి", "సైదాబాద్", "మలక్ పేట", "ముషీరాబాద్", "ఖైరతాబాద్", "షేక్‌పేట్", "సికింద్రాబాద్", "తిరుమలగిరి", "మారేడుపల్లి"
    ],
    "జగిత్యాల": [
        "జగిత్యాల", "జగిత్యాల రూరల్", "రాయికల్", "సారంగాపూర్", "బీర్పూర్", "ధర్మపురి", "బుగ్గారం", "పెగడపల్లి", "గొల్లపల్లి", "మల్యాల", "కొడిమ్యాల", "వెల్గటూరు", "కోరుట్ల", "మెట్‌పల్లి", "మల్లాపూర్", "ఇబ్రహీంపట్నం", "మేడిపల్లి", "కత్లాపూర్", "ఎండపల్లి", "భీమారం", "బండలింగాపూర్"
    ],
    "జనగాం": [
        "జనగాం", "స్టేషన్ ఘన్ పూర్", "జాఫర్ గడ్", "పాలకుర్తి", "దేవరుప్పుల", "కొడకండ్ల", "రఘునాథపల్లి", "లింగాల ఘన్ పూర్", "బచ్చన్నపేట", "నార్మెట్ట", "తరిగొప్పుల", "చిల్పూర్"
    ],
    "జయశంకర్ భూపాలపల్లి": [
        "భూపాలపల్లి", "ఘన్ పూర్", "రేగొండ", "మొగుళ్లపల్లి", "చిట్యాల", "టేకుమట్ల", "మల్హర్ రావు", "కాటారం", "మహదేవపూర్", "పల్మెల", "ముత్తారం"
    ],
    "జోగులాంబ గద్వాల": [
        "గద్వాల", "ధరూర్", "మల్దకల్", "ఘట్టు", "అయిజ", "రాజోలి", "ఇటిక్యాల", "మనోపాడు", "వడ్డేపల్లి", "ఆలంపూర్", "ఉండవెల్లి", "కేటి దొడ్డి"
    ],
    "కామారెడ్డి": [
        "కామారెడ్డి", "భిక్నూర్", "దోమకొండ", "మాచారెడ్డి", "సదాశివనగర్", "రామారెడ్డి", "జుక్కల్", "మద్నూర్", "బిచ్కుంద", "బీర్కూర్", "నస్రుల్లాబాద్", "బాన్సువాడ", "పిట్లం", "నిజాంసాగర్", "ఎల్లారెడ్డి", "నాగిరెడ్డిపేట", "లింగంపేట", "గాంధారి", "తాడ్వాయి", "రాజంపేట", "బీబీపేట", "పెద్ద కొడపగల్", "దొంగ్లి", "మహమ్మద్ నగర్"
    ],
    "కరీంనగర్": [
        "కరీంనగర్", "కరీంనగర్ రూరల్", "కొత్తపల్లి", "తిమ్మాపూర్", "గన్నేరువరం", "మానాకొండూరు", "వీణవంక", "జమ్మికుంట", "హుజూరాబాద్", "శంకరపట్నం", "సైదాపూర్", "చొప్పదండి", "గంగాధర", "రామడుగు", "ఇల్లందకుంట", "చిగురుమామిడి"
    ],
    "ఖమ్మం": [
        "ఖమ్మం అర్బన్", "ఖమ్మం రూరల్", "తిరుమలాయపాలెం", "ముదిగొండ", "నేలకొండపల్లి", "కుసుమంచి", "బోనకల్", "చింతకాని", "వైరా", "కొణిజర్ల", "ఏన్కూరు", "సింగరేణి", "కామేపల్లి", "కల్లూరు", "పెనుబల్లి", "సత్తుపల్లి", "వేంసూరు", "తల్లాడ", "మధిర", "ఎర్రుపాలెం", "రఘునాథపాలెం"
    ],
    "కుమ్రం భీమ్ ఆసిఫాబాద్": [
        "ఆసిఫాబాద్", "రెబ్బెన", "వాంకిడి", "సిర్పూర్ (యు)", "తిర్యాణి", "జైనూర్", "కెరమెరి", "లింగాపూర్", "సిర్పూర్ (టి)", "కౌటాల", "బెజ్జూర్", "కాగజ్ నగర్", "దహేగాం", "పెంచికల్ పేట", "చింతలమానేపల్లి"
    ],
    "మహబూబాబాద్": [
        "మహబూబాబాద్", "కురవి", "కేసముద్రం", "డోర్నకల్", "గార్ల", "బయ్యారం", "నెల్లికుదురు", "నర్సింహులపేట", "మరిపెడ", "తొర్రూరు", "పెద్దవంగర", "గంగారం", "కొత్తగూడ", "దంతాలపల్లి", "సీరోలు", "చిన్నగూడూరు", "ఇనుగుర్తి"
    ],
    "మహబూబ్ నగర్": [
        "మహబూబ్ నగర్ అర్బన్", "మహబూబ్ నగర్ రూరల్", "హన్వాడ", "కోయిలకొండ", "జడ్చర్ల", "బాలానగర్", "నవాబ్‌పేట", "రాజాపూర్", "మిడ్జిల్", "మూసాపేట", "అడ్డకల్", "దేవరకద్ర", "చిన్నచింతకుంట", "గండీడ్", "మహ్మదాబాద్", "భూత్పూర్", "కౌకుంట్ల"
    ],
    "మంచిర్యాల": [
        "మంచిర్యాల", "దండపల్లి", "లక్సెట్టిపేట", "జన్నారం", "కాసిపేట", "బెల్లంపల్లి", "వేమన్‌పల్లి", "నెన్నెల్", "తాండూరు", "భీమిని", "కన్నెపల్లి", "కోటపల్లి", "చెన్నూర్", "జైపూర్", "భీమారం", "హాజీపూర్", "నస్పూర్", "మందమర్రి"
    ],
    "మెదక్": [
        "మెదక్", "హవేలి ఘన్ పూర్", "పాపన్నపేట", "శంకరంపేట (ఆర్)", "టేక్మల్", "అల్లాదుర్గ్", "రేగోడ్", "రామాయంపేట", "నిజాంపేట", "ఎల్దుర్తి", "చేగుంట", "నర్సాపూర్", "శివంపేట", "కౌడిపల్లి", "చిలిపిచెడ్", "తూప్రాన్", "మనోహరాబాద్", "చిన్న శంకరంపేట", "నార్సింగి", "కుల్చారం", "మాసాయిపేట"
    ],
    "మేడ్చల్ మల్కాజిగిరి": [
        "మేడ్చల్", "షామీర్ పేట", "కీసర", "ఘటకేసర్", "ఉప్పల్", "కాప్రా", "అల్వాల్", "మల్కాజిగిరి", "బాలానగర్", "కుత్బుల్లాపూర్", "కూకట్‌పల్లి", "బాచుపల్లి", "దుండిగల్", "ముడుచింతలపల్లి", "జవహర్‌నగర్"
    ],
    "ములుగు": [
        "ములుగు", "వెంకటాపూర్", "గోవిందరావుపేట", "తాడ్వాయి", "ఏటూరునాగారం", "మంగపేట", "కన్నాయిగూడెం", "వాజేడు", "వెంకటాపురం", "మల్లంపల్లి"
    ],
    "నాగర్ కర్నూల్": [
        "నాగర్ కర్నూల్", "బిజినేపల్లి", "తెల్కపల్లి", "తిమ్మాజిపేట", "తాడూరు", "కల్వకుర్తి", "వెల్దండ", "చారకొండ", "ఊరుకొండ", "అచ్చంపేట", "బల్మూర్", "లింగాల", "ఉప్పునుంతల", "అమ్రాబాద్", "పదర", "పెద్దకొత్తపల్లి", "కోడేరు", "కొల్లాపూర్", "పెంట్లవెల్లి", "వంగూరు"
    ],
    "నల్గొండ": [
        "నల్గొండ", "తిప్పర్తి", "కనగల్", "మాడుగులపల్లి", "నిడమనూరు", "త్రిపురారం", "మిర్యాలగూడ", "వేములపల్లి", "అనుముల", "పెద్దవూర", "గుర్రంపోడ్", "అడవిదేవులపల్లి", "దామరచర్ల", "కొండమల్లేపల్లి", "దేవరకొండ", "గుండ్లపల్లి", "చందంపేట", "నాంపల్లి", "మర్రిగూడ", "మునుగోడు", "చండూరు", "చిట్యాల", "కట్టంగూర్", "నకిరేకల్", "కేతేపల్లి", "శాలిగౌరారం", "నార్కెట్‌పల్లి", "చింతపల్లి", "తిరుమలగిరి సాగర్", "నేరెడిగొమ్ము", "పి.ఏ.పల్లి", "గట్టుప్పల్"
    ],
    "నారాయణపేట": [
        "నారాయణపేట", "దామరగిద్ద", "ధన్వాడ", "ఉట్కూరు", "మాగనూరు", "కృష్ణ", "మక్తల్", "నర్వ", "కోస్గి", "మద్దూరు", "మరికల్", "గుండుమాల్", "కొత్తపల్లి"
    ],
    "నిర్మల్": [
        "నిర్మల్ అర్బన్", "నిర్మల్ రూరల్", "దిలావర్ పూర్", "సోన్", "లక్ష్మణచాంద", "మామడ", "సారంగాపూర్", "కుంటాల", "కడెం", "ఖానాపూర్", "పెంబి", "ముధోల్", "తానూర్", "లోకేశ్వరం", "భైంసా", "కుబీర్", "బాసర", "నర్సాపూర్ (జి)", "దస్తురాబాద్"
    ],
    "నిజామాబాద్": [
        "నిజామాబాద్ సౌత్", "నిజామాబాద్ నార్త్", "నిజామాబాద్ రూరల్", "ముగ్పాల్", "డిచ్‌పల్లి", "ధర్పల్లి", "ఇందల్వాయి", "జక్రాన్‌పల్లి", "ఆర్మూర్", "బాల్కొండ", "మెండోరా", "ముప్కల్", "ఏర్గట్ల", "వేల్పూర్", "మోర్తాడ్", "కమ్మర్‌పల్లి", "భీమ్ గల్", "బోధన్", "ఎడపల్లి", "రంజల్", "నవీపేట", "నందిపేట", "కోటగిరి", "వర్ని", "చందూర్", "మోస్రా", "సిరికొండ", "మాక్లూర్", "రుద్రూర్", "పోచంపాడు", "ఆలూరు", "డొంకేశ్వర్", "పోతంగల్", "సాలూర"
    ],
    "పెద్దపల్లి": [
        "పెద్దపల్లి", "ఓదెల", "జూలపల్లి", "ఎలిగేడు", "సుల్తానాబాద్", "కాల్వశ్రీరాంపూర్", "రామగుండం", "అంతర్గాం", "పాలకుర్తి", "మంథని", "కమాన్ పూర్", "రామగిరి", "ముత్తారం", "ధర్మారం"
    ],
    "రాజన్న సిరిసిల్ల": [
        "సిరిసిల్ల", "తంగళ్ళపల్లి", "గంభీరావుపేట", "ముస్తాబాద్", "ఎల్లారెడ్డిపేట", "వీర్నపల్లి", "వేములవాడ", "వేములవాడ రూరల్", "చందుర్తి", "కోనరావుపేట", "బోయిన్ పల్లి", "ఇల్లంతకుంట", "రుద్రంగి"
    ],
    "రంగారెడ్డి": [
        "అబ్దుల్లాపూర్ మెట్", "బాలాపూర్", "ఫరూక్ నగర్", "హయత్ నగర్", "ఇబ్రహీంపట్నం", "జిల్లేలగూడ", "కందుకూర్", "కేశంపేట", "కొందుర్గ్", "కొత్తూరు", "మాడ్గుల్", "మహేశ్వరం", "మంచాల్", "నందిగామ", "సరూర్ నగర్", "శేరిలింగంపల్లి", "షాబాద్", "శంషాబాద్", "శంకర్ పల్లి", "తలకొండపల్లి", "యాచారం", "చేవెళ్ల", "మొయినాబాద్", "చౌదరిగూడెం", "ఆమనగల్", "కడ్తాల్", "గండిపేట", "రాజేంద్రనగర్"
    ],
    "సంగారెడ్డి": [
        "సంగారెడ్డి", "కంది", "కొండాపూర్", "సదాశివపేట", "పటాన్ చెరు", "అమీన్ పూర్", "రామచంద్రాపురం", "జిన్నారం", "గుమ్మడిదల", "హత్నూర", "జహీరాబాద్", "కోహీర్", "న్యాల్కల్", "ఝరాసంగం", "నారాయణఖేడ్", "కంగ్తి", "కల్హేర్", "సిర్గాపూర్", "మనూర్", "నాగల్‌గిద్ద", "వట్ పల్లి", "మునిపల్లి", "రాయికోడ్", "మొగుడంపల్లి", "పుల్కల్", "చౌటకూరు", "ఆందోల్", "నిజాంపేట"
    ],
    "సిద్దిపేట": [
        "సిద్దిపేట అర్బన్", "సిద్దిపేట రూరల్", "చిన్నకోడూరు", "నంగ్నూరు", "నారాయణరావుపేట", "కొండపాక", "గజ్వేల్", "జగదేవ్ పూర్", "వర్గల్", "మర్కూక్", "దుబ్బాక", "మిర్దొడ్డి", "దౌల్తాబాద్", "హుస్నాబాద్", "అక్కన్నపేట", "కోహెడ", "బెజ్జంకి", "చేర్యాల", "కొమురవెల్లి", "మద్దూరు", "అక్బర్ పేట-భూంపల్లి", "ధూళిమిట్ట", "కుకునూరుపల్లి", "రాయపోల్", "తొగుట"
    ],
    "సూర్యాపేట": [
        "సూర్యాపేట", "చివ్వెంల", "మోతే", "ఆత్మకూరు (ఎస్)", "పెన్ పహాడ్", "మునగాల", "నడిగూడెం", "కోదాడ", "చిలుకూరు", "హుజూర్ నగర్", "మఠంపల్లి", "మేళ్లచెరువు", "గరిడేపల్లి", "నేరేడుచర్ల", "పాలకీడు", "తుంగతుర్తి", "నూతన్ కల్", "జాజిరెడ్డిగూడెం", "మద్దిరాల", "అనంతగిరి", "తిరుమలగిరి", "చింతలపాలెం", "నగరం"
    ],
    "వికారాబాద్": [
        "వికారాబాద్", "ధారూరు", "బంట్వారం", "మోమిన్ పేట", "మర్పల్లి", "నవాబ్‌పేట", "పుడూరు", "పరిగి", "దోమ", "కులకచర్ల", "తాండూరు", "యాలాల", "పెద్దేముల్", "బషీరాబాద్", "కొడంగల్", "బొంరాస్ పేట", "దౌలతాబాద్", "కోటపల్లి", "దుద్యాల", "చౌడాపూర్"
    ],
    "వనపర్తి": [
        "వనపర్తి", "గోపాల్ పేట", "రేవల్లి", "పెబ్బేరు", "శ్రీరంగాపూర్", "కొత్తకోట", "మదనాపురం", "ఆత్మకూరు", "అమరచింత", "ఘన్ పూర్", "పాన్ గల్", "పెద్దమందడి", "చిన్నంబావి", "వీపనగండ్ల", "ఏదుల"
    ],
    "వరంగల్": [
        "వరంగల్", "ఖిలా వరంగల్", "గీసుకొండ", "సంగెం", "వర్ధన్నపేట", "రాయపర్తి", "పర్వతగిరి", "చెన్నారావుపేట", "నెక్కొండ", "ఖానాపూర్", "నర్సంపేట", "దుగ్గొండి", "నల్లబెల్లి"
    ],
    "యాదాద్రి భువనగిరి": [
        "భువనగిరి", "బీబీనగర్", "భూదాన్ పోచంపల్లి", "వలిగొండ", "రామన్నపేట", "చౌటుప్పల్", "సంస్థాన్ నారాయణపూర్", "యాదగిరిగుట్ట", "ఆలేరు", "రాజాపేట", "తుర్కపల్లి", "మోటకొండూరు", "గుండాల", "అడ్డగూడూరు", "ఆత్మకూరు(ఎం)", "బొమ్మలరామారం", "మోత్కూరు"
    ],

    // --- ANDHRA PRADESH DISTRICTS ---
    "అల్లూరి సీతారామరాజు": [
        "పాడేరు", "అరకు వ్యాలీ", "డుంబ్రిగుడ", "అనంతగిరి", "హుకుంపేట", "ముంచింగిపుట్టు", "పెదబయలు", "జి.మాడుగుల", "చింతపల్లి", "జి.కె.వీధి", "కొయ్యూరు"
    ],
    "అనకాపల్లి": [
        "అనకాపల్లి", "కాశింకోట", "మునగపాక", "అచ్యుతాపురం", "రాంబిల్లి", "కొండకర్ల", "బుచ్చయ్యపేట", "చోడవరం", "రావికమతం", "రోలుగుంట", "మడుగుల", "చీడికాడ", "దేవరాపల్లి", "కె.కోటపాడు", "నర్సీపట్నం", "గొలుగొండ", "నాథవరం", "మాకవరపాలెం", "కోటవురట్ల", "పాయకరావుపేట", "ఎస్.రాయవరం", "యలమంచిలి", "పరవాడ", "సబ్బవరం"
    ],
    "అనంతపురం": [
        "అనంతపురం", "అనంతపురం రూరల్", "బుక్కరాయసముద్రం", "రాప్తాడు", "గార్లదిన్నె", "శింగనమల", "పుట్లూరు", "యల్లనూరు", "తాడిపత్రి", "యాడికి", "పెద్దపప్పురు", "కూడేరు", "ఆత్మకూరు", "నార్పల", "పెద్దవడుగూరు", "కళ్యాణదుర్గం", "బెలుగుప్ప", "కంబదూరు", "కుందుర్పి", "బ్రహ్మసముద్రం", "రాయదుర్గం", "డి.హిరేహాల్", "కనేకల్", "బొమ్మనహల్", "గుమ్మగట్ట", "గుంతకల్లు", "గుత్తి", "పామిడి", "వజ్రకరూరు", "విడపనకల్లు", "ఉరవకొండ"
    ],
    "అన్నమయ్య": [
        "రాయచోటి", "సంబేపల్లి", "చిన్నమండెం", "గాలివీడు", "లక్కిరెడ్డిపల్లి", "రామాపురం", "వీరబల్లి", "టి.సుండుపల్లి", "మదనపల్లి", "నిమ్మనపల్లి", "రామసముద్రం", "తంబళ్లపల్లి", "ములకలచెరువు", "పెద్దమండ్యం", "కురబలకోట", "పెద్దతిప్పసముద్రం", "బి.కొత్తకోట", "పీలేరు", "గుర్రంకొండ", "కలకడ", "కంబంవారిపల్లి", "వాల్మీకిపురం", "కె.వి.పల్లి", "పుంగనూరు", "చౌడేపల్లి", "సోమల", "సదుం"
    ],
    "బాపట్ల": [
        "బాపట్ల", "కార్లపాలెం", "పిట్టలవానిపాలెం", "నిజాంపట్నం", "రేపల్లె", "చేరుకుపల్లి", "భట్టిప్రోలు", "కొల్లూరు", "వేమూరు", "అమృతలూరు", "చుండూరు", "మార్టూరు", "యద్దనపూడి", "పర్చూరు", "కారంచేడు", "ఇంకొల్లు", "చినగంజాం", "అద్దంకి", "జనకవరం పంగులూరు", "బల్లికురవ", "సంతమాగులూరు", "కొరిశపాడు", "చీరాల", "వేటపాలెం", "నగరం"
    ],
    "చిత్తూరు": [
        "చిత్తూరు", "గుడిపాల", "యాదమరి", "గంగాధర నెల్లూరు", "పెనుమూరు", "వెదురుకుప్పం", "కార్వేటినగరం", "శ్రీరంగరాజపురం", "పాలసముద్రం", "పుతలపట్టు", "ఐరాల", "తవణంపల్లె", "బంగారుపాళెం", "పులిచెర్ల", "రొంపిచెర్ల", "బైరెడ్డిపల్లి", "వెంకటగిరి కోట", "కుప్పం", "శాంతిపురం", "గుడిపల్లె", "పలమనేరు", "గంగవరం", "వి.కోట", "నగరి", "నిండ్ర", "విజయపురం", "రామకుప్పం", "పెద్దపంజాణి"
    ],
    "కోనసీమ": [
        "అమలాపురం", "ఉప్పలగుప్తం", "అల్లవరం", "ముమ్మిడివరం", "ఐ.పోలవరం", "కాట్రేనికోన", "రావులపాలెం", "కొత్తపేట", "ఆత్రేయపురం", "ఆలమూరు", "పి.గన్నవరం", "అంబాజీపేట", "ఐనవిల్లి", "రాజోలు", "మలికిపురం", "సఖినేటిపల్లి", "మామిడికుదురు", "కపిలేశ్వరపురం", "రామచంద్రాపురం", "కె.గంగవరం", "మండపేట", "రాయవరం"
    ],
    "తూర్పు గోదావరి": [
        "రాజమహేంద్రవరం అర్బన్", "రాజమహేంద్రవరం రూరల్", "కడియం", "రాజానగరం", "సీతానగరం", "కోరుకొండ", "గోకవరం", "అనపర్తి", "బిక్కవోలు", "రంగంపేట", "నిడదవోలు", "ఉండ్రాజవరం", "పెరవలి", "కోవూరు", "చాగల్లు", "తాళ్లపూడి", "దేవరపల్లి", "గోపాలపురం", "నల్లజర్ల"
    ],
    "ఏలూరు": [
        "ఏలూరు", "దెందులూరు", "పెదపాడు", "పెదవేగి", "ఉంగుటూరు", "భీమడోలు", "నిడమర్రు", "గణపవరం", "ద్వారకా తిరుమల", "నూజివీడు", "ఆగిరిపల్లి", "చత్రాయి", "ముసునూరు", "జంగారెడ్డిగూడెం", "కొయ్యలగూడెం", "బుట్టాయగూడెం", "జీలుగుమిల్లి", "పోలవరం", "టి.నరసాపురం", "చింతలపూడి", "లింగపాలెం", "కామవరపుకోట", "కైకలూరు", "మందవల్లి", "కలిదిండి", "ముదినేపల్లి", "కుక్కునూరు", "వేలేరుపాడు"
    ],
    "గుంటూరు": [
        "గుంటూరు తూర్పు", "గుంటూరు పశ్చిమ", "పెదకాకాని", "మేడికొండూరు", "ఫిరంగిపురం", "ప్రత్తిపాడు", "వట్టిచెరుకూరు", "పెదనందిపాడు", "కాకుమాను", "తాడికొండ", "తుళ్లూరు", "అమరావతి", "మంగళగిరి", "తాడేపల్లి", "తెనాలి", "చేబ్రోలు", "దుగ్గిరాల", "కొల్లిపర"
    ],
    "కాకినాడ": [
        "కాకినాడ అర్బన్", "కాకినాడ రూరల్", "సామర్లకోట", "పిఠాపురం", "గొల్లప్రోలు", "యు.కొత్తపల్లి", "పెద్దాపురం", "జగ్గంపేట", "గండేపల్లి", "కిర్లంపూడి", "తుని", "కోటనందూరు", "తొండంగి", "ప్రత్తిపాడు", "శంఖవరం", "ఏలేశ్వరం", "రౌతులపూడి", "కరప", "కాజులూరు", "పెదపూడి", "తాళ్లరేవు"
    ],
    "కృష్ణా": [
        "మచిలీపట్నం అర్బన్", "మచిలీపట్నం రూరల్", "పెడన", "గుడ్లవల్లేరు", "గూడూరు", "బంటుమిల్లి", "కృత్తివెన్ను", "అవనిగడ్డ", "చల్లపల్లి", "మోపిదేవి", "నాగాయలంక", "కోడూరు", "ఘంటసాల", "మొవ్వ", "పామర్రు", "పెనమలూరు", "తోట్లవల్లూరు", "ఉయ్యూరు", "పామిడిముక్కల", "గన్నవరం", "బాపులపాడు", "ఉంగుటూరు", "గుడివాడ", "నందివాడ", "పెదపారుపూడి", "కంకిపాడు"
    ],
    "కర్నూలు": [
        "కర్నూలు అర్బన్", "కర్నూలు రూరల్", "కల్లూరు", "ఓర్వకల్లు", "సి.బెళగల్", "గూడూరు", "కోడుమూరు", "వెల్దుర్తి", "ఆదోని", "కౌతాలం", "కోసిగి", "మంత్రాలయం", "నందవరం", "హోళగుంద", "ఎమ్మిగనూరు", "గోనెగండ్ల", "ఆస్పరి", "ఆలూరు", "చిప్పగిరి", "హాలహర్వి", "పత్తికొండ", "మద్దికెర", "తుగ్గలి", "దేవనకొండ", "కృష్ణగిరి", "పెద్ద కడబూరు"
    ],
    "నందయాల": [
        "నంద్యాల", "నంద్యాల రూరల్", "గోస్పాడు", "శిరివెళ్ల", "దొర్నిపాడు", "ఉయ్యాలవాడ", "చాగలమర్రి", "రుద్రవరం", "ఆళ్లగడ్డ", "బనగానపల్లె", "అవుకు", "కోయిలకుంట్ల", "సంజామల", "కొలిమిగుండ్ల", "డోన్", "బేతంచెర్ల", "ప్యాపిలి", "మహానంది", "పాణ్యం", "గడివేముల", "నందికొట్కూరు", "పగిడ్యాల", "జూపాడు బంగ్లా", "కొత్తపల్లె", "పాములపాడు", "వెలుగోడు", "ఆత్మకూరు", "శ్రీశైలం", "బండి ఆత్మకూరు", "మిడ్తూరు"
    ],
    "నంద్యాల": [
        "నంద్యాల", "నంద్యాల రూరల్", "గోస్పాడు", "శిరివెళ్ల", "దొర్నిపాడు", "ఉయ్యాలవాడ", "చాగలమర్రి", "రుద్రవరం", "ఆళ్లగడ్డ", "బనగానపల్లె", "అవుకు", "కోయిలకుంట్ల", "సంజామల", "కొలిమిగుండ్ల", "డోన్", "బేతంచెర్ల", "ప్యాపిలి", "మహానంది", "పాణ్యం", "గడివేముల", "నందికొట్కూరు", "పగిడ్యాల", "జూపాడు బంగ్లా", "కొత్తపల్లె", "పాములపాడు", "వెలుగోడు", "ఆత్మకూరు", "శ్రీశైలం", "బండి ఆత్మకూరు", "మిడ్తూరు"
    ],
    "ఎన్టీఆర్": [
        "విజయవాడ సెంట్రల్", "విజయవాడ ఈస్ట్", "విజయవాడ వెస్ట్", "విజయవాడ నార్త్", "విజయవాడ రూరల్", "జి.కొండూరు", "ఇబ్రహీంపట్నం", "మైలవరం", "కొండపల్లి", "కంచికచర్ల", "వీరుళ్లపాడు", "నందిగామ", "చందర్లపాడు", "పెనుగంచిప్రోలు", "జగ్గయ్యపేట", "వత్సవాయి", "తిరువూరు", "ఏ.కొండూరు", "గంపలగూడెం", "విస్సన్నపేట", "రెడ్డిగూడెం"
    ],
    "పల్నాడు": [
        "నరసరావుపేట", "రొంపిచెర్ల", "చిలకలూరిపేట", "నాదెండ్ల", "యడ్లపాడు", "సత్తెనపల్లి", "రాజుపాలెం", "బెల్లంకొండ", "అచ్చంపేట", "క్రోసూరు", "పెదకూరపాడు", "గురజాల", "దాచేపల్లి", "పిడుగురాళ్ల", "మాచవరం", "మాచర్ల", "వెల్దుర్తి", "దుర్గి", "రెంటచింతల", "కారెంపూడి", "వినుకొండ", "నూజెండ్ల", "శావల్యాపురం", "ఈపూరు", "బొల్లపల్లి", "ముప్పాళ్ల", "నెకరికల్లు", "అమరావతి"
    ],
    "పార్వతీపురం మన్యం": [
        "పార్వతీపురం", "సీతానగరం", "బలిజిపేట", "మక్కువ", "సాలూరు", "పాచిపెంట", "కొమరాడ", "జియ్యమ్మవలస", "గరుగుబిల్లి", "కురుపాం", "గుమ్మలక్ష్మీపురం", "భామిని", "సీతంపేట", "పాలకొండ", "వీరఘట్టం"
    ],
    "ప్రకాశం": [
        "ఒంగోలు అర్బన్", "ఒంగోలు రూరల్", "కొత్తపట్నం", "సంతనూతలపాడు", "చీమకుర్తి", "మద్దిపాడు", "టంగుటూరు", "జరుగుమల్లి", "కొండపి", "సింగరాయకొండ", "ముండ్లమూరు", "దర్శి", "దొనకొండ", "కురిచేడు", "మర్రిపూడి", "పొన్నలూరు", "నాగులుప్పలపాడు", "తాళ్లూరు", "కందుకూరు", "లింగసముద్రం", "గుడ్లూరు", "ఉలవపాడు", "వోలేటివారిపాలెం", "కొరిశపాడు", "బల్లికురవ", "సంతమాగులూరు", "అద్దంకి", "జే.పంగులూరు"
    ],
    "మార్కాపురం": [
        "మార్కాపురం", "గిద్దలూరు", "బేస్తవారిపేట", "రాచర్ల", "కొమరోలు", "కంబం", "అర్థవీడు", "యర్రగొండపాలెం", "పుల్లలచెరువు", "త్రిపురాంతకం", "దోర్నాల", "పెద్దారవీడు", "తర్లుపాడు", "పొదిలి", "కొనకనమిట్ల", "చంద్రశేఖరపురం", "హనుమంతునిపాడు", "పామూరు", "పీసీ పల్లి", "వెలిగండ్ల", "కనిగిరి"
    ],
    "పోలవరం": [
        "రంపచోడవరం", "దేవీపట్నం", "వై.రామవరం", "అడ్డతీగల", "గంగవరం", "మారేడుమిల్లి", "రాజవొమ్మంగి", "ఎటపాక", "చింతూరు", "కూనవరం", "వరరామచంద్రాపురం", "గుర్తేడు"
    ],
    "మదనపల్లె": [
        "మదనపల్లి", "రామసముద్రం", "తంబళ్లపల్లి", "ములకలచెరువు", "పెద్దమండ్యం", "కురబలకోట", "పెద్దతిప్పసముద్రం", "బి.కొత్తకోట", "పీలేరు", "గుర్రంకొండ", "కలకడ", "కంబంవారిపల్లి", "వాల్మీకిపురం", "నిమ్మనపల్లి", "కె.వి.పల్లి", "పుంగనూరు", "చౌడేపల్లి", "సోమల", "సదుం"
    ],
    "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు": [
        "నెల్లూరు అర్బన్", "నెల్లూరు రూరల్", "బుచ్చిరెడ్డిపాలెం", "కోవూరు", "ఇందుకూరుపేట", "తోటపల్లిగూడూరు", "ముత్తుకూరు", "వెంకటాచలం", "మనుబోలు", "పొదలకూరు", "సైదాపురం", "రాపూరు", "కలువాయ", "చేజర్ల", "ఆనంతసాగరం", "ఆత్మకూరు", "ఏఎస్‌పేట", "అనుమసముద్రంపేట", "మర్రిపాడు", "సంగం", "వింజమూరు", "దుత్తలూరు", "ఉదయగిరి", "వరికుంటపాడు", "సీతారామపురం", "కలిగిరి", "జలదంకి", "కావలి", "బోగోలు", "దగదర్తి", "అల్లూరు", "కొడవలూరు", "విడవలూరు", "కొండాపురం"
    ],
    "శ్రీ సత్యసాయి": [
        "పుట్టపర్తి", "కొత్తచెరువు", "బుక్కపట్నం", "కనగానపల్లి", "చెన్నే కొత్తపల్లి", "ధర్మవరం", "బత్తలపల్లి", "తాడిమర్రి", "ముదిగుబ్బ", "పెనుకొండ", "సోమందేపల్లి", "రొద్దం", "చిలమత్తూరు", "అగళి", "రొళ్ళ", "గుడిబండ", "మడకశిర", "అమరాపురం", "హిందూపురం", "లేపాక్షి", "పరిగి", "కదిరి", "గాండ్లపెంట", "నల్లచెరువు", "నంబులపులకుంట", "తలుపుల", "తనకల్లు", "నల్లమాడ", "ఓ.డి.చెరువు", "గోరంట్ల", "రామగిరి", "ఆమడగూరు"
    ],
    "శ్రీకాకుళం": [
        "శ్రీకాకుళం", "గార", "ఆమదాలవలస", "పొందూరు", "సరుబుజ్జిలి", "ఎచ్చెర్ల", "లావేరు", "రణస్థలం", "జి.సిగడాం", "నరసన్నపేట", "జలుమూరు", "సారవకోట", "పోలాకి", "టెక్కలి", "కోటబొమ్మాళి", "సంతబొమ్మాళి", "నందిగాం", "పలాస", "మందస", "వజ్రపుకొత్తూరు", "ఇచ్ఛాపురం", "కవిటి", "సోంపేట", "కంచిలి", "బురుజ", "పాతపట్నం", "మెళియాపుట్టి", "హిరమండలం", "కొత్తూరు", "ఎల్.ఎన్.పేట"
    ],
    "తిరుపతి": [
        "తిరుపతి అర్బన్", "తిరుపతి రూరల్", "చంద్రగిరి", "రామచంద్రాపురం", "యర్రావారిపాలెం", "చిన్నగొట్టిగల్లు", "పాకాల", "వడమాలపేట", "రేణిగుంట", "ఏర్పేడు", "శ్రీకాళహస్తి", "తొట్టంబేడు", "కె.వి.బి. పురం", "నారాయణవనం", "పిచ్చాటూరు", "నాగలాపురం", "బుచ్చినాయుడు ఖండ్రిగ", "వరదయ్యపాళెం", "సత్యవేడు", "గూడూరు", "చిల్లకూరు", "కోట", "వాకాడు", "చిట్టమూరు", "బాలాయపల్లి", "వెంకటగిరి", "డక్కిలి", "ఓజిలి", "నాయుడుపేట", "పెళ్లకూరు", "దొరవారిసత్రం", "సూళ్లూరుపేట", "తడ", "రాజంపేట", "నందలూరు", "ఓబులవారిపల్లి", "పుల్లంపేట", "చిట్వేల్", "పెనగలూరు", "రైల్వే కోడూరు"
    ],
    "విశాఖపట్నం": [
        "విశాఖపట్నం అర్బన్", "విశాఖపట్నం రూరల్", "భీమునిపట్నం", "ఆనందపురం", "పద్మనాభం", "పెందుర్తి", "గాజువాక", "పెదగంట్యాడ", "సీతమ్మధార", "గోపాలపట్నం", "ములగాడ", "మహారాణిపేట"
    ],
    "విజయనగరం": [
        "విజయనగరం", "విజయనగరం రూరల్", "గంట్యాడ", "పూసపాటిరేగ", "డెంకాడ", "భోగాపురం", "నెల్లిమర్ల", "చీపురుపల్లి", "గరివిడి", "గుర్ల", "మెరకముడిదం", "గజపతినగరం", "బొండపల్లి", "మెంటాడ", "దత్తిరాజేరు", "తెర్లాం", "బాడంగి", "శృంగవరపుకోట", "వేపాడ", "లక్కవరపుకోట", "జామి", "బొబ్బిలి", "రాజాం", "రామభద్రపురం", "కొత్తవలస", "వంగర", "రేగిడి ఆమదాలవలస", "సంతకవిటి"
    ],
    "పశ్చిమ గోదావరి": [
        "భీమవరం", "పాలకొల్లు", "నరసాపురం", "వీరవాసరం", "మొగల్తూరు", "ఉండి", "ఆకివీడు", "కాళ్ళ", "పాలకోడేరు", "అత్తిలి", "ఇరగవరం", "పెనుమంట్ర", "పెనుగొండ", "ఆచంట", "పోడూరు", "తణుకు", "గణపవరం", "పెంటపాడు", "తాడేపల్లిగూడెం", "యలమంచిలి"
    ],
    "వైఎస్ఆర్ కడప": [
        "కడప", "చింతకొమ్మదిన్నె", "పెండ్లిమర్రి", "వేంపల్లి", "వీరపునాయునిపల్లి", "కమలాపురం", "వల్లూరు", "చెన్నూరు", "బ్రహ్మంగారిమఠం", "శ్రీ అవధూత కాశినాయన", "కలసపాడు", "పోరుమామిళ్ల", "బద్వేల్", "గోపవరం", "బి.కోడూరు", "అట్లూరు", "ఒంటిమిట్ట", "సిద్ధవటం", "మైదుకూరు", "దువ్వూరు", "చాపాడు", "ఖాజీపేట", "జమ్మలమడుగు", "ముద్దనూరు", "కొండాపురం", "మైలవరం", "పెద్దముడియం", "సింహాద్రిపురం", "పులివెందుల", "లింగాల", "తొండూరు", "చక్రాయపేట", "ప్రొద్దుటూరు", "రాజుపాలెం", "వేముల", "యర్రగుంట్ల"
    ]
};

export enum AnalyticsEventType {
  VIEW = 'view',
  ENGAGED_VIEW = 'engaged_view',
  LIKE = 'like',
  SHARE = 'share',
  COMMENT = 'comment',
  CLICK = 'click',
  SCROLL_DEPTH = 'scroll_depth',
  SEARCH = 'search',
  SKIP = 'skip',
  REPORTER_FOLLOW = 'reporter_follow'
}

export interface ScrapingSource {
    id: string;
    url: string;
    siteName: string;
    category: string;
    state?: string;
    stateCode?: string;
    language?: string;
    targetCollection?: string;
    district?: string;
    group?: number;
    lastStatus?: 'active' | 'error';
    lastFetchTime?: any;
    lastError?: string;
    lastProcessedCount?: number;
    lastFailedCount?: number;
    processed24h?: number;
    failed24h?: number;
    todayProcessedCount?: number;
    totalProcessedCount?: number;
    totalFailedCount?: number;
    isPaused?: boolean;
}

export interface ReporterConversation {
    id: string;
    reporterId: string;
    reporterName: string;
    reporterDistrict?: string;
    reporterPhone?: string;
    reporterPhotoUrl?: string;
    lastMessage: string;
    lastMessageTime: number;
    lastSenderRole: string;
    lastMessageType?: string;
    hasWarning?: boolean;
    unreadCountForAdmin: number;
    unreadCountForReporter: number;
    updatedAt: number;
}

export interface ReporterMessage {
    id: string;
    senderId: string;
    senderName: string;
    senderRole: string;
    text: string;
    imageUrl?: string;
    timestamp: number;
    read: boolean;
    type?: string;
    isManual?: boolean;
}

export interface AffiliateConfig {
    amazonAccessKey: string;
    amazonSecretKey: string;
    amazonAssociateTag: string;
    flipkartId: string;
    flipkartToken: string;
    updatedAt?: any;
}

export interface AppConfigData {
    min_version_code?: number;
    authorized_signature?: string;
    maintenance_mode?: boolean;
    announcement_text?: string;
}

export enum AdStatus {
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  COMPLETED = 'COMPLETED',
  REJECTED = 'REJECTED'
}

export interface LocalAd {
  id: string;
  userId: string;
  userName: string;
  bannerUrl: string;
  targetState: string;
  targetDistrict: string;
  viewsOrdered: number;
  viewsCurrent: number;
  costPerView: number;
  totalAmount: number;
  status: AdStatus;
  createdAt: number;
  approvedAt?: number;
}

export enum NotificationType {
    SYSTEM = 'SYSTEM',
    NEWS = 'NEWS',
    ENGAGEMENT = 'ENGAGEMENT',
    PROMOTION = 'PROMOTION'
}

export interface AppNotification {
    id: string;
    title: string;
    body: string;
    type: NotificationType;
    timestamp: number;
    read: boolean;
    actionUrl?: string;
    imageUrl?: string;
}

export interface RssFeed {
    id: string;
    url: string;
    category: string;
    state?: string;
    district?: string;
    lastStatus?: 'active' | 'error';
    lastFetchTime?: any;
    lastError?: string;
    lastProcessedCount?: number;
    lastFailedCount?: number;
    totalProcessedCount?: number;
    totalFailedCount?: number;
    todayProcessedCount?: number;
    isPaused?: boolean;
}

export interface SocialFeed {
    id: string;
    url: string;
    platform: 'Twitter' | 'Facebook' | 'Instagram';
    sourceName: string;
    category: string;
    state?: string;
    stateCode?: string;
    language?: string;
    targetCollection?: string;
    district?: string;
    lastStatus?: 'active' | 'error';
    lastFetchTime?: any;
    lastError?: string;
    lastProcessedCount?: number;
    lastFailedCount?: number;
    totalProcessedCount?: number;
    totalFailedCount?: number;
    todayProcessedCount?: number;
    isPaused?: boolean;
}

export interface FacebookFeed {
    id: string;
    url: string;
    sourceName: string;
    category: string;
    state?: string;
    district?: string;
    mandal?: string;
    lastStatus?: 'active' | 'error';
    lastFetchTime?: any;
    lastError?: string;
    lastProcessedCount?: number;
    lastFailedCount?: number;
    todayProcessedCount?: number;
    totalProcessedCount?: number;
    totalFailedCount?: number;
    isPaused?: boolean;
}

export interface UserAnalyticsEvent {
    userId: string;
    guestId: string;
    postId: string;
    category: string;
    district: string;
    eventType: AnalyticsEventType;
    timeSpent: number;
    timestamp: any;
}

export interface DistrictSocialConfig {
    id: string; // District name e.g. "కరీంనగర్" or "Lucknow"
    district: string;
    state: string;
    enabled: boolean;
    facebook?: {
        enabled: boolean;
        pageId: string;
        pageName?: string;
        pageAccessToken?: string;
    };
    instagram?: {
        enabled: boolean;
        igUserId: string;
        accountName?: string;
        accessToken?: string;
    };
    customHashtags?: string[];
    includeAppDownloadLink?: boolean;
    updatedAt?: any;
    stats?: {
        totalFbPosts?: number;
        totalIgPosts?: number;
        lastPostTime?: any;
        lastFbStatus?: 'SUCCESS' | 'FAILED' | 'IDLE';
        lastIgStatus?: 'SUCCESS' | 'FAILED' | 'IDLE';
        lastError?: string | null;
    };
}

export interface SocialAutoPostSettings {
    globalEnabled: boolean;
    appId?: string;
    appSecret?: string;
    defaultAccessToken?: string;
    defaultAppDownloadLink?: string;
    defaultHashtags?: string[];
    updatedAt?: any;
}


export interface SocialAutoPostLog {
    id: string;
    postId: string;
    headline: string;
    district: string;
    state?: string;
    mediaUrl?: string;
    facebookStatus: 'SUCCESS' | 'FAILED' | 'SKIPPED';
    facebookPostId?: string;
    facebookError?: string;
    instagramStatus: 'SUCCESS' | 'FAILED' | 'SKIPPED';
    instagramMediaId?: string;
    instagramError?: string;
    timestamp: any;
}

export enum VoiceCallType {
  INACTIVITY_FOLLOWUP = 'INACTIVITY_FOLLOWUP',
  EVENT_CAMPAIGN = 'EVENT_CAMPAIGN',
  INBOUND_SUPPORT = 'INBOUND_SUPPORT'
}

export enum VoiceCallStatus {
  QUEUED = 'QUEUED',
  RINGING = 'RINGING',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  BUSY = 'BUSY',
  NO_ANSWER = 'NO_ANSWER',
  FAILED = 'FAILED'
}

export interface VoiceCallTurn {
  speaker: 'ai' | 'user';
  text: string;
  timestamp: number;
}

export interface VoiceCallIntent {
  reasonForInactivity?: string;
  promisedSubmissionTime?: string;
  followUpRequired?: boolean;
  followUpTimestamp?: any;
  wantsAdKit?: boolean;
  adLeadContact?: string;
  notes?: string;
  sentiment?: 'positive' | 'neutral' | 'negative';
}

export interface VoiceCallRecord {
  id: string;
  callType: VoiceCallType;
  status: VoiceCallStatus;
  reporterId?: string;
  reporterName?: string;
  phoneNumber: string;
  mandal?: string;
  district?: string;
  campaignId?: string;
  campaignTitle?: string;
  startedAt?: any;
  endedAt?: any;
  durationSeconds?: number;
  turns: VoiceCallTurn[];
  extractedIntent?: VoiceCallIntent;
  audioRecordingUrl?: string;
  createdAt: any;
  updatedAt: any;
}

export interface VoiceCampaign {
  id: string;
  title: string;
  eventType: 'MLA_BIRTHDAY' | 'FESTIVAL' | 'LOCAL_EVENT' | 'CUSTOM';
  targetDistricts?: string[];
  targetMandals?: string[];
  targetConstituencies?: string[];
  eventDate?: string;
  detailsPrompt: string;
  adTariffDetails?: string;
  status: 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'PAUSED';
  totalReportersTargeted?: number;
  callsCompleted?: number;
  createdAt: any;
}


