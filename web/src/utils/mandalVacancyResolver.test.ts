import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areMandalNamesEquivalent,
  extractActiveOccupiedMandals,
  getAdjacentDistrictCandidates,
  getRecruitmentAdCopy,
  matchGeoAddressToMandal,
  matchGeoDistrict,
  normalizeMandalName,
  resolveVacantMandalInDistrict,
  toPhoneticSkeleton,
} from './mandalVacancyResolver.ts';

test('normalizeMandalName strips spaces, zero-width chars, punctuation, and mandal suffixes', () => {
  assert.equal(normalizeMandalName('మహబూబ్‌నగర్'), normalizeMandalName('మహబూబ్ నగర్'));
  assert.equal(normalizeMandalName('కొత్తగూడెం మండలం'), normalizeMandalName('కొత్తగూడెం'));
  assert.equal(areMandalNamesEquivalent('బి.ఎన్. కండ్రిగ', 'బిఎన్ కండ్రిగ'), true);
});

test('extractActiveOccupiedMandals ignores suspended, downgraded, and subscriber users', () => {
  const occupied = extractActiveOccupiedMandals([
    { id: '1', role: 'REPORTER', assignedMandal: 'కావలి' },
    { id: '2', role: 'REPORTER', assignedMandal: 'కోవూరు', suspended: true },
    { id: '3', role: 'REPORTER', assignedMandal: 'ఆత్మకూరు', previouslyDowngraded: true },
    { id: '4', role: 'SUBSCRIBER', mandal: 'సంగం' },
    { id: '5', role: 2, mandal: 'ఉదయగిరి' },
  ]);

  assert.deepEqual(occupied, ['కావలి', 'ఉదయగిరి']);
});

test('returns user own mandal when it has NO active reporter', () => {
  const districtMandals = ['నెల్లూరు', 'బుచ్చిరెడ్డిపాలెం', 'కోవూరు', 'ఇందుకూరుపేట', 'కావలి'];
  const result = resolveVacantMandalInDistrict({
    districtMandals,
    occupiedMandals: ['నెల్లూరు', 'కావలి'],
    userMandal: 'కోవూరు',
  });

  assert.ok(result);
  assert.equal(result.targetMandal, 'కోవూరు');
  assert.equal(result.isNeighborMandal, false);
  assert.equal(result.userMandalOccupied, false);
});

test('picks closest vacant neighboring mandal when user own mandal already has a reporter', () => {
  const districtMandals = ['నెల్లూరు', 'బుచ్చిరెడ్డిపాలెం', 'కోవూరు', 'ఇందుకూరుపేట', 'ముత్తుకూరు'];
  const result = resolveVacantMandalInDistrict({
    districtMandals,
    occupiedMandals: ['కోవూరు', 'ఇందుకూరుపేట'],
    userMandal: 'కోవూరు',
  });

  assert.ok(result);
  assert.equal(result.targetMandal, 'బుచ్చిరెడ్డిపాలెం');
  assert.equal(result.userMandal, 'కోవూరు');
  assert.equal(result.isNeighborMandal, true);
  assert.equal(result.userMandalOccupied, true);
});

test('prefers vacant sibling mandal in the same constituency when user mandal is occupied', () => {
  const districtMandals = ['అమలాపురం', 'అల్లవరం', 'ఉప్పలగుప్తం', 'ముమ్మిడివరం', 'కొత్తపేట'];
  const result = resolveVacantMandalInDistrict({
    districtMandals,
    occupiedMandals: ['అమలాపురం'],
    userMandal: 'అమలాపురం',
    siblingMandals: ['అమలాపురం', 'కొత్తపేట'],
  });

  assert.ok(result);
  assert.equal(result.targetMandal, 'కొత్తపేట');
  assert.equal(result.isNeighborMandal, true);
  assert.equal(result.userMandalOccupied, true);
});

test('returns null when every mandal in the district is already occupied', () => {
  const districtMandals = ['మండలం1', 'మండలం2'];
  const result = resolveVacantMandalInDistrict({
    districtMandals,
    occupiedMandals: ['మండలం1', 'మండలం2'],
    userMandal: 'మండలం1',
  });

  assert.equal(result, null);
});

test('getAdjacentDistrictCandidates returns nearest districts in the state', () => {
  const districts = ['గుంటూరు', 'బాపట్ల', 'పల్నాడు', 'ప్రకాశం'];
  assert.deepEqual(getAdjacentDistrictCandidates(districts, 'బాపట్ల', 2), ['పల్నాడు', 'గుంటూరు']);
});

test('toPhoneticSkeleton aligns English and Telugu mandal spellings accurately', () => {
  assert.equal(toPhoneticSkeleton('Nellore'), toPhoneticSkeleton('నెల్లూరు'));
  assert.equal(toPhoneticSkeleton('Chejerla'), toPhoneticSkeleton('చేజర్ల'));
  assert.equal(toPhoneticSkeleton('Kovur'), toPhoneticSkeleton('కోవూరు'));
  assert.equal(toPhoneticSkeleton('Buchireddypalem'), toPhoneticSkeleton('బుచ్చిరెడ్డిపాలెం'));
  assert.equal(toPhoneticSkeleton('Muthukur'), toPhoneticSkeleton('ముత్తుకూరు'));
  assert.equal(toPhoneticSkeleton('Indukurpet'), toPhoneticSkeleton('ఇందుకూరుపేట'));
  assert.equal(toPhoneticSkeleton('Secunderabad'), toPhoneticSkeleton('సికింద్రాబాద్'));
});

test('matchGeoAddressToMandal resolves Nellore Urban, Nellore Rural, Chejerla, Kovur, and expansion tehsils from English or Telugu Nominatim responses', () => {
  const nelloreMandals = [
    'నెల్లూరు అర్బన్',
    'నెల్లూరు రూరల్',
    'బుచ్చిరెడ్డిపాలెం',
    'కోవూరు',
    'ఇందుకూరుపేట',
    'తోటపల్లిగూడూరు',
    'ముత్తుకూరు',
    'వెంకటాచలం',
    'చేజర్ల',
  ];

  // User physically in Nellore Urban (suburb not a mandal -> falls through to city/county "Nellore")
  assert.equal(
    matchGeoAddressToMandal({
      districtMandals: nelloreMandals,
      geoCandidates: ['Magunta Layout', 'Nellore', 'Nellore Municipal Corporation'],
    }),
    'నెల్లూరు అర్బన్'
  );

  // Explicit Nellore Rural
  assert.equal(
    matchGeoAddressToMandal({
      districtMandals: nelloreMandals,
      geoCandidates: ['Pottepalem', 'Nellore Rural', 'Nellore'],
    }),
    'నెల్లూరు రూరల్'
  );

  // English mandal names match canonical Telugu mandals
  assert.equal(
    matchGeoAddressToMandal({
      districtMandals: nelloreMandals,
      geoCandidates: ['Chejerla Mandal'],
    }),
    'చేజర్ల'
  );
  assert.equal(
    matchGeoAddressToMandal({
      districtMandals: nelloreMandals,
      geoCandidates: ['Inamadugu', 'Kovur', 'Nellore'],
    }),
    'కోవూరు'
  );
  assert.equal(
    matchGeoAddressToMandal({
      districtMandals: nelloreMandals,
      geoCandidates: ['Buchireddypalem'],
    }),
    'బుచ్చిరెడ్డిపాలెం'
  );

  // Directional qualifier matching (e.g. Guntur West)
  assert.equal(
    matchGeoAddressToMandal({
      districtMandals: ['గుంటూరు తూర్పు', 'గుంటూరు పశ్చిమ', 'గుంటూరు రూరల్', 'మంగళగిరి'],
      geoCandidates: ['Guntur West'],
    }),
    'గుంటూరు పశ్చిమ'
  );

  // Expansion state headquarter tehsil ("Lucknow" -> "Lucknow Sadar")
  assert.equal(
    matchGeoAddressToMandal({
      districtMandals: ['Lucknow Sadar', 'Mohanlalganj', 'Malihabad'],
      geoCandidates: ['Lucknow'],
    }),
    'Lucknow Sadar'
  );

  // End-to-end Nellore Urban scenario: live GPS detects Nellore Urban; when vacant, announces Nellore Urban (not Chejerla)
  const detectedLiveMandal = matchGeoAddressToMandal({
    districtMandals: nelloreMandals,
    geoCandidates: ['Vedayapalem', 'Nellore'],
  });
  assert.equal(detectedLiveMandal, 'నెల్లూరు అర్బన్');

  const vacantLive = resolveVacantMandalInDistrict({
    districtMandals: nelloreMandals,
    occupiedMandals: ['కోవూరు'],
    userMandal: detectedLiveMandal,
  });
  assert.ok(vacantLive);
  assert.equal(vacantLive.targetMandal, 'నెల్లూరు అర్బన్');
  assert.equal(vacantLive.isNeighborMandal, false);

  // If Nellore Urban already has a reporter, picks nearest vacant neighbor (Nellore Rural), NOT Chejerla
  const occupiedLive = resolveVacantMandalInDistrict({
    districtMandals: nelloreMandals,
    occupiedMandals: ['నెల్లూరు అర్బన్'],
    userMandal: detectedLiveMandal,
  });
  assert.ok(occupiedLive);
  assert.equal(occupiedLive.targetMandal, 'నెల్లూరు రూరల్');
  assert.equal(occupiedLive.isNeighborMandal, true);
});

test('matchGeoDistrict resolves English & Telugu Nominatim district names to canonical districts', () => {
  const apDistricts = ['గుంటూరు', 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు', 'విశాఖపట్నం', 'తిరుపతి'];
  assert.equal(
    matchGeoDistrict({
      stateDistricts: apDistricts,
      geoDistrictCandidates: ['Sri Potti Sriramulu Nellore'],
    }),
    'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు'
  );
  assert.equal(
    matchGeoDistrict({
      stateDistricts: apDistricts,
      geoDistrictCandidates: ['Nellore'],
    }),
    'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు'
  );
  assert.equal(
    matchGeoDistrict({
      stateDistricts: apDistricts,
      geoDistrictCandidates: ['Guntur District'],
    }),
    'గుంటూరు'
  );
});

test('getRecruitmentAdCopy renders native local language for UP (Hindi), PB (Punjabi), GJ (Gujarati), AP/TS (Telugu), and GA (English)', () => {
  const hi = getRecruitmentAdCopy({
    lang: 'hi',
    subDistrictLabel: 'तहसील',
    districtDisplay: 'लखनऊ',
    targetMandal: 'मोहनलालगंज',
  });
  assert.equal(hi.ctaLabel, 'अभी आवेदन करें');
  assert.ok(hi.subHeadline.includes('तहसील के लिए रिपोर्टर चाहिए'));
  assert.ok(hi.bodyText.includes('मोहनलालगंज'));

  const pa = getRecruitmentAdCopy({
    lang: 'pa',
    subDistrictLabel: 'ਤਹਿਸੀਲ',
    districtDisplay: 'ਅੰਮ੍ਰਿਤਸਰ',
    targetMandal: 'ਅਜਨਾਲਾ',
  });
  assert.equal(pa.ctaLabel, 'ਹੁਣੇ ਅਪਲਾਈ ਕਰੋ');
  assert.ok(pa.subHeadline.includes('ਤਹਿਸੀਲ ਲਈ ਰਿਪੋਰਟਰ ਚਾਹੀਦਾ ਹੈ'));

  const gu = getRecruitmentAdCopy({
    lang: 'gu',
    subDistrictLabel: 'તાલુકો',
    districtDisplay: 'અમદાવાદ',
    targetMandal: 'સાણંદ',
  });
  assert.equal(gu.ctaLabel, 'હમણાં અરજી કરો');
  assert.ok(gu.subHeadline.includes('તાલુકો માટે રિપોર્ટર જોઈએ છે'));

  const te = getRecruitmentAdCopy({
    lang: 'te',
    subDistrictLabel: 'మండలం',
    districtDisplay: 'గుంటూరు',
    targetMandal: 'మంగళగిరి',
  });
  assert.equal(te.ctaLabel, 'ఇప్పుడే అప్లై చేయండి');
  assert.equal(te.subHeadline, 'మండలానికి విలేకరి కావలెను');

  const en = getRecruitmentAdCopy({
    lang: 'en',
    subDistrictLabel: 'Taluka',
    districtDisplay: 'North Goa',
    targetMandal: 'Bardez',
  });
  assert.equal(en.ctaLabel, 'Apply Now');
  assert.ok(en.subHeadline.includes('Taluka'));
});
