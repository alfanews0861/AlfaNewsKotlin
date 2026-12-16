import React, { useState, useEffect, useCallback } from 'react';
import { NewsPost, User, UserRole } from '../types';
import { db, auth } from '../services/firebase';
import * as _firestore from 'firebase/firestore';
import { RefreshCw, Search, Trash2, Edit3 } from 'lucide-react';
import { navigateTo, getNewsUrl } from '../utils/router';
import { getCollectionForEdition, resolveStateCode, getLocalizedText, getInchargeCollections, doesRecordMatchAssignedScope, NewsCollectionName } from '../data/editions';

const { collection, query, where, orderBy, limit, getDocs, doc, deleteDoc, Timestamp } = _firestore as any;

const COLLECTION_OPTIONS: Array<{ value: NewsCollectionName; label: string; lang: string }> = [
  { value: 'news', label: 'AP / TS (తెలుగు)', lang: 'te' },
  { value: 'news_hi', label: 'Hindi Belt (हिन्दी)', lang: 'hi' },
  { value: 'news_ta', label: 'TN / PY (தமிழ்)', lang: 'ta' },
  { value: 'news_kn', label: 'Karnataka (ಕನ್ನಡ)', lang: 'kn' },
  { value: 'news_ml', label: 'Kerala / LD (മലയാളം)', lang: 'ml' },
  { value: 'news_mr', label: 'Maharashtra (मराठी)', lang: 'mr' },
  { value: 'news_gu', label: 'Gujarat / DN (ગુજરાતી)', lang: 'gu' },
  { value: 'news_pa', label: 'Punjab (ਪੰਜਾਬੀ)', lang: 'pa' },
  { value: 'news_bn', label: 'WB / Tripura (বাংলা)', lang: 'bn' },
  { value: 'news_or', label: 'Odisha (ଓଡ଼ିଆ)', lang: 'or' },
  { value: 'news_as', label: 'Assam (অসমীয়া)', lang: 'as' },
  { value: 'news_ur', label: 'J&K / Urdu (اردو)', lang: 'ur' },
  { value: 'news_en', label: 'Pan-India (English)', lang: 'en' },
];

interface ManagePostsPageProps {
  onEditPost: (post: NewsPost) => void;
  currentUser?: User; 
  onViewPost?: (post: NewsPost) => void;
}

const ManagePostsPage: React.FC<ManagePostsPageProps> = ({ onEditPost, currentUser, onViewPost }) => {
    const [posts, setPosts] = useState<NewsPost[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<'ALL' | 'LIVE' | 'PENDING' | 'REJECTED'>('ALL');
    const [selectedStatusPost, setSelectedStatusPost] = useState<NewsPost | null>(null);
    const allowedCollections = getInchargeCollections(currentUser);
    const defaultCol = allowedCollections.length === 1
        ? allowedCollections[0]
        : getCollectionForEdition(
            resolveStateCode((currentUser as any)?.assignedState || (currentUser as any)?.stateCode || (currentUser as any)?.state, (currentUser as any)?.district) || 'AP',
            (currentUser as any)?.language
        );
    const [selectedCollection, setSelectedCollection] = useState<NewsCollectionName>(defaultCol);

    const isAdmin = Boolean(currentUser && (
        currentUser.role === UserRole.ADMIN ||
        (currentUser.role as any) === 'EDITOR' ||
        (currentUser.role as any) === 'NEWS_DESK' ||
        (currentUser.role as any) === 'REGIONAL_INCHARGE' ||
        currentUser.email === 'alfanews0861@gmail.com' ||
        currentUser.phone?.includes('9173811009')
    ));

    const [viewMode, setViewMode] = useState<'all' | 'my'>(isAdmin ? 'all' : 'my');

    const authUid = (auth?.currentUser as any)?.uid || '';
    const cleanUserPhone = currentUser?.phone?.replace('+91', '').trim() || '';
    const cleanAuthPhone = (auth?.currentUser as any)?.phoneNumber?.replace('+91', '').trim() || '';

    const candidateIds = Array.from(new Set([
        authUid,
        currentUser?.id,
        cleanUserPhone,
        cleanAuthPhone,
        currentUser?.phone?.trim(),
        (auth?.currentUser as any)?.phoneNumber?.trim()
    ].filter(Boolean) as string[]));

    const fetchPosts = useCallback(async () => {
        setLoading(true);
        try {
            const newsCollectionRef = collection(db, selectedCollection);
            const shouldFetchAll = isAdmin && viewMode === 'all';

            if (shouldFetchAll) {
                // 🚀 ADMIN VIEW: తాజా గ్లోబల్ వార్తలు (Live latest news from all reporters ordered by timestamp desc)
                const q = query(newsCollectionRef, orderBy('timestamp', 'desc'), limit(50));
                const snap = await getDocs(q);
                const fetchedPosts = snap.docs
                    .map((docItem: any) => {
                        const data = docItem.data();
                        let ts = data.timestamp;
                        if (ts && typeof ts.toMillis === 'function') {
                            ts = ts.toMillis();
                        } else if (typeof ts !== 'number') {
                            ts = Date.now();
                        }
                        return {
                            id: docItem.id,
                            ...data,
                            timestamp: ts
                        } as NewsPost;
                    })
                    .filter((post: NewsPost) => doesRecordMatchAssignedScope(post as any, currentUser));
                setPosts(fetchedPosts);
            } else {
                // 🛡️ REPORTER VIEW: విలేకరి candidate IDs ఆధారంగా అన్ని ఫీల్డ్స్ నుండి తాజా వార్తలు
                if (candidateIds.length === 0) {
                    setPosts([]);
                    setLoading(false);
                    return;
                }

                const postsMap = new Map<string, NewsPost>();
                const idFields = ['originalReporterId', 'reporter.id', 'reporterId', 'userId'];

                const fetchWithFallback = async (field: string, value: string) => {
                    try {
                        const qOrdered = query(newsCollectionRef, where(field, '==', value), orderBy('timestamp', 'desc'), limit(50));
                        return await getDocs(qOrdered);
                    } catch (e) {
                        try {
                            const qSimple = query(newsCollectionRef, where(field, '==', value), limit(50));
                            return await getDocs(qSimple);
                        } catch (err) {
                            return { docs: [] };
                        }
                    }
                };

                const queryPromises: Promise<any>[] = [];
                for (const candId of candidateIds) {
                    for (const field of idFields) {
                        queryPromises.push(fetchWithFallback(field, candId));
                    }
                    if (/^\+?\d+$/.test(candId)) {
                        queryPromises.push(fetchWithFallback('reporter.phone', candId));
                        queryPromises.push(fetchWithFallback('reporterPhone', candId));
                    }
                }

                const repName = currentUser?.name?.trim();
                if (repName && !['Admin', 'User', 'Guest', 'Alfa News Desk', 'AlfaNews Admin', 'విలేకరి', 'సిటిజెన్ పోస్ట్', 'అజ్ఞాత పౌరుడు'].includes(repName)) {
                    queryPromises.push(fetchWithFallback('reporter.name', repName));
                }

                const snapshots = await Promise.all(queryPromises);
                snapshots.forEach((snap: any) => {
                    snap.docs?.forEach((docItem: any) => {
                        const data = docItem.data();
                        let ts = data.timestamp;
                        if (ts && typeof ts.toMillis === 'function') {
                            ts = ts.toMillis();
                        } else if (typeof ts !== 'number') {
                            ts = Date.now();
                        }
                        postsMap.set(docItem.id, {
                            id: docItem.id,
                            ...data,
                            timestamp: ts
                        } as NewsPost);
                    });
                });

                const fetchedPosts = Array.from(postsMap.values())
                    .sort((a, b) => b.timestamp - a.timestamp);
                setPosts(fetchedPosts);
            }
        } catch (error) { 
            console.error("Error fetching posts:", error); 
        } finally { 
            setLoading(false); 
        }
    }, [isAdmin, viewMode, selectedCollection, candidateIds.join(',')]);

    useEffect(() => { 
        fetchPosts(); 
    }, [fetchPosts]);

    const handleDelete = async (postId: string) => {
        if (!window.confirm("ఈ వార్తను శాశ్వతంగా తొలగించాలా?")) return;
        try {
            await deleteDoc(doc(db, selectedCollection, postId));
            setPosts(prev => prev.filter(p => p.id !== postId));
        } catch (e) {
            alert("తొలగించడం విఫలమైంది.");
        }
    };

    const filteredPosts = posts.filter(post => {
        const rawStatus = (post.status || '').toUpperCase();
        const isArchived = rawStatus === 'ARCHIVED';
        const isRejected = rawStatus === 'REJECTED' || Boolean(post.rejectionReason) || Boolean(post.isDuplicate);
        const isFailed = rawStatus === 'FAILED' || Boolean(post.error);
        const isPublished = post.approved || rawStatus === 'PUBLISHED';

        if (statusFilter === 'LIVE' && !isPublished) return false;
        if (statusFilter === 'REJECTED' && !isRejected && !isFailed) return false;
        if (statusFilter === 'PENDING' && (isPublished || isRejected || isFailed || isArchived)) return false;

        const q = searchTerm.toLowerCase();
        const collectionLang = COLLECTION_OPTIONS.find(c => c.value === selectedCollection)?.lang || 'te';
        const postLang = ((post as any).language || collectionLang) as any;
        const headlineStr = getLocalizedText(post.headline, postLang);
        const contentStr = getLocalizedText(post.content, postLang);
        return headlineStr.toLowerCase().includes(q) || 
            contentStr.toLowerCase().includes(q) ||
            (post.headline?.telugu || '').toLowerCase().includes(q) || 
            (post.content?.telugu || '').toLowerCase().includes(q) ||
            (post.reporter?.name || '').toLowerCase().includes(q) ||
            (post.reporter?.id || '').toLowerCase().includes(q) ||
            (post.originalReporterId || '').toLowerCase().includes(q) ||
            (post.categories || []).some(c => c.toLowerCase().includes(q)) ||
            (post.location || '').toLowerCase().includes(q) ||
            (post.district || '').toLowerCase().includes(q);
    });

    return (
        <div className="bg-white p-4 md:p-6 rounded-lg shadow-lg font-mallanna text-black">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 border-b pb-4 gap-4">
                <div className="flex items-center gap-3">
                    <h2 className="text-2xl font-ramabhadra flex items-center gap-2">
                        <span className="w-2 h-6 bg-red-600 rounded-full"></span>
                        వార్తల నిర్వహణ
                    </h2>
                    <span className="text-xs font-semibold px-2.5 py-1 bg-red-100 text-red-700 rounded-full whitespace-nowrap">
                        మొత్తం: {filteredPosts.length} వార్తలు
                    </span>
                    <button
                        onClick={fetchPosts}
                        disabled={loading}
                        className="p-1.5 border border-gray-200 rounded-lg hover:bg-gray-100 text-gray-600 transition-all disabled:opacity-50"
                        title="రీఫ్రెష్ చేయండి"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-red-600' : ''}`} />
                    </button>
                </div>
                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                    {isAdmin && (
                        <div className="flex items-center bg-gray-100 p-1 rounded-lg text-xs font-bold border border-gray-200">
                            <button
                                onClick={() => setViewMode('all')}
                                className={`px-3 py-1.5 rounded-md transition-all ${viewMode === 'all' ? 'bg-red-600 text-white shadow-sm' : 'text-gray-600 hover:text-black'}`}
                            >
                                అన్ని తాజా వార్తలు
                            </button>
                            <button
                                onClick={() => setViewMode('my')}
                                className={`px-3 py-1.5 rounded-md transition-all ${viewMode === 'my' ? 'bg-red-600 text-white shadow-sm' : 'text-gray-600 hover:text-black'}`}
                            >
                                నా వార్తలు
                            </button>
                        </div>
                    )}
                    <div className="relative w-full md:w-64">
                        <Search className="absolute left-3 top-2.5 text-gray-400 w-4 h-4" />
                        <input 
                            type="text" 
                            placeholder="వార్త లేదా విలేకరి పేరు / UID వెతకండి..." 
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="border border-gray-300 rounded-lg pl-9 pr-4 py-2 w-full text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                        />
                    </div>
                </div>
            </div>

            {/* ఎడిషన్ కలెక్షన్ సెలెక్టర్ (5 Multi-State News Collections) */}
            <div className="flex items-center gap-2 mb-3 overflow-x-auto pb-1">
                {COLLECTION_OPTIONS.filter((opt) => allowedCollections.includes(opt.value)).map((opt) => (
                    <button
                        key={opt.value}
                        onClick={() => setSelectedCollection(opt.value)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap border ${
                            selectedCollection === opt.value
                                ? 'bg-red-600 text-white border-red-600 shadow-sm'
                                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                        }`}
                    >
                        {opt.label}
                    </button>
                ))}
            </div>

            {/* స్టేటస్ ఫిల్టర్ బటన్లు (Status Filters) */}
            <div className="flex items-center gap-2 mb-4 pb-2 border-b overflow-x-auto">
                {(['ALL', 'LIVE', 'PENDING', 'REJECTED'] as const).map(key => (
                    <button
                        key={key}
                        onClick={() => setStatusFilter(key)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                            statusFilter === key
                                ? key === 'LIVE' ? 'bg-green-600 text-white shadow-sm' :
                                  key === 'REJECTED' ? 'bg-red-600 text-white shadow-sm' :
                                  key === 'PENDING' ? 'bg-amber-600 text-white shadow-sm' :
                                  'bg-gray-800 text-white shadow-sm'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                    >
                        {key === 'ALL' && 'అన్నీ (All)'}
                        {key === 'LIVE' && 'LIVE'}
                        {key === 'PENDING' && 'పరిశీలనలో (Pending)'}
                        {key === 'REJECTED' && 'తిరస్కరించినవి (Rejected)'}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3">
                    <div className="w-8 h-8 border-4 border-red-600 border-t-transparent rounded-full animate-spin"></div>
                    <span className="text-sm text-gray-500">వార్తలు లోడ్ అవుతున్నాయి...</span>
                </div>
            ) : (
                <div className="space-y-4">
                    {filteredPosts.length === 0 && (
                        <p className="text-center text-gray-500 py-10">
                            {searchTerm ? "వెతికిన వార్తలు ఏవీ లేవు." : "వార్తలు ఏవీ లేవు."}
                        </p>
                    )}
                    {filteredPosts.map(post => {
                        const rawStatus = (post.status || '').toUpperCase();
                        const isArchived = rawStatus === 'ARCHIVED';
                        const isRejected = rawStatus === 'REJECTED' || Boolean(post.rejectionReason) || Boolean(post.isDuplicate);
                        const isFailed = rawStatus === 'FAILED' || Boolean(post.error);
                        const isPublished = post.approved || rawStatus === 'PUBLISHED';
                        const isProcessing = rawStatus === 'PROCESSING_VIDEO' || rawStatus === 'PROCESSING_VIDEO_START' || rawStatus === 'REVIEWING_CONTENT';

                        return (
                            <div 
                                key={post.id} 
                                onClick={() => {
                                    if (isRejected || isFailed) {
                                        setSelectedStatusPost(post);
                                    } else if (onViewPost) {
                                        onViewPost(post);
                                    } else {
                                        navigateTo(getNewsUrl(post));
                                    }
                                }}
                                className="flex flex-col md:flex-row items-start md:items-center gap-4 p-3 rounded-xl border bg-gray-50 hover:bg-gray-100/70 transition-colors cursor-pointer group"
                            >
                                {post.mediaUrl ? (
                                    <img src={post.mediaUrl} className="w-16 h-16 shrink-0 rounded-lg object-cover bg-gray-200" alt="News" referrerPolicy="no-referrer" />
                                ) : (
                                    <div className="w-16 h-16 shrink-0 rounded-lg bg-gray-200 flex items-center justify-center text-gray-400 text-xs">No Image</div>
                                )}
                                <div className="flex-grow min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap mb-1">
                                        {(() => {
                                            let badgeClass = 'bg-amber-100 text-amber-800 border-amber-300';
                                            let badgeText = 'పరిశీలనలో ఉంది... (PENDING)';
                                            if (isPublished) {
                                                badgeClass = 'bg-green-100 text-green-800 border-green-300';
                                                badgeText = 'LIVE';
                                            } else if (isRejected) {
                                                badgeClass = 'bg-red-100 text-red-800 border-red-300';
                                                badgeText = 'తిరస్కరించబడింది';
                                            } else if (isFailed) {
                                                badgeClass = 'bg-red-100 text-red-800 border-red-300';
                                                badgeText = 'విఫలమైంది';
                                            } else if (isProcessing) {
                                                badgeClass = 'bg-blue-100 text-blue-800 border-blue-300';
                                                badgeText = 'సిద్ధమవుతోంది...';
                                            } else if (isArchived) {
                                                badgeClass = 'bg-gray-100 text-gray-700 border-gray-300';
                                                badgeText = 'ఆర్కైవ్ చేయబడింది';
                                            }
                                            return (
                                                <span className={`inline-block px-2 py-0.5 text-xs font-bold rounded border ${badgeClass}`}>
                                                    {badgeText}
                                                </span>
                                            );
                                        })()}
                                        <p className="font-bold truncate text-base md:text-lg group-hover:text-red-600 transition-colors">
                                            {getLocalizedText(
                                                post.headline,
                                                ((post as any).language || COLLECTION_OPTIONS.find(c => c.value === selectedCollection)?.lang || 'te') as any
                                            ) || 'No Headline'}
                                        </p>
                                    </div>
                                    <p className="text-sm text-gray-500">
                                        {(post.categories?.[0] === 'General' ? 'జనరల్' : (post.categories?.[0] || 'జనరల్'))} • {post.reporter?.name || 'Alfa News'}
                                        {post.district ? ` (${post.district})` : ''}
                                    </p>
                                    {post.timestamp && (
                                        <p className="text-xs text-gray-400 mt-1">
                                            📅 {(() => {
                                                try {
                                                    const d = new Date(post.timestamp);
                                                    const dateStr = d.toLocaleDateString('te-IN', { day: 'numeric', month: 'short', year: 'numeric' });
                                                    const timeStr = d.toLocaleTimeString('te-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
                                                    return `${dateStr} ${timeStr}`;
                                                } catch (e) {
                                                    return new Date(post.timestamp).toLocaleString();
                                                }
                                            })()}
                                        </p>
                                    )}
                                </div>
                                <div className="flex items-center gap-2 mt-2 md:mt-0 self-end md:self-auto">
                                    <button 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onEditPost(post);
                                        }} 
                                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-full border border-gray-200" 
                                        title="Edit"
                                    >
                                        <Edit3 className="w-4 h-4" />
                                    </button>
                                    <button 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleDelete(post.id);
                                        }} 
                                        className="p-2 text-red-600 hover:bg-red-50 rounded-full border border-gray-200" 
                                        title="Delete"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Rejected / Failed Post Status Details Modal */}
            {selectedStatusPost && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
                        <div className="flex items-center gap-3">
                            <span className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center font-bold text-xl">
                                ⚠️
                            </span>
                            <div>
                                <h3 className="font-bold text-lg text-red-600">
                                    {selectedStatusPost.rejectionReason || selectedStatusPost.isDuplicate 
                                        ? "ఎడిటోరియల్ డెస్క్ పరిశీలన" 
                                        : "ప్రచురణలో అంతరాయం"}
                                </h3>
                                <p className="text-xs text-gray-500">వార్త స్థితి వివరాలు</p>
                            </div>
                        </div>

                        {(() => {
                            const statusHeadline = getLocalizedText(
                                selectedStatusPost.headline,
                                ((selectedStatusPost as any).language || COLLECTION_OPTIONS.find(c => c.value === selectedCollection)?.lang || 'te') as any
                            );
                            return statusHeadline ? (
                                <p className="font-semibold text-gray-800 text-sm border-l-4 border-red-500 pl-3 py-1">
                                    {statusHeadline}
                                </p>
                            ) : null;
                        })()}

                        <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 space-y-2">
                            <h4 className="text-xs font-bold text-red-700">కారణం / వివరాలు:</h4>
                            <p className="text-sm text-gray-700 leading-relaxed">
                                {(() => {
                                    if (selectedStatusPost.rejectionReason) return selectedStatusPost.rejectionReason;
                                    if (selectedStatusPost.isDuplicate) return "ఈ మండలంలో గత కొన్ని గంటల్లో ఈ వార్తాంశం ఇప్పటికే ప్రచురించబడింది.";
                                    const rawErr = String(selectedStatusPost.error || "");
                                    if (!rawErr) return "సర్వర్ రద్దీ వల్ల మీ వార్త పబ్లిష్ కాలేదు. ఒక గంట తర్వాత చూడండి, మీ వార్త పబ్లిష్ అయ్యి ఉంటుంది.";
                                    const lower = rawErr.toLowerCase();
                                    if (
                                        lower.includes("503") ||
                                        lower.includes("demand") ||
                                        lower.includes("quota") ||
                                        lower.includes("429") ||
                                        lower.includes("unavailable") ||
                                        lower.includes("overloaded") ||
                                        lower.includes("busy") ||
                                        rawErr.startsWith("{") ||
                                        rawErr.startsWith("[") ||
                                        rawErr.includes("సర్వర్ రద్దీ")
                                    ) {
                                        return "సర్వర్ రద్దీ వల్ల మీ వార్త పబ్లిష్ కాలేదు. ఒక గంట తర్వాత చూడండి, మీ వార్త పబ్లిష్ అయ్యి ఉంటుంది.";
                                    }
                                    return rawErr;
                                })()}
                            </p>
                        </div>

                        <div className="flex justify-end gap-3 pt-3 border-t">
                            <button
                                onClick={() => {
                                    const post = selectedStatusPost;
                                    setSelectedStatusPost(null);
                                    onEditPost(post);
                                }}
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 transition-colors"
                            >
                                సవరించండి (Edit)
                            </button>
                            <button
                                onClick={() => setSelectedStatusPost(null)}
                                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm font-bold hover:bg-gray-300 transition-colors"
                            >
                                సరే (Close)
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ManagePostsPage;
