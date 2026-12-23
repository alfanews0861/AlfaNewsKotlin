import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  Users,
  ShieldCheck,
  Search,
  ExternalLink,
  Plus,
  RefreshCw,
  CheckCircle2,
  Ban,
} from 'lucide-react';
import { db } from '../services/firebase';
import * as _firestore from 'firebase/firestore';
import { NewsPost, User, UserRole } from '../types';
import { SpecialStoryModal } from './portal/SpecialStoryModal';
import {
  ALL_EDITIONS_LIST,
  EDITIONS,
  getCollectionForEdition,
  getLocalizedText,
  getStoredStateCode,
  type StateCode,
} from '../data/editions';
import { getNewsUrl, navigateTo } from '../utils/router';

const { collection, doc, getDocs, limit, query, updateDoc, where } = _firestore as any;

interface SpecialStoryAdminPageProps {
  currentUser: User;
  onClosePortal?: () => void;
}

const REPORTER_ROLE_VALUES = [
  'REPORTER',
  'reporter',
  'STAFF_REPORTER',
  'staff_reporter',
  'REGIONAL_INCHARGE',
  'regional_incharge',
  'EDITOR',
  'editor',
  2,
  3,
  4,
];

export const SpecialStoryAdminPage: React.FC<SpecialStoryAdminPageProps> = ({
  currentUser,
  onClosePortal,
}) => {
  const isAdmin =
    currentUser.role === UserRole.ADMIN ||
    String(currentUser.role || '').toUpperCase() === 'SUPER_ADMIN';
  const canPost = isAdmin || currentUser.canPostSpecialStory === true;

  const [activeTab, setActiveTab] = useState<'stories' | 'permissions'>('stories');
  const [composerOpen, setComposerOpen] = useState(false);

  // Recent special stories state
  const [selectedState, setSelectedState] = useState<StateCode>(() => getStoredStateCode());
  const [recentStories, setRecentStories] = useState<NewsPost[]>([]);
  const [loadingStories, setLoadingStories] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Reporter permission manager state (Admin only)
  const [reporters, setReporters] = useState<User[]>([]);
  const [loadingReporters, setLoadingReporters] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadRecentStories = async (stateCode: StateCode) => {
    setLoadingStories(true);
    try {
      const edition = EDITIONS[stateCode] || EDITIONS.AP;
      const colName = getCollectionForEdition(stateCode, edition.primaryLanguage);
      const q = query(
        collection(db, colName),
        where('isSpecialStory', '==', true),
        limit(24)
      );
      const snap = await getDocs(q);
      const docs: NewsPost[] = snap.docs
        .map((d: any) => ({ id: d.id, ...(d.data() || {}) }))
        .filter((p: any) => {
          const sc = String(p.stateCode || p.state || '').toUpperCase();
          return !sc || sc === stateCode || colName !== 'news';
        })
        .sort((a: any, b: any) => {
          const ta = typeof a.timestamp === 'number' ? a.timestamp : a.timestamp?.toMillis?.() || 0;
          const tb = typeof b.timestamp === 'number' ? b.timestamp : b.timestamp?.toMillis?.() || 0;
          return tb - ta;
        })
        .slice(0, 12);
      setRecentStories(docs);
    } catch (err) {
      console.error('[SPECIAL_STORY_ADMIN] Load stories failed:', err);
      setRecentStories([]);
    } finally {
      setLoadingStories(false);
    }
  };

  const loadReporters = async () => {
    if (!isAdmin) return;
    setLoadingReporters(true);
    try {
      const q = query(
        collection(db, 'users'),
        where('role', 'in', REPORTER_ROLE_VALUES.slice(0, 10)),
        limit(120)
      );
      const snap = await getDocs(q);
      const list: User[] = snap.docs.map((d: any) => ({
        id: d.id,
        ...(d.data() || {}),
      }));
      list.sort((a, b) => {
        const aPerm = a.canPostSpecialStory ? 1 : 0;
        const bPerm = b.canPostSpecialStory ? 1 : 0;
        if (aPerm !== bPerm) return bPerm - aPerm;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
      setReporters(list);
    } catch (err) {
      console.error('[SPECIAL_STORY_ADMIN] Load reporters failed:', err);
      setReporters([]);
    } finally {
      setLoadingReporters(false);
    }
  };

  useEffect(() => {
    if (canPost) {
      loadRecentStories(selectedState);
    }
  }, [selectedState, canPost]);

  useEffect(() => {
    if (isAdmin && activeTab === 'permissions' && reporters.length === 0) {
      loadReporters();
    }
  }, [isAdmin, activeTab]);

  const filteredReporters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return reporters;
    return reporters.filter((r) =>
      [r.name, r.email, r.phone, r.district, r.assignedMandal, r.state]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [reporters, searchQuery]);

  const handleTogglePermission = async (rep: User) => {
    if (!isAdmin) return;
    const nextValue = !rep.canPostSpecialStory;
    setTogglingId(rep.id);
    setStatusMessage(null);
    try {
      await updateDoc(doc(db, 'users', rep.id), {
        canPostSpecialStory: nextValue,
      });
      setReporters((prev) =>
        prev.map((item) =>
          item.id === rep.id ? { ...item, canPostSpecialStory: nextValue } : item
        )
      );
      setStatusMessage(
        nextValue
          ? `${rep.name || 'రిపోర్టర్'} కు స్పెషల్ స్టోరీ అనుమతి ఇవ్వబడింది.`
          : `${rep.name || 'రిపోర్టర్'} స్పెషల్ స్టోరీ అనుమతి తొలగించబడింది.`
      );
    } catch (err: any) {
      setStatusMessage(`అనుమతి మార్చడంలో లోపం: ${err?.message || 'మళ్లీ ప్రయత్నించండి'}`);
    } finally {
      setTogglingId(null);
    }
  };

  if (!canPost) {
    return (
      <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center max-w-2xl mx-auto">
        <ShieldCheck className="w-10 h-10 text-red-600 mx-auto mb-3" />
        <h2 className="font-ramabhadra text-xl text-stone-900 mb-2">
          అనుమతి పరిమితం చేయబడింది
        </h2>
        <p className="font-mallanna text-stone-600 text-base">
          స్పెషల్ స్టోరీలు ప్రచురించే అవకాశం కేవలం అడ్మిన్లు మరియు అడ్మిన్ అనుమతి పొందిన రిపోర్టర్లకు మాత్రమే ఉంది.
        </p>
      </div>
    );
  }

  const permittedCount = reporters.filter((r) => r.canPostSpecialStory === true).length;

  return (
    <div className="w-full space-y-6 font-mallanna">
      {/* Header Action Bar */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-ramabhadra text-xl sm:text-2xl text-stone-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-red-600" />
            <span>స్పెషల్ స్టోరీస్ డెస్క్</span>
          </h2>
          <p className="text-sm sm:text-base text-stone-600 mt-1">
            ఇవి వెబ్‌సైట్ హోమ్‌పేజీ స్పెషల్ స్టోరీస్ విభాగం, <span className="font-semibold">/special</span> ట్యాబ్, మరియు సంబంధిత రాష్ట్ర విభాగంలో కనిపిస్తాయి (ఆండ్రాయిడ్ యాప్‌లో రావు).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-ramabhadra text-sm sm:text-base shadow-sm transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>కొత్త స్పెషల్ స్టోరీ రాయండి</span>
        </button>
      </div>

      {statusMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-3">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-emerald-700 font-bold text-xs hover:underline"
          >
            మూసివేయండి
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-stone-200">
        <button
          type="button"
          onClick={() => setActiveTab('stories')}
          className={`px-4 py-2.5 text-sm sm:text-base font-ramabhadra border-b-2 transition-colors ${
            activeTab === 'stories'
              ? 'border-red-600 text-red-700'
              : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          ప్రచురించిన స్పెషల్ స్టోరీలు
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('permissions')}
            className={`px-4 py-2.5 text-sm sm:text-base font-ramabhadra border-b-2 transition-colors inline-flex items-center gap-2 ${
              activeTab === 'permissions'
                ? 'border-red-600 text-red-700'
                : 'border-transparent text-stone-600 hover:text-stone-900'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>అనుమతి ఉన్న రిపోర్టర్లు</span>
          </button>
        )}
      </div>

      {/* Tab 1: Published Special Stories */}
      {activeTab === 'stories' && (
        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="special-state-select" className="text-sm font-semibold text-stone-700">
                రాష్ట్రం:
              </label>
              <select
                id="special-state-select"
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value as StateCode)}
                className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:border-red-500"
              >
                {ALL_EDITIONS_LIST.filter((ed) => !ed.isUnionTerritory).map((ed) => (
                  <option key={ed.code} value={ed.code}>
                    {ed.nameNative} ({ed.nameEn})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => loadRecentStories(selectedState)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 hover:bg-stone-50 text-sm text-stone-700"
            >
              <RefreshCw className={`w-4 h-4 ${loadingStories ? 'animate-spin' : ''}`} />
              <span>రిఫ్రెష్</span>
            </button>
          </div>

          {loadingStories ? (
            <div className="py-10 text-center text-stone-500 text-sm">లోడ్ అవుతోంది...</div>
          ) : recentStories.length === 0 ? (
            <div className="py-10 text-center text-stone-500 text-sm">
              ఈ రాష్ట్రంలో ఇంకా స్పెషల్ స్టోరీలు కనిపించలేదు. పై బటన్ ద్వారా కొత్త స్పెషల్ స్టోరీ రాయండి.
            </div>
          ) : (
            <div className="divide-y divide-stone-200">
              {recentStories.map((post) => {
                const lang = EDITIONS[selectedState]?.primaryLanguage || 'te';
                const title = getLocalizedText(post.headline, lang) || getLocalizedText(post.headline, 'en');
                const isDeep = post.articleFormat === 'deep_analysis';
                return (
                  <div
                    key={post.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-base font-ramabhadra text-stone-900 line-clamp-1">
                        {title || 'Untitled Story'}
                      </div>
                      <div className="text-xs text-stone-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{post.reporter?.name || 'ఆల్ఫా స్పెషల్ డెస్క్'}</span>
                        <span>·</span>
                        <span>{isDeep ? 'లోతైన విశ్లేషణ' : 'మాన్యువల్ స్పెషల్ స్టోరీ'}</span>
                        {post.editionSlot && (
                          <>
                            <span>·</span>
                            <span>{post.editionSlot === 'evening_8pm' ? '8 PM ఎడిషన్' : '1 PM ఎడిషన్'}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onClosePortal?.();
                        navigateTo(getNewsUrl(post));
                      }}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-700 hover:underline shrink-0"
                    >
                      <span>చదవండి</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Admin-Only Reporter Permission Manager */}
      {isAdmin && activeTab === 'permissions' && (
        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="font-ramabhadra text-lg text-stone-900">
                ఎంపిక చేసిన రిపోర్టర్లకు అనుమతి ఇవ్వండి
              </h3>
              <p className="text-sm text-stone-600">
                అనుమతి ఇచ్చిన రిపోర్టర్లకు మాత్రమే స్పెషల్ స్టోరీ ఫారం కనిపిస్తుంది. ప్రస్తుతం అనుమతి పొందినవారు:{' '}
                <strong className="text-stone-900 tabular-nums">{permittedCount}</strong>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="పేరు / జిల్లా / ఫోన్ వెతకండి..."
                  className="pl-9 pr-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-red-500 w-56 sm:w-64"
                />
              </div>
              <button
                type="button"
                onClick={loadReporters}
                className="p-2 rounded-lg border border-stone-200 hover:bg-stone-50 text-stone-700"
                title="రిఫ్రెష్"
              >
                <RefreshCw className={`w-4 h-4 ${loadingReporters ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {loadingReporters ? (
            <div className="py-10 text-center text-stone-500 text-sm">రిపోర్టర్ల జాబితా లోడ్ అవుతోంది...</div>
          ) : filteredReporters.length === 0 ? (
            <div className="py-10 text-center text-stone-500 text-sm">రిపోర్టర్లు కనుగొనబడలేదు.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500 text-xs uppercase">
                    <th className="py-2.5 pr-4">రిపోర్టర్</th>
                    <th className="py-2.5 pr-4">హోదా</th>
                    <th className="py-2.5 pr-4">ప్రాంతం</th>
                    <th className="py-2.5 pr-4">స్థితి</th>
                    <th className="py-2.5 text-right">చర్య</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredReporters.map((rep) => {
                    const allowed = rep.canPostSpecialStory === true;
                    return (
                      <tr key={rep.id} className="hover:bg-stone-50/70">
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-stone-900">{rep.name || 'Unnamed'}</div>
                          <div className="text-xs text-stone-500">{rep.phone || rep.email || rep.id}</div>
                        </td>
                        <td className="py-3 pr-4 text-xs text-stone-700">{String(rep.role)}</td>
                        <td className="py-3 pr-4 text-xs text-stone-700">
                          {[rep.assignedMandal, rep.district, rep.state].filter(Boolean).join(', ') || '—'}
                        </td>
                        <td className="py-3 pr-4 text-xs font-semibold">
                          {allowed ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              అనుమతి ఉంది
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-stone-500">
                              <Ban className="w-3.5 h-3.5" />
                              అనుమతి లేదు
                            </span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            disabled={togglingId === rep.id}
                            onClick={() => handleTogglePermission(rep)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                              allowed
                                ? 'border-red-200 text-red-700 hover:bg-red-50'
                                : 'border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                            } disabled:opacity-50`}
                          >
                            {togglingId === rep.id
                              ? 'మారుతోంది...'
                              : allowed
                              ? 'అనుమతి తొలగించండి'
                              : 'అనుమతి ఇవ్వండి'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {composerOpen && (
        <SpecialStoryModal
          currentUser={currentUser}
          onClose={() => setComposerOpen(false)}
          onStoryCreated={(newPost) => {
            setRecentStories((prev) => [newPost, ...prev].slice(0, 12));
            setStatusMessage('స్పెషల్ స్టోరీ విజయవంతంగా ప్రచురించబడింది.');
          }}
        />
      )}
    </div>
  );
};

export default SpecialStoryAdminPage;
