import test from 'node:test';
import assert from 'node:assert/strict';
import { UserRole, type User } from '../types.ts';
import {
  CATEGORY_LOCAL_LABEL,
  CATEGORY_OTHER_LABEL,
  CATEGORY_STATE_LABEL,
  computeDailyBreakdown,
  computeReporterAppOpenStats,
  computeTotalDailyAppOpens,
  deduplicatePosts,
  getIstDayRangeMs,
  getTodayIstDateKey,
  isMachineOrScraperId,
  isPublishedPost,
  resolvePostAuthorAttribution,
  resolvePrimaryCategory,
  shiftIstDateKey,
  type DistrictReporterStats,
  type NewsPostWithCollection,
} from './dailyReportHelpers.ts';

test('IST date helpers handle calendar shifts and day ranges accurately', () => {
  // 2026-12-09 18:45 UTC == 2026-12-10 00:15 IST
  const utcEveningMs = Date.parse('2026-12-09T18:45:00.000Z');
  assert.equal(getTodayIstDateKey(utcEveningMs), '2026-12-10');

  assert.equal(shiftIstDateKey('2026-12-10', -1), '2026-12-09');
  assert.equal(shiftIstDateKey('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftIstDateKey('2024-03-01', -1), '2024-02-29');
  assert.equal(shiftIstDateKey('2026-12-31', 1), '2027-01-01');

  const { startMs, endMs } = getIstDayRangeMs('2026-12-09');
  assert.equal(startMs, Date.parse('2026-12-08T18:30:00.000Z'));
  assert.equal(endMs, Date.parse('2026-12-09T18:29:59.999Z'));
});

test('isPublishedPost filters unpublished/hidden posts and deduplicatePosts preserves unique docs per collection', () => {
  assert.equal(isPublishedPost({ approved: true, status: 'published' }), true);
  assert.equal(isPublishedPost({ approved: false, status: 'published' }), false);
  assert.equal(isPublishedPost({ approved: true, status: 'REPORTED_HIDDEN' }), false);
  assert.equal(isPublishedPost({ approved: true, status: 'FAILED' }), false);
  assert.equal(isPublishedPost({ approved: true, status: 'PENDING' }), false);

  const deduped = deduplicatePosts([
    { id: 'abc', collectionName: 'news' },
    { id: 'abc', collectionName: 'news' },
    { id: 'abc', collectionName: 'news_hi' },
  ]);
  assert.equal(deduped.length, 2);
});

test('isMachineOrScraperId detects Telugu & expansion scraper IDs, bots, and Alfa Desk masks', () => {
  assert.equal(isMachineOrScraperId('rep1'), true);
  assert.equal(isMachineOrScraperId('rep20'), true);
  assert.equal(isMachineOrScraperId('rep_hi_1'), true);
  assert.equal(isMachineOrScraperId('rep_pa_10'), true);
  assert.equal(isMachineOrScraperId('rep_gu_4'), true);
  assert.equal(isMachineOrScraperId('rep_en_7'), true);
  assert.equal(isMachineOrScraperId('BOT_Cartoonist'), true);
  assert.equal(isMachineOrScraperId('BOT_Affiliate'), true);
  assert.equal(isMachineOrScraperId('ALFA_DESK'), true);
  assert.equal(isMachineOrScraperId('system'), true);

  // Real Firebase UIDs must never be flagged
  assert.equal(isMachineOrScraperId('K8xP9mQ2vR7wZ1nB4cL6jT3hY5s2'), false);
  assert.equal(isMachineOrScraperId('reporter_uid_custom_123'), false);
});

test('resolvePostAuthorAttribution credits cross-mandal Alfa News Desk posts to originalReporterId and blocks fake Desk entries', () => {
  const reportersMap = new Map<string, User>([
    [
      'uid_khaleel',
      {
        id: 'uid_khaleel',
        name: 'రిపోర్టర్ ఎండీ ఖలీల్',
        role: UserRole.REPORTER,
        district: 'సంగారెడ్డి',
        assignedMandal: 'జహీరాబాద్',
      },
    ],
  ]);

  // Cross-mandal post masked publicly as ALFA_DESK but submitted by uid_khaleel
  const crossMandal = resolvePostAuthorAttribution(
    {
      id: 'p1',
      approved: true,
      isReporter: true,
      originalReporterId: 'uid_khaleel',
      reporter: { id: 'ALFA_DESK', name: 'Alfa News Desk' },
    },
    reportersMap
  );
  assert.equal(crossMandal.kind, 'REPORTER');
  assert.equal(crossMandal.reporterId, 'uid_khaleel');
  assert.equal(crossMandal.displayName, 'రిపోర్టర్ ఎండీ ఖలీల్');
  assert.equal(crossMandal.isCrossMandal, true);

  // Desk post with ALFA_DESK and NO originalReporterId must NOT appear as a district reporter
  const deskOnly = resolvePostAuthorAttribution(
    {
      id: 'p2',
      approved: true,
      isReporter: true,
      reporter: { id: 'ALFA_DESK', name: 'Alfa News Desk' },
    },
    reportersMap
  );
  assert.equal(deskOnly.kind, 'DESK');
  assert.equal(deskOnly.reporterId, null);

  // Expansion Hindi scraper post (rep_hi_3) with isReporter: true must classify as AUTOMATION
  const hiScraper = resolvePostAuthorAttribution(
    {
      id: 'p3',
      approved: true,
      isReporter: true,
      sourceUrl: 'https://example.com/news',
      reporter: { id: 'rep_hi_3', name: 'संदीप तिवारी' },
    },
    reportersMap
  );
  assert.equal(hiScraper.kind, 'AUTOMATION');

  // Citizen submission must classify as CITIZEN
  const citizen = resolvePostAuthorAttribution(
    {
      id: 'p4',
      approved: true,
      isCitizen: true,
      reporter: { id: 'some_user', name: 'సిటిజెన్ పోస్ట్' },
    },
    reportersMap
  );
  assert.equal(citizen.kind, 'CITIZEN');
});

test('resolvePrimaryCategory strips Twitter handles, source names, districts, and normalizes to canonical categories', () => {
  // Twitter scraper polluted array
  assert.equal(
    resolvePrimaryCategory({
      sourceName: 'X (@revanth_anumula)',
      categories: ['X (@revanth_anumula)', 'Social', 'రాజకీయం', 'ముఖ్యాంశాలు', 'Local', 'హైదరాబాద్'],
      district: 'హైదరాబాద్',
    }),
    'రాజకీయం (Politics)'
  );

  // English Politics collapses into same canonical category as Telugu రాజకీయం
  assert.equal(
    resolvePrimaryCategory({
      category: 'Politics',
      categories: ['Politics', 'State'],
    }),
    'రాజకీయం (Politics)'
  );

  // Auto-content cartoon with singular `category` and no `categories` array
  assert.equal(
    resolvePrimaryCategory({
      type: 'cartoon',
      category: 'కార్టూన్',
    }),
    'కార్టూన్ (Cartoon)'
  );

  // Local news with only district + Local noise tags
  assert.equal(
    resolvePrimaryCategory({
      categories: ['Local', 'అనకాపల్లి'],
      district: 'అనకాపల్లి',
    }),
    CATEGORY_LOCAL_LABEL
  );

  // State news with State tag
  assert.equal(
    resolvePrimaryCategory({
      categories: ['State'],
      district: 'General',
    }),
    CATEGORY_STATE_LABEL
  );

  // Fallback others
  assert.equal(
    resolvePrimaryCategory({
      categories: ['RandomUnknownTag'],
      district: 'General',
    }),
    CATEGORY_OTHER_LABEL
  );
});

test('computeDailyBreakdown reconciles totals, category sums, and reporter counts exactly', () => {
  const reportersMap = new Map<string, User>([
    ['u1', { id: 'u1', name: 'రమేష్', role: UserRole.REPORTER, district: 'అనకాపల్లి', phone: '9876543210' }],
    ['u2', { id: 'u2', name: 'సురేష్', role: UserRole.STAFF_REPORTER, district: 'గుంటూరు', phone: '9876543211' }],
  ]);

  const posts: NewsPostWithCollection[] = [
    {
      id: '1',
      collectionName: 'news',
      approved: true,
      isReporter: true,
      originalReporterId: 'u1',
      reporter: { id: 'ALFA_DESK', name: 'Alfa News Desk' },
      category: 'జిల్లా వార్త',
      categories: ['జిల్లా వార్త', 'అనకాపల్లి'],
      district: 'అనకాపల్లి',
      state: 'AP',
      timestamp: 1000,
    } as any,
    {
      id: '2',
      collectionName: 'news',
      approved: true,
      isReporter: true,
      reporter: { id: 'u2', name: 'సురేష్' },
      categories: ['Politics'],
      district: 'గుంటూరు',
      state: 'AP',
      timestamp: 2000,
    } as any,
    {
      id: '3',
      collectionName: 'news',
      approved: true,
      isReporter: true,
      sourceName: 'X (@news)',
      categories: ['X (@news)', 'Social', 'రాజకీయం', 'ముఖ్యాంశాలు'],
      reporter: { id: 'rep4', name: 'విక్రమ్' },
      district: 'General',
      timestamp: 3000,
    } as any,
    {
      id: '4',
      collectionName: 'news_hi',
      approved: true,
      isReporter: true,
      categories: ['Crime'],
      reporter: { id: 'rep_hi_2', name: 'अमित वर्मा' },
      district: 'Lucknow',
      state: 'UP',
      timestamp: 4000,
    } as any,
    {
      id: '5',
      collectionName: 'news',
      approved: true,
      isCitizen: true,
      categories: ['Local'],
      district: 'హైదరాబాద్',
      state: 'TS',
      reporter: { id: 'cit1', name: 'సిటిజెన్ పోస్ట్' },
      timestamp: 5000,
    } as any,
  ];

  const breakdown = computeDailyBreakdown(posts, reportersMap, undefined, new Set(['u1']));

  assert.equal(breakdown.totalCount, 5);
  assert.equal(breakdown.districtReporterPostsCount, 2);
  assert.equal(breakdown.automationPostsCount, 2);
  assert.equal(breakdown.citizenDeskPostsCount, 1);
  assert.equal(
    breakdown.districtReporterPostsCount + breakdown.automationPostsCount + breakdown.citizenDeskPostsCount,
    breakdown.totalCount
  );

  // Sum of canonical category counts MUST equal totalCount
  const catSum = breakdown.categoryStats.reduce((sum, c) => sum + c.count, 0);
  assert.equal(catSum, breakdown.totalCount);

  // Sum of edition counts MUST equal totalCount
  const edSum = breakdown.editionStats.reduce((sum, e) => sum + e.count, 0);
  assert.equal(edSum, breakdown.totalCount);

  // Alfa News Desk must NOT be in districtReporterStats; u1 must get credit
  assert.equal(breakdown.districtReporterStats.length, 2);
  assert.equal(breakdown.districtReporterStats.some((r) => r.name === 'Alfa News Desk'), false);
  const u1Stat = breakdown.districtReporterStats.find((r) => r.id === 'u1');
  assert.ok(u1Stat);
  assert.equal(u1Stat.count, 1);
  assert.equal(u1Stat.isNew, true);
});

test('computeReporterAppOpenStats isolates selectedDate counts and computeTotalDailyAppOpens avoids double-counting', () => {
  const repBase: DistrictReporterStats = {
    id: 'u1',
    name: 'రమేష్',
    phone: '9876543210',
    role: UserRole.REPORTER,
    district: 'అనకాపల్లి',
    joinedAt: Date.parse('2026-10-01T00:00:00Z'),
    isNewlyJoined: false,
    daysSinceJoined: 69,
    lastPostTimestamp: Date.parse('2026-12-10T03:00:00Z'),
    lastActiveTimestamp: Date.parse('2026-12-09T09:00:00Z'),
    firstOpenTimestamp: null,
    todayOpenCount: 2,
    todayDate: '2026-12-10', // opened today (Dec 10), NOT yesterday (Dec 9)
    daysInactive: 0,
    todayNewsCount: 4, // 4 posts today (Dec 10)
    lastWeekNewsCount: 10,
    last30DaysNewsCount: 25,
    totalNewsCount: 50,
    warningLevel: 0,
    inProbation: false,
    exemptFromInactivity: false,
    inactivityStage: 'ACTIVE',
    deadlineStatus: 'ACTIVE',
  };

  // Viewing yesterday (2026-12-09): rep opened app at 09:00 UTC (14:30 IST) via lastActiveTimestamp, posted 0 news on Dec 9
  const analytics = computeReporterAppOpenStats([repBase], [], new Map(), '2026-12-09');
  assert.equal(analytics.openedCount, 1);
  // MUST show 0 news for Dec 9, NOT leak today's 4 posts!
  assert.equal(analytics.openedReporters[0].dateNewsCount, 0);
  assert.equal(analytics.openedReporters[0].todayNewsCount, 0);

  // Total daily app opens: reporters + active subscribers (includes new signups) + guests
  assert.equal(
    computeTotalDailyAppOpens({
      reporterOpenedCount: 12,
      activeSubscribersCount: 85,
      guestCount: 210,
    }),
    307
  );
});
