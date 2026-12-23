import React, { useState, useEffect } from 'react';
import PortalHome from './components/portal/PortalHome';
import LoginScreen from './components/LoginScreen';
import AdminPanel from './components/AdminPanel';
import Classifieds from './components/Classifieds';
import ContactUsPage from './components/policy/ContactUsPage';
import ReporterProfileView from './components/ReporterProfileView';
import { User, UserRole, Language } from './types';
import { auth, db } from './services/firebase';
import * as _auth from 'firebase/auth';
import * as _firestore from 'firebase/firestore';
import { getGuestId } from './services/analyticsService';
import PrivacyPolicyPage from './components/policy/PrivacyPolicyPage';
import TermsOfServicePage from './components/policy/TermsOfServicePage';
import AboutUsPage from './components/policy/AboutUsPage';
import ContentPolicyPage from './components/policy/ContentPolicyPage';
import DisclaimerPage from './components/policy/DisclaimerPage';
import AdPolicyPage from './components/policy/AdPolicyPage';
import DataCollectionPolicyPage from './components/policy/DataCollectionPolicyPage';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useAppRoute, navigateTo } from './utils/router';
import { updatePageSeo } from './utils/seoManager';
import { useIsMobile } from './utils/useIsMobile';
import MobileAppView from './components/MobileAppView';
import RegionSetupModal from './components/RegionSetupModal';
import {
  ensureScriptFontLoaded,
  getBodyFontClass,
  getHeadlineFontClass,
  getStoredMandal,
  getStoredStateCode,
  isRegionSetupDone,
  isRtlLanguage,
  type LanguageCode,
  type StateCode,
} from './data/editions';
import { POLICY_CHROME, resolvePolicyLang, type StaticPolicyKey } from './data/policyTranslations';
import {
  listenForForegroundMessages,
  requestNotificationPermission,
  syncWebDistrictTopic,
} from './services/pushNotificationService';
import { preloadAdsterraAds } from './components/AdsterraNativeBanner';

const { onAuthStateChanged, signOut } = _auth as any;
const { doc, getDoc, setDoc, serverTimestamp, onSnapshot, collection, query, where, getDocs } = _firestore as any;

const App: React.FC = () => {
  const [showLogin, setShowLogin] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('app_language');
    if (saved) return saved as Language;
    return isRegionSetupDone() ? Language.TELUGU : Language.ENGLISH;
  });

  const [authChecked, setAuthChecked] = useState(false);
  const route = useAppRoute();
  const isMobile = useIsMobile();
  const isAdminOpen = showAdmin || route.type === 'admin';

  useEffect(() => {
    if (isAdminOpen && typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }, [isAdminOpen]);

  const isBotVisitor =
    typeof navigator !== 'undefined' &&
    /bot|google|crawler|spider|robot|crawling|slurp|headless|puppeteer|bytespider|petalbot|semrush|ahrefs/i.test(
      navigator.userAgent || ''
    );
  const shouldForceInitialSetup =
    !isBotVisitor &&
    !isRegionSetupDone() &&
    route.type !== 'policy' &&
    route.type !== 'admin' &&
    route.type !== 'news';

  const [showRegionSetup, setShowRegionSetup] = useState<boolean>(shouldForceInitialSetup);
  const [isMandatoryRegionSetup, setIsMandatoryRegionSetup] = useState<boolean>(shouldForceInitialSetup);
  const [editionVersion, setEditionVersion] = useState<number>(0);

  const openRegionSetupFromSettings = () => {
    setIsMandatoryRegionSetup(false);
    setShowRegionSetup(true);
  };

  const handleRegionSetupCompleted = (selection: {
    stateCode: StateCode;
    district: string;
    mandal: string;
    language: Language;
  }) => {
    setLanguage(selection.language);
    setShowRegionSetup(false);
    setIsMandatoryRegionSetup(false);
    setEditionVersion((v) => v + 1);
    syncWebDistrictTopic(selection.district);

    if (currentUser && currentUser.id && currentUser.id !== 'guest-user') {
      const isStaff =
        [UserRole.ADMIN, UserRole.REPORTER, UserRole.STAFF_REPORTER, UserRole.REGIONAL_INCHARGE].includes(
          currentUser.role
        ) ||
        ['EDITOR', 'NEWS_DESK'].includes(String(currentUser.role || '').toUpperCase());
      if (!isStaff) {
        const userRef = doc(db, 'users', currentUser.id);
        void setDoc(
          userRef,
          {
            state: selection.stateCode,
            stateCode: selection.stateCode,
            district: selection.district,
            mandal: selection.mandal,
            language: selection.language,
          },
          { merge: true }
        ).catch(() => {});
      }
    }
  };

  const guestUser: User = {
    id: 'guest-user',
    name: 'Guest',
    role: UserRole.GUEST,
    photoUrl: '',
    email: '',
    phone: '',
  };

  useEffect(() => {
    if (isRegionSetupDone()) {
      localStorage.setItem('app_language', language);
    }
    if (typeof document !== 'undefined') {
      const code = String(language || 'en').toLowerCase();
      const normalized = code === 'english' ? 'en' : code === 'telugu' ? 'te' : code;
      document.documentElement.lang = normalized;
      document.documentElement.dir = isRtlLanguage(normalized) ? 'rtl' : 'ltr';
      ensureScriptFontLoaded(normalized);
    }
  }, [language]);

  useEffect(() => {
    getGuestId();
    const unsubForeground = listenForForegroundMessages();

    // Already-granted browsers: silently re-sync token & topics (all_users, breaking_news, district) without prompting
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      const savedDistrict =
        localStorage.getItem('user_local_district') ||
        localStorage.getItem('alfa_selected_district') ||
        localStorage.getItem('selectedDistrict') ||
        '';
      void requestNotificationPermission({ userId: null, district: savedDistrict || null }).catch(() => {});
    }

    return () => {
      unsubForeground();
    };
  }, []);

  useEffect(() => {
    // ⚡ Fast timeout guarantee: never block news website loading
    const timeout = setTimeout(() => {
      setAuthChecked(true);
    }, 1000);

    let userUnsub: any = null;
    const authUnsub = onAuthStateChanged(auth, async (firebaseUser: any) => {
      setAuthChecked(true);
      clearTimeout(timeout);

      if (userUnsub) {
        userUnsub();
        userUnsub = null;
      }

      if (firebaseUser) {
        const userRef = doc(db, 'users', firebaseUser.uid);
        try {
          const userSnap = await getDoc(userRef);

          if (!userSnap.exists()) {
            let legacyData: any = null;
            try {
              if (firebaseUser.email) {
                const qEmail = query(collection(db, 'users'), where('email', '==', firebaseUser.email));
                const snap = await getDocs(qEmail);
                if (!snap.empty) {
                  legacyData = snap.docs[0].data();
                }
              }
              if (!legacyData && firebaseUser.phoneNumber) {
                const clean10 = firebaseUser.phoneNumber.replace(/[^0-9]/g, '').slice(-10);
                const qPhone1 = query(collection(db, 'users'), where('phone', '==', firebaseUser.phoneNumber));
                let snapPhone = await getDocs(qPhone1);
                if (!snapPhone.empty) {
                  legacyData = snapPhone.docs[0].data();
                } else if (clean10) {
                  const qPhone2 = query(collection(db, 'users'), where('phone', '==', clean10));
                  snapPhone = await getDocs(qPhone2);
                  if (!snapPhone.empty) {
                    legacyData = snapPhone.docs[0].data();
                  } else {
                    const qPhone3 = query(collection(db, 'users'), where('phoneNumber', '==', clean10));
                    snapPhone = await getDocs(qPhone3);
                    if (!snapPhone.empty) {
                      legacyData = snapPhone.docs[0].data();
                    }
                  }
                }
                if (!legacyData && clean10) {
                  try {
                    const qApp = query(collection(db, 'reporter_applications'), where('phone', '==', clean10));
                    const snapApp = await getDocs(qApp);
                    if (!snapApp.empty) {
                      const appData = snapApp.docs[0].data();
                      legacyData = {
                        name: appData.fullName || appData.name || firebaseUser.displayName || 'Reporter',
                        role: UserRole.REPORTER,
                        district: appData.district || '',
                        assignedMandal: appData.assignedMandal || appData.mandal || '',
                        mandal: appData.assignedMandal || appData.mandal || ''
                      };
                    }
                  } catch {}
                }
              }
            } catch (e) {
              console.warn('Failed to query legacy user profile:', e);
            }

            const isAdminAuth = firebaseUser.email?.toLowerCase() === 'alfanews0861@gmail.com' ||
              Boolean(firebaseUser.phoneNumber?.includes('9173811009')) ||
              legacyData?.role === UserRole.ADMIN;
            const isPermanentReporterAuth = firebaseUser.email?.toLowerCase() === 'alfanewsservice@gmail.com' ||
              legacyData?.email?.toLowerCase() === 'alfanewsservice@gmail.com';
            const hasReporterAttrs = Boolean(legacyData?.assignedMandal || legacyData?.previouslyDowngraded || isPermanentReporterAuth);
            const initialRole = isAdminAuth ? UserRole.ADMIN : (isPermanentReporterAuth ? UserRole.REPORTER : (legacyData?.role || UserRole.SUBSCRIBER));

            const newUser: any = {
              id: firebaseUser.uid,
              name: legacyData?.name || firebaseUser.displayName || (isAdminAuth ? 'శ్రీకాంత్ రెడ్డి' : (isPermanentReporterAuth ? 'Alfa News Service' : 'New User')),
              email: firebaseUser.email || legacyData?.email || '',
              photoUrl: firebaseUser.photoURL || legacyData?.photoUrl || '',
              role: initialRole,
              ...(isPermanentReporterAuth ? { assignedMandal: 'నెల్లూరు అర్బన్', mandal: 'నెల్లూరు అర్బన్', district: 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు', isProtectedSenior: true } : {}),
              ...(legacyData || {})
            };
            if (isAdminAuth) {
              newUser.role = UserRole.ADMIN;
            } else if (hasReporterAttrs || isPermanentReporterAuth) {
              newUser.role = UserRole.REPORTER;
              newUser.previouslyDowngraded = false;
            }
            await setDoc(userRef, { ...newUser, createdAt: legacyData?.createdAt || serverTimestamp(), lastLogin: serverTimestamp() }, { merge: true });
          }

          userUnsub = onSnapshot(userRef, (docSnap: any) => {
            if (docSnap.exists()) {
              const userData = docSnap.data();
              const isAdmin = firebaseUser.email?.toLowerCase() === 'alfanews0861@gmail.com' ||
                Boolean(firebaseUser.phoneNumber?.includes('9173811009')) ||
                userData.role === UserRole.ADMIN;
              const isPermanentReporter = firebaseUser.email?.toLowerCase() === 'alfanewsservice@gmail.com' ||
                userData.email?.toLowerCase() === 'alfanewsservice@gmail.com';
              const hasReporterAttrs = Boolean(userData.assignedMandal || (userData.previouslyDowngraded && userData.downgradedReason === 'INACTIVITY') || isPermanentReporter);
              const effectiveRole = isAdmin ? UserRole.ADMIN : (isPermanentReporter ? UserRole.REPORTER : ((userData.role === UserRole.SUBSCRIBER && hasReporterAttrs) ? UserRole.REPORTER : userData.role));
              const effectiveDistrict = isPermanentReporter ? 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు' : (userData.district || '');
              const effectiveMandal = isPermanentReporter ? 'నెల్లూరు అర్బన్' : (userData.assignedMandal || userData.mandal || '');
              setCurrentUser({ id: docSnap.id, ...userData, role: effectiveRole, district: effectiveDistrict, assignedMandal: effectiveMandal, mandal: effectiveMandal } as User);
            }
          }, (snapErr: any) => {
            console.warn('User profile listener warning:', snapErr?.message || snapErr);
          });
        } catch (authSyncErr: any) {
          console.warn('User profile sync warning:', authSyncErr?.message || authSyncErr);
        }
        setShowLogin(false);
      } else {
        setCurrentUser(null);
      }
      setAuthChecked(true);
    });
    return () => {
      authUnsub();
      if (userUnsub) userUnsub();
    };
  }, []);

  // Preload web ads in background after initial news paint (non-blocking)
  useEffect(() => {
    if (isBotVisitor || route.type === 'admin' || route.type === 'policy') return;
    const ric = (window as any).requestIdleCallback as
      | ((cb: () => void, opts?: { timeout: number }) => number)
      | undefined;
    const cancelRic = (window as any).cancelIdleCallback as ((id: number) => void) | undefined;

    if (typeof ric === 'function') {
      const id = ric(() => preloadAdsterraAds(), { timeout: 1200 });
      return () => {
        if (typeof cancelRic === 'function') cancelRic(id);
      };
    }
    const timer = window.setTimeout(() => preloadAdsterraAds(), 700);
    return () => window.clearTimeout(timer);
  }, [isBotVisitor, route.type]);

  const activePolicyLang = resolvePolicyLang(language);
  const chrome = POLICY_CHROME[activePolicyLang];
  const activeHeadlineFont = getHeadlineFontClass(activePolicyLang);
  const activeBodyFont = getBodyFontClass(activePolicyLang);
  const activeIsRtl = isRtlLanguage(activePolicyLang);

  // Policy Pages Router
  if (route.type === 'policy') {
    const policyPages: Record<
      string,
      { component: React.FC<{ language?: Language | LanguageCode }>; key: StaticPolicyKey | 'contact' }
    > = {
      'privacy-policy': { component: PrivacyPolicyPage, key: 'privacy' },
      terms: { component: TermsOfServicePage, key: 'terms' },
      about: { component: AboutUsPage, key: 'about' },
      contact: { component: ContactUsPage, key: 'contact' },
      'content-policy': { component: ContentPolicyPage, key: 'content' },
      disclaimer: { component: DisclaimerPage, key: 'disclaimer' },
      'ad-policy': { component: AdPolicyPage, key: 'ad' },
      'data-collection': { component: DataCollectionPolicyPage, key: 'data' },
    };

    const policyInfo = policyPages[route.policy];
    if (policyInfo) {
      const PolicyComponent = policyInfo.component;
      const localizedTitle = chrome.titles[policyInfo.key];
      updatePageSeo({
        title: `${localizedTitle} - Alfa News`,
        description: `Alfa News - ${localizedTitle}`,
        url: `https://alfanews.app/${route.policy}`,
        type: 'website',
      });

      return (
        <div
          dir={activeIsRtl ? 'rtl' : 'ltr'}
          className={`min-h-screen bg-slate-50 flex flex-col animate-fade-in ${activeBodyFont}`}
        >
          <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 bg-white border-b border-slate-200 shadow-sm sticky top-0 z-30">
            <button
              onClick={() => {
                if (window.history.length > 1) {
                  window.history.back();
                } else {
                  navigateTo('/');
                }
              }}
              className={`flex items-center gap-1.5 min-h-[40px] text-slate-700 hover:text-red-600 ${activeHeadlineFont} text-sm transition-colors whitespace-nowrap shrink-0`}
            >
              <ArrowLeft className="w-5 h-5" />
              <span>{chrome.backToPortal}</span>
            </button>
            <span className={`${activeHeadlineFont} text-base sm:text-lg text-slate-900 truncate px-2`}>
              {localizedTitle}
            </span>
            <div className="w-12 sm:w-20 shrink-0" />
          </div>
          <div className="max-w-4xl mx-auto w-full px-3 sm:px-6 my-5 sm:my-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200">
              <PolicyComponent language={language} />
            </div>
          </div>
        </div>
      );
    }
  }

  // Only block with a loader if the user is explicitly navigating to the Admin Panel
  if (route.type === 'admin' && !authChecked) {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center bg-slate-900 text-white ${activeBodyFont}`}>
        <Loader2 className="w-10 h-10 text-red-500 animate-spin mb-4" />
        <p className={`text-xl ${activeHeadlineFont}`}>{chrome.loadingAdmin}</p>
      </div>
    );
  }

  return (
    <>
      <div className={isAdminOpen ? 'hidden' : 'contents'}>
      {route.type === 'reporter' ? (
        /* 1. REPORTER PROFILE VIEW */
        <div
          dir={activeIsRtl ? 'rtl' : 'ltr'}
          className={`min-h-screen bg-slate-50 flex flex-col ${activeBodyFont}`}
        >
          <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 bg-white border-b border-slate-200 shadow-sm sticky top-0 z-30">
            <button
              onClick={() => {
                if (window.history.length > 1) {
                  window.history.back();
                } else {
                  navigateTo('/');
                }
              }}
              className={`flex items-center gap-1.5 min-h-[40px] text-slate-700 hover:text-red-600 ${activeHeadlineFont} text-sm transition-colors whitespace-nowrap shrink-0`}
            >
              <ArrowLeft className="w-5 h-5" />
              <span>{chrome.back}</span>
            </button>
            <span className={`${activeHeadlineFont} text-base sm:text-lg text-slate-900 truncate px-2`}>
              {chrome.reporterProfile}
            </span>
            <div className="w-12 sm:w-20 shrink-0" />
          </div>
          <div className="max-w-4xl mx-auto w-full p-4 flex-1">
            <ReporterProfileView
              reporterId={route.reporterId}
              currentUser={currentUser}
              onBack={() => {
                if (window.history.length > 1) {
                  window.history.back();
                } else {
                  navigateTo('/');
                }
              }}
              onPostClick={(postId) => {
                navigateTo(`/news/${postId}`);
              }}
            />
          </div>
        </div>
      ) : isMobile ? (
        /* 2. MOBILE WEB APP (Android App Layout) */
        <MobileAppView
          currentUser={currentUser}
          language={language}
          setLanguage={setLanguage}
          editionVersion={editionVersion}
          onOpenRegionSetup={openRegionSetupFromSettings}
          onLoginClick={() => setShowLogin(true)}
          onAdminClick={() => {
            setShowAdmin(true);
            navigateTo('/admin');
          }}
          initialPostId={route.type === 'news' ? route.id : null}
          initialTab={route.type === 'classifieds' ? 'classifieds' : 'home'}
          onOpenPolicyPage={(policyRoute) => {
            navigateTo(`/${policyRoute}`);
          }}
        />
      ) : (
        /* 3. MAIN FULL NEWS WEBSITE PORTAL (Desktop) */
        <PortalHome
          currentUser={currentUser}
          language={language}
          editionVersion={editionVersion}
          onOpenRegionSetup={openRegionSetupFromSettings}
          onLoginClick={() => setShowLogin(true)}
          onAdminClick={() => {
            setShowAdmin(true);
            navigateTo('/admin');
          }}
          onOpenClassifieds={() => navigateTo('/classifieds')}
          onOpenPolicyPage={(policyRoute) => {
            navigateTo(`/${policyRoute}`);
          }}
          initialPostId={route.type === 'news' ? route.id : null}
        />
      )}
      </div>

      {/* ADMIN / REPORTER PANEL: 100% FULL WINDOW WITH SINGLE BROWSER SCROLL */}
      {isAdminOpen && (
        <div className="w-full min-h-screen bg-white flex flex-col font-mallanna animate-fade-in text-gray-900">
          <AdminPanel
            user={currentUser || guestUser}
            onClose={() => {
              setShowAdmin(false);
              if (route.type === 'admin') {
                navigateTo('/');
              }
            }}
            language={language}
            setLanguage={setLanguage}
            onOpenRegionSetup={openRegionSetupFromSettings}
            onLogout={() => {
              signOut(auth);
              setShowAdmin(false);
              navigateTo('/');
            }}
            onLoginRequest={() => {
              setShowAdmin(false);
              setShowLogin(true);
            }}
          />
        </div>
      )}

      {/* REGION & LANGUAGE ONBOARDING / SETTINGS SETUP MODAL */}
      {showRegionSetup && (
        <RegionSetupModal
          isMandatory={isMandatoryRegionSetup}
          initialState={
            (currentUser as any)?.stateCode ||
            (currentUser as any)?.state ||
            getStoredStateCode()
          }
          initialDistrict={
            currentUser?.district ||
            (typeof localStorage !== 'undefined' ? localStorage.getItem('user_local_district') : null)
          }
          initialMandal={currentUser?.assignedMandal || (currentUser as any)?.mandal || getStoredMandal()}
          initialLanguage={language}
          onCompleted={handleRegionSetupCompleted}
          onClose={() => {
            if (!isMandatoryRegionSetup) setShowRegionSetup(false);
          }}
        />
      )}

      {/* LOGIN MODAL */}
      {showLogin && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in text-gray-900">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden relative">
            <button
              onClick={() => setShowLogin(false)}
              className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600"
            >
              ✕
            </button>
            <LoginScreen
              onLoginSuccess={() => setShowLogin(false)}
              onClose={() => setShowLogin(false)}
            />
          </div>
        </div>
      )}
    </>
  );
};

export default App;
