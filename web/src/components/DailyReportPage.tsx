import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { User, UserRole, type ReporterTrackingConfig } from '../types';
import { app, db } from '../services/firebase';
import {
  ALL_EDITIONS_LIST,
  getInchargeCollections,
  getLocalizedText,
  doesRecordMatchAssignedScope,
} from '../data/editions';
import * as _firestore from 'firebase/firestore';
import * as _functions from 'firebase/functions';
import {
  Calendar,
  Trash2,
  Edit2,
  X,
  ChevronLeft,
  ChevronRight,
  BarChart2,
  Users,
  Folder,
  Phone,
  MessageSquare,
  AlertTriangle,
  CheckCircle,
  Clock,
  Search,
  ArrowUpDown,
  Sparkles,
  ShieldAlert,
  UserMinus,
  Smartphone,
  UserCheck,
  UserPlus,
  Radio,
  RefreshCw,
  Eye,
  Activity,
  MapPin,
  Info,
} from 'lucide-react';
import {
  DEFAULT_TRACKING_CONFIG,
  extractCanonicalReporterMetrics,
  getIstDateKey,
  parseEpochMs,
} from '../utils/reporterTracking';
import {
  formatDisplayPhone,
  getClean10DigitPhone,
} from '../utils/reporterManagementHelpers';
import {
  REPORTER_QUERY_ROLES,
  computeDailyBreakdown,
  computeReporterAppOpenStats,
  computeTotalDailyAppOpens,
  deduplicatePosts,
  formatIstReadableDate,
  getIstDayRangeMs,
  getPostKey,
  getTodayIstDateKey,
  isEditorialDeskOrAdminRole,
  isMachineOrScraperId,
  isPublishedPost,
  isStaffReporterRole,
  resolvePostAuthorAttribution,
  resolvePostEditionBucket,
  resolvePrimaryCategory,
  shiftIstDateKey,
  type DistrictReporterStats,
  type NewsPostWithCollection,
} from '../utils/dailyReportHelpers';

const {
  collection,
  query,
  orderBy,
  getDocs,
  getDoc,
  doc,
  deleteDoc,
  updateDoc,
  Timestamp,
  where,
  limit,
  startAfter,
  getCountFromServer,
} = _firestore as any;
const { getFunctions, httpsCallable } = _functions as any;
const functions = getFunctions(app, 'asia-south1');

type PerformanceSortField =
  | 'joinedAt'
  | 'lastPostTimestamp'
  | 'district'
  | 'name'
  | 'totalNewsCount'
  | 'lastWeekNewsCount'
  | 'todayNewsCount'
  | 'daysInactive';

type PopupFilterType =
  | 'all'
  | 'reporters_all'
  | 'automation_all'
  | 'desk_citizen_all'
  | 'category'
  | 'edition'
  | 'reporter'
  | 'reporter_all_time';

interface DailyReportPageProps {
  onEditPost: (post: NewsPostWithCollection) => void;
  currentUser?: User;
}

const DailyReportPage: React.FC<DailyReportPageProps> = ({ onEditPost, currentUser }) => {
  const [activeTab, setActiveTab] = useState<'daily' | 'performance'>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIstDateKey());
  const [breakdownViewTab, setBreakdownViewTab] = useState<'categories' | 'editions'>('categories');

  const [posts, setPosts] = useState<NewsPostWithCollection[]>([]);
  const [extraUsersMap, setExtraUsersMap] = useState<Map<string, User>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Registered Human District Reporters Map & Stats
  const [reportersMap, setReportersMap] = useState<Map<string, User>>(new Map());
  const [allReportersStats, setAllReportersStats] = useState<DistrictReporterStats[]>([]);
  const [loadingReporters, setLoadingReporters] = useState(true);
  const [syncingStats, setSyncingStats] = useState(false);

  // Performance Tab Filters & Sorting
  const [performanceSearch, setPerformanceSearch] = useState('');
  const [selectedDistrictFilter, setSelectedDistrictFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'NEW' | 'DEADLINE' | 'CRITICAL' | 'ACTIVE_TODAY' | 'ACTIVE_WEEK' | 'ZERO_POSTS'
  >('ALL');
  const [sortField, setSortField] = useState<PerformanceSortField>('totalNewsCount');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Popup Modal State
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [popupTitle, setPopupTitle] = useState('');
  const [filteredPopupPosts, setFilteredPopupPosts] = useState<NewsPostWithCollection[]>([]);
  const [loadingPopupPosts, setLoadingPopupPosts] = useState(false);

  // App Usage & Activity State
  const [guestCount, setGuestCount] = useState<number>(0);
  const [subscriberCount, setSubscriberCount] = useState<number>(0);
  const [totalSubscribersCount, setTotalSubscribersCount] = useState<number>(0);
  const [newUsersCount, setNewUsersCount] = useState<number>(0);
  const [loadingUsageStats, setLoadingUsageStats] = useState<boolean>(false);
  const [usageStatsError, setUsageStatsError] = useState<string>('');
  const [usageLastRefreshed, setUsageLastRefreshed] = useState<string>('');

  // Reporter App Open Tracker Filters
  const [reporterOpenTab, setReporterOpenTab] = useState<'OPENED' | 'NOT_OPENED' | 'ALL'>('OPENED');
  const [reporterOpenSearch, setReporterOpenSearch] = useState<string>('');
  const [reporterOpenDistrict, setReporterOpenDistrict] = useState<string>('ALL');

  const todayIstDate = getTodayIstDateKey();
  const isSelectedDateToday = selectedDate === todayIstDate;

  // Helper: bounded paginated fetch for a day's approved posts on a single collection
  const fetchCollectionPublishedPostsForRange = useCallback(
    async (colName: string, startMs: number, endMs: number): Promise<NewsPostWithCollection[]> => {
      const results: NewsPostWithCollection[] = [];
      const PAGE_SIZE = 250;
      const MAX_DOCS = 1500;

      const runPaginatedRange = async (startBound: any, endBound: any) => {
        let lastDoc: any = null;
        let fetchedCount = 0;
        while (fetchedCount < MAX_DOCS) {
          const remaining = Math.min(PAGE_SIZE, MAX_DOCS - fetchedCount);
          const constraints: any[] = [
            where('approved', '==', true),
            where('timestamp', '>=', startBound),
            where('timestamp', '<=', endBound),
            orderBy('timestamp', 'desc'),
            limit(remaining),
          ];
          if (lastDoc) constraints.push(startAfter(lastDoc));
          const snap = await getDocs(query(collection(db, colName), ...constraints));
          if (!snap || snap.empty) break;
          snap.docs.forEach((d: any) => {
            const data = d.data();
            const tsMs = parseEpochMs(data.timestamp) ?? parseEpochMs(data.createdAt) ?? startMs;
            results.push({
              id: d.id,
              collectionName: colName,
              ...data,
              timestamp: tsMs,
            } as NewsPostWithCollection);
          });
          fetchedCount += snap.docs.length;
          lastDoc = snap.docs[snap.docs.length - 1];
          if (snap.docs.length < remaining) break;
        }
      };

      const promises: Promise<void>[] = [];
      if (Timestamp) {
        promises.push(
          runPaginatedRange(Timestamp.fromMillis(startMs), Timestamp.fromMillis(endMs)).catch((err) => {
            console.warn(`[DailyReport] Timestamp range query failed on ${colName}:`, err?.message);
          })
        );
      }
      // Also query numeric ms timestamps (disjoint type in Firestore, zero overlap)
      promises.push(
        runPaginatedRange(startMs, endMs).catch((err) => {
          console.warn(`[DailyReport] Numeric timestamp range query failed on ${colName}:`, err?.message);
        })
      );

      await Promise.all(promises);
      return results;
    },
    []
  );

  // 1. Fetch Registered Reporters & Canonical Performance Metrics
  const fetchRegisteredReporters = useCallback(async () => {
    setLoadingReporters(true);
    try {
      let trackingCfg: ReporterTrackingConfig = DEFAULT_TRACKING_CONFIG;
      try {
        const cfgSnap = await getDoc(doc(db, 'settings', 'reporterTracking'));
        if (cfgSnap.exists()) {
          trackingCfg = { ...DEFAULT_TRACKING_CONFIG, ...cfgSnap.data() };
        }
      } catch {
        // Use default config if settings doc is unreadable
      }

      const snap = await getDocs(
        query(collection(db, 'users'), where('role', 'in', REPORTER_QUERY_ROLES), limit(500))
      );

      const rMap = new Map<string, User>();
      const reportersList: User[] = [];

      snap.docs.forEach((docSnap: any) => {
        const uData = { id: docSnap.id, ...docSnap.data() } as User;
        if ((uData as any).suspended === true || (uData as any).previouslyDowngraded === true) return;
        if (isMachineOrScraperId(uData.id)) return;
        if (!doesRecordMatchAssignedScope(uData, currentUser)) return;

        rMap.set(docSnap.id, uData);
        if (uData.name) {
          const lower = uData.name.trim().toLowerCase();
          if (lower !== 'alfa news desk' && !rMap.has(`name:${lower}`)) {
            rMap.set(`name:${lower}`, uData);
          }
        }
        reportersList.push(uData);
      });

      setReportersMap(rMap);

      // Live IST today approved reporter posts overlay (so todayNewsCount is always live-accurate)
      const nowMs = Date.now();
      const todayKey = getTodayIstDateKey(nowMs);
      const { startMs: todayStartMs, endMs: todayEndMs } = getIstDayRangeMs(todayKey);
      const scopedCols = getInchargeCollections(currentUser);

      const todayColPosts = await Promise.all(
        scopedCols.map((colName) =>
          fetchCollectionPublishedPostsForRange(colName, todayStartMs, todayEndMs).catch(() => [])
        )
      );
      const allTodayPosts = deduplicatePosts(todayColPosts.flat()).filter((p) => isPublishedPost(p));

      const liveTodayCounts: Record<string, number> = {};
      const liveTodayLatestMs: Record<string, number> = {};
      for (const p of allTodayPosts) {
        const attr = resolvePostAuthorAttribution(p, rMap);
        if (attr.kind !== 'REPORTER' || !attr.reporterId) continue;
        liveTodayCounts[attr.reporterId] = (liveTodayCounts[attr.reporterId] || 0) + 1;
        const pTs = parseEpochMs(p.timestamp) ?? 0;
        if (pTs > (liveTodayLatestMs[attr.reporterId] || 0)) {
          liveTodayLatestMs[attr.reporterId] = pTs;
        }
      }

      const firstDays = Math.max(1, Number(trackingCfg.firstReminderDays || 3));
      const secondDays = Math.max(firstDays + 1, Number(trackingCfg.secondReminderDays || 7));
      const adminDays = Math.max(secondDays + 1, Number(trackingCfg.adminAlertDays || 10));

      const statsList: DistrictReporterStats[] = reportersList.map((u) => {
        const metrics = extractCanonicalReporterMetrics(u, nowMs, trackingCfg);
        const liveToday = liveTodayCounts[u.id] || 0;
        const liveLatest = liveTodayLatestMs[u.id] || null;

        const todayNewsCount = Math.max(metrics.todayNewsCount, liveToday);
        const lastWeekNewsCount = Math.max(metrics.lastWeekNewsCount, todayNewsCount);
        const last30DaysNewsCount = Math.max(metrics.last30DaysNewsCount, lastWeekNewsCount);
        const totalNewsCount = Math.max(metrics.totalNewsCount, last30DaysNewsCount);

        const lastPostTimestamp =
          liveLatest && metrics.lastPostTimestamp
            ? Math.max(liveLatest, metrics.lastPostTimestamp)
            : (liveLatest ?? metrics.lastPostTimestamp);

        const daysInactive = liveToday > 0 ? 0 : metrics.daysInactive;
        const exemptFromInactivity = (u as any).exemptFromInactivity === true;

        let deadlineStatus: DistrictReporterStats['deadlineStatus'] = 'NORMAL';
        if (totalNewsCount === 0 && metrics.isNewlyJoined) {
          deadlineStatus = 'NEW_NO_POSTS';
        } else if (totalNewsCount === 0 && !metrics.isNewlyJoined) {
          deadlineStatus = 'INACTIVE_ZERO';
        } else if (exemptFromInactivity || daysInactive <= 1) {
          deadlineStatus = 'ACTIVE';
        } else if (daysInactive < firstDays) {
          deadlineStatus = 'NORMAL';
        } else if (daysInactive < secondDays) {
          deadlineStatus = 'ATTENTION';
        } else if (daysInactive < adminDays) {
          deadlineStatus = 'APPROACHING_DEADLINE';
        } else {
          deadlineStatus = 'CRITICAL_DEADLINE';
        }

        const activeTs = parseEpochMs(u.lastActive) ?? parseEpochMs(u.lastLogin);
        const firstOpenTs = parseEpochMs((u as any).todayFirstOpen);
        const todayDate = (u as any).todayDate || null;
        const todayOpenCount = Number((u as any).todayOpenCount || 0);

        return {
          id: u.id,
          name: u.name || 'పేరు లేదు',
          phone: u.phone || (u as any).phoneNumber || '',
          role: u.role || UserRole.REPORTER,
          district: u.district || (u as any).targetDistrict || 'జిల్లా లేదు',
          mandal: (u as any).assignedMandal || (u as any).mandal || '',
          photoUrl: u.photoUrl,
          joinedAt: metrics.joinedAt,
          isNewlyJoined: metrics.isNewlyJoined,
          daysSinceJoined: metrics.daysSinceJoined,
          lastPostTimestamp,
          lastActiveTimestamp: activeTs,
          firstOpenTimestamp: firstOpenTs,
          todayOpenCount,
          todayDate,
          daysInactive,
          todayNewsCount,
          lastWeekNewsCount,
          last30DaysNewsCount,
          totalNewsCount,
          warningLevel: Number((u as any).warningLevel || 0),
          inProbation: (u as any).inProbation === true,
          exemptFromInactivity,
          inactivityStage: metrics.inactivityStage,
          deadlineStatus,
        };
      });

      setAllReportersStats(statsList);
    } catch (e: any) {
      console.error('Error fetching registered reporters:', e);
    } finally {
      setLoadingReporters(false);
    }
  }, [currentUser, fetchCollectionPublishedPostsForRange]);

  useEffect(() => {
    fetchRegisteredReporters();
  }, [fetchRegisteredReporters]);

  // 2. Fetch Published Posts for Selected IST Date across all scoped collections (paginated, no silent truncation)
  const fetchPostsForDay = useCallback(
    async (targetDate: string) => {
      setLoading(true);
      setError('');

      const { startMs, endMs } = getIstDayRangeMs(targetDate);

      try {
        const scopedCols = getInchargeCollections(currentUser);
        const colResults = await Promise.all(
          scopedCols.map((colName) => fetchCollectionPublishedPostsForRange(colName, startMs, endMs))
        );

        let fetched = deduplicatePosts(colResults.flat())
          .filter((post) => isPublishedPost(post))
          .filter((post) => getIstDateKey(post.timestamp) === targetDate)
          .filter((post) => doesRecordMatchAssignedScope(post as any, currentUser));

        fetched.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setPosts(fetched);
      } catch (e: any) {
        console.error('Critical error loading report:', e);
        setError('వార్తలు లోడ్ చేయడం విఫలమైంది: ' + e.message);
      } finally {
        setLoading(false);
      }
    },
    [currentUser, fetchCollectionPublishedPostsForRange]
  );

  useEffect(() => {
    fetchPostsForDay(selectedDate);
  }, [selectedDate, fetchPostsForDay]);

  // Resolve any human author UIDs on today's posts not present in reportersMap (e.g., Admin/Editor/former reporter)
  useEffect(() => {
    const missingUids = new Set<string>();
    for (const p of posts) {
      if ((p as any).isCitizen === true) continue;
      const origId = String((p as any).originalReporterId || '').trim();
      const repId = String(p.reporter?.id || '').trim();
      const cand = origId && !isMachineOrScraperId(origId) ? origId : repId && !isMachineOrScraperId(repId) ? repId : '';
      if (cand && !reportersMap.has(cand) && !extraUsersMap.has(cand)) {
        missingUids.add(cand);
      }
    }
    if (missingUids.size === 0) return;

    let cancelled = false;
    const uidsToFetch = Array.from(missingUids).slice(0, 30);
    Promise.all(
      uidsToFetch.map((uid) =>
        getDoc(doc(db, 'users', uid))
          .then((snap: any) => (snap.exists() ? ({ id: snap.id, ...snap.data() } as User) : null))
          .catch(() => null)
      )
    ).then((users) => {
      if (cancelled) return;
      const updates = users.filter((u): u is User => u !== null);
      if (updates.length === 0) return;
      setExtraUsersMap((prev) => {
        const next = new Map(prev);
        for (const u of updates) next.set(u.id, u);
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [posts, reportersMap, extraUsersMap]);

  // 3. Fetch Guest, Active Subscriber, and New User Stats for Selected Date (Zero Double-Counting)
  const fetchAppUsageStats = useCallback(async (targetDate: string) => {
    setLoadingUsageStats(true);
    setUsageStatsError('');
    try {
      const { startMs, endMs } = getIstDayRangeMs(targetDate);
      const startTs = Timestamp ? Timestamp.fromMillis(startMs) : null;
      const endTs = Timestamp ? Timestamp.fromMillis(endMs) : null;

      // A. Guest / Anonymous Devices Count
      let guests = 0;
      try {
        const anonRef = collection(db, 'anonymous_devices');
        if (startTs && endTs && getCountFromServer) {
          const [tsCountRes, numCountRes] = await Promise.allSettled([
            getCountFromServer(query(anonRef, where('lastActive', '>=', startTs), where('lastActive', '<=', endTs))),
            getCountFromServer(query(anonRef, where('lastActive', '>=', startMs), where('lastActive', '<=', endMs))),
          ]);
          const tsCount = tsCountRes.status === 'fulfilled' ? Number(tsCountRes.value.data().count || 0) : 0;
          const numCount = numCountRes.status === 'fulfilled' ? Number(numCountRes.value.data().count || 0) : 0;
          guests = tsCount + numCount;
        }
      } catch (errAnon) {
        console.warn('Could not query anonymous_devices count:', errAnon);
      }
      setGuestCount(guests);

      // B. New Users Count (createdAt on targetDate — Timestamp + numeric ms are disjoint in Firestore)
      let newUsers = 0;
      try {
        const usersRef = collection(db, 'users');
        if (startTs && endTs && getCountFromServer) {
          const [tsNewRes, numNewRes] = await Promise.allSettled([
            getCountFromServer(query(usersRef, where('createdAt', '>=', startTs), where('createdAt', '<=', endTs))),
            getCountFromServer(query(usersRef, where('createdAt', '>=', startMs), where('createdAt', '<=', endMs))),
          ]);
          const tsNew = tsNewRes.status === 'fulfilled' ? Number(tsNewRes.value.data().count || 0) : 0;
          const numNew = numNewRes.status === 'fulfilled' ? Number(numNewRes.value.data().count || 0) : 0;
          newUsers = tsNew + numNew;
        }
      } catch (errNew) {
        console.warn('Could not query new users count:', errNew);
      }
      setNewUsersCount(newUsers);

      // C. Active Non-Staff Subscribers Count (includes todayDate == targetDate, lastActive, lastLogin)
      let subscribers = 0;
      try {
        const usersRef = collection(db, 'users');
        const activeUserDocs = new Map<string, any>();

        let todayDateServerTotal = 0;
        if (getCountFromServer) {
          const tdRes = await getCountFromServer(query(usersRef, where('todayDate', '==', targetDate))).catch(() => null);
          if (tdRes) todayDateServerTotal = Number(tdRes.data().count || 0);
        }

        const queries: Promise<any>[] = [
          getDocs(query(usersRef, where('todayDate', '==', targetDate), limit(500))),
          getDocs(query(usersRef, where('lastActive', '>=', startMs), where('lastActive', '<=', endMs), limit(300))),
          getDocs(query(usersRef, where('lastLogin', '>=', startMs), where('lastLogin', '<=', endMs), limit(300))),
        ];
        if (startTs && endTs) {
          queries.push(
            getDocs(query(usersRef, where('lastActive', '>=', startTs), where('lastActive', '<=', endTs), limit(300))),
            getDocs(query(usersRef, where('lastLogin', '>=', startTs), where('lastLogin', '<=', endTs), limit(300))),
            getDocs(query(usersRef, where('createdAt', '>=', startTs), where('createdAt', '<=', endTs), limit(300)))
          );
        }
        queries.push(
          getDocs(query(usersRef, where('createdAt', '>=', startMs), where('createdAt', '<=', endMs), limit(300)))
        );

        const results = await Promise.allSettled(queries);
        let staffTodayDateCount = 0;
        const countedStaffTodayDateIds = new Set<string>();

        results.forEach((res) => {
          if (res.status === 'fulfilled' && res.value?.docs) {
            res.value.docs.forEach((d: any) => {
              const uData = d.data();
              activeUserDocs.set(d.id, uData);
              const isStaff = isStaffReporterRole(uData.role) || isEditorialDeskOrAdminRole(uData.role);
              if (isStaff && uData.todayDate === targetDate && !countedStaffTodayDateIds.has(d.id)) {
                countedStaffTodayDateIds.add(d.id);
                staffTodayDateCount++;
              }
            });
          }
        });

        activeUserDocs.forEach((uData) => {
          const isStaff = isStaffReporterRole(uData.role) || isEditorialDeskOrAdminRole(uData.role);
          if (!isStaff) {
            subscribers++;
          }
        });

        // If todayDate exceeded 500 docs, avoid artificial cap using server count minus staff
        if (todayDateServerTotal > 500) {
          subscribers = Math.max(subscribers, todayDateServerTotal - staffTodayDateCount);
        }
      } catch (errSub) {
        console.warn('Could not query active subscribers:', errSub);
      }
      setSubscriberCount(subscribers);

      // D. Total Registered Subscribers
      try {
        const usersRef = collection(db, 'users');
        if (getCountFromServer) {
          const [upperRes, lowerRes] = await Promise.allSettled([
            getCountFromServer(query(usersRef, where('role', '==', 'SUBSCRIBER'))),
            getCountFromServer(query(usersRef, where('role', '==', 'subscriber'))),
          ]);
          const upperCnt = upperRes.status === 'fulfilled' ? Number(upperRes.value.data().count || 0) : 0;
          const lowerCnt = lowerRes.status === 'fulfilled' ? Number(lowerRes.value.data().count || 0) : 0;
          setTotalSubscribersCount(upperCnt + lowerCnt);
        }
      } catch (e) {
        console.warn('Could not get total subscribers count:', e);
      }

      setUsageLastRefreshed(
        new Date().toLocaleTimeString('te-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata',
        })
      );
    } catch (e: any) {
      console.error('Error fetching app usage stats:', e);
      setUsageStatsError('యాప్ వినియోగ వివరాలు లోడ్ చేయడంలో సమస్య ఏర్పడింది.');
    } finally {
      setLoadingUsageStats(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAppUsageStats(selectedDate);
    }, 150);
    return () => clearTimeout(timer);
  }, [selectedDate, fetchAppUsageStats]);

  // Trigger backend reconciliation for reporterActivity
  const handleSyncReporterStats = async () => {
    setSyncingStats(true);
    try {
      const fn = httpsCallable(functions, 'syncReporterActivityStats');
      const res: any = await fn({ maxNewsScan: 2000 });
      const updated = res?.data?.reportersUpdated ?? 0;
      const scanned = res?.data?.newsScanned ?? 0;
      await fetchRegisteredReporters();
      alert(`రిపోర్టర్ల లెక్కలు విజయవంతంగా సింక్ చేయబడ్డాయి (${updated} రిపోర్టర్లు, ${scanned} వార్తలు).`);
    } catch (e: any) {
      alert('సింక్ విఫలమైంది: ' + (e?.message || 'Unknown error'));
    } finally {
      setSyncingStats(false);
    }
  };

  const handleDeletePost = async (post: NewsPostWithCollection) => {
    if (!window.confirm('ఈ వార్తను శాశ్వతంగా తొలగించాలా?')) return;
    const targetCol = post.collectionName || 'news';
    try {
      await deleteDoc(doc(db, targetCol, post.id));
      const key = getPostKey(post);
      setPosts((prev) => prev.filter((p) => getPostKey(p) !== key));
      setFilteredPopupPosts((prev) => prev.filter((p) => getPostKey(p) !== key));
      alert('వార్త విజయవంతంగా తొలగించబడింది.');
      fetchRegisteredReporters();
    } catch {
      alert('తొలగించడం విఫలమైంది.');
    }
  };

  const handleDowngradeReporter = async (reporterId: string, reporterName: string) => {
    if (
      !window.confirm(
        `మీరు ఖచ్చితంగా "${reporterName}" గారిని రిపోర్టర్ హోదా నుండి తొలగించి సాధారణ సబ్‌స్క్రైబర్‌గా మార్చాలనుకుంటున్నారా?`
      )
    ) {
      return;
    }
    try {
      await updateDoc(doc(db, 'users', reporterId), {
        role: UserRole.SUBSCRIBER,
        previouslyDowngraded: true,
        warningLevel: 0,
        inProbation: false,
        downgradedAt: Date.now(),
        downgradedBy: currentUser?.name || currentUser?.id || 'ADMIN',
        downgradedReason: 'MANUAL_ADMIN_ACTION',
      });

      try {
        const appsSnap = await getDocs(
          query(collection(db, 'reporter_applications'), where('userId', '==', reporterId))
        );
        for (const appDoc of appsSnap.docs) {
          await updateDoc(appDoc.ref, {
            status: 'SUSPENDED',
            suspendedAt: Date.now(),
            reason: 'ADMIN_DOWNGRADED',
          });
        }
      } catch {
        // Non-blocking cleanup
      }

      alert(`"${reporterName}" గారిని విజయవంతంగా సబ్‌స్క్రైబర్‌గా మార్చడం జరిగింది.`);
      setAllReportersStats((prev) => prev.filter((r) => r.id !== reporterId));
    } catch (e: any) {
      alert('హోదా మార్పు విఫలమైంది: ' + e.message);
    }
  };

  const handleDeleteReporter = async (reporterId: string, reporterName: string) => {
    if (
      !window.confirm(
        `⚠️ హెచ్చరిక: మీరు ఖచ్చితంగా "${reporterName}" గారి ఖాతాను శాశ్వతంగా తొలగించాలనుకుంటున్నారా? (ఈ చర్యను వెనక్కి తీసుకోలేరు)`
      )
    ) {
      return;
    }
    try {
      await deleteDoc(doc(db, 'users', reporterId));
      try {
        const appsSnap = await getDocs(
          query(collection(db, 'reporter_applications'), where('userId', '==', reporterId))
        );
        for (const appDoc of appsSnap.docs) {
          await deleteDoc(appDoc.ref);
        }
      } catch {
        // Non-blocking cleanup
      }

      alert(`"${reporterName}" ఖాతా విజయవంతంగా తొలగించబడింది.`);
      setAllReportersStats((prev) => prev.filter((r) => r.id !== reporterId));
    } catch (e: any) {
      alert('ఖాతా తొలగింపు విఫలమైంది: ' + e.message);
    }
  };

  // Canonical Daily Breakdown (100% reconciled: Reporters + Automation + Citizen/Desk === Total)
  const newlyJoinedIds = useMemo(
    () => new Set(allReportersStats.filter((r) => r.isNewlyJoined).map((r) => r.id)),
    [allReportersStats]
  );

  const dailyBreakdown = useMemo(
    () => computeDailyBreakdown(posts, reportersMap, extraUsersMap, newlyJoinedIds),
    [posts, reportersMap, extraUsersMap, newlyJoinedIds]
  );

  const shiftDate = (days: number) => {
    setSelectedDate((prev) => shiftIstDateKey(prev, days));
  };

  // Open Modal with Exact Matching News List
  const openPopup = async (
    type: PopupFilterType,
    value: string | null = null,
    titleLabel: string
  ) => {
    setPopupTitle(titleLabel);
    setIsPopupOpen(true);

    if (type === 'all') {
      setFilteredPopupPosts([...posts]);
    } else if (type === 'reporters_all') {
      setFilteredPopupPosts(
        posts.filter((p) => dailyBreakdown.attributionsByKey.get(getPostKey(p))?.kind === 'REPORTER')
      );
    } else if (type === 'automation_all') {
      setFilteredPopupPosts(
        posts.filter((p) => dailyBreakdown.attributionsByKey.get(getPostKey(p))?.kind === 'AUTOMATION')
      );
    } else if (type === 'desk_citizen_all') {
      setFilteredPopupPosts(
        posts.filter((p) => {
          const kind = dailyBreakdown.attributionsByKey.get(getPostKey(p))?.kind;
          return kind === 'CITIZEN' || kind === 'DESK';
        })
      );
    } else if (type === 'category' && value) {
      setFilteredPopupPosts(posts.filter((p) => resolvePrimaryCategory(p) === value));
    } else if (type === 'edition' && value) {
      setFilteredPopupPosts(posts.filter((p) => resolvePostEditionBucket(p) === value));
    } else if (type === 'reporter' && value) {
      setFilteredPopupPosts(
        posts.filter((p) => {
          const attr = dailyBreakdown.attributionsByKey.get(getPostKey(p));
          return attr?.kind === 'REPORTER' && attr.reporterId === value;
        })
      );
    } else if (type === 'reporter_all_time' && value) {
      setLoadingPopupPosts(true);
      try {
        const scopedCols = getInchargeCollections(currentUser);
        const queryTasks: Promise<any>[] = [];
        for (const colName of scopedCols) {
          queryTasks.push(
            getDocs(
              query(
                collection(db, colName),
                where('reporter.id', '==', value),
                orderBy('timestamp', 'desc'),
                limit(60)
              )
            )
              .then((snap: any) => ({ colName, snap }))
              .catch(() =>
                getDocs(query(collection(db, colName), where('reporter.id', '==', value), limit(60)))
                  .then((snap: any) => ({ colName, snap }))
                  .catch(() => null)
              ),
            getDocs(
              query(
                collection(db, colName),
                where('originalReporterId', '==', value),
                orderBy('timestamp', 'desc'),
                limit(60)
              )
            )
              .then((snap: any) => ({ colName, snap }))
              .catch(() =>
                getDocs(
                  query(collection(db, colName), where('originalReporterId', '==', value), limit(60))
                )
                  .then((snap: any) => ({ colName, snap }))
                  .catch(() => null)
              )
          );
        }

        const results = await Promise.all(queryTasks);
        const fetchedRaw: NewsPostWithCollection[] = [];
        results.forEach((res: any) => {
          if (!res?.snap || res.snap.empty) return;
          res.snap.docs.forEach((docSnap: any) => {
            const data = docSnap.data();
            fetchedRaw.push({
              id: docSnap.id,
              collectionName: res.colName,
              ...data,
              timestamp: parseEpochMs(data.timestamp) ?? parseEpochMs(data.createdAt) ?? 0,
            } as NewsPostWithCollection);
          });
        });

        const deduped = deduplicatePosts(fetchedRaw)
          .filter((p) => isPublishedPost(p))
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setFilteredPopupPosts(deduped.slice(0, 100));
      } catch (e) {
        console.warn('Reporter all-time query failed:', e);
        setFilteredPopupPosts([]);
      } finally {
        setLoadingPopupPosts(false);
      }
    }
  };

  // PERFORMANCE TAB: Filtered & Sorted Reporters List
  const filteredPerformanceReporters = useMemo(() => {
    let list = [...allReportersStats];

    if (performanceSearch.trim()) {
      const queryLower = performanceSearch.trim().toLowerCase();
      list = list.filter(
        (r) =>
          (r.name || '').toLowerCase().includes(queryLower) ||
          (r.phone || '').toLowerCase().includes(queryLower) ||
          (r.district || '').toLowerCase().includes(queryLower) ||
          (r.mandal || '').toLowerCase().includes(queryLower)
      );
    }

    if (selectedDistrictFilter !== 'ALL') {
      list = list.filter((r) => (r.district || '').trim() === selectedDistrictFilter.trim());
    }

    if (statusFilter === 'NEW') {
      list = list.filter((r) => r.isNewlyJoined);
    } else if (statusFilter === 'DEADLINE') {
      list = list.filter(
        (r) =>
          r.deadlineStatus === 'ATTENTION' ||
          r.deadlineStatus === 'APPROACHING_DEADLINE' ||
          r.deadlineStatus === 'CRITICAL_DEADLINE'
      );
    } else if (statusFilter === 'CRITICAL') {
      list = list.filter(
        (r) => r.deadlineStatus === 'CRITICAL_DEADLINE' || r.warningLevel >= 3 || r.inProbation
      );
    } else if (statusFilter === 'ACTIVE_TODAY') {
      list = list.filter((r) => r.todayNewsCount > 0);
    } else if (statusFilter === 'ACTIVE_WEEK') {
      list = list.filter((r) => r.lastWeekNewsCount > 0);
    } else if (statusFilter === 'ZERO_POSTS') {
      list = list.filter((r) => r.totalNewsCount === 0);
    }

    list.sort((a, b) => {
      if (sortField === 'name' || sortField === 'district') {
        const aVal = (a[sortField] || '').toString().toLowerCase();
        const bVal = (b[sortField] || '').toString().toLowerCase();
        return sortDirection === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      const aVal = Number(a[sortField] || 0);
      const bVal = Number(b[sortField] || 0);
      return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
    });

    return list;
  }, [allReportersStats, performanceSearch, selectedDistrictFilter, statusFilter, sortField, sortDirection]);

  const summaryMetrics = useMemo(() => {
    const total = allReportersStats.length;
    const newlyJoined = allReportersStats.filter((r) => r.isNewlyJoined).length;
    const activeToday = allReportersStats.filter((r) => r.todayNewsCount > 0).length;
    const activeThisWeek = allReportersStats.filter((r) => r.lastWeekNewsCount > 0).length;
    const inDeadline = allReportersStats.filter(
      (r) =>
        r.deadlineStatus === 'ATTENTION' ||
        r.deadlineStatus === 'APPROACHING_DEADLINE' ||
        r.deadlineStatus === 'CRITICAL_DEADLINE'
    ).length;
    const criticalCount = allReportersStats.filter(
      (r) => r.deadlineStatus === 'CRITICAL_DEADLINE' || r.warningLevel >= 3
    ).length;
    const zeroPosts = allReportersStats.filter((r) => r.totalNewsCount === 0).length;

    return {
      total,
      newlyJoined,
      activeToday,
      activeThisWeek,
      inDeadline,
      criticalCount,
      zeroPosts,
    };
  }, [allReportersStats]);

  // APP USAGE & REPORTER APP-OPEN ANALYTICS
  const reporterAppOpenStats = useMemo(
    () =>
      computeReporterAppOpenStats(
        allReportersStats,
        posts,
        dailyBreakdown.attributionsByKey,
        selectedDate
      ),
    [allReportersStats, posts, dailyBreakdown.attributionsByKey, selectedDate]
  );

  const totalDailyAppOpens = useMemo(
    () =>
      computeTotalDailyAppOpens({
        reporterOpenedCount: reporterAppOpenStats.openedCount,
        activeSubscribersCount: subscriberCount,
        guestCount,
      }),
    [reporterAppOpenStats.openedCount, subscriberCount, guestCount]
  );

  const filteredOpenReporters = useMemo(() => {
    let list: (DistrictReporterStats & {
      openTimeFormatted?: string;
      firstOpenFormatted?: string;
      timeAgoFormatted?: string;
      dateNewsCount: number;
    })[] = [];

    if (reporterOpenTab === 'OPENED') {
      list = reporterAppOpenStats.openedReporters;
    } else if (reporterOpenTab === 'NOT_OPENED') {
      list = reporterAppOpenStats.notOpenedReporters;
    } else {
      list = reporterAppOpenStats.allReporters;
    }

    if (reporterOpenDistrict !== 'ALL') {
      list = list.filter((r) => (r.district || '').trim() === reporterOpenDistrict.trim());
    }

    if (reporterOpenSearch.trim()) {
      const queryClean = reporterOpenSearch.trim().toLowerCase();
      list = list.filter(
        (r) =>
          (r.name && r.name.toLowerCase().includes(queryClean)) ||
          (r.phone && r.phone.includes(queryClean)) ||
          (r.mandal && r.mandal.toLowerCase().includes(queryClean)) ||
          (r.district && r.district.toLowerCase().includes(queryClean))
      );
    }

    return list;
  }, [reporterOpenTab, reporterOpenDistrict, reporterOpenSearch, reporterAppOpenStats]);

  return (
    <div className="bg-white p-4 md:p-6 rounded-2xl shadow-xl font-mallanna text-black border border-gray-100">
      {/* Top Header with Navigation Tabs */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 pb-4 border-b border-gray-200 gap-4">
        <div>
          <h2 className="text-2xl md:text-3xl font-ramabhadra flex items-center gap-3 text-gray-900">
            <span className="w-2.5 h-8 bg-gradient-to-b from-red-600 to-rose-700 rounded-full"></span>
            రిపోర్టింగ్ & పనితీరు డ్యాష్‌బోర్డ్
          </h2>
          <p className="text-gray-500 text-sm font-semibold mt-0.5">
            జిల్లా గ్రౌండ్ రిపోర్టర్ల డైలీ నివేదిక & పనితీరు విశ్లేషణ (IST ప్రామాణికం)
          </p>
        </div>

        <div className="flex bg-gray-100 p-1 rounded-2xl border border-gray-200 gap-1 w-full md:w-auto">
          <button
            onClick={() => setActiveTab('daily')}
            className={`flex-1 md:flex-initial px-5 py-2.5 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
              activeTab === 'daily'
                ? 'bg-red-600 text-white shadow-md'
                : 'text-gray-700 hover:bg-gray-200'
            }`}
          >
            <Calendar size={18} />
            <span>📅 రోజువారీ నివేదిక (Daily)</span>
          </button>
          <button
            onClick={() => setActiveTab('performance')}
            className={`flex-1 md:flex-initial px-5 py-2.5 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
              activeTab === 'performance'
                ? 'bg-teal-700 text-white shadow-md'
                : 'text-gray-700 hover:bg-gray-200'
            }`}
          >
            <BarChart2 size={18} />
            <span>📊 రిపోర్టర్ల పనితీరు (Performance)</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 p-4 rounded-xl mb-6 border border-red-200 flex items-center gap-2 font-bold">
          <AlertTriangle size={20} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: DAILY REPORT VIEW                                                  */}
      {/* ========================================================================= */}
      {activeTab === 'daily' && (
        <div className="space-y-6">
          {/* Date Selector Banner */}
          <div className="flex flex-col sm:flex-row justify-between items-center bg-gray-50 p-4 rounded-2xl border border-gray-200 gap-3">
            <div className="flex items-center gap-2">
              <Calendar size={20} className="text-red-600" />
              <span className="font-bold text-gray-800 text-base">తేదీ ఎంచుకోండి (IST):</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap justify-end">
              {!isSelectedDateToday && (
                <button
                  onClick={() => setSelectedDate(todayIstDate)}
                  className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors"
                >
                  ఈ రోజుకు వెళ్లండి
                </button>
              )}

              <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-gray-300 shadow-xs">
                <button
                  onClick={() => shiftDate(-1)}
                  className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-700 transition-colors"
                  title="మునుపటి రోజు"
                >
                  <ChevronLeft size={20} />
                </button>

                <input
                  type="date"
                  value={selectedDate}
                  max={todayIstDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                  className="bg-transparent border-none text-base outline-none font-sans font-bold text-gray-900 cursor-pointer"
                />

                <button
                  onClick={() => shiftDate(1)}
                  disabled={isSelectedDateToday}
                  className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-700 transition-colors disabled:opacity-30"
                  title="తరువాతి రోజు"
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <div className="animate-spin rounded-full h-10 w-10 border-4 border-red-600 border-t-transparent"></div>
              <p className="text-gray-500 font-bold">రోజువారీ రిపోర్ట్ లోడ్ అవుతోంది...</p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Summary Metrics Bar (Mathematically Reconciled) */}
              <div className="space-y-2">
                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 ${
                    dailyBreakdown.citizenDeskPostsCount > 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
                  } gap-4`}
                >
                  <div className="bg-gradient-to-br from-red-50 to-orange-50 border border-red-200 rounded-2xl p-5 flex justify-between items-center shadow-xs">
                    <div>
                      <p className="text-xs font-bold text-gray-600 uppercase tracking-wider">
                        మొత్తం పబ్లిష్ అయిన వార్తలు
                      </p>
                      <h4 className="text-2xl font-black text-gray-900 mt-1 font-sans">
                        {dailyBreakdown.totalCount}
                      </h4>
                    </div>
                    <button
                      onClick={() => openPopup('all', null, 'మొత్తం పబ్లిష్ అయిన వార్తలు')}
                      className="bg-red-600 hover:bg-red-700 text-white p-3 rounded-xl shadow-md transition-transform active:scale-95"
                      title="మొత్తం వార్తలు చూడండి"
                    >
                      <BarChart2 size={22} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => openPopup('reporters_all', null, 'జిల్లా రిపోర్టర్ల వార్తలు')}
                    className="bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl p-5 flex justify-between items-center shadow-xs text-left hover:border-emerald-400 transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-bold text-emerald-800 uppercase tracking-wider">
                        ✍️ జిల్లా రిపోర్టర్ల వార్తలు
                      </p>
                      <h4 className="text-2xl font-black text-emerald-950 mt-1 font-sans">
                        {dailyBreakdown.districtReporterPostsCount}
                      </h4>
                    </div>
                    <span className="bg-emerald-200 text-emerald-900 text-xs font-bold px-3 py-1 rounded-full font-sans">
                      {dailyBreakdown.districtReporterStats.length} రిపోర్టర్లు
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openPopup('automation_all', null, 'ఆటోమేటెడ్ / వెబ్ ఫీడ్స్')}
                    className="bg-gradient-to-br from-gray-50 to-slate-100 border border-gray-200 rounded-2xl p-5 flex justify-between items-center shadow-xs text-left hover:border-gray-400 transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-bold text-gray-600 uppercase tracking-wider">
                        ⚙️ ఆటోమేటెడ్ / వెబ్ ఫీడ్స్
                      </p>
                      <h4 className="text-2xl font-black text-gray-800 mt-1 font-sans">
                        {dailyBreakdown.automationPostsCount}
                      </h4>
                    </div>
                    <span className="bg-gray-200 text-gray-700 text-xs font-bold px-3 py-1 rounded-full font-sans">
                      వెబ్ / సిస్టమ్
                    </span>
                  </button>

                  {dailyBreakdown.citizenDeskPostsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => openPopup('desk_citizen_all', null, 'డెస్క్ / సిటిజెన్ వార్తలు')}
                      className="bg-gradient-to-br from-amber-50 to-yellow-50 border border-amber-200 rounded-2xl p-5 flex justify-between items-center shadow-xs text-left hover:border-amber-400 transition-colors cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-bold text-amber-800 uppercase tracking-wider">
                          📝 డెస్క్ / సిటిజెన్ వార్తలు
                        </p>
                        <h4 className="text-2xl font-black text-amber-950 mt-1 font-sans">
                          {dailyBreakdown.citizenDeskPostsCount}
                        </h4>
                      </div>
                      <span className="bg-amber-200 text-amber-900 text-xs font-bold px-3 py-1 rounded-full font-sans">
                        ఎడిటోరియల్
                      </span>
                    </button>
                  )}
                </div>

                {/* Exact Mathematical Reconciliation Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 font-sans">
                  <span>
                    ఖచ్చితమైన లెక్క: రిపోర్టర్లు (<b>{dailyBreakdown.districtReporterPostsCount}</b>) +
                    ఆటోమేటెడ్ (<b>{dailyBreakdown.automationPostsCount}</b>)
                    {dailyBreakdown.citizenDeskPostsCount > 0 && (
                      <>
                        {' '}
                        + డెస్క్/సిటిజెన్ (<b>{dailyBreakdown.citizenDeskPostsCount}</b>)
                      </>
                    )}{' '}
                    = మొత్తం (<b>{dailyBreakdown.totalCount}</b>)
                  </span>
                  <span className="text-emerald-700 font-bold">✓ అప్రూవ్ అయిన వార్తలు మాత్రమే</span>
                </div>
              </div>

              {/* Two Column Grid: Categories/Editions vs District Reporters */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* LEFT BOX: CANONICAL CATEGORIES & EDITIONS */}
                <div className="border border-gray-200 rounded-2xl shadow-xs overflow-hidden bg-white">
                  <div className="bg-gray-50 p-4 border-b border-gray-200 flex flex-wrap justify-between items-center gap-2">
                    <div className="flex items-center gap-2">
                      {breakdownViewTab === 'categories' ? (
                        <Folder className="text-red-600" size={20} />
                      ) : (
                        <MapPin className="text-red-600" size={20} />
                      )}
                      <h3 className="text-lg font-bold text-gray-900">
                        {breakdownViewTab === 'categories'
                          ? 'కేటగిరీ వారీగా వార్తలు'
                          : 'రాష్ట్రం / ఎడిషన్ వారీగా వార్తలు'}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1 bg-gray-200/80 p-0.5 rounded-xl text-xs font-bold">
                      <button
                        onClick={() => setBreakdownViewTab('categories')}
                        className={`px-2.5 py-1 rounded-lg transition-colors ${
                          breakdownViewTab === 'categories'
                            ? 'bg-white text-gray-900 shadow-xs'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        కేటగిరీలు ({dailyBreakdown.categoryStats.length})
                      </button>
                      <button
                        onClick={() => setBreakdownViewTab('editions')}
                        className={`px-2.5 py-1 rounded-lg transition-colors ${
                          breakdownViewTab === 'editions'
                            ? 'bg-white text-gray-900 shadow-xs'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        రాష్ట్రాలు ({dailyBreakdown.editionStats.length})
                      </button>
                    </div>
                  </div>

                  {breakdownViewTab === 'categories' ? (
                    dailyBreakdown.categoryStats.length === 0 ? (
                      <div className="p-8 text-center text-gray-400 font-bold">
                        ఈ తేదీన ఏ కేటగిరిలోనూ వార్తలు లేవు.
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-100 max-h-[460px] overflow-y-auto custom-scrollbar">
                        {dailyBreakdown.categoryStats.map((stat, i) => (
                          <div
                            key={stat.name}
                            className="flex justify-between items-center p-3.5 hover:bg-gray-50 transition-colors gap-2"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-6 h-6 rounded-full bg-gray-100 text-gray-600 flex items-center justify-center text-xs font-bold font-sans shrink-0">
                                {i + 1}
                              </span>
                              <div className="min-w-0">
                                <span className="font-bold text-gray-900 block truncate">
                                  {stat.name}
                                </span>
                                <span className="text-[11px] text-gray-500 font-sans">
                                  ✍️ {stat.reporterCount} రిపోర్టర్ · ⚙️ {stat.automationCount} ఫీడ్స్
                                </span>
                              </div>
                            </div>
                            <button
                              onClick={() =>
                                openPopup('category', stat.name, `కేటగిరి: ${stat.name}`)
                              }
                              className="bg-gray-100 hover:bg-red-50 hover:text-red-600 text-gray-800 font-bold px-3.5 py-1 rounded-lg border border-gray-200 transition-colors font-sans text-sm shrink-0"
                            >
                              {stat.count} వార్తలు
                            </button>
                          </div>
                        ))}
                      </div>
                    )
                  ) : dailyBreakdown.editionStats.length === 0 ? (
                    <div className="p-8 text-center text-gray-400 font-bold">
                      ఈ తేదీన వార్తలు లేవు.
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100 max-h-[460px] overflow-y-auto custom-scrollbar">
                      {dailyBreakdown.editionStats.map((stat, i) => (
                        <div
                          key={stat.name}
                          className="flex justify-between items-center p-3.5 hover:bg-gray-50 transition-colors gap-2"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-6 h-6 rounded-full bg-gray-100 text-gray-600 flex items-center justify-center text-xs font-bold font-sans shrink-0">
                              {i + 1}
                            </span>
                            <div className="min-w-0">
                              <span className="font-bold text-gray-900 block truncate">
                                {stat.name}
                              </span>
                              <span className="text-[11px] text-gray-500 font-sans">
                                ✍️ {stat.reporterCount} రిపోర్టర్ · ⚙️ {stat.automationCount} ఫీడ్స్
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={() =>
                              openPopup('edition', stat.name, `ఎడిషన్: ${stat.name}`)
                            }
                            className="bg-gray-100 hover:bg-red-50 hover:text-red-600 text-gray-800 font-bold px-3.5 py-1 rounded-lg border border-gray-200 transition-colors font-sans text-sm shrink-0"
                          >
                            {stat.count} వార్తలు
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* RIGHT BOX: VERIFIED HUMAN DISTRICT REPORTERS ONLY */}
                <div className="border border-teal-200 rounded-2xl shadow-xs overflow-hidden bg-white">
                  <div className="bg-teal-50/70 p-4 border-b border-teal-100 flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <Users className="text-teal-700" size={20} />
                      <div>
                        <h3 className="text-lg font-bold text-teal-950">జిల్లా రిపోర్టర్ల వార్తలు</h3>
                        <p className="text-[11px] text-teal-700 font-semibold">
                          ఆటోమేటెడ్ ఫీడ్స్ మినహాయించబడ్డాయి · క్రాస్-మండల వార్తలు కూడా అసలు రిపోర్టర్‌కు జమ
                        </p>
                      </div>
                    </div>
                    <span className="text-xs bg-teal-200 text-teal-900 font-bold px-2.5 py-1 rounded-full font-sans shrink-0">
                      {dailyBreakdown.districtReporterStats.length} రిపోర్టర్లు
                    </span>
                  </div>

                  {dailyBreakdown.districtReporterStats.length === 0 ? (
                    <div className="p-8 text-center text-gray-400 font-bold">
                      ఈ తేదీన ఏ జిల్లా రిపోర్టర్ నుండి వార్తలు రాలేదు.
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100 max-h-[460px] overflow-y-auto custom-scrollbar">
                      {dailyBreakdown.districtReporterStats.map((rep, i) => {
                        const cleanPhone = getClean10DigitPhone(rep.phone);
                        return (
                          <div
                            key={rep.id}
                            className="p-3.5 hover:bg-teal-50/40 transition-colors flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
                          >
                            <div className="flex items-start gap-3">
                              <span className="w-6 h-6 rounded-full bg-teal-100 text-teal-800 flex items-center justify-center text-xs font-bold font-sans mt-0.5 shrink-0">
                                {i + 1}
                              </span>
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-gray-900 text-base">
                                    {rep.name}
                                  </span>
                                  {rep.isNew && (
                                    <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wide">
                                      🆕 కొత్త రిపోర్టర్
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 text-xs text-gray-600 mt-0.5 flex-wrap">
                                  <span className="bg-gray-100 text-gray-700 font-semibold px-2 py-0.5 rounded">
                                    📍 {rep.district} {rep.mandal ? `• ${rep.mandal}` : ''}
                                  </span>

                                  {cleanPhone && (
                                    <div className="flex items-center gap-1">
                                      <span className="font-mono font-bold text-gray-900">
                                        📞 {formatDisplayPhone(rep.phone)}
                                      </span>
                                      <a
                                        href={`tel:+91${cleanPhone}`}
                                        className="text-teal-700 hover:text-teal-900 p-1 hover:bg-teal-100 rounded"
                                        title="కాల్ చేయండి"
                                      >
                                        <Phone size={13} />
                                      </a>
                                      <a
                                        href={`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(
                                          `నమస్కారం ${rep.name} గారు, AlfaNews డెస్క్ నుండి...`
                                        )}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-green-600 hover:text-green-800 p-1 hover:bg-green-100 rounded"
                                        title="వాట్సాప్ మెసేజ్"
                                      >
                                        <MessageSquare size={13} />
                                      </a>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            <button
                              onClick={() =>
                                openPopup('reporter', rep.id, `రిపోర్టర్: ${rep.name}`)
                              }
                              className="bg-teal-700 hover:bg-teal-800 text-white font-bold px-4 py-1.5 rounded-xl shadow-xs transition-colors font-sans text-sm shrink-0 self-end sm:self-center"
                            >
                              {rep.count} వార్తలు
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* ========================================================================= */}
              {/* SECTION: APP USAGE & REPORTER APP-OPEN ACTIVITY DASHBOARD                 */}
              {/* ========================================================================= */}
              <div className="border border-indigo-100 bg-gradient-to-b from-slate-50/70 to-white rounded-3xl p-5 md:p-6 shadow-sm space-y-6 mt-8">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-gray-200/80 gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-md shadow-indigo-100 shrink-0">
                      <Smartphone size={22} />
                    </div>
                    <div>
                      <h3 className="text-xl md:text-2xl font-black text-gray-900 font-ramabhadra flex items-center gap-2 flex-wrap">
                        <span>
                          {isSelectedDateToday ? 'నేటి' : selectedDate} యాప్ వినియోగం & యాక్టివిటీ
                          డ్యాష్‌బోర్డ్
                        </span>
                        <span className="bg-indigo-100 text-indigo-800 text-[11px] font-sans font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                          {isSelectedDateToday ? 'Live' : 'Archive'}
                        </span>
                      </h3>
                      <p className="text-xs text-gray-500 font-semibold mt-0.5">
                        యాప్ ఓపెన్ చేసిన రిపోర్టర్లు, సబ్‌స్క్రైబర్లు, కొత్త యూజర్లు & గెస్ట్‌ల సమగ్ర
                        వివరాలు
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-center">
                    {usageLastRefreshed && (
                      <span className="text-[11px] text-gray-400 font-sans hidden sm:inline">
                        చివరిగా: {usageLastRefreshed}
                      </span>
                    )}
                    <button
                      onClick={() => {
                        fetchAppUsageStats(selectedDate);
                        fetchRegisteredReporters();
                      }}
                      disabled={loadingUsageStats || loadingReporters}
                      className="flex items-center gap-1.5 bg-white hover:bg-indigo-50 text-indigo-700 hover:text-indigo-900 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-xs border border-indigo-200 active:scale-95 disabled:opacity-50 cursor-pointer"
                      title="డేటా రీఫ్రెష్ చేయండి"
                    >
                      <RefreshCw
                        size={13}
                        className={
                          loadingUsageStats || loadingReporters ? 'animate-spin text-indigo-600' : ''
                        }
                      />
                      <span>రీఫ్రెష్</span>
                    </button>
                  </div>
                </div>

                {!isSelectedDateToday && (
                  <div className="bg-blue-50/80 text-blue-900 p-3 rounded-xl text-xs font-semibold border border-blue-200 flex items-start gap-2">
                    <Info size={16} className="shrink-0 mt-0.5 text-blue-700" />
                    <span>
                      గమనిక: పాత తేదీలకు ({selectedDate}) వార్తల లెక్కలు 100% ఖచ్చితంగా ఉంటాయి.
                      కానీ యూజర్ల `todayDate` మరియు గెస్ట్ `lastActive` తాజా ఓపెన్ రోజుకు అప్‌డేట్
                      అవుతాయి కాబట్టి, ఆ తర్వాత మళ్లీ యాప్ ఓపెన్ చేసినవారు పాత తేదీ యాప్-ఓపెన్ లిస్ట్‌లో
                      తగ్గవచ్చు.
                    </span>
                  </div>
                )}

                {usageStatsError && (
                  <div className="bg-amber-50 text-amber-800 p-3.5 rounded-xl text-xs font-bold border border-amber-200 flex items-center gap-2">
                    <AlertTriangle size={16} className="shrink-0" />
                    <span>{usageStatsError}</span>
                  </div>
                )}

                {/* KPI Metrics Grid (5 Cards - Zero Double Counting) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                  {/* CARD 1: REPORTERS OPENED */}
                  <div className="bg-gradient-to-br from-teal-50/80 to-emerald-50/60 border border-teal-200/80 rounded-2xl p-4 shadow-xs flex flex-col justify-between transition-transform hover:-translate-y-0.5">
                    <div className="flex justify-between items-start">
                      <span className="text-xs font-bold text-teal-800 uppercase tracking-wider">
                        ✍️ రిపోర్టర్లు
                      </span>
                      <span className="w-7 h-7 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center">
                        <UserCheck size={16} />
                      </span>
                    </div>
                    <div className="mt-2.5">
                      <div className="flex items-baseline gap-1.5">
                        <h4 className="text-2xl lg:text-3xl font-black text-teal-950 font-sans">
                          {reporterAppOpenStats.openedCount}
                        </h4>
                        <span className="text-xs text-gray-500 font-sans font-bold">
                          / {reporterAppOpenStats.totalReporters}
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1 text-[11px]">
                        <span className="text-teal-700 font-bold font-sans">
                          {reporterAppOpenStats.openedPercent}% యాక్టివ్
                        </span>
                        <span className="text-gray-400">గ్రౌండ్ టీమ్</span>
                      </div>
                    </div>
                  </div>

                  {/* CARD 2: SUBSCRIBERS OPENED */}
                  <div className="bg-gradient-to-br from-blue-50/80 to-sky-50/60 border border-blue-200/80 rounded-2xl p-4 shadow-xs flex flex-col justify-between transition-transform hover:-translate-y-0.5">
                    <div className="flex justify-between items-start">
                      <span className="text-xs font-bold text-blue-800 uppercase tracking-wider">
                        👤 సబ్‌స్క్రైబర్లు
                      </span>
                      <span className="w-7 h-7 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                        <Smartphone size={16} />
                      </span>
                    </div>
                    <div className="mt-2.5">
                      <div className="flex items-baseline gap-1.5">
                        <h4 className="text-2xl lg:text-3xl font-black text-blue-950 font-sans">
                          {loadingUsageStats ? '...' : subscriberCount}
                        </h4>
                        {totalSubscribersCount > 0 && (
                          <span className="text-xs text-gray-500 font-sans font-bold">
                            / {totalSubscribersCount}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between mt-1 text-[11px]">
                        <span className="text-blue-700 font-bold">యాక్టివ్ యూజర్లు</span>
                        <span className="text-gray-400">యాప్ ఓపెన్</span>
                      </div>
                    </div>
                  </div>

                  {/* CARD 3: NEW USERS ON DATE (Informational subset, not double-counted in Total) */}
                  <div className="bg-gradient-to-br from-purple-50/80 to-indigo-50/60 border border-purple-200/80 rounded-2xl p-4 shadow-xs flex flex-col justify-between transition-transform hover:-translate-y-0.5">
                    <div className="flex justify-between items-start">
                      <span className="text-xs font-bold text-purple-800 uppercase tracking-wider">
                        🆕 కొత్త యూజర్లు
                      </span>
                      <span className="w-7 h-7 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                        <UserPlus size={16} />
                      </span>
                    </div>
                    <div className="mt-2.5">
                      <h4 className="text-2xl lg:text-3xl font-black text-purple-950 font-sans">
                        {loadingUsageStats ? '...' : newUsersCount}
                      </h4>
                      <div className="flex items-center justify-between mt-1 text-[11px]">
                        <span className="text-purple-700 font-bold">
                          {isSelectedDateToday ? 'నేడు' : 'ఆ రోజు'} చేరినవారు
                        </span>
                        <span className="text-gray-400">కొత్త ఖాతాలు</span>
                      </div>
                    </div>
                  </div>

                  {/* CARD 4: GUEST USERS */}
                  <div className="bg-gradient-to-br from-amber-50/80 to-orange-50/60 border border-amber-200/80 rounded-2xl p-4 shadow-xs flex flex-col justify-between transition-transform hover:-translate-y-0.5">
                    <div className="flex justify-between items-start">
                      <span className="text-xs font-bold text-amber-800 uppercase tracking-wider">
                        🕵️ గెస్ట్ యూజర్లు
                      </span>
                      <span className="w-7 h-7 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                        <Radio size={16} />
                      </span>
                    </div>
                    <div className="mt-2.5">
                      <h4 className="text-2xl lg:text-3xl font-black text-amber-950 font-sans">
                        {loadingUsageStats ? '...' : guestCount}
                      </h4>
                      <div className="flex items-center justify-between mt-1 text-[11px]">
                        <span className="text-amber-700 font-bold">లాగిన్ లేనివారు</span>
                        <span className="text-gray-400">డివైజ్‌లు</span>
                      </div>
                    </div>
                  </div>

                  {/* CARD 5: TOTAL ACTIVE (Reporters + Subscribers + Guests; Zero Double-Counting) */}
                  <div className="col-span-2 sm:col-span-1 bg-gradient-to-br from-rose-50/90 to-red-50/70 border border-rose-200/80 rounded-2xl p-4 shadow-xs flex flex-col justify-between transition-transform hover:-translate-y-0.5">
                    <div className="flex justify-between items-start">
                      <span className="text-xs font-bold text-rose-800 uppercase tracking-wider">
                        🚀 మొత్తం యాక్టివ్
                      </span>
                      <span className="w-7 h-7 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                        <Activity size={16} />
                      </span>
                    </div>
                    <div className="mt-2.5">
                      <h4 className="text-2xl lg:text-3xl font-black text-rose-950 font-sans">
                        {loadingUsageStats ? '...' : totalDailyAppOpens}
                      </h4>
                      <div className="flex items-center justify-between mt-1 text-[11px]">
                        <span className="text-rose-700 font-bold">యూనిక్ యాక్టివ్</span>
                        <span className="text-gray-400">రిపో+సబ్+గెస్ట్</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Reporter App Open Detailed Tracking Section */}
                <div className="bg-white border border-gray-200/90 rounded-2xl p-4 md:p-5 shadow-xs space-y-4">
                  <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 pb-3 border-b border-gray-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex bg-gray-100 p-1 rounded-xl border border-gray-200 text-xs font-bold">
                        <button
                          onClick={() => setReporterOpenTab('OPENED')}
                          className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                            reporterOpenTab === 'OPENED'
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'text-gray-700 hover:text-emerald-700'
                          }`}
                        >
                          <span className="w-2 h-2 rounded-full bg-emerald-300"></span>
                          <span>యాప్ ఓపెన్ చేసినవారు ({reporterAppOpenStats.openedCount})</span>
                        </button>
                        <button
                          onClick={() => setReporterOpenTab('NOT_OPENED')}
                          className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                            reporterOpenTab === 'NOT_OPENED'
                              ? 'bg-rose-600 text-white shadow-xs'
                              : 'text-gray-700 hover:text-rose-700'
                          }`}
                        >
                          <span className="w-2 h-2 rounded-full bg-rose-300"></span>
                          <span>
                            ఇంకా ఓపెన్ చేయనివారు ({reporterAppOpenStats.notOpenedCount})
                          </span>
                        </button>
                        <button
                          onClick={() => setReporterOpenTab('ALL')}
                          className={`px-3 py-1.5 rounded-lg transition-colors ${
                            reporterOpenTab === 'ALL'
                              ? 'bg-gray-800 text-white shadow-xs'
                              : 'text-gray-700 hover:text-gray-900'
                          }`}
                        >
                          మొత్తం ({reporterAppOpenStats.totalReporters})
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 w-full lg:w-auto flex-wrap sm:flex-nowrap">
                      <div className="relative flex-1 sm:w-56">
                        <Search
                          size={14}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                        />
                        <input
                          type="text"
                          value={reporterOpenSearch}
                          onChange={(e) => setReporterOpenSearch(e.target.value)}
                          placeholder="రిపోర్టర్ పేరు, మండలం, ఫోన్..."
                          className="w-full pl-8 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:border-indigo-500 focus:bg-white transition-colors"
                        />
                      </div>

                      <select
                        value={reporterOpenDistrict}
                        onChange={(e) => setReporterOpenDistrict(e.target.value)}
                        className="bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold px-2.5 py-1.5 outline-none focus:border-indigo-500 text-gray-700 cursor-pointer shrink-0"
                      >
                        <option value="ALL">అన్ని జిల్లాలు ({allReportersStats.length})</option>
                        {ALL_EDITIONS_LIST.map((ed) => (
                          <optgroup key={ed.code} label={`${ed.nativeName} (${ed.code})`}>
                            {ed.districts.map((d) => (
                              <option key={`${ed.code}-${d}`} value={d}>
                                {d}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                  </div>

                  {filteredOpenReporters.length === 0 ? (
                    <div className="py-12 text-center text-gray-400 font-bold bg-gray-50/50 rounded-xl border border-dashed border-gray-200">
                      {reporterOpenTab === 'OPENED' ? (
                        <p>ఈ తేదీన ఎంచుకున్న ఫిల్టర్‌కు అనుగుణంగా యాప్ ఓపెన్ చేసిన రిపోర్టర్లు ఎవరూ లేరు.</p>
                      ) : reporterOpenTab === 'NOT_OPENED' ? (
                        <p className="text-emerald-700">
                          🎉 అభినందనలు! ఈ తేదీన రిపోర్టర్లందరూ యాప్ ఓపెన్ చేశారు.
                        </p>
                      ) : (
                        <p>రిపోర్టర్లు ఎవరూ కనిపించలేదు.</p>
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100 max-h-[520px] overflow-y-auto custom-scrollbar pr-1">
                      {filteredOpenReporters.map((rep) => {
                        const isOpenedOnDate = rep.openTimeFormatted !== undefined;
                        const cleanPhone = getClean10DigitPhone(rep.phone);

                        return (
                          <div
                            key={rep.id}
                            className="py-3 px-2 hover:bg-indigo-50/30 rounded-xl transition-colors flex flex-col md:flex-row justify-between items-start md:items-center gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="relative shrink-0">
                                {rep.photoUrl ? (
                                  <img
                                    src={rep.photoUrl}
                                    alt={rep.name}
                                    className="w-10 h-10 rounded-full object-cover border border-gray-200"
                                  />
                                ) : (
                                  <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-indigo-100 to-teal-100 text-indigo-900 font-bold text-sm flex items-center justify-center font-sans border border-indigo-200">
                                    {rep.name ? rep.name.charAt(0).toUpperCase() : 'R'}
                                  </div>
                                )}
                                <span
                                  className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${
                                    isOpenedOnDate ? 'bg-emerald-500 animate-pulse' : 'bg-gray-300'
                                  }`}
                                  title={
                                    isOpenedOnDate
                                      ? 'యాప్ ఓపెన్ చేశారు'
                                      : 'యాప్ ఇంకా ఓపెన్ చేయలేదు'
                                  }
                                ></span>
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-gray-900 text-base leading-tight truncate">
                                    {rep.name}
                                  </span>
                                  {rep.role && (
                                    <span className="text-[10px] bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded font-sans font-semibold">
                                      {rep.role === UserRole.REGIONAL_INCHARGE ||
                                      rep.role === 'REGIONAL_INCHARGE'
                                        ? 'ఇన్‌ఛార్జ్'
                                        : rep.role === UserRole.STAFF_REPORTER ||
                                          rep.role === 'STAFF_REPORTER'
                                        ? 'స్టాఫ్ రిపోర్టర్'
                                        : 'రిపోర్టర్'}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 text-xs text-gray-600 mt-1 flex-wrap">
                                  <span className="bg-slate-100 text-slate-700 font-semibold px-2 py-0.5 rounded text-[11px]">
                                    📍 {rep.district} {rep.mandal ? `• ${rep.mandal}` : ''}
                                  </span>
                                  {cleanPhone && (
                                    <span className="font-mono text-gray-500 text-[11px]">
                                      📞 {formatDisplayPhone(rep.phone)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 flex-wrap md:flex-nowrap shrink-0 self-stretch md:self-auto justify-between md:justify-end">
                              {isOpenedOnDate ? (
                                <div className="bg-emerald-50 border border-emerald-200/80 rounded-xl px-3 py-1.5 flex items-center gap-2">
                                  <Clock size={14} className="text-emerald-600 shrink-0" />
                                  <div>
                                    <div className="text-xs font-black text-emerald-900 font-sans flex items-center gap-1.5">
                                      <span>
                                        {rep.firstOpenFormatted || rep.openTimeFormatted}
                                      </span>
                                      <span className="text-[10px] bg-emerald-200/80 text-emerald-900 px-1.5 py-0.2 rounded font-medium">
                                        {rep.timeAgoFormatted}
                                      </span>
                                    </div>
                                    <span className="text-[10px] text-emerald-700 font-semibold block">
                                      {rep.firstOpenFormatted &&
                                      rep.firstOpenFormatted !== rep.openTimeFormatted
                                        ? `మొదటి ఓపెన్ (చివరిగా: ${rep.openTimeFormatted})`
                                        : 'మొదటిసారి యాప్ ఓపెన్'}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <div className="bg-rose-50 border border-rose-200/80 rounded-xl px-3 py-1.5 flex items-center gap-2">
                                  <Clock size={14} className="text-rose-600 shrink-0" />
                                  <div>
                                    <span className="text-xs font-bold text-rose-800 block">
                                      ఇంకా ఓపెన్ చేయలేదు
                                    </span>
                                    <span className="text-[10px] text-gray-500 font-semibold block">
                                      {rep.daysInactive === 0
                                        ? 'చివరి వార్త: ఈ రోజు'
                                        : `చివరి వార్త: ${rep.daysInactive} రోజుల క్రితం`}
                                    </span>
                                  </div>
                                </div>
                              )}

                              <div className="min-w-28">
                                {rep.dateNewsCount > 0 ? (
                                  <button
                                    onClick={() =>
                                      openPopup('reporter', rep.id, `రిపోర్టర్: ${rep.name}`)
                                    }
                                    className="inline-flex items-center gap-1 bg-green-100 hover:bg-green-200 text-green-800 text-xs font-bold px-2.5 py-1 rounded-lg transition-colors"
                                  >
                                    <CheckCircle size={12} />
                                    <span>{rep.dateNewsCount} వార్తలు</span>
                                  </button>
                                ) : isOpenedOnDate ? (
                                  <span
                                    className="inline-flex items-center gap-1 bg-blue-100 text-blue-800 text-[11px] font-bold px-2 py-1 rounded-lg"
                                    title="వార్తలు పెట్టకపోయినా యాప్ ఓపెన్ చేసి అలర్ట్‌గా ఉన్నారు"
                                  >
                                    <Eye size={12} />
                                    <span>వార్తలు లేవు (అలర్ట్)</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 text-[11px] font-bold px-2 py-1 rounded-lg">
                                    <AlertTriangle size={11} />
                                    <span>వార్తలు లేవు</span>
                                  </span>
                                )}
                              </div>

                              {cleanPhone && (
                                <div className="flex items-center gap-1">
                                  <a
                                    href={`tel:+91${cleanPhone}`}
                                    className="p-2 rounded-xl bg-gray-100 hover:bg-teal-100 text-gray-700 hover:text-teal-800 transition-colors"
                                    title="ఫోన్ కాల్ చేయండి"
                                  >
                                    <Phone size={14} />
                                  </a>
                                  <a
                                    href={`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(
                                      isOpenedOnDate && rep.dateNewsCount === 0
                                        ? `నమస్కారం ${rep.name} గారు, మీరు ఈ రోజు ${
                                            rep.firstOpenFormatted || rep.openTimeFormatted
                                          } కి AlfaNews యాప్ ఓపెన్ చేసి చూశారు. మీ ప్రాంత తాజా వార్తలు ఏవైనా ఉంటే వెంటనే AlfaNews లో అప్‌లోడ్ చేయగలరు.`
                                        : isOpenedOnDate && rep.dateNewsCount > 0
                                        ? `నమస్కారం ${rep.name} గారు, AlfaNews డెస్క్ నుండి... నేడు మీరు పంపిన ${rep.dateNewsCount} వార్తలకు ధన్యవాదాలు. మీ ప్రాంత తాజా వార్తలను ఎప్పటికప్పుడు అందిస్తూ ఉండగలరు.`
                                        : `నమస్కారం ${rep.name} గారు, ఈ రోజు మీరు AlfaNews యాప్ ని ఇంకా ఓపెన్ చేయలేదు. దయచేసి యాప్ ఓపెన్ చేసి మీ ప్రాంత తాజా వార్తలు మరియు అప్‌డేట్స్‌ను పరిశీలించండి.`
                                    )}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 hover:text-emerald-800 transition-colors"
                                    title="వాట్సాప్ సందేశం"
                                  >
                                    <MessageSquare size={14} />
                                  </a>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: COMPREHENSIVE REPORTER PERFORMANCE & DEADLINE ANALYTICS            */}
      {/* ========================================================================= */}
      {activeTab === 'performance' && (
        <div className="space-y-6">
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center">
              <p className="text-xs font-bold text-gray-500">మొత్తం రిపోర్టర్లు</p>
              <h4 className="text-2xl font-black text-gray-900 font-sans mt-1">
                {summaryMetrics.total}
              </h4>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-center">
              <p className="text-xs font-bold text-amber-800">🆕 కొత్తగా చేరినవారు</p>
              <h4 className="text-2xl font-black text-amber-950 font-sans mt-1">
                {summaryMetrics.newlyJoined}
              </h4>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-center">
              <p className="text-xs font-bold text-emerald-800">⚡ ఈ రోజు యాక్టివ్</p>
              <h4 className="text-2xl font-black text-emerald-950 font-sans mt-1">
                {summaryMetrics.activeToday}
              </h4>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-center">
              <p className="text-xs font-bold text-blue-800">📈 గత 7 రోజులు యాక్టివ్</p>
              <h4 className="text-2xl font-black text-blue-950 font-sans mt-1">
                {summaryMetrics.activeThisWeek}
              </h4>
            </div>

            <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 text-center">
              <p className="text-xs font-bold text-orange-800">⚠️ డెడ్‌లైన్ సమీపిస్తోంది</p>
              <h4 className="text-2xl font-black text-orange-950 font-sans mt-1">
                {summaryMetrics.inDeadline}
              </h4>
            </div>

            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-center">
              <p className="text-xs font-bold text-red-800">🔴 హోదా రద్దు ప్రమాదం</p>
              <h4 className="text-2xl font-black text-red-950 font-sans mt-1">
                {summaryMetrics.criticalCount}
              </h4>
            </div>
          </div>

          {/* Filter & Search Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
                <button
                  onClick={() => setStatusFilter('ALL')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    statusFilter === 'ALL'
                      ? 'bg-gray-900 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  మొత్తం ({summaryMetrics.total})
                </button>
                <button
                  onClick={() => setStatusFilter('NEW')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    statusFilter === 'NEW'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'bg-amber-50 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  🆕 కొత్తగా చేరినవారు ({summaryMetrics.newlyJoined})
                </button>
                <button
                  onClick={() => setStatusFilter('DEADLINE')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    statusFilter === 'DEADLINE'
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'bg-orange-50 text-orange-900 hover:bg-orange-100'
                  }`}
                >
                  ⚠️ డెడ్‌లైన్ సమీపిస్తున్నవారు ({summaryMetrics.inDeadline})
                </button>
                <button
                  onClick={() => setStatusFilter('CRITICAL')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    statusFilter === 'CRITICAL'
                      ? 'bg-red-700 text-white shadow-sm'
                      : 'bg-red-50 text-red-900 hover:bg-red-100'
                  }`}
                >
                  🔴 హోదా రద్దు ప్రమాదం ({summaryMetrics.criticalCount})
                </button>
                <button
                  onClick={() => setStatusFilter('ACTIVE_TODAY')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    statusFilter === 'ACTIVE_TODAY'
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                  }`}
                >
                  ⚡ ఈ రోజు రాసినవారు ({summaryMetrics.activeToday})
                </button>
                <button
                  onClick={() => setStatusFilter('ACTIVE_WEEK')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    statusFilter === 'ACTIVE_WEEK'
                      ? 'bg-blue-700 text-white shadow-sm'
                      : 'bg-blue-50 text-blue-900 hover:bg-blue-100'
                  }`}
                >
                  📈 గత 7 రోజులు రాసినవారు ({summaryMetrics.activeThisWeek})
                </button>
                <button
                  onClick={() => setStatusFilter('ZERO_POSTS')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    statusFilter === 'ZERO_POSTS'
                      ? 'bg-gray-700 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  🛑 సున్నా వార్తలు ({summaryMetrics.zeroPosts})
                </button>
              </div>

              <button
                onClick={handleSyncReporterStats}
                disabled={syncingStats}
                className="bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
                title="వార్తల గణాంకాలను సర్వర్ నుండి తిరిగి లెక్కించండి"
              >
                <RefreshCw size={14} className={syncingStats ? 'animate-spin' : ''} />
                <span>{syncingStats ? 'సింక్ అవుతోంది...' : 'లెక్కలు సింక్ చేయండి'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-gray-100">
              <div className="relative">
                <Search className="absolute left-3 top-3 text-gray-400" size={16} />
                <input
                  type="text"
                  placeholder="పేరు, ఫోన్, జిల్లా, మండలం..."
                  value={performanceSearch}
                  onChange={(e) => setPerformanceSearch(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl py-2 pl-9 pr-3 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
                />
              </div>

              <div>
                <select
                  value={selectedDistrictFilter}
                  onChange={(e) => setSelectedDistrictFilter(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl py-2 px-3 text-sm focus:ring-2 focus:ring-teal-500 outline-none font-bold"
                >
                  <option value="ALL">అన్ని జిల్లాలు (All Districts)</option>
                  {ALL_EDITIONS_LIST.map((ed) => (
                    <optgroup key={ed.code} label={`${ed.nativeName} (${ed.code})`}>
                      {ed.districts.map((d) => (
                        <option key={`${ed.code}-perf-${d}`} value={d}>
                          {d}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <select
                  value={sortField}
                  onChange={(e) => setSortField(e.target.value as PerformanceSortField)}
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl py-2 px-3 text-sm focus:ring-2 focus:ring-teal-500 outline-none font-bold text-gray-800"
                >
                  <option value="totalNewsCount">📊 మొత్తం వార్తల వారీగా</option>
                  <option value="todayNewsCount">⚡ ఈ రోజు వార్తల వారీగా</option>
                  <option value="lastWeekNewsCount">🗓️ గత 7 రోజుల వార్తల వారీగా</option>
                  <option value="daysInactive">⚠️ డెడ్‌లైన్ / ఇనాక్టివిటీ వారీగా</option>
                  <option value="joinedAt">📅 చేరిన తేదీ వారీగా (Join Date)</option>
                  <option value="lastPostTimestamp">🕒 చివరి వార్త తేదీ వారీగా</option>
                  <option value="district">📍 జిల్లా వారీగా</option>
                  <option value="name">👤 పేరు వారీగా</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                  className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold py-2 px-3 rounded-xl text-sm transition-colors flex items-center justify-center gap-2 border border-gray-200"
                >
                  <ArrowUpDown size={16} />
                  <span>
                    {sortDirection === 'desc'
                      ? 'ఎక్కువ నుండి తక్కువ (High to Low)'
                      : 'తక్కువ నుండి ఎక్కువ (Low to High)'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Reporters Table / Cards List */}
          {loadingReporters ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <div className="animate-spin rounded-full h-10 w-10 border-4 border-teal-600 border-t-transparent"></div>
              <p className="text-gray-500 font-bold">రిపోర్టర్ల పనితీరు విశ్లేషణ లోడ్ అవుతోంది...</p>
            </div>
          ) : filteredPerformanceReporters.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border text-center text-gray-400 font-bold">
              రిపోర్టర్లు ఎవరూ కనుగొనబడలేదు.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
              {/* Desktop Table View */}
              <div className="overflow-x-auto w-full hidden md:block">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50 text-gray-700 text-xs font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3 text-left">రిపోర్టర్ & వివరాలు</th>
                      <th className="px-4 py-3 text-left">ఫోన్ & సంప్రదింపు</th>
                      <th className="px-4 py-3 text-left">ప్రాంతం (జిల్లా/మండలం)</th>
                      <th className="px-4 py-3 text-center">ఈ రోజు</th>
                      <th className="px-4 py-3 text-center">గత 7 రోజులు</th>
                      <th className="px-4 py-3 text-center">మొత్తం వార్తలు</th>
                      <th className="px-4 py-3 text-left">స్టేటస్ / డెడ్‌లైన్ హెచ్చరిక</th>
                      <th className="px-4 py-3 text-right">చర్యలు</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 text-sm">
                    {filteredPerformanceReporters.map((rep) => {
                      const cleanPhone = getClean10DigitPhone(rep.phone);
                      return (
                        <tr key={rep.id} className="hover:bg-teal-50/30 transition-colors">
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-teal-100 text-teal-800 font-bold flex items-center justify-center text-base shrink-0">
                                {rep.photoUrl ? (
                                  <img
                                    src={rep.photoUrl}
                                    alt={rep.name}
                                    className="w-full h-full rounded-full object-cover"
                                  />
                                ) : rep.name ? (
                                  rep.name.charAt(0).toUpperCase()
                                ) : (
                                  'R'
                                )}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-gray-900 text-base">
                                    {rep.name}
                                  </span>
                                  {rep.isNewlyJoined && (
                                    <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                                      🆕 కొత్త
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-gray-500">
                                  చేరిన తేదీ:{' '}
                                  <span className="font-semibold text-gray-700">
                                    {formatIstReadableDate(rep.joinedAt)}
                                  </span>
                                  {rep.isNewlyJoined && ` (${rep.daysSinceJoined} రోజుల క్రితం)`}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5 whitespace-nowrap">
                            {cleanPhone ? (
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-gray-900">
                                  {formatDisplayPhone(rep.phone)}
                                </span>
                                <a
                                  href={`tel:+91${cleanPhone}`}
                                  className="bg-teal-50 text-teal-700 hover:bg-teal-100 p-1.5 rounded-lg transition-colors"
                                  title="డైరెక్ట్ కాల్"
                                >
                                  <Phone size={14} />
                                </a>
                                <a
                                  href={`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(
                                    `నమస్కారం ${rep.name} గారు, AlfaNews డెస్క్ నుండి...`
                                  )}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="bg-green-50 text-green-700 hover:bg-green-100 p-1.5 rounded-lg transition-colors"
                                  title="వాట్సాప్ మెసేజ్"
                                >
                                  <MessageSquare size={14} />
                                </a>
                              </div>
                            ) : (
                              <span className="text-gray-400 text-xs">నంబర్ లేదు</span>
                            )}
                          </td>

                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="font-bold text-gray-800">{rep.district}</div>
                            {rep.mandal && <div className="text-xs text-gray-500">{rep.mandal}</div>}
                          </td>

                          <td className="px-4 py-3.5 text-center">
                            <span
                              className={`font-black font-sans text-base ${
                                rep.todayNewsCount > 0 ? 'text-green-600' : 'text-gray-400'
                              }`}
                            >
                              {rep.todayNewsCount}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-center">
                            <span
                              className={`font-black font-sans text-base ${
                                rep.lastWeekNewsCount > 0 ? 'text-blue-600' : 'text-gray-400'
                              }`}
                            >
                              {rep.lastWeekNewsCount}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-center">
                            <span className="font-black font-sans text-base text-gray-900">
                              {rep.totalNewsCount}
                            </span>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="space-y-1">
                              {rep.exemptFromInactivity ? (
                                <span className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-700 text-xs font-bold px-2.5 py-1 rounded-full">
                                  <span>మినహాయింపు (Exempt)</span>
                                </span>
                              ) : (
                                <>
                                  {rep.deadlineStatus === 'ACTIVE' && (
                                    <span className="inline-flex items-center gap-1.5 bg-green-100 text-green-800 text-xs font-bold px-2.5 py-1 rounded-full">
                                      <CheckCircle size={12} />
                                      <span>చురుకుగా ఉన్నారు (Active)</span>
                                    </span>
                                  )}
                                  {rep.deadlineStatus === 'NORMAL' && (
                                    <span className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-full border border-emerald-200">
                                      <span>సాధారణం ({rep.daysInactive}d క్రితం)</span>
                                    </span>
                                  )}
                                  {rep.deadlineStatus === 'ATTENTION' && (
                                    <span className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-900 text-xs font-bold px-2.5 py-1 rounded-full border border-amber-200">
                                      <Clock size={12} />
                                      <span>శ్రద్ధ అవసరం ({rep.daysInactive} రోజులు)</span>
                                    </span>
                                  )}
                                  {rep.deadlineStatus === 'APPROACHING_DEADLINE' && (
                                    <span className="inline-flex items-center gap-1.5 bg-orange-100 text-orange-900 text-xs font-bold px-2.5 py-1 rounded-full border border-orange-300">
                                      <AlertTriangle size={12} />
                                      <span>డెడ్‌లైన్ సమీపిస్తోంది ({rep.daysInactive}d)</span>
                                    </span>
                                  )}
                                  {rep.deadlineStatus === 'CRITICAL_DEADLINE' && (
                                    <span className="inline-flex items-center gap-1.5 bg-red-100 text-red-900 text-xs font-black px-2.5 py-1 rounded-full border border-red-300 animate-pulse">
                                      <ShieldAlert size={12} />
                                      <span>హోదా రద్దు ప్రమాదం ({rep.daysInactive}d)</span>
                                    </span>
                                  )}
                                  {rep.deadlineStatus === 'NEW_NO_POSTS' && (
                                    <span className="inline-flex items-center gap-1.5 bg-purple-100 text-purple-900 text-xs font-bold px-2.5 py-1 rounded-full">
                                      <Sparkles size={12} />
                                      <span>కొత్త రిపోర్టర్ (ప్రారంభించాలి)</span>
                                    </span>
                                  )}
                                  {rep.deadlineStatus === 'INACTIVE_ZERO' && (
                                    <span className="inline-flex items-center gap-1.5 bg-gray-100 text-gray-700 text-xs font-bold px-2.5 py-1 rounded-full">
                                      <span>ఇనాక్టివ్ (0 వార్తలు)</span>
                                    </span>
                                  )}
                                </>
                              )}

                              {rep.lastPostTimestamp && (
                                <div className="text-[11px] text-gray-500">
                                  చివరి వార్త: {formatIstReadableDate(rep.lastPostTimestamp)}
                                </div>
                              )}
                            </div>
                          </td>

                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() =>
                                  openPopup(
                                    'reporter_all_time',
                                    rep.id,
                                    `${rep.name} - మొత్తం ప్రచురించిన వార్తలు`
                                  )
                                }
                                className="bg-teal-50 hover:bg-teal-100 text-teal-800 font-bold px-2.5 py-1.5 rounded-lg text-xs transition-colors border border-teal-200"
                                title="వార్తలు చూడండి"
                              >
                                వార్తలు ({rep.totalNewsCount})
                              </button>
                              <button
                                onClick={() => handleDowngradeReporter(rep.id, rep.name)}
                                className="bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold px-2.5 py-1.5 rounded-lg text-xs transition-colors border border-amber-200 flex items-center gap-1"
                                title="రిపోర్టర్ హోదా తొలగించి సబ్‌స్క్రైబర్‌గా మార్చు"
                              >
                                <UserMinus size={13} />
                                <span>హోదా మార్చు</span>
                              </button>
                              <button
                                onClick={() => handleDeleteReporter(rep.id, rep.name)}
                                className="bg-red-50 hover:bg-red-100 text-red-700 font-bold p-1.5 rounded-lg text-xs transition-colors border border-red-200"
                                title="ఖాతాను శాశ్వతంగా తొలగించు"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Responsive Cards View */}
              <div className="divide-y divide-gray-200 md:hidden">
                {filteredPerformanceReporters.map((rep) => {
                  const cleanPhone = getClean10DigitPhone(rep.phone);
                  return (
                    <div key={rep.id} className="p-4 space-y-3">
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-full bg-teal-100 text-teal-800 font-bold flex items-center justify-center text-lg shrink-0">
                            {rep.photoUrl ? (
                              <img
                                src={rep.photoUrl}
                                alt={rep.name}
                                className="w-full h-full rounded-full object-cover"
                              />
                            ) : rep.name ? (
                              rep.name.charAt(0).toUpperCase()
                            ) : (
                              'R'
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-bold text-gray-900 text-lg leading-tight">
                                {rep.name}
                              </h4>
                              {rep.isNewlyJoined && (
                                <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                                  🆕 కొత్త రిపోర్టర్
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500 font-semibold">
                              📍 {rep.district} {rep.mandal ? `• ${rep.mandal}` : ''}
                            </p>
                          </div>
                        </div>

                        <button
                          onClick={() =>
                            openPopup('reporter_all_time', rep.id, `${rep.name} - మొత్తం వార్తలు`)
                          }
                          className="bg-gray-100 hover:bg-teal-50 hover:text-teal-700 text-gray-800 font-bold px-3 py-1.5 rounded-xl text-xs border border-gray-200"
                        >
                          వార్తలు: {rep.totalNewsCount}
                        </button>
                      </div>

                      {cleanPhone && (
                        <div className="flex items-center justify-between bg-gray-50 p-2.5 rounded-xl border border-gray-100">
                          <div className="font-mono font-bold text-gray-900 text-sm">
                            📞 {formatDisplayPhone(rep.phone)}
                          </div>
                          <div className="flex items-center gap-2">
                            <a
                              href={`tel:+91${cleanPhone}`}
                              className="bg-teal-600 text-white px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1"
                            >
                              <Phone size={12} /> కాల్
                            </a>
                            <a
                              href={`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(
                                `నమస్కారం ${rep.name} గారు, AlfaNews డెస్క్ నుండి...`
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              className="bg-green-600 text-white px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1"
                            >
                              <MessageSquare size={12} /> వాట్సాప్
                            </a>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2 bg-gray-50 p-2.5 rounded-xl text-center text-xs">
                        <div>
                          <span className="text-gray-500 block">ఈ రోజు</span>
                          <span
                            className={`font-black font-sans text-base ${
                              rep.todayNewsCount > 0 ? 'text-green-600' : 'text-gray-400'
                            }`}
                          >
                            {rep.todayNewsCount}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-500 block">గత 7 రోజులు</span>
                          <span
                            className={`font-black font-sans text-base ${
                              rep.lastWeekNewsCount > 0 ? 'text-blue-600' : 'text-gray-400'
                            }`}
                          >
                            {rep.lastWeekNewsCount}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-500 block">మొత్తం</span>
                          <span className="font-black font-sans text-base text-gray-900">
                            {rep.totalNewsCount}
                          </span>
                        </div>
                      </div>

                      <div className="flex justify-between items-center text-xs pt-1">
                        <span className="text-gray-500">
                          చేరిన తేదీ:{' '}
                          <span className="font-bold text-gray-700">
                            {formatIstReadableDate(rep.joinedAt)}
                          </span>
                        </span>
                        {rep.deadlineStatus === 'ACTIVE' && (
                          <span className="text-green-700 font-bold">🟢 చురుకుగా ఉన్నారు</span>
                        )}
                        {rep.deadlineStatus === 'ATTENTION' && (
                          <span className="text-amber-700 font-bold">
                            🟡 శ్రద్ధ అవసరం ({rep.daysInactive}d)
                          </span>
                        )}
                        {rep.deadlineStatus === 'APPROACHING_DEADLINE' && (
                          <span className="text-orange-700 font-bold">
                            🟠 డెడ్‌లైన్ సమీపిస్తోంది ({rep.daysInactive}d)
                          </span>
                        )}
                        {rep.deadlineStatus === 'CRITICAL_DEADLINE' && (
                          <span className="text-red-700 font-black">
                            🔴 హోదా రద్దు ప్రమాదం ({rep.daysInactive}d)
                          </span>
                        )}
                        {rep.deadlineStatus === 'NEW_NO_POSTS' && (
                          <span className="text-purple-700 font-bold">🆕 కొత్త రిపోర్టర్</span>
                        )}
                        {rep.deadlineStatus === 'INACTIVE_ZERO' && (
                          <span className="text-gray-500">ఇనాక్టివ్ (0 వార్తలు)</span>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                        <button
                          onClick={() => handleDowngradeReporter(rep.id, rep.name)}
                          className="bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold px-3 py-1.5 rounded-xl text-xs border border-amber-200 flex items-center justify-center gap-1"
                        >
                          <UserMinus size={13} /> హోదా మార్చు
                        </button>
                        <button
                          onClick={() => handleDeleteReporter(rep.id, rep.name)}
                          className="bg-red-50 hover:bg-red-100 text-red-700 font-bold px-3 py-1.5 rounded-xl text-xs border border-red-200 flex items-center justify-center gap-1"
                          title="ఖాతా తొలగించు"
                        >
                          <Trash2 size={13} /> తొలగించు
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* POPUP MODAL: NEWS LIST WITH EDIT & DELETE                                 */}
      {/* ========================================================================= */}
      {isPopupOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-gray-200 flex justify-between items-center bg-gray-50">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-6 bg-red-600 rounded-full"></span>
                <h3 className="text-xl font-bold text-gray-900 font-ramabhadra">{popupTitle}</h3>
                <span className="bg-red-100 text-red-800 text-xs font-bold px-2.5 py-1 rounded-full font-sans ml-2">
                  {filteredPopupPosts.length} వార్తలు
                </span>
              </div>
              <button
                onClick={() => setIsPopupOpen(false)}
                className="text-gray-400 hover:text-gray-700 hover:bg-gray-100 p-2 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 custom-scrollbar">
              {loadingPopupPosts ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3">
                  <div className="animate-spin rounded-full h-8 w-8 border-3 border-red-600 border-t-transparent"></div>
                  <p className="text-gray-500 font-bold">వార్తలు లోడ్ అవుతున్నాయి...</p>
                </div>
              ) : filteredPopupPosts.length === 0 ? (
                <div className="text-center py-16 text-gray-400 font-bold">వార్తలు ఏవీ లేవు.</div>
              ) : (
                filteredPopupPosts.map((post) => {
                  const headlineText =
                    getLocalizedText(post.headline, (post.language || 'te') as any) || 'శీర్షిక లేదు';
                  const attr = resolvePostAuthorAttribution(post, reportersMap, extraUsersMap);
                  return (
                    <div
                      key={getPostKey(post)}
                      className="border border-gray-200 rounded-xl p-4 hover:border-red-200 transition-colors flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white shadow-xs"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                          <span className="text-xs font-sans text-gray-500 font-semibold">
                            📅 {formatIstReadableDate(post.timestamp)}
                          </span>
                          <span className="bg-red-50 text-red-700 text-xs px-2 py-0.5 rounded-md font-bold">
                            {resolvePrimaryCategory(post)}
                          </span>
                          {post.location && (
                            <span className="bg-gray-100 text-gray-700 text-xs px-2 py-0.5 rounded-md font-bold">
                              📌 {post.location}
                            </span>
                          )}
                          {post.district && (
                            <span className="bg-teal-50 text-teal-800 text-xs px-2 py-0.5 rounded-md font-bold">
                              🏛️ {post.district}
                            </span>
                          )}
                        </div>
                        <h4 className="text-base md:text-lg font-bold text-gray-900 leading-snug line-clamp-2">
                          {headlineText}
                        </h4>
                        <p className="text-xs text-gray-500 mt-1">
                          ✍️ రిపోర్టర్ / సోర్స్:{' '}
                          <span className="font-bold text-gray-700">{attr.displayName}</span>
                          {attr.isCrossMandal && (
                            <span className="ml-2 bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded text-[10px] font-bold">
                              క్రాస్-మండల (Alfa News Desk)
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                        <button
                          onClick={() => {
                            setIsPopupOpen(false);
                            onEditPost(post);
                          }}
                          className="flex items-center gap-1 bg-blue-50 text-blue-700 hover:bg-blue-100 px-3 py-2 rounded-xl text-xs font-bold transition-colors border border-blue-100"
                        >
                          <Edit2 size={14} />
                          <span>ఎడిట్</span>
                        </button>
                        <button
                          onClick={() => handleDeletePost(post)}
                          className="flex items-center gap-1 bg-red-50 text-red-600 hover:bg-red-100 px-3 py-2 rounded-xl text-xs font-bold transition-colors border border-red-100"
                        >
                          <Trash2 size={14} />
                          <span>తొలగించు</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-gray-200 bg-gray-50 flex justify-end">
              <button
                onClick={() => setIsPopupOpen(false)}
                className="bg-gray-200 text-gray-800 px-6 py-2.5 rounded-xl font-bold hover:bg-gray-300 transition-colors text-sm"
              >
                మూసివేయి (Close)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DailyReportPage;
