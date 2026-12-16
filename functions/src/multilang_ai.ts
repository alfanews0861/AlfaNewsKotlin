import * as admin from "firebase-admin";
import { Type } from "@google/genai";
import { runWithAIFallback, parseAIJson, formatIntoParagraphs } from "./utils";
import { normalizeCategory, normalizeCategories } from "./categories";
import {
    COLLECTION_TO_DEFAULT_LANG,
    EDITIONS,
    LanguageCode,
    NewsCollectionName,
    StateCode,
    resolveStateCode,
    validateLanguageForState,
} from "./editions";

export type ExpansionLanguage =
    | "hi" | "pa" | "gu" | "en"
    | "ta" | "kn" | "ml" | "mr" | "bn" | "or" | "as" | "ur";

export interface LocalizedEditorialCopy {
    reviewingStatus: string;
    rejectedStatus: string;
    processingVideoStatus: string;
    publishedStatus: string;
    duplicateRejection: string;
    youtubeSafetyRejection: string;
    unsafeImageRejection: string;
    serverBusyError: string;
    genericError: string;
    videoLabel: string;
    reporterLabel: string;
    locationLabel: string;
    peopleLabel: string;
    orgsLabel: string;
    areasLabel: string;
    downloadAppLine: string;
    blurredNote: string;
}

const LANGUAGE_EDITORIAL_COPY: Record<string, LocalizedEditorialCopy> = {
    te: {
        reviewingStatus: "సబ్ ఎడిటర్లు వార్తను సమీక్షిస్తున్నారు...",
        rejectedStatus: "వార్త ఆమోదించబడలేదు",
        processingVideoStatus: "వీడియో ప్రాసెస్ అవుతోంది...",
        publishedStatus: "వార్త ప్రచురించబడింది",
        duplicateRejection: "ఈ మండలంలో గత కొన్ని గంటల్లో ఈ వార్తాంశం ఇప్పటికే ప్రచురించబడింది.",
        youtubeSafetyRejection: "యూట్యూబ్ కమ్యూనిటీ నిబంధనల ప్రకారం తీవ్ర రక్తపాతం లేదా భయానక దృశ్యాలు అనుమతించబడవు.",
        unsafeImageRejection: "అసభ్యకరమైన లేదా చట్టవ్యతిరేక చిత్రం గుర్తించబడింది",
        serverBusyError: "సర్వర్ రద్దీ వల్ల మీ వార్త పబ్లిష్ కాలేదు. ఒక గంట తర్వాత చూడండి, మీ వార్త పబ్లిష్ అయ్యి ఉంటుంది.",
        genericError: "సాంకేతిక అంతరాయం వల్ల ప్రచురణ ప్రక్రియ తాత్కాలికంగా నిలిచింది. డెస్క్ దీనిని మళ్ళీ పరిశీలిస్తుంది.",
        videoLabel: "వీడియో వార్త",
        reporterLabel: "రిపోర్టర్",
        locationLabel: "స్థలం",
        peopleLabel: "వ్యక్తులు",
        orgsLabel: "సంస్థలు",
        areasLabel: "ప్రాంతాలు",
        downloadAppLine: "మరిన్ని తాజా వార్తల కోసం ఆల్ఫా న్యూస్ యాప్ ని ఇప్పుడే డౌన్లోడ్ చేసుకోండి",
        blurredNote: "[గమనిక: ఈ వీడియోలోని సున్నితమైన ప్రమాద దృశ్యాలు నిబంధనల ప్రకారం బ్లర్ చేయబడ్డాయి / Sensitive scenes blurred]",
    },
    hi: {
        reviewingStatus: "सब-एडिटर खबर की समीक्षा कर रहे हैं...",
        rejectedStatus: "खबर स्वीकृत नहीं की गई",
        processingVideoStatus: "वीडियो प्रोसेस हो रहा है...",
        publishedStatus: "खबर प्रकाशित हो गई",
        duplicateRejection: "आपके क्षेत्र में पिछले कुछ घंटों में यह खबर पहले ही प्रकाशित हो चुकी है।",
        youtubeSafetyRejection: "YouTube समुदाय दिशानिर्देशों के अनुसार अत्यधिक हिंसा या भयावह दृश्य अनुमत नहीं हैं।",
        unsafeImageRejection: "अनुचित या नियम विरुद्ध छवि पाई गई।",
        serverBusyError: "सर्वर व्यस्त होने के कारण खबर प्रकाशन में समय लग रहा है। कृपया कुछ देर बाद देखें, डेस्क इसे पुनः जांच रही है।",
        genericError: "तकनीकी कारण से प्रकाशन अस्थायी रूप से रुका है। संपादकीय डेस्क इसकी पुनः समीक्षा करेगी।",
        videoLabel: "वीडियो समाचार",
        reporterLabel: "रिपोర్टर",
        locationLabel: "स्थान",
        peopleLabel: "व्यक्ति",
        orgsLabel: "संस्थान",
        areasLabel: "क्षेत्र",
        downloadAppLine: "अपने क्षेत्र की ताज़ा खबरों के लिए अभी Alfa News ऐप डाउनलोड करें",
        blurredNote: "[नोट: दिशानिर्देशों के अनुसार इस वीडियो के संवेदनशील दृश्य धुंधले (Blur) किए गए हैं / Sensitive scenes blurred]",
    },
    pa: {
        reviewingStatus: "ਸਬ-ਐਡੀਟਰ ਖ਼ਬਰ ਦੀ ਸਮੀਖਿਆ ਕਰ ਰਹੇ ਹਨ...",
        rejectedStatus: "ਖ਼ਬਰ ਮਨਜ਼ੂਰ ਨਹੀਂ ਕੀਤੀ ਗਈ",
        processingVideoStatus: "ਵੀਡੀਓ ਪ੍ਰੋਸੈਸ ਹੋ ਰਿਹਾ ਹੈ...",
        publishedStatus: "ਖ਼ਬਰ ਪ੍ਰਕਾਸ਼ਿਤ ਹੋ ਗਈ",
        duplicateRejection: "ਤੁਹਾਡੇ ਖੇਤਰ ਵਿੱਚ ਪਿਛਲੇ ਕੁਝ ਘੰਟਿਆਂ ਦੌਰਾਨ ਇਹ ਖ਼ਬਰ ਪਹਿਲਾਂ ਹੀ ਪ੍ਰਕਾਸ਼ਿਤ ਹੋ ਚੁੱਕੀ ਹੈ।",
        youtubeSafetyRejection: "YouTube ਭਾਈਚਾਰਕ ਦਿਸ਼ਾ-ਨਿਰਦੇਸ਼ਾਂ ਅਨੁਸਾਰ ਬਹੁਤ ਜ਼ਿਆਦਾ ਹਿੰਸਾ ਜਾਂ ਭਿਆਨਕ ਦ੍ਰਿਸ਼ਾਂ ਦੀ ਇਜਾਜ਼ਤ ਨਹੀਂ ਹੈ।",
        unsafeImageRejection: "ਅਣਉਚਿਤ ਜਾਂ ਨਿਯਮਾਂ ਦੇ ਵਿਰੁੱਧ ਤਸਵੀਰ ਪਾਈ ਗਈ।",
        serverBusyError: "ਸਰਵਰ ਰੁੱਝੇ ਹੋਣ ਕਾਰਨ ਪ੍ਰਕਾਸ਼ਨ ਵਿੱਚ ਦੇਰੀ ਹੋ ਰਹੀ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਕੁਝ ਸਮੇਂ ਬਾਅਦ ਦੇਖੋ।",
        genericError: "ਤਕਨੀਕੀ ਕਾਰਨ ਕਰਕੇ ਪ੍ਰਕਾਸ਼ਨ ਅਸਥਾਈ ਤੌਰ 'ਤੇ ਰੁਕਿਆ ਹੈ। ਸੰਪਾਦਕੀ ਡੈਸਕ ਮੁੜ ਸਮੀਖਿਆ ਕਰੇਗੀ।",
        videoLabel: "ਵੀਡੀਓ ਖ਼ਬਰ",
        reporterLabel: "ਰਿਪੋਰਟਰ",
        locationLabel: "ਸਥਾਨ",
        peopleLabel: "ਵਿਅਕਤੀ",
        orgsLabel: "ਸੰਸਥਾਵਾਂ",
        areasLabel: "ਖੇਤਰ",
        downloadAppLine: "ਤਾਜ਼ਾ ਖੇਤਰੀ ਖ਼ਬਰਾਂ ਲਈ ਹੁਣੇ Alfa News ਐਪ ਡਾਊਨਲੋਡ ਕਰੋ",
        blurredNote: "[ਨੋਟ: ਦਿਸ਼ਾ-ਨਿਰਦੇਸ਼ਾਂ ਅਨੁਸਾਰ ਇਸ ਵੀਡੀਓ ਦੇ ਸੰਵੇਦਨਸ਼ੀਲ ਦ੍ਰਿਸ਼ ਬਲਰ ਕੀਤੇ ਗਏ ਹਨ / Sensitive scenes blurred]",
    },
    gu: {
        reviewingStatus: "સબ-એડિટર સમાચારની સમીક્ષા કરી રહ્યા છે...",
        rejectedStatus: "સમાચાર મંજૂર થયા નથી",
        processingVideoStatus: "વીડિયો પ્રોસેસ થઈ રહ્યો છે...",
        publishedStatus: "સમાચાર પ્રકાશિત થયા",
        duplicateRejection: "તમારા વિસ્તારમાં છેલ્લા કેટલાક કલાકોમાં આ સમાચાર પહેલાથી જ પ્રકાશિત થઈ ચૂક્યા છે.",
        youtubeSafetyRejection: "YouTube સમુદાય માર્ગદર્શિકા અનુસાર અત્યંત હિંસક કે ભયાનક દ્રશ્યોની મંજૂરી નથી.",
        unsafeImageRejection: "અયોગ્ય અથવા નિયમ વિરુદ્ધ છબી મળી આવી.",
        serverBusyError: "સર્વર વ્યસ્ત હોવાને કારણે પ્રકાશનમાં વિલંબ થઈ રહ્યો છે. કૃપા કરીને થોડી વાર પછી જુઓ.",
        genericError: "ટેકનિકલ કારણસર પ્રકાશન અટક્યું છે. સંપાદકીય ડેસ્ક તેની ફરી સમીક્ષા કરશે.",
        videoLabel: "વીડિયો સમાચાર",
        reporterLabel: "રિપોર્ટર",
        locationLabel: "સ્થળ",
        peopleLabel: "વ્યક્તિઓ",
        orgsLabel: "સંસ્થાઓ",
        areasLabel: "વિસ્તારો",
        downloadAppLine: "તાજા પ્રાદેશિક સમાચાર માટે હમણાં જ Alfa News એપ ડાઉનલોડ કરો",
        blurredNote: "[નોંધ: માર્ગદર્શિકા અનુસાર આ વીડિયોના સંવેદનશીલ દ્રશ્યો બ્લર કરવામાં આવ્યા છે / Sensitive scenes blurred]",
    },
    ta: {
        reviewingStatus: "துணை ஆசிரியர்கள் செய்தியை மதிப்பாய்வு செய்கிறார்கள்...",
        rejectedStatus: "செய்தி ஏற்கப்படவில்லை",
        processingVideoStatus: "வீடியோ தயாராகிறது...",
        publishedStatus: "செய்தி வெளியிடப்பட்டது",
        duplicateRejection: "உங்கள் பகுதியில் கடந்த சில மணி நேரங்களில் இந்த செய்தி ஏற்கனவே வெளியிடப்பட்டுள்ளது.",
        youtubeSafetyRejection: "யூடியூப் விதிமுறைகளின்படி தீவிர வன்முறை அல்லது அதிர்ச்சியூட்டும் காட்சிகள் அனுமதிக்கப்படாது.",
        unsafeImageRejection: "பொருத்தமற்ற அல்லது விதிமீறல் படம் கண்டறியப்பட்டது.",
        serverBusyError: "சர்வர் நெரிசல் காரணமாக வெளியீடு தாமதமாகிறது. சற்று நேரத்தில் மீண்டும் பார்க்கவும்.",
        genericError: "தொழில்நுட்ப காரணத்தால் வெளியீடு தற்காலிகமாக நிறுத்தப்பட்டுள்ளது. செய்தி மேசை மீண்டும் சரிபார்க்கும்.",
        videoLabel: "வீடியோ செய்தி",
        reporterLabel: "செய்தியாளர்",
        locationLabel: "இடம்",
        peopleLabel: "நபர்கள்",
        orgsLabel: "நிறுவனங்கள்",
        areasLabel: "பகுதிகள்",
        downloadAppLine: "உடனுக்குடன் உள்ளூர் மற்றும் தேசிய செய்திகளுக்கு Alfa News செயலியைப் பதிவிறக்கவும்",
        blurredNote: "[குறிப்பு: வழிகாட்டுதலின்படி இந்த வீடியோவின் உணர்திறன் காட்சிகள் மங்கலாக்கப்பட்டுள்ளன]",
    },
    kn: {
        reviewingStatus: "ಉಪ ಸಂಪಾದಕರು ಸುದ್ದಿಯನ್ನು ಪರಿಶೀಲಿಸುತ್ತಿದ್ದಾರೆ...",
        rejectedStatus: "ಸುದ್ದಿ ಅನುಮೋದನೆಯಾಗಿಲ್ಲ",
        processingVideoStatus: "ವೀಡಿಯೊ ಸಿದ್ಧವಾಗುತ್ತಿದೆ...",
        publishedStatus: "ಸುದ್ದಿ ಪ್ರಕಟವಾಗಿದೆ",
        duplicateRejection: "ನಿಮ್ಮ ಪ್ರದೇಶದಲ್ಲಿ ಕಳೆದ ಕೆಲವು ಗಂಟೆಗಳಲ್ಲಿ ಈ ಸುದ್ದಿ ಈಗಾಗಲೇ ಪ್ರಕಟವಾಗಿದೆ.",
        youtubeSafetyRejection: "YouTube ಸಮುದಾಯ ಮಾರ್ಗಸೂಚಿಗಳ ಪ್ರಕಾರ ತೀವ್ರ ಹಿಂಸಾಚಾರ ಅಥವಾ ಭಯಾನಕ ದೃಶ್ಯಗಳಿಗೆ ಅನುಮತಿ ಇಲ್ಲ.",
        unsafeImageRejection: "ಅಸಭ್ಯ ಅಥವಾ ನಿಯಮಬಾಹಿರ ಚಿತ್ರ ಕಂಡುಬಂದಿದೆ.",
        serverBusyError: "ಸರ್ವರ್ ದಟ್ಟಣೆಯಿಂದ ಪ್ರಕಟಣೆ ವಿಳಂಬವಾಗಿದೆ. ದಯವಿಟ್ಟು ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪರಿಶೀಲಿಸಿ.",
        genericError: "ತಾಂತ್ರಿಕ ಕಾರಣದಿಂದ ಪ್ರಕಟಣೆ ತಾತ್ಕಾಲಿಕವಾಗಿ ನಿಂತಿದೆ. ಸಂಪಾದಕೀಯ ತಂಡ ಮರುಪರಿಶೀಲಿಸುತ್ತದೆ.",
        videoLabel: "ವೀಡಿಯೊ ಸುದ್ದಿ",
        reporterLabel: "ವರದಿಗಾರ",
        locationLabel: "ಸ್ಥಳ",
        peopleLabel: "ವ್ಯಕ್ತಿಗಳು",
        orgsLabel: "ಸಂಸ್ಥೆಗಳು",
        areasLabel: "ಪ್ರದೇಶಗಳು",
        downloadAppLine: "ತಾಜಾ ಸ್ಥಳೀಯ ಮತ್ತು ರಾಷ್ಟ್ರೀಯ ಸುದ್ದಿಗಳಿಗಾಗಿ ಈಗಲೇ Alfa News ಆ್ಯಪ್ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ",
        blurredNote: "[ಸೂಚನೆ: ಮಾರ್ಗಸೂಚಿಗಳ ಪ್ರಕಾರ ಈ ವೀಡಿಯೊದ ಸೂಕ್ಷ್ಮ ದೃಶ್ಯಗಳನ್ನು ಮಸುಕುಗೊಳಿಸಲಾಗಿದೆ]",
    },
    ml: {
        reviewingStatus: "സബ് എഡിറ്റർമാർ വാർത്ത പരിശോധിക്കുന്നു...",
        rejectedStatus: "വാർത്ത അംഗീകരിച്ചിട്ടില്ല",
        processingVideoStatus: "വീഡിയോ തയ്യാറാകുന്നു...",
        publishedStatus: "വാർത്ത പ്രസിദ്ധീകരിച്ചു",
        duplicateRejection: "നിങ്ങളുടെ പ്രദേശത്ത് കഴിഞ്ഞ കുറച്ച് മണിക്കൂറുകളിൽ ഈ വാർത്ത ഇതിനകം പ്രസിദ്ധീകരിച്ചിട്ടുണ്ട്.",
        youtubeSafetyRejection: "YouTube മാർഗ്ഗനിർദ്ദേശങ്ങൾ പ്രകാരം അക്രമാസക്തമായ ദൃശ്യങ്ങൾ അനുവദനീയമല്ല.",
        unsafeImageRejection: "അനുചിതമായ ചിത്രം കണ്ടെത്തി.",
        serverBusyError: "സെർവർ തിരക്ക് കാരണം പ്രസിദ്ധീകരണം വൈകുന്നു. അല്പസമയത്തിന് ശേഷം വീണ്ടും പരിശോധിക്കുക.",
        genericError: "സാങ്കേതിക തടസ്സം കാരണം പ്രസിദ്ധീകരണം താൽക്കാലികമായി നിർത്തി. ന്യൂസ് ഡെസ്ക് വീണ്ടും പരിശോധിക്കും.",
        videoLabel: "വീഡിയോ വാർത്ത",
        reporterLabel: "റിപ്പോർട്ടർ",
        locationLabel: "സ്ഥലം",
        peopleLabel: "വ്യക്തികൾ",
        orgsLabel: "സ്ഥാപനങ്ങൾ",
        areasLabel: "പ്രദേശങ്ങൾ",
        downloadAppLine: "പുതിയ പ്രാദേശിക വാർത്തകൾക്കായി ഇപ്പോൾ തന്നെ Alfa News ആപ്പ് ഡൗൺലോഡ് ചെയ്യുക",
        blurredNote: "[കുറിപ്പ്: മാർഗ്ഗനിർദ്ദേശങ്ങൾ പ്രകാരം സെൻസിറ്റീവ് ദൃശ്യങ്ങൾ മങ്ങിച്ചിരിക്കുന്നു]",
    },
    mr: {
        reviewingStatus: "उपसंपादक बातमीची पडताळणी करत आहेत...",
        rejectedStatus: "बातमी मंजूर झाली नाही",
        processingVideoStatus: "व्हिडिओ प्रक्रिया सुरू आहे...",
        publishedStatus: "बातमी प्रसिद्ध झाली",
        duplicateRejection: "तुमच्या परिसरात गेल्या काही तासांत ही बातमी आधीच प्रसिद्ध झाली आहे.",
        youtubeSafetyRejection: "YouTube मार्गदर्शक तत्त्वांनुसार अतिहिंसक किंवा भयावह दृश्ये परवानगीयोग्य नाहीत.",
        unsafeImageRejection: "अयोग्य किंवा नियमबाह्य छायाचित्र आढळले.",
        serverBusyError: "सर्व्हर व्यस्त असल्याने प्रकाशनास थोडा विलंब होत आहे. कृपया काही वेळाने पहा.",
        genericError: "तांत्रिक अडचणीमुळे प्रकाशन तात्पुरते थांबले आहे. संपादकीय डेस्क पुन्हा तपासणी करेल.",
        videoLabel: "व्हिडिओ बातमी",
        reporterLabel: "प्रतिनिधी",
        locationLabel: "ठिकाण",
        peopleLabel: "व्यक्ती",
        orgsLabel: "संस्था",
        areasLabel: "परिसर",
        downloadAppLine: "ताज्या स्थानिक व राष्ट्रीय बातम्यांसाठी आत्ताच Alfa News अ‍ॅप डाउनलोड करा",
        blurredNote: "[टीप: मार्गदर्शक तत्त्वांनुसार या व्हिडिओतील संवेदनशील दृश्ये ब्लर केली आहेत]",
    },
    bn: {
        reviewingStatus: "সাব-এডিটররা সংবাদটি পর্যালোচনা করছেন...",
        rejectedStatus: "সংবাদটি অনুমোদিত হয়নি",
        processingVideoStatus: "ভিডিও প্রক্রিয়াকরণ হচ্ছে...",
        publishedStatus: "সংবাদ প্রকাশিত হয়েছে",
        duplicateRejection: "আপনার এলাকায় গত কয়েক ঘণ্টার মধ্যে এই সংবাদটি ইতিমধ্যেই প্রকাশিত হয়েছে।",
        youtubeSafetyRejection: "YouTube নীতিমালা অনুযায়ী চরম সহিংস বা ভয়াবহ দৃশ্য অনুমোদিত নয়।",
        unsafeImageRejection: "অনুপযুক্ত বা নীতিবিরুদ্ধ ছবি শনাক্ত হয়েছে।",
        serverBusyError: "সার্ভার ব্যস্ত থাকায় প্রকাশনায় কিছুটা সময় লাগছে। অনুগ্রহ করে একটু পর দেখুন।",
        genericError: "কারিগরি কারণে প্রকাশনা সাময়িকভাবে স্থগিত রয়েছে। নিউজ ডেস্ক পুনরায় পর্যালোচনা করবে।",
        videoLabel: "ভিডিও সংবাদ",
        reporterLabel: "প্রতিবেদক",
        locationLabel: "স্থান",
        peopleLabel: "ব্যক্তি",
        orgsLabel: "প্রতিষ্ঠান",
        areasLabel: "এলাকা",
        downloadAppLine: "সর্বশেষ স্থানীয় ও জাতীয় খবরের জন্য এখনই Alfa News অ্যাপ ডাউনলোড করুন",
        blurredNote: "[বিঃদ্রঃ নীতিমালা অনুযায়ী এই ভিডিওর সংবেদনশীল দৃশ্য ঝাপসা করা হয়েছে]",
    },
    or: {
        reviewingStatus: "ସବ୍-ଏଡିଟରମାନେ ଖବର ସମୀକ୍ଷା କରୁଛନ୍ତି...",
        rejectedStatus: "ଖବର ଅନୁମୋଦିତ ହୋଇନାହିଁ",
        processingVideoStatus: "ଭିଡିଓ ପ୍ରକ୍ରିୟାକରଣ ହେଉଛି...",
        publishedStatus: "ଖବର ପ୍ରକାଶିତ ହୋଇଛି",
        duplicateRejection: "ଆପଣଙ୍କ ଅଞ୍ଚଳରେ ଗତ କିଛି ଘଣ୍ଟା ମଧ୍ୟରେ ଏହି ଖବର ପୂର୍ବରୁ ପ୍ରକାଶିତ ହୋଇସାରିଛି।",
        youtubeSafetyRejection: "YouTube ନିୟମାବଳୀ ଅନୁଯାୟୀ ଅତ୍ୟଧିକ ହିଂସା କିମ୍ବା ଭୟାବହ ଦୃଶ୍ୟ ଅନୁମତିପ୍ରାପ୍ତ ନୁହେଁ।",
        unsafeImageRejection: "ଅନୁଚିତ କିମ୍ବା ନିୟମ ବିରୁଦ୍ଧ ଛବି ଚିହ୍ନଟ ହୋଇଛି।",
        serverBusyError: "ସର୍ଭର ବ୍ୟସ୍ତ ଥିବାରୁ ପ୍ରକାଶନରେ ବିଳମ୍ବ ହେଉଛି। ଦୟାକରି କିଛି ସମୟ ପରେ ଦେଖନ୍ତୁ।",
        genericError: "ଯାନ୍ତ୍ରିକ କାରଣରୁ ପ୍ରକାଶନ ସାମୟିକ ଭାବେ ବନ୍ଦ ଅଛି। ନ୍ୟୁଜ୍ ଡେସ୍କ୍ ପୁନଃ ସମୀକ୍ଷା କରିବ।",
        videoLabel: "ଭିଡିଓ ଖବର",
        reporterLabel: "ପ୍ରତିନିଧି",
        locationLabel: "ସ୍ଥାନ",
        peopleLabel: "ବ୍ୟକ୍ତି",
        orgsLabel: "ସଂସ୍ଥା",
        areasLabel: "ଅଞ୍ଚଳ",
        downloadAppLine: "ତାଜା ସ୍ଥାନୀୟ ଓ ଜାତୀୟ ଖବର ପାଇଁ ଏବେই Alfa News ଆପ୍ ଡାଉନଲୋଡ୍ କରନ୍ତୁ",
        blurredNote: "[ଟିପ୍ପଣୀ: ନିୟମାବଳୀ ଅନୁଯାୟୀ ଏହି ଭିଡିଓର ସମ୍ବେଦନଶୀଳ ଦୃଶ୍ୟ ଅସ୍ପଷ୍ଟ କରାଯାଇଛି]",
    },
    as: {
        reviewingStatus: "ছাব-এডিটৰসকলে বাতৰিটো পৰ্যালোচনা কৰি আছে...",
        rejectedStatus: "বাতৰিটো অনুমোদিত হোৱা নাই",
        processingVideoStatus: "ভিডিঅ' প্ৰক্ৰিয়াকৰণ হৈ আছে...",
        publishedStatus: "বাতৰি প্ৰকাশিত হ'ল",
        duplicateRejection: "আপোনাৰ অঞ্চলত যোৱা কেইঘণ্টামানৰ ভিতৰত এই বাতৰি ইতিমধ্যে প্ৰকাশ পাইছে।",
        youtubeSafetyRejection: "YouTube নীতি-নিয়ম অনুসৰি অতি হিংসাত্মক বা ভয়াৱহ দৃশ্য অনুমোদিত নহয়।",
        unsafeImageRejection: "অনুপযুক্ত বা নিয়ম বিৰুদ্ধ ছবি ধৰা পৰিছে।",
        serverBusyError: "ছাৰ্ভাৰ ব্যস্ত থকাৰ বাবে প্ৰকাশনত অলপ সময় লাগিছে। অনুগ্ৰহ কৰি কিছু সময় পিছত চাওক।",
        genericError: "কাৰিকৰী কাৰণত প্ৰকাশন সাময়িকভাৱে স্থগিত আছে। নিউজ ডেস্কে পুনৰ পৰীক্ষা কৰিব।",
        videoLabel: "ভিডিঅ' বাতৰি",
        reporterLabel: "প্ৰতিবেদক",
        locationLabel: "স্থান",
        peopleLabel: "ব্যক্তি",
        orgsLabel: "প্ৰতিষ্ঠান",
        areasLabel: "অঞ্চল",
        downloadAppLine: "শেহতীয়া স্থানীয় আৰু ৰাষ্ট্ৰীয় বাতৰিৰ বাবে এতিয়াই Alfa News এপ ডাউনলোড কৰক",
        blurredNote: "[টোকা: নিয়ম অনুসৰি এই ভিডিঅ'ৰ সংবেদনশীল দৃশ্য অস্পষ্ট কৰা হৈছে]",
    },
    ur: {
        reviewingStatus: "سب ایڈیٹرز خبر کا جائزہ لے رہے ہیں...",
        rejectedStatus: "خبر منظور نہیں ہوئی",
        processingVideoStatus: "ویڈیو تیار ہو رہی ہے...",
        publishedStatus: "خبر شائع ہو گئی",
        duplicateRejection: "آپ کے علاقے میں گزشتہ چند گھنٹوں میں یہ خبر پہلے ہی شائع ہو چکی ہے۔",
        youtubeSafetyRejection: "یوٹیوب کمیونٹی گائیڈ لائنز کے مطابق شدید تشدد یا خوفناک مناظر کی اجازت نہیں ہے۔",
        unsafeImageRejection: "نامناسب یا پالیسی کے خلاف تصویر پائی گئی۔",
        serverBusyError: "سرور مصروف ہونے کی وجہ سے اشاعت میں تھوڑی تاخیر ہو رہی ہے۔ براہ کرم کچھ دیر بعد دیکھیں۔",
        genericError: "تکنیکی وجہ سے اشاعت عارضی طور پر رکی ہوئی ہے۔ نیوز ڈیسک دوبارہ جائزہ لے گی۔",
        videoLabel: "ویڈیو خبر",
        reporterLabel: "رپورٹر",
        locationLabel: "مقام",
        peopleLabel: "افراد",
        orgsLabel: "ادارے",
        areasLabel: "علاقے",
        downloadAppLine: "تازہ ترین مقامی اور قومی خبروں کے لیے ابھی Alfa News ایپ ڈاؤن لوڈ کریں",
        blurredNote: "[نوٹ: گائیڈ لائنز کے مطابق اس ویڈیو کے حساس مناظر دھندلے کر دیے گئے ہیں]",
    },
    en: {
        reviewingStatus: "Sub-editors are reviewing your report...",
        rejectedStatus: "Report not approved",
        processingVideoStatus: "Processing video...",
        publishedStatus: "Report published",
        duplicateRejection: "This story has already been published for your area within the last few hours.",
        youtubeSafetyRejection: "Graphic violence or disturbing visuals are not permitted under YouTube Community Guidelines.",
        unsafeImageRejection: "Inappropriate or policy-violating image detected.",
        serverBusyError: "Publishing is slightly delayed due to high editorial traffic. Please check back shortly.",
        genericError: "A temporary technical issue paused publication. The editorial desk will review this shortly.",
        videoLabel: "Video Report",
        reporterLabel: "Reporter",
        locationLabel: "Location",
        peopleLabel: "People",
        orgsLabel: "Organizations",
        areasLabel: "Areas",
        downloadAppLine: "Download the Alfa News app now for more hyper-local and national updates",
        blurredNote: "[Note: Sensitive visuals in this video have been blurred per editorial guidelines]",
    },
};

export function getEditorialCopy(language?: string | null): LocalizedEditorialCopy {
    const clean = String(language || "te").trim().toLowerCase();
    return LANGUAGE_EDITORIAL_COPY[clean] || LANGUAGE_EDITORIAL_COPY.en;
}

const VALID_EXPANSION_LANGS = new Set<string>([
    "hi", "pa", "gu", "en", "ta", "kn", "ml", "mr", "bn", "or", "as", "ur",
]);

export function resolvePipelineLanguage(
    collectionName: NewsCollectionName,
    postData?: Record<string, any>
): LanguageCode {
    if (collectionName === "news") return "te";
    const collectionLang = COLLECTION_TO_DEFAULT_LANG[collectionName];
    if (collectionLang && VALID_EXPANSION_LANGS.has(collectionLang)) {
        return collectionLang;
    }
    const stateCode = resolveStateCode(postData?.stateCode || postData?.state, postData?.district);
    if (stateCode) {
        return validateLanguageForState(stateCode, postData?.language || "en");
    }
    const rawLang = String(postData?.language || "").trim().toLowerCase();
    if (VALID_EXPANSION_LANGS.has(rawLang)) {
        return rawLang as ExpansionLanguage;
    }
    return "en";
}

const SCRIPT_META: Record<
    ExpansionLanguage,
    {
        nameEn: string;
        scriptDesc: string;
        regex: RegExp;
        minChars: number;
        localCategoryDistrict: string;
        headlineExamples: string;
        accidentTerms: string[];
        fatalTerms: string[];
        welfareSkipTerms: string[];
    }
> = {
    hi: {
        nameEn: "Hindi",
        scriptDesc: "pure Devanagari Hindi script (Unicode U+0900–U+097F)",
        regex: /[\u0900-\u097F]/g,
        minChars: 6,
        localCategoryDistrict: "जिला समाचार",
        headlineExamples:
            '"टूटी सड़कों पर हादसों के बाद भी आखिर कब जागेंगे जिम्मेदार?", "किसानों के खाते में आज जारी होगी सम्मान निधि की नई किस्त"',
        accidentTerms: ["हादसा", "दुर्घटना", "खून", "रक्तपात", "घायल", "मौत", "मृत्यु", "शव"],
        fatalTerms: ["मौत", "मृत्यु", "निधन", "जान गंवाई", "भीषण", "दर्दनाक"],
        welfareSkipTerms: ["पेंशन", "राशन", "वार्ड", "गांव", "कॉलोनी", "शिविर", "कल्याण"],
    },
    pa: {
        nameEn: "Punjabi",
        scriptDesc: "pure Gurmukhi Punjabi script (Unicode U+0A00–U+0A7F)",
        regex: /[\u0A00-\u0A7F]/g,
        minChars: 6,
        localCategoryDistrict: "ਜ਼ਿਲ੍ਹਾ ਖ਼ਬਰ",
        headlineExamples:
            '"ਟੁੱਟੀਆਂ ਸੜਕਾਂ ਤੇ ਹਾਦਸਿਆਂ ਤੋਂ ਬਾਅਦ ਵੀ ਪ੍ਰਸ਼ਾਸਨ ਕਦੋਂ ਜਾਗੇਗਾ?", "ਕਿਸਾਨਾਂ ਦੇ ਖਾਤਿਆਂ ਵਿੱਚ ਅੱਜ ਜਾਰੀ ਹੋਵੇਗੀ ਨਵੀਂ ਸਹਾਇਤਾ ਰਾਸ਼ੀ"',
        accidentTerms: ["ਹਾਦਸਾ", "ਦੁਰਘਟਨਾ", "ਖ਼ੂਨ", "ਜ਼ਖ਼ਮੀ", "ਮੌਤ", "ਲਾਸ਼"],
        fatalTerms: ["ਮੌਤ", "ਦੇਹਾਂਤ", "ਭਿਆਨਕ", "ਜਾਨ ਗਵਾਈ", "ਦਰਦਨਾਕ"],
        welfareSkipTerms: ["ਪੈਨਸ਼ਨ", "ਰਾਸ਼ਨ", "ਵਾਰਡ", "ਪਿੰਡ", "ਕਾਲੋਨੀ", "ਕੈਂਪ"],
    },
    gu: {
        nameEn: "Gujarati",
        scriptDesc: "pure Gujarati script (Unicode U+0A80–U+0AFF)",
        regex: /[\u0A80-\u0AFF]/g,
        minChars: 6,
        localCategoryDistrict: "જિલ્લા સમાચાર",
        headlineExamples:
            '"તૂટેલા રસ્તાઓ પર અકસ્માતો છતાં તંત્ર ક્યારે જાગશે?", "ખેડૂતોના ખાતામાં આજે સહાયની નવી રકમ જમા થશે"',
        accidentTerms: ["અકસ્માત", "લોહી", "ઘાયલ", "ઈજાગ્રસ્ત", "મોત", "મૃત્યુ"],
        fatalTerms: ["મોત", "મૃત્યુ", "નિધન", "ગમખ્વાર", "ભયાનક"],
        welfareSkipTerms: ["પેન્શન", "રેશન", "વોર્ડ", "ગામ", "કોલોની", "કેમ્પ"],
    },
    ta: {
        nameEn: "Tamil",
        scriptDesc: "pure Tamil script (Unicode U+0B80–U+0BFF)",
        regex: /[\u0B80-\u0BFF]/g,
        minChars: 6,
        localCategoryDistrict: "மாவட்ட செய்தி",
        headlineExamples:
            '"குண்டும் குழியுமான சாலையில் விபத்துகள் அதிகரித்தும் நடவடிக்கை எப்போது?", "விவசாயிகளுக்கு புதிய நிவாரணத் தொகை இன்று விடுவிப்பு"',
        accidentTerms: ["விபத்து", "ரத்தம்", "காயம்", "பலி", "உயிரிழப்பு", "மரணம்"],
        fatalTerms: ["பலி", "உயிரிழப்பு", "மரணம்", "கோர", "சோகம்"],
        welfareSkipTerms: ["ஓய்வூதியம்", "ரேஷன்", "வார்டு", "கிராமம்", "முகாம்", "நலத்திட்டம்"],
    },
    kn: {
        nameEn: "Kannada",
        scriptDesc: "pure Kannada script (Unicode U+0C80–U+0CFF)",
        regex: /[\u0C80-\u0CFF]/g,
        minChars: 6,
        localCategoryDistrict: "ಜಿಲ್ಲಾ ಸುದ್ದಿ",
        headlineExamples:
            '"ಗುಂಡಿ ಬಿದ್ದ ರಸ್ತೆಗಳಲ್ಲಿ ಅಪಘಾತಗಳು ಹೆಚ್ಚಾದರೂ ಅಧಿಕಾರಿಗಳು ಎಚ್ಚೆತ್ತುಕೊಳ್ಳುವುದು ಯಾವಾಗ?", "ರೈತರ ಖಾತೆಗೆ ಇಂದು ಬೆಳೆ ಪರಿಹಾರದ ಹೊಸ ಕಂತು ಜಮೆ"',
        accidentTerms: ["ಅಪಘಾತ", "ರಕ್ತ", "ಗಾಯ", "ಸಾವು", "ಮೃತ", "ದುರಂತ"],
        fatalTerms: ["ಸಾವು", "ಮೃತ", "ನಿಧನ", "ಭೀಕರ", "ದುರಂತ"],
        welfareSkipTerms: ["ಪಿಂಚಣಿ", "ರೇಷನ್", "ವಾರ್ಡ್", "ಗ್ರಾಮ", "ಶಿಬಿರ", "ಕಲ್ಯಾಣ"],
    },
    ml: {
        nameEn: "Malayalam",
        scriptDesc: "pure Malayalam script (Unicode U+0D00–U+0D7F)",
        regex: /[\u0D00-\u0D7F]/g,
        minChars: 6,
        localCategoryDistrict: "ജില്ലാ വാർത്ത",
        headlineExamples:
            '"തകർന്ന റോഡുകളിൽ അപകടങ്ങൾ തുടരുമ്പോഴും അധികൃതർ ഉണരുന്നത് എപ്പോൾ?", "കർഷകർക്കുള്ള പുതിയ ധനസഹായം ഇന്ന് അക്കൗണ്ടുകളിൽ"',
        accidentTerms: ["അപകടം", "രക്തം", "പരിക്ക്", "മരണം", "മരിച്ചു", "ദുരന്തം"],
        fatalTerms: ["മരണം", "മരിച്ചു", "നിര്യാതനായി", "ദാരുണ", "ദുരന്തം"],
        welfareSkipTerms: ["പെൻഷൻ", "റേഷൻ", "വാർഡ്", "ഗ്രാമം", "ക്യാമ്പ്", "ക്ഷേമം"],
    },
    mr: {
        nameEn: "Marathi",
        scriptDesc: "pure Marathi Devanagari script (Unicode U+0900–U+097F — natural Marathi grammar, never Hindi)",
        regex: /[\u0900-\u097F]/g,
        minChars: 6,
        localCategoryDistrict: "जिल्हा बातमी",
        headlineExamples:
            '"खड्डेमय रस्त्यांवरील अपघातांनंतरही प्रशासन कधी जागे होणार?", "शेतकऱ्यांच्या खात्यात आज मदत निधीचा नवा हप्ता जमा होणार"',
        accidentTerms: ["अपघात", "रक्त", "जखमी", "मृत्यू", "ठार", "भीषण"],
        fatalTerms: ["मृत्यू", "निधन", "ठार", "भीषण", "दुर्दैवी"],
        welfareSkipTerms: ["पेन्शन", "रेशन", "प्रभाग", "गाव", "शिबिर", "कल्याण"],
    },
    bn: {
        nameEn: "Bengali",
        scriptDesc: "pure Bengali script (Unicode U+0980–U+09FF)",
        regex: /[\u0980-\u09FF]/g,
        minChars: 6,
        localCategoryDistrict: "জেলার খবর",
        headlineExamples:
            '"ভাঙা রাস্তায় একের পর এক দুর্ঘটনার পরও কবে টনক নড়বে প্রশাসনের?", "কৃষকদের অ্যাকাউন্টে আজই ঢুকবে নতুন সহায়তা রাশি"',
        accidentTerms: ["দুর্ঘটনা", "রক্ত", "আহত", "মৃত্যু", "নিহত", "ভয়াবহ"],
        fatalTerms: ["মৃত্যু", "নিহত", "প্রয়াত", "ভয়াবহ", "মর্মান্তিক"],
        welfareSkipTerms: ["পেনশন", "রেশন", "ওয়ার্ড", "গ্রাম", "শিবির", "কল্যাণ"],
    },
    or: {
        nameEn: "Odia",
        scriptDesc: "pure Odia script (Unicode U+0B00–U+0B7F)",
        regex: /[\u0B00-\u0B7F]/g,
        minChars: 6,
        localCategoryDistrict: "ଜିଲ୍ଲା ଖବର",
        headlineExamples:
            '"ଭଙ୍ଗା ରାସ୍ତାରେ ବାରମ୍ବାର ଦୁର୍ଘଟଣା ପରେ ବି ପ୍ରଶାସନ କେବେ ଚେତିବ?", "ଚାଷୀଙ୍କ ଖାତାକୁ ଆଜି ଆସିବ ନୂଆ ସହାୟତା ରାଶି"',
        accidentTerms: ["ଦୁର୍ଘଟଣା", "ରକ୍ତ", "ଆହତ", "ମୃତ୍ୟୁ", "ମୃତ", "ଭୟାବହ"],
        fatalTerms: ["ମୃତ୍ୟୁ", "ମୃତ", "ପରଲୋକ", "ଭୟାବହ", "ମର୍ମନ୍ତୁଦ"],
        welfareSkipTerms: ["ଭତ୍ତା", "ରାସନ", "ୱାର୍ଡ", "ଗାଁ", "ଶିବିର", "କଲ୍ୟାଣ"],
    },
    as: {
        nameEn: "Assamese",
        scriptDesc: "pure Assamese script (Unicode U+0980–U+09FF using Assamese ৰ/ৱ and natural Assamese grammar, never Bengali)",
        regex: /[\u0980-\u09FF]/g,
        minChars: 6,
        localCategoryDistrict: "জিলাৰ বাতৰি",
        headlineExamples:
            '"ভঙা পথত বাৰে বাৰে দুৰ্ঘটনাৰ পিছতো প্ৰশাসন কেতিয়া সাৰ পাব?", "কৃষকৰ একাউণ্টত আজি জমা হব নতুন সাহায্য পুঁজি"',
        accidentTerms: ["দুৰ্ঘটনা", "তেজ", "আহত", "মৃত্যু", "নিহত", "ভয়াৱহ"],
        fatalTerms: ["মৃত্যু", "নিহত", "দেহাৱসান", "ভয়াৱহ", "শোকাবহ"],
        welfareSkipTerms: ["পেঞ্চন", "ৰেচন", "ৱাৰ্ড", "গাঁও", "শিবিৰ", "কল্যাণ"],
    },
    ur: {
        nameEn: "Urdu",
        scriptDesc: "pure Urdu Perso-Arabic script (Unicode U+0600–U+06FF, Right-to-Left)",
        regex: /[\u0600-\u06FF]/g,
        minChars: 6,
        localCategoryDistrict: "ضلعی خبریں",
        headlineExamples:
            '"خستہ حال سڑکوں پر حادثات کے باوجود انتظامیہ کب جاگے گی؟", "کسانوں کے کھاتوں میں آج نئی امدادی قسط جاری ہوگی"',
        accidentTerms: ["حادثہ", "خون", "زخمی", "ہلاک", "موت", "جاں بحق"],
        fatalTerms: ["ہلاک", "موت", "جاں بحق", "انتقال", "المناک"],
        welfareSkipTerms: ["پنشن", "راشن", "وارڈ", "گاؤں", "کیمپ", "فلاحی"],
    },
    en: {
        nameEn: "English",
        scriptDesc: "clean, crisp standard English",
        regex: /[A-Za-z]/g,
        minChars: 12,
        localCategoryDistrict: "District",
        headlineExamples:
            '"When Will Civic Authorities Fix Pothole-Ridden Highway?", "State Releases New Relief Package For Flood-Hit Farmers"',
        accidentTerms: ["accident", "crash", "blood", "injured", "killed", "death", "dead"],
        fatalTerms: ["killed", "death", "dead", "fatal", "tragic", "dies"],
        welfareSkipTerms: ["pension", "ration", "ward", "village", "colony", "camp", "welfare"],
    },
};

const FOREIGN_SCRIPT_RANGES: Array<{ langs: string[]; regex: RegExp }> = [
    { langs: ["te"], regex: /[\u0C00-\u0C7F]{3,}/ },
    { langs: ["hi", "mr"], regex: /[\u0900-\u097F]{4,}/ },
    { langs: ["pa"], regex: /[\u0A00-\u0A7F]{4,}/ },
    { langs: ["gu"], regex: /[\u0A80-\u0AFF]{4,}/ },
    { langs: ["ta"], regex: /[\u0B80-\u0BFF]{4,}/ },
    { langs: ["kn"], regex: /[\u0C80-\u0CFF]{4,}/ },
    { langs: ["ml"], regex: /[\u0D00-\u0D7F]{4,}/ },
    { langs: ["bn", "as"], regex: /[\u0980-\u09FF]{4,}/ },
    { langs: ["or"], regex: /[\u0B00-\u0B7F]{4,}/ },
    { langs: ["ur"], regex: /[\u0600-\u06FF]{4,}/ },
];

export function isValidTargetScript(text: string, lang: ExpansionLanguage): boolean {
    if (!text || typeof text !== "string") return false;
    const trimmed = text.trim();
    if (trimmed.length < 6) return false;
    // Block Telugu & foreign script leakage into wrong language collections
    for (const range of FOREIGN_SCRIPT_RANGES) {
        if (!range.langs.includes(lang) && range.regex.test(trimmed)) {
            return false;
        }
    }
    const meta = SCRIPT_META[lang];
    const matches = trimmed.match(meta.regex) || [];
    return matches.length >= meta.minChars;
}

export function cleanHeadlineForLanguage(raw: string): string {
    if (!raw || typeof raw !== "string") return "";
    return raw
        .replace(/^(?:Breaking|Flash|Urgent|Latest|ब्रेकिंग|ताज़ा|ਤਾਜ਼ਾ|તાજા|பிரேக்கிங்|ಬ್ರೇಕಿಂಗ್|ബ്രേക്കിംഗ്|ब्रेकिंग|ব্রেকিং|ବ୍ରେକିଂ|ব্ৰেকিং|بریکنگ)\s*[:\-–—]+\s*/i, "")
        .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
        .replace(/\s+/g, " ")
        .replace(/[|]+$/g, "")
        .trim();
}

export function buildLanguageSpeechPrompt(lang: LanguageCode): string {
    const meta = lang === "te" ? null : SCRIPT_META[lang as ExpansionLanguage];
    if (!meta) {
        return "";
    }
    return `You are a senior ${meta.nameEn} news researcher and chief editor. Listen carefully to this news video audio clip:
1. Who is speaking (political leader, official, victim, farmer, resident, or field reporter)?
2. What are their key statements, allegations, challenges, or civic issues raised?
3. Are any specific figures, dates, schemes, compensation amounts, or locations mentioned?
4. Did the speaker make any demands or warnings?

Summarize all spoken points clearly in 3-5 bullet points in ${meta.scriptDesc}.
If there is no intelligible speech (only background traffic/noise/music), reply ONLY with "NO_SPEECH".`;
}

export function buildMultiLangSystemInstruction(lang: ExpansionLanguage, stateCode?: StateCode | null): string {
    const meta = SCRIPT_META[lang];
    const stateLabel = stateCode && EDITIONS[stateCode] ? `${EDITIONS[stateCode].nameEn} (${stateCode})` : "India";
    return `You are Chief Editorial Desk for Alfa News (${stateLabel} ${meta.nameEn} Edition).
Your job is to polish reporter/citizen news submissions into sharp, factual, front-page ${meta.nameEn} journalism while preserving 100% of the real facts.

CRITICAL LANGUAGE & SCRIPT RULES:
1. Write 'headline', 'content', 'fullStoryLocal', 'notificationTitle', and 'vocalContent' STRICTLY in ${meta.scriptDesc}.
2. NEVER output Telugu characters (Unicode U+0C00–U+0C7F) or any other state's script.
3. Translate any input (even if mixed English/Hinglish/regional text) cleanly into natural ${meta.nameEn}.
4. Also provide accurate English translations in 'headlineEn', 'contentEn', and 'fullStoryEn' (if 'fullStoryLocal' is non-empty).

HEADLINE STYLE (5–10 words):
- Act as a Senior ${meta.nameEn} Newspaper Editor: craft a sharp, punchy front-page headline that captures the true essence, tone, and accurate tense of the story.
- For civic neglect/public grievances: use a sharp accountability question ending with '?' where natural.
- For tragedies/accidents: empathetic, impactful headline without sensationalism.
- Never use colons (:), quotation marks, vague filler phrasing, or cheap clickbait prefixes.

SUMMARY & FULL STORY:
- 'content': 50–65 words single-paragraph crisp summary in ${meta.nameEn}.
- 'vocalContent': 60–90 words natural spoken news anchor script in ${meta.nameEn} (no "Hello/Namaste" greeting).
- Preserve all names, places, numbers, and attribute opinions/statements strictly to the speaker/author. Never invent facts.

CATEGORY & SAFETY:
- 'refinedCategory': one of Politics, Crime, Entertainment, Sports, Business, Technology, Health, Education, Spiritual, Agriculture, National, International, Lifestyle, District.
- 'isSafeForYouTube': false ONLY if extreme gore, graphic bloodshed, explicit nudity, self-harm, hate incitement, or illegal acts appear; otherwise true.
- 'isGraphicOrBloody': true if accident/injury/blood scene (text/photo can publish with B&W/blur).
- 'isSensitiveVictimOrMinor': true if victim privacy/minor identity must be protected.
- 'rejectionReason': MUST be "" (empty string) when approved! Only fill a polite ${meta.nameEn} human editorial reason (never mentioning AI/bots/automation) if rejected for policy violation or verified duplicate.
Output valid JSON only.`;
}

export interface MultiLangAIOptions {
    collectionName: NewsCollectionName;
    headline: string;
    content: string;
    actualPostData: any;
    recentStories: Array<{ id: string; headline: string; content: string; location: string }>;
    postId?: string;
    videoSpeechContext?: string;
    calculateTextSimilarity: (a: string, b: string) => number;
    isApprovalRemark: (reason?: string | null) => boolean;
}

export async function performMultiLanguageAIProcessing(opts: MultiLangAIOptions): Promise<any[]> {
    const {
        collectionName,
        headline,
        content,
        actualPostData,
        recentStories,
        videoSpeechContext = "",
        calculateTextSimilarity,
        isApprovalRemark,
    } = opts;

    const targetLang = resolvePipelineLanguage(collectionName, actualPostData) as ExpansionLanguage;
    const langMeta = SCRIPT_META[targetLang] || SCRIPT_META.en;
    const copy = getEditorialCopy(targetLang);
    const resolvedState = resolveStateCode(
        actualPostData?.stateCode || actualPostData?.state,
        actualPostData?.district
    );

    const mTypes = (actualPostData?.mediaTypes || []).map((t: string) => String(t).toUpperCase());
    const isVideoPost = actualPostData?.mediaType?.toUpperCase() === "VIDEO" || mTypes.includes("VIDEO");

    // 1. Fast text-similarity duplicate guard (0 Gemini tokens)
    if (recentStories.length > 0 && !isVideoPost) {
        const combinedLower = `${headline} ${content}`.toLowerCase();
        const isRoutineWelfare = langMeta.welfareSkipTerms.some((term) => combinedLower.includes(term.toLowerCase()));
        if (!isRoutineWelfare) {
            for (const recent of recentStories) {
                const hSim = calculateTextSimilarity(headline, recent.headline);
                const cSim = calculateTextSimilarity(content, recent.content);
                if (hSim >= 0.88 && cSim >= 0.82) {
                    return [
                        buildNormalizedMultiLangResult(
                            {
                                headline,
                                content,
                                fullStoryLocal: "",
                                headlineEn: targetLang === "en" ? headline : "",
                                contentEn: targetLang === "en" ? content : "",
                                fullStoryEn: "",
                                location: actualPostData?.location || recent.location || "",
                                refinedCategory: "District",
                                isSafeForYouTube: true,
                                rejectionReason: copy.duplicateRejection,
                                isDuplicate: true,
                                duplicateOfPostId: recent.id,
                                tone: "NORMAL",
                                vocalContent: content,
                                qualitySignals: { biasScore: 0.5, publicInterestScore: 0.5, investigativeScore: 0, isPersonalPraise: false },
                                storyFingerprint: `dup_${recent.id}`,
                                qualityScore: 5.0,
                                isBreaking: false,
                                notificationWorthy: false,
                                isGraphicOrBloody: false,
                                isSensitiveVictimOrMinor: false,
                            },
                            targetLang,
                            resolvedState,
                            actualPostData,
                            headline,
                            content,
                            isApprovalRemark
                        ),
                    ];
                }
            }
        }
    }

    const singleStorySchema = {
        type: Type.OBJECT,
        properties: {
            headline: { type: Type.STRING },
            content: { type: Type.STRING },
            fullStoryLocal: { type: Type.STRING },
            headlineEn: { type: Type.STRING },
            contentEn: { type: Type.STRING },
            fullStoryEn: { type: Type.STRING },
            location: { type: Type.STRING },
            storyFingerprint: { type: Type.STRING },
            refinedCategory: { type: Type.STRING },
            matchedImageIndex: { type: Type.INTEGER },
            isSafeForYouTube: { type: Type.BOOLEAN },
            rejectionReason: { type: Type.STRING },
            isDuplicate: { type: Type.BOOLEAN },
            duplicateOfPostId: { type: Type.STRING, nullable: true },
            tone: { type: Type.STRING },
            vocalContent: { type: Type.STRING },
            notificationTitle: { type: Type.STRING },
            isGraphicOrBloody: { type: Type.BOOLEAN },
            isSensitiveVictimOrMinor: { type: Type.BOOLEAN },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } },
            isBreaking: { type: Type.BOOLEAN },
            notificationWorthy: { type: Type.BOOLEAN },
            qualityScore: { type: Type.NUMBER },
            qualitySignals: {
                type: Type.OBJECT,
                properties: {
                    biasScore: { type: Type.NUMBER },
                    publicInterestScore: { type: Type.NUMBER },
                    investigativeScore: { type: Type.NUMBER },
                    isPersonalPraise: { type: Type.BOOLEAN },
                },
            },
            entities: {
                type: Type.OBJECT,
                properties: {
                    people: { type: Type.ARRAY, items: { type: Type.STRING } },
                    organizations: { type: Type.ARRAY, items: { type: Type.STRING } },
                    locations: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
            },
        },
        required: [
            "headline",
            "content",
            "fullStoryLocal",
            "headlineEn",
            "contentEn",
            "fullStoryEn",
            "location",
            "storyFingerprint",
            "refinedCategory",
            "isSafeForYouTube",
            "rejectionReason",
            "isDuplicate",
            "tags",
            "entities",
            "tone",
            "vocalContent",
            "isBreaking",
            "notificationWorthy",
        ],
    };

    const schema = {
        type: Type.OBJECT,
        properties: {
            stories: { type: Type.ARRAY, items: singleStorySchema },
        },
        required: ["stories"],
    };

    const rawInputText = `${headline || ""} ${content || ""} ${videoSpeechContext || ""}`.trim();
    const sourceWords = rawInputText.split(/\s+/).filter(Boolean).length;
    const hasSubstantialSource = actualPostData?.isReporter ? sourceWords >= 30 : sourceWords >= 45;
    const isReporterSubmission = actualPostData?.isReporter === true || actualPostData?.processingType === "REPORTER_SUBMISSION";

    const recentStoriesPrompt =
        recentStories.length > 0
            ? `\nRECENT APPROVED NEWS IN THIS SAME SUB-DISTRICT (PAST 6 HOURS):\n` +
              recentStories
                  .map((s, idx) => `[Prior ${idx + 1}] ID: ${s.id} | Location: ${s.location} | Headline: ${s.headline} | Content: ${s.content.substring(0, 150)}`)
                  .join("\n") +
              `\nDUPLICATE RULES:\n- VIDEO COVERAGE EXEMPTION: Never mark a video report as duplicate of text/photo.\n- Mark isDuplicate=true ONLY if it reports the EXACT SAME real-world incident in [Prior] above; set duplicateOfPostId and polite ${langMeta.nameEn} rejectionReason.\n- Otherwise set isDuplicate=false, duplicateOfPostId=null, rejectionReason="".\n`
            : `\nDUPLICATE DETECTION: No recent stories in this sub-district (past 6h). Set isDuplicate=false, duplicateOfPostId=null.\n`;

    const metadataPrompt = `SUBMISSION METADATA:
- type: ${isReporterSubmission ? "REPORTER_SUBMISSION" : "CITIZEN_SUBMISSION"}
- state: ${resolvedState || actualPostData?.state || "India"}
- district: ${actualPostData?.district || "Unknown"}
- location: ${actualPostData?.location || actualPostData?.mandal || "Unknown"}
- targetLanguage: ${langMeta.nameEn} (${targetLang})${
        videoSpeechContext ? `\n\n[Spoken Speech in Video]:\n${videoSpeechContext}\nIncorporate factual spoken statements accurately and attribute them to the speaker.` : ""
    }
${recentStoriesPrompt}
${
    hasSubstantialSource
        ? `FULL STORY RULE: Write 'fullStoryLocal' (2-4 crisp paragraphs separated by \\n\\n in ${langMeta.nameEn}) and matching 'fullStoryEn' only from real facts provided; never pad or invent facts.`
        : `FULL STORY RULE: Source is brief (${sourceWords} words). Set fullStoryLocal="" and fullStoryEn="". Write only the 50-65 word ${langMeta.nameEn} 'content' and 'headline'.`
}
NOTIFICATION RULE: Set isBreaking=true/notificationWorthy=true for major disasters, multi-casualty accidents, severe weather red alerts, major state policy/CM announcements, or critical public-safety alerts; false for routine ward meetings or personal praise.`;

    const metadataModels = [
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
        "gemini-flash-lite-latest",
        "gemini-3.8-flash",
        "gemini-3.6-flash",
    ];

    return await runWithAIFallback(
        async (ai, modelName) => {
            const result = await ai.models.generateContent({
                model: modelName,
                contents: [{ role: "user", parts: [{ text: `${metadataPrompt}\n\nHeadline: ${headline}\nContent: ${content}` }] }],
                config: {
                    systemInstruction: buildMultiLangSystemInstruction(targetLang, resolvedState),
                    temperature: 0.35,
                    maxOutputTokens: 4096,
                    responseMimeType: "application/json",
                    responseSchema: schema,
                },
            } as any);

            const rawText = result.text || result.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
            const aiRes = parseAIJson(rawText);
            let rawStories: any[] = [];
            if (Array.isArray(aiRes.stories) && aiRes.stories.length > 0) {
                rawStories = aiRes.stories;
            } else if (aiRes.headline || aiRes.content) {
                rawStories = [aiRes];
            } else if (Array.isArray(aiRes) && aiRes.length > 0) {
                rawStories = aiRes;
            }
            if (rawStories.length === 0) {
                throw new Error("Multi-language AI response returned no stories.");
            }

            return rawStories.slice(0, 3).map((item, idx) => {
                const normalized = buildNormalizedMultiLangResult(
                    item,
                    targetLang,
                    resolvedState,
                    actualPostData,
                    headline,
                    content,
                    isApprovalRemark
                );
                normalized.matchedImageIndex =
                    typeof item.matchedImageIndex === "number" ? item.matchedImageIndex : idx;
                return normalized;
            });
        },
        metadataModels,
        false
    );
}

function buildNormalizedMultiLangResult(
    aiRes: any,
    lang: ExpansionLanguage,
    resolvedState: StateCode | null,
    actualPostData: any,
    origHeadline: string,
    origContent: string,
    isApprovalRemark: (reason?: string | null) => boolean
): any {
    const copy = getEditorialCopy(lang);
    const meta = SCRIPT_META[lang];

    let finalHeadline = cleanHeadlineForLanguage(aiRes.headline || "");
    if (!isValidTargetScript(finalHeadline, lang)) {
        finalHeadline = cleanHeadlineForLanguage(origHeadline);
    }

    let finalContent = String(aiRes.content || "").replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim();
    if (!isValidTargetScript(finalContent, lang)) {
        finalContent = String(origContent || "").replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim();
    }

    let finalFullStoryLocal = String(aiRes.fullStoryLocal || "").trim();
    if (finalFullStoryLocal && isValidTargetScript(finalFullStoryLocal, lang)) {
        const storyWords = finalFullStoryLocal.split(/\s+/).filter(Boolean).length;
        if (storyWords >= 55 && finalFullStoryLocal !== finalContent && finalFullStoryLocal.length > finalContent.length + 30) {
            finalFullStoryLocal = formatIntoParagraphs(finalFullStoryLocal);
        } else {
            finalFullStoryLocal = "";
        }
    } else {
        finalFullStoryLocal = "";
    }

    const finalHeadlineEn = lang === "en" ? finalHeadline : cleanHeadlineForLanguage(aiRes.headlineEn || "");
    const finalContentEn = lang === "en" ? finalContent : String(aiRes.contentEn || "").replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim();
    let finalFullStoryEn = lang === "en" ? finalFullStoryLocal : String(aiRes.fullStoryEn || "").trim();
    if (finalFullStoryEn) {
        const enWords = finalFullStoryEn.split(/\s+/).filter(Boolean).length;
        finalFullStoryEn = enWords >= 55 && finalFullStoryEn !== finalContentEn ? formatIntoParagraphs(finalFullStoryEn) : "";
    }

    let finalNotificationTitle = cleanHeadlineForLanguage(aiRes.notificationTitle || "");
    if (["null", "none", "n/a", "false"].includes(finalNotificationTitle.toLowerCase())) {
        finalNotificationTitle = "";
    }

    let isDuplicate = aiRes.isDuplicate === true;
    const dupPostId = String(aiRes.duplicateOfPostId || "").trim();
    let rejectionReason = String(aiRes.rejectionReason || "").trim();

    if (isApprovalRemark(rejectionReason)) {
        rejectionReason = "";
    }
    if (isDuplicate && (!dupPostId || ["null", "none"].includes(dupPostId.toLowerCase()))) {
        isDuplicate = false;
        if (rejectionReason.toLowerCase().includes("duplicate")) rejectionReason = "";
    }
    if (isDuplicate && (!rejectionReason || ["null", "none"].includes(rejectionReason.toLowerCase()))) {
        rejectionReason = copy.duplicateRejection;
    }
    if (["null", "none", "n/a", "false"].includes(rejectionReason.toLowerCase())) {
        rejectionReason = "";
    }

    // Accident / injury shield (publish photo stories safely with B&W; keep YouTube safety gate for video)
    const combinedLower = `${finalHeadline} ${finalContent} ${rejectionReason}`.toLowerCase();
    const isAccident = meta.accidentTerms.some((t) => combinedLower.includes(t.toLowerCase()));
    const mTypes = (actualPostData?.mediaTypes || []).map((t: string) => String(t).toUpperCase());
    const hasVideo = mTypes.includes("VIDEO") || actualPostData?.mediaType?.toUpperCase() === "VIDEO";
    const isYouTubeUnsafe = hasVideo && aiRes.isSafeForYouTube === false;
    let isGraphicOrBloody = aiRes.isGraphicOrBloody === true;

    if (rejectionReason && isAccident && !isDuplicate && !isYouTubeUnsafe) {
        rejectionReason = "";
        isGraphicOrBloody = true;
    }

    const aiCategoryDetected = aiRes.refinedCategory || actualPostData?.category || "OTHER";
    const canonicalCategory = normalizeCategory(aiCategoryDetected);
    const isReporterPost = actualPostData?.isReporter === true || actualPostData?.processingType === "REPORTER_SUBMISSION";
    const isGlobal = actualPostData?.isGlobal === true;

    let primaryCategory: string;
    let finalCategories: string[];
    if (isReporterPost && !isGlobal) {
        primaryCategory = "జిల్లా వార్త";
        finalCategories = ["జిల్లా వార్త"];
        if (actualPostData?.district) finalCategories.push(actualPostData.district);
    } else {
        primaryCategory = canonicalCategory === "OTHER" ? "జాతీయం" : canonicalCategory;
        finalCategories = Array.from(
            new Set([
                primaryCategory,
                ...normalizeCategories(actualPostData?.categories || []),
                ...(actualPostData?.district ? [actualPostData.district] : []),
            ])
        ).filter((c) => !!c && c !== "OTHER");
    }

    const isPersonalPraise = aiRes.qualitySignals?.isPersonalPraise === true;
    let qualityScore = 5.0;
    if (typeof aiRes.qualityScore === "number" && !isNaN(aiRes.qualityScore)) {
        qualityScore = Math.max(0, Math.min(10, Math.round(aiRes.qualityScore * 10) / 10));
    }
    const finalTone = isPersonalPraise ? "SOFT" : aiRes.tone || "NORMAL";
    const finalIsBreaking = !isPersonalPraise && aiRes.isBreaking === true;
    const finalNotificationWorthy = !isPersonalPraise && (aiRes.notificationWorthy === true || qualityScore >= 7.5);

    const buildLangMap = (localVal: string, enVal: string): Record<string, string> => {
        const map: Record<string, string> = {
            local: localVal,
            telugu: "",
            english: enVal || "",
        };
        if (lang !== "en") {
            map[lang] = localVal;
        }
        return map;
    };

    const out: Record<string, any> = {
        headline: buildLangMap(finalHeadline, finalHeadlineEn),
        content: buildLangMap(finalContent, finalContentEn),
        fullStory: buildLangMap(finalFullStoryLocal, finalFullStoryEn),
        notificationTitle: finalNotificationTitle,
        location: aiRes.location || actualPostData?.location || "",
        language: lang,
        category: primaryCategory,
        categories: finalCategories,
        tags: Array.isArray(aiRes.tags) ? aiRes.tags : [],
        entities: {
            people: Array.isArray(aiRes.entities?.people) ? aiRes.entities.people : [],
            organizations: Array.isArray(aiRes.entities?.organizations) ? aiRes.entities.organizations : [],
            locations: Array.isArray(aiRes.entities?.locations) ? aiRes.entities.locations : [],
        },
        matchedImageIndex: typeof aiRes.matchedImageIndex === "number" ? aiRes.matchedImageIndex : 0,
        isSafeForYouTube: aiRes.isSafeForYouTube ?? true,
        rejectionReason,
        isDuplicate,
        duplicateOfPostId: aiRes.duplicateOfPostId || null,
        tone: finalTone,
        vocalContent: isValidTargetScript(aiRes.vocalContent || "", lang) ? String(aiRes.vocalContent).trim() : finalContent,
        qualitySignals: aiRes.qualitySignals || { biasScore: 0.5, publicInterestScore: 0.5, investigativeScore: 0, isPersonalPraise: false },
        qualityScore,
        storyFingerprint: aiRes.storyFingerprint || `gen_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        isBreaking: finalIsBreaking,
        notificationWorthy: finalNotificationWorthy,
        isGlobal,
        isGraphicOrBloody,
        isSensitiveVictimOrMinor: aiRes.isSensitiveVictimOrMinor === true,
        aiProcessed: true,
        aiProcessedAt: admin.firestore.FieldValue.serverTimestamp(),
        lastUpdated: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (resolvedState) {
        out.stateCode = resolvedState;
        out.state = EDITIONS[resolvedState].nameEn;
    }
    return out;
}
