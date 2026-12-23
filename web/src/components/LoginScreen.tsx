import React, { useState, useEffect, useRef } from 'react';
import { auth, googleProvider } from '../services/firebase';
import * as _auth from 'firebase/auth';
import {
  ensureScriptFontLoaded,
  getBodyFontClass,
  getHeadlineFontClass,
  isRtlLanguage,
  type LanguageCode,
} from '../data/editions';
import { getFormUi } from '../data/uiFormTranslations';

const {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signInWithPopup,
} = _auth as any;

interface LoginScreenProps {
  onLoginSuccess: () => void;
  onClose: () => void;
}

const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess, onClose }) => {
  const uiLang = ((typeof localStorage !== 'undefined' && localStorage.getItem('app_language')) || 'en') as LanguageCode;
  const copy = getFormUi(uiLang).login;
  const headlineFont = getHeadlineFontClass(uiLang);
  const bodyFont = getBodyFontClass(uiLang);
  const isRtl = isRtlLanguage(uiLang);

  const [activeTab, setActiveTab] = useState<'phone' | 'email'>('phone');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [confirmationResult, setConfirmationResult] = useState<any | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recaptchaContainerRef = useRef<HTMLDivElement>(null);
  const verifierRef = useRef<any | null>(null);

  useEffect(() => {
    ensureScriptFontLoaded(uiLang);
  }, [uiLang]);

  useEffect(() => {
    if (activeTab === 'phone' && !verifierRef.current && recaptchaContainerRef.current) {
      try {
        const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
          size: 'invisible',
          callback: () => {
            console.log('Recaptcha verified');
          },
        });
        verifierRef.current = verifier;
      } catch (e) {
        console.error('Recaptcha Init Error:', e);
      }
    }
    return () => {
      if (verifierRef.current) {
        try {
          verifierRef.current.clear();
        } catch (_e) {}
        verifierRef.current = null;
      }
    };
  }, [activeTab]);

  const handleSendOtp = async () => {
    setErrorMsg(null);
    if (!phoneNumber || phoneNumber.length < 10) {
      setErrorMsg(copy.invalidPhone);
      return;
    }
    setIsLoading(true);
    try {
      if (!verifierRef.current) {
        verifierRef.current = new RecaptchaVerifier(auth, recaptchaContainerRef.current, { size: 'invisible' });
      }
      const formattedNumber = phoneNumber.startsWith('+') ? phoneNumber : `+91${phoneNumber}`;
      const confirmation = await signInWithPhoneNumber(auth, formattedNumber, verifierRef.current);
      setConfirmationResult(confirmation);
      setIsOtpSent(true);
    } catch (error: any) {
      console.error('Error sending OTP:', error);
      setErrorMsg(error?.message || copy.invalidPhone);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setErrorMsg(null);
    if (!otp || !confirmationResult) {
      setErrorMsg(copy.enterOtp);
      return;
    }
    setIsLoading(true);
    try {
      await confirmationResult.confirm(otp);
      onLoginSuccess();
    } catch (_error: any) {
      setErrorMsg(copy.invalidOtp);
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsLoading(true);
    try {
      if (isSignUp) {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(userCredential.user, { displayName: name });
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
      onLoginSuccess();
    } catch (error: any) {
      setErrorMsg(error.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onLoginSuccess();
    } catch (error: any) {
      console.error('Google Login Error:', error);
      if (error.code === 'auth/popup-closed-by-user') {
        setErrorMsg(copy.popupClosed);
      } else if (error.code === 'auth/unauthorized-domain') {
        setErrorMsg(copy.unauthorizedDomain);
      } else {
        setErrorMsg(error?.message || 'Google Sign-In failed.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLoginRedirect = async () => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const { signInWithRedirect } = _auth as any;
      await signInWithRedirect(auth, googleProvider);
    } catch (error: any) {
      setErrorMsg(error?.message || 'Redirect Sign-In failed.');
      setIsLoading(false);
    }
  };

  const inputClass =
    'w-full bg-white border-2 border-gray-200 rounded-2xl px-5 py-3.5 text-lg text-gray-900 focus:outline-none focus:border-red-500 transition-all placeholder:text-gray-400 shadow-sm';

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className={`fixed inset-0 bg-white z-[80] flex flex-col animate-fade-in ${bodyFont}`}>
      <div ref={recaptchaContainerRef} />

      {/* Custom Header */}
      <div className="flex justify-between items-center p-4 border-b border-gray-100">
        <div className="inline-flex items-baseline whitespace-nowrap lowercase" dir="ltr">
          <span className="brand-logo-alfa text-2xl text-blue-600 tracking-tight">alfa</span>
          <span className="brand-logo-news text-2xl text-red-600 tracking-tight">news</span>
        </div>
        <button
          onClick={onClose}
          className="text-gray-500 p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-gray-50 hover:bg-gray-100 active:scale-95 transition-all"
          aria-label="Close"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center px-6 pt-8 overflow-y-auto">
        <h2 className={`text-3xl ${headlineFont} text-gray-900 mb-1.5`}>{copy.welcome}</h2>
        <p className="text-gray-500 text-base sm:text-lg mb-7">{copy.subtitle}</p>

        <div className="flex w-full max-w-sm mb-7 bg-gray-100 p-1.5 rounded-2xl border border-gray-200">
          <button
            onClick={() => {
              setActiveTab('phone');
              setErrorMsg(null);
            }}
            className={`flex-1 py-2.5 min-h-[44px] rounded-xl text-base font-semibold transition-all ${
              activeTab === 'phone' ? 'bg-white text-red-600 shadow-sm' : 'text-gray-500'
            }`}
          >
            {copy.phoneTab}
          </button>
          <button
            onClick={() => {
              setActiveTab('email');
              setErrorMsg(null);
            }}
            className={`flex-1 py-2.5 min-h-[44px] rounded-xl text-base font-semibold transition-all ${
              activeTab === 'email' ? 'bg-white text-red-600 shadow-sm' : 'text-gray-500'
            }`}
          >
            {copy.emailTab}
          </button>
        </div>

        {errorMsg && (
          <div className="w-full max-w-sm mb-5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm text-center">
            {errorMsg}
          </div>
        )}

        <div className="w-full max-w-sm space-y-4">
          {activeTab === 'phone' ? (
            !isOtpSent ? (
              <>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-500 ms-1">{copy.phoneTab}</label>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="9876543210"
                    className={inputClass}
                  />
                </div>
                <button
                  onClick={handleSendOtp}
                  disabled={isLoading}
                  className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold text-lg py-4 min-h-[52px] rounded-2xl shadow-md active:scale-[0.99] transition-all"
                >
                  {isLoading ? copy.sending : copy.sendOtp}
                </button>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-500 ms-1">OTP</label>
                  <input
                    type="text"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="XXXXXX"
                    maxLength={6}
                    className={`${inputClass} text-center tracking-[0.4em]`}
                  />
                </div>
                <button
                  onClick={handleVerifyOtp}
                  disabled={isLoading}
                  className="w-full bg-green-600 hover:bg-green-700 text-white font-semibold text-lg py-4 min-h-[52px] rounded-2xl shadow-md active:scale-[0.99] transition-all"
                >
                  {copy.verifyLogin}
                </button>
                <button
                  onClick={() => setIsOtpSent(false)}
                  className="w-full text-gray-500 font-medium text-base py-2"
                >
                  {copy.changeNumber}
                </button>
              </>
            )
          ) : (
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              {isSignUp && (
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={copy.namePlaceholder}
                  className={inputClass}
                  required
                />
              )}
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={copy.emailPlaceholder}
                className={inputClass}
                required
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={copy.passwordPlaceholder}
                className={inputClass}
                required
              />
              <button
                type="submit"
                disabled={isLoading}
                className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold text-lg py-4 min-h-[52px] rounded-2xl shadow-md active:scale-[0.99] transition-all"
              >
                {isLoading ? copy.loading : isSignUp ? copy.createAccount : copy.signIn}
              </button>
              <button
                type="button"
                onClick={() => setIsSignUp(!isSignUp)}
                className="w-full text-gray-600 text-sm sm:text-base font-medium text-center underline decoration-gray-300 py-1"
              >
                {isSignUp ? copy.switchToSignIn : copy.switchToSignUp}
              </button>
            </form>
          )}

          <div className="relative py-3">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-3 bg-white text-gray-400 font-semibold">{copy.orDivider}</span>
            </div>
          </div>

          <button
            onClick={handleGoogleLogin}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-3 bg-white border-2 border-gray-200 hover:border-gray-300 text-gray-700 font-semibold text-base py-3.5 min-h-[50px] rounded-2xl shadow-sm active:scale-[0.99] transition-all"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            {copy.continueWithGoogle}
          </button>

          <button
            onClick={handleGoogleLoginRedirect}
            disabled={isLoading}
            className="w-full text-blue-600 font-medium text-sm py-2 underline"
          >
            {copy.redirectLoginHint}
          </button>
        </div>
      </div>

      <div className="p-6 text-center text-gray-400 text-xs">{copy.secureLoginFooter}</div>
    </div>
  );
};

export default LoginScreen;
