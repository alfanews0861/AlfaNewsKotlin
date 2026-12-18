import test from 'node:test';
import assert from 'node:assert/strict';
import { createNewsSlug, getNewsUrl, getCategorySlug, getTopicUrl, parsePath } from './router.ts';
import {
  AP_DISTRICTS,
  TS_DISTRICTS,
  isDistrictMatch,
  isPostFromDistrict,
  getDistrictFirestoreValues,
  ALL_DISTRICTS,
  filterPostsByCategory,
} from './newsFilter.ts';
import { resolveStateCode } from '../data/editions.ts';

test('SEO Slug Generation - createNewsSlug', () => {
  // Telugu headline slugification
  const teluguSlug = createNewsSlug('ఆంధ్రప్రదేశ్‌లో భారీ వర్షాలు - రెడ్ అలర్ట్ జారీ!');
  assert.ok(teluguSlug.length > 0);
  assert.ok(!teluguSlug.includes('!'));
  assert.ok(!teluguSlug.includes(' '));

  // English headline slugification
  const englishSlug = createNewsSlug('AP Govt Announces New Welfare Scheme 2026!');
  assert.equal(englishSlug, 'AP-Govt-Announces-New-Welfare-Scheme-2026');

  // Fallback on empty or undefined headline
  assert.equal(createNewsSlug(''), 'vaartha');
  assert.equal(createNewsSlug(undefined), 'vaartha');
});

test('SEO News Article URL - getNewsUrl', () => {
  const post = {
    id: 'post_abc123',
    headline: {
      telugu: 'నెల్లూరులో భారీ వర్షాలు',
      english: 'Heavy Rains in Nellore',
    },
  };

  const url = getNewsUrl(post);
  assert.ok(url.startsWith('/news/'));
  assert.ok(url.endsWith('--post_abc123'));

  // Invalid post returns home
  assert.equal(getNewsUrl(null as any), '/');
  assert.equal(getNewsUrl({ id: '' }), '/');
});

test('SEO Topic URL - getTopicUrl', () => {
  assert.equal(getTopicUrl('జగన్'), `/topic/${encodeURIComponent('జగన్')}`);
  assert.equal(getTopicUrl('#వైసీపీ'), `/topic/${encodeURIComponent('వైసీపీ')}`);
  assert.equal(getTopicUrl(''), '/');
});

test('SEO Category Mapping - getCategorySlug', () => {
  assert.equal(getCategorySlug('ఆంధ్రప్రదేశ్'), 'andhra-pradesh');
  assert.equal(getCategorySlug('తెలంగాణ'), 'telangana');
  assert.equal(getCategorySlug('రాజకీయం'), 'politics');
  assert.equal(getCategorySlug('సినిమా'), 'cinema');
  assert.equal(getCategorySlug('క్రీడలు'), 'sports');
  assert.equal(getCategorySlug('క్రైమ్'), 'crime');
  assert.equal(getCategorySlug('వ్యాపారం'), 'business');
  assert.equal(getCategorySlug('టెక్నాలజీ'), 'technology');
});

test('Router Path Parser - parsePath with Topics & Entities', () => {
  // Root / Home
  assert.deepEqual(parsePath('/', ''), { type: 'home' });

  // News URL with slug--id format
  const newsRoute = parsePath('/news/bhaaree-varshaalu--post_999', '');
  assert.deepEqual(newsRoute, { type: 'news', id: 'post_999' });

  // Direct News ID
  const directNewsRoute = parsePath('/news/post_999', '');
  assert.deepEqual(directNewsRoute, { type: 'news', id: 'post_999' });

  // Shared Link via Query Param
  (globalThis as any).window = { location: { search: '?id=post_888' } };
  assert.deepEqual(parsePath('/', ''), { type: 'news', id: 'post_888' });
  (globalThis as any).window = { location: { search: '?news_id=post_777' } };
  assert.deepEqual(parsePath('/', ''), { type: 'news', id: 'post_777' });
  delete (globalThis as any).window;

  // Category URL
  const catRoute = parsePath('/category/politics', '');
  assert.deepEqual(catRoute, { type: 'category', category: 'రాజకీయం', slug: 'politics' });

  // Topic & Hashtag URL
  const topicRoute = parsePath('/topic/%E0%B0%9C%E0%B0%97%E0%B0%A8%E0%B1%8D', '');
  assert.deepEqual(topicRoute, { type: 'topic', topic: 'జగన్' });

  const tagRoute = parsePath('/tag/YSRCP', '');
  assert.deepEqual(tagRoute, { type: 'topic', topic: 'YSRCP' });

  // Classifieds URL
  assert.deepEqual(parsePath('/classifieds', ''), { type: 'classifieds' });

  // Policy URLs
  assert.deepEqual(parsePath('/about', ''), { type: 'policy', policy: 'about' });
  assert.deepEqual(parsePath('/privacy-policy', ''), { type: 'policy', policy: 'privacy-policy' });
});

test('District Matching & Aliases - isDistrictMatch', () => {
  // Alias checks
  assert.ok(isDistrictMatch('నెల్లూరు', 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు'));
  assert.ok(isDistrictMatch('వైజాగ్', 'విశాఖపట్నం'));
  assert.ok(isDistrictMatch('విజయవాడ', 'ఎన్టీఆర్'));
  assert.ok(isDistrictMatch('తిరుపతి', 'తిరుపతి'));
  assert.ok(isDistrictMatch('హైదరాబాద్', 'హైదరాబాద్'));

  // Negative checks
  assert.strictEqual(isDistrictMatch('గుంటూరు', 'విశాఖపట్నం'), false);
  assert.strictEqual(isDistrictMatch('', 'హైదరాబాద్'), false);

  // Verification of district catalog
  assert.ok(ALL_DISTRICTS.length >= 50);
});

test('Topic & Entity Filtering - filterPostsByCategory', () => {
  const dummyPosts: any[] = [
    {
      id: 'p1',
      headline: { telugu: 'వైసీపీ అధినేత జగన్ మోహన్ రెడ్డి ప్రెస్ మీట్' },
      tags: ['జగన్', 'వైసీపీ'],
      entities: { people: ['జగన్ మోహన్ రెడ్డి'], organizations: ['వైసీపీ'] },
      category: 'రాజకీయం',
    },
    {
      id: 'p2',
      headline: { telugu: 'అమరావతిలో సీఎం చంద్రబాబు సమీక్ష' },
      tags: ['చంద్రబాబు', 'అమరావతి'],
      entities: { people: ['చంద్రబాబు నాయుడు'], locations: ['అమరావతి'] },
      category: 'రాజకీయం',
    },
    {
      id: 'p3',
      headline: { telugu: 'నెల్లూరు జిల్లాలో భారీ వర్షాలు' },
      district: 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు',
      tags: ['వర్షాలు'],
      category: 'వాతావరణం',
    },
  ];

  // Match by person / hashtag topic 'జగన్'
  const jaganPosts = filterPostsByCategory(dummyPosts, 'జగన్');
  assert.equal(jaganPosts.length, 1);
  assert.equal(jaganPosts[0].id, 'p1');

  // Match by topic 'చంద్రబాబు'
  const cbnPosts = filterPostsByCategory(dummyPosts, 'చంద్రబాబు');
  assert.equal(cbnPosts.length, 1);
  assert.equal(cbnPosts[0].id, 'p2');

  // Match by hashtag 'వర్షాలు'
  const rainPosts = filterPostsByCategory(dummyPosts, 'వర్షాలు');
  assert.equal(rainPosts.length, 1);
  assert.equal(rainPosts[0].id, 'p3');

  // Match by hyphenated district slug 'శ్రీ-పొట్టి-శ్రీరాములు-నెల్లూరు'
  const nelloreHyphenPosts = filterPostsByCategory(dummyPosts, 'శ్రీ-పొట్టి-శ్రీరాములు-నెల్లూరు');
  assert.equal(nelloreHyphenPosts.length, 1);
  assert.equal(nelloreHyphenPosts[0].id, 'p3');
});

test('Hyphenated District Category URLs - parsePath & isDistrictMatch', () => {
  const nelloreCatRoute = parsePath('/category/శ్రీ-పొట్టి-శ్రీరాములు-నెల్లూరు', '');
  assert.deepEqual(nelloreCatRoute, {
    type: 'category',
    category: 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు',
    slug: 'శ్రీ-పొట్టి-శ్రీరాములు-నెల్లూరు',
  });

  const nelloreAliasRoute = parsePath('/category/spsr-nellore', '');
  assert.deepEqual(nelloreAliasRoute, {
    type: 'category',
    category: 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు',
    slug: 'spsr-nellore',
  });

  const nelloreDistRoute = parsePath('/district/%E0%B0%B6%E0%B1%8D%E0%B0%B0%E0%B1%80%20%E0%B0%AA%E0%B1%8A%E0%B0%9F%E0%B1%8D%E0%B0%9F%E0%B0%BF%20%E0%B0%B6%E0%B1%8D%E0%B0%B0%E0%B1%80%E0%B0%B0%E0%B0%BE%E0%B0%AE%E0%B1%81%E0%B0%B2%E0%B1%81%20%E0%B0%A8%E0%B1%86%E0%B0%B2%E0%B1%8D%E0%B0%B2%E0%B1%82%E0%B0%B0%E0%B1%81', '');
  assert.deepEqual(nelloreDistRoute, {
    type: 'district',
    district: 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు',
  });

  assert.ok(isDistrictMatch('శ్రీ పొట్టి శ్రీరాములు నెల్లూరు', 'శ్రీ-పొట్టి-శ్రీరాములు-నెల్లూరు'));
  assert.ok(isDistrictMatch('నెల్లూరు', 'శ్రీ-పొట్టి-శ్రీరాములు-నెల్లూరు'));
});

test('All 29 AP + 33 TS districts resolve cleanly across /category/, /district/, state lookup, and Firestore query aliases', () => {
  assert.equal(AP_DISTRICTS.length, 29);
  assert.equal(TS_DISTRICTS.length, 33);

  const checkDistrict = (d: string, expectedState: 'AP' | 'TS') => {
    const slug = getCategorySlug(d);
    const decodedSlug = decodeURIComponent(slug);

    const catRoute = parsePath(`/category/${slug}`, '');
    assert.equal(catRoute.type, 'category', `Expected category route for ${d}`);
    if (catRoute.type === 'category') {
      assert.equal(catRoute.category, d, `Slug /category/${decodedSlug} must resolve to ${d}`);
    }

    const distRoute = parsePath(`/district/${encodeURIComponent(d)}`, '');
    assert.deepEqual(distRoute, { type: 'district', district: d });

    assert.equal(resolveStateCode(d), expectedState, `Canonical state check failed for ${d}`);
    assert.equal(resolveStateCode(decodedSlug), expectedState, `Hyphenated slug state check failed for ${decodedSlug}`);

    const fsValues = getDistrictFirestoreValues(d);
    assert.ok(fsValues.length >= 1 && fsValues.length <= 10, `Firestore values out of bounds for ${d}`);
    assert.ok(fsValues.includes(d), `Firestore values must include canonical district ${d}`);

    assert.ok(isDistrictMatch(d, d), `Self match failed for ${d}`);
    assert.ok(isDistrictMatch(d, decodedSlug), `Hyphenated slug match failed for ${d}`);
  };

  for (const d of AP_DISTRICTS) checkDistrict(d, 'AP');
  for (const d of TS_DISTRICTS) checkDistrict(d, 'TS');
});

test('District post matching handles ZWNJ, Title-Case English, generic state fallback, and prevents cross-district mandal bleed', () => {
  const mahabubZwnjPost: any = {
    id: 'm1',
    district: 'మహబూబ్\u200Cనగర్',
    headline: { telugu: 'మహబూబ్‌నగర్ జిల్లా వార్త' },
  };
  assert.ok(isPostFromDistrict(mahabubZwnjPost, 'మహబూబ్ నగర్'));

  const nagarkurnoolZwnjPost: any = {
    id: 'n1',
    district: 'నాగర్\u200Cకర్నూల్',
    headline: { telugu: 'నాగర్‌కర్నూల్ అభివృద్ధి' },
  };
  assert.ok(isPostFromDistrict(nagarkurnoolZwnjPost, 'నాగర్ కర్నూల్'));

  const englishTitleCasePost: any = {
    id: 'g1',
    district: 'Guntur',
    headline: { telugu: 'గుంటూరు వార్తలు' },
  };
  assert.ok(isPostFromDistrict(englishTitleCasePost, 'గుంటూరు'));
  assert.ok(getDistrictFirestoreValues('గుంటూరు').includes('Guntur'));
  assert.ok(getDistrictFirestoreValues('శ్రీ పొట్టి శ్రీరాములు నెల్లూరు').includes('Nellore'));

  const genericStatePolavaramPost: any = {
    id: 'p_pol',
    district: 'AP',
    mandal: 'పోలవరం',
    headline: { telugu: 'పోలవరం ప్రాజెక్టు పనులు వేగవంతం' },
  };
  assert.ok(isPostFromDistrict(genericStatePolavaramPost, 'పోలవరం'));

  // Chittoor's గంగాధర నెల్లూరు mandal must NOT bleed into SPSR Nellore district feed
  const chittoorMandalPost: any = {
    id: 'c_gd',
    district: 'చిత్తూరు',
    mandal: 'గంగాధర నెల్లూరు',
    headline: { telugu: 'చిత్తూరు జిల్లా గంగాధర నెల్లూరులో కార్యక్రమం' },
  };
  assert.strictEqual(isPostFromDistrict(chittoorMandalPost, 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు'), false);
});

