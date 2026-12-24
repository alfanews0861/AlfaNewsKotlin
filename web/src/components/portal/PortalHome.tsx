import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { NewsPost, User, UserRole, Language } from '../../types';
import { db } from '../../services/firebase';
import * as _firestore from 'firebase/firestore';
import PortalHeader from './PortalHeader';
import BreakingNewsTicker from './BreakingNewsTicker';
import HeadlinesSlider from './HeadlinesSlider';
import SpecialStoriesSection from './SpecialStoriesSection';
import CategorySection from './CategorySection';
import Sidebar from './Sidebar';
import ArticleViewPage from './ArticleViewPage';
import PortalAdBanner from './PortalAdBanner';
import PortalFooter from './PortalFooter';
import Classifieds from '../Classifieds';
import { Search, Loader2, ArrowLeft } from 'lucide-react';
import { formatRelativeTime, FALLBACK_NEWS_IMAGE, getPortalImageUrl } from './portalUtils';
import {
  filterPostsByCategory,
  ALL_DISTRICTS,
  getDistrictFirestoreValues,
  isDistrictMatch,
  isPostAllowedForState,
  detectPostStateCode,
  isSpecialStoryPost,
  isSpecialStoriesCategoryKey,
} from '../../utils/newsFilter';
import {
  EDITIONS,
  ALL_STATE_CODES,
  ALL_NEWS_COLLECTIONS,
  StateCode,
  getCollectionForEdition,
  resolveStateCode,
  getLocalizedText,
  getHeadlineFontClass,
  getBodyFontClass,
  getDistrictDisplayName,
  getStateFirestoreAliases,
  getStoredStateCode,
  isRegionSetupDone,
  validateLanguageForState,
  type LanguageCode,
} from '../../data/editions';
import { t } from '../../utils/translations';
import { updatePageSeo, updateHomeSeo, updateCategorySeo, updateDistrictSeo } from '../../utils/seoManager';
import { useAppRoute, navigateTo, getCategorySlug, getNewsUrl } from '../../utils/router';
import { fetchCachedPortalFeed } from '../../services/feedCacheService';

const { collection, query, where, orderBy, limit, getDocs, Timestamp, doc, getDoc, startAfter } = _firestore as any;

const CATEGORY_QUERY_MAP: Record<string, string[]> = {
  'రాజకీయం': ['Politics', 'రాజకీయం', 'राजनीति'],
  'రాజకీయాలు': ['Politics', 'రాజకీయం', 'राजनीति'],
  'సినిమా': ['Cinema', 'సినిమా', 'వినోదం', 'मनोरंजन', 'Entertainment'],
  'వినోదం': ['Cinema', 'సినిమా', 'వినోదం', 'मनोरंजन', 'Entertainment'],
  'క్రీడలు': ['Sports', 'క్రీడలు', 'खेल', 'ਖੇਡਾਂ'],
  'స్పోర్ట్స్': ['Sports', 'క్రీడలు', 'खेल', 'ਖੇਡਾਂ'],
  'క్రైమ్': ['Crime', 'క్రైమ్', 'अपराध'],
  'వ్యాపారం': ['Business', 'వ్యాపారం', 'व्यापार'],
  'బిజినెస్': ['Business', 'వ్యాపారం', 'व्यापार'],
  'జాతీయం': ['National', 'జాతీయం', 'राष्ट्रीय'],
  'అంతర్జాతీయం': ['International', 'అంతర్జాతీయం', 'अंतर्राष्ट्रीय'],
  'టెక్నాలజీ': ['Technology', 'టెక్నాలజీ'],
  'వ్యవసాయం': ['Agriculture', 'వ్యవసాయం'],
  'ఆరోగ్యం': ['Health', 'ఆరోగ్యం'],
  'విద్య': ['Education', 'విద్య'],
  'భక్తి': ['Devotional', 'భక్తి'],
  'స్పెషల్ స్టోరీస్': ['స్పెషల్ స్టోరీస్', 'Deep Analysis'],
};

interface PortalHomeProps {
  currentUser: User | null;
  language?: Language;
  editionVersion?: number;
  onOpenRegionSetup?: () => void;
  onLoginClick: () => void;
  onAdminClick: () => void;
  onOpenClassifieds: () => void;
  onOpenPolicyPage: (route: string) => void;
  initialPostId?: string | null;
}

export const PortalHome: React.FC<PortalHomeProps> = ({
  currentUser,
  language = Language.TELUGU,
  editionVersion = 0,
  onOpenRegionSetup,
  onLoginClick,
  onAdminClick,
  onOpenClassifieds,
  onOpenPolicyPage,
  initialPostId,
}) => {
  const currentRoute = useAppRoute();
  const [allPosts, setAllPosts] = useState<NewsPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [loadedCategoryKey, setLoadedCategoryKey] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedPost, setSelectedPost] = useState<NewsPost | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [districtTab, setDistrictTab] = useState<StateCode>(() => getStoredStateCode());
  const [activeEditionState, setActiveEditionState] = useState<StateCode>(() => getStoredStateCode());

  const isMultiStateStaff =
    currentUser?.role === UserRole.ADMIN ||
    ['EDITOR', 'NEWS_DESK'].includes(String(currentUser?.role || '').toUpperCase());
  const isRegionLocked = !isMultiStateStaff && isRegionSetupDone();
  const langCode = String(language || 'te').toLowerCase() as LanguageCode;
  const headlineFont = getHeadlineFontClass(langCode);
  const bodyFont = getBodyFontClass(langCode);

  const getLocalizedCategoryLabel = useCallback((cat: string, lang: LanguageCode): string => {
    const keyMap: Record<string, string> = {
      'all': 'latest_news',
      'ఆంధ్రప్రదేశ్': 'andhra_pradesh',
      'తెలంగాణ': 'telangana',
      'జిల్లా వార్తలు': 'district_news',
      'districts_menu': 'district_news',
      'రాజకీయం': 'politics',
      'రాజకీయాలు': 'politics',
      'సినిమా': 'cinema',
      'వినోదం': 'cinema',
      'క్రీడలు': 'sports',
      'స్పోర్ట్స్': 'sports',
      'క్రైమ్': 'crime',
      'వ్యాపారం': 'business',
      'బిజినెస్': 'business',
      'జాతీయం': 'national',
      'అంతర్జాతీయం': 'international',
      'స్పెషల్ స్టోరీస్': 'special_stories',
      'classifieds': 'classifieds_tab',
    };
    if (keyMap[cat]) return t(lang, keyMap[cat]);
    if (EDITIONS[cat as StateCode]) return EDITIONS[cat as StateCode].nativeName;
    if (ALL_DISTRICTS.includes(cat)) return getDistrictDisplayName(cat, lang);
    return cat;
  }, []);

  useEffect(() => {
    if (editionVersion > 0) {
      const nextState = getStoredStateCode();
      setActiveEditionState(nextState);
      setDistrictTab(nextState);
      const isViewingSharedArticle =
        typeof window !== 'undefined' &&
        (window.location.pathname.startsWith('/news/') ||
          new URLSearchParams(window.location.search).has('id') ||
          new URLSearchParams(window.location.search).has('postId'));
      if (!isViewingSharedArticle) {
        setAllPosts([]);
        setSelectedPost(null);
        setSelectedCategory('all');
        if (typeof window !== 'undefined' && window.location.pathname !== '/' && window.location.pathname !== '/classifieds') {
          navigateTo('/');
        }
      }
    }
  }, [editionVersion]);

  const [hasMoreCategory, setHasMoreCategory] = useState<boolean>(true);
  const [loadingMoreCategory, setLoadingMoreCategory] = useState<boolean>(false);
  const [hasMoreHome, setHasMoreHome] = useState<boolean>(true);
  const [loadingMoreHome, setLoadingMoreHome] = useState<boolean>(false);

  const getTs = (data: any) => {
    if (!data.timestamp) return Date.now();
    if (data.timestamp instanceof Timestamp) return data.timestamp.toMillis();
    return typeof data.timestamp === 'number' ? data.timestamp : Date.now();
  };

  // Helper to merge posts without duplicates
  const mergePosts = useCallback((newPosts: NewsPost[]) => {
    setAllPosts((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const filteredNew = newPosts.filter((p) => !existingIds.has(p.id));
      if (filteredNew.length === 0) return prev;
      return [...prev, ...filteredNew].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    });
  }, []);

  // 1. Initial Load of Portal News
  useEffect(() => {
    let isMounted = true;
    async function loadPortalNews() {
      try {
        setLoading(true);

        const targetId = initialPostId || (currentRoute.type === 'news' ? currentRoute.id : null);

        // 🛡️ BOT & CRAWLER PROTECTION: Headless search bots (Bytespider, Petalbot, Bing, etc.) must NEVER query Firestore directly
        const isBot = typeof navigator !== 'undefined' && 
          /bot|google|crawler|spider|robot|crawling|slurp|headless|puppeteer|bytespider|petalbot|semrush|ahrefs/i.test(navigator.userAgent || '');
        if (isBot) {
          setLoading(false);
          return;
        }

        // Resolve active collection for current edition state (AP/TS -> 'news', expansion states -> 'news_hi'/'news_pa'/'news_gu'/'news_en')
        const activeEdition = EDITIONS[activeEditionState] || EDITIONS.AP;
        const effectiveLang = validateLanguageForState(activeEditionState, language);
        const activeCollection = getCollectionForEdition(activeEditionState, effectiveLang);

        // 🛡️ Web Session Cache (3-minute TTL): Per-edition cache prevents bots and rapid back navigation from re-querying Firestore
        const CACHE_KEY = `portal_home_posts_v7_${activeEditionState}_${effectiveLang}`;
        const CACHE_TIME_KEY = `portal_home_posts_time_v7_${activeEditionState}_${effectiveLang}`;
        const CACHE_TTL = 3 * 60 * 1000; // 3 minutes fresh cache

        try {
          const cachedJson = sessionStorage.getItem(CACHE_KEY);
          const cachedTime = Number(sessionStorage.getItem(CACHE_TIME_KEY) || 0);
          if (cachedJson && (Date.now() - cachedTime < CACHE_TTL)) {
            const cachedPosts: NewsPost[] = JSON.parse(cachedJson);
            if (Array.isArray(cachedPosts) && cachedPosts.length > 0) {
              setAllPosts(cachedPosts);
              setLoading(false);
              if (targetId) {
                const matched = cachedPosts.find((p) => p.id === targetId);
                if (matched) {
                  setSelectedPost(matched);
                  const targetUrl = getNewsUrl(matched);
                  if (typeof window !== 'undefined' && window.location.pathname !== targetUrl && !window.location.pathname.endsWith(`--${targetId}`)) {
                    window.history.replaceState(null, '', targetUrl);
                  }
                }
              }
              return;
            }
          }
        } catch (_) {}

        const newsRef = collection(db, activeCollection);
        const isExpansionEdition = activeEditionState !== 'AP' && activeEditionState !== 'TS';

        // 🌐 PHASE 2: Server-Side Edge Cache (/api/feed?type=portal) — Single slim cached snapshot (0 Firestore egress!)
        const cachedPortal = await fetchCachedPortalFeed({
          col: activeCollection,
          state: activeEditionState,
          limit: 30,
        });
        if (!isMounted) return;

        if (cachedPortal && cachedPortal.posts.length > 0) {
          const portalPosts = cachedPortal.posts.filter((p) =>
            isPostAllowedForState(p, activeEditionState)
          );
          if (portalPosts.length > 0) {
            setAllPosts(portalPosts);
            setLoading(false);
            try {
              sessionStorage.setItem(CACHE_KEY, JSON.stringify(portalPosts));
              sessionStorage.setItem(CACHE_TIME_KEY, String(Date.now()));
            } catch (_) {}

            if (targetId) {
              const matched = portalPosts.find((p) => p.id === targetId);
              if (matched) {
                setSelectedPost(matched);
                const targetUrl = getNewsUrl(matched);
                if (typeof window !== 'undefined' && window.location.pathname !== targetUrl && !window.location.pathname.endsWith(`--${targetId}`)) {
                  window.history.replaceState(null, '', targetUrl);
                }
              } else {
                const urlCol = typeof window !== 'undefined'
                  ? new URLSearchParams(window.location.search).get('col')
                  : null;
                const lookupOrder = Array.from(new Set([
                  ...(urlCol && (ALL_NEWS_COLLECTIONS as string[]).includes(urlCol) ? [urlCol] : []),
                  activeCollection,
                  ...ALL_NEWS_COLLECTIONS,
                ]));
                (async () => {
                  for (const colName of lookupOrder) {
                    try {
                      const directDoc: any = await getDoc(doc(db, colName, targetId));
                      if (directDoc.exists() && isMounted) {
                        const fetched = {
                          id: directDoc.id,
                          ...directDoc.data(),
                          timestamp: getTs(directDoc.data()),
                        } as NewsPost;
                        setSelectedPost(fetched);
                        setAllPosts((prev) => [fetched, ...prev.filter(p => p.id !== fetched.id)]);
                        const targetUrl = getNewsUrl(fetched);
                        if (typeof window !== 'undefined' && window.location.pathname !== targetUrl && !window.location.pathname.endsWith(`--${targetId}`)) {
                          window.history.replaceState(null, '', targetUrl);
                        }
                        break;
                      }
                    } catch (_) {}
                  }
                })();
              }
            }
            return;
          }
        }

        // ⚡ SERVER FAST PATH FALLBACK (<300ms): Fetch top 20 latest approved news and render IMMEDIATELY
        let genSnap = await getDocs(
          isExpansionEdition
            ? query(newsRef, where('approved', '==', true), where('stateCode', '==', activeEditionState), orderBy('timestamp', 'desc'), limit(20))
            : query(newsRef, where('approved', '==', true), orderBy('timestamp', 'desc'), limit(20))
        ).catch(async () =>
          getDocs(query(newsRef, where('approved', '==', true), orderBy('timestamp', 'desc'), limit(20)))
        );
        if (isExpansionEdition && (!genSnap || genSnap.empty)) {
          genSnap = await getDocs(query(newsRef, where('approved', '==', true), orderBy('timestamp', 'desc'), limit(20))).catch(() => genSnap);
        }

        if (!isMounted) return;

        const combinedDocs: NewsPost[] = [];
        const seenIds = new Set<string>();

        if (genSnap && !genSnap.empty) {
          genSnap.docs.forEach((d: any) => {
            if (!seenIds.has(d.id)) {
              const postObj = {
                id: d.id,
                ...d.data(),
                timestamp: getTs(d.data()),
              } as NewsPost;
              if (isPostAllowedForState(postObj, activeEditionState)) {
                seenIds.add(d.id);
                combinedDocs.push(postObj);
              }
            }
          });
          if (combinedDocs.length > 0) {
            setAllPosts([...combinedDocs]);
            // ⚡ Dismiss loading spinner immediately in <300ms when active-edition posts are ready!
            setLoading(false);
          }
        }

        // Check if targetId was requested
        if (targetId) {
          const matched = combinedDocs.find((p) => p.id === targetId);
          if (matched) {
            setSelectedPost(matched);
            const targetUrl = getNewsUrl(matched);
            if (typeof window !== 'undefined' && window.location.pathname !== targetUrl && !window.location.pathname.endsWith(`--${targetId}`)) {
              window.history.replaceState(null, '', targetUrl);
            }
          } else {
            const urlCol = typeof window !== 'undefined'
              ? new URLSearchParams(window.location.search).get('col')
              : null;
            const lookupOrder = Array.from(new Set([
              ...(urlCol && (ALL_NEWS_COLLECTIONS as string[]).includes(urlCol) ? [urlCol] : []),
              activeCollection,
              ...ALL_NEWS_COLLECTIONS,
            ]));
            (async () => {
              for (const colName of lookupOrder) {
                try {
                  const directDoc: any = await getDoc(doc(db, colName, targetId));
                  if (directDoc.exists() && isMounted) {
                    const fetched = {
                      id: directDoc.id,
                      ...directDoc.data(),
                      timestamp: getTs(directDoc.data()),
                    } as NewsPost;
                    setSelectedPost(fetched);
                    setAllPosts((prev) => [fetched, ...prev.filter(p => p.id !== fetched.id)]);
                    const targetUrl = getNewsUrl(fetched);
                    if (typeof window !== 'undefined' && window.location.pathname !== targetUrl && !window.location.pathname.endsWith(`--${targetId}`)) {
                      window.history.replaceState(null, '', targetUrl);
                    }
                    break;
                  }
                } catch (_) {}
              }
            })();
          }
        }

        // 🚀 Background category blending (non-blocking) - Only fetch on homepage when no specific post is targeted, and not a crawler bot!
        const isCrawlerBot = typeof navigator !== 'undefined' && /bot|google|crawler|spider|robot|crawling/i.test(navigator.userAgent || '');
        if (!targetId && !isCrawlerBot) {
          const blendQueries = isExpansionEdition
            ? [
                getDocs(query(newsRef, where('approved', '==', true), where('categories', 'array-contains', 'Politics'), orderBy('timestamp', 'desc'), limit(10))),
                getDocs(query(newsRef, where('approved', '==', true), where('categories', 'array-contains', 'Cinema'), orderBy('timestamp', 'desc'), limit(10))),
                getDocs(query(newsRef, where('approved', '==', true), where('categories', 'array-contains', 'Sports'), orderBy('timestamp', 'desc'), limit(10))),
                getDocs(query(newsRef, where('approved', '==', true), where('categories', 'array-contains', 'National'), orderBy('timestamp', 'desc'), limit(10))),
                getDocs(query(newsRef, where('approved', '==', true), where('state', 'in', getStateFirestoreAliases(activeEditionState).slice(0, 10)), orderBy('timestamp', 'desc'), limit(15))),
              ]
            : [
                getDocs(query(newsRef, where('approved', '==', true), where('categories', 'array-contains', 'Politics'), orderBy('timestamp', 'desc'), limit(10))),
                getDocs(query(newsRef, where('approved', '==', true), where('categories', 'array-contains', 'Cinema'), orderBy('timestamp', 'desc'), limit(10))),
                getDocs(query(newsRef, where('approved', '==', true), where('categories', 'array-contains', 'Sports'), orderBy('timestamp', 'desc'), limit(10))),
                getDocs(query(newsRef, where('approved', '==', true), where('categories', 'array-contains', 'National'), orderBy('timestamp', 'desc'), limit(10))),
                getDocs(query(newsRef, where('approved', '==', true), where('state', 'in', getStateFirestoreAliases(activeEditionState).slice(0, 10)), orderBy('timestamp', 'desc'), limit(15))),
              ];
          const blendPromise = Promise.allSettled(blendQueries).then((results) => {
            if (!isMounted) return;
            let added = false;
            results.forEach((res) => {
              if (res.status === 'fulfilled' && res.value && !res.value.empty) {
                res.value.docs.forEach((d: any) => {
                  if (!seenIds.has(d.id)) {
                    const postObj = {
                      id: d.id,
                      ...d.data(),
                      timestamp: getTs(d.data()),
                    } as NewsPost;
                    if (isPostAllowedForState(postObj, activeEditionState)) {
                      seenIds.add(d.id);
                      combinedDocs.push(postObj);
                      added = true;
                    }
                  }
                });
              }
            });

            if (added) {
              combinedDocs.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
              setAllPosts([...combinedDocs]);
            }
            try {
              sessionStorage.setItem(CACHE_KEY, JSON.stringify(combinedDocs.slice(0, 100)));
              sessionStorage.setItem(CACHE_TIME_KEY, Date.now().toString());
            } catch (_) {}
          }).catch(() => {});

          if (combinedDocs.length === 0) {
            await blendPromise;
          }
        }
      } catch (err) {
        console.error('Failed to load portal news:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadPortalNews();
    return () => {
      isMounted = false;
    };
  }, [initialPostId, activeEditionState, language, editionVersion]);

  // 2. React to URL route changes (Back/Forward, direct URL entry, pushState)
  useEffect(() => {
    if (currentRoute.type === 'news') {
      const postId = currentRoute.id;
      if (selectedPost && selectedPost.id === postId) {
        const targetUrl = getNewsUrl(selectedPost);
        if (typeof window !== 'undefined' && window.location.pathname !== targetUrl && !window.location.pathname.endsWith(`--${postId}`)) {
          window.history.replaceState(null, '', targetUrl);
        }
        return;
      }
      const existing = allPosts.find((p) => p.id === postId);
      if (existing) {
        setSelectedPost(existing);
        const targetUrl = getNewsUrl(existing);
        if (typeof window !== 'undefined' && window.location.pathname !== targetUrl && !window.location.pathname.endsWith(`--${postId}`)) {
          window.history.replaceState(null, '', targetUrl);
        }
      } else {
        // Direct fetch across all 5 language collections + localAds for deep link resilience
        const activeColForDeepLink = getCollectionForEdition(
          activeEditionState,
          validateLanguageForState(activeEditionState, language)
        );
        const lookupCols = Array.from(new Set([activeColForDeepLink, ...ALL_NEWS_COLLECTIONS, 'localAds']));
        (async () => {
          for (const colName of lookupCols) {
            try {
              const snap = await getDoc(doc(db, colName, postId));
              if (snap.exists()) {
                const fetched = { id: snap.id, ...snap.data(), timestamp: getTs(snap.data()) } as NewsPost;
                setAllPosts((prev) => [fetched, ...prev.filter((p) => p.id !== fetched.id)]);
                setSelectedPost(fetched);
                const targetUrl = getNewsUrl(fetched);
                if (typeof window !== 'undefined' && window.location.pathname !== targetUrl && !window.location.pathname.endsWith(`--${postId}`)) {
                  window.history.replaceState(null, '', targetUrl);
                }
                break;
              }
            } catch (_) {}
          }
        })();
      }
    } else if (currentRoute.type === 'topic') {
      if (selectedPost) setSelectedPost(null);
      setSelectedCategory(currentRoute.topic);
      updatePageSeo({
        title: `${currentRoute.topic}`,
        description: `${currentRoute.topic} - Alfa News`,
        url: `https://alfanews.app/topic/${encodeURIComponent(currentRoute.topic)}`,
        type: 'website',
        language: langCode,
        category: currentRoute.topic,
        breadcrumbs: [
          { name: t(langCode, 'home_tab'), url: 'https://alfanews.app/' },
          { name: `#${currentRoute.topic}`, url: `https://alfanews.app/topic/${encodeURIComponent(currentRoute.topic)}` },
        ],
      });
    } else if (currentRoute.type === 'category') {
      if (selectedPost) setSelectedPost(null);
      setSelectedCategory(currentRoute.category);
      const localizedCat = getLocalizedCategoryLabel(currentRoute.category, langCode);
      updateCategorySeo(localizedCat, `/category/${currentRoute.slug}`, langCode);
    } else if (currentRoute.type === 'district') {
      if (selectedPost) setSelectedPost(null);
      setSelectedCategory(currentRoute.district);
      const localizedDist = getDistrictDisplayName(currentRoute.district, langCode);
      updateDistrictSeo(localizedDist, `/district/${encodeURIComponent(currentRoute.district)}`, langCode);
    } else if (currentRoute.type === 'classifieds') {
      if (selectedPost) setSelectedPost(null);
      setSelectedCategory('classifieds');
      updatePageSeo({
        title: 'Alfa Classifieds',
        description: 'Alfa Classifieds - Jobs, Real Estate, Vehicles, Electronics & Local Services.',
        url: 'https://alfanews.app/classifieds',
        type: 'website',
        language: langCode,
        category: 'classifieds',
      });
    } else if (currentRoute.type === 'home') {
      if (selectedPost) setSelectedPost(null);
      setSelectedCategory('all');
      updateHomeSeo(langCode);
    }
  }, [currentRoute, allPosts, selectedPost, langCode]);

  // 3. User Navigation Handlers (Updates Address Bar + SEO + View State)
  const handleSelectPost = useCallback((post: NewsPost) => {
    navigateTo(getNewsUrl(post));
    setSelectedPost(post);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handlePostHydrated = useCallback((fullPost: NewsPost) => {
    setAllPosts((prev) => {
      const idx = prev.findIndex((p) => p.id === fullPost.id);
      if (idx === -1) return [fullPost, ...prev];
      const next = [...prev];
      next[idx] = { ...next[idx], ...fullPost };
      return next;
    });
    setSelectedPost((prev) => (prev && prev.id === fullPost.id ? { ...prev, ...fullPost } : prev));
  }, []);

  const handleSelectCategory = useCallback((cat: string) => {
    if (cat === 'all') {
      navigateTo('/');
    } else if (cat === 'classifieds') {
      navigateTo('/classifieds');
    } else {
      navigateTo(`/category/${getCategorySlug(cat)}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectDistrict = useCallback((district: string, stateCode?: StateCode | string) => {
    const inferredState = resolveStateCode(stateCode) || resolveStateCode(district) || activeEditionState;
    setDistrictTab(inferredState);
    setActiveEditionState(inferredState);
    navigateTo(`/district/${encodeURIComponent(district)}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeEditionState]);

  const handleBackFromArticle = useCallback(() => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      navigateTo('/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleGoHome = useCallback(() => {
    navigateTo('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // 4. On-Demand Category / District Fetcher (Guarantees no category is empty)
  useEffect(() => {
    if (selectedCategory === 'all' || selectedCategory === 'classifieds' || selectedPost) return;

    let isMounted = true;
    async function fetchCategorySpecificNews() {
      try {
        const isBot = typeof navigator !== 'undefined' && 
          /bot|google|crawler|spider|robot|crawling|slurp|headless|puppeteer|bytespider|petalbot|semrush|ahrefs/i.test(navigator.userAgent || '');
        if (isBot) {
          return;
        }

        setCategoryLoading(true);
        setHasMoreCategory(true);
        const inferredCatState = resolveStateCode(selectedCategory) || activeEditionState;
        const editionCfg = EDITIONS[inferredCatState] || EDITIONS.AP;
        const effectiveCatLang = validateLanguageForState(
          inferredCatState,
          (String(language || editionCfg.primaryLanguage).toLowerCase() as LanguageCode)
        );
        const targetCollection = getCollectionForEdition(inferredCatState, effectiveCatLang);
        const newsRef = collection(db, targetCollection);
        let q: any = null;

        const isAp = selectedCategory === 'ఆంధ్రప్రదేశ్' || selectedCategory === 'ap';
        const isTs = selectedCategory === 'తెలంగాణ' || selectedCategory === 'ts';
        const isSpecialCat = isSpecialStoriesCategoryKey(selectedCategory);
        const isExpansionState = ALL_STATE_CODES.some(
          (sc) => sc !== 'AP' && sc !== 'TS' && (selectedCategory === sc || selectedCategory === EDITIONS[sc].name || selectedCategory === EDITIONS[sc].nativeName)
        );
        const isDistGroup = selectedCategory === 'జిల్లా వార్తలు' || selectedCategory === 'districts_menu';
        const selNormLower = selectedCategory.trim().replace(/-/g, ' ').replace(/\s+/g, ' ').toLowerCase();
        const matchedDist =
          ALL_DISTRICTS.find((d) => d.toLowerCase() === selNormLower) ||
          ALL_DISTRICTS.find((d) => isDistrictMatch(d, selectedCategory));
        const catTags = isSpecialCat ? ['స్పెషల్ స్టోరీస్', 'Deep Analysis'] : CATEGORY_QUERY_MAP[selectedCategory];

        // 🌐 ZERO-EGRESS EDGE CACHE (/api/feed?type=portal): Serve category/state/district slices from CDN first!
        const edgeRes = await fetchCachedPortalFeed({
          col: isAp || isTs ? 'news' : isExpansionState ? getCollectionForEdition(resolveStateCode(selectedCategory) || activeEditionState, effectiveCatLang) : isDistGroup ? getCollectionForEdition(districtTab, effectiveCatLang) : targetCollection,
          state: isAp ? 'AP' : isTs ? 'TS' : isDistGroup ? districtTab : isExpansionState ? (resolveStateCode(selectedCategory) || activeEditionState) : inferredCatState,
          district: matchedDist || null,
          categories: !isAp && !isTs && !isExpansionState && !matchedDist && !isDistGroup && catTags?.length ? catTags : null,
          stateOnly: isAp || isTs || isExpansionState || isDistGroup,
          limit: isSpecialCat ? 35 : 20,
        });
        if (isMounted && edgeRes && edgeRes.posts.length > 0) {
          mergePosts(edgeRes.posts);
          const hasEditionMatch = isSpecialCat
            ? edgeRes.posts.some((p) => isSpecialStoryPost(p) && isPostAllowedForState(p, activeEditionState))
            : true;
          if (hasEditionMatch) {
            return;
          }
        }

        if (isAp) {
          try {
            const snapAp = await getDocs(
              query(
                collection(db, 'news'),
                where('approved', '==', true),
                where('state', 'in', ['AP', 'Andhra Pradesh', 'Andhra']),
                orderBy('timestamp', 'desc'),
                limit(20)
              )
            );
            if (isMounted && snapAp && !snapAp.empty) {
              const fetched: NewsPost[] = snapAp.docs.map((d: any) => ({
                id: d.id,
                ...d.data(),
                timestamp: getTs(d.data()),
              } as NewsPost));
              mergePosts(fetched);
            }
          } catch (err) {
            console.warn('AP query fallback:', err);
          }
        } else if (isTs) {
          try {
            const snapTs = await getDocs(
              query(
                collection(db, 'news'),
                where('approved', '==', true),
                where('state', 'in', ['TS', 'Telangana', 'TG']),
                orderBy('timestamp', 'desc'),
                limit(20)
              )
            );
            if (isMounted && snapTs && !snapTs.empty) {
              const fetched: NewsPost[] = snapTs.docs.map((d: any) => ({
                id: d.id,
                ...d.data(),
                timestamp: getTs(d.data()),
              } as NewsPost));
              mergePosts(fetched);
            }
          } catch (err) {
            console.warn('TS query fallback:', err);
          }
        } else if (isExpansionState) {
          const stCode = resolveStateCode(selectedCategory) || activeEditionState;
          const stEd = EDITIONS[stCode];
          const stCol = getCollectionForEdition(stCode, stEd.primaryLanguage);
          q = query(
            collection(db, stCol),
            where('approved', '==', true),
            where('state', 'in', getStateFirestoreAliases(stCode).slice(0, 10)),
            orderBy('timestamp', 'desc'),
            limit(20)
          );
        } else if (matchedDist) {
          const distState = resolveStateCode(matchedDist) || activeEditionState;
          const distCol = getCollectionForEdition(distState, EDITIONS[distState].primaryLanguage);
          const distAliases = getDistrictFirestoreValues(matchedDist);
          q = distAliases.length > 1
            ? query(
                collection(db, distCol),
                where('approved', '==', true),
                where('district', 'in', distAliases),
                orderBy('timestamp', 'desc'),
                limit(20)
              )
            : query(
                collection(db, distCol),
                where('approved', '==', true),
                where('district', '==', matchedDist),
                orderBy('timestamp', 'desc'),
                limit(20)
              );
        } else if (isDistGroup) {
          const tabCol = getCollectionForEdition(districtTab, EDITIONS[districtTab].primaryLanguage);
          q = query(
            collection(db, tabCol),
            where('approved', '==', true),
            where('state', 'in', getStateFirestoreAliases(districtTab).slice(0, 10)),
            orderBy('timestamp', 'desc'),
            limit(20)
          );
        } else if (isSpecialCat) {
          let foundForEdition = false;
          try {
            const snapSpecial = await getDocs(
              query(
                newsRef,
                where('approved', '==', true),
                where('categories', 'array-contains-any', ['స్పెషల్ స్టోరీస్', 'Deep Analysis']),
                orderBy('timestamp', 'desc'),
                limit(30)
              )
            );
            if (isMounted && snapSpecial && !snapSpecial.empty) {
              const fetched: NewsPost[] = snapSpecial.docs.map((d: any) => ({
                id: d.id,
                ...d.data(),
                timestamp: getTs(d.data()),
              } as NewsPost));
              mergePosts(fetched);
              foundForEdition = fetched.some((p) => isSpecialStoryPost(p) && isPostAllowedForState(p, activeEditionState));
            }
          } catch (err) {
            console.warn('Special stories composite query fallback:', err);
          }

          // Index-free bounded fallback for legacy/manual special stories or missing state tags
          if (isMounted && !foundForEdition) {
            try {
              const snapFlag = await getDocs(
                query(newsRef, where('isSpecialStory', '==', true), limit(40))
              );
              if (isMounted && snapFlag && !snapFlag.empty) {
                const fetched: NewsPost[] = snapFlag.docs
                  .map((d: any) => ({
                    id: d.id,
                    ...d.data(),
                    timestamp: getTs(d.data()),
                  } as NewsPost))
                  .filter((p: NewsPost) => p.approved !== false);
                mergePosts(fetched);
              }
            } catch (err) {
              console.warn('Special stories flag fallback:', err);
            }
          }
        } else if (catTags && catTags.length > 0) {
          const results = await Promise.allSettled(
            catTags.map((tag) =>
              getDocs(
                query(
                  newsRef,
                  where('approved', '==', true),
                  where('categories', 'array-contains', tag),
                  orderBy('timestamp', 'desc'),
                  limit(20)
                )
              )
            )
          );
          if (isMounted) {
            results.forEach((res) => {
              if (res.status === 'fulfilled' && res.value && !res.value.empty) {
                const fetched: NewsPost[] = res.value.docs.map((d: any) => ({
                  id: d.id,
                  ...d.data(),
                  timestamp: getTs(d.data()),
                } as NewsPost));
                mergePosts(fetched);
              }
            });
          }
        }

        if (q) {
          let snap = await getDocs(q);
          if (isMounted && (!snap || snap.empty) && matchedDist) {
            const distState = resolveStateCode(matchedDist) || activeEditionState;
            const distCol = getCollectionForEdition(distState, EDITIONS[distState].primaryLanguage);
            const distAliases = getDistrictFirestoreValues(matchedDist);
            snap = await getDocs(
              query(
                collection(db, distCol),
                where('approved', '==', true),
                where('categories', 'array-contains-any', distAliases),
                orderBy('timestamp', 'desc'),
                limit(20)
              )
            ).catch(() => snap);
            if (isMounted && (!snap || snap.empty)) {
              const stAliases = getStateFirestoreAliases(distState).slice(0, 10);
              snap = await getDocs(
                stAliases.length > 0
                  ? query(
                      collection(db, distCol),
                      where('approved', '==', true),
                      where('state', 'in', stAliases),
                      orderBy('timestamp', 'desc'),
                      limit(60)
                    )
                  : query(
                      collection(db, distCol),
                      where('approved', '==', true),
                      orderBy('timestamp', 'desc'),
                      limit(60)
                    )
              ).catch(() => snap);
            }
          }
          if (isMounted && snap && !snap.empty) {
            const fetchedPosts: NewsPost[] = snap.docs.map((d: any) => {
              const data = d.data();
              return {
                id: d.id,
                ...data,
                timestamp: getTs(data),
              } as NewsPost;
            });
            mergePosts(fetchedPosts);
          }
        }
      } catch (e) {
        console.warn('On-demand category fetch failed (using local posts):', e);
      } finally {
        if (isMounted) {
          setLoadedCategoryKey(selectedCategory);
          setCategoryLoading(false);
        }
      }
    }

    fetchCategorySpecificNews();
    return () => {
      isMounted = false;
    };
  }, [selectedCategory, selectedPost, districtTab, activeEditionState, language, mergePosts]);

  // Unified Display Edition State: when opening a shared article from another state directly,
  // display that article's own state in header/ticker/sidebar/footer without mutating the user's saved edition.
  const displayedEditionState: StateCode = useMemo(() => {
    if (selectedPost) {
      const postState = detectPostStateCode(selectedPost);
      if (postState) return postState;
    }
    return activeEditionState;
  }, [selectedPost, activeEditionState]);

  // Strict State-Isolated Pool for Homepage, Ticker, Slider, Sidebar & Common Categories
  // Own state's news + common/universal categories (National, International, Cinema, Sports, etc.); NEVER other states' news.
  const stateFilteredPosts = useMemo(() => {
    return allPosts.filter((p) => isPostAllowedForState(p, activeEditionState));
  }, [allPosts, activeEditionState]);

  const displayedStatePosts = useMemo(() => {
    if (displayedEditionState === activeEditionState) return stateFilteredPosts;
    return allPosts.filter((p) => isPostAllowedForState(p, displayedEditionState));
  }, [allPosts, activeEditionState, displayedEditionState, stateFilteredPosts]);

  // 5. Filtered Posts for Category View
  const categoryPosts = useMemo(() => {
    const explicitStateSelected = resolveStateCode(selectedCategory);
    const basePool = explicitStateSelected
      ? allPosts.filter((p) => isPostAllowedForState(p, explicitStateSelected))
      : stateFilteredPosts;
    return filterPostsByCategory(basePool, selectedCategory);
  }, [allPosts, stateFilteredPosts, selectedCategory]);

  // Load More handler for Category View (Pagination through database)
  const handleLoadMoreCategory = useCallback(async () => {
    if (loadingMoreCategory || !hasMoreCategory || !categoryPosts.length) return;
    setLoadingMoreCategory(true);
    try {
      const oldestPost = categoryPosts[categoryPosts.length - 1];
      const oldestTs = oldestPost?.timestamp || Date.now();
      const catStateCode = resolveStateCode(selectedCategory) || activeEditionState;
      const targetCol = getCollectionForEdition(catStateCode, EDITIONS[catStateCode]?.primaryLanguage);
      const newsRef = collection(db, targetCol);

      const isAp = selectedCategory === 'ఆంధ్రప్రదేశ్' || selectedCategory === 'ap';
      const isTs = selectedCategory === 'తెలంగాణ' || selectedCategory === 'ts';
      const isSpecialCat = isSpecialStoriesCategoryKey(selectedCategory);
      const isExpansionState = ALL_STATE_CODES.some(
        (sc) => sc !== 'AP' && sc !== 'TS' && (selectedCategory === sc || selectedCategory === EDITIONS[sc].name || selectedCategory === EDITIONS[sc].nativeName)
      );
      const selNormLower = selectedCategory.trim().replace(/-/g, ' ').replace(/\s+/g, ' ').toLowerCase();
      const matchedDist =
        ALL_DISTRICTS.find((d) => d.toLowerCase() === selNormLower) ||
        ALL_DISTRICTS.find((d) => isDistrictMatch(d, selectedCategory));
      const catTags = isSpecialCat ? ['స్పెషల్ స్టోరీస్', 'Deep Analysis'] : CATEGORY_QUERY_MAP[selectedCategory];

      let fetched: NewsPost[] = [];

      // 🌐 ZERO-EGRESS EDGE CACHE (/api/feed?type=portal): Paginate via CDN before touching Firestore
      const edgeCat = await fetchCachedPortalFeed({
        col: targetCol,
        state: isAp ? 'AP' : isTs ? 'TS' : catStateCode,
        district: matchedDist || null,
        categories: !isAp && !isTs && !isExpansionState && !matchedDist && catTags?.length ? catTags : null,
        stateOnly: isAp || isTs || isExpansionState,
        beforeMs: oldestTs,
        limit: isSpecialCat ? 35 : 30,
      });
      if (edgeCat && edgeCat.posts.length > 0) {
        mergePosts(edgeCat.posts);
        if (edgeCat.posts.length < 30) setHasMoreCategory(false);
        return;
      }

      if (isAp) {
        const snap = await getDocs(
          query(
            newsRef,
            where('approved', '==', true),
            where('state', 'in', ['AP', 'Andhra Pradesh', 'Andhra']),
            where('timestamp', '<', oldestTs),
            orderBy('timestamp', 'desc'),
            limit(30)
          )
        );
        fetched = snap.docs.map((d: any) => ({ id: d.id, ...d.data(), timestamp: getTs(d.data()) } as NewsPost));
      } else if (isTs) {
        const snap = await getDocs(
          query(
            newsRef,
            where('approved', '==', true),
            where('state', 'in', ['TS', 'Telangana', 'TG']),
            where('timestamp', '<', oldestTs),
            orderBy('timestamp', 'desc'),
            limit(30)
          )
        );
        fetched = snap.docs.map((d: any) => ({ id: d.id, ...d.data(), timestamp: getTs(d.data()) } as NewsPost));
      } else if (isExpansionState) {
        const expState = resolveStateCode(selectedCategory) || catStateCode;
        const snap = await getDocs(
          query(
            newsRef,
            where('approved', '==', true),
            where('stateCode', '==', expState),
            where('timestamp', '<', oldestTs),
            orderBy('timestamp', 'desc'),
            limit(30)
          )
        );
        fetched = snap.docs.map((d: any) => ({ id: d.id, ...d.data(), timestamp: getTs(d.data()) } as NewsPost));
      } else if (matchedDist) {
        const distAliases = getDistrictFirestoreValues(matchedDist);
        const snap = await getDocs(
          distAliases.length > 1
            ? query(
                newsRef,
                where('approved', '==', true),
                where('district', 'in', distAliases),
                where('timestamp', '<', oldestTs),
                orderBy('timestamp', 'desc'),
                limit(30)
              )
            : query(
                newsRef,
                where('approved', '==', true),
                where('district', '==', matchedDist),
                where('timestamp', '<', oldestTs),
                orderBy('timestamp', 'desc'),
                limit(30)
              )
        );
        fetched = snap.docs.map((d: any) => ({ id: d.id, ...d.data(), timestamp: getTs(d.data()) } as NewsPost));
      } else if (isSpecialCat) {
        const snap = await getDocs(
          query(
            newsRef,
            where('approved', '==', true),
            where('categories', 'array-contains-any', ['స్పెషల్ స్టోరీస్', 'Deep Analysis']),
            where('timestamp', '<', oldestTs),
            orderBy('timestamp', 'desc'),
            limit(30)
          )
        );
        fetched = snap.docs.map((d: any) => ({ id: d.id, ...d.data(), timestamp: getTs(d.data()) } as NewsPost));
      } else if (catTags && catTags.length > 0) {
        const primaryTag = catTags[0];
        const snap = await getDocs(
          query(
            newsRef,
            where('approved', '==', true),
            where('categories', 'array-contains', primaryTag),
            where('timestamp', '<', oldestTs),
            orderBy('timestamp', 'desc'),
            limit(30)
          )
        );
        fetched = snap.docs.map((d: any) => ({ id: d.id, ...d.data(), timestamp: getTs(d.data()) } as NewsPost));
      } else {
        const snap = await getDocs(
          query(
            newsRef,
            where('approved', '==', true),
            where('timestamp', '<', oldestTs),
            orderBy('timestamp', 'desc'),
            limit(30)
          )
        );
        fetched = snap.docs.map((d: any) => ({ id: d.id, ...d.data(), timestamp: getTs(d.data()) } as NewsPost));
      }

      if (fetched.length > 0) {
        mergePosts(fetched);
        if (fetched.length < 30) setHasMoreCategory(false);
      } else {
        setHasMoreCategory(false);
      }
    } catch (err) {
      console.error('Failed to load more category posts:', err);
      setHasMoreCategory(false);
    } finally {
      setLoadingMoreCategory(false);
    }
  }, [activeEditionState, categoryPosts, hasMoreCategory, loadingMoreCategory, mergePosts, selectedCategory]);

  // Load More handler for Homepage Feed (Pagination through database)
  const handleLoadMoreHome = useCallback(async () => {
    if (loadingMoreHome || !hasMoreHome || !allPosts.length) return;
    setLoadingMoreHome(true);
    try {
      const oldestPost = allPosts[allPosts.length - 1];
      const oldestTs = oldestPost?.timestamp || Date.now();
      const activeCol = getCollectionForEdition(
        activeEditionState,
        validateLanguageForState(activeEditionState, language)
      );

      // 🌐 ZERO-EGRESS EDGE CACHE (/api/feed?type=portal): Paginate homepage via CDN before touching Firestore
      const edgeMore = await fetchCachedPortalFeed({
        col: activeCol,
        state: activeEditionState,
        beforeMs: oldestTs,
        limit: 35,
      });
      if (edgeMore && edgeMore.posts.length > 0) {
        mergePosts(edgeMore.posts);
        if (edgeMore.posts.length < 35) setHasMoreHome(false);
        return;
      }

      const newsRef = collection(db, activeCol);

      const snap = await getDocs(
        query(
          newsRef,
          where('approved', '==', true),
          where('timestamp', '<', oldestTs),
          orderBy('timestamp', 'desc'),
          limit(50)
        )
      );

      if (!snap.empty) {
        const fetched: NewsPost[] = snap.docs.map((d: any) => ({
          id: d.id,
          ...d.data(),
          timestamp: getTs(d.data()),
        } as NewsPost));
        mergePosts(fetched);
        if (snap.docs.length < 50) setHasMoreHome(false);
      } else {
        setHasMoreHome(false);
      }
    } catch (err) {
      console.error('Failed to load more home posts:', err);
      setHasMoreHome(false);
    } finally {
      setLoadingMoreHome(false);
    }
  }, [activeEditionState, allPosts, hasMoreHome, loadingMoreHome, mergePosts]);

  // Main Top Headlines for Homepage Slider (excludes mandal news & other states' news, prioritizes active state + universal/breaking)
  const mainTopPosts = useMemo(() => {
    const topPosts = stateFilteredPosts.filter((p) => {
      const pAny = p as any;
      const isMandalNews = Boolean(p.mandal || pAny.assignedMandal);
      if (isMandalNews) return false;

      const isBreaking = pAny.isBreaking === true || pAny.isFlash === true;
      const postState = detectPostStateCode(p);
      const isActiveState = postState === activeEditionState;
      const isUniversal =
        isActiveState ||
        p.category === 'జాతీయం' ||
        p.category === 'రాజకీయం' ||
        p.category === 'సినిమా' ||
        p.category === 'Politics' ||
        p.category === 'National' ||
        p.category === 'Cinema' ||
        p.category === 'Crime' ||
        p.category === 'Sports' ||
        p.category === 'Business';
      const isSpecial = isSpecialStoryPost(p);

      return isBreaking || isUniversal || isSpecial;
    });

    return topPosts.length >= 3 ? topPosts.slice(0, 8) : stateFilteredPosts.slice(0, 8);
  }, [stateFilteredPosts, activeEditionState]);

  // Search filter (respects state isolation)
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return stateFilteredPosts.filter((p) => {
      const hAll = `${p.headline?.telugu || ''} ${p.headline?.hi || ''} ${p.headline?.pa || ''} ${p.headline?.gu || ''} ${p.headline?.local || ''} ${p.headline?.english || ''}`.toLowerCase();
      const cAll = `${p.content?.telugu || ''} ${p.content?.hi || ''} ${p.content?.pa || ''} ${p.content?.gu || ''} ${p.content?.local || ''} ${p.content?.english || ''}`.toLowerCase();
      const loc = p.location?.toLowerCase() || '';
      return hAll.includes(q) || cAll.includes(q) || loc.includes(q);
    });
  }, [stateFilteredPosts, searchQuery]);

  // Section Buckets for Homepage (Active State ONLY + Common Categories)
  const activeStateSectionTitle = useMemo(() => {
    if (activeEditionState === 'AP') return t(langCode, 'andhra_pradesh');
    if (activeEditionState === 'TS') return t(langCode, 'telangana');
    const ed = EDITIONS[activeEditionState];
    return `${ed.nativeName} (${ed.name})`;
  }, [activeEditionState, langCode]);
  const activeStateCategoryKey = useMemo(() => {
    if (activeEditionState === 'AP') return 'ఆంధ్రప్రదేశ్';
    if (activeEditionState === 'TS') return 'తెలంగాణ';
    return activeEditionState;
  }, [activeEditionState]);
  const activeStatePosts = useMemo(
    () => filterPostsByCategory(stateFilteredPosts, activeStateCategoryKey),
    [stateFilteredPosts, activeStateCategoryKey]
  );
  const nationalPosts = useMemo(() => filterPostsByCategory(stateFilteredPosts, 'జాతీయం'), [stateFilteredPosts]);
  const politicsPosts = useMemo(() => filterPostsByCategory(stateFilteredPosts, 'రాజకీయం'), [stateFilteredPosts]);
  const cinemaPosts = useMemo(() => filterPostsByCategory(stateFilteredPosts, 'సినిమా'), [stateFilteredPosts]);
  const sportsPosts = useMemo(() => filterPostsByCategory(stateFilteredPosts, 'క్రీడలు'), [stateFilteredPosts]);

  return (
    <div className={`min-h-screen bg-[#f8fafc] text-gray-900 flex flex-col ${bodyFont} selection:bg-red-100 selection:text-red-900`}>
      {/* 1. PORTAL HEADER */}
      <PortalHeader
        currentUser={currentUser}
        language={language}
        activeState={displayedEditionState}
        isRegionLocked={isRegionLocked}
        onOpenRegionSetup={onOpenRegionSetup}
        onLoginClick={onLoginClick}
        onAdminClick={onAdminClick}
        selectedCategory={selectedCategory}
        selectedDistrict={ALL_DISTRICTS.includes(selectedCategory) ? selectedCategory : undefined}
        onSelectCategory={handleSelectCategory}
        onSearchClick={() => setShowSearchModal(true)}
        onOpenClassifieds={() => handleSelectCategory('classifieds')}
        onSelectDistrict={handleSelectDistrict}
      />

      {/* 2. BREAKING NEWS TICKER */}
      <BreakingNewsTicker posts={displayedStatePosts} language={langCode} onSelectPost={handleSelectPost} />

      {/* 3. MAIN PORTAL CONTAINER */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex-1 w-full">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-10 h-10 text-red-600 animate-spin" />
            <p className={`${headlineFont} text-lg text-gray-700`}>{t(langCode, 'news_preparing')}</p>
          </div>
        ) : selectedPost ? (
          /* ======================================================= */
          /* 3A. IN-BODY ARTICLE VIEW (With Right Sidebar)           */
          /* ======================================================= */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fade-in">
            <div className="lg:col-span-8">
              <ArticleViewPage
                post={selectedPost}
                language={langCode}
                currentUser={currentUser}
                onBack={handleBackFromArticle}
                onSelectRelatedPost={handleSelectPost}
                onPostHydrated={handlePostHydrated}
                relatedPosts={displayedStatePosts.filter((p) => p.id !== selectedPost.id).slice(0, 6)}
              />
            </div>
            <div className="lg:col-span-4 sticky top-28 hidden lg:block">
              <Sidebar
                posts={displayedStatePosts}
                language={langCode}
                activeState={displayedEditionState}
                onSelectPost={handleSelectPost}
              />
            </div>
          </div>
        ) : selectedCategory === 'classifieds' ? (
          /* ======================================================= */
          /* 3B. CLASSIFIEDS VIEW (FULL PORTAL FRAME)                */
          /* ======================================================= */
          <div className={`animate-fade-in ${bodyFont} space-y-6`}>
            <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm flex items-center justify-between">
              <div>
                <div className={`text-xs text-red-600 ${headlineFont} mb-1`}>{t(langCode, 'app_name')} • {t(langCode, 'classifieds_tab')}</div>
                <h1 className={`${headlineFont} text-2xl sm:text-3xl text-gray-950`}>{t(langCode, 'classifieds_tab')}</h1>
              </div>
              <button
                onClick={handleGoHome}
                className={`bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs ${headlineFont} px-4 py-2 rounded-xl transition-colors flex items-center gap-1.5`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t(langCode, 'home_tab')}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-8 bg-white p-4 sm:p-6 rounded-2xl border border-gray-200 shadow-sm">
                <Classifieds />
              </div>
              <div className="lg:col-span-4 sticky top-28">
                <Sidebar posts={stateFilteredPosts} language={langCode} activeState={activeEditionState} onSelectPost={handleSelectPost} />
              </div>
            </div>
          </div>
        ) : selectedCategory !== 'all' ? (
          /* ======================================================= */
          /* 3C. CATEGORY & DISTRICT VIEW (Slider + Grid + Sidebar)   */
          /* ======================================================= */
          <div className={`animate-fade-in ${bodyFont} space-y-8`}>
            {/* Category Top Headlines Slider & Side Hot News */}
            {categoryPosts.length >= 3 && (
              <HeadlinesSlider
                posts={categoryPosts}
                language={langCode}
                onSelectPost={handleSelectPost}
              />
            )}

            {/* 12-Column Grid: Left 8 Cols (News Grid) + Right 4 Cols (Sidebar) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-8">
                {categoryPosts.length > 0 ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
                    {categoryPosts.slice(categoryPosts.length >= 3 ? 7 : 0).map((post) => {
                      const postLang = langCode;
                      const hLine = getLocalizedText(post.headline, postLang);
                      const bodySnippet = getLocalizedText(post.content, postLang) || getLocalizedText(post.fullStory, postLang);
                      const img = getPortalImageUrl(post.mediaUrl || post.mediaUrls?.[0], 640, FALLBACK_NEWS_IMAGE);
                      return (
                        <div
                          key={post.id}
                          onClick={() => handleSelectPost(post)}
                          className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all group cursor-pointer flex flex-col justify-between"
                        >
                          <div>
                            {/* 16:9 Thumbnail */}
                            <div className="relative aspect-[16/9] w-full overflow-hidden bg-gray-100">
                              <img
                                src={img}
                                alt={hLine}
                                className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                                onError={(e: any) => {
                                  e.target.src = FALLBACK_NEWS_IMAGE;
                                }}
                              />
                            </div>

                            <div className="p-4">
                              <div className={`flex items-center gap-2 text-xs text-gray-500 ${bodyFont} mb-1`}>
                                <span>{formatRelativeTime(post.timestamp, langCode)}</span>
                                {post.location && (
                                  <>
                                    <span>•</span>
                                    <span className="truncate">{post.location}</span>
                                  </>
                                )}
                              </div>

                              <h3 className={`${getHeadlineFontClass(postLang)} text-base text-gray-900 group-hover:text-red-600 transition-colors line-clamp-2 leading-snug`}>
                                {hLine}
                              </h3>

                              <p className={`${getBodyFontClass(postLang)} text-xs sm:text-sm text-gray-600 line-clamp-2 mt-1.5 leading-relaxed`}>
                                {bodySnippet}
                              </p>
                            </div>
                          </div>

                          <div className="px-4 pb-3">
                            <span className={`text-xs ${headlineFont} text-red-600 group-hover:underline`}>
                              {t(langCode, 'read_full_story')} →
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                    {categoryPosts.length > 0 && (
                      <PortalAdBanner
                        slot="7964147976"
                        format="auto"
                        variant="in-feed"
                        className="my-6"
                      />
                    )}

                    {categoryPosts.length > 0 && hasMoreCategory && (
                      <div className="mt-8 text-center">
                        <button
                          onClick={handleLoadMoreCategory}
                          disabled={loadingMoreCategory}
                          className={`inline-flex items-center gap-2 bg-white hover:bg-red-50 text-red-600 hover:text-red-700 ${headlineFont} px-7 py-3 rounded-2xl border border-red-200 shadow-sm hover:shadow transition-all text-sm active:scale-95 disabled:opacity-60`}
                        >
                          {loadingMoreCategory ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin text-red-600" />
                              {t(langCode, 'more_news')}
                            </>
                          ) : (
                            <>
                              {t(langCode, 'load_more_news')} ↓
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="py-16 text-center text-gray-500 bg-white rounded-2xl border border-gray-200">
                    {categoryLoading || loadedCategoryKey !== selectedCategory ? (
                      <div className="flex flex-col items-center gap-2">
                        <Loader2 className="w-8 h-8 text-red-600 animate-spin" />
                        <p className={`${headlineFont} text-base`}>{t(langCode, 'news_preparing')}</p>
                      </div>
                    ) : (
                      <>
                        <p className={`${headlineFont} text-base`}>
                          {t(langCode, 'no_news_category')}
                        </p>
                        <button
                          onClick={handleGoHome}
                          className={`mt-3 text-sm text-red-600 ${headlineFont} hover:underline`}
                        >
                          {t(langCode, 'back_to_home')}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Right 4 Cols: Sidebar */}
              <div className="lg:col-span-4 sticky top-28">
                <Sidebar
                  posts={stateFilteredPosts}
                  language={langCode}
                  activeState={activeEditionState}
                  onSelectPost={handleSelectPost}
                />
              </div>
            </div>
          </div>
        ) : (
          /* ======================================================= */
          /* 3D. HOMEPAGE FULL PORTAL VIEW                           */
          /* ======================================================= */
          <div className={`space-y-8 ${bodyFont}`}>
            {/* 1. TOP HEADLINES SLIDER & HOT NEWS (Main top news only) */}
            <HeadlinesSlider
              posts={mainTopPosts}
              language={langCode}
              onSelectPost={handleSelectPost}
            />

            {/* 2. SPECIAL STORIES HIGHLIGHT SECTION (Only renders if special stories exist) */}
            <SpecialStoriesSection
              posts={stateFilteredPosts}
              language={langCode}
              onSelectPost={handleSelectPost}
            />

            {/* 3. MAIN CONTENT (Left 8 Cols) & SIDEBAR (Right 4 Cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* LEFT COLUMN: Category Sections (8 Cols) */}
              <div className="lg:col-span-8 space-y-8">
                {/* Active Selected State News ONLY (Zero cross-state leak!) */}
                <CategorySection
                  title={activeStateSectionTitle}
                  categoryKey={activeStateCategoryKey}
                  posts={activeStatePosts}
                  language={langCode}
                  onSelectPost={handleSelectPost}
                  onViewMore={handleSelectCategory}
                />

                {/* National (Common for all users) */}
                {nationalPosts.length > 0 && (
                  <CategorySection
                    title={t(langCode, 'national')}
                    categoryKey="జాతీయం"
                    posts={nationalPosts}
                    language={langCode}
                    onSelectPost={handleSelectPost}
                    onViewMore={handleSelectCategory}
                  />
                )}

                {/* Politics & National */}
                <CategorySection
                  title={t(langCode, 'politics_national')}
                  categoryKey="రాజకీయం"
                  posts={politicsPosts}
                  language={langCode}
                  onSelectPost={handleSelectPost}
                  onViewMore={handleSelectCategory}
                />

                {/* Cinema & Entertainment */}
                <CategorySection
                  title={t(langCode, 'cinema_entertainment')}
                  categoryKey="సినిమా"
                  posts={cinemaPosts}
                  language={langCode}
                  onSelectPost={handleSelectPost}
                  onViewMore={handleSelectCategory}
                />

                {/* Sports */}
                <CategorySection
                  title={t(langCode, 'sports_other')}
                  categoryKey="క్రీడలు"
                  posts={sportsPosts}
                  language={langCode}
                  onSelectPost={handleSelectPost}
                  onViewMore={handleSelectCategory}
                />

                {hasMoreHome && (
                  <div className="pt-4 text-center">
                    <button
                      onClick={handleLoadMoreHome}
                      disabled={loadingMoreHome}
                      className={`inline-flex items-center gap-2 bg-white hover:bg-red-50 text-red-600 ${headlineFont} px-7 py-3 rounded-2xl border border-red-200 shadow-sm hover:shadow transition-all text-sm active:scale-95 disabled:opacity-60`}
                    >
                      {loadingMoreHome ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-red-600" />
                          {t(langCode, 'more_news')}
                        </>
                      ) : (
                        <>
                          {t(langCode, 'load_more_news')} ↓
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: Sidebar (Weather, Cartoons, Poll, Trending) (4 Cols) */}
              <div className="lg:col-span-4 sticky top-28">
                <Sidebar
                  posts={stateFilteredPosts}
                  language={langCode}
                  activeState={activeEditionState}
                  onSelectPost={handleSelectPost}
                />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* 4. SEARCH MODAL */}
      {showSearchModal && (
        <div
          className={`fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center p-4 pt-16 sm:pt-24 animate-fade-in ${bodyFont}`}
          onClick={() => setShowSearchModal(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-gray-200 pb-3">
              <Search className="w-5 h-5 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(langCode, 'search_placeholder')}
                autoFocus
                className={`w-full text-base ${headlineFont} outline-none text-gray-900`}
              />
              <button
                onClick={() => setShowSearchModal(false)}
                className="p-1 rounded-full hover:bg-gray-100 text-gray-500"
              >
                ✕
              </button>
            </div>

            {searchQuery && (
              <div className="mt-4 max-h-[60vh] overflow-y-auto divide-y divide-gray-100">
                {searchResults.length > 0 ? (
                  searchResults.map((post) => (
                    <div
                      key={post.id}
                      onClick={() => {
                        setShowSearchModal(false);
                        handleSelectPost(post);
                      }}
                      className="py-3 flex items-start gap-3 hover:bg-gray-50 p-2 rounded-xl cursor-pointer"
                    >
                      <div className="flex-1">
                        <h4 className={`${headlineFont} text-sm text-gray-900 leading-snug`}>
                          {getLocalizedText(post.headline, langCode)}
                        </h4>
                        <span className={`text-xs text-gray-500 ${bodyFont} mt-0.5 block`}>
                          {formatRelativeTime(post.timestamp, langCode)}
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className={`py-6 text-center text-gray-500 ${bodyFont} text-sm`}>
                    {t(langCode, 'no_news_category')}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. PORTAL FOOTER */}
      <PortalFooter
        language={langCode}
        activeState={displayedEditionState}
        isRegionLocked={isRegionLocked}
        onSelectCategory={handleSelectCategory}
        onOpenPolicyPage={(route) => onOpenPolicyPage(route)}
        onOpenClassifieds={() => handleSelectCategory('classifieds')}
      />
    </div>
  );
};

export default PortalHome;
