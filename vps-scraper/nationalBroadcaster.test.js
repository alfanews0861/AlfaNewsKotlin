const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isNationalBroadcastCandidate,
  parseBatchTranslationResponse,
  broadcastNationalArticleIfEligible,
  resetBroadcasterStateForTests,
} = require('./nationalBroadcaster');

test('isNationalBroadcastCandidate allows pure National, Sports, Cinema, Health stories', () => {
  assert.equal(
    isNationalBroadcastCandidate({
      district: 'General',
      category: 'Sports',
      headlineEn: 'India clinches dramatic T20 series victory in Mumbai',
      contentEn: 'India defeated Australia by five wickets in the final match to seal the five-match T20 international series with a dominant batting display.',
    }),
    true
  );

  assert.equal(
    isNationalBroadcastCandidate({
      district: 'General',
      category: 'Health',
      headlineEn: 'ICMR releases updated dietary guidelines for Indian households',
      contentEn: 'The Indian Council of Medical Research published updated nutrition guidelines urging lower sugar and salt intake across all age groups nationwide.',
    }),
    true
  );
});

test('isNationalBroadcastCandidate strictly blocks district news and state-local politics', () => {
  // Specific district news must NEVER broadcast nationwide
  assert.equal(
    isNationalBroadcastCandidate({
      district: 'Amritsar',
      category: 'General',
      headlineEn: 'New flyover opens in Amritsar reducing morning traffic jam',
      contentEn: 'Commuters in Amritsar welcomed the opening of the newly constructed bypass flyover designed to ease heavy morning congestion near the railway station.',
    }),
    false
  );

  // State politics category must NEVER broadcast nationwide
  assert.equal(
    isNationalBroadcastCandidate({
      district: 'General',
      category: 'Politics',
      headlineEn: 'Opposition stages walkout during Assembly debate',
      contentEn: 'State legislators protested over municipal water allocations during the morning session of the state assembly.',
    }),
    false
  );

  // State leader / regional party mention must NEVER broadcast nationwide even if tagged National/General
  assert.equal(
    isNationalBroadcastCandidate({
      district: 'General',
      category: 'General',
      headlineEn: 'CM Revanth Reddy reviews irrigation project progress',
      contentEn: 'Telangana Chief Minister Revanth Reddy directed engineers to expedite canal works across districts before the monsoon season arrives.',
    }),
    false
  );

  // AP/TS regional sports/education/temple stories (e.g. Visakhapatnam, Vizianagaram, Lokesh) must NEVER broadcast to KA/JK/MH
  assert.equal(
    isNationalBroadcastCandidate({
      district: 'General',
      category: 'Sports',
      headlineEn: 'Eenadu Sports League cricket tournament begins in Visakhapatnam',
      contentEn: 'The Eenadu Sports League 2026 cricket tournament kicked off grandly at Andhra Medical College ground in Visakhapatnam on Wednesday morning.',
    }),
    false
  );

  assert.equal(
    isNationalBroadcastCandidate({
      district: 'General',
      category: 'Education',
      detectedDistrict: 'విజయనగరం',
      headlineEn: 'Educational loans remain out of reach for students',
      contentEn: 'Students in the district are facing difficulties securing educational loans from local bank branches ahead of admissions.',
    }),
    false
  );
});

test('parseBatchTranslationResponse validates target Unicode scripts and rejects foreign script contamination', () => {
  const sampleJson = JSON.stringify({
    translations: {
      pa: {
        headline: 'ਭਾਰਤ ਨੇ ਰੋਮਾਂਚਕ ਟੀ-20 ਲੜੀ ਵਿੱਚ ਸ਼ਾਨਦਾਰ ਜਿੱਤ ਦਰਜ ਕੀਤੀ',
        content: 'ਭਾਰਤੀ ਕ੍ਰਿਕਟ ਟੀਮ ਨੇ ਆਖਰੀ ਮੈਚ ਵਿੱਚ ਸ਼ਾਨਦਾਰ ਬੱਲੇਬਾਜ਼ੀ ਦਾ ਪ੍ਰਦਰਸ਼ਨ ਕਰਦਿਆਂ ਪੰਜ ਵਿਕਟਾਂ ਨਾਲ ਜਿੱਤ ਹਾਸਲ ਕੀਤੀ।',
        category: 'ਖੇਡਾਂ',
      },
      hi: {
        headline: 'भारत ने रोमांचक टी-20 सीरीज में शानदार जीत दर्ज की',
        content: 'भारतीय क्रिकेट टीम ने निर्णायक मुकाबले में बेहतरीन बल्लेबाजी करते हुए पांच विकेट से जीत हासिल की।',
        category: 'खेल',
      },
      ta: {
        // Contaminated with Telugu script -> MUST be rejected!
        headline: 'భారత్ అద్భుత విజయం సాధించింది',
        content: 'భారత క్రికెట్ జట్టు ఐదు వికెట్ల తేడాతో గెలిచింది.',
        category: 'క్రీడలు',
      },
    },
  });

  const parsed = parseBatchTranslationResponse(sampleJson, ['pa', 'hi', 'ta']);
  assert.ok(parsed.pa, 'Valid Gurmukhi Punjabi translation must pass');
  assert.ok(parsed.hi, 'Valid Devanagari Hindi translation must pass');
  assert.equal(parsed.ta, undefined, 'Telugu-contaminated Tamil entry must be rejected');
});

test('broadcastNationalArticleIfEligible respects enabledLanguages, quality gate, and writes approved+pipelineHandled docs in one batch', async () => {
  resetBroadcasterStateForTests();
  const writes = [];
  const fakeDb = {
    collection: (colName) => ({
      doc: (docId) => ({
        _col: colName,
        _id: docId || `auto_${writes.length}`,
        get: async () => {
          if (colName === 'settings' && docId === 'multi_state_config') {
            return {
              exists: true,
              data: () => ({
                enabledLanguages: ['te', 'pa', 'hi', 'en'],
                nationalBroadcastEnabled: true,
                maxDailyNationalBroadcasts: 0,
                minBroadcastQualityScore: 60,
                broadcastCooldownMs: 1000,
              }),
            };
          }
          return { exists: false, data: () => ({}) };
        },
        set: async () => {},
      }),
    }),
    batch: () => ({
      set: (ref, payload) => writes.push({ col: ref._col, payload }),
      commit: async () => {},
    }),
  };

  const fakeAdmin = {
    firestore: { FieldValue: { serverTimestamp: () => 'SERVER_TS' } },
  };

  let aiCalls = 0;
  const fakeCallGemini = async () => {
    aiCalls++;
    return JSON.stringify({
      translations: {
        pa: {
          headline: 'ਇਸਰੋ ਨੇ ਨਵੇਂ ਸੰਚਾਰ ਉਪਗ੍ਰਹਿ ਦਾ ਸਫਲ ਪ੍ਰੀਖਣ ਕੀਤਾ',
          content: 'ਭਾਰਤੀ ਪੁਲਾੜ ਖੋਜ ਸੰਸਥਾ ਇਸਰੋ ਨੇ ਸ਼੍ਰੀਹਰੀਕੋਟਾ ਤੋਂ ਨਵੇਂ ਸੰਚਾਰ ਉਪਗ੍ਰਹਿ ਨੂੰ ਸਫਲਤਾਪੂਰਵਕ ਪੰਧ ਵਿੱਚ ਸਥਾਪਿਤ ਕਰ ਦਿੱਤਾ ਹੈ।',
          category: 'ਤਕਨਾਲੋਜੀ',
        },
        hi: {
          headline: 'इसरो ने नए संचार उपग्रह का सफल प्रक्षेपण किया',
          content: 'भारतीय अंतरिक्ष अनुसंधान संगठन इसरो ने श्रीहरिकोटा से नए संचार उपग्रह को सफलतापूर्वक कक्षा में स्थापित कर दिया है।',
          category: 'तकनीक',
        },
      },
    });
  };

  const result = await broadcastNationalArticleIfEligible({
    db: fakeDb,
    admin: fakeAdmin,
    callGeminiAPI: fakeCallGemini,
    sourceLanguage: 'te',
    sourceCollection: 'news',
    basePayload: { mediaUrl: 'https://example.com/img.jpg', mediaType: 'IMAGE' },
    article: {
      district: 'General',
      category: 'Technology',
      qualityScore: 82,
      storyFingerprint: 'isro_sat_launch_2026',
      headlineEn: 'ISRO successfully launches next-generation communication satellite',
      contentEn: 'The Indian Space Research Organisation successfully placed its latest high-throughput communication satellite into geostationary orbit from Sriharikota.',
    },
  });

  assert.equal(result.broadcasted, true);
  assert.equal(aiCalls, 1, 'Should translate pa + hi in ONE single AI call (en reused directly)');
  assert.equal(writes.length, 3, 'Should write news_en, news_pa, news_hi in one batch');
  for (const w of writes) {
    assert.equal(w.payload.stateCode, 'NATIONAL');
    assert.equal(w.payload.approved, true);
    assert.equal(w.payload.pipelineHandled, true);
    assert.equal(w.payload.isNationalBroadcast, true);
  }
});
