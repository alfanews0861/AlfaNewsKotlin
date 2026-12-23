import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as _firestore from 'firebase/firestore';
import * as _functions from 'firebase/functions';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Loader2,
  Play,
  RefreshCw,
  Save,
  Search,
  Settings2,
  X,
  AlertCircle,
} from 'lucide-react';
import { app, db } from '../services/firebase';
import {
  DeepAnalysisSlot,
  EditorialAutomationConfig,
  EditorialAutomationRunLog,
  StateEditorialConfig,
  StateNewsOutlet,
} from '../types';
import { ALL_STATE_CODES, EDITIONS, getCollectionForEdition } from '../data/editions';
import { navigateTo } from '../utils/router';

const { doc, getDoc, collection, query, orderBy, limit, getDocs } = _firestore as any;
const { getFunctions, httpsCallable } = _functions as any;

const TWENTY_EIGHT_STATES = ALL_STATE_CODES.filter((code) => !EDITIONS[code].isUnionTerritory);

const DEFAULT_OUTLETS: Record<string, [StateNewsOutlet, StateNewsOutlet, StateNewsOutlet]> = {
  AP: [
    { name: 'Eenadu', domain: 'eenadu.net' },
    { name: 'Sakshi', domain: 'sakshi.com' },
    { name: 'Andhra Jyothy', domain: 'andhrajyothy.com' },
  ],
  TS: [
    { name: 'Namasthe Telangana', domain: 'ntnews.com' },
    { name: 'Eenadu', domain: 'eenadu.net' },
    { name: 'Sakshi', domain: 'sakshi.com' },
  ],
  TN: [
    { name: 'Dinamalar', domain: 'dinamalar.com' },
    { name: 'Dinamani', domain: 'dinamani.com' },
    { name: 'Hindu Tamil', domain: 'hindutamil.in' },
  ],
  KA: [
    { name: 'Prajavani', domain: 'prajavani.net' },
    { name: 'Vijay Karnataka', domain: 'vijaykarnataka.com' },
    { name: 'Kannada Prabha', domain: 'kannadaprabha.com' },
  ],
  KL: [
    { name: 'Malayala Manorama', domain: 'manoramaonline.com' },
    { name: 'Mathrubhumi', domain: 'mathrubhumi.com' },
    { name: 'Deshabhimani', domain: 'deshabhimani.com' },
  ],
  MH: [
    { name: 'Lokmat', domain: 'lokmat.com' },
    { name: 'Sakal', domain: 'esakal.com' },
    { name: 'Maharashtra Times', domain: 'maharashtratimes.com' },
  ],
  GJ: [
    { name: 'Divya Bhaskar', domain: 'divyabhaskar.co.in' },
    { name: 'Sandesh', domain: 'sandesh.com' },
    { name: 'Gujarat Samachar', domain: 'gujaratsamachar.com' },
  ],
  GA: [
    { name: 'O Heraldo', domain: 'heraldgoa.in' },
    { name: 'The Navhind Times', domain: 'navhindtimes.in' },
    { name: 'The Goan Everyday', domain: 'thegoan.net' },
  ],
  RJ: [
    { name: 'Rajasthan Patrika', domain: 'patrika.com' },
    { name: 'Dainik Bhaskar', domain: 'bhaskar.com' },
    { name: 'Navbharat Times', domain: 'navbharattimes.indiatimes.com' },
  ],
  MP: [
    { name: 'Dainik Bhaskar', domain: 'bhaskar.com' },
    { name: 'Nai Dunia', domain: 'naidunia.com' },
    { name: 'Patrika MP', domain: 'patrika.com' },
  ],
  CG: [
    { name: 'Nai Dunia', domain: 'naidunia.com' },
    { name: 'Dainik Bhaskar', domain: 'bhaskar.com' },
    { name: 'Haribhoomi', domain: 'haribhoomi.com' },
  ],
  UP: [
    { name: 'Amar Ujala', domain: 'amarujala.com' },
    { name: 'Dainik Jagran', domain: 'jagran.com' },
    { name: 'Hindustan', domain: 'livehindustan.com' },
  ],
  UK: [
    { name: 'Amar Ujala', domain: 'amarujala.com' },
    { name: 'Dainik Jagran', domain: 'jagran.com' },
    { name: 'Live Hindustan', domain: 'livehindustan.com' },
  ],
  HP: [
    { name: 'Amar Ujala', domain: 'amarujala.com' },
    { name: 'Divya Himachal', domain: 'divyahimachal.com' },
    { name: 'Punjab Kesari HP', domain: 'punjabkesari.in' },
  ],
  PB: [
    { name: 'Daily Ajit', domain: 'ajitjalandhar.com' },
    { name: 'Jagbani', domain: 'jagbani.punjabkesari.in' },
    { name: 'Punjabi Tribune', domain: 'punjabitribuneonline.com' },
  ],
  HR: [
    { name: 'Dainik Bhaskar', domain: 'bhaskar.com' },
    { name: 'Amar Ujala', domain: 'amarujala.com' },
    { name: 'Punjab Kesari', domain: 'punjabkesari.in' },
  ],
  BR: [
    { name: 'Prabhat Khabar', domain: 'prabhatkhabar.com' },
    { name: 'Hindustan', domain: 'livehindustan.com' },
    { name: 'Dainik Jagran', domain: 'jagran.com' },
  ],
  JH: [
    { name: 'Prabhat Khabar', domain: 'prabhatkhabar.com' },
    { name: 'Dainik Jagran', domain: 'jagran.com' },
    { name: 'Live Hindustan', domain: 'livehindustan.com' },
  ],
  WB: [
    { name: 'Anandabazar Patrika', domain: 'anandabazar.com' },
    { name: 'Bartaman', domain: 'bartamanpatrika.com' },
    { name: 'Sangbad Pratidin', domain: 'sangbadpratidin.in' },
  ],
  OD: [
    { name: 'Sambad', domain: 'sambad.in' },
    { name: 'Dharitri', domain: 'dharitri.com' },
    { name: 'Prameya', domain: 'prameya.com' },
  ],
  AS: [
    { name: 'Asomiya Pratidin', domain: 'asomiyapratidin.in' },
    { name: 'Dainik Janambhumi', domain: 'dainikjanambhumi.co.in' },
    { name: 'The Sentinel Assam', domain: 'sentinelassam.com' },
  ],
  TR: [
    { name: 'Syandan Patrika', domain: 'syandanpatrika.in' },
    { name: 'Dainik Sambad', domain: 'dainiksambad.net' },
    { name: 'Tripura Info', domain: 'tripurainfo.com' },
  ],
  MN: [
    { name: 'The Sangai Express', domain: 'thesangaiexpress.com' },
    { name: 'E-Pao', domain: 'e-pao.net' },
    { name: 'Imphal Free Press', domain: 'ifp.co.in' },
  ],
  AR: [
    { name: 'The Arunachal Times', domain: 'arunachaltimes.in' },
    { name: 'Arunachal Observer', domain: 'arunachalobserver.org' },
    { name: 'The Assam Tribune', domain: 'assamtribune.com' },
  ],
  ML: [
    { name: 'The Shillong Times', domain: 'theshillongtimes.com' },
    { name: 'Highland Post', domain: 'highlandpost.com' },
    { name: 'Meghalaya Monitor', domain: 'meghalayamonitor.com' },
  ],
  MZ: [
    { name: 'Vanglaini', domain: 'vanglaini.org' },
    { name: 'EastMojo', domain: 'eastmojo.com' },
    { name: 'The Northeast Today', domain: 'thenortheasttoday.com' },
  ],
  NL: [
    { name: 'Nagaland Post', domain: 'nagalandpost.com' },
    { name: 'The Morung Express', domain: 'morungexpress.com' },
    { name: 'Eastern Mirror', domain: 'easternmirrornagaland.com' },
  ],
  SK: [
    { name: 'Sikkim Express', domain: 'sikkimexpress.com' },
    { name: 'Summit Times', domain: 'summittimes.com' },
    { name: 'EastMojo', domain: 'eastmojo.com' },
  ],
};

function getIstDateKey(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

function buildDefaultConfig(): EditorialAutomationConfig {
  const states: Record<string, StateEditorialConfig> = {};
  for (const code of TWENTY_EIGHT_STATES) {
    states[code] = {
      stateCode: code,
      enabled: true,
      outlets: (DEFAULT_OUTLETS[code] || [
        { name: 'The Hindu', domain: 'thehindu.com' },
        { name: 'Indian Express', domain: 'indianexpress.com' },
        { name: 'Times of India', domain: 'timesofindia.indiatimes.com' },
      ]).map((o) => ({ ...o })),
      customTopics: [],
    };
  }
  return {
    globalEnabled: true,
    afternoonEnabled: true,
    eveningEnabled: true,
    waveBatchSize: 5,
    minWordsPerLang: 1000,
    maxWordsPerLang: 1500,
    states,
  };
}

interface WebAnalysisAdminPageProps {
  onClosePortal?: () => void;
}

const WebAnalysisAdminPage: React.FC<WebAnalysisAdminPageProps> = ({ onClosePortal }) => {
  const [config, setConfig] = useState<EditorialAutomationConfig>(() => buildDefaultConfig());
  const [logs, setLogs] = useState<EditorialAutomationRunLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [runningState, setRunningState] = useState<string | null>(null);
  const [runningWave, setRunningWave] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<DeepAnalysisSlot>(() => {
    const istHour = Number(
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(new Date())
    );
    return istHour >= 15 ? 'evening_8pm' : 'afternoon_1pm';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [editingStateCode, setEditingStateCode] = useState<string | null>(null);
  const [draftOutlets, setDraftOutlets] = useState<StateNewsOutlet[]>([]);
  const [draftTopics, setDraftTopics] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const todayKey = useMemo(() => getIstDateKey(), []);
  const functions = useMemo(() => getFunctions(app, 'asia-south1'), []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgSnap, logSnap] = await Promise.all([
        getDoc(doc(db, 'settings', 'auto_web_analysis')),
        getDocs(query(collection(db, 'web_analysis_logs'), orderBy('createdAt', 'desc'), limit(80))),
      ]);

      const base = buildDefaultConfig();
      if (cfgSnap.exists()) {
        const raw = cfgSnap.data() || {};
        const mergedStates: Record<string, StateEditorialConfig> = { ...base.states };
        for (const code of TWENTY_EIGHT_STATES) {
          const rs = raw.states?.[code];
          if (rs) {
            mergedStates[code] = {
              stateCode: code,
              enabled: typeof rs.enabled === 'boolean' ? rs.enabled : true,
              outlets: Array.isArray(rs.outlets) && rs.outlets.length > 0 ? rs.outlets.slice(0, 3) : base.states[code].outlets,
              customTopics: Array.isArray(rs.customTopics) ? rs.customTopics : [],
            };
          }
        }
        setConfig({
          globalEnabled: typeof raw.globalEnabled === 'boolean' ? raw.globalEnabled : true,
          afternoonEnabled: typeof raw.afternoonEnabled === 'boolean' ? raw.afternoonEnabled : true,
          eveningEnabled: typeof raw.eveningEnabled === 'boolean' ? raw.eveningEnabled : true,
          waveBatchSize: Number(raw.waveBatchSize || 5),
          minWordsPerLang: Number(raw.minWordsPerLang || 1000),
          maxWordsPerLang: Number(raw.maxWordsPerLang || 1500),
          states: mergedStates,
          updatedBy: raw.updatedBy,
        });
      } else {
        setConfig(base);
      }

      const loadedLogs: EditorialAutomationRunLog[] = logSnap.docs.map((d: any) => ({
        id: d.id,
        ...d.data(),
      }));
      setLogs(loadedLogs);
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: `లోడ్ చేయడంలో సమస్య: ${err?.message || 'Error'}` });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const persistConfig = async (nextConfig: EditorialAutomationConfig, successText = 'సెట్టింగ్స్ సేవ్ అయ్యాయి.') => {
    setSaving(true);
    setStatusMessage(null);
    try {
      const saveFn = httpsCallable(functions, 'saveWebAnalysisConfig');
      const res: any = await saveFn({ config: nextConfig });
      if (res?.data?.config) {
        setConfig(res.data.config);
      } else {
        setConfig(nextConfig);
      }
      setStatusMessage({ type: 'ok', text: successText });
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: `సేవ్ విఫలమైంది: ${err?.message || 'Permission or network error'}` });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleState = (stateCode: string) => {
    setConfig((prev) => {
      const cur = prev.states[stateCode];
      return {
        ...prev,
        states: {
          ...prev.states,
          [stateCode]: { ...cur, enabled: !cur.enabled },
        },
      };
    });
  };

  const handleRunSingleState = async (stateCode: string, forceOverwrite = false) => {
    setRunningState(stateCode);
    setStatusMessage(null);
    try {
      const fn = httpsCallable(functions, 'triggerWebAnalysisState');
      const res: any = await fn({ stateCode, slot: selectedSlot, forceOverwrite });
      const data = res?.data;
      if (data?.status === 'published') {
        setStatusMessage({
          type: 'ok',
          text: `${stateCode} ప్రచురించబడింది (${data.wordCountNative || 0} / ${data.wordCountEn || 0} పదాలు).`,
        });
      } else if (data?.status === 'skipped_duplicate') {
        setStatusMessage({
          type: 'ok',
          text: `${stateCode} ఈ ఎడిషన్‌కు ఇప్పటికే ప్రచురించబడింది.`,
        });
      } else {
        setStatusMessage({ type: 'err', text: `${stateCode} విఫలమైంది: ${data?.error || 'Unknown error'}` });
      }
      await loadAll();
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: `${stateCode} రన్ విఫలమైంది: ${err?.message || 'Error'}` });
    } finally {
      setRunningState(null);
    }
  };

  const handleRunNextWave = async () => {
    setRunningWave(true);
    setStatusMessage(null);
    try {
      const fn = httpsCallable(functions, 'triggerWebAnalysisWave');
      const res: any = await fn({ slot: selectedSlot });
      const d = res?.data || {};
      setStatusMessage({
        type: 'ok',
        text: `బ్యాచ్ పూర్తయింది: ${d.published || 0} పబ్లిష్, ${d.skipped || 0} స్కిప్, ${d.failed || 0} ఫెయిల్.`,
      });
      await loadAll();
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: `బ్యాచ్ రన్ విఫలమైంది: ${err?.message || 'Error'}` });
    } finally {
      setRunningWave(false);
    }
  };

  const openSourceEditor = (code: string) => {
    const st = config.states[code];
    const outlets = [...(st?.outlets || [])];
    while (outlets.length < 3) outlets.push({ name: '', domain: '' });
    setDraftOutlets(outlets.slice(0, 3));
    setDraftTopics((st?.customTopics || []).join(', '));
    setEditingStateCode(code);
  };

  const saveSourceEditor = () => {
    if (!editingStateCode) return;
    const cleanedOutlets = draftOutlets
      .map((o) => ({ name: o.name.trim(), domain: o.domain.trim() }))
      .filter((o) => o.name && o.domain);
    const cleanedTopics = draftTopics
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);
    const nextConfig: EditorialAutomationConfig = {
      ...config,
      states: {
        ...config.states,
        [editingStateCode]: {
          ...config.states[editingStateCode],
          outlets: cleanedOutlets,
          customTopics: cleanedTopics,
        },
      },
    };
    setEditingStateCode(null);
    persistConfig(nextConfig, `${editingStateCode} వార్తా వనరులు అప్‌డేట్ అయ్యాయి.`);
  };

  const todayLogsMap = useMemo(() => {
    const map = new Map<string, EditorialAutomationRunLog>();
    for (const log of logs) {
      if (log.editionDateKey === todayKey && log.editionSlot === selectedSlot && !map.has(log.stateCode)) {
        map.set(log.stateCode, log);
      }
    }
    return map;
  }, [logs, todayKey, selectedSlot]);

  const metrics = useMemo(() => {
    let afternoonPub = 0;
    let eveningPub = 0;
    let failedToday = 0;
    let wcSum = 0;
    let wcCount = 0;
    for (const log of logs) {
      if (log.editionDateKey !== todayKey) continue;
      if (log.status === 'published') {
        if (log.editionSlot === 'afternoon_1pm') afternoonPub++;
        if (log.editionSlot === 'evening_8pm') eveningPub++;
        if (typeof log.wordCountNative === 'number' && log.wordCountNative > 0) {
          wcSum += log.wordCountNative;
          wcCount++;
        }
      } else if (log.status === 'failed') {
        failedToday++;
      }
    }
    return {
      afternoonPub,
      eveningPub,
      failedToday,
      avgWords: wcCount > 0 ? Math.round(wcSum / wcCount) : 0,
      enabledStates: TWENTY_EIGHT_STATES.filter((c) => config.states[c]?.enabled !== false).length,
    };
  }, [logs, todayKey, config.states]);

  const filteredStates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return TWENTY_EIGHT_STATES;
    return TWENTY_EIGHT_STATES.filter((code) => {
      const ed = EDITIONS[code];
      return (
        code.toLowerCase().includes(q) ||
        ed.name.toLowerCase().includes(q) ||
        ed.nativeName.toLowerCase().includes(q) ||
        ed.primaryLanguage.toLowerCase().includes(q)
      );
    });
  }, [searchQuery]);

  const openArticlePreview = (stateCode: string, postId: string) => {
    const ed = EDITIONS[stateCode as keyof typeof EDITIONS];
    const col = ed ? getCollectionForEdition(stateCode as any, ed.primaryLanguage) : 'news';
    const url = col === 'news' ? `/news/${postId}` : `/news/${postId}?col=${col}`;
    if (onClosePortal) onClosePortal();
    navigateTo(url);
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header & Global Controls */}
      <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-red-700 text-xs font-semibold uppercase tracking-wider mb-1">
            <Globe className="w-4 h-4" />
            <span>Web-Only Editorial Automation · 28 States</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
            దీర్ఘ విశ్లేషణాత్మక వార్తల డెస్క్ (1 PM & 8 PM IST)
          </h2>
          <p className="text-sm text-gray-600 mt-1">
            ప్రతి రాష్ట్రానికి 3 ప్రముఖ వార్తా సంస్థల నుండి రోజుకు 2 ద్విభాషా (రాష్ట్ర భాష + ఇంగ్లీష్) 1000–1500 పదాల విశ్లేషణలు. మొబైల్ యాప్ ఫీడ్‌లో కనిపించవు.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-sm font-medium text-gray-700"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>రీఫ్రెష్</span>
          </button>
          <button
            type="button"
            onClick={() => persistConfig(config)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-900 hover:bg-black text-white text-sm font-semibold disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>కాన్ఫిగ్ సేవ్</span>
          </button>
          <button
            type="button"
            onClick={handleRunNextWave}
            disabled={runningWave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold disabled:opacity-60"
          >
            {runningWave ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>తదుపరి బ్యాచ్ రన్ (5 రాష్ట్రాలు)</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm font-medium flex items-center gap-2 ${
            statusMessage.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {statusMessage.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Overview Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="text-xs text-gray-500">మధ్యాహ్నం 1 PM ఎడిషన్ ({todayKey})</div>
          <div className="text-2xl font-bold text-gray-900 tabular-nums mt-1">
            {metrics.afternoonPub} / {metrics.enabledStates}
          </div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="text-xs text-gray-500">రాత్రి 8 PM ఎడిషన్ ({todayKey})</div>
          <div className="text-2xl font-bold text-gray-900 tabular-nums mt-1">
            {metrics.eveningPub} / {metrics.enabledStates}
          </div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="text-xs text-gray-500">సగటు పదాలు (Native)</div>
          <div className="text-2xl font-bold text-gray-900 tabular-nums mt-1">
            {metrics.avgWords > 0 ? metrics.avgWords.toLocaleString() : '—'}
          </div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="text-xs text-gray-500">విఫలమైనవి (ఈరోజు)</div>
          <div className={`text-2xl font-bold tabular-nums mt-1 ${metrics.failedToday > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
            {metrics.failedToday}
          </div>
        </div>
      </div>

      {/* Schedule & Slot Controls */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-5 text-sm">
          <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-gray-800">
            <input
              type="checkbox"
              checked={config.globalEnabled}
              onChange={(e) => setConfig((prev) => ({ ...prev, globalEnabled: e.target.checked }))}
              className="w-4 h-4 accent-red-600"
            />
            <span>గ్లోబల్ షెడ్యూల్ ఆన్</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-gray-700">
            <input
              type="checkbox"
              checked={config.afternoonEnabled}
              onChange={(e) => setConfig((prev) => ({ ...prev, afternoonEnabled: e.target.checked }))}
              className="w-4 h-4 accent-red-600"
            />
            <Clock className="w-3.5 h-3.5 text-gray-500" />
            <span>1:00 PM (ప్రిపరేషన్ 12:00 PM)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-gray-700">
            <input
              type="checkbox"
              checked={config.eveningEnabled}
              onChange={(e) => setConfig((prev) => ({ ...prev, eveningEnabled: e.target.checked }))}
              className="w-4 h-4 accent-red-600"
            />
            <Clock className="w-3.5 h-3.5 text-gray-500" />
            <span>8:00 PM (ప్రిపరేషన్ 7:00 PM)</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-300 overflow-hidden text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSelectedSlot('afternoon_1pm')}
              className={`px-3 py-1.5 ${selectedSlot === 'afternoon_1pm' ? 'bg-gray-900 text-white' : 'bg-white text-gray-700'}`}
            >
              1 PM స్లాట్
            </button>
            <button
              type="button"
              onClick={() => setSelectedSlot('evening_8pm')}
              className={`px-3 py-1.5 border-l border-gray-300 ${selectedSlot === 'evening_8pm' ? 'bg-gray-900 text-white' : 'bg-white text-gray-700'}`}
            >
              8 PM స్లాట్
            </button>
          </div>
        </div>
      </div>

      {/* 28 States Table */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-bold text-gray-900">28 రాష్ట్రాల వార్తా వనరులు & స్థితి</h3>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="రాష్ట్రం వెతకండి..."
              className="w-full pl-9 pr-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-red-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200 text-left text-xs text-gray-600 uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">ఆన్</th>
                <th className="px-4 py-3">రాష్ట్రం</th>
                <th className="px-4 py-3">భాష</th>
                <th className="px-4 py-3">3 ప్రముఖ వార్తా సంస్థలు</th>
                <th className="px-4 py-3">ఈరోజు స్థితి</th>
                <th className="px-4 py-3">పదాలు (N / EN)</th>
                <th className="px-4 py-3 text-right">చర్యలు</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredStates.map((code) => {
                const ed = EDITIONS[code];
                const st = config.states[code];
                const log = todayLogsMap.get(code);
                const isBusy = runningState === code;
                return (
                  <tr key={code} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={st?.enabled !== false}
                        onChange={() => handleToggleState(code)}
                        className="w-4 h-4 accent-red-600"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-gray-900">{ed.name}</div>
                      <div className="text-xs text-gray-500">{ed.nativeName} · {code}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono uppercase text-gray-700">
                      {ed.primaryLanguage} + EN
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs text-gray-700 max-w-xs truncate">
                        {(st?.outlets || []).map((o) => o.name).join(' · ')}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {log?.status === 'published' && (
                        <span className="text-emerald-700 font-semibold">ప్రచురించబడింది</span>
                      )}
                      {log?.status === 'failed' && (
                        <span className="text-red-700 font-semibold" title={log.error}>విఫలం</span>
                      )}
                      {log?.status === 'running' && (
                        <span className="text-amber-700 font-semibold">తయారవుతోంది</span>
                      )}
                      {!log && <span className="text-gray-400">పెండింగ్</span>}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-gray-700">
                      {log?.wordCountNative ? `${log.wordCountNative} / ${log.wordCountEn || 0}` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openSourceEditor(code)}
                          className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-100 text-gray-600"
                          title="వనరులు మార్చండి"
                        >
                          <Settings2 className="w-3.5 h-3.5" />
                        </button>
                        {log?.postId && log.status === 'published' && (
                          <button
                            type="button"
                            onClick={() => openArticlePreview(code, log.postId!)}
                            className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-100 text-blue-700"
                            title="కథనం చూడండి"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRunSingleState(code, log?.status === 'published')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold disabled:opacity-50"
                        >
                          {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                          <span>{log?.status === 'published' ? 'రీ-రన్' : 'రన్'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Run Logs */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-gray-200">
          <h3 className="font-bold text-gray-900">ఇటీవలి ప్రచురణ లాగ్స్ (Latest 25)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 border-b border-gray-200 text-left text-gray-600 uppercase">
              <tr>
                <th className="px-4 py-2.5">తేదీ / స్లాట్</th>
                <th className="px-4 py-2.5">రాష్ట్రం</th>
                <th className="px-4 py-2.5">శీర్షిక / సమస్య</th>
                <th className="px-4 py-2.5">స్థితి</th>
                <th className="px-4 py-2.5">పదాలు</th>
                <th className="px-4 py-2.5 text-right">సమయం</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {logs.slice(0, 25).map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 tabular-nums text-gray-600 whitespace-nowrap">
                    {l.editionDateKey} · {l.editionSlot === 'afternoon_1pm' ? '1 PM' : '8 PM'}
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-gray-900">{l.stateCode}</td>
                  <td className="px-4 py-2.5 text-gray-700 max-w-md truncate">
                    {l.status === 'failed' ? l.error || 'Error' : l.headlineEn || l.headlineNative || '—'}
                  </td>
                  <td className="px-4 py-2.5 font-semibold">
                    <span
                      className={
                        l.status === 'published'
                          ? 'text-emerald-700'
                          : l.status === 'failed'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }
                    >
                      {l.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-gray-600">
                    {l.wordCountNative ? `${l.wordCountNative} / ${l.wordCountEn || 0}` : '—'}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-right text-gray-500">
                    {l.durationMs ? `${Math.round(l.durationMs / 1000)}s` : '—'}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                    ఇంకా రన్ లాగ్స్ నమోదు కాలేదు.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Source Editor Modal */}
      {editingStateCode && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setEditingStateCode(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <h3 className="text-lg font-bold text-gray-900">
                {EDITIONS[editingStateCode as keyof typeof EDITIONS]?.name} ({editingStateCode}) — 3 వార్తా వనరులు
              </h3>
              <button
                type="button"
                onClick={() => setEditingStateCode(null)}
                className="p-1 text-gray-500 hover:text-gray-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              {draftOutlets.map((outlet, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={outlet.name}
                    onChange={(e) => {
                      const next = [...draftOutlets];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setDraftOutlets(next);
                    }}
                    placeholder={`సంస్థ ${idx + 1} పేరు`}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                  <input
                    type="text"
                    value={outlet.domain}
                    onChange={(e) => {
                      const next = [...draftOutlets];
                      next[idx] = { ...next[idx], domain: e.target.value };
                      setDraftOutlets(next);
                    }}
                    placeholder="domain.com"
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono"
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                ప్రాధాన్య అంశాలు (comma separated, optional)
              </label>
              <input
                type="text"
                value={draftTopics}
                onChange={(e) => setDraftTopics(e.target.value)}
                placeholder="infrastructure, budget, education, agriculture"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingStateCode(null)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-700"
              >
                రద్దు
              </button>
              <button
                type="button"
                onClick={saveSourceEditor}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                సేవ్ చేయండి
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WebAnalysisAdminPage;
