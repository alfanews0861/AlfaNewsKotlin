import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areMandalNamesEquivalent,
  extractActiveOccupiedMandals,
  getAdjacentDistrictCandidates,
  getRecruitmentAdCopy,
  normalizeMandalName,
  resolveVacantMandalInDistrict,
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
