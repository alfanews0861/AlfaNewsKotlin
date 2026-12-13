import React, { useState, useEffect } from 'react';
import { db, storage, app } from '../services/firebase';
import * as _firestore from 'firebase/firestore';
import * as _storage from 'firebase/storage';
import * as _functions from 'firebase/functions';
import { User, UserRole } from '../types';
import {
  ALL_STATE_CODES,
  EDITIONS,
  StateCode,
  ensureScriptFontLoaded,
  getBodyFontClass,
  getCollectionForEdition,
  getDistrictDisplayName,
  getHeadlineFontClass,
  getStoredMandal,
  getStoredStateCode,
  getSubDistrictLabelForLang,
  isRtlLanguage,
  resolveStateCode,
  getMandalsForDistrict,
  type LanguageCode,
} from '../data/editions';
import { getFormUi } from '../data/uiFormTranslations';
import { MANDAL_DATA } from '../data/mandalData';

const { collection, addDoc, serverTimestamp } = _firestore as any;
const { ref, uploadBytes, getDownloadURL } = _storage as any;
const { getFunctions, httpsCallable } = _functions as any;

interface CitizenPostPageProps {
  user: User;
  onClose: () => void;
}

const CitizenPostPage: React.FC<CitizenPostPageProps> = ({ user, onClose }) => {
  const isStateLocked = user?.role !== UserRole.ADMIN;
  const initialState: StateCode = isStateLocked
    ? getStoredStateCode()
    : resolveStateCode((user as any)?.stateCode || (user as any)?.state, (user as any)?.district) || getStoredStateCode();

  const [content, setContent] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [selectedState, setSelectedState] = useState<StateCode>(initialState);
  const [selectedDistrict, setSelectedDistrict] = useState(() => {
    const storedDist = typeof localStorage !== 'undefined' ? localStorage.getItem('user_local_district') || '' : '';
    const list = EDITIONS[initialState]?.districts || [];
    return storedDist && list.includes(storedDist) ? storedDist : '';
  });
  const [selectedMandal, setSelectedMandal] = useState(() => getStoredMandal() || '');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState<{ text: string; type: 'error' | 'success' } | null>(null);

  const activeEdition = EDITIONS[selectedState] || EDITIONS.TS;
  const storedUiLang = (typeof localStorage !== 'undefined' ? localStorage.getItem('app_language') : null) as LanguageCode | null;
  const uiLang: LanguageCode = storedUiLang || activeEdition.primaryLanguage;
  const copy = getFormUi(uiLang).citizen;
  const headlineFont = getHeadlineFontClass(uiLang);
  const bodyFont = getBodyFontClass(uiLang);
  const isRtl = isRtlLanguage(uiLang);

  useEffect(() => {
    ensureScriptFontLoaded(uiLang);
  }, [uiLang]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setMediaFile(file);
      setMediaPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackBanner(null);
    if (!content || !selectedDistrict || !selectedMandal) {
      setFeedbackBanner({ text: copy.fillDetailsError, type: 'error' });
      return;
    }
    if (!agreedToTerms) {
      setFeedbackBanner({ text: copy.acceptTermsError, type: 'error' });
      return;
    }

    setIsSubmitting(true);
    setStatusMessage(copy.submittingStatus);

    try {
      const functions = getFunctions(app, 'asia-south1');
      const checkContentFn = httpsCallable(functions, 'processCitizenPost');
      const primaryLang = activeEdition.primaryLanguage;
      const res: any = await checkContentFn({ content, language: primaryLang, stateCode: selectedState });

      if (!res.data.success) {
        setFeedbackBanner({ text: `${res.data.reason || copy.errorMsg}`, type: 'error' });
        setIsSubmitting(false);
        return;
      }

      setStatusMessage(copy.submittingStatus);
      let mediaUrl = '';
      if (mediaFile) {
        let fileToUpload = mediaFile;
        if (mediaFile.type.startsWith('image/')) {
          const img = new Image();
          const objectUrl = URL.createObjectURL(mediaFile);
          await new Promise((resolve, reject) => {
            img.onload = () => resolve(null);
            img.onerror = reject;
            img.src = objectUrl;
          });
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            const webpBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.8));
            if (webpBlob) {
              fileToUpload = new File([webpBlob], `${mediaFile.name.split('.')[0]}.webp`, { type: 'image/webp' });
            }
          }
          URL.revokeObjectURL(objectUrl);
        }

        const storageRef = ref(storage, `citizen-media/${Date.now()}-${fileToUpload.name}`);
        const uploadRes = await uploadBytes(storageRef, fileToUpload);
        mediaUrl = await getDownloadURL(uploadRes.ref);
      }

      const processedData = res.data.processed;
      const targetCollection = getCollectionForEdition(selectedState, primaryLang);
      const headlineLocal = processedData.headline || content.trim().slice(0, 80);
      const contentLocal = processedData.content || content.trim();

      const headlineMap: Record<string, string> = {
        telugu: primaryLang === 'te' ? headlineLocal : '',
        english: primaryLang === 'en' ? headlineLocal : processedData.headlineEn || '',
        local: headlineLocal,
      };
      const contentMap: Record<string, string> = {
        telugu: primaryLang === 'te' ? contentLocal : '',
        english: primaryLang === 'en' ? contentLocal : processedData.contentEn || '',
        local: contentLocal,
      };
      if (primaryLang !== 'te' && primaryLang !== 'en') {
        headlineMap[primaryLang] = headlineLocal;
        contentMap[primaryLang] = contentLocal;
      }

      await addDoc(collection(db, targetCollection), {
        headline: headlineMap,
        content: contentMap,
        mediaUrl,
        mediaType: mediaFile?.type.startsWith('video') ? 'video' : 'image',
        location: selectedMandal,
        mandal: selectedMandal,
        district: selectedDistrict,
        state: selectedState,
        stateCode: selectedState,
        language: primaryLang,
        category: processedData.category || 'General',
        timestamp: serverTimestamp(),
        reporter: { id: user.id, name: isAnonymous ? copy.anonymousName : user.name },
        isCitizen: true,
        userConfirmed: true,
      });

      setStatusMessage(copy.publishedStatus);
      setFeedbackBanner({ text: copy.successMsg, type: 'success' });
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (e: any) {
      console.error(e);
      setFeedbackBanner({ text: copy.errorMsg, type: 'error' });
      setIsSubmitting(false);
    }
  };

  const labelClass = 'block text-gray-700 font-semibold text-xs sm:text-sm mb-1.5 ms-1';
  const inputClass =
    'w-full border border-gray-300 rounded-xl p-3.5 text-base !text-black !bg-white focus:ring-2 focus:ring-blue-500 outline-none transition-all shadow-sm';
  const selectClass =
    'w-full border border-gray-300 rounded-xl p-3.5 text-base !text-black !bg-white focus:ring-2 focus:ring-blue-500 outline-none transition-all shadow-sm cursor-pointer';

  const mandalsToDisplay = selectedDistrict
    ? getMandalsForDistrict(selectedDistrict).length > 0
      ? getMandalsForDistrict(selectedDistrict)
      : MANDAL_DATA[selectedDistrict] || MANDAL_DATA['default']
    : MANDAL_DATA['default'];
  const subDistLabel = getSubDistrictLabelForLang(selectedState, uiLang);

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className={`absolute inset-0 bg-white flex flex-col ${bodyFont} animate-fade-in text-black z-10`}>
      <div className="p-4 border-b flex justify-between items-center bg-blue-600 text-white shrink-0 shadow-sm">
        <h2 className={`text-lg sm:text-xl ${headlineFont} truncate`}>{copy.title}</h2>
        <button onClick={onClose} className="font-semibold text-sm px-3 py-2 min-h-[40px] bg-white/20 hover:bg-white/30 rounded-lg shrink-0">
          {copy.cancel}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5 pb-24">
        {feedbackBanner && (
          <div
            className={`p-3.5 rounded-xl text-sm font-medium border ${
              feedbackBanner.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-red-50 text-red-800 border-red-200'
            }`}
          >
            {feedbackBanner.text}
          </div>
        )}

        <div className="bg-red-50 p-4 rounded-xl border border-red-100 text-red-900">
          <p className={`font-semibold mb-1.5 ${headlineFont} text-base`}>{copy.noteHeading}</p>
          <ul className="list-disc list-inside text-xs sm:text-sm space-y-1">
            <li>{copy.note1}</li>
            <li>{copy.note2}</li>
            <li>{copy.note3}</li>
          </ul>
        </div>

        <div className="space-y-1">
          <label className={labelClass}>{copy.detailsLabel}</label>
          <textarea
            rows={5}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className={inputClass}
            placeholder={copy.detailsPlaceholder}
            required
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className={labelClass}>{copy.stateLabel}</label>
            <select
              disabled={isStateLocked}
              className={`${selectClass} ${isStateLocked ? '!bg-gray-100 !text-gray-700 cursor-not-allowed' : ''}`}
              value={selectedState}
              onChange={(e) => {
                setSelectedState(e.target.value as StateCode);
                setSelectedDistrict('');
                setSelectedMandal('');
              }}
            >
              {ALL_STATE_CODES.map((code) => (
                <option key={code} value={code} className="text-black bg-white">
                  {EDITIONS[code].nativeName} ({EDITIONS[code].name})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className={labelClass}>{copy.districtLabel}</label>
            <select
              className={selectClass}
              value={selectedDistrict}
              onChange={(e) => {
                setSelectedDistrict(e.target.value);
                setSelectedMandal('');
              }}
              required
            >
              <option value="" className="text-black bg-white">
                {copy.selectOption}
              </option>
              {activeEdition.districts.map((d) => (
                <option key={d} value={d} className="text-black bg-white">
                  {getDistrictDisplayName(d, uiLang)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label className={labelClass}>{subDistLabel}</label>
          <select className={selectClass} value={selectedMandal} onChange={(e) => setSelectedMandal(e.target.value)} required>
            <option value="" className="text-black bg-white">
              {copy.selectOption}
            </option>
            {mandalsToDisplay.map((m) => (
              <option key={m} value={m} className="text-black bg-white">
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="bg-gray-50 p-4 rounded-xl border border-dashed border-gray-300">
          <label className={labelClass}>{copy.mediaLabel}</label>
          <input type="file" onChange={handleFileChange} className="w-full !text-black text-sm mt-2" />
          {mediaPreview && (
            <div className="mt-4 rounded-lg overflow-hidden border border-gray-300 shadow-sm">
              {mediaFile?.type.startsWith('video') ? (
                <video src={mediaPreview} className="w-full h-40 object-cover" controls />
              ) : (
                <img src={mediaPreview} alt="Upload preview" className="w-full h-40 object-cover" />
              )}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <label className="flex items-start gap-3 p-4 bg-blue-50 rounded-xl border border-blue-100 cursor-pointer">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
              className="w-5 h-5 rounded accent-blue-600 mt-0.5 shrink-0"
            />
            <div className="flex flex-col">
              <span className="font-semibold text-sm text-blue-900">{copy.anonymousTitle}</span>
              <span className="text-xs text-blue-700">{copy.anonymousDesc}</span>
            </div>
          </label>

          <label className="flex items-start gap-3 p-4 bg-amber-50 rounded-xl border border-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={agreedToTerms}
              onChange={(e) => setAgreedToTerms(e.target.checked)}
              className="w-5 h-5 rounded accent-amber-600 mt-0.5 shrink-0"
              required
            />
            <div className="flex flex-col">
              <span className="font-semibold text-sm text-amber-900">{copy.termsTitle}</span>
              <span className="text-xs text-amber-800 leading-snug">{copy.termsDesc}</span>
            </div>
          </label>
        </div>

        <button
          onClick={handleSubmit}
          disabled={isSubmitting}
          className={`w-full ${
            isSubmitting ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'
          } text-white py-4 min-h-[52px] rounded-2xl font-semibold text-lg shadow-md active:scale-[0.99] transition-all flex items-center justify-center gap-3`}
        >
          {isSubmitting ? <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" /> : null}
          {isSubmitting ? statusMessage : copy.submitBtn}
        </button>
      </div>
    </div>
  );
};

export default CitizenPostPage;
