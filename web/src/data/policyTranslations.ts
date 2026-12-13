import type { LanguageCode } from './editions';

export interface PolicySection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  highlightBox?: {
    title?: string;
    body: string;
    email?: string;
    note?: string;
  };
}

export interface PolicyDocContent {
  title: string;
  intro: string;
  sections: PolicySection[];
  closing?: string;
}

export type StaticPolicyKey =
  | 'about'
  | 'privacy'
  | 'terms'
  | 'content'
  | 'disclaimer'
  | 'ad'
  | 'data';

export interface ContactPageStrings {
  title: string;
  intro: string;
  formTitle: string;
  inquiryTypeLabel: string;
  inquiryTypes: {
    reporter: string;
    general: string;
    ads: string;
    other: string;
  };
  nameLabel: string;
  namePlaceholder: string;
  phoneLabel: string;
  phonePlaceholder: string;
  emailLabel: string;
  emailPlaceholder: string;
  stateLabel: string;
  districtLabel: string;
  districtPlaceholder: string;
  mandalPlaceholder: string;
  experienceLabel: string;
  experiencePlaceholder: string;
  messageLabelReporter: string;
  messageLabelGeneral: string;
  messagePlaceholderReporter: string;
  messagePlaceholderGeneral: string;
  submitBtn: string;
  submittingBtn: string;
  fillAllError: string;
  successMsg: string;
  errorGeneric: string;
  errorConfig: string;
  generalInquiriesHeading: string;
  generalInquiriesBody: string;
  emailPrefix: string;
  officeHeading: string;
  officeBody: string;
  closingNote: string;
}

export interface PolicyChromeStrings {
  backToPortal: string;
  back: string;
  reporterProfile: string;
  loadingAdmin: string;
  titles: Record<StaticPolicyKey | 'contact', string>;
}

export const POLICY_CHROME: Record<LanguageCode, PolicyChromeStrings> = {
  en: {
    backToPortal: 'News Portal',
    back: 'Back',
    reporterProfile: 'Reporter Profile',
    loadingAdmin: 'Loading Admin Panel...',
    titles: {
      about: 'About Us',
      privacy: 'Privacy Policy',
      terms: 'Terms of Service',
      content: 'Content Policy',
      disclaimer: 'Disclaimer',
      ad: 'Advertising Policy',
      data: 'Data Collection Policy',
      contact: 'Contact Us',
    },
  },
  te: {
    backToPortal: 'ప్రధాన వార్తల పోర్టల్',
    back: 'వెనుకకు',
    reporterProfile: 'రిపోర్టర్ ప్రొఫైల్',
    loadingAdmin: 'అడ్మిన్ ప్యానెల్ లోడ్ అవుతోంది...',
    titles: {
      about: 'మా గురించి',
      privacy: 'గోప్యతా విధానం',
      terms: 'నిబంధనలు & షరతులు',
      content: 'కంటెంట్ పాలసీ',
      disclaimer: 'డిస్‌క్లెయిమర్',
      ad: 'ప్రకటనల విధానం',
      data: 'డేటా సేకరణ పాలసీ',
      contact: 'మమ్మల్ని సంప్రదించండి',
    },
  },
  hi: {
    backToPortal: 'मुख्य समाचार पोर्टल',
    back: 'वापस जाएं',
    reporterProfile: 'रिपोर्टर प्रोफ़ाइल',
    loadingAdmin: 'एडमिन पैनल लोड हो रहा है...',
    titles: {
      about: 'हमारे बारे में',
      privacy: 'गोपनीयता नीति',
      terms: 'सेवा की शर्तें',
      content: 'सामग्री नीति',
      disclaimer: 'अस्वीकरण (डिस्क्लेमर)',
      ad: 'विज्ञापन नीति',
      data: 'डेटा संग्रह नीति',
      contact: 'हमसे संपर्क करें',
    },
  },
  pa: {
    backToPortal: 'ਮੁੱਖ ਖ਼ਬਰਾਂ ਪੋਰਟਲ',
    back: 'ਪਿੱਛੇ ਜਾਓ',
    reporterProfile: 'ਰਿਪੋਰਟਰ ਪ੍ਰੋਫਾਈਲ',
    loadingAdmin: 'ਐਡਮਿਨ ਪੈਨਲ ਲੋਡ ਹੋ ਰਿਹਾ ਹੈ...',
    titles: {
      about: 'ਸਾਡੇ ਬਾਰੇ',
      privacy: 'ਗੋਪਨੀਯਤਾ ਨੀਤੀ',
      terms: 'ਸੇਵਾ ਦੀਆਂ ਸ਼ਰਤਾਂ',
      content: 'ਸਮੱਗਰੀ ਨੀਤੀ',
      disclaimer: 'ਬੇਦਾਅਵਾ (Disclaimer)',
      ad: 'ਇਸ਼ਤਿਹਾਰ ਨੀਤੀ',
      data: 'ਡਾਟਾ ਸੰਗ੍ਰਹਿ ਨੀਤੀ',
      contact: 'ਸਾਡੇ ਨਾਲ ਸੰਪਰਕ ਕਰੋ',
    },
  },
  gu: {
    backToPortal: 'મુખ્ય સમાચાર પોર્ટલ',
    back: 'પાછા જાઓ',
    reporterProfile: 'રિપોર્ટર પ્રોફાઇલ',
    loadingAdmin: 'એડમિન પેનલ લોડ થઈ રહ્યું છે...',
    titles: {
      about: 'અમારા વિશે',
      privacy: 'ગોપનીયતા નીતિ',
      terms: 'સેવાની શરતો',
      content: 'સામગ્રી નીતિ',
      disclaimer: 'અસ્વીકરણ',
      ad: 'જાહેરાત નીતિ',
      data: 'ડેટા સંગ્રહ નીતિ',
      contact: 'અમારો સંપર્ક કરો',
    },
  },
  ta: {
    backToPortal: 'முதன்மை செய்தி தளம்',
    back: 'பின்செல்',
    reporterProfile: 'நிருபர் சுயவிவரம்',
    loadingAdmin: 'நிர்வாகப் பலகம் ஏற்றப்படுகிறது...',
    titles: {
      about: 'எங்களைப் பற்றி',
      privacy: 'தனியுரிமைக் கொள்கை',
      terms: 'சேவை விதிமுறைகள்',
      content: 'உள்ளடக்கக் கொள்கை',
      disclaimer: 'பொறுப்புத் துறப்பு',
      ad: 'விளம்பரக் கொள்கை',
      data: 'தரவு சேகரிப்புக் கொள்கை',
      contact: 'எங்களைத் தொடர்பு கொள்ள',
    },
  },
  kn: {
    backToPortal: 'ಮುಖ್ಯ ಸುದ್ದಿ ಪೋರ್ಟಲ್',
    back: 'ಹಿಂದಕ್ಕೆ',
    reporterProfile: 'ವರದಿಗಾರರ ಪ್ರೊಫೈಲ್',
    loadingAdmin: 'ಆಡಳಿತ ಫಲಕ ಲೋಡ್ ಆಗುತ್ತಿದೆ...',
    titles: {
      about: 'ನಮ್ಮ ಬಗ್ಗೆ',
      privacy: 'ಗೌಪ್ಯತಾ ನೀತಿ',
      terms: 'ಸೇವಾ ನಿಯಮಗಳು',
      content: 'ವಿಷಯ ನೀತಿ',
      disclaimer: 'ಹಕ್ಕುತ್ಯಾಗ (Disclaimer)',
      ad: 'ಜಾಹೀರಾತು ನೀತಿ',
      data: 'ಡೇಟಾ ಸಂಗ್ರಹಣೆ ನೀತಿ',
      contact: 'ನಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸಿ',
    },
  },
  ml: {
    backToPortal: 'പ്രധാന വാർത്താ പോർട്ടൽ',
    back: 'തിരികെ',
    reporterProfile: 'റിപ്പോർട്ടർ പ്രൊഫൈൽ',
    loadingAdmin: 'അഡ്മിൻ പാനൽ ലോഡ് ചെയ്യുന്നു...',
    titles: {
      about: 'ഞങ്ങളെക്കുറിച്ച്',
      privacy: 'സ്വകാര്യതാ നയം',
      terms: 'സേവന നിബന്ധനകൾ',
      content: 'ഉള്ളടക്ക നയം',
      disclaimer: 'നിരാകരണം',
      ad: 'പരസ്യ നയം',
      data: 'ഡാറ്റ ശേഖരണ നയം',
      contact: 'ഞങ്ങളെ ബന്ധപ്പെടുക',
    },
  },
  mr: {
    backToPortal: 'मुख्य बातम्या पोर्टल',
    back: 'मागे जा',
    reporterProfile: 'प्रतिनिधी प्रोफाइल',
    loadingAdmin: 'अ‍ॅडमिन पॅनल लोड होत आहे...',
    titles: {
      about: 'आमच्याबद्दल',
      privacy: 'गोपनीयता धोरण',
      terms: 'सेवा अटी व शर्ती',
      content: 'सामग्री धोरण',
      disclaimer: 'अस्वीकरण',
      ad: 'जाहिरात धोरण',
      data: 'डेटा संकलन धोरण',
      contact: 'आमच्याशी संपर्क साधा',
    },
  },
  bn: {
    backToPortal: 'মূল সংবাদ পোর্টাল',
    back: 'ফিরে যান',
    reporterProfile: 'প্রতিবেদক প্রোফাইল',
    loadingAdmin: 'অ্যাডমিন প্যানেল লোড হচ্ছে...',
    titles: {
      about: 'আমাদের সম্পর্কে',
      privacy: 'গোপনীয়তা নীতি',
      terms: 'পরিষেবার শর্তাবলী',
      content: 'বিষয়বস্তু নীতি',
      disclaimer: 'দাবিত্যাগ',
      ad: 'বিজ্ঞাপন নীতি',
      data: 'ডেটা সংগ্রহ নীতি',
      contact: 'যোগাযোগ করুন',
    },
  },
  or: {
    backToPortal: 'ମୁଖ୍ୟ ସମ୍ବାଦ ପୋର୍ଟାଲ୍',
    back: 'ପଛକୁ ଯାଆନ୍ତୁ',
    reporterProfile: 'ସାମ୍ବାଦିକ ପ୍ରୋଫାଇଲ୍',
    loadingAdmin: 'ଆଡମିନ୍ ପ୍ୟାନେଲ୍ ଲୋଡ୍ ହେଉଛି...',
    titles: {
      about: 'ଆମ ବିଷୟରେ',
      privacy: 'ଗୋପନୀୟତା ନୀତି',
      terms: 'ସେବା ସର୍ତ୍ତାବଳୀ',
      content: 'ବିଷୟବସ୍ତୁ ନୀତି',
      disclaimer: 'ଅସ୍ୱୀକରଣ',
      ad: 'ବିଜ୍ଞାପନ ନୀତି',
      data: 'ଡାଟା ସଂଗ୍ରହ ନୀତି',
      contact: 'ଆମ ସହିତ ଯୋଗାଯୋଗ କରନ୍ତୁ',
    },
  },
  as: {
    backToPortal: 'মুখ্য বাতৰি প’ৰ্টেল',
    back: 'পিছলৈ যাওক',
    reporterProfile: 'সাংবাদিকৰ প্ৰ’ফাইল',
    loadingAdmin: 'এডমিন পেনেল ল’ড হৈ আছে...',
    titles: {
      about: 'আমাৰ বিষয়ে',
      privacy: 'গোপনীয়তা নীতি',
      terms: 'সেৱাৰ চৰ্তাৱলী',
      content: 'বিষয়বস্তু নীতি',
      disclaimer: 'অস্বীকাৰ',
      ad: 'বিজ্ঞাপন নীতি',
      data: 'তথ্য সংগ্ৰহ নীতি',
      contact: 'আমাৰ সৈতে যোগাযোগ কৰক',
    },
  },
  ur: {
    backToPortal: 'مرکزی نیوز پورٹل',
    back: 'واپس جائیں',
    reporterProfile: 'رپورٹر پروفائل',
    loadingAdmin: 'ایڈمن پینل لوڈ ہو رہا ہے...',
    titles: {
      about: 'ہمارے بارے میں',
      privacy: 'رازداری کی پالیسی',
      terms: 'سروس کی شرائط',
      content: 'مواد کی پالیسی',
      disclaimer: 'اعلانِ دستبرداری',
      ad: 'اشتہاری پالیسی',
      data: 'ڈیٹا جمع کرنے کی پالیسی',
      contact: 'ہم سے رابطہ کریں',
    },
  },
};

export const CONTACT_STRINGS: Record<LanguageCode, ContactPageStrings> = {
  en: {
    title: 'Contact Us',
    intro:
      'Have questions, suggestions, or feedback about Alfa News? Whether you want to join as a local reporter, publish local advertisements, or reach our editorial desk, use the form below.',
    formTitle: 'Send Us Your Details',
    inquiryTypeLabel: 'Inquiry Type',
    inquiryTypes: {
      reporter: 'Join as Reporter',
      general: 'General Inquiry',
      ads: 'For Advertisements',
      other: 'Other',
    },
    nameLabel: 'Your Name',
    namePlaceholder: 'Full name',
    phoneLabel: 'Phone Number',
    phonePlaceholder: 'Mobile number',
    emailLabel: 'Email (Optional)',
    emailPlaceholder: 'Your email address',
    stateLabel: 'State / UT',
    districtLabel: 'District',
    districtPlaceholder: 'Select District',
    mandalPlaceholder: 'Select Sub-District',
    experienceLabel: 'Journalism Experience',
    experiencePlaceholder: 'e.g., 2 years or Fresher',
    messageLabelReporter: 'Why do you want to work with us?',
    messageLabelGeneral: 'Message',
    messagePlaceholderReporter: 'Tell us about your local reporting interests...',
    messagePlaceholderGeneral: 'Write your message here...',
    submitBtn: 'Submit Details',
    submittingBtn: 'Submitting...',
    fillAllError: 'Please fill in all required fields including district and sub-district.',
    successMsg: 'Your message has reached us successfully. Our team will contact you soon.',
    errorGeneric: 'A technical error occurred while sending your message. Please try again shortly.',
    errorConfig: 'Mail service configuration error on server. Please email contact@alfanews.app directly.',
    generalInquiriesHeading: 'For General Inquiries',
    generalInquiriesBody: 'You can reach our editorial and support desk via email. We reply as quickly as possible.',
    emailPrefix: 'Email:',
    officeHeading: 'Our Office',
    officeBody: 'If you wish to visit our office, please schedule an appointment in advance.',
    closingNote: 'We value your feedback and work continuously to improve local journalism across India.',
  },
  te: {
    title: 'మమ్మల్ని సంప్రదించండి',
    intro:
      'ఆల్ఫా న్యూస్ గురించి మీకు ఏవైనా ప్రశ్నలు, సూచనలు లేదా అభిప్రాయాలు ఉన్నాయా? మీరు మాతో రిపోర్టర్‌గా చేరాలనుకున్నా లేదా ప్రకటనలు ఇవ్వాలనుకున్నా ఈ ఫారమ్ ద్వారా సంప్రదించండి.',
    formTitle: 'మీ వివరాలను పంపండి',
    inquiryTypeLabel: 'సందేశం రకం',
    inquiryTypes: {
      reporter: 'రిపోర్టర్‌గా చేరండి',
      general: 'సాధారణ సందేశం',
      ads: 'ప్రకటనల కోసం',
      other: 'ఇతర',
    },
    nameLabel: 'మీ పేరు',
    namePlaceholder: 'పూర్తి పేరు',
    phoneLabel: 'ఫోన్ నంబర్',
    phonePlaceholder: 'మొబైల్ నంబర్',
    emailLabel: 'ఈమెయిల్ (ఐచ్ఛికం)',
    emailPlaceholder: 'మీ ఈమెయిల్ ఐడి',
    stateLabel: 'రాష్ట్రం',
    districtLabel: 'జిల్లా',
    districtPlaceholder: 'జిల్లాను ఎంచుకోండి',
    mandalPlaceholder: 'మండలం / తహసీల్ ఎంచుకోండి',
    experienceLabel: 'జర్నలిజంలో అనుభవం',
    experiencePlaceholder: 'ఉదా: 2 సంవత్సరాలు లేదా ఫ్రెషర్',
    messageLabelReporter: 'మాతో ఎందుకు పని చేయాలనుకుంటున్నారు?',
    messageLabelGeneral: 'సందేశం',
    messagePlaceholderReporter: 'మీ ఆసక్తులను ఇక్కడ రాయండి...',
    messagePlaceholderGeneral: 'మీ సందేశాన్ని ఇక్కడ రాయండి...',
    submitBtn: 'వివరాలను సమర్పించండి',
    submittingBtn: 'సమర్పిస్తోంది...',
    fillAllError: 'దయచేసి జిల్లా మరియు మండలంతో సహా అన్ని వివరాలను పూరించండి.',
    successMsg: 'మీ సందేశం మాకు విజయవంతంగా చేరింది! మా ప్రతినిధి మిమ్మల్ని త్వరలో సంప్రదిస్తారు.',
    errorGeneric: 'సందేశం పంపడంలో సాంకేతిక లోపం ఏర్పడింది. దయచేసి కాసేపటి తర్వాత ప్రయత్నించండి.',
    errorConfig: 'సర్వర్‌లో మెయిల్ కాన్ఫిగరేషన్ లోపం ఉంది. దయచేసి contact@alfanews.app కు ఈమెయిల్ చేయండి.',
    generalInquiriesHeading: 'సాధారణ విచారణల కోసం',
    generalInquiriesBody: 'మీరు మమ్మల్ని ఇమెయిల్ ద్వారా సంప్రదించవచ్చు. మేము వీలైనంత త్వరగా ప్రత్యుత్తరం ఇస్తాము.',
    emailPrefix: 'ఇమెయిల్:',
    officeHeading: 'మా కార్యాలయం',
    officeBody: 'మీరు మా కార్యాలయాన్ని సందర్శించాలనుకుంటే, దయచేసి ముందుగా అపాయింట్‌మెంట్ తీసుకోండి.',
    closingNote: 'మేము మీ అభిప్రాయానికి విలువ ఇస్తాము మరియు మా సేవలను నిరంతరం మెరుగుపరుస్తాము.',
  },
  hi: {
    title: 'हमसे संपर्क करें',
    intro:
      'क्या आपके पास अल्फा न्यूज़ के बारे में कोई प्रश्न, सुझाव या प्रतिक्रिया है? यदि आप रिपोर्टर के रूप में जुड़ना चाहते हैं या विज्ञापन देना चाहते हैं, तो नीचे दिए गए फ़ॉर्म से संपर्क करें।',
    formTitle: 'अपना विवरण भेजें',
    inquiryTypeLabel: 'संदेश का प्रकार',
    inquiryTypes: {
      reporter: 'रिपोर्टर के रूप में जुड़ें',
      general: 'सामान्य पूछताछ',
      ads: 'विज्ञापन के लिए',
      other: 'अन्य',
    },
    nameLabel: 'आपका नाम',
    namePlaceholder: 'पूरा नाम',
    phoneLabel: 'फ़ोन नंबर',
    phonePlaceholder: 'मोबाइल नंबर',
    emailLabel: 'ईमेल (वैकल्पिक)',
    emailPlaceholder: 'आपका ईमेल पता',
    stateLabel: 'राज्य / केंद्र शासित प्रदेश',
    districtLabel: 'जिला',
    districtPlaceholder: 'जिला चुनें',
    mandalPlaceholder: 'तहसील / क्षेत्र चुनें',
    experienceLabel: 'पत्रकारिता का अनुभव',
    experiencePlaceholder: 'उदा: 2 वर्ष या फ्रेशर',
    messageLabelReporter: 'आप हमारे साथ क्यों काम करना चाहते हैं?',
    messageLabelGeneral: 'संदेश',
    messagePlaceholderReporter: 'अपनी रुचि के बारे में यहाँ लिखें...',
    messagePlaceholderGeneral: 'अपना संदेश यहाँ लिखें...',
    submitBtn: 'विवरण सबमिट करें',
    submittingBtn: 'भेजा जा रहा है...',
    fillAllError: 'कृपया जिले और तहसील सहित सभी आवश्यक विवरण भरें।',
    successMsg: 'आपका संदेश सफलतापूर्वक प्राप्त हो गया है! हमारी टीम शीघ्र ही आपसे संपर्क करेगी।',
    errorGeneric: 'संदेश भेजने में तकनीकी त्रुटि हुई। कृपया थोड़ी देर बाद पुनः प्रयास करें।',
    errorConfig: 'सर्वर मेल कॉन्फ़िगरेशन में समस्या है। कृपया contact@alfanews.app पर ईमेल करें।',
    generalInquiriesHeading: 'सामान्य पूछताछ के लिए',
    generalInquiriesBody: 'आप हमें ईमेल के माध्यम से संपर्क कर सकते हैं। हम जल्द से जल्द उत्तर देंगे।',
    emailPrefix: 'ईमेल:',
    officeHeading: 'हमारा कार्यालय',
    officeBody: 'यदि आप हमारे कार्यालय आना चाहते हैं, तो कृपया पहले अपॉइंटमेंट लें।',
    closingNote: 'हम आपकी प्रतिक्रिया का सम्मान करते हैं और अपनी सेवाओं को बेहतर बनाने के लिए निरंतर प्रयासरत हैं।',
  },
  pa: {
    title: 'ਸਾਡੇ ਨਾਲ ਸੰਪਰਕ ਕਰੋ',
    intro:
      'ਕੀ ਤੁਹਾਡੇ ਕੋਲ ਅਲਫ਼ਾ ਨਿਊਜ਼ ਬਾਰੇ ਕੋਈ ਸਵਾਲ ਜਾਂ ਸੁਝਾਅ ਹਨ? ਰਿਪੋਰਟਰ ਵਜੋਂ ਜੁੜਨ ਜਾਂ ਇਸ਼ਤਿਹਾਰ ਦੇਣ ਲਈ ਹੇਠਾਂ ਦਿੱਤਾ ਫਾਰਮ ਭਰੋ।',
    formTitle: 'ਆਪਣੇ ਵੇਰਵੇ ਭੇਜੋ',
    inquiryTypeLabel: 'ਸੁਨੇਹੇ ਦੀ ਕਿਸਮ',
    inquiryTypes: {
      reporter: 'ਰਿਪੋਰਟਰ ਵਜੋਂ ਜੁੜੋ',
      general: 'ਆਮ ਪੁੱਛਗਿੱਛ',
      ads: 'ਇਸ਼ਤਿਹਾਰਾਂ ਲਈ',
      other: 'ਹੋਰ',
    },
    nameLabel: 'ਤੁਹਾਡਾ ਨਾਮ',
    namePlaceholder: 'ਪੂਰਾ ਨਾਮ',
    phoneLabel: 'ਫ਼ੋਨ ਨੰਬਰ',
    phonePlaceholder: 'ਮੋਬਾਈਲ ਨੰਬਰ',
    emailLabel: 'ਈਮੇਲ (ਵਿਕਲਪਿਕ)',
    emailPlaceholder: 'ਤੁਹਾਡਾ ਈਮੇਲ',
    stateLabel: 'ਰਾਜ / UT',
    districtLabel: 'ਜ਼ਿਲ੍ਹਾ',
    districtPlaceholder: 'ਜ਼ਿਲ੍ਹਾ ਚੁਣੋ',
    mandalPlaceholder: 'ਤਹਿਸੀਲ ਚੁਣੋ',
    experienceLabel: 'ਪੱਤਰਕਾਰੀ ਦਾ ਤਜਰਬਾ',
    experiencePlaceholder: 'ਉਦਾ: 2 ਸਾਲ ਜਾਂ ਫ੍ਰੈਸ਼ਰ',
    messageLabelReporter: 'ਤੁਸੀਂ ਸਾਡੇ ਨਾਲ ਕਿਉਂ ਕੰਮ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ?',
    messageLabelGeneral: 'ਸੁਨੇਹਾ',
    messagePlaceholderReporter: 'ਆਪਣੀ ਦਿਲਚਸਪੀ ਇੱਥੇ ਲਿਖੋ...',
    messagePlaceholderGeneral: 'ਆਪਣਾ ਸੁਨੇਹਾ ਇੱਥੇ ਲਿਖੋ...',
    submitBtn: 'ਵੇਰਵੇ ਭੇਜੋ',
    submittingBtn: 'ਭੇਜਿਆ ਜਾ ਰਿਹਾ ਹੈ...',
    fillAllError: 'ਕਿਰਪਾ ਕਰਕੇ ਜ਼ਿਲ੍ਹਾ ਅਤੇ ਤਹਿਸੀਲ ਸਮੇਤ ਸਾਰੇ ਵੇਰਵੇ ਭਰੋ।',
    successMsg: 'ਤੁਹਾਡਾ ਸੁਨੇਹਾ ਸਫਲਤਾਪੂਰਵਕ ਮਿਲ ਗਿਆ ਹੈ! ਸਾਡੀ ਟੀਮ ਜਲਦੀ ਸੰਪਰਕ ਕਰੇਗੀ।',
    errorGeneric: 'ਸੁਨੇਹਾ ਭੇਜਣ ਵਿੱਚ ਤਕਨੀਕੀ ਸਮੱਸਿਆ ਆਈ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।',
    errorConfig: 'ਸਰਵਰ ਮੇਲ ਸੈਟਿੰਗ ਵਿੱਚ ਗੜਬੜ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ contact@alfanews.app ਤੇ ਈਮੇਲ ਕਰੋ।',
    generalInquiriesHeading: 'ਆਮ ਪੁੱਛਗਿੱਛ ਲਈ',
    generalInquiriesBody: 'ਤੁਸੀਂ ਈਮੇਲ ਰਾਹੀਂ ਸਾਡੇ ਨਾਲ ਸੰਪਰਕ ਕਰ ਸਕਦੇ ਹੋ। ਅਸੀਂ ਜਲਦੀ ਜਵਾਬ ਦੇਵਾਂਗੇ।',
    emailPrefix: 'ਈਮੇਲ:',
    officeHeading: 'ਸਾਡਾ ਦਫ਼ਤਰ',
    officeBody: 'ਜੇਕਰ ਤੁਸੀਂ ਸਾਡੇ ਦਫ਼ਤਰ ਆਉਣਾ ਚਾਹੁੰਦੇ ਹੋ ਤਾਂ ਪਹਿਲਾਂ ਸਮਾਂ ਲਓ।',
    closingNote: 'ਅਸੀਂ ਤੁਹਾਡੇ ਸੁਝਾਵਾਂ ਦੀ ਕਦਰ ਕਰਦੇ ਹਾਂ ਅਤੇ ਸੇਵਾਵਾਂ ਨੂੰ ਹੋਰ ਬਿਹਤਰ ਬਣਾਉਂਦੇ ਰਹਿੰਦੇ ਹਾਂ।',
  },
  gu: {
    title: 'અમારો સંપર્ક કરો',
    intro:
      'આલ્ફા ન્યૂઝ વિશે કોઈ પ્રશ્નો કે સૂચનો છે? રિપોર્ટર તરીકે જોડાવા અથવા જાહેરાત માટે નીચેનું ફોર્મ ભરો.',
    formTitle: 'તમારી વિગતો મોકલો',
    inquiryTypeLabel: 'સંદેશનો પ્રકાર',
    inquiryTypes: {
      reporter: 'રિપોર્ટર તરીકે જોડાઓ',
      general: 'સામાન્ય પૂછપરછ',
      ads: 'જાહેરાત માટે',
      other: 'અન્ય',
    },
    nameLabel: 'તમારું નામ',
    namePlaceholder: 'પૂરું નામ',
    phoneLabel: 'ફોન નંબર',
    phonePlaceholder: 'મોબાઇલ નંબર',
    emailLabel: 'ઇમેઇલ (વૈકલ્પિક)',
    emailPlaceholder: 'તમારું ઇમેઇલ',
    stateLabel: 'રાજ્ય / UT',
    districtLabel: 'જિલ્લો',
    districtPlaceholder: 'જિલ્લો પસંદ કરો',
    mandalPlaceholder: 'તાલુકો પસંદ કરો',
    experienceLabel: 'પત્રકારત્વનો અનુભવ',
    experiencePlaceholder: 'દા.ત. 2 વર્ષ અથવા ફ્રેશર',
    messageLabelReporter: 'તમે અમારી સાથે કેમ કામ કરવા માંગો છો?',
    messageLabelGeneral: 'સંદેશ',
    messagePlaceholderReporter: 'તમારી રુચિ વિશે લખો...',
    messagePlaceholderGeneral: 'તમારો સંદેશ અહીં લખો...',
    submitBtn: 'વિગતો સબમિટ કરો',
    submittingBtn: 'મોકલાઈ રહ્યું છે...',
    fillAllError: 'કૃપા કરીને જિલ્લો અને તાલુકા સહિત તમામ જરૂરી વિગતો ભરો.',
    successMsg: 'તમારો સંદેશ સફળતાપૂર્વક મળી ગયો છે! અમારી ટીમ ટૂંક સમયમાં સંપર્ક કરશે.',
    errorGeneric: 'સંદેશ મોકલવામાં તકનીકી ખામી આવી. કૃપા કરીને થોડીવાર પછી પ્રયાસ કરો.',
    errorConfig: 'સર્વર મેઇલ સેટિંગમાં ખામી છે. કૃપા કરીને contact@alfanews.app પર ઇમેઇલ કરો.',
    generalInquiriesHeading: 'સામાન્ય પૂછપરછ માટે',
    generalInquiriesBody: 'તમે અમને ઇમેઇલ દ્વારા સંપર્ક કરી શકો છો. અમે શક્ય તેટલી વહેલી તકે જવાબ આપીશું.',
    emailPrefix: 'ઇમેઇલ:',
    officeHeading: 'અમારી ઓફિસ',
    officeBody: 'અમારી ઓફિસની મુલાકાત લેવા માટે કૃપા કરીને અગાઉથી એપોઇન્ટમેન્ટ લો.',
    closingNote: 'અમે તમારા પ્રતિભાવને મહત્વ આપીએ છીએ અને અમારી સેવા સુધારવા સતત પ્રયત્નશીલ છીએ.',
  },
  ta: {
    title: 'எங்களைத் தொடர்பு கொள்ள',
    intro:
      'ஆல்பா நியூஸ் பற்றிய கேள்விகள், ஆலோசனைகள் அல்லது கருத்துகள் உள்ளதா? நிருபராக இணைய அல்லது விளம்பரங்களுக்கு கீழேயுள்ள படிவத்தைப் பயன்படுத்தவும்.',
    formTitle: 'உங்கள் விவரங்களை அனுப்பவும்',
    inquiryTypeLabel: 'விசாரணை வகை',
    inquiryTypes: {
      reporter: 'நிருபராக இணைய',
      general: 'பொதுவான விசாரணை',
      ads: 'விளம்பரங்களுக்கு',
      other: 'மற்றவை',
    },
    nameLabel: 'உங்கள் பெயர்',
    namePlaceholder: 'முழுப் பெயர்',
    phoneLabel: 'தொலைபேசி எண்',
    phonePlaceholder: 'மொபைல் எண்',
    emailLabel: 'மின்னஞ்சல் (விருப்பமானது)',
    emailPlaceholder: 'உங்கள் மின்னஞ்சல்',
    stateLabel: 'மாநிலம் / UT',
    districtLabel: 'மாவட்டம்',
    districtPlaceholder: 'மாவட்டத்தைத் தேர்ந்தெடுக்கவும்',
    mandalPlaceholder: 'வட்டத்தைத் தேர்ந்தெடுக்கவும்',
    experienceLabel: 'இதழியல் அனுபவம்',
    experiencePlaceholder: 'எ.கா: 2 ஆண்டுகள் அல்லது புதியவர்',
    messageLabelReporter: 'எங்களுடன் ஏன் பணியாற்ற விரும்புகிறீர்கள்?',
    messageLabelGeneral: 'செய்தி',
    messagePlaceholderReporter: 'உங்கள் ஆர்வங்களை இங்கே எழுதவும்...',
    messagePlaceholderGeneral: 'உங்கள் செய்தியை இங்கே எழுதவும்...',
    submitBtn: 'விவரங்களைச் சமர்ப்பிக்கவும்',
    submittingBtn: 'அனுப்பப்படுகிறது...',
    fillAllError: 'மாவட்டம் மற்றும் வட்டம் உட்பட அனைத்து விவரங்களையும் நிரப்பவும்.',
    successMsg: 'உங்கள் செய்தி வெற்றிகரமாகப் பெறப்பட்டது! எங்கள் குழு விரைவில் உங்களைத் தொடர்பு கொள்ளும்.',
    errorGeneric: 'செய்தி அனுப்புவதில் தொழில்நுட்பப் பிழை ஏற்பட்டது. சிறிது நேரத்தில் மீண்டும் முயற்சிக்கவும்.',
    errorConfig: 'சர்வர் மின்னஞ்சல் அமைப்பில் பிழை. contact@alfanews.app என்ற முகவரிக்கு மின்னஞ்சல் அனுப்பவும்.',
    generalInquiriesHeading: 'பொதுவான விசாரணைகளுக்கு',
    generalInquiriesBody: 'மின்னஞ்சல் மூலம் எங்களைத் தொடர்பு கொள்ளலாம். விரைவில் பதிலளிப்போம்.',
    emailPrefix: 'மின்னஞ்சல்:',
    officeHeading: 'எங்கள் அலுவலகம்',
    officeBody: 'எங்கள் அலுவலகத்திற்கு நேரில் வர விரும்பினால் முன்பதிவு செய்து கொள்ளவும்.',
    closingNote: 'உங்கள் கருத்துகளுக்கு மதிப்பளிக்கிறோம்; எங்கள் செய்தி சேவையை தொடர்ந்து மேம்படுத்துகிறோம்.',
  },
  kn: {
    title: 'ನಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸಿ',
    intro:
      'ಆಲ್ಫಾ ನ್ಯೂಸ್ ಬಗ್ಗೆ ಪ್ರಶ್ನೆಗಳು ಅಥವಾ ಸಲಹೆಗಳಿವೆಯೇ? ವರದಿಗಾರರಾಗಿ ಸೇರಲು ಅಥವಾ ಜಾಹೀರಾತುಗಳಿಗಾಗಿ ಕೆಳಗಿನ ಫಾರ್ಮ್ ಬಳಸಿ.',
    formTitle: 'ನಿಮ್ಮ ವಿವರಗಳನ್ನು ಕಳುಹಿಸಿ',
    inquiryTypeLabel: 'ಸಂದೇಶದ ಪ್ರಕಾರ',
    inquiryTypes: {
      reporter: 'ವರದಿಗಾರರಾಗಿ ಸೇರಿ',
      general: 'ಸಾಮಾನ್ಯ ವಿಚಾರಣೆ',
      ads: 'ಜಾಹೀರಾತುಗಳಿಗಾಗಿ',
      other: 'ಇತರೆ',
    },
    nameLabel: 'ನಿಮ್ಮ ಹೆಸರು',
    namePlaceholder: 'ಪೂರ್ಣ ಹೆಸರು',
    phoneLabel: 'ಫೋನ್ ಸಂಖ್ಯೆ',
    phonePlaceholder: 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ',
    emailLabel: 'ಇಮೇಲ್ (ಐಚ್ಛಿಕ)',
    emailPlaceholder: 'ನಿಮ್ಮ ಇಮೇಲ್',
    stateLabel: 'ರಾಜ್ಯ / UT',
    districtLabel: 'ಜಿಲ್ಲೆ',
    districtPlaceholder: 'ಜಿಲ್ಲೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ',
    mandalPlaceholder: 'ತಾಲೂಕನ್ನು ಆಯ್ಕೆಮಾಡಿ',
    experienceLabel: 'ಪತ್ರಿಕೋದ್ಯಮ ಅನುಭವ',
    experiencePlaceholder: 'ಉದಾ: 2 ವರ್ಷಗಳು ಅಥವಾ ಫ್ರೆಷರ್',
    messageLabelReporter: 'ನಮ್ಮೊಂದಿಗೆ ಏಕೆ ಕೆಲಸ ಮಾಡಲು ಬಯಸುತ್ತೀರಿ?',
    messageLabelGeneral: 'ಸಂದೇಶ',
    messagePlaceholderReporter: 'ನಿಮ್ಮ ಆಸಕ್ತಿಯನ್ನು ಇಲ್ಲಿ ಬರೆಯಿರಿ...',
    messagePlaceholderGeneral: 'ನಿಮ್ಮ ಸಂದೇಶವನ್ನು ಇಲ್ಲಿ ಬರೆಯಿರಿ...',
    submitBtn: 'ವಿವರಗಳನ್ನು ಸಲ್ಲಿಸಿ',
    submittingBtn: 'ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ...',
    fillAllError: 'ದಯವಿಟ್ಟು ಜಿಲ್ಲೆ ಮತ್ತು ತಾಲೂಕು ಸೇರಿದಂತೆ ಎಲ್ಲಾ ವಿವರಗಳನ್ನು ಭರ್ತಿ ಮಾಡಿ.',
    successMsg: 'ನಿಮ್ಮ ಸಂದೇಶ ಯಶಸ್ವಿಯಾಗಿ ತಲುಪಿದೆ! ನಮ್ಮ ತಂಡ ಶೀಘ್ರದಲ್ಲೇ ಸಂಪರ್ಕಿಸುತ್ತದೆ.',
    errorGeneric: 'ಸಂದೇಶ ಕಳುಹಿಸುವಾಗ ತಾಂತ್ರಿಕ ದೋಷ ಉಂಟಾಗಿದೆ. ದಯವಿಟ್ಟು ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.',
    errorConfig: 'ಸರ್ವರ್ ಮೇಲ್ ದೋಷ. ದಯವಿಟ್ಟು contact@alfanews.app ಗೆ ಇಮೇಲ್ ಮಾಡಿ.',
    generalInquiriesHeading: 'ಸಾಮಾನ್ಯ ವಿಚಾರಣೆಗಳಿಗೆ',
    generalInquiriesBody: 'ನೀವು ಇಮೇಲ್ ಮೂಲಕ ನಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸಬಹುದು. ನಾವು ಆದಷ್ಟು ಬೇಗ ಉತ್ತರಿಸುತ್ತೇವೆ.',
    emailPrefix: 'ಇಮೇಲ್:',
    officeHeading: 'ನಮ್ಮ ಕಚೇರಿ',
    officeBody: 'ನಮ್ಮ ಕಚೇರಿಗೆ ಭೇಟಿ ನೀಡಲು ಮುಂಚಿತವಾಗಿ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಪಡೆಯಿರಿ.',
    closingNote: 'ನಿಮ್ಮ ಪ್ರತಿಕ್ರಿಯೆಗೆ ನಾವು ಬೆಲೆ ನೀಡುತ್ತೇವೆ ಮತ್ತು ಸೇವೆಯನ್ನು ನಿರಂತರವಾಗಿ ಸುಧಾರಿಸುತ್ತೇವೆ.',
  },
  ml: {
    title: 'ഞങ്ങളെ ബന്ധപ്പെടുക',
    intro:
      'ആൽഫാ ന്യൂസിനെക്കുറിച്ച് ചോദ്യങ്ങളോ നിർദ്ദേശങ്ങളോ ഉണ്ടോ? റിപ്പോർട്ടറായി ചേരാനോ പരസ്യങ്ങൾക്കോ താഴെയുള്ള ഫോം പൂരിപ്പിക്കുക.',
    formTitle: 'നിങ്ങളുടെ വിവരങ്ങൾ അയയ്ക്കുക',
    inquiryTypeLabel: 'അന്വേഷണ തരം',
    inquiryTypes: {
      reporter: 'റിപ്പോർട്ടറായി ചേരുക',
      general: 'പൊതുവായ അന്വേഷണം',
      ads: 'പരസ്യങ്ങൾക്കായി',
      other: 'മറ്റുള്ളവ',
    },
    nameLabel: 'നിങ്ങളുടെ പേര്',
    namePlaceholder: 'പൂർണ്ണമായ പേര്',
    phoneLabel: 'ഫോൺ നമ്പർ',
    phonePlaceholder: 'മൊബൈൽ നമ്പർ',
    emailLabel: 'ഇമെയിൽ (ഐച്ഛികം)',
    emailPlaceholder: 'നിങ്ങളുടെ ഇമെയിൽ',
    stateLabel: 'സംസ്ഥാനം / UT',
    districtLabel: 'ജില്ല',
    districtPlaceholder: 'ജില്ല തിരഞ്ഞെടുക്കുക',
    mandalPlaceholder: 'താലൂക്ക് തിരഞ്ഞെടുക്കുക',
    experienceLabel: 'പത്രപ്രവർത്തന പരിചയം',
    experiencePlaceholder: 'ഉദാ: 2 വർഷം അല്ലെങ്കിൽ ഫ്രഷർ',
    messageLabelReporter: 'ഞങ്ങളോടൊപ്പം പ്രവർത്തിക്കാൻ ആഗ്രഹിക്കുന്നത് എന്തുകൊണ്ട്?',
    messageLabelGeneral: 'സന്ദേശം',
    messagePlaceholderReporter: 'നിങ്ങളുടെ താൽപ്പര്യങ്ങൾ ഇവിടെ എഴുതുക...',
    messagePlaceholderGeneral: 'നിങ്ങളുടെ സന്ദേശം ഇവിടെ എഴുതുക...',
    submitBtn: 'വിവരങ്ങൾ സമർപ്പിക്കുക',
    submittingBtn: 'അയയ്ക്കുന്നു...',
    fillAllError: 'ജില്ലയും താലൂക്കും ഉൾപ്പെടെ എല്ലാ വിവരങ്ങളും പൂരിപ്പിക്കുക.',
    successMsg: 'നിങ്ങളുടെ സന്ദേശം വിജയകരമായി ലഭിച്ചു! ഞങ്ങളുടെ ടീം ഉടൻ ബന്ധപ്പെടും.',
    errorGeneric: 'സന്ദേശം അയയ്ക്കുന്നതിൽ സാങ്കേതിക പിശക് സംഭവിച്ചു. അല്പസമയത്തിനുശേഷം ശ്രമിക്കുക.',
    errorConfig: 'സെർവർ മെയിൽ പിശക്. contact@alfanews.app എന്ന വിലാസത്തിൽ ഇമെയിൽ ചെയ്യുക.',
    generalInquiriesHeading: 'പൊതുവായ അന്വേഷണങ്ങൾക്ക്',
    generalInquiriesBody: 'ഇമെയിൽ വഴി ഞങ്ങളെ ബന്ധപ്പെടാം. എത്രയും വേഗം മറുപടി നൽകുന്നതാണ്.',
    emailPrefix: 'ഇമെയിൽ:',
    officeHeading: 'ഞങ്ങളുടെ ഓഫീസ്',
    officeBody: 'ഓഫീസ് സന്ദർശിക്കുന്നതിന് മുമ്പ് ദയവായി അപ്പോയിന്റ്മെന്റ് എടുക്കുക.',
    closingNote: 'നിങ്ങളുടെ അഭിപ്രായങ്ങൾക്ക് ഞങ്ങൾ വില കൽപ്പിക്കുന്നു; സേവനം തുടർച്ചയായി മെച്ചപ്പെടുത്തുന്നു.',
  },
  mr: {
    title: 'आमच्याशी संपर्क साधा',
    intro:
      'अल्फा न्यूजबाबत तुमचे काही प्रश्न किंवा सूचना आहेत का? प्रतिनिधी म्हणून जोडण्यासाठी किंवा जाहिरातींसाठी खालील फॉर्म भरा.',
    formTitle: 'तुमची माहिती पाठवा',
    inquiryTypeLabel: 'संदेशाचा प्रकार',
    inquiryTypes: {
      reporter: 'प्रतिनिधी म्हणून सामील व्हा',
      general: 'सामान्य चौकशी',
      ads: 'जाहिरातींसाठी',
      other: 'इतर',
    },
    nameLabel: 'तुमचे नाव',
    namePlaceholder: 'पूर्ण नाव',
    phoneLabel: 'फोन नंबर',
    phonePlaceholder: 'मोबाईल नंबर',
    emailLabel: 'ईमेल (पर्यायी)',
    emailPlaceholder: 'तुमचा ईमेल आयडी',
    stateLabel: 'राज्य / UT',
    districtLabel: 'जिल्हा',
    districtPlaceholder: 'जिल्हा निवडा',
    mandalPlaceholder: 'तालुका निवडा',
    experienceLabel: 'पत्रकारितेचा अनुभव',
    experiencePlaceholder: 'उदा. 2 वर्षे किंवा फ्रेशर',
    messageLabelReporter: 'तुम्हाला आमच्यासोबत का काम करायचे आहे?',
    messageLabelGeneral: 'संदेश',
    messagePlaceholderReporter: 'तुमची आवड येथे लिहा...',
    messagePlaceholderGeneral: 'तुमचा संदेश येथे लिहा...',
    submitBtn: 'माहिती सबमिट करा',
    submittingBtn: 'पाठवले जात आहे...',
    fillAllError: 'कृपया जिल्हा आणि तालुक्यासह सर्व आवश्यक माहिती भरा.',
    successMsg: 'तुमचा संदेश यशस्वीरित्या पोहोचला आहे! आमची टीम लवकरच संपर्क साधेल.',
    errorGeneric: 'संदेश पाठवताना तांत्रिक अडचण आली. कृपया थोड्या वेळाने प्रयत्न करा.',
    errorConfig: 'सर्व्हर मेल सेटिंगमध्ये त्रुटी आहे. कृपया contact@alfanews.app वर ईमेल करा.',
    generalInquiriesHeading: 'सामान्य चौकशीसाठी',
    generalInquiriesBody: 'तुम्ही आम्हाला ईमेलद्वारे संपर्क करू शकता. आम्ही शक्य तितक्या लवकर उत्तर देऊ.',
    emailPrefix: 'ईमेल:',
    officeHeading: 'आमचे कार्यालय',
    officeBody: 'आमच्या कार्यालयात येण्यापूर्वी कृपया वेळ निश्चित करा.',
    closingNote: 'आम्ही तुमच्या अभिप्रायाचा आदर करतो आणि सेवा सुधारण्यासाठी सतत प्रयत्नशील आहोत.',
  },
  bn: {
    title: 'যোগাযোগ করুন',
    intro:
      'আলফা নিউজ সম্পর্কে কোনো প্রশ্ন, পরামর্শ বা মতামত আছে কি? প্রতিবেদক হিসেবে যোগ দিতে বা বিজ্ঞাপনের জন্য নিচের ফর্মটি পূরণ করুন।',
    formTitle: 'আপনার বিবরণ পাঠান',
    inquiryTypeLabel: 'বার্তার ধরন',
    inquiryTypes: {
      reporter: 'প্রতিবেদক হিসেবে যোগ দিন',
      general: 'সাধারণ জিজ্ঞাসা',
      ads: 'বিজ্ঞাপনের জন্য',
      other: 'অন্যান্য',
    },
    nameLabel: 'আপনার নাম',
    namePlaceholder: 'সম্পূর্ণ নাম',
    phoneLabel: 'ফোন নম্বর',
    phonePlaceholder: 'মোবাইল নম্বর',
    emailLabel: 'ইমেল (ঐচ্ছিক)',
    emailPlaceholder: 'আপনার ইমেল',
    stateLabel: 'রাজ্য / UT',
    districtLabel: 'জেলা',
    districtPlaceholder: 'জেলা নির্বাচন করুন',
    mandalPlaceholder: 'ব্লক / মহকুমা নির্বাচন করুন',
    experienceLabel: 'সাংবাদিকতার অভিজ্ঞতা',
    experiencePlaceholder: 'যেমন: ২ বছর বা ফ্রেশার',
    messageLabelReporter: 'কেন আমাদের সাথে কাজ করতে চান?',
    messageLabelGeneral: 'বার্তা',
    messagePlaceholderReporter: 'আপনার আগ্রহ এখানে লিখুন...',
    messagePlaceholderGeneral: 'আপনার বার্তা এখানে লিখুন...',
    submitBtn: 'বিবরণ জমা দিন',
    submittingBtn: 'পাঠানো হচ্ছে...',
    fillAllError: 'অনুগ্রহ করে জেলা ও ব্লকসহ সমস্ত প্রয়োজনীয় তথ্য পূরণ করুন।',
    successMsg: 'আপনার বার্তা সফলভাবে পৌঁছেছে! আমাদের দল শীঘ্রই যোগাযোগ করবে।',
    errorGeneric: 'বার্তা পাঠাতে প্রযুক্তিগত সমস্যা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
    errorConfig: 'সার্ভার ইমেল কনফিগারেশন ত্রুটি। সরাসরি contact@alfanews.app-এ ইমেল করুন।',
    generalInquiriesHeading: 'সাধারণ জিজ্ঞাসার জন্য',
    generalInquiriesBody: 'আপনি ইমেলের মাধ্যমে আমাদের সাথে যোগাযোগ করতে পারেন। আমরা দ্রুত উত্তর দেব।',
    emailPrefix: 'ইমেল:',
    officeHeading: 'আমাদের অফিস',
    officeBody: 'আমাদের অফিসে আসার আগে অনুগ্রহ করে অ্যাপয়েন্টমেন্ট নিন।',
    closingNote: 'আমরা আপনার মতামতকে মূল্য দিই এবং আমাদের পরিষেবা উন্নত করতে প্রতিশ্রুতিবদ্ধ।',
  },
  or: {
    title: 'ଆମ ସହିତ ଯୋଗାଯୋଗ କରନ୍ତୁ',
    intro:
      'ଆଲଫା ନ୍ୟୁଜ୍ ବିଷୟରେ କୌଣସି ପ୍ରଶ୍ନ କିମ୍ବା ପରାମର୍ଶ ଅଛି କି? ସାମ୍ବାଦିକ ଭାବରେ ଯୋଗଦେବାକୁ କିମ୍ବା ବିଜ୍ଞାପନ ପାଇଁ ତଳେ ଥିବା ଫର୍ମ ପୂରଣ କରନ୍ତୁ।',
    formTitle: 'ଆପଣଙ୍କ ବିବରଣୀ ପଠାନ୍ତୁ',
    inquiryTypeLabel: 'ବାର୍ତ୍ତାର ପ୍ରକାର',
    inquiryTypes: {
      reporter: 'ସାମ୍ବାଦିକ ଭାବରେ ଯୋଗଦିଅନ୍ତୁ',
      general: 'ସାଧାରଣ ଅନୁସନ୍ଧାନ',
      ads: 'ବିଜ୍ଞାପନ ପାଇଁ',
      other: 'ଅନ୍ୟାନ୍ୟ',
    },
    nameLabel: 'ଆପଣଙ୍କ ନାମ',
    namePlaceholder: 'ସମ୍ପୂର୍ଣ୍ଣ ନାମ',
    phoneLabel: 'ଫୋନ୍ ନମ୍ବର',
    phonePlaceholder: 'ମୋବାଇଲ୍ ନମ୍ବର',
    emailLabel: 'ଇମେଲ୍ (ବୈକଳ୍ପିକ)',
    emailPlaceholder: 'ଆପଣଙ୍କ ଇମେଲ୍',
    stateLabel: 'ରାଜ୍ୟ / UT',
    districtLabel: 'ଜିଲ୍ଲା',
    districtPlaceholder: 'ଜିଲ୍ଲା ବାଛନ୍ତୁ',
    mandalPlaceholder: 'ତହସିଲ ବାଛନ୍ତୁ',
    experienceLabel: 'ସାମ୍ବାଦିକତା ଅଭିଜ୍ଞତା',
    experiencePlaceholder: 'ଉଦା: ୨ ବର୍ଷ କିମ୍ବା ଫ୍ରେସର୍',
    messageLabelReporter: 'ଆମ ସହିତ କାହିଁକି କାମ କରିବାକୁ ଚାହୁଁଛନ୍ତି?',
    messageLabelGeneral: 'ବାର୍ତ୍ତା',
    messagePlaceholderReporter: 'ଆପଣଙ୍କ ଆଗ୍ରହ ଏଠାରେ ଲେଖନ୍ତୁ...',
    messagePlaceholderGeneral: 'ଆପଣଙ୍କ ବାର୍ତ୍ତା ଏଠାରେ ଲେଖନ୍ତୁ...',
    submitBtn: 'ବିବରଣୀ ଦାଖଲ କରନ୍ତୁ',
    submittingBtn: 'ପଠାଯାଉଛି...',
    fillAllError: 'ଦୟାକରି ଜିଲ୍ଲା ଓ ତହସିଲ ସହିତ ସମସ୍ତ ଆବଶ୍ୟକ ତଥ୍ୟ ପୂରଣ କରନ୍ତୁ।',
    successMsg: 'ଆପଣଙ୍କ ବାର୍ତ୍ତା ସଫଳତାର ସହିତ ପହଞ୍ଚିଛି! ଆମ ଟିମ୍ ଶୀଘ୍ର ଯୋଗାଯୋଗ କରିବେ।',
    errorGeneric: 'ବାର୍ତ୍ତା ପଠାଇବାରେ ବୈଷୟିକ ତ୍ରୁଟି ହେଲା। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।',
    errorConfig: 'ସର୍ଭର ମେଲ୍ ତ୍ରୁଟି। contact@alfanews.app କୁ ସିଧାସଳଖ ଇମେଲ୍ କରନ୍ତୁ।',
    generalInquiriesHeading: 'ସାଧାରଣ ଅନୁସନ୍ଧାନ ପାଇଁ',
    generalInquiriesBody: 'ଆପଣ ଇମେଲ୍ ମାଧ୍ୟମରେ ଆମ ସହିତ ଯୋଗାଯୋଗ କରିପାରିବେ। ଆମେ ଶୀଘ୍ର ଉତ୍ତର ଦେବୁ।',
    emailPrefix: 'ଇମେଲ୍:',
    officeHeading: 'ଆମ କାର୍ଯ୍ୟାଳୟ',
    officeBody: 'ଆମ କାର୍ଯ୍ୟାଳୟକୁ ଆସିବା ପୂର୍ବରୁ ଦୟାକରି ଆଗୁଆ ସମୟ ନିଅନ୍ତୁ।',
    closingNote: 'ଆମେ ଆପଣଙ୍କ ମତାମତକୁ ସମ୍ମାନ କରୁ ଏବଂ ଆମ ସେବାକୁ ଉନ୍ନତ କରିବାକୁ ନିରନ୍ତର ଚେଷ୍ଟା କରୁ।',
  },
  as: {
    title: 'আমাৰ সৈতে যোগাযোগ কৰক',
    intro:
      'আলফা নিউজ সম্পৰ্কে কোনো প্ৰশ্ন বা পৰামৰ্শ আছে নেকি? সাংবাদিক হিচাপে যোগদান কৰিবলৈ বা বিজ্ঞাপনৰ বাবে তলৰ ফৰ্মখন পূৰণ কৰক।',
    formTitle: 'আপোনাৰ বিৱৰণ পঠিয়াওক',
    inquiryTypeLabel: 'বাৰ্তাৰ ধৰণ',
    inquiryTypes: {
      reporter: 'সাংবাদিক হিচাপে যোগদান কৰক',
      general: 'সাধাৰণ অনুসন্ধান',
      ads: 'বিজ্ঞাপনৰ বাবে',
      other: 'অন্যান্য',
    },
    nameLabel: 'আপোনাৰ নাম',
    namePlaceholder: 'সম্পূৰ্ণ নাম',
    phoneLabel: 'ফোন নম্বৰ',
    phonePlaceholder: 'ম’বাইল নম্বৰ',
    emailLabel: 'ইমেইল (বৈকল্পিক)',
    emailPlaceholder: 'আপোনাৰ ইমেইল',
    stateLabel: 'ৰাজ্য / UT',
    districtLabel: 'জিলা',
    districtPlaceholder: 'জিলা বাছনি কৰক',
    mandalPlaceholder: 'চক্ৰ বাছনি কৰক',
    experienceLabel: 'সাংবাদিকতাৰ অভিজ্ঞতা',
    experiencePlaceholder: 'যেনে: ২ বছৰ বা নৱাগত',
    messageLabelReporter: 'আমাৰ সৈতে কিয় কাম কৰিব বিচাৰে?',
    messageLabelGeneral: 'বাৰ্তা',
    messagePlaceholderReporter: 'আপোনাৰ আগ্ৰহৰ বিষয়ে ইয়াত লিখক...',
    messagePlaceholderGeneral: 'আপোনাৰ বাৰ্তা ইয়াত লিখক...',
    submitBtn: 'বিৱৰণ দাখিল কৰক',
    submittingBtn: 'পঠিয়াই থকা হৈছে...',
    fillAllError: 'অনুগ্ৰহ কৰি জিলা আৰু চক্ৰসহ সকলো তথ্য পূৰণ কৰক।',
    successMsg: 'আপোনাৰ বাৰ্তা সফলভাৱে পোৱা গৈছে! আমাৰ দলে শীঘ্ৰে যোগাযোগ কৰিব।',
    errorGeneric: 'বাৰ্তা পঠিওৱাত কাৰিকৰী সমস্যা হৈছে। অনুগ্ৰহ কৰি অলপ পিছত চেষ্টা কৰক।',
    errorConfig: 'ছাৰ্ভাৰ মেইল ত্ৰুটি। contact@alfanews.app লৈ ইমেইল কৰক।',
    generalInquiriesHeading: 'সাধাৰণ অনুসন্ধানৰ বাবে',
    generalInquiriesBody: 'আপুনি ইমেইলৰ জৰিয়তে আমাৰ সৈতে যোগাযোগ কৰিব পাৰে। আমি সোনকালেই উত্তৰ দিম।',
    emailPrefix: 'ইমেইল:',
    officeHeading: 'আমাৰ কাৰ্যালয়',
    officeBody: 'আমাৰ কাৰ্যালয়লৈ অহাৰ আগতে অনুগ্ৰহ কৰি পূৰ্বে সময় লওক।',
    closingNote: 'আমি আপোনাৰ মতামতক গুৰুত্ব দিওঁ আৰু সেৱা উন্নত কৰিবলৈ নিৰন্তৰ চেষ্টা কৰোঁ।',
  },
  ur: {
    title: 'ہم سے رابطہ کریں',
    intro:
      'کیا الفا نیوز کے بارے میں آپ کے کوئی سوالات یا تجاویز ہیں؟ بطور رپورٹر شامل ہونے یا اشتہارات کے لیے نیچے دیا گیا فارم پُر کریں۔',
    formTitle: 'اپنی تفصیلات بھیجیں',
    inquiryTypeLabel: 'پیغام کی قسم',
    inquiryTypes: {
      reporter: 'بطور رپورٹر شامل ہوں',
      general: 'عام استفسار',
      ads: 'اشتہارات کے لیے',
      other: 'دیگر',
    },
    nameLabel: 'آپ کا نام',
    namePlaceholder: 'پورا نام',
    phoneLabel: 'فون نمبر',
    phonePlaceholder: 'موبائل نمبر',
    emailLabel: 'ای میل (اختیاری)',
    emailPlaceholder: 'آپ کا ای میل',
    stateLabel: 'ریاست / یو ٹی',
    districtLabel: 'ضلع',
    districtPlaceholder: 'ضلع منتخب کریں',
    mandalPlaceholder: 'تحصیل منتخب کریں',
    experienceLabel: 'صحافت کا تجربہ',
    experiencePlaceholder: 'مثلاً 2 سال یا فریشر',
    messageLabelReporter: 'آپ ہمارے ساتھ کیوں کام کرنا چاہتے ہیں؟',
    messageLabelGeneral: 'پیغام',
    messagePlaceholderReporter: 'اپنی دلچسپی یہاں لکھیں...',
    messagePlaceholderGeneral: 'اپنا پیغام یہاں لکھیں...',
    submitBtn: 'تفصیلات جمع کروائیں',
    submittingBtn: 'بھیجا جا رہا ہے...',
    fillAllError: 'براہ کرم ضلع اور تحصیل سمیت تمام ضروری تفصیلات پُر کریں۔',
    successMsg: 'آپ کا پیغام کامیابی سے موصول ہو گیا ہے! ہماری ٹیم جلد رابطہ کرے گی۔',
    errorGeneric: 'پیغام بھیجنے میں تکنیکی خرابی پیش آئی۔ براہ کرم تھوڑی دیر بعد کوشش کریں۔',
    errorConfig: 'سرور میل کنفیگریشن میں خرابی ہے۔ براہ کرم contact@alfanews.app پر ای میل کریں۔',
    generalInquiriesHeading: 'عام استفسارات کے لیے',
    generalInquiriesBody: 'آپ ہمیں ای میل کے ذریعے رابطہ کر سکتے ہیں۔ ہم جلد از جلد جواب دیں گے۔',
    emailPrefix: 'ای میل:',
    officeHeading: 'ہمارا دفتر',
    officeBody: 'ہمارے دفتر تشریف لانے سے پہلے براہ کرم پیشگی وقت طے کریں۔',
    closingNote: 'ہم آپ کی رائے کو اہمیت دیتے ہیں اور اپنی سروس کو مسلسل بہتر بنانے کے لیے کوشاں ہیں۔',
  },
};

// Full localized policy documents for ALL 13 languages across all 7 static policy pages
const EN_POLICIES: Record<StaticPolicyKey, PolicyDocContent> = {
  about: {
    title: 'About Us',
    intro:
      'Alfa News is a pan-India hyper-local news platform serving all 28 States and 8 Union Territories in 13 Indian languages. Our editorial desk gathers verified reports from trusted sources and local reporters to deliver concise 60-word news summaries.',
    sections: [
      {
        heading: 'Our Mission',
        paragraphs: [
          'We respect your time. Every story is curated and edited by our news desk so you can stay informed on district, state, national, sports, entertainment, and business updates in seconds.',
        ],
      },
      {
        heading: 'Our Core Values',
        bullets: [
          'Accuracy & Honesty: We prioritize verified facts and transparent reporting.',
          'Speed: Delivering local and national updates as events unfold.',
          'Brevity: Crisp 60-word summaries without clutter.',
          'Public Interest: Giving every district and town a trusted local voice.',
        ],
      },
      {
        heading: 'DMCA & Takedown Policy',
        highlightBox: {
          body: 'We respect copyright and intellectual property rights. If you have an objection regarding any article, image, or video on Alfa News, please contact us.',
          email: 'contact@alfanews.app',
          note: 'Valid takedown requests are reviewed and resolved within 24 hours.',
        },
      },
    ],
    closing: 'Thank you for trusting Alfa News. Your feedback helps us serve every community better.',
  },
  privacy: {
    title: 'Privacy Policy',
    intro:
      'Alfa News ("we", "our", "us") respects your privacy. This policy explains what information we collect through our mobile app and website, how we use it, and how we safeguard it.',
    sections: [
      {
        heading: 'Information We Collect',
        bullets: [
          'Account Information: Name, email address, and profile photo when you sign in.',
          'Usage & Preferences: Selected state, district, language, and reading preferences to personalize your local feed.',
          'Device & Technical Data: Device model, operating system, app version, and notification tokens.',
        ],
      },
      {
        heading: 'How We Use Information',
        bullets: [
          'To deliver hyper-local news tailored to your chosen state, district, and language.',
          'To send important breaking news and local alerts when notifications are enabled.',
          'To maintain platform reliability, prevent abuse, and improve editorial quality.',
        ],
      },
      {
        heading: 'Data Security, DPDP Rights & User Control',
        paragraphs: [
          'We process personal data in accordance with the Information Technology Act, 2000 and India’s Digital Personal Data Protection (DPDP) Act, 2023. You have the right to access, correct, update, or permanently delete your account and associated personal data anytime from Profile Settings or by emailing our Grievance Officer.',
        ],
      },
      {
        heading: 'Grievance Officer (IT Rules, 2021 & DPDP Act)',
        highlightBox: {
          title: 'Grievance Redressal Mechanism',
          body: 'In compliance with the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021, grievances regarding news content, privacy, or data protection may be submitted to the Designated Grievance Officer, Alfa News Editorial Desk, India.',
          email: 'contact@alfanews.app',
          note: 'All grievances are acknowledged within 24 hours and resolved within 15 days of receipt.',
        },
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    intro:
      'Welcome to Alfa News. By accessing or using our website or mobile application, you agree to comply with these Terms of Service.',
    sections: [
      {
        heading: '1. Use of Service',
        paragraphs: [
          'Alfa News is provided for lawful personal and informational use. You agree not to misuse the platform, attempt unauthorized access, or disrupt services.',
        ],
      },
      {
        heading: '2. Reporter & Citizen Submissions',
        paragraphs: [
          'Users submitting news reports, classifieds, or comments confirm that the content is accurate, original, and free from defamation or copyright infringement. All submissions are subject to editorial desk review.',
        ],
      },
      {
        heading: '3. Intellectual Property & Changes',
        paragraphs: [
          'Original branding, layouts, and editorial compilations belong to Alfa News. We may update these terms periodically to reflect operational or legal requirements.',
        ],
      },
    ],
  },
  content: {
    title: 'Content Policy',
    intro:
      'We are committed to maintaining a safe, factual, and respectful news environment across all state editions of Alfa News. Every contributor and reader must follow these standards.',
    sections: [
      {
        heading: 'Prohibited Content',
        bullets: [
          'Hate Speech & Discrimination: Content inciting hostility based on religion, caste, region, race, or gender.',
          'Misinformation: Deliberately fabricated claims, doctored media, or unverified rumors.',
          'Harassment & Threats: Personal attacks, intimidation, or privacy violations.',
          'Obscene or Graphic Violence: Adult material or gratuitous violent imagery.',
        ],
      },
      {
        heading: 'Reporting & Copyright Complaints',
        highlightBox: {
          body: 'If you notice any content that violates our standards or your copyright, tap Report inside the app or email our editorial desk.',
          email: 'contact@alfanews.app',
          note: 'Our editors review every report promptly.',
        },
      },
    ],
  },
  disclaimer: {
    title: 'Disclaimer',
    intro:
      'Alfa News is a digital news aggregator and hyper-local reporting platform. News summaries are compiled from verified public sources, wire feeds, and local citizen/staff reporters.',
    sections: [
      {
        heading: 'Accuracy & General Information',
        paragraphs: [
          'While our editorial team strives for timely and accurate reporting, Alfa News makes no absolute warranty regarding completeness or errors originating in third-party source publications.',
        ],
      },
      {
        heading: 'Takedown, Corrections & Grievance Redressal',
        highlightBox: {
          body: 'For factual corrections, copyright attribution updates, or content removal requests under IT Rules 2021, contact our Designated Grievance Officer directly.',
          email: 'contact@alfanews.app',
          note: 'Grievances are acknowledged within 24 hours and resolved within 15 days. You can also tap "Report" on any article for rapid editorial review.',
        },
      },
      {
        heading: 'Opinion Polls, Editorial Cartoons & User Reliance',
        paragraphs: [
          'Interactive reader polls and surveys published on Alfa News represent informal community opinions only and are NOT scientific surveys or official election exit polls. Editorial cartoons are satirical commentary intended for public-interest humor and do not represent literal factual assertions.',
          'Any action taken based on information published on Alfa News is strictly at the reader’s discretion. Alfa News is not liable for indirect losses arising from service usage.',
        ],
      },
    ],
  },
  ad: {
    title: 'Advertising Policy',
    intro:
      'To keep Alfa News free for readers across India, we display local business advertisements and partner network ads across our app and website.',
    sections: [
      {
        heading: 'Purpose of Advertising',
        bullets: [
          'Supporting local reporters, sub-editors, and newsroom operations.',
          'Funding cloud hosting, delivery networks, and app maintenance.',
          'Enabling local businesses to reach readers in their own state and district.',
        ],
      },
      {
        heading: 'Ad Partners & Formats',
        paragraphs: [
          'We work with trusted ad networks alongside verified state-level local ads. Ads may appear as inline banners, native feed cards, or district classifieds.',
        ],
      },
      {
        heading: 'User Choices',
        paragraphs: [
          'You can manage ad personalization preferences directly in your mobile device or browser privacy settings.',
        ],
      },
    ],
  },
  data: {
    title: 'Data Collection Policy',
    intro:
      'To deliver accurate local news and keep our platform secure, Alfa News collects only essential operational data as outlined below.',
    sections: [
      {
        heading: '1. Information You Provide',
        bullets: [
          'Account Profile: Name, email, and avatar when signing in with Google or Phone.',
          'Submissions: News posts, classifieds, comments, and contact messages you submit.',
        ],
      },
      {
        heading: '2. Technical Information Collected Automatically',
        bullets: [
          'Region & Language Settings: Selected state, district, sub-district, and preferred script.',
          'Usage & Diagnostics: Story views, bookmarks, and crash diagnostics to keep the app fast and reliable.',
          'Optional Location: Only used with your permission to suggest your local district.',
        ],
      },
      {
        heading: 'Why We Collect Data',
        bullets: [
          'Personalizing your state and district news feed.',
          'Preventing spam, fraud, and duplicate accounts.',
          'Improving reading speed and multi-language typography.',
        ],
      },
    ],
  },
};

const TE_POLICIES: Record<StaticPolicyKey, PolicyDocContent> = {
  about: {
    title: 'మా గురించి',
    intro:
      'ఆల్ఫా న్యూస్ (Alfa News) భారతదేశంలోని మొత్తం 28 రాష్ట్రాలు మరియు 8 కేంద్రపాలిత ప్రాంతాలలో 13 భాషల్లో స్థానిక వార్తలను అందించే ఆధునిక న్యూస్ వేదిక. మా ఎడిటోరియల్ డెస్క్ విశ్వసనీయ వనరులు మరియు స్థానిక రిపోర్టర్ల నుండి వార్తలను సేకరించి కేవలం 60 పదాలలో సూటిగా అందిస్తుంది.',
    sections: [
      {
        heading: 'మా లక్ష్యం',
        paragraphs: [
          'మీ సమయం ఎంతో విలువైంది. ప్రతి జిల్లా, రాష్ట్రం, జాతీయ, క్రీడలు, సినిమా మరియు వ్యాపార వార్తలను తక్కువ సమయంలో స్పష్టంగా అందించడమే మా ప్రధాన కర్తవ్యం.',
        ],
      },
      {
        heading: 'మా విలువలు',
        bullets: [
          'నిజాయితీ: ప్రతి వార్తలో వాస్తవికత మరియు పారదర్శకత పాటిస్తాము.',
          'వేగం: సంఘటన జరిగిన వెంటనే మీ ముందుకు తీసుకువస్తాము.',
          'క్లుప్తత: అనవసరమైన వివరాలు లేకుండా 60 పదాలలో సారాంశం అందిస్తాము.',
          'ప్రజా పక్షం: ప్రతి జిల్లా, మండల ప్రజల గొంతును వినిపిస్తాము.',
        ],
      },
      {
        heading: 'DMCA / తొలగింపు విధానం',
        highlightBox: {
          body: 'మేము ఇతరుల కాపీరైట్ మరియు మేధో సంపత్తి హక్కులను గౌరవిస్తాము. ఏదైనా వార్త, చిత్రం లేదా వీడియోపై అభ్యంతరం ఉంటే మాకు తెలియజేయండి.',
          email: 'contact@alfanews.app',
          note: 'మీ అభ్యర్థన అందిన 24 గంటల్లో సమీక్షించి తగిన చర్యలు తీసుకుంటాము.',
        },
      },
    ],
    closing: 'మా ప్రయాణంలో భాగమైనందుకు ధన్యవాదాలు. మీ సూచనలు మాకు ఎంతో విలువైనవి.',
  },
  privacy: {
    title: 'గోప్యతా విధానం',
    intro:
      'ఆల్ఫా న్యూస్ మీ గోప్యతను గౌరవిస్తుంది. మా వెబ్‌సైట్ మరియు మొబైల్ యాప్ ద్వారా మేము ఏ సమాచారాన్ని సేకరిస్తాము, ఎలా ఉపయోగిస్తాము మరియు ఎలా రక్షిస్తామో ఈ విధానం వివరిస్తుంది.',
    sections: [
      {
        heading: 'మేము సేకరించే సమాచారం',
        bullets: [
          'ఖాతా వివరాలు: మీరు లాగిన్ అయినప్పుడు పేరు, ఈమెయిల్ మరియు ప్రొఫైల్ చిత్రం.',
          'ప్రాంతీయ ఎంపికలు: మీకు సరిపోయే వార్తలు చూపడానికి మీరు ఎంచుకున్న రాష్ట్రం, జిల్లా, మండలం మరియు భాష.',
          'పరికర సమాచారం: యాప్ వేగంగా పనిచేయడానికి పరికర రకం, OS మరియు నోటిఫికేషన్ టోకెన్.',
        ],
      },
      {
        heading: 'సమాచార వినియోగం',
        bullets: [
          'మీ రాష్ట్రం మరియు జిల్లాకు సంబంధించిన తాజా వార్తలను అందించడానికి.',
          'మీ అనుమతితో ముఖ్యమైన బ్రేకింగ్ న్యూస్ నోటిఫికేషన్లు పంపడానికి.',
          'నకిలీ ఖాతాలను నివారించడానికి మరియు సేవలను మెరుగుపరచడానికి.',
        ],
      },
      {
        heading: 'డేటా భద్రత, DPDP హక్కులు & నియంత్రణ',
        paragraphs: [
          'భారత ఐటీ చట్టం మరియు డిజిటల్ పర్సనల్ డేటా ప్రొటెక్షన్ (DPDP) చట్టం, 2023 ప్రకారం మీ వ్యక్తిగత సమాచారాన్ని సురక్షితంగా రక్షిస్తాము. మీరు ఎప్పుడైనా ప్రొఫైల్ సెట్టింగ్స్ ద్వారా మీ వివరాలను సవరించుకోవచ్చు లేదా ఖాతాను శాశ్వతంగా తొలగించుకోవచ్చు.',
        ],
      },
      {
        heading: 'ఫిర్యాదుల అధికారి (Grievance Officer — IT Rules 2021)',
        highlightBox: {
          title: 'ఫిర్యాదుల పరిష్కార విభాగం',
          body: 'భారత ప్రభుత్వ ఐటీ (డిజిటల్ మీడియా ఎథిక్స్ కోడ్) నిబంధనలు, 2021 ప్రకారం వార్తలు, గోప్యత లేదా కాపీరైట్ సంబంధిత ఫిర్యాదుల కోసం ఆల్ఫా న్యూస్ నియమించిన గ్రీవెన్స్ ఆఫీసర్ (Grievance Officer, Alfa News Editorial Desk) ను సంప్రదించవచ్చు.',
          email: 'contact@alfanews.app',
          note: 'ఫిర్యాదు అందిన 24 గంటల్లో రసీదు అందించి, 15 రోజులలోపు చట్టబద్ధంగా పరిష్కరిస్తాము.',
        },
      },
    ],
  },
  terms: {
    title: 'నిబంధనలు & షరతులు',
    intro:
      'ఆల్ఫా న్యూస్‌కు స్వాగతం. మా వెబ్‌సైట్ లేదా మొబైల్ యాప్‌ను ఉపయోగించడం ద్వారా మీరు ఈ నియమ నిబంధనలకు అంగీకరిస్తున్నారు.',
    sections: [
      {
        heading: '1. సేవల వినియోగం',
        paragraphs: [
          'ఆల్ఫా న్యూస్ చట్టబద్ధమైన వ్యక్తిగత సమాచార వినియోగం కోసం అందించబడుతుంది. యాప్‌ను దుర్వినియోగం చేయడం లేదా అనధికారిక యాక్సెస్ ప్రయత్నించడం నిషిద్ధం.',
        ],
      },
      {
        heading: '2. రిపోర్టర్ & సిటిజన్ పోస్టులు',
        paragraphs: [
          'వార్తలు, క్లాసిఫైడ్స్ లేదా కామెంట్లు పోస్ట్ చేసేవారు అవి నిజమైనవి, అసలైనవి మరియు కాపీరైట్ ఉల్లంఘన లేనివిగా నిర్ధారించాలి. అన్ని పోస్టులు ఎడిటోరియల్ డెస్క్ సమీక్షకు లోబడి ఉంటాయి.',
        ],
      },
      {
        heading: '3. మేధో సంపత్తి & మార్పులు',
        paragraphs: [
          'ఆల్ఫా న్యూస్ బ్రాండింగ్, డిజైన్ మరియు సంపాదకీయ కంటెంట్ మా హక్కులకు లోబడి ఉంటుంది. అవసరాన్ని బట్టి ఈ నిబంధనలను నవీకరించే హక్కు మాకు ఉంది.',
        ],
      },
    ],
  },
  content: {
    title: 'కంటెంట్ పాలసీ',
    intro:
      'ఆల్ఫా న్యూస్ యొక్క అన్ని రాష్ట్ర ఎడిషన్లలో సురక్షితమైన, నిజాయితీగల వాతావరణాన్ని కాపాడటానికి మేము కట్టుబడి ఉన్నాము.',
    sections: [
      {
        heading: 'నిషేధిత కంటెంట్',
        bullets: [
          'ద్వేషపూరిత ప్రసంగం: మతం, కులం, ప్రాంతం లేదా లింగం ఆధారంగా ద్వేషాన్ని రెచ్చగొట్టే కంటెంట్.',
          'తప్పుడు సమాచారం: ఉద్దేశపూర్వకంగా సృష్టించిన అబద్ధపు వార్తలు లేదా నకిలీ చిత్రాలు.',
          'వేధింపులు & బెదిరింపులు: వ్యక్తులను లక్ష్యంగా చేసుకుని వేధించడం లేదా బెదిరించడం.',
          'అశ్లీల & హింసాత్మక కంటెంట్: అసభ్యకర చిత్రాలు లేదా అతి హింసాత్మక దృశ్యాలు.',
        ],
      },
      {
        heading: 'ఫిర్యాదులు & కాపీరైట్',
        highlightBox: {
          body: 'నిబంధనలకు విరుద్ధమైన కంటెంట్ కనిపిస్తే యాప్‌లో "Report" నొక్కండి లేదా మా ఎడిటోరియల్ డెస్క్‌కు ఈమెయిల్ చేయండి.',
          email: 'contact@alfanews.app',
          note: 'మా సబ్ ఎడిటర్లు ప్రతి ఫిర్యాదును తక్షణమే పరిశీలిస్తారు.',
        },
      },
    ],
  },
  disclaimer: {
    title: 'డిస్‌క్లెయిమర్',
    intro:
      'ఆల్ఫా న్యూస్ ఒక డిజిటల్ న్యూస్ అగ్రిగేటర్ మరియు స్థానిక వార్తా వేదిక. ఇక్కడ ప్రచురించే వార్తలు విశ్వసనీయ వనరులు మరియు స్థానిక రిపోర్టర్ల నుండి సేకరించి సబ్ ఎడిటర్ల ద్వారా సంక్షిప్తీకరించబడతాయి.',
    sections: [
      {
        heading: 'సాధారణ సమాచారం',
        paragraphs: [
          'వార్తలను ఖచ్చితంగా మరియు తాజాగా అందించడానికి మేము నిరంతరం కృషి చేస్తాము. మూల వనరులలో ఉండే లోపాలకు ఆల్ఫా న్యూస్ బాధ్యత వహించదు.',
        ],
      },
      {
        heading: 'తొలగింపు, సవరణ & గ్రీవెన్స్ విధానం',
        highlightBox: {
          body: 'ఏదైనా వార్త లేదా చిత్రంపై అభ్యంతరం, కాపీరైట్ లేదా సవరణ కోరిక ఉంటే ఐటీ నిబంధనలు 2021 ప్రకారం మా నియమించిన గ్రీవెన్స్ ఆఫీసర్‌ను సంప్రదించండి.',
          email: 'contact@alfanews.app',
          note: 'ఫిర్యాదులను 24 గంటల్లో స్వీకరించి 15 రోజులలోపు పరిష్కరిస్తాము. వార్తపై ఉన్న "Report" బటన్ ద్వారా కూడా నేరుగా తెలియజేయవచ్చు.',
        },
      },
      {
        heading: 'పాఠకుల సర్వేలు, కార్టూన్లు & సమాచారంపై ఆధారపడటం',
        paragraphs: [
          'ఆల్ఫా న్యూస్‌లో నిర్వహించే పోల్స్ మరియు సర్వేలు కేవలం పాఠకుల సాధారణ అభిప్రాయాలు మాత్రమే; అవి శాస్త్రీయ సర్వేలు లేదా అధికారిక ఎన్నికల ఎగ్జిట్ పోల్స్ కావు. కార్టూన్లు కేవలం వ్యంగ్య సంపాదకీయ వ్యాఖ్యానాలు మాత్రమే.',
          'ఈ వేదికలోని సమాచారం ఆధారంగా తీసుకునే నిర్ణయాలు పూర్తిగా పాఠకుల స్వంత బాధ్యత. దీనివల్ల కలిగే ఏ నష్టానికీ ఆల్ఫా న్యూస్ బాధ్యత వహించదు.',
        ],
      },
    ],
  },
  ad: {
    title: 'ప్రకటనల విధానం',
    intro:
      'ఆల్ఫా న్యూస్ సేవలను పాఠకులందరికీ ఉచితంగా అందించడానికి మా యాప్ మరియు వెబ్‌సైట్‌లో స్థానిక మరియు భాగస్వామ్య ప్రకటనలను ప్రదర్శిస్తాము.',
    sections: [
      {
        heading: 'ప్రకటనల ఉద్దేశ్యం',
        bullets: [
          'స్థానిక రిపోర్టర్లు మరియు ఎడిటోరియల్ సిబ్బందికి మద్దతు అందించడానికి.',
          'సర్వర్లు, హోస్టింగ్ మరియు సాంకేతిక నిర్వహణ ఖర్చుల కోసం.',
          'స్థానిక వ్యాపారులు తమ జిల్లా పాఠకులను నేరుగా చేరుకోవడానికి.',
        ],
      },
      {
        heading: 'ప్రకటనల రకాలు',
        paragraphs: [
          'మా వేదికలో బ్యానర్ ప్రకటనలు, నేటివ్ న్యూస్ కార్డ్ ప్రకటనలు మరియు జిల్లా క్లాసిఫైడ్స్ కనిపించవచ్చు.',
        ],
      },
      {
        heading: 'యూజర్ నియంత్రణ',
        paragraphs: [
          'వ్యక్తిగత ప్రకటనల సెట్టింగ్స్‌ను మీరు మీ మొబైల్ లేదా బ్రౌజర్ గోప్యతా సెట్టింగ్స్‌లో నియంత్రించుకోవచ్చు.',
        ],
      },
    ],
  },
  data: {
    title: 'డేటా సేకరణ పాలసీ',
    intro:
      'మీకు మెరుగైన స్థానిక వార్తా అనుభవాన్ని అందించడానికి అవసరమైన కనీస సమాచారాన్ని మాత్రమే ఆల్ఫా న్యూస్ సేకరిస్తుంది.',
    sections: [
      {
        heading: '1. మీరు అందించే సమాచారం',
        bullets: [
          'ఖాతా సమాచారం: గూగుల్ లేదా ఫోన్ ద్వారా లాగిన్ అయినప్పుడు పేరు, ఈమెయిల్ మరియు ప్రొఫైల్ చిత్రం.',
          'మీ పోస్టులు: మీరు సమర్పించే వార్తలు, క్లాసిఫైడ్స్, కామెంట్లు మరియు సందేశాలు.',
        ],
      },
      {
        heading: '2. సాంకేతిక సమాచారం',
        bullets: [
          'ప్రాంతం & భాష: మీరు ఎంచుకున్న రాష్ట్రం, జిల్లా, మండలం మరియు భాష.',
          'వినియోగ వివరాలు: యాప్ వేగం మరియు నాణ్యత మెరుగుపరచడానికి అవసరమైన సాంకేతిక వివరాలు.',
          'లొకేషన్ (ఐచ్ఛికం): మీ అనుమతితో మాత్రమే మీ జిల్లాను సూచించడానికి ఉపయోగిస్తాము.',
        ],
      },
      {
        heading: 'డేటా ఎందుకు సేకరిస్తాము?',
        bullets: [
          'మీ రాష్ట్రం మరియు జిల్లా వార్తలను ఖచ్చితంగా చూపించడానికి.',
          'మోసాలు మరియు స్పామ్‌ను నిరోధించడానికి.',
          'అన్ని భారతీయ భాషల్లో యాప్ వేగాన్ని మెరుగుపరచడానికి.',
        ],
      },
    ],
  },
};

const HI_POLICIES: Record<StaticPolicyKey, PolicyDocContent> = {
  about: {
    title: 'हमारे बारे में',
    intro:
      'अल्फा न्यूज़ (Alfa News) भारत के सभी 28 राज्यों और 8 केंद्र शासित प्रदेशों में 13 भारतीय भाषाओं में स्थानीय समाचार प्रदान करने वाला आधुनिक मंच है। हमारी संपादकीय टीम विश्वसनीय स्रोतों और स्थानीय पत्रकारों से सत्यापित खबरें एकत्र कर 60 शब्दों में सटीक सारांश प्रस्तुत करती है।',
    sections: [
      {
        heading: 'हमारा उद्देश्य',
        paragraphs: [
          'हम आपके समय का सम्मान करते हैं। जिला, राज्य, राष्ट्रीय, खेल, मनोरंजन और व्यापार की हर बड़ी खबर कम समय में स्पष्टता से आप तक पहुँचाना ही हमारा लक्ष्य है।',
        ],
      },
      {
        heading: 'हमारे मूल्य',
        bullets: [
          'सत्यता और पारदर्शिता: हर समाचार में तथ्यों की शुद्धता।',
          'तेज़ी: घटना घटित होते ही सबसे पहले विश्वसनीय अपडेट।',
          'संक्षिप्तता: बिना अनावश्यक विस्तार के 60 शब्दों में मुख्य सार।',
          'जनहित: हर जिले और तहसील की आवाज़ को प्रमुखता।',
        ],
      },
      {
        heading: 'DMCA एवं सामग्री हटाने की नीति',
        highlightBox: {
          body: 'हम कॉपीराइट और बौद्धिक संपदा अधिकारों का सम्मान करते हैं। किसी भी लेख, चित्र या वीडियो पर आपत्ति होने पर हमें सूचित करें।',
          email: 'contact@alfanews.app',
          note: 'अनुरोध प्राप्त होने के 24 घंटों के भीतर समीक्षा कर उचित कार्रवाई की जाती है।',
        },
      },
    ],
    closing: 'अल्फा न्यूज़ से जुड़ने के लिए धन्यवाद। आपके सुझाव हमारे लिए अत्यंत मूल्यवान हैं।',
  },
  privacy: {
    title: 'गोपनीयता नीति',
    intro:
      'अल्फा न्यूज़ आपकी गोपनीयता का सम्मान करता है। यह नीति बताती है कि हम ऐप और वेबसाइट के माध्यम से कौन-सी जानकारी एकत्र करते हैं और उसकी सुरक्षा कैसे करते हैं।',
    sections: [
      {
        heading: 'हम कौन-सी जानकारी एकत्र करते हैं',
        bullets: [
          'खाता विवरण: लॉगिन करने पर आपका नाम, ईमेल और प्रोफ़ाइल फ़ोटो।',
          'क्षेत्रीय प्राथमिकताएँ: आपके राज्य, जिले, तहसील और भाषा का चुनाव।',
          'तकनीकी जानकारी: डिवाइस मॉडल, ऑपरेटिंग सिस्टम और नोटिफिकेशन टोकन।',
        ],
      },
      {
        heading: 'जानकारी का उपयोग',
        bullets: [
          'आपके राज्य और जिले की ताज़ा स्थानीय खबरें दिखाने के लिए।',
          'आपकी अनुमति से महत्वपूर्ण ब्रेकिंग न्यूज़ अलर्ट भेजने के लिए।',
          'सेवा की सुरक्षा बनाए रखने और अनुभव को बेहतर बनाने के लिए।',
        ],
      },
      {
        heading: 'डेटा सुरक्षा और नियंत्रण',
        paragraphs: [
          'हम आपके डेटा की सुरक्षा के लिए आधुनिक तकनीकी उपाय अपनाते हैं। आप प्रोफ़ाइल सेटिंग्स में कभी भी अपनी प्राथमिकताएँ बदल सकते हैं या खाता हटा सकते हैं।',
        ],
      },
    ],
  },
  terms: {
    title: 'सेवा की शर्तें',
    intro: 'अल्फा न्यूज़ में आपका स्वागत है। हमारी वेबसाइट या मोबाइल ऐप का उपयोग करके आप इन सेवा शर्तों से सहमत होते हैं।',
    sections: [
      {
        heading: '1. सेवा का उपयोग',
        paragraphs: [
          'अल्फा न्यूज़ व्यक्तिगत एवं वैध जानकारी के उपयोग के लिए है। प्लेटफ़ॉर्म का दुरुपयोग या अनधिकृत पहुंच का प्रयास वर्जित है।',
        ],
      },
      {
        heading: '2. रिपोर्टर एवं नागरिक पोस्ट',
        paragraphs: [
          'समाचार, क्लासीफाइड या टिप्पणी भेजने वाले उपयोगकर्ता सुनिश्चित करते हैं कि सामग्री सत्य, मौलिक और कॉपीराइट उल्लंघन से मुक्त है। सभी प्रविष्टियाँ संपादकीय समीक्षा के अधीन होती हैं।',
        ],
      },
      {
        heading: '3. बौद्धिक संपदा एवं संशोधन',
        paragraphs: [
          'अल्फा न्यूज़ का ब्रांड, डिज़ाइन और संपादकीय प्रस्तुति हमारे अधिकार क्षेत्र में है। आवश्यकतानुसार इन शर्तों में समय-समय पर संशोधन किया जा सकता है।',
        ],
      },
    ],
  },
  content: {
    title: 'सामग्री नीति',
    intro: 'अल्फा न्यूज़ के सभी राज्य संस्करणों में सुरक्षित, तथ्यपरक और सम्मानजनक वातावरण बनाए रखने के लिए ये नियम सभी पर लागू होते हैं।',
    sections: [
      {
        heading: 'प्रतिबंधित सामग्री',
        bullets: [
          'घृणास्पद भाषा: धर्म, जाति, क्षेत्र या लिंग के आधार पर वैमनस्य फैलाने वाली सामग्री।',
          'भ्रामक जानकारी: जानबूझकर फैलाई गई अफवाहें या छेड़छाड़ किए गए मीडिया।',
          'उत्पीड़न और धमकी: किसी व्यक्ति को डराना, धमकाना या निजता का उल्लंघन।',
          'अश्लील या हिंसक सामग्री: वयस्क या अत्यधिक हिंसक दृश्य।',
        ],
      },
      {
        heading: 'शिकायत और कॉपीराइट',
        highlightBox: {
          body: 'यदि आपको कोई आपत्तिजनक या कॉपीराइट उल्लंघन वाली सामग्री दिखे तो ऐप में "Report" दबाएं या हमें ईमेल करें।',
          email: 'contact@alfanews.app',
          note: 'हमारी संपादकीय टीम हर रिपोर्ट की शीघ्र जांच करती है।',
        },
      },
    ],
  },
  disclaimer: {
    title: 'अस्वीकरण (डिस्क्लेमर)',
    intro:
      'अल्फा न्यूज़ एक डिजिटल समाचार संकलन और स्थानीय रिपोर्टिंग मंच है। यहाँ प्रकाशित समाचार विश्वसनीय स्रोतों और स्थानीय पत्रकारों से संकलित कर संपादकीय डेस्क द्वारा संक्षिप्त किए जाते हैं।',
    sections: [
      {
        heading: 'सामान्य सूचना',
        paragraphs: [
          'हम सटीक और ताज़ा समाचार देने का पूर्ण प्रयास करते हैं, किंतु मूल तृतीय-पक्ष स्रोतों की किसी त्रुटि के लिए अल्फा न्यूज़ उत्तरदायी नहीं है।',
        ],
      },
      {
        heading: 'संशोधन एवं सामग्री हटाना',
        highlightBox: {
          body: 'तथ्यात्मक सुधार या सामग्री हटाने के अनुरोध के लिए हमारी न्यूज़ डेस्क से संपर्क करें।',
          email: 'alfanews0861@gmail.com',
          note: 'आप किसी भी समाचार पर "Report" बटन का उपयोग कर सकते हैं।',
        },
      },
      {
        heading: 'पाठक का दायित्व',
        paragraphs: [
          'प्रकाशित सूचना पर किसी भी प्रकार की निर्भरता पूर्णतः पाठक के अपने विवेक पर आधारित होगी।',
        ],
      },
    ],
  },
  ad: {
    title: 'विज्ञापन नीति',
    intro:
      'भारत भर के पाठकों को अल्फा न्यूज़ निःशुल्क उपलब्ध कराने के लिए हम ऐप और वेबसाइट पर स्थानीय एवं पार्टनर विज्ञापन प्रदर्शित करते हैं।',
    sections: [
      {
        heading: 'विज्ञापन का उद्देश्य',
        bullets: [
          'स्थानीय पत्रकारों और संपादकीय टीम के संचालन को सहारा देना।',
          'सर्वर, होस्टिंग और तकनीकी रखरखाव का खर्च वहन करना।',
          'स्थानीय व्यवसायों को अपने जिले के पाठकों से जोड़ना।',
        ],
      },
      {
        heading: 'विज्ञापन के प्रकार',
        paragraphs: ['हमारे मंच पर बैनर विज्ञापन, नेटिव फ़ीड कार्ड और जिला क्लासीफाइड विज्ञापन दिखाई दे सकते हैं।'],
      },
      {
        heading: 'उपयोगकर्ता विकल्प',
        paragraphs: ['आप अपने मोबाइल या ब्राउज़र की गोपनीयता सेटिंग्स से विज्ञापन प्राथमिकताएँ नियंत्रित कर सकते हैं।'],
      },
    ],
  },
  data: {
    title: 'डेटा संग्रह नीति',
    intro: 'सटीक स्थानीय खबरें और सुरक्षित सेवा प्रदान करने के लिए अल्फा न्यूज़ केवल आवश्यक न्यूनतम जानकारी एकत्र करता है।',
    sections: [
      {
        heading: '1. आपके द्वारा दी गई जानकारी',
        bullets: [
          'खाता प्रोफ़ाइल: लॉगिन के समय नाम, ईमेल और प्रोफ़ाइल चित्र।',
          'उपयोगकर्ता सामग्री: आपके द्वारा भेजे गए समाचार, क्लासीफाइड, टिप्पणियाँ और संदेश।',
        ],
      },
      {
        heading: '2. स्वचालित तकनीकी जानकारी',
        bullets: [
          'क्षेत्र और भाषा सेटिंग्स: चुना गया राज्य, जिला, तहसील और भाषा।',
          'उपयोग विवरण: ऐप की गति और गुणवत्ता सुधारने के लिए तकनीकी आंकड़े।',
          'वैकल्पिक लोकेशन: केवल आपकी अनुमति से आपका जिला सुझाने के लिए।',
        ],
      },
      {
        heading: 'हम डेटा क्यों एकत्र करते हैं',
        bullets: [
          'आपके राज्य और जिले की सटीक खबरें दिखाने के लिए।',
          'स्पैम और धोखाधड़ी रोकने के लिए।',
          'सभी 13 भाषाओं में बेहतर पठन अनुभव सुनिश्चित करने के लिए।',
        ],
      },
    ],
  },
};

function buildRegionalPolicyPack(cfg: {
  langName: string;
  aboutTitle: string;
  aboutIntro: string;
  missionHeading: string;
  missionBody: string;
  valuesHeading: string;
  valuesBullets: string[];
  dmcaHeading: string;
  dmcaBody: string;
  dmcaNote: string;
  closing: string;
  privacyTitle: string;
  privacyIntro: string;
  infoCollectHeading: string;
  infoCollectBullets: string[];
  infoUseHeading: string;
  infoUseBullets: string[];
  securityHeading: string;
  securityBody: string;
  termsTitle: string;
  termsIntro: string;
  termsS1H: string;
  termsS1P: string;
  termsS2H: string;
  termsS2P: string;
  termsS3H: string;
  termsS3P: string;
  contentTitle: string;
  contentIntro: string;
  prohibitedHeading: string;
  prohibitedBullets: string[];
  reportHeading: string;
  reportBody: string;
  reportNote: string;
  disclaimerTitle: string;
  disclaimerIntro: string;
  accHeading: string;
  accBody: string;
  takedownHeading: string;
  takedownBody: string;
  takedownNote: string;
  relianceHeading: string;
  relianceBody: string;
  adTitle: string;
  adIntro: string;
  adPurposeH: string;
  adPurposeBullets: string[];
  adTypesH: string;
  adTypesBody: string;
  adChoiceH: string;
  adChoiceBody: string;
  dataTitle: string;
  dataIntro: string;
  dataProvidedH: string;
  dataProvidedBullets: string[];
  dataAutoH: string;
  dataAutoBullets: string[];
  dataWhyH: string;
  dataWhyBullets: string[];
}): Record<StaticPolicyKey, PolicyDocContent> {
  return {
    about: {
      title: cfg.aboutTitle,
      intro: cfg.aboutIntro,
      sections: [
        { heading: cfg.missionHeading, paragraphs: [cfg.missionBody] },
        { heading: cfg.valuesHeading, bullets: cfg.valuesBullets },
        {
          heading: cfg.dmcaHeading,
          highlightBox: { body: cfg.dmcaBody, email: 'contact@alfanews.app', note: cfg.dmcaNote },
        },
      ],
      closing: cfg.closing,
    },
    privacy: {
      title: cfg.privacyTitle,
      intro: cfg.privacyIntro,
      sections: [
        { heading: cfg.infoCollectHeading, bullets: cfg.infoCollectBullets },
        { heading: cfg.infoUseHeading, bullets: cfg.infoUseBullets },
        { heading: cfg.securityHeading, paragraphs: [cfg.securityBody] },
      ],
    },
    terms: {
      title: cfg.termsTitle,
      intro: cfg.termsIntro,
      sections: [
        { heading: cfg.termsS1H, paragraphs: [cfg.termsS1P] },
        { heading: cfg.termsS2H, paragraphs: [cfg.termsS2P] },
        { heading: cfg.termsS3H, paragraphs: [cfg.termsS3P] },
      ],
    },
    content: {
      title: cfg.contentTitle,
      intro: cfg.contentIntro,
      sections: [
        { heading: cfg.prohibitedHeading, bullets: cfg.prohibitedBullets },
        {
          heading: cfg.reportHeading,
          highlightBox: { body: cfg.reportBody, email: 'contact@alfanews.app', note: cfg.reportNote },
        },
      ],
    },
    disclaimer: {
      title: cfg.disclaimerTitle,
      intro: cfg.disclaimerIntro,
      sections: [
        { heading: cfg.accHeading, paragraphs: [cfg.accBody] },
        {
          heading: cfg.takedownHeading,
          highlightBox: { body: cfg.takedownBody, email: 'alfanews0861@gmail.com', note: cfg.takedownNote },
        },
        { heading: cfg.relianceHeading, paragraphs: [cfg.relianceBody] },
      ],
    },
    ad: {
      title: cfg.adTitle,
      intro: cfg.adIntro,
      sections: [
        { heading: cfg.adPurposeH, bullets: cfg.adPurposeBullets },
        { heading: cfg.adTypesH, paragraphs: [cfg.adTypesBody] },
        { heading: cfg.adChoiceH, paragraphs: [cfg.adChoiceBody] },
      ],
    },
    data: {
      title: cfg.dataTitle,
      intro: cfg.dataIntro,
      sections: [
        { heading: cfg.dataProvidedH, bullets: cfg.dataProvidedBullets },
        { heading: cfg.dataAutoH, bullets: cfg.dataAutoBullets },
        { heading: cfg.dataWhyH, bullets: cfg.dataWhyBullets },
      ],
    },
  };
}

export const POLICY_DOCS: Record<LanguageCode, Record<StaticPolicyKey, PolicyDocContent>> = {
  en: EN_POLICIES,
  te: TE_POLICIES,
  hi: HI_POLICIES,
  pa: buildRegionalPolicyPack({
    langName: 'Punjabi',
    aboutTitle: 'ਸਾਡੇ ਬਾਰੇ',
    aboutIntro:
      'ਅਲਫ਼ਾ ਨਿਊਜ਼ (Alfa News) ਭਾਰਤ ਦੇ ਸਾਰੇ 28 ਰਾਜਾਂ ਅਤੇ 8 ਕੇਂਦਰ ਸ਼ਾਸਿਤ ਪ੍ਰਦੇਸ਼ਾਂ ਵਿੱਚ 13 ਭਾਸ਼ਾਵਾਂ ਵਿੱਚ ਸਥਾਨਕ ਖ਼ਬਰਾਂ ਪਹੁੰਚਾਉਣ ਵਾਲਾ ਮੰਚ ਹੈ। ਸਾਡਾ ਸੰਪਾਦਕੀ ਡੈਸਕ ਭਰੋਸੇਯੋਗ ਸਰੋਤਾਂ ਅਤੇ ਸਥਾਨਕ ਰਿਪੋਰਟਰਾਂ ਤੋਂ ਖ਼ਬਰਾਂ ਇਕੱਠੀਆਂ ਕਰਕੇ 60 ਸ਼ਬਦਾਂ ਵਿੱਚ ਸੰਖੇਪ ਪੇਸ਼ ਕਰਦਾ ਹੈ।',
    missionHeading: 'ਸਾਡਾ ਉਦੇਸ਼',
    missionBody: 'ਅਸੀਂ ਤੁਹਾਡੇ ਸਮੇਂ ਦੀ ਕਦਰ ਕਰਦੇ ਹਾਂ। ਜ਼ਿਲ੍ਹਾ, ਰਾਜ, ਰਾਸ਼ਟਰੀ, ਖੇਡਾਂ, ਮਨੋਰੰਜਨ ਅਤੇ ਕਾਰੋਬਾਰ ਦੀਆਂ ਖ਼ਬਰਾਂ ਘੱਟ ਸਮੇਂ ਵਿੱਚ ਸਾਫ਼ ਅਤੇ ਭਰੋਸੇਯੋਗ ਢੰਗ ਨਾਲ ਪਹੁੰਚਾਉਣਾ ਸਾਡਾ ਟੀਚਾ ਹੈ।',
    valuesHeading: 'ਸਾਡੇ ਮੁੱਲ',
    valuesBullets: [
      'ਸੱਚਾਈ ਅਤੇ ਪਾਰਦਰਸ਼ਤਾ: ਹਰ ਖ਼ਬਰ ਵਿੱਚ ਤੱਥਾਂ ਦੀ ਸ਼ੁੱਧਤਾ।',
      'ਤੇਜ਼ੀ: ਘਟਨਾ ਵਾਪਰਦੇ ਹੀ ਤੁਰੰਤ ਤਾਜ਼ਾ ਅੱਪਡੇਟ।',
      'ਸੰਖੇਪਤਾ: ਬੇਲੋੜੇ ਵਿਸਥਾਰ ਤੋਂ ਬਿਨਾਂ 60 ਸ਼ਬਦਾਂ ਵਿੱਚ ਸਾਰ।',
      'ਲੋਕ ਹਿੱਤ: ਹਰ ਜ਼ਿਲ੍ਹੇ ਅਤੇ ਤਹਿਸੀਲ ਦੀ ਆਵਾਜ਼ ਨੂੰ ਮਹੱਤਵ।',
    ],
    dmcaHeading: 'DMCA / ਸਮੱਗਰੀ ਹਟਾਉਣ ਦੀ ਨੀਤੀ',
    dmcaBody: 'ਅਸੀਂ ਕਾਪੀਰਾਈਟ ਅਧਿਕਾਰਾਂ ਦਾ ਸਨਮਾਨ ਕਰਦੇ ਹਾਂ। ਕਿਸੇ ਲੇਖ, ਤਸਵੀਰ ਜਾਂ ਵੀਡੀਓ ਬਾਰੇ ਇਤਰਾਜ਼ ਹੋਵੇ ਤਾਂ ਸਾਨੂੰ ਲਿਖੋ।',
    dmcaNote: 'ਤੁਹਾਡੀ ਬੇਨਤੀ 24 ਘੰਟਿਆਂ ਵਿੱਚ ਜਾਂਚ ਕੇ ਹੱਲ ਕੀਤੀ ਜਾਂਦੀ ਹੈ।',
    closing: 'ਅਲਫ਼ਾ ਨਿਊਜ਼ ਉੱਤੇ ਭਰੋਸਾ ਕਰਨ ਲਈ ਧੰਨਵਾਦ।',
    privacyTitle: 'ਗੋਪਨੀਯਤਾ ਨੀਤੀ',
    privacyIntro: 'ਅਲਫ਼ਾ ਨਿਊਜ਼ ਤੁਹਾਡੀ ਗੋਪਨੀਯਤਾ ਦਾ ਸਨਮਾਨ ਕਰਦਾ ਹੈ। ਇਹ ਨੀਤੀ ਦੱਸਦੀ ਹੈ ਕਿ ਅਸੀਂ ਕਿਹੜੀ ਜਾਣਕਾਰੀ ਇਕੱਠੀ ਕਰਦੇ ਹਾਂ ਅਤੇ ਇਸ ਦੀ ਰੱਖਿਆ ਕਿਵੇਂ ਕਰਦੇ ਹਾਂ।',
    infoCollectHeading: 'ਅਸੀਂ ਕਿਹੜੀ ਜਾਣਕਾਰੀ ਇਕੱਠੀ ਕਰਦੇ ਹਾਂ',
    infoCollectBullets: [
      'ਖਾਤਾ ਵੇਰਵੇ: ਲੌਗਇਨ ਸਮੇਂ ਨਾਮ, ਈਮੇਲ ਅਤੇ ਪ੍ਰੋਫਾਈਲ ਤਸਵੀਰ।',
      'ਖੇਤਰੀ ਚੋਣ: ਤੁਹਾਡਾ ਰਾਜ, ਜ਼ਿਲ੍ਹਾ, ਤਹਿਸੀਲ ਅਤੇ ਭਾਸ਼ਾ।',
      'ਤਕਨੀਕੀ ਜਾਣਕਾਰੀ: ਡਿਵਾਈਸ ਕਿਸਮ, OS ਅਤੇ ਨੋਟੀਫਿਕੇਸ਼ਨ ਟੋਕਨ।',
    ],
    infoUseHeading: 'ਜਾਣਕਾਰੀ ਦੀ ਵਰਤੋਂ',
    infoUseBullets: [
      'ਤੁਹਾਡੇ ਰਾਜ ਅਤੇ ਜ਼ਿਲ੍ਹੇ ਦੀਆਂ ਤਾਜ਼ਾ ਖ਼ਬਰਾਂ ਦਿਖਾਉਣ ਲਈ।',
      'ਤੁਹਾਡੀ ਇਜਾਜ਼ਤ ਨਾਲ ਮਹੱਤਵਪੂਰਨ ਖ਼ਬਰਾਂ ਦੇ ਨੋਟੀਫਿਕੇਸ਼ਨ ਭੇਜਣ ਲਈ।',
      'ਧੋਖਾਧੜੀ ਰੋਕਣ ਅਤੇ ਸੇਵਾ ਨੂੰ ਬਿਹਤਰ ਬਣਾਉਣ ਲਈ।',
    ],
    securityHeading: 'ਡਾਟਾ ਸੁਰੱਖਿਆ',
    securityBody: 'ਅਸੀਂ ਤੁਹਾਡੇ ਡਾਟਾ ਦੀ ਰੱਖਿਆ ਲਈ ਆਧੁਨਿਕ ਸੁਰੱਖਿਆ ਉਪਾਅ ਵਰਤਦੇ ਹਾਂ। ਤੁਸੀਂ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਕਦੇ ਵੀ ਆਪਣਾ ਖਾਤਾ ਹਟਾ ਸਕਦੇ ਹੋ।',
    termsTitle: 'ਸੇਵਾ ਦੀਆਂ ਸ਼ਰਤਾਂ',
    termsIntro: 'ਅਲਫ਼ਾ ਨਿਊਜ਼ ਵਿੱਚ ਤੁਹਾਡਾ ਸੁਆਗਤ ਹੈ। ਸਾਡੀ ਵੈੱਬਸਾਈਟ ਜਾਂ ਐਪ ਵਰਤ ਕੇ ਤੁਸੀਂ ਇਹਨਾਂ ਸ਼ਰਤਾਂ ਨਾਲ ਸਹਿਮਤ ਹੁੰਦੇ ਹੋ।',
    termsS1H: '1. ਸੇਵਾ ਦੀ ਵਰਤੋਂ',
    termsS1P: 'ਇਹ ਸੇਵਾ ਨਿੱਜੀ ਅਤੇ ਕਾਨੂੰਨੀ ਜਾਣਕਾਰੀ ਲਈ ਹੈ। ਪਲੇਟਫਾਰਮ ਦੀ ਦੁਰਵਰਤੋਂ ਮਨ੍ਹਾ ਹੈ।',
    termsS2H: '2. ਰਿਪੋਰਟਰ ਅਤੇ ਨਾਗਰਿਕ ਪੋਸਟਾਂ',
    termsS2P: 'ਖ਼ਬਰਾਂ ਜਾਂ ਕਲਾਸੀਫਾਈਡ ਭੇਜਣ ਵਾਲੇ ਯਕੀਨੀ ਬਣਾਉਂਦੇ ਹਨ ਕਿ ਸਮੱਗਰੀ ਸੱਚੀ ਅਤੇ ਮੌਲਿਕ ਹੈ। ਸਾਰੀਆਂ ਪੋਸਟਾਂ ਸੰਪਾਦਕੀ ਜਾਂਚ ਅਧੀਨ ਹਨ।',
    termsS3H: '3. ਬੌਧਿਕ ਸੰਪਤੀ ਅਤੇ ਬਦਲਾਅ',
    termsS3P: 'ਅਲਫ਼ਾ ਨਿਊਜ਼ ਦਾ ਬ੍ਰਾਂਡ ਅਤੇ ਡਿਜ਼ਾਈਨ ਸਾਡੇ ਅਧਿਕਾਰ ਹੇਠ ਹੈ। ਲੋੜ ਅਨੁਸਾਰ ਇਹ ਸ਼ਰਤਾਂ ਅੱਪਡੇਟ ਕੀਤੀਆਂ ਜਾ ਸਕਦੀਆਂ ਹਨ।',
    contentTitle: 'ਸਮੱਗਰੀ ਨੀਤੀ',
    contentIntro: 'ਅਲਫ਼ਾ ਨਿਊਜ਼ ਉੱਤੇ ਸੁਰੱਖਿਅਤ ਅਤੇ ਸਤਿਕਾਰਯੋਗ ਮਾਹੌਲ ਬਣਾਈ ਰੱਖਣ ਲਈ ਹੇਠ ਲਿਖੇ ਨਿਯਮ ਲਾਗੂ ਹਨ।',
    prohibitedHeading: 'ਮਨ੍ਹਾ ਕੀਤੀ ਸਮੱਗਰੀ',
    prohibitedBullets: [
      'ਨਫ਼ਰਤੀ ਭਾਸ਼ਣ: ਧਰਮ, ਜਾਤ, ਖੇਤਰ ਜਾਂ ਲਿੰਗ ਅਧਾਰਿਤ ਵਿਤਕਰਾ।',
      'ਗ਼ਲਤ ਜਾਣਕਾਰੀ: ਝੂਠੀਆਂ ਅਫ਼ਵਾਹਾਂ ਜਾਂ ਬਦਲੀਆਂ ਤਸਵੀਰਾਂ।',
      'ਪਰੇਸ਼ਾਨੀ ਅਤੇ ਧਮਕੀਆਂ: ਕਿਸੇ ਨੂੰ ਡਰਾਉਣਾ ਜਾਂ ਨਿੱਜਤਾ ਭੰਗ ਕਰਨਾ।',
      'ਅਸ਼ਲੀਲ ਜਾਂ ਹਿੰਸਕ ਸਮੱਗਰੀ: ਬਾਲਗ ਜਾਂ ਭਿਆਨਕ ਦ੍ਰਿਸ਼।',
    ],
    reportHeading: 'ਸ਼ਿਕਾਇਤ ਅਤੇ ਕਾਪੀਰਾਈਟ',
    reportBody: 'ਕੋਈ ਵੀ ਗ਼ਲਤ ਸਮੱਗਰੀ ਦਿਖਣ ਤੇ ਐਪ ਵਿੱਚ "Report" ਦਬਾਓ ਜਾਂ ਈਮੇਲ ਕਰੋ।',
    reportNote: 'ਸਾਡੇ ਸਬ-ਐਡੀਟਰ ਹਰ ਰਿਪੋਰਟ ਦੀ ਤੁਰੰਤ ਜਾਂਚ ਕਰਦੇ ਹਨ।',
    disclaimerTitle: 'ਬੇਦਾਅਵਾ (Disclaimer)',
    disclaimerIntro: 'ਅਲਫ਼ਾ ਨਿਊਜ਼ ਇੱਕ ਡਿਜੀਟਲ ਖ਼ਬਰਾਂ ਦਾ ਮੰਚ ਹੈ। ਇੱਥੇ ਪ੍ਰਕਾਸ਼ਿਤ ਖ਼ਬਰਾਂ ਭਰੋਸੇਯੋਗ ਸਰੋਤਾਂ ਅਤੇ ਸਥਾਨਕ ਰਿਪੋਰਟਰਾਂ ਤੋਂ ਸੰਪਾਦਕੀ ਡੈਸਕ ਵੱਲੋਂ ਤਿਆਰ ਕੀਤੀਆਂ ਜਾਂਦੀਆਂ ਹਨ।',
    accHeading: 'ਸਧਾਰਨ ਜਾਣਕਾਰੀ',
    accBody: 'ਅਸੀਂ ਸਹੀ ਅਤੇ ਤਾਜ਼ਾ ਜਾਣਕਾਰੀ ਦੇਣ ਦੀ ਪੂਰੀ ਕੋਸ਼ਿਸ਼ ਕਰਦੇ ਹਾਂ, ਪਰ ਮੂਲ ਸਰੋਤਾਂ ਦੀਆਂ ਗ਼ਲਤੀਆਂ ਲਈ ਜ਼ਿੰਮੇਵਾਰ ਨਹੀਂ ਹਾਂ।',
    takedownHeading: 'ਸੁਧਾਰ ਅਤੇ ਹਟਾਉਣ ਦੀ ਨੀਤੀ',
    takedownBody: 'ਕਿਸੇ ਖ਼ਬਰ ਜਾਂ ਤਸਵੀਰ ਵਿੱਚ ਸੁਧਾਰ ਜਾਂ ਹਟਾਉਣ ਲਈ ਸਾਡੇ ਨਿਊਜ਼ ਡੈਸਕ ਨਾਲ ਸੰਪਰਕ ਕਰੋ।',
    takedownNote: 'ਤੁਸੀਂ ਕਿਸੇ ਵੀ ਖ਼ਬਰ ਉੱਤੇ "Report" ਬਟਨ ਵੀ ਵਰਤ ਸਕਦੇ ਹੋ।',
    relianceHeading: 'ਪਾਠਕ ਦੀ ਜ਼ਿੰਮੇਵਾਰੀ',
    relianceBody: 'ਇਸ ਜਾਣਕਾਰੀ ਦੇ ਆਧਾਰ ਤੇ ਲਿਆ ਕੋਈ ਵੀ ਫੈਸਲਾ ਪਾਠਕ ਦੀ ਆਪਣੀ ਜ਼ਿੰਮੇਵਾਰੀ ਹੋਵੇਗੀ।',
    adTitle: 'ਇਸ਼ਤਿਹਾਰ ਨੀਤੀ',
    adIntro: 'ਅਲਫ਼ਾ ਨਿਊਜ਼ ਨੂੰ ਮੁਫ਼ਤ ਰੱਖਣ ਲਈ ਅਸੀਂ ਐਪ ਅਤੇ ਵੈੱਬਸਾਈਟ ਤੇ ਸਥਾਨਕ ਅਤੇ ਪਾਰਟਨਰ ਇਸ਼ਤਿਹਾਰ ਦਿਖਾਉਂਦੇ ਹਾਂ।',
    adPurposeH: 'ਇਸ਼ਤਿਹਾਰਾਂ ਦਾ ਉਦੇਸ਼',
    adPurposeBullets: [
      'ਸਥਾਨਕ ਰਿਪੋਰਟਰਾਂ ਅਤੇ ਸੰਪਾਦਕੀ ਟੀਮ ਨੂੰ ਸਹਾਇਤਾ।',
      'ਸਰਵਰ ਅਤੇ ਤਕਨੀਕੀ ਖ਼ਰਚਿਆਂ ਦੀ ਪੂਰਤੀ।',
      'ਸਥਾਨਕ ਕਾਰੋਬਾਰਾਂ ਨੂੰ ਆਪਣੇ ਜ਼ਿਲ੍ਹੇ ਦੇ ਪਾਠਕਾਂ ਤੱਕ ਪਹੁੰਚਾਉਣਾ।',
    ],
    adTypesH: 'ਇਸ਼ਤਿਹਾਰਾਂ ਦੀਆਂ ਕਿਸਮਾਂ',
    adTypesBody: 'ਪਲੇਟਫਾਰਮ ਉੱਤੇ ਬੈਨਰ, ਨੇਟਿਵ ਕਾਰਡ ਅਤੇ ਜ਼ਿਲ੍ਹਾ ਕਲਾਸੀਫਾਈਡ ਇਸ਼ਤਿਹਾਰ ਦਿਖਾਈ ਦੇ ਸਕਦੇ ਹਨ।',
    adChoiceH: 'ਵਰਤੋਂਕਾਰ ਦੀ ਚੋਣ',
    adChoiceBody: 'ਤੁਸੀਂ ਆਪਣੇ ਫ਼ੋਨ ਜਾਂ ਬ੍ਰਾਊਜ਼ਰ ਦੀਆਂ ਗੋਪਨੀਯਤਾ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਇਸ਼ਤਿਹਾਰ ਨਿਯੰਤਰਿਤ ਕਰ ਸਕਦੇ ਹੋ।',
    dataTitle: 'ਡਾਟਾ ਸੰਗ੍ਰਹਿ ਨੀਤੀ',
    dataIntro: 'ਬਿਹਤਰ ਸਥਾਨਕ ਖ਼ਬਰਾਂ ਦੇਣ ਲਈ ਅਲਫ਼ਾ ਨਿਊਜ਼ ਕੇਵਲ ਜ਼ਰੂਰੀ ਜਾਣਕਾਰੀ ਇਕੱਠੀ ਕਰਦਾ ਹੈ।',
    dataProvidedH: '1. ਤੁਹਾਡੇ ਵੱਲੋਂ ਦਿੱਤੀ ਜਾਣਕਾਰੀ',
    dataProvidedBullets: ['ਖਾਤਾ ਜਾਣਕਾਰੀ: ਲੌਗਇਨ ਸਮੇਂ ਨਾਮ, ਈਮੇਲ ਅਤੇ ਤਸਵੀਰ।', 'ਤੁਹਾਡੀਆਂ ਪੋਸਟਾਂ: ਖ਼ਬਰਾਂ, ਕਲਾਸੀਫਾਈਡ ਅਤੇ ਟਿੱਪਣੀਆਂ।'],
    dataAutoH: '2. ਤਕਨੀਕੀ ਜਾਣਕਾਰੀ',
    dataAutoBullets: [
      'ਖੇਤਰ ਅਤੇ ਭਾਸ਼ਾ: ਚੁਣਿਆ ਰਾਜ, ਜ਼ਿਲ੍ਹਾ, ਤਹਿਸੀਲ ਅਤੇ ਭਾਸ਼ਾ।',
      'ਵਰਤੋਂ ਵੇਰਵੇ: ਐਪ ਦੀ ਗਤੀ ਅਤੇ ਗੁਣਵੱਤਾ ਸੁਧਾਰਨ ਲਈ।',
      'ਵਿਕਲਪਿਕ ਲੋਕੇਸ਼ਨ: ਕੇਵਲ ਤੁਹਾਡੀ ਮਨਜ਼ੂਰੀ ਨਾਲ ਜ਼ਿਲ੍ਹਾ ਸੁਝਾਉਣ ਲਈ।',
    ],
    dataWhyH: 'ਅਸੀਂ ਡਾਟਾ ਕਿਉਂ ਇਕੱਠਾ ਕਰਦੇ ਹਾਂ',
    dataWhyBullets: ['ਤੁਹਾਡੇ ਰਾਜ ਅਤੇ ਜ਼ਿਲ੍ਹੇ ਦੀਆਂ ਸਹੀ ਖ਼ਬਰਾਂ ਦਿਖਾਉਣ ਲਈ।', 'ਸਪੈਮ ਅਤੇ ਧੋਖਾਧੜੀ ਰੋਕਣ ਲਈ।', 'ਸਾਰੀਆਂ ਭਾਸ਼ਾਵਾਂ ਵਿੱਚ ਬਿਹਤਰ ਅਨੁਭਵ ਲਈ।'],
  }),
  gu: buildRegionalPolicyPack({
    langName: 'Gujarati',
    aboutTitle: 'અમારા વિશે',
    aboutIntro:
      'આલ્ફા ન્યૂઝ (Alfa News) ભારતના તમામ 28 રાજ્યો અને 8 કેન્દ્રશાસિત પ્રદેશોમાં 13 ભાષાઓમાં સ્થાનિક સમાચાર આપતું આધુનિક પ્લેટફોર્મ છે. અમારી એડિટોરિયલ ડેસ્ક વિશ્વસનીય સ્ત્રોતો અને સ્થાનિક રિપોર્ટરો પાસેથી સમાચાર મેળવીને 60 શબ્દોમાં સચોટ સારાંશ રજૂ કરે છે.',
    missionHeading: 'અમારો ઉદ્દેશ્ય',
    missionBody: 'અમે તમારા સમયની કદર કરીએ છીએ. જિલ્લા, રાજ્ય, રાષ્ટ્રીય, રમતગમત, મનોરંજન અને વ્યવસાયના સમાચાર ઓછા સમયમાં સ્પષ્ટ રીતે પહોંચાડવા એ અમારું લક્ષ્ય છે.',
    valuesHeading: 'અમારા મૂલ્યો',
    valuesBullets: ['સત્યતા અને પારદર્શિતા: દરેક સમાચારમાં તથ્યોની ચોકસાઈ.', 'ઝડપ: ઘટના બને કે તરત વિશ્વસનીય અપડેટ.', 'સંક્ષિપ્તતા: 60 શબ્દોમાં સ્પષ્ટ સારાંશ.', 'જનહિત: દરેક જિલ્લા અને તાલુકાનો અવાજ.'],
    dmcaHeading: 'DMCA અને સામગ્રી દૂર કરવાની નીતિ',
    dmcaBody: 'અમે કોપીરાઇટ અધિકારોનું સન્માન કરીએ છીએ. કોઈ લેખ, ફોટો કે વિડિયો અંગે વાંધો હોય તો અમને જણાવો.',
    dmcaNote: 'તમારી વિનંતી 24 કલાકમાં તપાસીને યોગ્ય પગલાં લેવામાં આવે છે.',
    closing: 'આલ્ફા ન્યૂઝ પર વિશ્વાસ રાખવા બદલ આભાર.',
    privacyTitle: 'ગોપનીયતા નીતિ',
    privacyIntro: 'આલ્ફા ન્યૂઝ તમારી ગોપનીયતાનું સન્માન કરે છે. આ નીતિ જણાવે છે કે અમે કઈ માહિતી એકત્ર કરીએ છીએ અને તેનું રક્ષણ કેવી રીતે કરીએ છીએ.',
    infoCollectHeading: 'અમે એકત્રિત કરીએ છીએ તે માહિતી',
    infoCollectBullets: ['ખાતાની વિગતો: લોગિન સમયે નામ, ઇમેઇલ અને પ્રોફાઇલ ફોટો.', 'પ્રાદેશિક પસંદગી: રાજ્ય, જિલ્લો, તાલુકો અને ભાષા.', 'ટેકનિકલ માહિતી: ઉપકરણની વિગતો અને નોટિફિકેશન ટોકન.'],
    infoUseHeading: 'માહિતીનો ઉપયોગ',
    infoUseBullets: ['તમારા રાજ્ય અને જિલ્લાના તાજા સમાચાર બતાવવા માટે.', 'તમારી મંજૂરીથી મહત્વપૂર્ણ બ્રેકિંગ ન્યૂઝ મોકલવા માટે.', 'સેવાની સુરક્ષા અને ગુણવત્તા સુધારવા માટે.'],
    securityHeading: 'ડેટા સુરક્ષા',
    securityBody: 'અમે તમારા ડેટાની સુરક્ષા માટે આધુનિક પગલાં લઈએ છીએ. તમે સેટિંગ્સમાં ગમે ત્યારે ખાતું કાઢી શકો છો.',
    termsTitle: 'સેવાની શરતો',
    termsIntro: 'આલ્ફા ન્યૂઝમાં આપનું સ્વાગત છે. અમારી વેબસાઇટ અથવા એપનો ઉપયોગ કરીને તમે આ શરતો સાથે સંમત થાઓ છો.',
    termsS1H: '1. સેવાનો ઉપયોગ',
    termsS1P: 'આ સેવા કાયદેસર વ્યક્તિગત માહિતી માટે છે. પ્લેટફોર્મનો દુરુપયોગ પ્રતિબંધિત છે.',
    termsS2H: '2. રિપોર્ટર અને નાગરિક પોસ્ટ્સ',
    termsS2P: 'સમાચાર કે ક્લાસિફાઇડ મોકલનાર ખાતરી કરે છે કે માહિતી સાચી અને મૂળ છે. તમામ પોસ્ટ્સ એડિટોરિયલ સમીક્ષા હેઠળ રહેશે.',
    termsS3H: '3. બૌદ્ધિક સંપદા અને ફેરફારો',
    termsS3P: 'આલ્ફા ન્યૂઝની બ્રાન્ડ અને ડિઝાઇન અમારા અધિકાર હેઠળ છે. જરૂરિયાત મુજબ આ શરતો અપડેટ થઈ શકે છે.',
    contentTitle: 'સામગ્રી નીતિ',
    contentIntro: 'આલ્ફા ન્યૂઝ પર સુરક્ષિત અને સન્માનજનક વાતાવરણ જાળવવા આ નિયમો લાગુ પડે છે.',
    prohibitedHeading: 'પ્રતિબંધિત સામગ્રી',
    prohibitedBullets: ['દ્વેષપૂર્ણ ભાષણ: ધર્મ, જાતિ, પ્રદેશ કે લિંગ આધારિત ભેદભાવ.', 'ખોટી માહિતી: અફવાઓ કે છેડછાડ કરેલા મીડિયા.', 'હેરાનગતિ અને ધમકીઓ: કોઈને ડરાવવું કે ગોપનીયતા ભંગ કરવી.', 'અશ્લીલ કે હિંસક સામગ્રી.'],
    reportHeading: 'ફરિયાદ અને કોપીરાઇટ',
    reportBody: 'કોઈ વાંધાજનક સામગ્રી જણાય તો એપમાં "Report" દબાવો અથવા અમને ઇમેઇલ કરો.',
    reportNote: 'અમારા સબ-એડિટરો દરેક રિપોર્ટની તાત્કાલિક તપાસ કરે છે.',
    disclaimerTitle: 'અસ્વીકરણ',
    disclaimerIntro: 'આલ્ફા ન્યૂઝ ડિજિટલ ન્યૂઝ એગ્રીગેટર અને સ્થાનિક રિપોર્ટિંગ પ્લેટફોર્મ છે. સમાચાર વિશ્વસનીય સ્ત્રોતો અને રિપોર્ટરો પાસેથી એડિટોરિયલ ડેસ્ક દ્વારા સંક્ષિપ્ત કરાય છે.',
    accHeading: 'સામાન્ય માહિતી',
    accBody: 'અમે સચોટ માહિતી આપવાનો પ્રયાસ કરીએ છીએ, પરંતુ મૂળ સ્ત્રોતોની ભૂલો માટે જવાબદાર નથી.',
    takedownHeading: 'સુધારા અને દૂર કરવાની નીતિ',
    takedownBody: 'કોઈ સમાચાર કે ફોટો અંગે સુધારા કે દૂર કરવા માટે અમારા ન્યૂઝ ડેસ્કનો સંપર્ક કરો.',
    takedownNote: 'તમે કોઈપણ સમાચાર પર "Report" બટનનો ઉપયોગ કરી શકો છો.',
    relianceHeading: 'વાચકની જવાબદારી',
    relianceBody: 'આ માહિતીના આધારે લેવાયેલ કોઈપણ નિર્ણય વાચકની પોતાની જવાબદારી રહેશે.',
    adTitle: 'જાહેરાત નીતિ',
    adIntro: 'આલ્ફા ન્યૂઝને મફત રાખવા માટે અમે એપ અને વેબસાઇટ પર સ્થાનિક અને પાર્ટનર જાહેરાતો બતાવીએ છીએ.',
    adPurposeH: 'જાહેરાતનો હેતુ',
    adPurposeBullets: ['સ્થાનિક રિપોર્ટરો અને સંપાદકીય ટીમને સહાય.', 'સર્વર અને ટેકનિકલ ખર્ચ માટે.', 'સ્થાનિક વ્યવસાયોને પોતાના જિલ્લાના વાચકો સુધી પહોંચાડવા.'],
    adTypesH: 'જાહેરાતના પ્રકારો',
    adTypesBody: 'પ્લેટફોર્મ પર બેનર, નેટિવ કાર્ડ અને જિલ્લા ક્લાસિફાઇડ જાહેરાતો દેખાઈ શકે છે.',
    adChoiceH: 'વપરાશકર્તાના વિકલ્પો',
    adChoiceBody: 'તમે તમારા મોબાઇલ કે બ્રાઉઝરની ગોપનીયતા સેટિંગ્સમાંથી જાહેરાત પસંદગીઓ નિયંત્રિત કરી શકો છો.',
    dataTitle: 'ડેટા સંગ્રહ નીતિ',
    dataIntro: 'સચોટ સ્થાનિક સમાચાર આપવા આલ્ફા ન્યૂઝ માત્ર જરૂરી માહિતી એકત્ર કરે છે.',
    dataProvidedH: '1. તમે આપેલી માહિતી',
    dataProvidedBullets: ['ખાતાની માહિતી: લોગિન સમયે નામ, ઇમેઇલ અને ફોટો.', 'તમારી પોસ્ટ્સ: સમાચાર, ક્લાસિફાઇડ અને ટિપ્પણીઓ.'],
    dataAutoH: '2. ટેકનિકલ માહિતી',
    dataAutoBullets: ['વિસ્તાર અને ભાષા: પસંદ કરેલ રાજ્ય, જિલ્લો, તાલુકો અને ભાષા.', 'ઉપયોગ વિગતો: એપની ઝડપ અને ગુણવત્તા સુધારવા માટે.', 'વૈકલ્પિક લોકેશન: તમારી મંજૂરીથી જિલ્લો સૂચવવા માટે.'],
    dataWhyH: 'અમે ડેટા કેમ એકત્ર કરીએ છીએ',
    dataWhyBullets: ['તમારા રાજ્ય અને જિલ્લાના સચોટ સમાચાર બતાવવા.', 'સ્પામ અને છેતરપિંડી અટકાવવા.', 'તમામ 13 ભાષાઓમાં શ્રેષ્ઠ અનુભવ આપવા.'],
  }),
  ta: buildRegionalPolicyPack({
    langName: 'Tamil',
    aboutTitle: 'எங்களைப் பற்றி',
    aboutIntro:
      'ஆல்பா நியூஸ் (Alfa News) இந்தியாவின் அனைத்து 28 மாநிலங்கள் மற்றும் 8 யூனியன் பிரதேசங்களிலும் 13 மொழிகளில் உள்ளூர் செய்திகளை வழங்கும் நவீன செய்தித் தளம். எங்கள் செய்தி ஆசிரியர் குழு நம்பகமான ஆதாரங்கள் மற்றும் உள்ளூர் நிருபர்களிடமிருந்து செய்திகளைத் திரட்டி 60 வார்த்தைகளில் சுருக்கமாக வழங்குகிறது.',
    missionHeading: 'எங்கள் நோக்கம்',
    missionBody: 'உங்கள் நேரம் மிக மதிப்புமிக்கது. மாவட்டம், மாநிலம், தேசியம், விளையாட்டு, சினிமா மற்றும் வணிகச் செய்திகளைக் குறைந்த நேரத்தில் தெளிவாக வழங்குவதே எங்கள் இலக்கு.',
    valuesHeading: 'எங்கள் மதிப்புகள்',
    valuesBullets: ['நேர்மை: ஒவ்வொரு செய்தியிலும் உண்மை மற்றும் வெளிப்படைத்தன்மை.', 'வேகம்: நிகழ்வுகள் நடந்தவுடன் உடனடி செய்திகள்.', 'சுருக்கம்: தேவையற்ற விவரங்களின்றி 60 வார்த்தைகளில் சாராம்சம்.', 'மக்கள் நலன்: ஒவ்வொரு மாவட்டத்தின் குரலுக்கும் முக்கியத்துவம்.'],
    dmcaHeading: 'DMCA / உள்ளடக்க நீக்கக் கொள்கை',
    dmcaBody: 'பதிப்புரிமை மற்றும் அறிவுசார் சொத்துரிமைகளை நாங்கள் மதிக்கிறோம். எந்தவொரு செய்தி, படம் அல்லது வீடியோவில் ஆட்சேபனை இருந்தால் எங்களுக்குத் தெரிவிக்கவும்.',
    dmcaNote: 'உங்கள் கோரிக்கை 24 மணி நேரத்திற்குள் பரிசீலிக்கப்பட்டு நடவடிக்கை எடுக்கப்படும்.',
    closing: 'ஆல்பா நியூஸ் மீது நம்பிக்கை வைத்தமைக்கு நன்றி.',
    privacyTitle: 'தனியுரிமைக் கொள்கை',
    privacyIntro: 'ஆல்பா நியூஸ் உங்கள் தனியுரிமையை மதிக்கிறது. நாங்கள் சேகரிக்கும் தகவல்கள் மற்றும் அவற்றைப் பாதுகாக்கும் விதம் கீழே விளக்கப்பட்டுள்ளது.',
    infoCollectHeading: 'நாங்கள் சேகரிக்கும் தகவல்கள்',
    infoCollectBullets: ['கணக்கு விவரங்கள்: உள்நுழையும்போது பெயர், மின்னஞ்சல் மற்றும் சுயவிவரப் படம்.', 'பகுதி விருப்பங்கள்: நீங்கள் தேர்ந்தெடுத்த மாநிலம், மாவட்டம், வட்டம் மற்றும் மொழி.', 'தொழில்நுட்பத் தரவு: சாதன வகை, இயக்க முறைமை மற்றும் அறிவிப்பு டோக்கன்.'],
    infoUseHeading: 'தகவல் பயன்பாடு',
    infoUseBullets: ['உங்கள் மாநிலம் மற்றும் மாவட்டத்தின் உடனடி செய்திகளை வழங்க.', 'உங்கள் அனுமதியுடன் முக்கிய செய்தி அறிவிப்புகளை அனுப்ப.', 'சேவையின் பாதுகாப்பு மற்றும் தரத்தை மேம்படுத்த.'],
    securityHeading: 'தரவுப் பாதுகாப்பு',
    securityBody: 'உங்கள் தகவல்களைப் பாதுகாக்க நவீன பாதுகாப்பு நடவடிக்கைகளைப் பயன்படுத்துகிறோம். அமைப்புகளில் எப்போது வேண்டுமானாலும் கணக்கை நீக்கலாம்.',
    termsTitle: 'சேவை விதிமுறைகள்',
    termsIntro: 'ஆல்பா நியூஸ் தளத்திற்கு வரவேற்கிறோம். எங்கள் செயலி அல்லது இணையதளத்தைப் பயன்படுத்துவதன் மூலம் இந்த விதிமுறைகளுக்கு ஒப்புக்கொள்கிறீர்கள்.',
    termsS1H: '1. சேவைப் பயன்பாடு',
    termsS1P: 'இந்தச் சேவை சட்டபூர்வமான தனிப்பட்ட தகவல் பயன்பாட்டிற்கானது. தளத்தைத் தவறாகப் பயன்படுத்துவது தடைசெய்யப்பட்டுள்ளது.',
    termsS2H: '2. நிருபர் மற்றும் குடிமக்கள் பதிவுகள்',
    termsS2P: 'செய்திகள் அல்லது விளம்பரங்களைப் பதிவிடுவோர் அவை உண்மையானவை மற்றும் பதிப்புரிமை மீறல் இல்லாதவை என உறுதி செய்கின்றனர். அனைத்துப் பதிவுகளும் ஆசிரியர் குழுவின் பரிசீலனைக்கு உட்பட்டவை.',
    termsS3H: '3. அறிவுசார் சொத்துரிமை',
    termsS3P: 'ஆல்பா நியூஸ் பெயர் மற்றும் வடிவமைப்பு எங்கள் உரிமைக்கு உட்பட்டது. தேவைக்கேற்ப இந்த விதிமுறைகள் புதுப்பிக்கப்படலாம்.',
    contentTitle: 'உள்ளடக்கக் கொள்கை',
    contentIntro: 'ஆல்பா நியூஸின் அனைத்து மாநில பதிப்புகளிலும் பாதுகாப்பான மற்றும் மரியாதையான சூழலைப் பேணுவதே எங்கள் உறுதி.',
    prohibitedHeading: 'தடைசெய்யப்பட்ட உள்ளடக்கம்',
    prohibitedBullets: ['வெறுப்புப் பேச்சு: மதம், சாதி, பகுதி அல்லது பாலின அடிப்படையிலான வெறுப்பு.', 'தவறான தகவல்: வேண்டுமென்றே பரப்பப்படும் வதந்திகள் அல்லது போலியான படங்கள்.', 'துன்புறுத்தல் மற்றும் மிரட்டல்கள்.', 'ஆபாச அல்லது அதீத வன்முறை காட்சிகள்.'],
    reportHeading: 'புகார் மற்றும் பதிப்புரிமை',
    reportBody: 'விதிமீறல் உள்ளடக்கத்தைக் கண்டால் செயலியில் "Report" பொத்தானை அழுத்தவும் அல்லது மின்னஞ்சல் அனுப்பவும்.',
    reportNote: 'எங்கள் துணை ஆசிரியர்கள் ஒவ்வொரு புகாரையும் உடனடியாகப் பரிசீலிப்பார்கள்.',
    disclaimerTitle: 'பொறுப்புத் துறப்பு',
    disclaimerIntro: 'ஆல்பா நியூஸ் ஒரு டிஜிட்டல் செய்தி ஒருங்கிணைப்பு மற்றும் உள்ளூர் செய்தித் தளமாகும். செய்திகள் நம்பகமான ஆதாரங்கள் மற்றும் நிருபர்களிடமிருந்து ஆசிரியர் குழுவால் சுருக்கப்படுகின்றன.',
    accHeading: 'பொதுவான தகவல்',
    accBody: 'துல்லியமான செய்திகளை வழங்க நாங்கள் முயன்றாலும், மூல ஆதாரங்களின் பிழைகளுக்கு ஆல்பா நியூஸ் பொறுப்பல்ல.',
    takedownHeading: 'திருத்தம் மற்றும் நீக்கக் கொள்கை',
    takedownBody: 'செய்தித் திருத்தம் அல்லது நீக்கக் கோரிக்கைக்கு எங்கள் செய்திப் பிரிவைத் தொடர்பு கொள்ளவும்.',
    takedownNote: 'எந்தச் செய்தியிலும் "Report" பொத்தானைப் பயன்படுத்தலாம்.',
    relianceHeading: 'வாசகர் பொறுப்பு',
    relianceBody: 'இத்தகவலின் அடிப்படையில் எடுக்கப்படும் முடிவுகள் வாசகரின் சொந்தப் பொறுப்பாகும்.',
    adTitle: 'விளம்பரக் கொள்கை',
    adIntro: 'ஆல்பா நியூஸ் சேவையை இலவசமாக வழங்க செயலியிலும் இணையதளத்திலும் உள்ளூர் மற்றும் கூட்டாளர் விளம்பரங்களைக் காண்பிக்கிறோம்.',
    adPurposeH: 'விளம்பரங்களின் நோக்கம்',
    adPurposeBullets: ['உள்ளூர் நிருபர்கள் மற்றும் ஆசிரியர் குழுவை ஆதரிக்க.', 'சர்வர் மற்றும் தொழில்நுட்ப பராமரிப்புச் செலவுகளுக்கு.', 'உள்ளூர் வணிகங்கள் தங்கள் மாவட்ட வாசகர்களை அணுக.'],
    adTypesH: 'விளம்பர வகைகள்',
    adTypesBody: 'பேனர் விளம்பரங்கள், நேட்டிவ் கார்டுகள் மற்றும் மாவட்ட விளம்பரங்கள் தோன்றலாம்.',
    adChoiceH: 'பயனர் விருப்பம்',
    adChoiceBody: 'உங்கள் மொபைல் அல்லது உலாவி தனியுரிமை அமைப்புகளில் விளம்பர விருப்பங்களைக் கட்டுப்படுத்தலாம்.',
    dataTitle: 'தரவு சேகரிப்புக் கொள்கை',
    dataIntro: 'துல்லியமான உள்ளூர் செய்திகளை வழங்கத் தேவையான குறைந்தபட்ச தரவை மட்டுமே ஆல்பா நியூஸ் சேகரிக்கிறது.',
    dataProvidedH: '1. நீங்கள் வழங்கும் தகவல்',
    dataProvidedBullets: ['கணக்குத் தகவல்: உள்நுழையும்போது பெயர், மின்னஞ்சல், படம்.', 'பயனர் உள்ளடக்கம்: நீங்கள் பதிவிடும் செய்திகள், விளம்பரங்கள், கருத்துகள்.'],
    dataAutoH: '2. தொழில்நுட்பத் தகவல்',
    dataAutoBullets: ['பகுதி & மொழி: தேர்ந்தெடுத்த மாநிலம், மாவட்டம், வட்டம் மற்றும் மொழி.', 'பயன்பாட்டுத் தரவு: செயலியின் வேகத்தையும் தரத்தையும் மேம்படுத்த.', 'விருப்ப இருப்பிடம்: உங்கள் அனுமதியுடன் மட்டுமே மாவட்டத்தைப் பரிந்துரைக்க.'],
    dataWhyH: 'தரவு சேகரிக்கும் காரணம்',
    dataWhyBullets: ['உங்கள் மாநிலம் மற்றும் மாவட்டச் செய்திகளைத் துல்லியமாகக் காட்ட.', 'மோசடி மற்றும் ஸ்பேமைத் தடுக்க.', 'அனைத்து 13 மொழிகளிலும் சிறந்த வாசிப்பு அனுபவம் வழங்க.'],
  }),
  kn: buildRegionalPolicyPack({
    langName: 'Kannada',
    aboutTitle: 'ನಮ್ಮ ಬಗ್ಗೆ',
    aboutIntro:
      'ಆಲ್ಫಾ ನ್ಯೂಸ್ (Alfa News) ಭಾರತದ ಎಲ್ಲಾ 28 ರಾಜ್ಯಗಳು ಮತ್ತು 8 ಕೇಂದ್ರಾಡಳಿತ ಪ್ರದೇಶಗಳಲ್ಲಿ 13 ಭಾಷೆಗಳಲ್ಲಿ ಸ್ಥಳೀಯ ಸುದ್ದಿಗಳನ್ನು ನೀಡುವ ಆಧುನಿಕ ವೇದಿಕೆ. ನಮ್ಮ ಸಂಪಾದಕೀಯ ತಂಡ ನಂಬಲರ್ಹ ಮೂಲಗಳು ಮತ್ತು ಸ್ಥಳೀಯ ವರದಿಗಾರರಿಂದ ಸುದ್ದಿಗಳನ್ನು ಸಂಗ್ರಹಿಸಿ 60 ಪದಗಳಲ್ಲಿ ಸಂಕ್ಷಿಪ್ತವಾಗಿ ನೀಡುತ್ತದೆ.',
    missionHeading: 'ನಮ್ಮ ಗುರಿ',
    missionBody: 'ನಿಮ್ಮ ಸಮಯ ಅಮೂಲ್ಯವಾದುದು. ಜಿಲ್ಲೆ, ರಾಜ್ಯ, ರಾಷ್ಟ್ರೀಯ, ಕ್ರೀಡೆ, ಮನರಂಜನೆ ಮತ್ತು ವ್ಯಾಪಾರ ಸುದ್ದಿಗಳನ್ನು ಕಡಿಮೆ ಸಮಯದಲ್ಲಿ ಸ್ಪಷ್ಟವಾಗಿ ತಲುಪಿಸುವುದೇ ನಮ್ಮ ಉದ್ದೇಶ.',
    valuesHeading: 'ನಮ್ಮ ಮೌಲ್ಯಗಳು',
    valuesBullets: ['ಪ್ರಾಮಾಣಿಕತೆ: ಪ್ರತಿಯೊಂದು ಸುದ್ದಿಯಲ್ಲೂ ಸತ್ಯ ಮತ್ತು ಪಾರದರ್ಶಕತೆ.', 'ವೇಗ: ಘಟನೆ ನಡೆದ ತಕ್ಷಣ ತಾಜಾ ಸುದ್ದಿ.', 'ಸಂಕ್ಷಿಪ್ತತೆ: 60 ಪದಗಳಲ್ಲಿ ನಿಖರ ಸಾರಾಂಶ.', 'ಜನಪರ: ಪ್ರತಿ ಜಿಲ್ಲೆ ಮತ್ತು ತಾಲೂಕಿನ ಧ್ವನಿ.'],
    dmcaHeading: 'DMCA / ವಿಷಯ ತೆಗೆದುಹಾಕುವ ನೀತಿ',
    dmcaBody: 'ನಾವು ಹಕ್ಕುಸ್ವಾಮ್ಯವನ್ನು ಗೌರವಿಸುತ್ತೇವೆ. ಯಾವುದೇ ಲೇಖನ, ಚಿತ್ರ ಅಥವಾ ವೀಡಿಯೊ ಬಗ್ಗೆ ಆಕ್ಷೇಪಣೆ ಇದ್ದರೆ ನಮಗೆ ತಿಳಿಸಿ.',
    dmcaNote: 'ನಿಮ್ಮ ವಿನಂತಿಯನ್ನು 24 ಗಂಟೆಗಳಲ್ಲಿ ಪರಿಶೀಲಿಸಿ ಕ್ರಮ ಕೈಗೊಳ್ಳಲಾಗುತ್ತದೆ.',
    closing: 'ಆಲ್ಫಾ ನ್ಯೂಸ್ ಮೇಲೆ ನಂಬಿಕೆ ಇಟ್ಟಿದ್ದಕ್ಕಾಗಿ ಧನ್ಯವಾದಗಳು.',
    privacyTitle: 'ಗೌಪ್ಯತಾ ನೀತಿ',
    privacyIntro: 'ಆಲ್ಫಾ ನ್ಯೂಸ್ ನಿಮ್ಮ ಗೌಪ್ಯತೆಯನ್ನು ಗೌರವಿಸುತ್ತದೆ. ನಾವು ಯಾವ ಮಾಹಿತಿಯನ್ನು ಸಂಗ್ರಹಿಸುತ್ತೇವೆ ಮತ್ತು ಹೇಗೆ ರಕ್ಷಿಸುತ್ತೇವೆ ಎಂಬುದನ್ನು ಈ ನೀತಿ ವಿವರಿಸುತ್ತದೆ.',
    infoCollectHeading: 'ನಾವು ಸಂಗ್ರಹಿಸುವ ಮಾಹಿತಿ',
    infoCollectBullets: ['ಖಾತೆ ವಿವರಗಳು: ಲಾಗಿನ್ ಆದಾಗ ಹೆಸರು, ಇಮೇಲ್ ಮತ್ತು ಪ್ರೊಫೈಲ್ ಚಿತ್ರ.', 'ಪ್ರಾದೇಶಿಕ ಆಯ್ಕೆಗಳು: ರಾಜ್ಯ, ಜಿಲ್ಲೆ, ತಾಲೂಕು ಮತ್ತು ಭಾಷೆ.', 'ತಾಂತ್ರಿಕ ಮಾಹಿತಿ: ಸಾಧನದ ಮಾದರಿ, OS ಮತ್ತು ನೋಟಿಫಿಕೇಶನ್ ಟೋಕನ್.'],
    infoUseHeading: 'ಮಾಹಿತಿಯ ಬಳಕೆ',
    infoUseBullets: ['ನಿಮ್ಮ ರಾಜ್ಯ ಮತ್ತು ಜಿಲ್ಲೆಯ ತಾಜಾ ಸುದ್ದಿಗಳನ್ನು ತಲುಪಿಸಲು.', 'ನಿಮ್ಮ ಅನುಮತಿಯೊಂದಿಗೆ ಪ್ರಮುಖ ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿಗಳನ್ನು ಕಳುಹಿಸಲು.', 'ಸೇವೆಯ ಸುರಕ್ಷತೆ ಮತ್ತು ಗುಣಮಟ್ಟವನ್ನು ಸುಧಾರಿಸಲು.'],
    securityHeading: 'ಡೇಟಾ ಸುರಕ್ಷತೆ',
    securityBody: 'ನಿಮ್ಮ ಡೇಟಾ ರಕ್ಷಣೆಗೆ ನಾವು ಆಧುನಿಕ ತಾಂತ್ರಿಕ ಕ್ರಮಗಳನ್ನು ಬಳಸುತ್ತೇವೆ. ಪ್ರೊಫೈಲ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಯಾವಾಗ ಬೇಕಾದರೂ ಖಾತೆ ಅಳಿಸಬಹುದು.',
    termsTitle: 'ಸೇವಾ ನಿಯಮಗಳು',
    termsIntro: 'ಆಲ್ಫಾ ನ್ಯೂಸ್‌ಗೆ ಸ್ವಾಗತ. ನಮ್ಮ ವೆಬ್‌ಸೈಟ್ ಅಥವಾ ಆ್ಯಪ್ ಬಳಸುವ ಮೂಲಕ ನೀವು ಈ ನಿಯಮಗಳಿಗೆ ಒಪ್ಪುತ್ತೀರಿ.',
    termsS1H: '1. ಸೇವೆಯ ಬಳಕೆ',
    termsS1P: 'ಈ ಸೇವೆ ಕಾನೂನುಬದ್ಧ ವೈಯಕ್ತಿಕ ಮಾಹಿತಿಗಾಗಿ ಮಾತ್ರ. ವೇದಿಕೆಯ ದುರುಪಯೋಗ ನಿಷಿದ್ಧ.',
    termsS2H: '2. ವರದಿಗಾರ ಮತ್ತು ನಾಗರಿಕ ಪೋಸ್ಟ್‌ಗಳು',
    termsS2P: 'ಸುದ್ದಿ ಅಥವಾ ಜಾಹೀರಾತು ಸಲ್ಲಿಸುವವರು ವಿಷಯವು ಸತ್ಯ ಮತ್ತು ಮೂಲವಾಗಿದೆ ಎಂದು ದೃಢೀಕರಿಸುತ್ತಾರೆ. ಎಲ್ಲಾ ಪೋಸ್ಟ್‌ಗಳು ಸಂಪಾದಕೀಯ ಪರಿಶೀಲನೆಗೆ ಒಳಪಡುತ್ತವೆ.',
    termsS3H: '3. ಬೌದ್ಧಿಕ ಆಸ್ತಿ ಮತ್ತು ಬದಲಾವಣೆಗಳು',
    termsS3P: 'ಆಲ್ಫಾ ನ್ಯೂಸ್ ಬ್ರಾಂಡ್ ಮತ್ತು ವಿನ್ಯಾಸ ನಮ್ಮ ಹಕ್ಕುಗಳಿಗೆ ಒಳಪಟ್ಟಿದೆ. ಅಗತ್ಯವಿದ್ದಾಗ ಈ ನಿಯಮಗಳನ್ನು ನವೀಕರಿಸಬಹುದು.',
    contentTitle: 'ವಿಷಯ ನೀತಿ',
    contentIntro: 'ಆಲ್ಫಾ ನ್ಯೂಸ್‌ನ ಎಲ್ಲಾ ರಾಜ್ಯ ಆವೃತ್ತಿಗಳಲ್ಲಿ ಸುರಕ್ಷಿತ ಮತ್ತು ಗೌರವಯುತ ವಾತಾವರಣ ಕಾಯ್ದುಕೊಳ್ಳಲು ಈ ನಿಯಮಗಳು ಅನ್ವಯಿಸುತ್ತವೆ.',
    prohibitedHeading: 'ನಿಷೇಧಿತ ವಿಷಯ',
    prohibitedBullets: ['ದ್ವೇಷ ಭಾಷಣ: ಧರ್ಮ, ಜಾತಿ, ಪ್ರದೇಶ ಅಥವಾ ಲಿಂಗ ಆಧಾರಿತ ದ್ವೇಷ.', 'ಸುಳ್ಳು ಮಾಹಿತಿ: ಉದ್ದೇಶಪೂರ್ವಕ ವದಂತಿಗಳು ಅಥವಾ ನಕಲಿ ಚಿತ್ರಗಳು.', 'ಕಿರುಕುಳ ಮತ್ತು ಬೆದರಿಕೆಗಳು.', 'ಅಶ್ಲೀಲ ಅಥವಾ ಅತಿ ಹಿಂಸಾತ್ಮಕ ದೃಶ್ಯಗಳು.'],
    reportHeading: 'ದೂರು ಮತ್ತು ಹಕ್ಕುಸ್ವಾಮ್ಯ',
    reportBody: 'ನಿಯಮ ಉಲ್ಲಂಘಿಸುವ ವಿಷಯ ಕಂಡರೆ ಆ್ಯಪ್‌ನಲ್ಲಿ "Report" ಒತ್ತಿ ಅಥವಾ ಇಮೇಲ್ ಮಾಡಿ.',
    reportNote: 'ನಮ್ಮ ಸಬ್-ಎಡಿಟರ್‌ಗಳು ಪ್ರತಿ ವರದಿಯನ್ನು ತಕ್ಷಣ ಪರಿಶೀಲಿಸುತ್ತಾರೆ.',
    disclaimerTitle: 'ಹಕ್ಕುತ್ಯಾಗ (Disclaimer)',
    disclaimerIntro: 'ಆಲ್ಫಾ ನ್ಯೂಸ್ ಡಿಜಿಟಲ್ ಸುದ್ದಿ ಸಂಗ್ರಹಣೆ ಮತ್ತು ಸ್ಥಳೀಯ ವರದಿ ವೇದಿಕೆಯಾಗಿದೆ. ಸುದ್ದಿಗಳನ್ನು ನಂಬಲರ್ಹ ಮೂಲಗಳು ಮತ್ತು ವರದಿಗಾರರಿಂದ ಸಂಪಾದಕೀಯ ತಂಡ ಸಂಕ್ಷಿಪ್ತಗೊಳಿಸುತ್ತದೆ.',
    accHeading: 'ಸಾಮಾನ್ಯ ಮಾಹಿತಿ',
    accBody: 'ನಿಖರ ಸುದ್ದಿ ನೀಡಲು ನಾವು ಶ್ರಮಿಸುತ್ತೇವೆ, ಆದರೆ ಮೂಲ ಸುದ್ದಿಗಳ ದೋಷಗಳಿಗೆ ಆಲ್ಫಾ ನ್ಯೂಸ್ ಹೊಣೆಯಲ್ಲ.',
    takedownHeading: 'ತಿದ್ದುಪಡಿ ಮತ್ತು ತೆಗೆದುಹಾಕುವ ನೀತಿ',
    takedownBody: 'ಯಾವುದೇ ಸುದ್ದಿ ಅಥವಾ ಚಿತ್ರದ ಬಗ್ಗೆ ಆಕ್ಷೇಪಣೆ ಇದ್ದರೆ ನಮ್ಮ ನ್ಯೂಸ್ ಡೆಸ್ಕ್ ಅನ್ನು ಸಂಪರ್ಕಿಸಿ.',
    takedownNote: 'ಯಾವುದೇ ಸುದ್ದಿಯ ಮೇಲೆ "Report" ಬಟನ್ ಬಳಸಬಹುದು.',
    relianceHeading: 'ಓದುಗರ ಜವಾಬ್ದಾರಿ',
    relianceBody: 'ಈ ಮಾಹಿತಿಯ ಆಧಾರದ ಮೇಲೆ ತೆಗೆದುಕೊಳ್ಳುವ ನಿರ್ಧಾರಗಳು ಓದುಗರ ಸ್ವಂತ ಜವಾಬ್ದಾರಿಯಾಗಿದೆ.',
    adTitle: 'ಜಾಹೀರಾತು ನೀತಿ',
    adIntro: 'ಆಲ್ಫಾ ನ್ಯೂಸ್ ಸೇವೆಯನ್ನು ಉಚಿತವಾಗಿ ನೀಡಲು ನಾವು ಆ್ಯಪ್ ಮತ್ತು ವೆಬ್‌ಸೈಟ್‌ನಲ್ಲಿ ಸ್ಥಳೀಯ ಹಾಗೂ ಪಾಲುದಾರ ಜಾಹೀರಾತುಗಳನ್ನು ತೋರಿಸುತ್ತೇವೆ.',
    adPurposeH: 'ಜಾಹೀರಾತುಗಳ ಉದ್ದೇಶ',
    adPurposeBullets: ['ಸ್ಥಳೀಯ ವರದಿಗಾರರು ಮತ್ತು ಸಂಪಾದಕೀಯ ತಂಡಕ್ಕೆ ಬೆಂಬಲ.', 'ಸರ್ವರ್ ಮತ್ತು ತಾಂತ್ರಿಕ ನಿರ್ವಹಣೆ ವೆಚ್ಚಕ್ಕಾಗಿ.', 'ಸ್ಥಳೀಯ ವ್ಯಾಪಾರಿಗಳು ತಮ್ಮ ಜಿಲ್ಲೆಯ ಓದುಗರನ್ನು ತಲುಪಲು.'],
    adTypesH: 'ಜಾಹೀರಾತುಗಳ ಪ್ರಕಾರಗಳು',
    adTypesBody: 'ಬ್ಯಾನರ್, ನೇಟಿವ್ ಕಾರ್ಡ್ ಮತ್ತು ಜಿಲ್ಲಾ ಕ್ಲಾಸಿಫೈಡ್ ಜಾಹೀರಾತುಗಳು ಕಾಣಿಸಬಹುದು.',
    adChoiceH: 'ಬಳಕೆದಾರರ ಆಯ್ಕೆ',
    adChoiceBody: 'ನಿಮ್ಮ ಮೊಬೈಲ್ ಅಥವಾ ಬ್ರೌಸರ್ ಗೌಪ್ಯತಾ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಜಾಹೀರಾತು ಆಯ್ಕೆಗಳನ್ನು ನಿಯಂತ್ರಿಸಬಹುದು.',
    dataTitle: 'ಡೇಟಾ ಸಂಗ್ರಹಣೆ ನೀತಿ',
    dataIntro: 'ನಿಖರ ಸ್ಥಳೀಯ ಸುದ್ದಿ ನೀಡಲು ಆಲ್ಫಾ ನ್ಯೂಸ್ ಕೇವಲ ಅಗತ್ಯ ಮಾಹಿತಿಯನ್ನು ಮಾತ್ರ ಸಂಗ್ರಹಿಸುತ್ತದೆ.',
    dataProvidedH: '1. ನೀವು ನೀಡುವ ಮಾಹಿತಿ',
    dataProvidedBullets: ['ಖಾತೆ ಮಾಹಿತಿ: ಲಾಗಿನ್ ಆದಾಗ ಹೆಸರು, ಇಮೇಲ್ ಮತ್ತು ಫೋಟೋ.', 'ನಿಮ್ಮ ಪೋಸ್ಟ್‌ಗಳು: ಸುದ್ದಿಗಳು, ಕ್ಲಾಸಿಫೈಡ್ಸ್ ಮತ್ತು ಕಾಮೆಂಟ್‌ಗಳು.'],
    dataAutoH: '2. ತಾಂತ್ರಿಕ ಮಾಹಿತಿ',
    dataAutoBullets: ['ಪ್ರದೇಶ ಮತ್ತು ಭಾಷೆ: ಆಯ್ಕೆಮಾಡಿದ ರಾಜ್ಯ, ಜಿಲ್ಲೆ, ತಾಲೂಕು ಮತ್ತು ಭಾಷೆ.', 'ಬಳಕೆ ವಿವರಗಳು: ಆ್ಯಪ್ ವೇಗ ಮತ್ತು ಗುಣಮಟ್ಟ ಸುಧಾರಿಸಲು.', 'ಐಚ್ಛಿಕ ಲೊಕೇಶನ್: ನಿಮ್ಮ ಅನುಮತಿಯೊಂದಿಗೆ ಮಾತ್ರ ಜಿಲ್ಲೆಯನ್ನು ಸೂಚಿಸಲು.'],
    dataWhyH: 'ನಾವು ಡೇಟಾ ಏಕೆ ಸಂಗ್ರಹಿಸುತ್ತೇವೆ',
    dataWhyBullets: ['ನಿಮ್ಮ ರಾಜ್ಯ ಮತ್ತು ಜಿಲ್ಲೆಯ ಸುದ್ದಿಗಳನ್ನು ನಿಖರವಾಗಿ ತೋರಿಸಲು.', 'ಸ್ಪ್ಯಾಮ್ ಮತ್ತು ವಂಚನೆ ತಡೆಯಲು.', 'ಎಲ್ಲಾ 13 ಭಾಷೆಗಳಲ್ಲಿ ಉತ್ತಮ ಅನುಭವ ನೀಡಲು.'],
  }),
  ml: buildRegionalPolicyPack({
    langName: 'Malayalam',
    aboutTitle: 'ഞങ്ങളെക്കുറിച്ച്',
    aboutIntro:
      'ആൽഫാ ന്യൂസ് (Alfa News) ഇന്ത്യയിലെ 28 സംസ്ഥാനങ്ങളിലും 8 കേന്ദ്രഭരണ പ്രദേശങ്ങളിലും 13 ഭാഷകളിൽ പ്രാദേശിക വാർത്തകൾ നൽകുന്ന ആധുനിക വേദിയാണ്. വിശ്വസ്ത ഉറവിടങ്ങളിൽ നിന്നും പ്രാദേശിക റിപ്പോർട്ടർമാരിൽ നിന്നും എഡിറ്റോറിയൽ ഡെസ്ക് വാർത്തകൾ 60 വാക്കുകളിൽ സംഗ്രഹിച്ചു നൽകുന്നു.',
    missionHeading: 'ഞങ്ങളുടെ ലക്ഷ്യം',
    missionBody: 'നിങ്ങളുടെ സമയം വിലപ്പെട്ടതാണ്. ജില്ലാ, സംസ്ഥാന, ദേശീയ, കായിക, വിനോദ, ബിസിനസ് വാർത്തകൾ കുറഞ്ഞ സമയത്തിൽ കൃത്യമായി എത്തിക്കുകയാണ് ഞങ്ങളുടെ ലക്ഷ്യം.',
    valuesHeading: 'ഞങ്ങളുടെ മൂല്യങ്ങൾ',
    valuesBullets: ['സത്യസന്ധത: ഓരോ വാർത്തയിലും വസ്തുതാപരമായ കൃത്യത.', 'വേഗത: സംഭവങ്ങൾ നടന്നാലുടൻ വിശ്വസനീയമായ അപ്ഡേറ്റുകൾ.', 'സംക്ഷിപ്തത: 60 വാക്കുകളിൽ വ്യക്തമായ സംഗ്രഹം.', 'ജനപക്ഷം: ഓരോ ജില്ലയുടെയും ശബ്ദം.'],
    dmcaHeading: 'DMCA / നീക്കം ചെയ്യൽ നയം',
    dmcaBody: 'ഞങ്ങൾ പകർപ്പവകാശം മാനിക്കുന്നു. ഏതെങ്കിലും വാർത്തയിലോ ചിത്രത്തിലോ വീഡിയോയിലോ ആക്ഷേപമുണ്ടെങ്കിൽ അറിയിക്കുക.',
    dmcaNote: 'അഭ്യർത്ഥന ലഭിച്ച് 24 മണിക്കൂറിനുള്ളിൽ പരിശോധിച്ച് നടപടി സ്വീകരിക്കും.',
    closing: 'ആൽഫാ ന്യൂസിൽ വിശ്വസിച്ചതിന് നന്ദി.',
    privacyTitle: 'സ്വകാര്യതാ നയം',
    privacyIntro: 'ആൽഫാ ന്യൂസ് നിങ്ങളുടെ സ്വകാര്യതയെ മാനിക്കുന്നു. ഞങ്ങൾ ശേഖരിക്കുന്ന വിവരങ്ങളും അവ സംരക്ഷിക്കുന്ന രീതിയും ഇവിടെ വിശദീകരിക്കുന്നു.',
    infoCollectHeading: 'ഞങ്ങൾ ശേഖരിക്കുന്ന വിവരങ്ങൾ',
    infoCollectBullets: ['അക്കൗണ്ട് വിവരങ്ങൾ: ലോഗിൻ ചെയ്യുമ്പോൾ പേര്, ഇമെയിൽ, പ്രൊഫൈൽ ഫോട്ടോ.', 'പ്രാദേശിക തിരഞ്ഞെടുപ്പുകൾ: സംസ്ഥാനം, ജില്ല, താലൂക്ക്, ഭാഷ.', 'സാങ്കേതിക വിവരങ്ങൾ: ഉപകരണ വിവരങ്ങളും നോട്ടിഫിക്കേഷൻ ടോക്കണും.'],
    infoUseHeading: 'വിവരങ്ങളുടെ ഉപയോഗം',
    infoUseBullets: ['നിങ്ങളുടെ സംസ്ഥാനത്തെയും ജില്ലയിലെയും വാർത്തകൾ എത്തിക്കാൻ.', 'നിങ്ങളുടെ അനുമതിയോടെ പ്രധാന വാർത്താ അറിയിപ്പുകൾ അയയ്ക്കാൻ.', 'സേവന സുരക്ഷയും ഗുണനിലവാരവും മെച്ചപ്പെടുത്താൻ.'],
    securityHeading: 'ഡാറ്റ സുരക്ഷ',
    securityBody: 'നിങ്ങളുടെ വിവരങ്ങൾ സംരക്ഷിക്കാൻ ആധുനിക സുരക്ഷാ സംവിധാനങ്ങൾ ഉപയോഗിക്കുന്നു. സെറ്റിംഗ്സിൽ എപ്പോൾ വേണമെങ്കിലും അക്കൗണ്ട് നീക്കം ചെയ്യാം.',
    termsTitle: 'സേവന നിബന്ധനകൾ',
    termsIntro: 'ആൽഫാ ന്യൂസിലേക്ക് സ്വാഗതം. ഞങ്ങളുടെ വെബ്സൈറ്റോ ആപ്പോ ഉപയോഗിക്കുന്നതിലൂടെ നിങ്ങൾ ഈ നിബന്ധനകൾ അംഗീകരിക്കുന്നു.',
    termsS1H: '1. സേവന ഉപയോഗം',
    termsS1P: 'നിയമപരമായ വ്യക്തിഗത വിവരശേഖരണത്തിനാണ് ഈ സേവനം. പ്ലാറ്റ്‌ഫോമിന്റെ ദുരുപയോഗം നിരോധിച്ചിരിക്കുന്നു.',
    termsS2H: '2. റിപ്പോർട്ടർ & സിറ്റിസൺ പോസ്റ്റുകൾ',
    termsS2P: 'വാർത്തകളോ പരസ്യങ്ങളോ സമർപ്പിക്കുന്നവർ അവ സത്യവും പകർപ്പവകാശ ലംഘനമില്ലാത്തതുമാണെന്ന് ഉറപ്പാക്കുന്നു. എല്ലാ പോസ്റ്റുകളും എഡിറ്റോറിയൽ പരിശോധനയ്ക്ക് വിധേയമാണ്.',
    termsS3H: '3. ബൗദ്ധിക സ്വത്തവകാശം',
    termsS3P: 'ആൽഫാ ന്യൂസ് ബ്രാൻഡും രൂപകൽപ്പനയും ഞങ്ങളുടെ അവകാശത്തിന് കീഴിലാണ്. ആവശ്യാനുസരണം നിബന്ധനകൾ പുതുക്കാം.',
    contentTitle: 'ഉള്ളടക്ക നയം',
    contentIntro: 'ആൽഫാ ന്യൂസിന്റെ എല്ലാ പതിപ്പുകളിലും സുരക്ഷിതവും മാന്യവുമായ അന്തരീക്ഷം നിലനിർത്താൻ ഈ നിയമങ്ങൾ ബാധകമാണ്.',
    prohibitedHeading: 'നിരോധിത ഉള്ളടക്കം',
    prohibitedBullets: ['വിദ്വേഷ പ്രസംഗം: മതം, ജാതി, പ്രദേശം, ലിംഗം എന്നിവയുടെ അടിസ്ഥാനത്തിലുള്ള വിദ്വേഷം.', 'വ്യാജ വാർത്തകൾ: മനഃപൂർവ്വം സൃഷ്ടിക്കുന്ന കിംവദന്തികൾ.', 'ഉപദ്രവവും ഭീഷണികളും.', 'അശ്ലീലമോ അതിക്രമമോ ഉള്ള ദൃശ്യങ്ങൾ.'],
    reportHeading: 'പരാതികളും പകർപ്പവകാശവും',
    reportBody: 'നിയമലംഘനം ശ്രദ്ധയിൽപ്പെട്ടാൽ ആപ്പിൽ "Report" അമർത്തുകയോ ഇമെയിൽ അയയ്ക്കുകയോ ചെയ്യുക.',
    reportNote: 'ഞങ്ങളുടെ സബ് എഡിറ്റർമാർ ഓരോ റിപ്പോർട്ടും വേഗത്തിൽ പരിശോധിക്കും.',
    disclaimerTitle: 'നിരാകരണം',
    disclaimerIntro: 'ആൽഫാ ന്യൂസ് ഒരു ഡിജിറ്റൽ വാർത്താ സമാഹരണ, പ്രാദേശിക റിപ്പോർട്ടിംഗ് വേദിയാണ്. വിശ്വസ്ത ഉറവിടങ്ങളിൽ നിന്നും റിപ്പോർട്ടർമാരിൽ നിന്നും എഡിറ്റോറിയൽ ഡെസ്ക് വാർത്തകൾ സംഗ്രഹിക്കുന്നു.',
    accHeading: 'പൊതുവായ വിവരങ്ങൾ',
    accBody: 'കൃത്യമായ വാർത്തകൾ നൽകാൻ ശ്രമിക്കുന്നുണ്ടെങ്കിലും മൂല ഉറവിടങ്ങളിലെ പിശകുകൾക്ക് ആൽഫാ ന്യൂസ് ഉത്തരവാദിയല്ല.',
    takedownHeading: 'തിരുത്തലും നീക്കം ചെയ്യലും',
    takedownBody: 'ഏതെങ്കിലും വാർത്തയിലോ ചിത്രത്തിലോ തിരുത്തലോ നീക്കം ചെയ്യലോ ആവശ്യമുണ്ടെങ്കിൽ ബന്ധപ്പെടുക.',
    takedownNote: 'ഏത് വാർത്തയിലും "Report" ബട്ടൺ ഉപയോഗിക്കാം.',
    relianceHeading: 'വായനക്കാരന്റെ ഉത്തരവാദിത്തം',
    relianceBody: 'ഈ വിവരങ്ങളുടെ അടിസ്ഥാനത്തിൽ എടുക്കുന്ന തീരുമാനങ്ങൾ വായനക്കാരന്റെ സ്വന്തം ഉത്തരവാദിത്തമാണ്.',
    adTitle: 'പരസ്യ നയം',
    adIntro: 'ആൽഫാ ന്യൂസ് സൗജന്യമായി നൽകുന്നതിന് ആപ്പിലും വെബ്സൈറ്റിലും പ്രാദേശിക, പങ്കാളി പരസ്യങ്ങൾ പ്രദർശിപ്പിക്കുന്നു.',
    adPurposeH: 'പരസ്യങ്ങളുടെ ലക്ഷ്യം',
    adPurposeBullets: ['പ്രാദേശിക റിപ്പോർട്ടർമാരെയും എഡിറ്റോറിയൽ ടീമിനെയും പിന്തുണയ്ക്കാൻ.', 'സെർവർ, സാങ്കേതിക പരിപാലന ചെലവുകൾക്കായി.', 'പ്രാദേശിക വ്യാപാരികളെ ജില്ലയിലെ വായനക്കാരിലേക്ക് എത്തിക്കാൻ.'],
    adTypesH: 'പരസ്യ തരങ്ങൾ',
    adTypesBody: 'ബാനർ, നേറ്റീവ് കാർഡുകൾ, ജില്ലാ ക്ലാസിഫൈഡ് പരസ്യങ്ങൾ എന്നിവ കാണാം.',
    adChoiceH: 'ഉപയോക്താവിന്റെ നിയന്ത്രണം',
    adChoiceBody: 'മൊബൈൽ അല്ലെങ്കിൽ ബ്രൗസർ സ്വകാര്യതാ സെറ്റിംഗ്സിലൂടെ പരസ്യ മുൻഗണനകൾ നിയന്ത്രിക്കാം.',
    dataTitle: 'ഡാറ്റ ശേഖരണ നയം',
    dataIntro: 'കൃത്യമായ പ്രാദേശിക വാർത്തകൾ നൽകാൻ ആവശ്യമായ കുറഞ്ഞ വിവരങ്ങൾ മാത്രമാണ് ആൽഫാ ന്യൂസ് ശേഖരിക്കുന്നത്.',
    dataProvidedH: '1. നിങ്ങൾ നൽകുന്ന വിവരങ്ങൾ',
    dataProvidedBullets: ['അക്കൗണ്ട് വിവരങ്ങൾ: ലോഗിൻ ചെയ്യുമ്പോൾ പേര്, ഇമെയിൽ, ഫോട്ടോ.', 'ഉപയോക്തൃ ഉള്ളടക്കം: വാർത്തകൾ, ക്ലാസിഫൈഡ്സ്, കമന്റുകൾ.'],
    dataAutoH: '2. സാങ്കേതിക വിവരങ്ങൾ',
    dataAutoBullets: ['പ്രദേശവും ഭാഷയും: തിരഞ്ഞെടുത്ത സംസ്ഥാനം, ജില്ല, താലൂക്ക്, ഭാഷ.', 'ഉപയോഗ വിവരങ്ങൾ: ആപ്പിന്റെ വേഗതയും ഗുണനിലവാരവും മെച്ചപ്പെടുത്താൻ.', 'ഐച്ഛിക ലൊക്കേഷൻ: അനുമതിയോടെ ജില്ല നിർദ്ദേശിക്കാൻ മാത്രം.'],
    dataWhyH: 'ഡാറ്റ ശേഖരിക്കുന്നതിന്റെ കാരണം',
    dataWhyBullets: ['നിങ്ങളുടെ സംസ്ഥാനത്തെയും ജില്ലയിലെയും വാർത്തകൾ കൃത്യമായി കാണിക്കാൻ.', 'സ്പാമും തട്ടിപ്പും തടയാൻ.', 'എല്ലാ 13 ഭാഷകളിലും മികച്ച വായനാനുഭവം നൽകാൻ.'],
  }),
  mr: buildRegionalPolicyPack({
    langName: 'Marathi',
    aboutTitle: 'आमच्याबद्दल',
    aboutIntro:
      'अल्फा न्यूज (Alfa News) भारतातील सर्व 28 राज्ये आणि 8 केंद्रशासित प्रदेशांमध्ये 13 भाषांत स्थानिक बातम्या देणारे आधुनिक व्यासपीठ आहे. आमचे संपादकीय डेस्क विश्वासार्ह स्रोत आणि स्थानिक प्रतिनिधींकडून बातम्या संकलित करून 60 शब्दांत अचूक सारांश देते.',
    missionHeading: 'आमचे ध्येय',
    missionBody: 'तुमचा वेळ मौल्यवान आहे. जिल्हा, राज्य, राष्ट्रीय, क्रीडा, मनोरंजन आणि व्यापार बातम्या कमी वेळेत स्पष्टपणे पोहोचवणे हेच आमचे उद्दिष्ट आहे.',
    valuesHeading: 'आमची मूल्ये',
    valuesBullets: ['प्रामाणिकपणा: प्रत्येक बातमीत सत्यता आणि पारदर्शकता.', 'वेग: घटना घडताच तात्काळ विश्वासार्ह अपडेट.', 'संक्षिप्तता: 60 शब्दांत नेमका सारांश.', 'लोकहित: प्रत्येक जिल्ह्याचा आणि तालुक्याचा आवाज.'],
    dmcaHeading: 'DMCA / सामग्री काढण्याचे धोरण',
    dmcaBody: 'आम्ही कॉपीराइट अधिकारांचा आदर करतो. कोणत्याही बातमी, छायाचित्र किंवा व्हिडिओबद्दल आक्षेप असल्यास आम्हाला कळवा.',
    dmcaNote: 'तुमची विनंती 24 तासांत तपासून योग्य कार्यवाही केली जाते.',
    closing: 'अल्फा न्यूजवर विश्वास ठेवल्याबद्दल धन्यवाद.',
    privacyTitle: 'गोपनीयता धोरण',
    privacyIntro: 'अल्फा न्यूज तुमच्या गोपनीयतेचा आदर करते. आम्ही कोणती माहिती गोळा करतो आणि तिचे संरक्षण कसे करतो हे या धोरणात स्पष्ट केले आहे.',
    infoCollectHeading: 'आम्ही गोळा करत असलेली माहिती',
    infoCollectBullets: ['खाते तपशील: लॉगिन करताना नाव, ईमेल आणि प्रोफाइल फोटो.', 'प्रादेशिक निवड: राज्य, जिल्हा, तालुका आणि भाषा.', 'तांत्रिक माहिती: डिव्हाइस प्रकार, OS आणि नोटिफिकेशन टोकन.'],
    infoUseHeading: 'माहितीचा वापर',
    infoUseBullets: ['तुमच्या राज्य आणि जिल्ह्यातील ताज्या बातम्या देण्यासाठी.', 'तुमच्या परवानगीने महत्त्वाचे ब्रेकिंग न्यूज अलर्ट पाठवण्यासाठी.', 'सेवेची सुरक्षितता आणि गुणवत्ता सुधारण्यासाठी.'],
    securityHeading: 'डेटा सुरक्षितता',
    securityBody: 'तुमच्या डेटाच्या संरक्षणासाठी आम्ही आधुनिक सुरक्षा उपाय वापरतो. सेटिंग्जमध्ये तुम्ही कधीही खाते हटवू शकता.',
    termsTitle: 'सेवा अटी व शर्ती',
    termsIntro: 'अल्फा न्यूजमध्ये स्वागत आहे. आमची वेबसाइट किंवा अ‍ॅप वापरून तुम्ही या अटींना संमती देता.',
    termsS1H: '1. सेवेचा वापर',
    termsS1P: 'ही सेवा कायदेशीर वैयक्तिक माहितीसाठी आहे. प्लॅटफॉर्मचा गैरवापर करण्यास मनाई आहे.',
    termsS2H: '2. प्रतिनिधी आणि नागरिक पोस्ट्स',
    termsS2P: 'बातम्या किंवा जाहिराती पाठवणारे खात्री देतात की मजकूर खरा आणि मूळ आहे. सर्व पोस्ट्स संपादकीय तपासणीच्या अधीन असतात.',
    termsS3H: '3. बौद्धिक संपदा',
    termsS3P: 'अल्फा न्यूजचा ब्रँड आणि डिझाइन आमच्या हक्कात आहे. गरजेनुसार या अटी अद्ययावत केल्या जाऊ शकतात.',
    contentTitle: 'सामग्री धोरण',
    contentIntro: 'अल्फा न्यूजच्या सर्व राज्य आवृत्त्यांमध्ये सुरक्षित आणि सन्मानजनक वातावरण राखण्यासाठी हे नियम लागू आहेत.',
    prohibitedHeading: 'प्रतिबंधित सामग्री',
    prohibitedBullets: ['द्वेषयुक्त मजकूर: धर्म, जात, प्रदेश किंवा लिंगावर आधारित द्वेष.', 'खोटी माहिती: जाणूनबुजून पसरवलेल्या अफवा किंवा बनावट मीडिया.', 'छळ आणि धमक्या.', 'अश्लील किंवा अति हिंसक दृश्ये.'],
    reportHeading: 'तक्रार आणि कॉपीराइट',
    reportBody: 'कोणताही आक्षेपार्ह मजकूर आढळल्यास अ‍ॅपमध्ये "Report" दाबा किंवा ईमेल करा.',
    reportNote: 'आमचे उपसंपादक प्रत्येक तक्रारीची त्वरित तपासणी करतात.',
    disclaimerTitle: 'अस्वीकरण',
    disclaimerIntro: 'अल्फा न्यूज एक डिजिटल बातमी संकलन आणि स्थानिक पत्रकारिता मंच आहे. बातम्या विश्वसनीय स्रोत आणि प्रतिनिधींकडून संपादकीय डेस्कद्वारे संक्षिप्त केल्या जातात.',
    accHeading: 'सामान्य माहिती',
    accBody: 'अचूक बातम्या देण्याचा आमचा प्रयत्न असतो, पण मूळ स्रोतांतील त्रुटींसाठी अल्फा न्यूज जबाबदार नाही.',
    takedownHeading: 'दुरुस्ती आणि काढण्याचे धोरण',
    takedownBody: 'कोणत्याही बातमीत दुरुस्ती किंवा काढण्यासाठी आमच्या न्यूज डेस्कशी संपर्क साधा.',
    takedownNote: 'कोणत्याही बातमीवर "Report" बटण वापरता येते.',
    relianceHeading: 'वाचकाची जबाबदारी',
    relianceBody: 'या माहितीवर आधारित घेतलेला कोणताही निर्णय वाचकाच्या स्वतःच्या जबाबदारीवर असेल.',
    adTitle: 'जाहिरात धोरण',
    adIntro: 'अल्फा न्यूज विनामूल्य देण्यासाठी आम्ही अ‍ॅप आणि वेबसाइटवर स्थानिक व भागीदार जाहिराती दाखवतो.',
    adPurposeH: 'जाहिरातींचा उद्देश',
    adPurposeBullets: ['स्थानिक प्रतिनिधी आणि संपादकीय टीमला पाठबळ देण्यासाठी.', 'सर्व्हर आणि तांत्रिक देखभालीच्या खर्चासाठी.', 'स्थानिक व्यवसायांना त्यांच्या जिल्ह्यातील वाचकांपर्यंत पोहोचवण्यासाठी.'],
    adTypesH: 'जाहिरातींचे प्रकार',
    adTypesBody: 'बॅनर, नेटिव्ह कार्ड्स आणि जिल्हा क्लासीफाइड जाहिराती दिसू शकतात.',
    adChoiceH: 'वापरकर्ता पर्याय',
    adChoiceBody: 'तुमच्या मोबाईल किंवा ब्राउझरच्या गोपनीयता सेटिंग्जमधून जाहिरात प्राधान्ये नियंत्रित करता येतात.',
    dataTitle: 'डेटा संकलन धोरण',
    dataIntro: 'अचूक स्थानिक बातम्या देण्यासाठी अल्फा न्यूज फक्त आवश्यक माहिती गोळा करते.',
    dataProvidedH: '1. तुम्ही दिलेली माहिती',
    dataProvidedBullets: ['खाते माहिती: लॉगिन करताना नाव, ईमेल आणि फोटो.', 'तुमच्या पोस्ट्स: बातम्या, क्लासीफाइड आणि टिप्पण्या.'],
    dataAutoH: '2. तांत्रिक माहिती',
    dataAutoBullets: ['प्रदेश आणि भाषा: निवडलेले राज्य, जिल्हा, तालुका आणि भाषा.', 'वापर तपशील: अ‍ॅपची गती आणि गुणवत्ता सुधारण्यासाठी.', 'पर्यायी लोकेशन: तुमच्या परवानगीने जिल्हा सुचवण्यासाठी.'],
    dataWhyH: 'डेटा का गोळा करतो',
    dataWhyBullets: ['तुमच्या राज्य आणि जिल्ह्याच्या बातम्या अचूक दाखवण्यासाठी.', 'स्पॅम आणि फसवणूक रोखण्यासाठी.', 'सर्व 13 भाषांत उत्तम वाचन अनुभव देण्यासाठी.'],
  }),
  bn: buildRegionalPolicyPack({
    langName: 'Bengali',
    aboutTitle: 'আমাদের সম্পর্কে',
    aboutIntro:
      'আলফা নিউজ (Alfa News) ভারতের ২৮টি রাজ্য ও ৮টি কেন্দ্রশাসিত অঞ্চলে ১৩টি ভাষায় স্থানীয় সংবাদ পরিবেশনকারী আধুনিক মাধ্যম। আমাদের সম্পাদকীয় ডেস্ক নির্ভরযোগ্য সূত্র ও স্থানীয় প্রতিবেদকদের কাছ থেকে সংবাদ সংগ্রহ করে ৬০ শব্দে সংক্ষেপে পরিবেশন করে।',
    missionHeading: 'আমাদের লক্ষ্য',
    missionBody: 'আপনার সময় মূল্যবান। জেলা, রাজ্য, জাতীয়, খেলাধুলা, বিনোদন ও ব্যবসার খবর কম সময়ে স্পষ্টভাবে পৌঁছে দেওয়াই আমাদের লক্ষ্য।',
    valuesHeading: 'আমাদের মূল্যবোধ',
    valuesBullets: ['সততা ও স্বচ্ছতা: প্রতিটি সংবাদে তথ্যের সঠিকতা।', 'দ্রুততা: ঘটনা ঘটার সাথে সাথেই নির্ভরযোগ্য আপডেট।', 'সংক্ষিপ্ততা: ৬০ শব্দে মূল সারাংশ।', 'জনস্বার্থ: প্রতিটি জেলা ও ব্লকের কণ্ঠস্বর।'],
    dmcaHeading: 'DMCA / বিষয়বস্তু অপসারণ নীতি',
    dmcaBody: 'আমরা কপিরাইট অধিকারকে সম্মান করি। কোনো প্রতিবেদন, ছবি বা ভিডিও নিয়ে আপত্তি থাকলে আমাদের জানান।',
    dmcaNote: 'অনুরোধ পাওয়ার ২৪ ঘণ্টার মধ্যে পর্যালোচনা করে ব্যবস্থা নেওয়া হয়।',
    closing: 'আলফা নিউজে আস্থা রাখার জন্য ধন্যবাদ।',
    privacyTitle: 'গোপনীয়তা নীতি',
    privacyIntro: 'আলফা নিউজ আপনার গোপনীয়তাকে সম্মান করে। আমরা কোন তথ্য সংগ্রহ করি এবং কীভাবে তা সুরক্ষিত রাখি তা এখানে ব্যাখ্যা করা হয়েছে।',
    infoCollectHeading: 'আমরা যে তথ্য সংগ্রহ করি',
    infoCollectBullets: ['অ্যাকাউন্ট তথ্য: লগইন করার সময় নাম, ইমেল ও প্রোফাইল ছবি।', 'অঞ্চল পছন্দ: নির্বাচিত রাজ্য, জেলা, ব্লক ও ভাষা।', 'প্রযুক্তিগত তথ্য: ডিভাইসের ধরন, OS ও নোটিফিকেশন টোকেন।'],
    infoUseHeading: 'তথ্যের ব্যবহার',
    infoUseBullets: ['আপনার রাজ্য ও জেলার তাজা স্থানীয় খবর দিতে।', 'আপনার অনুমতিতে গুরুত্বপূর্ণ ব্রেকিং নিউজ পাঠাতে।', 'পরিষেবার নিরাপত্তা ও মান উন্নত করতে।'],
    securityHeading: 'ডেটা নিরাপত্তা',
    securityBody: 'আপনার তথ্য সুরক্ষায় আমরা আধুনিক নিরাপত্তা ব্যবস্থা ব্যবহার করি। সেটিংস থেকে যেকোনো সময় অ্যাকাউন্ট মুছে ফেলতে পারেন।',
    termsTitle: 'পরিষেবার শর্তাবলী',
    termsIntro: 'আলফা নিউজে স্বাগতম। আমাদের ওয়েবসাইট বা অ্যাপ ব্যবহার করে আপনি এই শর্তাবলীতে সম্মত হচ্ছেন।',
    termsS1H: '১. পরিষেবার ব্যবহার',
    termsS1P: 'এই পরিষেবা বৈধ ব্যক্তিগত তথ্যের জন্য। প্ল্যাটফর্মের অপব্যবহার নিষিদ্ধ।',
    termsS2H: '২. প্রতিবেদক ও নাগরিক পোস্ট',
    termsS2P: 'সংবাদ বা বিজ্ঞাপন জমাদানকারীরা নিশ্চিত করেন যে তথ্য সত্য ও মৌলিক। সব পোস্ট সম্পাদকীয় যাচাইয়ের অধীন।',
    termsS3H: '৩. মেধাস্বত্ব ও পরিবর্তন',
    termsS3P: 'আলফা নিউজের ব্র্যান্ড ও ডিজাইন আমাদের অধিকারভুক্ত। প্রয়োজনে এই শর্তাবলী হালনাগাদ করা হতে পারে।',
    contentTitle: 'বিষয়বস্তু নীতি',
    contentIntro: 'আলফা নিউজের সব রাজ্য সংস্করণে নিরাপদ ও সম্মানজনক পরিবেশ বজায় রাখতে এই নিয়মাবলী প্রযোজ্য।',
    prohibitedHeading: 'নিষিদ্ধ বিষয়বস্তু',
    prohibitedBullets: ['বিদ্বেষমূলক বক্তব্য: ধর্ম, বর্ণ, অঞ্চল বা লিঙ্গভিত্তিক ঘৃণা।', 'ভুল তথ্য: ইচ্ছাকৃত গুজব বা বিকৃত ছবি।', 'হয়রানি ও হুমকি।', 'অশ্লীল বা চরম সহিংস দৃশ্য।'],
    reportHeading: 'অভিযোগ ও কপিরাইট',
    reportBody: 'আপত্তিকর কিছু দেখলে অ্যাপে "Report" চাপুন বা আমাদের ইমেল করুন।',
    reportNote: 'আমাদের সাব-এডিটররা প্রতিটি অভিযোগ দ্রুত খতিয়ে দেখেন।',
    disclaimerTitle: 'দাবিত্যাগ',
    disclaimerIntro: 'আলফা নিউজ একটি ডিজিটাল সংবাদ সংকলন ও স্থানীয় সাংবাদিকতা মাধ্যম। নির্ভরযোগ্য সূত্র ও প্রতিবেদকদের তথ্য সম্পাদকীয় ডেস্ক সংক্ষেপে প্রকাশ করে।',
    accHeading: 'সাধারণ তথ্য',
    accBody: 'সঠিক সংবাদ দিতে আমরা সচেষ্ট, তবে মূল সূত্রের ত্রুটির জন্য আলফা নিউজ দায়ী নয়।',
    takedownHeading: 'সংশোধন ও অপসারণ নীতি',
    takedownBody: 'কোনো সংবাদ বা ছবি সংশোধন বা অপসারণের জন্য নিউজ ডেস্কে যোগাযোগ করুন।',
    takedownNote: 'যেকোনো সংবাদে "Report" বাটনও ব্যবহার করতে পারেন।',
    relianceHeading: 'পাঠকের দায়বদ্ধতা',
    relianceBody: 'এই তথ্যের ওপর ভিত্তি করে নেওয়া সিদ্ধান্ত সম্পূর্ণভাবে পাঠকের নিজস্ব দায়িত্বে।',
    adTitle: 'বিজ্ঞাপন নীতি',
    adIntro: 'আলফা নিউজ বিনামূল্যে দিতে আমরা অ্যাপ ও ওয়েবসাইটে স্থানীয় ও পার্টনার বিজ্ঞাপন দেখাই।',
    adPurposeH: 'বিজ্ঞাপনের উদ্দেশ্য',
    adPurposeBullets: ['স্থানীয় প্রতিবেদক ও সম্পাদকীয় দলকে সহায়তা।', 'সার্ভার ও প্রযুক্তিগত রক্ষণাবেক্ষণ খরচ বহন।', 'স্থানীয় ব্যবসায়ীদের জেলার পাঠকদের কাছে পৌঁছানো।'],
    adTypesH: 'বিজ্ঞাপনের ধরন',
    adTypesBody: 'ব্যানার, নেটিভ কার্ড ও জেলা ক্লাসিফায়েড বিজ্ঞাপন দেখা যেতে পারে।',
    adChoiceH: 'ব্যবহারকারীর নিয়ন্ত্রণ',
    adChoiceBody: 'আপনার মোবাইল বা ব্রাউজারের গোপনীয়তা সেটিংস থেকে বিজ্ঞাপন পছন্দ নিয়ন্ত্রণ করতে পারেন।',
    dataTitle: 'ডেটা সংগ্রহ নীতি',
    dataIntro: 'সঠিক স্থানীয় খবর দিতে আলফা নিউজ কেবল প্রয়োজনীয় ন্যূনতম তথ্য সংগ্রহ করে।',
    dataProvidedH: '১. আপনার প্রদত্ত তথ্য',
    dataProvidedBullets: ['অ্যাকাউন্ট তথ্য: লগইনের সময় নাম, ইমেল ও ছবি।', 'আপনার পোস্ট: সংবাদ, ক্লাসিফায়েড ও মন্তব্য।'],
    dataAutoH: '২. প্রযুক্তিগত তথ্য',
    dataAutoBullets: ['অঞ্চল ও ভাষা: নির্বাচিত রাজ্য, জেলা, ব্লক ও ভাষা।', 'ব্যবহারের বিবরণ: অ্যাপের গতি ও মান উন্নয়নের জন্য।', 'ঐচ্ছিক লোকেশন: কেবল আপনার অনুমতিতে জেলা প্রস্তাব করার জন্য।'],
    dataWhyH: 'কেন ডেটা সংগ্রহ করি',
    dataWhyBullets: ['আপনার রাজ্য ও জেলার সঠিক খবর দেখাতে।', 'স্প্যাম ও প্রতারণা রোধ করতে।', 'সব ১৩টি ভাষায় সেরা পাঠ অভিজ্ঞতা দিতে।'],
  }),
  or: buildRegionalPolicyPack({
    langName: 'Odia',
    aboutTitle: 'ଆମ ବିଷୟରେ',
    aboutIntro:
      'ଆଲଫା ନ୍ୟୁଜ୍ (Alfa News) ଭାରତର ୨୮ଟି ରାଜ୍ୟ ଓ ୮ଟି କେନ୍ଦ୍ରଶାସିତ ଅଞ୍ଚଳରେ ୧୩ଟି ଭାଷାରେ ସ୍ଥାନୀୟ ଖବର ଦେଉଥିବା ଆଧୁନିକ ମଞ୍ଚ। ଆମ ସମ୍ପାଦକୀୟ ଡେସ୍କ ବିଶ୍ୱସ୍ତ ସୂତ୍ର ଓ ସ୍ଥାନୀୟ ସାମ୍ବାଦିକଙ୍କଠାରୁ ଖବର ସଂଗ୍ରହ କରି ୬୦ ଶବ୍ଦରେ ସଂକ୍ଷିପ୍ତ ଭାବେ ପ୍ରକାଶ କରେ।',
    missionHeading: 'ଆମର ଲକ୍ଷ୍ୟ',
    missionBody: 'ଆପଣଙ୍କ ସମୟ ମୂଲ୍ୟବାନ। ଜିଲ୍ଲା, ରାଜ୍ୟ, ଜାତୀୟ, କ୍ରୀଡ଼ା, ମନୋରଞ୍ଜନ ଓ ବ୍ୟବସାୟ ଖବର କମ୍ ସମୟରେ ସ୍ପଷ୍ଟ ଭାବେ ପହଞ୍ଚାଇବା ଆମ ଲକ୍ଷ୍ୟ।',
    valuesHeading: 'ଆମର ମୂଲ୍ୟବୋଧ',
    valuesBullets: ['ସତ୍ୟତା ଓ ସ୍ୱଚ୍ଛତା: ପ୍ରତ୍ୟେକ ଖବରରେ ତଥ୍ୟର ଶୁଦ୍ଧତା।', 'ଦ୍ରୁତତା: ଘଟଣା ଘଟିବା ମାତ୍ରେ ବିଶ୍ୱସ୍ତ ଅପଡେଟ୍।', 'ସଂକ୍ଷିପ୍ତତା: ୬୦ ଶବ୍ଦରେ ମୂଳ ସାରାଂଶ।', 'ଜନସ୍ୱାର୍ଥ: ପ୍ରତ୍ୟେକ ଜିଲ୍ଲା ଓ ତହସିଲର ସ୍ୱର।'],
    dmcaHeading: 'DMCA / ବିଷୟବସ୍ତୁ ହଟାଇବା ନୀତି',
    dmcaBody: 'ଆମେ କପିରାଇଟ୍ ଅଧିକାରକୁ ସମ୍ମାନ କରୁ। କୌଣସି ଖବର, ଛବି କିମ୍ବା ଭିଡିଓ ଉପରେ ଆପତ୍ତି ଥିଲେ ଆମକୁ ଜଣାନ୍ତୁ।',
    dmcaNote: 'ଅନୁରୋଧ ମିଳିବାର ୨୪ ଘଣ୍ଟା ମଧ୍ୟରେ ସମୀକ୍ଷା କରି ପଦକ୍ଷେପ ନିଆଯାଏ।',
    closing: 'ଆଲଫା ନ୍ୟୁଜ୍ ଉପରେ ବିଶ୍ୱାସ ରଖିଥିବାରୁ ଧନ୍ୟବାଦ।',
    privacyTitle: 'ଗୋପନୀୟତା ନୀତି',
    privacyIntro: 'ଆଲଫା ନ୍ୟୁଜ୍ ଆପଣଙ୍କ ଗୋପନୀୟତାକୁ ସମ୍ମାନ କରେ। ଆମେ କେଉଁ ତଥ୍ୟ ସଂଗ୍ରହ କରୁ ଏବଂ କିପରି ସୁରକ୍ଷିତ ରଖୁ তা ଏଠାରେ ବର୍ଣ୍ଣିତ।',
    infoCollectHeading: 'ଆମେ ସଂଗ୍ରହ କରୁଥିବା ତଥ୍ୟ',
    infoCollectBullets: ['ଆକାଉଣ୍ଟ ବିବରଣୀ: ଲଗଇନ୍ ସମୟରେ ନାମ, ଇମେଲ୍ ଓ ପ୍ରୋଫାଇଲ୍ ଫଟୋ।', 'ଆଞ୍ଚଳିକ ପସନ୍ଦ: ରାଜ୍ୟ, ଜିଲ୍ଲା, ତହସିଲ ଓ ଭାଷା।', 'ବୈଷୟିକ ତଥ୍ୟ: ଡିଭାଇସ୍ ମଡେଲ୍, OS ଓ ନୋଟିଫିକେସନ୍ ଟୋକେନ୍।'],
    infoUseHeading: 'ତଥ୍ୟର ବ୍ୟବହାର',
    infoUseBullets: ['ଆପଣଙ୍କ ରାଜ୍ୟ ଓ ଜିଲ୍ଲାର ତାଜା ଖବର ଦେବା ପାଇଁ।', 'ଆପଣଙ୍କ ଅନୁମତିରେ ଗୁରୁତ୍ୱପୂର୍ଣ୍ଣ ବ୍ରେକିଂ ନ୍ୟୁଜ୍ ପଠାଇବା ପାଇଁ।', 'ସେବାର ସୁରକ୍ଷା ଓ ଗୁଣବତ୍ତା ଉନ୍ନତ କରିବା ପାଇଁ।'],
    securityHeading: 'ଡାଟା ସୁରକ୍ଷା',
    securityBody: 'ଆପଣଙ୍କ ତଥ୍ୟ ସୁରକ୍ଷା ପାଇଁ ଆଧୁନିକ ବ୍ୟବସ୍ଥା ଗ୍ରହଣ କରାଯାଇଛି। ସେଟିଂସ୍‌ରେ ଯେକୌଣସି ସମୟରେ ଆକାଉଣ୍ଟ ଡିଲିଟ୍ କରିପାରିବେ।',
    termsTitle: 'ସେବା ସର୍ତ୍ତାବଳୀ',
    termsIntro: 'ଆଲଫା ନ୍ୟୁଜ୍‌କୁ ସ୍ୱାଗତ। ଆମ ୱେବସାଇଟ୍ କିମ୍ବା ଆପ୍ ବ୍ୟବହାର କରି ଆପଣ ଏହି ସର୍ତ୍ତାବଳୀରେ ସମ୍ମତ ହେଉଛନ୍ତି।',
    termsS1H: '୧. ସେବାର ବ୍ୟବହାର',
    termsS1P: 'ଏହି ସେବା ବୈଧ ବ୍ୟକ୍ତିଗତ ସୂଚନା ପାଇଁ। ପ୍ଲାଟଫର୍ମର ଅପବ୍ୟବହାର ନିଷିଦ୍ଧ।',
    termsS2H: '୨. ସାମ୍ବାଦିକ ଓ ନାଗରିକ ପୋଷ୍ଟ',
    termsS2P: 'ଖବର କିମ୍ବା ବିଜ୍ଞାପନ ପଠାଉଥିବା ବ୍ୟକ୍ତି ତଥ୍ୟ ସତ୍ୟ ଓ ମୌଳିକ ବୋଲି ନିଶ୍ଚିତ କରନ୍ତି। ସମସ୍ତ ପୋଷ୍ଟ ସମ୍ପାଦକୀୟ ଯାଞ୍ଚ ଅଧୀନ।',
    termsS3H: '୩. ବୌଦ୍ଧିକ ସମ୍ପତ୍ତି',
    termsS3P: 'ଆଲଫା ନ୍ୟୁଜ୍‌ର ବ୍ରାଣ୍ଡ ଓ ଡିଜାଇନ୍ ଆମ ଅଧିକାରଭୁକ୍ତ। ଆବଶ୍ୟକତା ଅନୁସାରେ ସର୍ତ୍ତାବଳୀ ଅପଡେଟ୍ ହୋଇପାରେ।',
    contentTitle: 'ବିଷୟବସ୍ତୁ ନୀତି',
    contentIntro: 'ଆଲଫା ନ୍ୟୁଜ୍‌ର ସମସ୍ତ ରାଜ୍ୟ ସଂସ୍କରଣରେ ସୁରକ୍ଷିତ ଓ ସମ୍ମାନଜନକ ପରିବେଶ ରଖିବା ପାଇଁ ଏହି ନିୟମ ଲାଗୁ।',
    prohibitedHeading: 'ନିଷିଦ୍ଧ ବିଷୟବସ୍ତୁ',
    prohibitedBullets: ['ଘୃଣା ଭାଷଣ: ଧର୍ମ, ଜାତି, ଅଞ୍ଚଳ କିମ୍ବା ଲିଙ୍ଗ ଆଧାରିତ ଘୃଣା।', 'ଭୁଲ୍ ସୂଚନା: ଗୁଜବ କିମ୍ବା ନକଲି ଛବି।', 'ହଇରାଣ ଓ ଧମକ।', 'ଅଶ୍ଳୀଳ କିମ୍ବା ହିଂସାତ୍ମକ ଦୃଶ୍ୟ।'],
    reportHeading: 'ଅଭିଯୋଗ ଓ କପିରାଇଟ୍',
    reportBody: 'ଆପତ୍ତିଜନକ ବିଷୟବସ୍ତୁ ଦେଖିଲେ ଆପ୍‌ରେ "Report" ଦବାନ୍ତୁ କିମ୍ବା ଇମେଲ୍ କରନ୍ତୁ।',
    reportNote: 'ଆମ ସବ୍-ଏଡିଟରମାନେ ପ୍ରତ୍ୟେକ ରିପୋର୍ଟ ଶୀଘ୍ର ଯାଞ୍ଚ କରନ୍ତି।',
    disclaimerTitle: 'ଅସ୍ୱୀକରଣ',
    disclaimerIntro: 'ଆଲଫା ନ୍ୟୁଜ୍ ଏକ ଡିଜିଟାଲ୍ ଖବର ସଂକଳନ ଓ ସ୍ଥାନୀୟ ସାମ୍ବାଦିକତା ମଞ୍ଚ। ବିଶ୍ୱସ୍ତ ସୂତ୍ର ଓ ସାମ୍ବାଦିକଙ୍କଠାରୁ ସମ୍ପାଦକୀୟ ଡେସ୍କ ଖବର ସଂକ୍ଷିପ୍ତ କରେ।',
    accHeading: 'ସାଧାରଣ ସୂଚନା',
    accBody: 'ସଠିକ୍ ଖବର ଦେବାକୁ ଆମେ ଚେଷ୍ଟା କରୁ, କିନ୍ତୁ ମୂଳ ସୂତ୍ରର ତ୍ରୁଟି ପାଇଁ ଆଲଫା ନ୍ୟୁଜ୍ ଦାୟୀ ନୁହେଁ।',
    takedownHeading: 'ସଂଶୋଧନ ଓ ହଟାଇବା ନୀତି',
    takedownBody: 'କୌଣସି ଖବର କିମ୍ବା ଛବି ସଂଶୋଧନ ପାଇଁ ଆମ ନ୍ୟୁଜ୍ ଡେସ୍କ ସହିତ ଯୋଗାଯୋଗ କରନ୍ତୁ।',
    takedownNote: 'ଯେକୌଣସି ଖବରରେ "Report" ବଟନ୍ ବ୍ୟବହାର କରିପାରିବେ।',
    relianceHeading: 'ପାଠକଙ୍କ ଦାୟିତ୍ୱ',
    relianceBody: 'ଏହି ସୂଚନା ଉପରେ ଆଧାରିତ ନିଷ୍ପତ୍ତି ସମ୍ପୂର୍ଣ୍ଣ ଭାବେ ପାଠକଙ୍କ ନିଜ ଦାୟିତ୍ୱ।',
    adTitle: 'ବିଜ୍ଞାପନ ନୀତି',
    adIntro: 'ଆଲଫା ନ୍ୟୁଜ୍ ମାଗଣାରେ ଦେବାକୁ ଆମେ ଆପ୍ ଓ ୱେବସାଇଟ୍‌ରେ ସ୍ଥାନୀୟ ଓ ପାର୍ଟନର ବିଜ୍ଞାପନ ଦେଖାଉ।',
    adPurposeH: 'ବିଜ୍ଞାପନର ଉଦ୍ଦେଶ୍ୟ',
    adPurposeBullets: ['ସ୍ଥାନୀୟ ସାମ୍ବାଦିକ ଓ ସମ୍ପାଦକୀୟ ଦଳକୁ ସହାୟତା।', 'ସର୍ଭର ଓ ବୈଷୟିକ ଖର୍ଚ୍ଚ ପାଇଁ।', 'ସ୍ଥାନୀୟ ବ୍ୟବସାୟକୁ ଜିଲ୍ଲାର ପାଠକଙ୍କ ପାଖରେ ପହଞ୍ଚାଇବା।'],
    adTypesH: 'ବିଜ୍ଞାପନର ପ୍ରକାର',
    adTypesBody: 'ବ୍ୟାନର୍, ନେଟିଭ୍ କାର୍ଡ ଓ ଜିଲ୍ଲା କ୍ଲାସିଫାଇଡ୍ ବିଜ୍ଞାପନ ଦେଖାଯାଇପାରେ।',
    adChoiceH: 'ବ୍ୟବହାରକାରୀଙ୍କ ପସନ୍ଦ',
    adChoiceBody: 'ଆପଣଙ୍କ ମୋବାଇଲ୍ କିମ୍ବା ବ୍ରାଉଜର୍ ଗୋପନୀୟତା ସେଟିଂସ୍‌ରେ ବିଜ୍ଞାପନ ନିୟନ୍ତ୍ରଣ କରିପାରିବେ।',
    dataTitle: 'ଡାଟା ସଂଗ୍ରହ ନୀତି',
    dataIntro: 'ସଠିକ୍ ସ୍ଥାନୀୟ ଖବର ଦେବାକୁ ଆଲଫା ନ୍ୟୁଜ୍ କେବଳ ଆବଶ୍ୟକ ତଥ୍ୟ ସଂଗ୍ରହ କରେ।',
    dataProvidedH: '୧. ଆପଣ ଦେଇଥିବା ତଥ୍ୟ',
    dataProvidedBullets: ['ଆକାଉଣ୍ଟ ତଥ୍ୟ: ଲଗଇନ୍ ସମୟରେ ନାମ, ଇମେଲ୍ ଓ ଫଟୋ।', 'ଆପଣଙ୍କ ପୋଷ୍ଟ: ଖବର, କ୍ଲାସିଫାଇଡ୍ ଓ ମତାମତ।'],
    dataAutoH: '୨. ବୈଷୟିକ ତଥ୍ୟ',
    dataAutoBullets: ['ଅଞ୍ଚଳ ଓ ଭାଷା: ବଛାଯାଇଥିବା ରାଜ୍ୟ, ଜିଲ୍ଲା, ତହସିଲ ଓ ଭାଷା।', 'ବ୍ୟବହାର ବିବରଣୀ: ଆପ୍ ଗତି ଓ ଗୁଣବତ୍ତା ବଢ଼ାଇବା ପାଇଁ।', 'ବୈକଳ୍ପିକ ଲୋକେସନ୍: କେବଳ ଅନୁମତିରେ ଜିଲ୍ଲା ସୂଚାଇବା ପାଇଁ।'],
    dataWhyH: 'ଡାଟା କାହିଁକି ସଂଗ୍ରହ କରୁ',
    dataWhyBullets: ['ଆପଣଙ୍କ ରାଜ୍ୟ ଓ ଜିଲ୍ଲାର ସଠିକ୍ ଖବର ଦେଖାଇବାକୁ।', 'ସ୍ପାମ୍ ଓ ଠକେଇ ରୋକିବାକୁ।', 'ସମସ୍ତ ୧୩ ଭାଷାରେ ଉତ୍ତମ ଅନୁଭବ ଦେବାକୁ।'],
  }),
  as: buildRegionalPolicyPack({
    langName: 'Assamese',
    aboutTitle: 'আমাৰ বিষয়ে',
    aboutIntro:
      'আলফা নিউজ (Alfa News) ভাৰতৰ ২৮খন ৰাজ্য আৰু ৮খন কেন্দ্ৰীয় শাসিত অঞ্চলত ১৩টা ভাষাত স্থানীয় বাতৰি পৰিৱেশন কৰা আধুনিক মঞ্চ। আমাৰ সম্পাদকীয় ডেস্কে নিৰ্ভৰযোগ্য সূত্ৰ আৰু স্থানীয় সাংবাদিকৰ পৰা বাতৰি সংগ্ৰহ কৰি ৬০ শব্দত চমুকৈ আগবঢ়ায়।',
    missionHeading: 'আমাৰ লক্ষ্য',
    missionBody: 'আপোনাৰ সময় মূল্যৱান। জিলা, ৰাজ্য, ৰাষ্ট্ৰীয়, ক্ৰীড়া, মনোৰঞ্জন আৰু বাণিজ্যিক বাতৰি কম সময়তে স্পষ্টকৈ জনোৱাই আমাৰ লক্ষ্য।',
    valuesHeading: 'আমাৰ মূল্যবোধ',
    valuesBullets: ['সততা আৰু স্বচ্ছতা: প্ৰতিটো বাতৰিত তথ্যৰ শুদ্ধতা।', 'দ্ৰুততা: ঘটনা ঘটাৰ লগে লগে নিৰ্ভৰযোগ্য আপডেট।', 'সংক্ষিপ্ততা: ৬০ শব্দত মূল সাৰাংশ।', 'জনস্বাৰ্থ: প্ৰতিখন জিলা আৰু চক্ৰৰ কণ্ঠস্বৰ।'],
    dmcaHeading: 'DMCA / বিষয়বস্তু আঁতৰোৱা নীতি',
    dmcaBody: 'আমি কপিৰাইট অধিকাৰক সন্মান কৰোঁ। কোনো বাতৰি, ছবি বা ভিডিঅ’ত আপত্তি থাকিলে আমাক জনাওক।',
    dmcaNote: 'অনুৰোধ পোৱাৰ ২৪ ঘণ্টাৰ ভিতৰত পৰ্যালোচনা কৰি ব্যৱস্থা লোৱা হয়।',
    closing: 'আলফা নিউজত আস্থা ৰখাৰ বাবে ধন্যবাদ।',
    privacyTitle: 'গোপনীয়তা নীতি',
    privacyIntro: 'আলফা নিউজে আপোনাৰ গোপনীয়তাক সন্মান কৰে। আমি কি তথ্য সংগ্ৰহ কৰোঁ আৰু কেনেকৈ সুৰক্ষিত ৰাখোঁ সেয়া ইয়াত উল্লেখ কৰা হৈছে।',
    infoCollectHeading: 'আমি সংগ্ৰহ কৰা তথ্য',
    infoCollectBullets: ['একাউণ্ট তথ্য: লগইনৰ সময়ত নাম, ইমেইল আৰু প্ৰ’ফাইল ছবি।', 'অঞ্চল পচন্দ: ৰাজ্য, জিলা, চক্ৰ আৰু ভাষা।', 'কাৰিকৰী তথ্য: ডিভাইচৰ ধৰণ, OS আৰু ন’টিফিকেশ্বন টোকেন।'],
    infoUseHeading: 'তথ্যৰ ব্যৱহাৰ',
    infoUseBullets: ['আপোনাৰ ৰাজ্য আৰু জিলাৰ সতেজ বাতৰি দিবলৈ।', 'আপোনাৰ অনুমতিত গুৰুত্বপূৰ্ণ ব্ৰেকিং নিউজ পঠিয়াবলৈ।', 'সেৱাৰ সুৰক্ষা আৰু মান উন্নত কৰিবলৈ।'],
    securityHeading: 'তথ্য সুৰক্ষা',
    securityBody: 'আপোনাৰ তথ্য সুৰক্ষাৰ বাবে আমি আধুনিক সুৰক্ষা ব্যৱস্থা লওঁ। ছেটিঙৰ পৰা যিকোনো সময়তে একাউণ্ট মচিব পাৰে।',
    termsTitle: 'সেৱাৰ চৰ্তাৱলী',
    termsIntro: 'আলফা নিউজলৈ স্বাগতম। আমাৰ ৱেবছাইট বা এপ ব্যৱহাৰ কৰি আপুনি এই চৰ্তাৱলীত সন্মতি প্ৰদান কৰে।',
    termsS1H: '১. সেৱাৰ ব্যৱহাৰ',
    termsS1P: 'এই সেৱা বৈধ ব্যক্তিগত তথ্যৰ বাবে। প্লেটফৰ্মৰ অপব্যৱহাৰ নিষিদ্ধ।',
    termsS2H: '২. সাংবাদিক আৰু নাগৰিক প’ষ্ট',
    termsS2P: 'বাতৰি বা বিজ্ঞাপন দাখিলকাৰীয়ে তথ্য সঁচা আৰু মৌলিক বুলি নিশ্চিত কৰে। সকলো প’ষ্ট সম্পাদকীয় পৰীক্ষাৰ অধীন।',
    termsS3H: '৩. বৌদ্ধিক সম্পত্তি',
    termsS3P: 'আলফা নিউজৰ ব্ৰেণ্ড আৰু ডিজাইন আমাৰ অধিকাৰভুক্ত। প্ৰয়োজন অনুসাৰে এই চৰ্তাৱলী আপডেট হ’ব পাৰে।',
    contentTitle: 'বিষয়বস্তু নীতি',
    contentIntro: 'আলফা নিউজৰ সকলো সংস্কৰণত সুৰক্ষিত আৰু সন্মানজনক পৰিৱেশ বজাই ৰাখিবলৈ এই নিয়মসমূহ প্ৰযোজ্য।',
    prohibitedHeading: 'নিষিদ্ধ বিষয়বস্তু',
    prohibitedBullets: ['বিদ্বেষমূলক ভাষণ: ধৰ্ম, জাতি, অঞ্চল বা লিংগভিত্তিক ঘৃণা।', 'ভুল তথ্য: উৰাবাতৰি বা ভুৱা ছবি।', 'হাৰাশাস্তি আৰু ভাবুকি।', 'অশ্লীল বা হিংসাত্মক দৃশ্য।'],
    reportHeading: 'অভিযোগ আৰু কপিৰাইট',
    reportBody: 'আপত্তিজনক বিষয়বস্তু দেখিলে এপত "Report" টিপক বা আমাক ইমেইল কৰক।',
    reportNote: 'আমাৰ চাব-এডিটৰসকলে প্ৰতিটো অভিযোগ তৎক্ষণাৎ পৰীক্ষা কৰে।',
    disclaimerTitle: 'অস্বীকাৰ',
    disclaimerIntro: 'আলফা নিউজ এটা ডিজিটেল বাতৰি সংকলন আৰু স্থানীয় সাংবাদিকতা মঞ্চ। নিৰ্ভৰযোগ্য সূত্ৰ আৰু সাংবাদিকৰ পৰা সম্পাদকীয় ডেস্কে বাতৰি চমুকৈ প্ৰকাশ কৰে।',
    accHeading: 'সাধাৰণ তথ্য',
    accBody: 'সঠিক বাতৰি দিবলৈ আমি চেষ্টা কৰোঁ, কিন্তু মূল সূত্ৰৰ ত্ৰুটিৰ বাবে আলফা নিউজ দায়ী নহয়।',
    takedownHeading: 'সংশোধন আৰু আঁতৰোৱা নীতি',
    takedownBody: 'কোনো বাতৰি বা ছবি সংশোধন বা আঁতৰাবলৈ আমাৰ নিউজ ডেস্কত যোগাযোগ কৰক।',
    takedownNote: 'যিকোনো বাতৰিত "Report" বুটাম ব্যৱহাৰ কৰিব পাৰে।',
    relianceHeading: 'পাঠকৰ দায়িত্ব',
    relianceBody: 'এই তথ্যৰ ওপৰত ভিত্তি কৰি লোৱা সিদ্ধান্ত পাঠকৰ নিজা দায়িত্ব।',
    adTitle: 'বিজ্ঞাপন নীতি',
    adIntro: 'আলফা নিউজ বিনামূলীয়াকৈ দিবলৈ আমি এপ আৰু ৱেবছাইটত স্থানীয় আৰু অংশীদাৰ বিজ্ঞাপন দেখুৱাওঁ।',
    adPurposeH: 'বিজ্ঞাপনৰ উদ্দেশ্য',
    adPurposeBullets: ['স্থানীয় সাংবাদিক আৰু সম্পাদকীয় দলক সহায়।', 'ছাৰ্ভাৰ আৰু কাৰিকৰী খৰচ বহন।', 'স্থানীয় ব্যৱসায়ীসকলক জিলাৰ পাঠকৰ ওচৰলৈ নিয়া।'],
    adTypesH: 'বিজ্ঞাপনৰ প্ৰকাৰ',
    adTypesBody: 'বেনাৰ, নেটিভ কাৰ্ড আৰু জিলা ক্লাছিফাইড বিজ্ঞাপন দেখা যাব পাৰে।',
    adChoiceH: 'ব্যৱহাৰকাৰীৰ নিয়ন্ত্ৰণ',
    adChoiceBody: 'আপোনাৰ ম’বাইল বা ব্ৰাউজাৰৰ গোপনীয়তা ছেটিঙৰ পৰা বিজ্ঞাপন পচন্দ নিয়ন্ত্ৰণ কৰিব পাৰে।',
    dataTitle: 'তথ্য সংগ্ৰহ নীতি',
    dataIntro: 'সঠিক স্থানীয় বাতৰি দিবলৈ আলফা নিউজে কেৱল প্ৰয়োজনীয় ন্যূনতম তথ্য সংগ্ৰহ কৰে।',
    dataProvidedH: '১. আপুনি দিয়া তথ্য',
    dataProvidedBullets: ['একাউণ্ট তথ্য: লগইনৰ সময়ত নাম, ইমেইল আৰু ফটো।', 'আপোনাৰ প’ষ্ট: বাতৰি, ক্লাছিফাইড আৰু মন্তব্য।'],
    dataAutoH: '২. কাৰিকৰী তথ্য',
    dataAutoBullets: ['অঞ্চল আৰু ভাষা: বাছনি কৰা ৰাজ্য, জিলা, চক্ৰ আৰু ভাষা।', 'ব্যৱহাৰৰ বিৱৰণ: এপৰ গতি আৰু মান উন্নত কৰিবলৈ।', 'বৈকল্পিক অৱস্থান: কেৱল অনুমতিত জিলা পৰামৰ্শ দিবলৈ।'],
    dataWhyH: 'আমি তথ্য কিয় সংগ্ৰহ কৰোঁ',
    dataWhyBullets: ['আপোনাৰ ৰাজ্য আৰু জিলাৰ সঠিক বাতৰি দেখুৱাবলৈ।', 'স্পেম আৰু প্ৰতাৰণা ৰোধ কৰিবলৈ।', 'সকলো ১৩টা ভাষাত উন্নত পঢ়া অভিজ্ঞতা দিবলৈ।'],
  }),
  ur: buildRegionalPolicyPack({
    langName: 'Urdu',
    aboutTitle: 'ہمارے بارے میں',
    aboutIntro:
      'الفا نیوز (Alfa News) بھارت کی تمام 28 ریاستوں اور 8 یونین ٹیریٹریز میں 13 زبانوں میں مقامی خبریں فراہم کرنے والا جدید پلیٹ فارم ہے۔ ہمارا ادارتی ڈیسک مستند ذرائع اور مقامی رپورٹرز سے خبریں جمع کر کے 60 الفاظ میں جامع خلاصہ پیش کرتا ہے۔',
    missionHeading: 'ہمارا مشن',
    missionBody: 'آپ کا وقت قیمتی ہے۔ ضلع، ریاست، قومی، کھیل، تفریح اور کاروبار کی خبریں کم وقت میں واضح انداز میں پہنچانا ہمارا مقصد ہے۔',
    valuesHeading: 'ہماری اقدار',
    valuesBullets: ['دیانتداری اور شفافیت: ہر خبر میں حقائق کی درستگی۔', 'تیزی: واقعہ پیش آتے ہی مستند اپ ڈیٹ۔', 'اختصار: غیر ضروری تفصیل کے بغیر 60 الفاظ میں خلاصہ۔', 'عوامی مفاد: ہر ضلع اور تحصیل کی آواز۔'],
    dmcaHeading: 'DMCA اور مواد ہٹانے کی پالیسی',
    dmcaBody: 'ہم کاپی رائٹ اور دانشورانہ حقوق کا احترام کرتے ہیں۔ کسی بھی خبر، تصویر یا ویڈیو پر اعتراض ہو تو ہمیں اطلاع دیں۔',
    dmcaNote: 'آپ کی درخواست کا 24 گھنٹوں کے اندر جائزہ لے کر مناسب کارروائی کی جاتی ہے۔',
    closing: 'الفا نیوز پر اعتماد کرنے کا شکریہ۔',
    privacyTitle: 'رازداری کی پالیسی',
    privacyIntro: 'الفا نیوز آپ کی رازداری کا احترام کرتا ہے۔ یہ پالیسی وضاحت کرتی ہے کہ ہم کون سی معلومات جمع کرتے ہیں اور ان کی حفاظت کیسے کرتے ہیں۔',
    infoCollectHeading: 'ہم کون سی معلومات جمع کرتے ہیں',
    infoCollectBullets: ['اکاؤنٹ کی تفصیلات: لاگ ان کے وقت نام، ای میل اور پروفائل تصویر۔', 'علاقائی ترجیحات: منتخب ریاست، ضلع، تحصیل اور زبان۔', 'تکنیکی معلومات: ڈیوائس کی قسم، آپریٹنگ سسٹم اور نوٹیفکیشن ٹوکن۔'],
    infoUseHeading: 'معلومات کا استعمال',
    infoUseBullets: ['آپ کی ریاست اور ضلع کی تازہ مقامی خبریں فراہم کرنے کے لیے۔', 'آپ کی اجازت سے اہم بریکنگ نیوز الرٹس بھیجنے کے لیے۔', 'سروس کی حفاظت اور معیار بہتر بنانے کے لیے۔'],
    securityHeading: 'ڈیٹا کی حفاظت',
    securityBody: 'ہم آپ کے ڈیٹا کے تحفظ کے لیے جدید تکنیکی اقدامات اپناتے ہیں۔ آپ پروفائل سیٹنگز میں کسی بھی وقت اپنا اکاؤنٹ حذف کر سکتے ہیں۔',
    termsTitle: 'سروس کی شرائط',
    termsIntro: 'الفا نیوز میں خوش آمدید۔ ہماری ویب سائٹ یا ایپ استعمال کر کے آپ ان شرائط سے اتفاق کرتے ہیں۔',
    termsS1H: '1. سروس کا استعمال',
    termsS1P: 'یہ سروس قانونی ذاتی معلومات کے لیے ہے۔ پلیٹ فارم کا غلط استعمال ممنوع ہے۔',
    termsS2H: '2. رپورٹر اور شہری پوسٹس',
    termsS2P: 'خبریں یا اشتہارات بھیجنے والے تصدیق کرتے ہیں کہ مواد سچا اور اصل ہے۔ تمام پوسٹس ادارتی جائزے کے تابع ہوتی ہیں۔',
    termsS3H: '3. دانشورانہ ملکیت',
    termsS3P: 'الفا نیوز کا برانڈ اور ڈیزائن ہمارے حقوق میں شامل ہے۔ ضرورت کے مطابق یہ شرائط اپ ڈیٹ کی جا سکتی ہیں۔',
    contentTitle: 'مواد کی پالیسی',
    contentIntro: 'الفا نیوز کے تمام ریاستی ایڈیشنز میں محفوظ اور باوقار ماحول برقرار رکھنے کے لیے یہ قواعد لاگو ہیں۔',
    prohibitedHeading: 'ممنوعہ مواد',
    prohibitedBullets: ['نفرت انگیز تقاریر: مذہب، ذات، علاقے یا جنس کی بنیاد پر نفرت۔', 'غلط معلومات: جان بوجھ کر پھیلائی گئی افواہیں یا جعلی تصاویر۔', 'ہراسانی اور دھمکیاں۔', 'فحش یا شدید پرتشدد مناظر۔'],
    reportHeading: 'شکایت اور کاپی رائٹ',
    reportBody: 'اگر کوئی قابلِ اعتراض مواد نظر آئے تو ایپ میں "Report" دبائیں یا ہمیں ای میل کریں۔',
    reportNote: 'ہمارے سب ایڈیٹرز ہر رپورٹ کا فوری جائزہ لیتے ہیں۔',
    disclaimerTitle: 'اعلانِ دستبرداری',
    disclaimerIntro: 'الفا نیوز ایک ڈیجیٹل نیوز ایگریگیٹر اور مقامی رپورٹنگ پلیٹ فارم ہے۔ خبریں مستند ذرائع اور مقامی رپورٹرز سے ادارتی ڈیسک کے ذریعے مختصر کی جاتی ہیں۔',
    accHeading: 'عمومی معلومات',
    accBody: 'ہم درست اور تازہ خبریں دینے کی کوشش کرتے ہیں، تاہم اصل ذرائع کی غلطیوں کے لیے الفا نیوز ذمہ دار نہیں ہے۔',
    takedownHeading: 'اصلاح اور ہٹانے کی پالیسی',
    takedownBody: 'کسی خبر یا تصویر کی اصلاح یا ہٹانے کے لیے ہمارے نیوز ڈیسک سے رابطہ کریں۔',
    takedownNote: 'آپ کسی بھی خبر پر "Report" بٹن استعمال کر سکتے ہیں۔',
    relianceHeading: 'قاری کی ذمہ داری',
    relianceBody: 'اس معلومات کی بنیاد پر کیا گیا کوئی بھی فیصلہ قاری کی اپنی ذمہ داری ہوگی۔',
    adTitle: 'اشتہاری پالیسی',
    adIntro: 'الفا نیوز کو مفت رکھنے کے لیے ہم ایپ اور ویب سائٹ پر مقامی اور پارٹنر اشتہارات دکھاتے ہیں۔',
    adPurposeH: 'اشتہارات کا مقصد',
    adPurposeBullets: ['مقامی رپورٹرز اور ادارتی ٹیم کی معاونت۔', 'سرور اور تکنیکی اخراجات کی تکمیل۔', 'مقامی کاروبار کو اپنے ضلع کے قارئین تک پہنچانا۔'],
    adTypesH: 'اشتہارات کی اقسام',
    adTypesBody: 'بینر، نیٹو کارڈز اور ضلعی کلاسیفائیڈ اشتہارات نظر آ سکتے ہیں۔',
    adChoiceH: 'صارف کا اختیار',
    adChoiceBody: 'آپ اپنے موبائل یا براؤزر کی رازداری کی سیٹنگز سے اشتہاری ترجیحات کنٹرول کر سکتے ہیں۔',
    dataTitle: 'ڈیٹا جمع کرنے کی پالیسی',
    dataIntro: 'درست مقامی خبریں فراہم کرنے کے لیے الفا نیوز صرف ضروری بنیادی معلومات جمع کرتا ہے۔',
    dataProvidedH: '1. آپ کی فراہم کردہ معلومات',
    dataProvidedBullets: ['اکاؤنٹ معلومات: لاگ ان کے وقت نام، ای میل اور تصویر۔', 'آپ کی پوسٹس: خبریں، کلاسیفائیڈ اور تبصرے۔'],
    dataAutoH: '2. تکنیکی معلومات',
    dataAutoBullets: ['علاقہ اور زبان: منتخب ریاست، ضلع، تحصیل اور زبان۔', 'استعمال کی تفصیلات: ایپ کی رفتار اور معیار بہتر بنانے کے لیے۔', 'اختیاری لوکیشن: صرف آپ کی اجازت سے ضلع تجویز کرنے کے لیے۔'],
    dataWhyH: 'ہم ڈیٹا کیوں جمع کرتے ہیں',
    dataWhyBullets: ['آپ کی ریاست اور ضلع کی درست خبریں دکھانے کے لیے۔', 'اسپام اور دھوکہ دہی روکنے کے لیے۔', 'تمام 13 زبانوں میں بہتر مطالعہ کا تجربہ فراہم کرنے کے لیے۔'],
  }),
};

export function resolvePolicyLang(lang?: string | null): LanguageCode {
  const candidate = (lang || (typeof window !== 'undefined' ? localStorage.getItem('app_language') : null) || 'en') as LanguageCode;
  return candidate in POLICY_DOCS ? candidate : 'en';
}
