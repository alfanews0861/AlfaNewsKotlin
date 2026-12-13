import React, { useState, useEffect, useMemo } from 'react';
import { NewsPost, Language } from '../../types';
import { CloudSun, Wind, Droplets, Image as ImageIcon, Flame, Share2, CheckCircle, ExternalLink, HelpCircle } from 'lucide-react';
import { formatRelativeTime } from './portalUtils';
import { getPreferredPlayStoreUrl, openNativePlayStore } from '../../utils/playStoreHelper';
import { getOptimizedImageUrl } from '../../utils/imageHelper';
import {
  getLocalizedText,
  getHeadlineFontClass,
  getBodyFontClass,
  getStoredStateCode,
  type LanguageCode,
  type StateCode,
} from '../../data/editions';
import { t } from '../../utils/translations';
import PortalAdBanner from './PortalAdBanner';

interface SidebarProps {
  posts: NewsPost[];
  language?: Language | LanguageCode;
  activeState?: StateCode;
  onSelectPost: (post: NewsPost) => void;
  onSelectCartoon?: (cartoonPost: NewsPost) => void;
}

interface WeatherCity {
  name: string;
  lat: number;
  lon: number;
}

const CITIES_BY_STATE: Record<StateCode, WeatherCity[]> = {
  AP: [
    { name: 'విజయవాడ', lat: 16.5062, lon: 80.6480 },
    { name: 'విశాఖపట్నం', lat: 17.6868, lon: 83.2185 },
    { name: 'తిరుపతి', lat: 13.6288, lon: 79.4192 },
    { name: 'గుంటూరు', lat: 16.3067, lon: 80.4365 },
    { name: 'కర్నూలు', lat: 15.8281, lon: 78.0373 },
  ],
  TS: [
    { name: 'హైదరాబాద్', lat: 17.3850, lon: 78.4867 },
    { name: 'వరంగల్', lat: 17.9689, lon: 79.5941 },
    { name: 'నిజామాబాద్', lat: 18.6725, lon: 78.0941 },
    { name: 'కరీంనగర్', lat: 18.4386, lon: 79.1288 },
  ],
  TN: [
    { name: 'Chennai', lat: 13.0827, lon: 80.2707 },
    { name: 'Coimbatore', lat: 11.0168, lon: 76.9558 },
    { name: 'Madurai', lat: 9.9252, lon: 78.1198 },
  ],
  KA: [
    { name: 'Bengaluru', lat: 12.9716, lon: 77.5946 },
    { name: 'Mysuru', lat: 12.2958, lon: 76.6394 },
    { name: 'Mangaluru', lat: 12.9141, lon: 74.8560 },
  ],
  KL: [
    { name: 'Thiruvananthapuram', lat: 8.5241, lon: 76.9366 },
    { name: 'Kochi', lat: 9.9312, lon: 76.2673 },
    { name: 'Kozhikode', lat: 11.2588, lon: 75.7804 },
  ],
  MH: [
    { name: 'Mumbai', lat: 19.0760, lon: 72.8777 },
    { name: 'Pune', lat: 18.5204, lon: 73.8567 },
    { name: 'Nagpur', lat: 21.1458, lon: 79.0882 },
  ],
  GJ: [
    { name: 'Ahmedabad', lat: 23.0225, lon: 72.5714 },
    { name: 'Surat', lat: 21.1702, lon: 72.8311 },
    { name: 'Vadodara', lat: 22.3072, lon: 73.1812 },
    { name: 'Rajkot', lat: 22.3039, lon: 70.8022 },
  ],
  GA: [
    { name: 'Panaji', lat: 15.4909, lon: 73.8278 },
    { name: 'Margao', lat: 15.2832, lon: 73.9862 },
  ],
  RJ: [
    { name: 'Jaipur', lat: 26.9124, lon: 75.7873 },
    { name: 'Jodhpur', lat: 26.2389, lon: 73.0243 },
    { name: 'Udaipur', lat: 24.5854, lon: 73.7125 },
  ],
  MP: [
    { name: 'Bhopal', lat: 23.2599, lon: 77.4126 },
    { name: 'Indore', lat: 22.7196, lon: 75.8577 },
    { name: 'Gwalior', lat: 26.2183, lon: 78.1828 },
  ],
  CG: [
    { name: 'Raipur', lat: 21.2514, lon: 81.6296 },
    { name: 'Bilaspur', lat: 22.0797, lon: 82.1391 },
  ],
  UP: [
    { name: 'Lucknow', lat: 26.8467, lon: 80.9462 },
    { name: 'Varanasi', lat: 25.3176, lon: 82.9739 },
    { name: 'Agra', lat: 27.1767, lon: 78.0081 },
    { name: 'Prayagraj', lat: 25.4358, lon: 81.8463 },
    { name: 'Kanpur', lat: 26.4499, lon: 80.3319 },
  ],
  UK: [
    { name: 'Dehradun', lat: 30.3165, lon: 78.0322 },
    { name: 'Haridwar', lat: 29.9457, lon: 78.1642 },
    { name: 'Haldwani', lat: 29.2183, lon: 79.5130 },
  ],
  HP: [
    { name: 'Shimla', lat: 31.1048, lon: 77.1734 },
    { name: 'Dharamshala', lat: 32.2190, lon: 76.3234 },
  ],
  PB: [
    { name: 'Chandigarh', lat: 30.7333, lon: 76.7794 },
    { name: 'Amritsar', lat: 31.6340, lon: 74.8723 },
    { name: 'Ludhiana', lat: 30.9010, lon: 75.8573 },
    { name: 'Jalandhar', lat: 31.3260, lon: 75.5762 },
  ],
  HR: [
    { name: 'Gurugram', lat: 28.4595, lon: 77.0266 },
    { name: 'Faridabad', lat: 28.4089, lon: 77.3178 },
    { name: 'Rohtak', lat: 28.8955, lon: 76.6066 },
  ],
  BR: [
    { name: 'Patna', lat: 25.5941, lon: 85.1376 },
    { name: 'Gaya', lat: 24.7914, lon: 85.0002 },
    { name: 'Muzaffarpur', lat: 26.1209, lon: 85.3647 },
  ],
  JH: [
    { name: 'Ranchi', lat: 23.3441, lon: 85.3096 },
    { name: 'Jamshedpur', lat: 22.8046, lon: 86.2029 },
  ],
  WB: [
    { name: 'Kolkata', lat: 22.5726, lon: 88.3639 },
    { name: 'Siliguri', lat: 26.7271, lon: 88.3953 },
    { name: 'Durgapur', lat: 23.5204, lon: 87.3119 },
  ],
  OD: [
    { name: 'Bhubaneswar', lat: 20.2961, lon: 85.8245 },
    { name: 'Cuttack', lat: 20.4625, lon: 85.8830 },
    { name: 'Puri', lat: 19.8135, lon: 85.8312 },
  ],
  AS: [
    { name: 'Guwahati', lat: 26.1445, lon: 91.7362 },
    { name: 'Dibrugarh', lat: 27.4728, lon: 94.9120 },
  ],
  TR: [
    { name: 'Agartala', lat: 23.8315, lon: 91.2868 },
  ],
  MN: [
    { name: 'Imphal', lat: 24.8170, lon: 93.9368 },
  ],
  AR: [
    { name: 'Itanagar', lat: 27.0844, lon: 93.6053 },
  ],
  ML: [
    { name: 'Shillong', lat: 25.5788, lon: 91.8933 },
  ],
  MZ: [
    { name: 'Aizawl', lat: 23.7271, lon: 92.7176 },
  ],
  NL: [
    { name: 'Kohima', lat: 25.6751, lon: 94.1086 },
    { name: 'Dimapur', lat: 25.9091, lon: 93.7266 },
  ],
  SK: [
    { name: 'Gangtok', lat: 27.3389, lon: 88.6065 },
  ],
  DL: [
    { name: 'New Delhi', lat: 28.6139, lon: 77.2090 },
  ],
  JK: [
    { name: 'Srinagar', lat: 34.0837, lon: 74.7973 },
    { name: 'Jammu', lat: 32.7266, lon: 74.8570 },
  ],
  LA: [
    { name: 'Leh', lat: 34.1526, lon: 77.5771 },
    { name: 'Kargil', lat: 34.5539, lon: 76.1349 },
  ],
  CH: [
    { name: 'Chandigarh', lat: 30.7333, lon: 76.7794 },
  ],
  PY: [
    { name: 'Puducherry', lat: 11.9416, lon: 79.8083 },
  ],
  DN: [
    { name: 'Daman', lat: 20.3974, lon: 72.8328 },
    { name: 'Silvassa', lat: 20.2739, lon: 73.0196 },
  ],
  AN: [
    { name: 'Port Blair', lat: 11.6234, lon: 92.7265 },
  ],
  LD: [
    { name: 'Kavaratti', lat: 10.5593, lon: 72.6358 },
  ],
};

function translateWeatherCondition(code: number, langCode: LanguageCode): string {
  const map: Record<LanguageCode, string[]> = {
    te: ['నిర్మలంగా ఉంది', 'కొద్దిగా మేఘావృతం', 'పొగమంచు', 'తేలికపాటి వర్షం', 'భారీ వర్షం', 'ఉరుములతో కూడిన జల్లులు'],
    hi: ['आसमान साफ है', 'हल्के बादल', 'कोहरा', 'हल्की बारिश', 'तेज़ बारिश', 'गरज के साथ बौछारें'],
    pa: ['ਆਸਮਾਨ ਸਾਫ਼ ਹੈ', 'ਹਲਕੇ ਬੱਦਲ', 'ਧੁੰਦ', 'ਹਲਕੀ ਬਾਰਿਸ਼', 'ਭਾਰੀ ਬਾਰਿਸ਼', 'ਗਰਜ ਨਾਲ ਛਿੱਟੇ'],
    gu: ['આકાશ સ્વચ્છ છે', 'આંશિક વાદળછાયું', 'ધુમ્મસ', 'હળવો વરસાદ', 'ભારે વરસાદ', 'ગાજવીજ સાથે વરસાદ'],
    en: ['Clear Sky', 'Partly Cloudy', 'Foggy', 'Light Rain', 'Heavy Rain', 'Thunderstorms'],
    ta: ['தெளிவான வானம்', 'பகுதி மேகமூட்டம்', 'பனிமூட்டம்', 'லேசான மழை', 'கனமழை', 'இடியுடன் கூடிய மழை'],
    kn: ['ಸ್ಪಷ್ಟ ಆಕಾಶ', 'ಭಾಗಶಃ ಮೋಡ', 'ಮಂಜು', 'ಹಗುರ ಮಳೆ', 'ಭಾರೀ ಮಳೆ', 'ಗುಡುಗು ಸಹಿತ ಮಳೆ'],
    ml: ['തെളിഞ്ഞ ആകാശം', 'ഭാഗിക മേഘാവൃതം', 'മൂടൽമഞ്ഞ്', 'നേരിയ മഴ', 'കനത്ത മഴ', 'ഇടിമിന്നലോടെ മഴ'],
    mr: ['स्वच्छ आकाश', 'अंशतः ढगाळ', 'धुके', 'हलका पाऊस', 'मुसळधार पाऊस', 'विजांसह पाऊस'],
    bn: ['পরিষ্কার আকাশ', 'আংশিক মেঘলা', 'কুয়াশা', 'হালকা বৃষ্টি', 'ভারী বৃষ্টি', 'বজ্রসহ বৃষ্টি'],
    or: ['ସଫା ଆକାଶ', 'ଆଂଶିକ ମେଘୁଆ', 'କୁହୁଡ଼ି', 'ହାଲୁକା ବର୍ଷା', 'ପ୍ରବଳ ବର୍ଷା', 'ବଜ୍ରପାତ ସହ ବର୍ଷା'],
    as: ['পৰিষ্কাৰ আকাশ', 'আংশিক ডাৱৰীয়া', 'কুঁৱলী', 'পাতল বৰষুণ', 'প্ৰবল বৰষুণ', 'ধুমুহা-বৰষুণ'],
    ur: ['صاف آسمان', 'جزوی ابر آلود', 'دھند', 'ہلکی بارش', 'موسلا دھار بارش', 'گرج چمک کے ساتھ بارش'],
  };
  const list = map[langCode] || map.en;
  if (code === 0) return list[0];
  if (code <= 3) return list[1];
  if (code <= 48) return list[2];
  if (code <= 67) return list[3];
  if (code <= 82) return list[4];
  return list[5];
}

export const Sidebar: React.FC<SidebarProps> = ({ posts, language = 'te', activeState, onSelectPost }) => {
  const langCode = String(language || 'te').toLowerCase() as LanguageCode;
  const effectiveState: StateCode = activeState || getStoredStateCode();
  const headlineFont = getHeadlineFontClass(langCode);
  const bodyFont = getBodyFontClass(langCode);

  const weatherCities = useMemo(
    () => CITIES_BY_STATE[effectiveState] || CITIES_BY_STATE.AP,
    [effectiveState]
  );

  // 1. Weather State
  const [selectedCity, setSelectedCity] = useState<WeatherCity>(weatherCities[0]);
  useEffect(() => {
    setSelectedCity(weatherCities[0]);
  }, [weatherCities]);

  const [temp, setTemp] = useState<number | null>(28);
  const [humidity, setHumidity] = useState<number | null>(62);
  const [windSpeed, setWindSpeed] = useState<number | null>(10);
  const [weatherCode, setWeatherCode] = useState<number>(0);
  const [weatherLoading, setWeatherLoading] = useState(false);

  // 2. Cartoon State & Lightbox
  const [cartoonModalOpen, setCartoonModalOpen] = useState(false);

  // 3. Poll State
  const [pollVoted, setPollVoted] = useState<number | null>(() => {
    const saved = localStorage.getItem('alfa_sidebar_poll_vote');
    return saved !== null ? Number(saved) : null;
  });
  const [pollVotes, setPollVotes] = useState({ 0: 64, 1: 36 });

  // Fetch Weather using Open-Meteo (Free, reliable, no key needed)
  useEffect(() => {
    let isMounted = true;
    async function fetchWeather() {
      try {
        setWeatherLoading(true);
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${selectedCity.lat}&longitude=${selectedCity.lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=Asia%2FKolkata`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('Weather fetch failed');
        const data = await res.json();
        if (!isMounted) return;

        const current = data.current;
        if (current) {
          setTemp(Math.round(current.temperature_2m));
          setHumidity(current.relative_humidity_2m);
          setWindSpeed(Math.round(current.wind_speed_10m));
          setWeatherCode(current.weather_code ?? 0);
        }
      } catch (e) {
        console.warn('Weather fetch error:', e);
      } finally {
        if (isMounted) setWeatherLoading(false);
      }
    }
    fetchWeather();
    return () => { isMounted = false; };
  }, [selectedCity]);

  const conditionText = translateWeatherCondition(weatherCode, langCode);

  const ui = langCode === 'te'
    ? {
        weather: 'వాతావరణం', weatherLoad: 'వాతావరణ సమాచారం లోడ్ అవుతోంది...',
        humidity: 'తేమ', wind: 'గాలి', windUnit: 'కి.మీ/గం', area: 'ప్రాంతం',
        cartoon: 'నేటి కార్టూన్', cartoonTag: 'ఆల్ఫా వ్యంగ్య చిత్రం', zoom: 'పెద్దదిగా చూడండి 🔍',
        defaultCartoonHead: 'నేటి రాజకీయ కార్టూన్', defaultCartoonPunch: 'ప్రజల నాడిని పట్టే వ్యంగ్యాస్త్రం!',
        shareWa: 'వాట్సాప్‌లో షేర్ చేయండి', mostRead: 'ఎక్కువగా చదివినవి',
        pollTitle: 'ఆల్ఫా ఒపీనియన్ పోల్', pollQ: 'రాష్ట్రంలో ప్రస్తుత అభివృద్ధి కార్యక్రమాల అమలుపై మీ అభిప్రాయం ఏమిటి?',
        opt0: 'చాలా సంతృప్తికరంగా ఉంది', opt1: 'ఇంకా మెరుగుపడాలి',
        pollThanks: 'ధన్యవాదాలు! మీ అభిప్రాయం విజయవంతంగా నమోదైంది.',
        appBannerTitle: 'క్షణ క్షణ వార్తల కోసం', appBannerDesc: 'ఆల్ఫా న్యూస్ ఆండ్రాయిడ్ యాప్‌ను డౌన్‌లోడ్ చేసుకోండి. వేగవంతమైన నోటిఫికేషన్లు పొందండి.',
        appBannerBtn: 'గూగుల్ ప్లే స్టోర్‌లో పొందండి', closeBtn: 'మూసివేయండి',
      }
    : langCode === 'hi'
      ? {
          weather: 'मौसम', weatherLoad: 'मौसम की जानकारी लोड हो रही है...',
          humidity: 'नमी', wind: 'हवा', windUnit: 'किमी/घं', area: 'क्षेत्र',
          cartoon: 'आज का कार्टून', cartoonTag: 'अल्फा व्यंग्य चित्र', zoom: 'बड़ा देखें 🔍',
          defaultCartoonHead: 'आज का राजनीतिक कार्टून', defaultCartoonPunch: 'समय की नब्ज़ पर तीखा व्यंग्य!',
          shareWa: 'WhatsApp पर शेयर करें', mostRead: 'सबसे ज़्यादा पढ़ी गई खबरें',
          pollTitle: 'अल्फा जनमत पोल', pollQ: 'आपके राज्य में विकास कार्यों की प्रगति से आप कितने संतुष्ट हैं?',
          opt0: 'बहुत संतोषजनक है', opt1: 'अभी और सुधार की आवश्यकता है',
          pollThanks: 'धन्यवाद! आपका मत सफलतापूर्वक दर्ज किया गया।',
          appBannerTitle: 'पल-पल की ताज़ा खबरों के लिए', appBannerDesc: 'अल्फा न्यूज़ एंड्रॉयड ऐप डाउनलोड करें और तुरंत नोटिफिकेशन पाएं।',
          appBannerBtn: 'Google Play से डाउनलोड करें', closeBtn: 'बंद करें',
        }
      : langCode === 'pa'
        ? {
            weather: 'ਮੌਸਮ', weatherLoad: 'ਮੌਸਮ ਦੀ ਜਾਣਕਾਰੀ ਲੋਡ ਹੋ ਰਹੀ ਹੈ...',
            humidity: 'ਨਮੀ', wind: 'ਹਵਾ', windUnit: 'ਕਿ.ਮੀ./ਘੰ', area: 'ਇਲਾਕਾ',
            cartoon: 'ਅੱਜ ਦਾ ਕਾਰਟੂਨ', cartoonTag: 'ਅਲਫ਼ਾ ਵਿਅੰਗ ਚਿੱਤਰ', zoom: 'ਵੱਡਾ ਦੇਖੋ 🔍',
            defaultCartoonHead: 'ਅੱਜ ਦਾ ਸਿਆਸੀ ਕਾਰਟੂਨ', defaultCartoonPunch: 'ਸਮੇਂ ਦੀ ਨਬਜ਼ ‘ਤੇ ਤਿੱਖਾ ਵਿਅੰਗ!',
            shareWa: 'WhatsApp ‘ਤੇ ਸ਼ੇਅਰ ਕਰੋ', mostRead: 'ਸਭ ਤੋਂ ਵੱਧ ਪੜ੍ਹੀਆਂ ਖ਼ਬਰਾਂ',
            pollTitle: 'ਅਲਫ਼ਾ ਓਪੀਨੀਅਨ ਪੋਲ', pollQ: 'ਰਾਜ ਵਿੱਚ ਮੌਜੂਦਾ ਵਿਕਾਸ ਕਾਰਜਾਂ ਬਾਰੇ ਤੁਹਾਡੀ ਕੀ ਰਾਏ ਹੈ?',
            opt0: 'ਬਹੁਤ ਤਸੱਲੀਬਖਸ਼ ਹੈ', opt1: 'ਹੋਰ ਸੁਧਾਰ ਦੀ ਲੋੜ ਹੈ',
            pollThanks: 'ਧੰਨਵਾਦ! ਤੁਹਾਡੀ ਵੋਟ ਸਫਲਤਾਪੂਰਵਕ ਦਰਜ ਹੋ ਗਈ ਹੈ।',
            appBannerTitle: 'ਪਲ-ਪਲ ਦੀਆਂ ਤਾਜ਼ਾ ਖ਼ਬਰਾਂ ਲਈ', appBannerDesc: 'ਅਲਫ਼ਾ ਨਿਊਜ਼ ਐਂਡਰਾਇਡ ਐਪ ਡਾਊਨਲੋਡ ਕਰੋ ਅਤੇ ਤੁਰੰਤ ਨੋਟੀਫਿਕੇਸ਼ਨ ਪ੍ਰਾਪਤ ਕਰੋ।',
            appBannerBtn: 'Google Play ‘ਤੇ ਡਾਊਨਲੋਡ ਕਰੋ', closeBtn: 'ਬੰਦ ਕਰੋ',
          }
        : langCode === 'gu'
          ? {
              weather: 'હવામાન', weatherLoad: 'હવામાનની માહિતી લોડ થઈ રહી છે...',
              humidity: 'ભેજ', wind: 'પવન', windUnit: 'કિમી/ક', area: 'વિસ્તાર',
              cartoon: 'આજનું કાર્ટૂન', cartoonTag: 'આલ્ફા વ્યંગચિત્ર', zoom: 'મોટું જુઓ 🔍',
              defaultCartoonHead: 'આજનું રાજકીય કાર્ટૂન', defaultCartoonPunch: 'સમયની નાડી પર સચોટ વ્યંગ!',
              shareWa: 'WhatsApp પર શેર કરો', mostRead: 'સૌથી વધુ વંચાયેલા સમાચાર',
              pollTitle: 'આલ્ફા ઓપિનિયન પોલ', pollQ: 'રાજ્યના હાલના વિકાસ કાર્યો અંગે તમારો અભિપ્રાય શું છે?',
              opt0: 'ખૂબ સંતોષકારક છે', opt1: 'હજુ વધુ સુધારાની જરૂર છે',
              pollThanks: 'આભાર! તમારો મત સફળતાપૂર્વક નોંધાયો છે.',
              appBannerTitle: 'પળેપળના તાજા સમાચાર માટે', appBannerDesc: 'આલ્ફા ન્યૂઝ એન્ડ્રોઇડ એપ ડાઉનલોડ કરો અને ઝડપી નોટિફિકેશન મેળવો.',
              appBannerBtn: 'Google Play પરથી મેળવો', closeBtn: 'બંધ કરો',
            }
          : {
              weather: 'Weather', weatherLoad: 'Loading weather...',
              humidity: 'Humidity', wind: 'Wind', windUnit: 'km/h', area: 'Area',
              cartoon: 'Daily Cartoon', cartoonTag: 'Editorial Illustration', zoom: 'Expand View 🔍',
              defaultCartoonHead: 'Political Cartoon of the Day', defaultCartoonPunch: 'Sharp editorial satire on current affairs.',
              shareWa: 'Share on WhatsApp', mostRead: 'Trending & Most Read',
              pollTitle: 'Alfa Opinion Poll', pollQ: 'How satisfied are you with the pace of development in your state?',
              opt0: 'Very Satisfied', opt1: 'Needs Improvement',
              pollThanks: 'Thank you! Your vote has been recorded.',
              appBannerTitle: 'Stay Updated Instantly', appBannerDesc: 'Download the Alfa News Android app for breaking local alerts.',
              appBannerBtn: 'Get it on Google Play', closeBtn: 'Close',
            };

  // Find latest cartoon post with a real generated image first (fall back to any cartoon post)
  const isCartoonPost = (p: NewsPost) => p.type === 'cartoon' || p.category === 'కార్టూన్' || p.categories?.includes('కార్టూన్');
  const cartoonPost =
    posts.find((p) => isCartoonPost(p) && Boolean((p.mediaUrl || p.mediaUrls?.[0] || '').trim())) ||
    posts.find(isCartoonPost);
  const rawCartoonImg = (cartoonPost?.mediaUrl || cartoonPost?.mediaUrls?.[0] || '').trim();
  const cartoonImg = rawCartoonImg
    ? getOptimizedImageUrl(rawCartoonImg, 720)
    : 'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?w=800&auto=format&fit=crop&q=60';
  const cartoonHeadline = (cartoonPost ? getLocalizedText(cartoonPost.headline, langCode) : '') || ui.defaultCartoonHead;
  const cartoonPunchline =
    (cartoonPost ? (getLocalizedText(cartoonPost.fullStory, langCode) || getLocalizedText(cartoonPost.content, langCode)) : '') ||
    ui.defaultCartoonPunch;

  // Trending / Most read posts
  const trendingPosts = [...posts]
    .sort((a, b) => ((b as any).views || b.likes || 0) - ((a as any).views || a.likes || 0))
    .slice(0, 5);

  const handleVote = (optionIndex: number) => {
    if (pollVoted !== null) return;
    setPollVoted(optionIndex);
    localStorage.setItem('alfa_sidebar_poll_vote', String(optionIndex));
    setPollVotes((prev: any) => ({
      ...prev,
      [optionIndex]: (prev[optionIndex] || 0) + 1,
    }));
  };

  const handleShareCartoon = (e: React.MouseEvent) => {
    e.stopPropagation();
    const text = `*${t(langCode, 'app_name')}: ${cartoonHeadline}*\n${cartoonPunchline}\n\nhttps://alfa-news-31bf7.web.app`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <aside className="w-full space-y-6">
      {/* 1. WEATHER WIDGET */}
      <div className="bg-gradient-to-br from-sky-600 via-blue-700 to-indigo-800 text-white rounded-2xl p-5 shadow-sm overflow-hidden relative">
        <div className="flex items-center justify-between mb-3 border-b border-white/20 pb-2">
          <div className={`flex items-center gap-1.5 ${headlineFont} text-base font-bold`}>
            <CloudSun className="w-5 h-5 text-yellow-300" />
            <span>{ui.weather}</span>
          </div>

          {/* City Selector */}
          <select
            value={selectedCity.name}
            onChange={(e) => {
              const found = weatherCities.find((c) => c.name === e.target.value);
              if (found) setSelectedCity(found);
            }}
            className={`bg-black/30 text-white text-xs ${headlineFont} px-2.5 py-1 rounded-lg border border-white/30 focus:outline-none cursor-pointer`}
          >
            {weatherCities.map((c) => (
              <option key={c.name} value={c.name} className={`text-gray-900 ${headlineFont}`}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {weatherLoading ? (
          <div className={`py-6 text-center text-xs ${bodyFont} text-sky-200`}>
            {ui.weatherLoad}
          </div>
        ) : (
          <div className="flex items-center justify-between pt-1">
            <div>
              <div className="flex items-baseline gap-1">
                <span className="font-poppins text-4xl sm:text-5xl font-bold tracking-tight">
                  {temp ?? 28}°
                </span>
                <span className="text-sm font-poppins text-sky-200">C</span>
              </div>
              <p className={`${bodyFont} text-sm font-semibold text-sky-100 mt-1`}>
                {conditionText}
              </p>
            </div>

            <div className={`space-y-1.5 text-xs ${bodyFont} text-sky-100 border-l border-white/20 pl-3`}>
              <div className="flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-sky-300" />
                <span>{ui.humidity}: {humidity}%</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Wind className="w-3.5 h-3.5 text-sky-300" />
                <span>{ui.wind}: {windSpeed} {ui.windUnit}</span>
              </div>
              <div className="text-[11px] text-sky-200/80 mt-1">
                {ui.area}: {selectedCity.name}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. DAILY EDITORIAL CARTOON */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-amber-500 text-white px-4 py-2.5 flex items-center justify-between">
          <div className={`flex items-center gap-1.5 ${headlineFont} text-base`}>
            <ImageIcon className="w-4 h-4 text-white" />
            <span>{ui.cartoon}</span>
          </div>
          <span className={`text-xs ${bodyFont} text-amber-100 bg-amber-600/60 px-2 py-0.5 rounded`}>
            {ui.cartoonTag}
          </span>
        </div>

        <div className="p-4">
          <div
            onClick={() => setCartoonModalOpen(true)}
            className="relative rounded-xl overflow-hidden cursor-pointer group bg-gray-100 aspect-[4/3] border border-gray-200"
          >
            <img
              src={cartoonImg}
              alt={cartoonHeadline}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <span className={`bg-white text-gray-900 ${headlineFont} text-xs px-3 py-1.5 rounded-lg shadow`}>
                {ui.zoom}
              </span>
            </div>
          </div>

          <div className="mt-3">
            <h4 className={`${headlineFont} text-sm text-gray-900 leading-snug`}>
              {cartoonHeadline}
            </h4>
            <p className={`${bodyFont} text-xs text-gray-600 mt-1 line-clamp-2 italic`}>
              "{cartoonPunchline}"
            </p>
          </div>

          <button
            onClick={handleShareCartoon}
            className={`w-full mt-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs ${headlineFont} py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 shadow-sm transition-colors`}
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{ui.shareWa}</span>
          </button>
        </div>
      </div>

      {/* 3. TRENDING / MOST READ */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-2 border-b-2 border-red-600 pb-2 mb-3">
          <Flame className="w-5 h-5 text-red-600 fill-red-600" />
          <h3 className={`${headlineFont} text-lg text-gray-900`}>
            {ui.mostRead}
          </h3>
        </div>

        <div className="divide-y divide-gray-100">
          {trendingPosts.map((post, idx) => {
            const hLine = getLocalizedText(post.headline, langCode);
            const rawImg = post.mediaUrl || post.mediaUrls?.[0];
            const img = rawImg ? getOptimizedImageUrl(rawImg, 200) : '';
            return (
              <div
                key={post.id}
                onClick={() => onSelectPost(post)}
                className="py-3 flex items-start gap-3 group cursor-pointer"
              >
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-poppins shrink-0 mt-0.5 ${
                  idx === 0 ? 'bg-red-600 text-white' : idx === 1 ? 'bg-amber-500 text-white' : 'bg-gray-100 text-gray-600'
                }`}>
                  {idx + 1}
                </span>

                <div className="flex-1 min-w-0">
                  <h4 className={`${headlineFont} text-sm text-gray-900 group-hover:text-red-600 line-clamp-2 leading-snug`}>
                    {hLine}
                  </h4>
                  <div className={`flex items-center gap-2 text-[11px] text-gray-500 ${bodyFont} mt-1`}>
                    <span>{formatRelativeTime(post.timestamp, langCode)}</span>
                    {post.location && (
                      <>
                        <span>•</span>
                        <span>{post.location}</span>
                      </>
                    )}
                  </div>
                </div>

                {img && (
                  <img
                    src={img}
                    alt=""
                    className="w-14 h-12 object-cover object-top rounded-lg shrink-0 group-hover:opacity-90"
                    onError={(e: any) => { e.target.style.display = 'none'; }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. LIVE OPINION POLL */}
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-2xl p-5 shadow-sm border border-slate-700">
        <div className={`flex items-center gap-2 text-yellow-400 ${headlineFont} text-base mb-2`}>
          <HelpCircle className="w-5 h-5 text-yellow-400" />
          <span>{ui.pollTitle}</span>
        </div>

        <p className={`${headlineFont} text-sm text-gray-100 leading-snug mb-4`}>
          {ui.pollQ}
        </p>

        <div className="space-y-2.5">
          {[
            { id: 0, text: ui.opt0, percent: pollVotes[0] },
            { id: 1, text: ui.opt1, percent: pollVotes[1] },
          ].map((opt) => {
            const isSelected = pollVoted === opt.id;
            return (
              <button
                key={opt.id}
                onClick={() => handleVote(opt.id)}
                disabled={pollVoted !== null}
                className={`w-full text-left p-3 rounded-xl border transition-all relative overflow-hidden ${
                  isSelected
                    ? 'border-yellow-400 bg-yellow-400/10'
                    : 'border-slate-700 hover:border-slate-500 bg-slate-800/80'
                }`}
              >
                {pollVoted !== null && (
                  <div
                    className="absolute inset-y-0 left-0 bg-yellow-400/20 transition-all duration-700 pointer-events-none"
                    style={{ width: `${opt.percent}%` }}
                  ></div>
                )}

                <div className={`relative z-10 flex items-center justify-between text-xs sm:text-sm ${headlineFont}`}>
                  <span className="flex items-center gap-1.5">
                    {isSelected && <CheckCircle className="w-4 h-4 text-yellow-400" />}
                    {opt.text}
                  </span>
                  {pollVoted !== null && (
                    <span className="font-poppins text-yellow-400">
                      {opt.percent}%
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {pollVoted !== null && (
          <p className={`text-[11px] text-gray-400 ${bodyFont} mt-3 text-center`}>
            {ui.pollThanks}
          </p>
        )}
      </div>

      {/* 5. MOBILE APP DOWNLOAD BANNER */}
      <div className="bg-gradient-to-r from-red-600 to-rose-700 text-white rounded-2xl p-5 shadow-md text-center relative overflow-hidden">
        <img src="/app_icon.png" alt="Alfa News App" className="w-12 h-12 rounded-2xl mx-auto mb-2 shadow-sm object-cover border border-white/20" />
        <h4 className={`${headlineFont} text-lg`}>
          {ui.appBannerTitle}
        </h4>
        <p className={`${bodyFont} text-xs text-red-100 mt-1 mb-4`}>
          {ui.appBannerDesc}
        </p>
        <a
          href={getPreferredPlayStoreUrl()}
          onClick={(e) => {
            e.preventDefault();
            openNativePlayStore();
          }}
          className={`inline-flex items-center gap-2 bg-white text-red-700 hover:bg-yellow-300 hover:text-red-900 ${headlineFont} text-xs px-4 py-2.5 rounded-xl shadow transition-transform hover:scale-105 cursor-pointer`}
        >
          <span>{ui.appBannerBtn}</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* 6. SIDEBAR ADSENSE AD (300x250) */}
      <PortalAdBanner
        slot="9154425628"
        format="rectangle"
        variant="sidebar"
      />

      {/* CARTOON FULL LIGHTBOX MODAL */}
      {cartoonModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setCartoonModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full overflow-hidden shadow-2xl p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className={`${headlineFont} text-lg text-gray-900`}>
                {cartoonHeadline}
              </h3>
              <button
                onClick={() => setCartoonModalOpen(false)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-700"
              >
                ✕
              </button>
            </div>

            <div className="my-4 max-h-[70vh] overflow-auto rounded-xl bg-gray-100">
              <img src={cartoonImg} alt={cartoonHeadline} className="w-full h-auto object-contain" />
            </div>

            <p className={`${bodyFont} text-sm text-gray-700 italic border-l-4 border-amber-500 pl-3 py-1`}>
              "{cartoonPunchline}"
            </p>

            <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
              <button
                onClick={handleShareCartoon}
                className={`bg-emerald-600 hover:bg-emerald-700 text-white ${headlineFont} text-xs px-4 py-2 rounded-lg flex items-center gap-1.5`}
              >
                <Share2 className="w-3.5 h-3.5" />
                {ui.shareWa}
              </button>
              <button
                onClick={() => setCartoonModalOpen(false)}
                className={`bg-gray-200 hover:bg-gray-300 text-gray-800 ${headlineFont} text-xs px-4 py-2 rounded-lg`}
              >
                {ui.closeBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};

export default Sidebar;
