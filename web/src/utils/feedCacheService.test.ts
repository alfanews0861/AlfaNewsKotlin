import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCachedFeedUrl,
  resolveFeedApiBaseUrl,
} from '../services/feedCacheService.ts';

test('resolveFeedApiBaseUrl uses same-origin /api/feed on production Firebase Hosting domains', () => {
  assert.equal(resolveFeedApiBaseUrl('alfanews.app'), '/api/feed');
  assert.equal(resolveFeedApiBaseUrl('www.alfanews.app'), '/api/feed');
  assert.equal(resolveFeedApiBaseUrl('alfa-news-31bf7.web.app'), '/api/feed');
  assert.equal(resolveFeedApiBaseUrl('alfa-news-31bf7.firebaseapp.com'), '/api/feed');
  assert.equal(resolveFeedApiBaseUrl('localhost'), 'https://alfanews.app/api/feed');
});

test('buildCachedFeedUrl builds normalized query strings without user-specific cache-busting params', () => {
  const homeUrl = buildCachedFeedUrl(
    { type: 'home', col: 'news', state: 'AP', district: 'గుంటూరు', limit: 25 },
    'alfanews.app'
  );
  assert.ok(homeUrl.startsWith('/api/feed?'));
  assert.ok(homeUrl.includes('type=home'));
  assert.ok(homeUrl.includes('col=news'));
  assert.ok(homeUrl.includes('state=AP'));
  assert.ok(homeUrl.includes('limit=25'));

  const localUrl = buildCachedFeedUrl(
    { type: 'local', col: 'news_hi', state: 'UP', district: 'Lucknow', limit: 20, beforeMs: 1730000000000 },
    'localhost'
  );
  assert.ok(localUrl.startsWith('https://alfanews.app/api/feed?'));
  assert.ok(localUrl.includes('type=local'));
  assert.ok(localUrl.includes('col=news_hi'));
  assert.ok(localUrl.includes('district=Lucknow'));
  assert.ok(localUrl.includes('beforeMs=1730000000000'));

  const portalCatUrl = buildCachedFeedUrl(
    { type: 'portal', col: 'news', state: 'AP', categories: ['Politics', 'AP'], stateOnly: true, limit: 20 },
    'alfanews.app'
  );
  assert.ok(portalCatUrl.includes('cat=Politics%2CAP'));
  assert.ok(portalCatUrl.includes('stateOnly=1'));

  const homePaginatedUrl = buildCachedFeedUrl(
    { type: 'home', col: 'news', state: 'TS', limit: 20, mainBeforeMs: 1730000000000, localBeforeMs: 1730000001000 },
    'alfanews.app'
  );
  assert.ok(homePaginatedUrl.includes('mainBeforeMs=1730000000000'));
  assert.ok(homePaginatedUrl.includes('localBeforeMs=1730000001000'));

  const vrUrl = buildCachedFeedUrl({ type: 'verified_reporters' }, 'alfanews.app');
  assert.equal(vrUrl, '/api/feed?type=verified_reporters');

  const omUrl = buildCachedFeedUrl({ type: 'occupied_mandals', district: 'గుంటూరు' }, 'alfanews.app');
  assert.ok(omUrl.startsWith('/api/feed?type=occupied_mandals'));
  assert.ok(omUrl.includes('district='));

  const omMapUrl = buildCachedFeedUrl({ type: 'occupied_mandals_map' }, 'alfanews.app');
  assert.equal(omMapUrl, '/api/feed?type=occupied_mandals_map');

  const langUrl = buildCachedFeedUrl({ type: 'home', col: 'news', state: 'AP', limit: 25, lang: 'TE' }, 'alfanews.app');
  assert.ok(langUrl.includes('lang=te'));
});
