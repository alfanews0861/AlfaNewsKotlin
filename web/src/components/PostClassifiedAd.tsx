import React, { useState, useEffect } from 'react';
import { ClassifiedCategories, User } from '../types';
import { db, storage } from '../services/firebase';
import * as _firestore from 'firebase/firestore';
import * as _storage from 'firebase/storage';
import {
  EDITIONS,
  ensureScriptFontLoaded,
  getBodyFontClass,
  getDistrictDisplayName,
  getHeadlineFontClass,
  getStoredStateCode,
  isRtlLanguage,
  type LanguageCode,
  type StateCode,
} from '../data/editions';
import { t } from '../utils/translations';
import { getFormUi } from '../data/uiFormTranslations';

const { collection, addDoc, serverTimestamp } = _firestore as any;
const { ref, uploadBytes, getDownloadURL } = _storage as any;

interface PostClassifiedAdProps {
  currentUser: User;
  onSuccess: () => void;
  onCancel: () => void;
}

const PostClassifiedAd: React.FC<PostClassifiedAdProps> = ({ currentUser, onSuccess, onCancel }) => {
  const activeStateCode: StateCode = getStoredStateCode();
  const activeEdition = EDITIONS[activeStateCode] || EDITIONS.TS;
  const uiLang: LanguageCode =
    ((typeof localStorage !== 'undefined' ? localStorage.getItem('app_language') : null) as LanguageCode) ||
    activeEdition.primaryLanguage;
  const copy = getFormUi(uiLang).classifieds;
  const headlineFont = getHeadlineFontClass(uiLang);
  const bodyFont = getBodyFontClass(uiLang);
  const isRtl = isRtlLanguage(uiLang);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState(ClassifiedCategories[0]);
  const [district, setDistrict] = useState(() => {
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('user_local_district') || '' : '';
    return stored && activeEdition.districts.includes(stored) ? stored : activeEdition.districts[0] || '';
  });
  const [location, setLocation] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: 'error' | 'success' } | null>(null);

  useEffect(() => {
    ensureScriptFontLoaded(uiLang);
  }, [uiLang]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!title || !price || !imageFile) {
      setFeedback({ text: copy.fillDetailsError, type: 'error' });
      return;
    }
    setIsSubmitting(true);
    try {
      const storageRef = ref(storage, `classifieds-media/${Date.now()}-${imageFile.name}`);
      const uploadResult = await uploadBytes(storageRef, imageFile);
      const imageUrl = await getDownloadURL(uploadResult.ref);
      await addDoc(collection(db, 'classifieds'), {
        userId: currentUser.id,
        userName: currentUser.name,
        title,
        description,
        price: Number(price),
        category,
        stateCode: activeStateCode,
        district,
        location: location || district,
        contactPhone,
        imageUrl,
        timestamp: serverTimestamp(),
      });
      setFeedback({ text: copy.publishSuccess, type: 'success' });
      setTimeout(() => onSuccess(), 600);
    } catch (e: any) {
      console.error(e);
      setFeedback({ text: e?.message || copy.publishError, type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass =
    'w-full border border-gray-300 p-3 rounded-xl text-base text-gray-900 bg-white focus:ring-2 focus:ring-red-500 outline-none';

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className={`absolute inset-0 bg-white flex flex-col text-black ${bodyFont} z-10`}>
      <div className="p-4 bg-gray-100 border-b flex justify-between items-center shrink-0">
        <div className="min-w-0">
          <h2 className={`text-xl sm:text-2xl ${headlineFont} text-gray-900 truncate`}>{copy.newAdTitle}</h2>
          <p className="text-xs text-gray-500 font-medium">{activeEdition.nativeName}</p>
        </div>
        <button onClick={onCancel} className="text-red-600 font-semibold text-sm sm:text-base px-3 py-2 min-h-[40px]">
          {t(uiLang, 'cancel')}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {feedback && (
          <div
            className={`mb-4 p-3 rounded-xl text-sm font-medium border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-red-50 text-red-800 border-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4 pb-20">
          <div className="space-y-1">
            <label className="font-semibold text-sm text-gray-700">{copy.itemTitleLabel}</label>
            <input
              type="text"
              placeholder={copy.itemTitlePlaceholder}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="font-semibold text-sm text-gray-700">{copy.priceLabel}</label>
              <input
                type="number"
                placeholder="₹"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className={inputClass}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-sm text-gray-700">{copy.categoryLabel}</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                {ClassifiedCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {copy.categories[cat] || cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="font-semibold text-sm text-gray-700">{copy.districtLabel}</label>
              <select value={district} onChange={(e) => setDistrict(e.target.value)} className={inputClass} required>
                {activeEdition.districts.map((d) => (
                  <option key={d} value={d}>
                    {getDistrictDisplayName(d, uiLang)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-sm text-gray-700">{copy.locationLabel}</label>
              <input
                type="text"
                placeholder={copy.locationPlaceholder}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className={inputClass}
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-sm text-gray-700">{copy.phoneLabel}</label>
            <input
              type="tel"
              placeholder="9876543210"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className={inputClass}
              required
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-sm text-gray-700">{copy.photoLabel}</label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setImageFile(e.target.files?.[0] || null)}
              className="w-full text-gray-900 text-sm"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-sm text-gray-700">{copy.detailsLabel}</label>
            <textarea
              placeholder={copy.detailsPlaceholder}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputClass}
              rows={4}
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-red-600 hover:bg-red-700 text-white p-4 min-h-[52px] rounded-xl font-semibold text-lg shadow-md"
          >
            {isSubmitting ? copy.publishing : copy.publishAd}
          </button>
        </form>
      </div>
    </div>
  );
};

export default PostClassifiedAd;
