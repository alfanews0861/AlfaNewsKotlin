import * as admin from "firebase-admin";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import * as nodemailer from "nodemailer";
import { REGION, enqueueNewsProcessing } from "./utils";
import { extractDistrictAndMandal, areMandalsMatching } from "./location_data";
import {
    recordApprovedNewsForReporter,
    calculateIstCalendarDaysInactive,
    DAY_MS
} from "./reporter_tracking";
import { EDITIONS, StateCode, LanguageCode, resolveStateCode, validateLanguageForState, getCollectionForEdition, resolveExpansionDistrict } from "./editions";

const db = admin.firestore();

const MILESTONE_SIZE = 500;
const POINTS_PER_MILESTONE = 50;

// ==========================================
// WELCOME NOTIFICATION MESSAGES
// App download చేసిన వెంటనే పంపాలి
// ==========================================
const WELCOME_MESSAGES = [
    { title: 'అల్ఫా న్యూస్‌కు సుస్వాగతం! 🌟', body: 'తెలుగు వార్తలు చదవడానికి స్వాగతం! తాజా వార్తలు మీ వార్తలు — అన్నీ ఒకేచోట చదవండి.' },
    { title: 'నమస్కారం! Alfa News లోకి క్రోస్ చేసినందుకు ధన్యవాదాలు 🙏', body: 'మీ జిల్లా వార్తలు, చుట్టుప్రక్కల వార్తలు — అన్నీ ఇక్కడే చదవండి!' },
    { title: 'Alfa News లో స్వాగతం! 📰', body: 'తెలంగాణ, ఆంధ్రప్రదేశ్ వార్తలు వేగంగా, నిజాయితిగా — మీకు ందిస్తాం!' },
];

/**
 * Helper: Notify reporter with human-friendly messages
 */
export async function notifyReporter(
    reporterId: string,
    postId: string,
    headline: string,
    type: 'SUCCESS' | 'INTERNAL_ERROR' | 'POLICY_VIOLATION' | 'DUPLICATE' | 'YOUTUBE_POLICY_VIOLATION',
    imageUrl?: string,
    specificReason?: string
) {
    try {
        // User request: "వార్త పబ్లిష్ అయినప్పుడు" సందేశాలు పంపవద్దు (Suppress notifications & desk chat when news is published)
        if (type === 'SUCCESS') {
            console.log(`[NOTIFY_REPORTER] Suppressing SUCCESS/published notification for post: ${postId}, reporter: ${reporterId}`);
            return;
        }

        let targetUserId = reporterId ? reporterId.trim() : "";
        if (!targetUserId || targetUserId.startsWith('BOT_') || targetUserId.startsWith('SYSTEM_') || targetUserId === 'ALFA_DESK') {
            return;
        }

        let userRef = db.collection('users').doc(targetUserId);
        let userDoc = await userRef.get();

        // If doc doesn't exist by ID, search by name (handle legacy/cross-field matches)
        if (!userDoc.exists) {
            const nameQuery = await db.collection('users').where('name', '==', targetUserId).limit(1).get();
            if (!nameQuery.empty) {
                targetUserId = nameQuery.docs[0].id;
                userRef = db.collection('users').doc(targetUserId);
                userDoc = nameQuery.docs[0];
            }
        }

        if (!userDoc.exists) {
            console.log(`[NOTIFY_SKIP] User document not found for reporterId: ${reporterId}`);
            return;
        }

        const userData = userDoc.data();
        const reporterName = userData?.name || "రిపోర్టర్";

        // Helper to convert technical errors or raw strings into polite, human editorial reasons
        const toHumanEditorialReason = (rawReason?: string): string => {
            if (type === 'INTERNAL_ERROR') {
                const lower = (rawReason || "").toLowerCase();
                if (lower.includes('video') || lower.includes('ffmpeg') || lower.includes('youtube')) {
                    return "వీడియో ఫైల్ ప్రాసెసింగ్ సమయంలో సాంకేతిక అంతరాయం ఏర్పడింది. దయచేసి వీడియోను మళ్ళీ సరిచూసి పంపగలరు.";
                }
                return "సర్వర్ రద్దీ వల్ల మీ వార్త పబ్లిష్ కాలేదు. ఒక గంట తర్వాత చూడండి, మీ వార్త పబ్లిష్ అయ్యి ఉంటుంది.";
            }

            if (!rawReason || rawReason.trim().length === 0) {
                if (type === 'DUPLICATE') return "ఈ వార్తాంశం గత కొన్ని గంటల్లో మీ మండలంలో ఇప్పటికే మన యాప్‌లో ప్రచురితమైంది.";
                if (type === 'YOUTUBE_POLICY_VIOLATION') return "యూట్యూబ్ కమ్యూనిటీ నిబంధనల ప్రకారం తీవ్ర రక్తపాతం లేదా భయానక దృశ్యాలు కలిగిన వీడియోలను యూట్యూబ్‌లో ప్రసారం చేయడం నిషేధం. మన ఛానల్ భద్రత దృష్ట్యా ఈ వీడియో వార్తను నిలిపివేయడం జరిగింది.";
                if (type === 'POLICY_VIOLATION') return "వార్తలోని అంశాలు మా ఎడిటోరియల్ మార్గదర్శకాలకు అనుగుణంగా లేనందున ప్రచురించలేకపోయాము.";
                return "";
            }

            const lower = rawReason.toLowerCase();
            const hasTechnicalLeak = lower.includes('gemini') || lower.includes('ai') || lower.includes('model') ||
                lower.includes('quota') || lower.includes('resource_exhausted') || lower.includes('503') ||
                lower.includes('429') || lower.includes('json') || lower.includes('syntax') ||
                lower.includes('ffmpeg') || lower.includes('exit code') || lower.includes('stream specifier') ||
                lower.includes('http') || lower.includes('internal error') || lower.includes('abort') ||
                lower.includes('is not defined') || lower.includes('referenceerror') || lower.includes('typeerror') ||
                lower.includes('syntaxerror') || lower.includes('error') || lower.includes('failed') ||
                lower.includes('undefined') || lower.includes('null') || lower.includes('apikey') ||
                lower.includes('apikeys') || lower.includes('token') || lower.includes('status:');

            if (hasTechnicalLeak) {
                if (lower.includes('video') || lower.includes('ffmpeg') || lower.includes('youtube')) {
                    return "వీడియో ఫైల్ ప్రాసెసింగ్ సమయంలో సాంకేతిక అంతరాయం ఏర్పడింది. దయచేసి వీడియోను మళ్ళీ సరిచూసి పంపగలరు.";
                }
                return "సర్వర్ రద్దీ వల్ల మీ వార్త పబ్లిష్ కాలేదు. ఒక గంట తర్వాత చూడండి, మీ వార్త పబ్లిష్ అయ్యి ఉంటుంది.";
            }

            if (type === 'YOUTUBE_POLICY_VIOLATION' || lower.includes('youtube') || lower.includes('యూట్యూబ్') || lower.includes('భయానక') || lower.includes('రక్తపాత')) {
                return "యూట్యూబ్ కమ్యూనిటీ నిబంధనల ప్రకారం తీవ్ర రక్తపాతం లేదా భయానక దృశ్యాలు కలిగిన వీడియోలను యూట్యూబ్‌లో ప్రసారం చేయడం నిషేధం. మన ఛానల్ భద్రత దృష్ట్యా ఈ వీడియో వార్తను నిలిపివేయడం జరిగింది. దయచేసి భవిష్యత్తులో ఇటువంటి దృశ్యాలను బ్లర్ చేసి పంపగలరు.";
            }

            if (rawReason.includes("గత 6 గంటల్లో") || rawReason.includes("డూప్లికేట్")) {
                return "ఈ వార్తాంశం గత కొన్ని గంటల్లో మీ మండలంలో ఇప్పటికే మన యాప్‌లో ప్రచురితమైంది. ఒకే వార్త పాఠకులకు పునరావృతం కాకుండా ఉండేందుకు దీనిని ఆమోదించలేకపోయాము.";
            }

            return rawReason;
        };

        const humanReason = toHumanEditorialReason(specificReason);
        const truncatedHeadline = headline.length > 40 ? headline.substring(0, 40) + "..." : headline;

        let title = "";
        let body = "";
        let chatText = "";

        const isYouTubeCase = type === 'YOUTUBE_POLICY_VIOLATION' || (type !== 'INTERNAL_ERROR' && !!specificReason && (specificReason.includes('యూట్యూబ్') || specificReason.toLowerCase().includes('youtube')));

        if (type === 'DUPLICATE') {
            title = 'ఎడిటోరియల్ డెస్క్ సమాచారం ℹ️';
            body = `నమస్కారం! "${truncatedHeadline}" వార్తాంశం మీ మండలంలో ఇప్పటికే కవర్ అయింది.`;

            chatText = `నమస్కారం ${reporterName} గారు,\n\nమీరు పంపిన వార్త: "${headline}"\n\nఎడిటోరియల్ డెస్క్ పరిశీలన:\nఈ వార్తాంశం మీ మండలంలో గత కొన్ని గంటల్లోనే ఇప్పటికే మన యాప్‌లో ప్రచురితమైంది. ఒకే వార్త పాఠకులకు పునరావృతం కాకుండా చూసేందుకు ఎడిటోరియల్ టీమ్ దీనిని ఆమోదించలేకపోయింది.\n\nదయచేసి మీ ప్రాంతంలోని ఇతర తాజా ప్రజా సమస్యలు లేదా కొత్త వార్తలను పంపగలరు. ధన్యవాదాలు!\n\n- ఎడిటోరియల్ డెస్క్ (ఆల్ఫా న్యూస్)`;
        } else if (isYouTubeCase) {
            title = 'యూట్యూబ్ నిబంధనల పరిశీలన ⚠️';
            body = `"${truncatedHeadline}" వీడియో యూట్యూబ్ నిబంధనల ప్రకారం ప్రచురించబడలేదు. డెస్క్ చాట్ చూడండి.`;

            chatText = `నమస్కారం ${reporterName} గారు,\n\nమీరు పంపిన వీడియో వార్త: "${headline}"\n\nఎడిటోరియల్ డెస్క్ పరిశీలన:\nయూట్యూబ్ కమ్యూనిటీ నిబంధనలు (YouTube Community Guidelines) మరియు పబ్లిక్ సేఫ్టీ నిబంధనల ప్రకారం తీవ్ర రక్తపాతం, భయానక ప్రమాదాలు లేదా హింసాత్మక దృశ్యాలు కలిగిన వీడియోలను యూట్యూబ్‌లో ప్రసారం చేయడం నిషిద్ధం. మన అధికారిక ఛానల్ భద్రత మరియు అకౌంట్ నిబంధనల దృష్ట్యా ఈ వీడియో వార్తను నిలిపివేయడం జరిగింది.\n\nభవిష్యత్తులో ఇటువంటి సంఘటనలు కవర్ చేసేటప్పుడు భయానక దృశ్యాలు లేకుండా లేదా బాధితుల వివరాలు/రక్తపు మరకలను బ్లర్ చేసి పంపగలరు. మీ సహకారానికి ధన్యవాదాలు!\n\n- ఆల్ఫా న్యూస్ ఎడిటోరియల్ డెస్క్`;
        } else if (type === 'POLICY_VIOLATION') {
            title = 'ఎడిటోరియల్ డెస్క్ పరిశీలన ⚠️';
            body = `"${truncatedHeadline}" వార్త ఎడిటోరియల్ నిబంధనల ప్రకారం ప్రచురించబడలేదు. డెస్క్ చాట్ చూడండి.`;

            chatText = `నమస్కారం ${reporterName} గారు,\n\nమీరు పంపిన వార్త: "${headline}"\n\nఎడిటోరియల్ డెస్క్ పరిశీలన:\n${humanReason}\n\nమా ప్రచురణ నిబంధనల ప్రకారం ప్రజా ప్రయోజనమున్న వార్తలకు ప్రాధాన్యత ఇస్తాము. భవిష్యత్తులో ఈ అంశాలను గమనించి వార్తలు పంపగలరు. ధన్యవాదాలు!\n\n- ఎడిటోరియల్ డెస్క్ (ఆల్ఫా న్యూస్)`;
        } else {
            title = 'వార్త ప్రచురణ సమాచారం ⚠️';
            body = `"${truncatedHeadline}" వార్త అప్‌లోడ్‌లో అంతరాయం ఏర్పడింది. దయచేసి మళ్ళీ ప్రయత్నించండి.`;

            chatText = `నమస్కారం ${reporterName} గారు,\n\nమీరు పంపిన వార్త: "${headline}"\n\nపరిశీలన వివరాలు:\n${humanReason}\n\nదయచేసి ఈ వార్తను కాసేపటి తర్వాత మళ్ళీ యాప్ ద్వారా పంపగలరు. అవసరమైతే నేరుగా డెస్క్‌ను సంప్రదించండి. కలిగిన అంతరాయానికి క్షమించండి.\n\n- ఆల్ఫా న్యూస్ డెస్క్`;
        }

        // 1. IN-APP DESK CHAT MESSAGE:
        // Always write to reporter_conversations so the reporter receives a personal 1-on-1 message in Desk Chat
        // from human editorial staff, even if push tokens are missing!
        try {
            await db.collection('reporter_conversations').doc(targetUserId).collection('messages').add({
                senderId: 'SYSTEM',
                senderName: 'ఆల్ఫా న్యూస్ ఎడిటోరియల్ డెస్క్',
                senderRole: 'ADMIN',
                text: chatText,
                type: 'NOTICE',
                isAutomated: true,
                read: false,
                timestamp: admin.firestore.FieldValue.serverTimestamp()
            });

            await db.collection('reporter_conversations').doc(targetUserId).set({
                reporterId: targetUserId,
                reporterName,
                unreadCountForReporter: admin.firestore.FieldValue.increment(1),
                lastMessage: chatText.substring(0, 100),
                lastMessageTime: admin.firestore.FieldValue.serverTimestamp(),
                lastMessageTimestamp: admin.firestore.FieldValue.serverTimestamp(),
                lastSenderRole: 'ADMIN',
                lastSenderId: 'SYSTEM',
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            }, { merge: true });

            console.log(`[NOTIFY_DESK_CHAT] Added human editorial message to reporter_conversations for ${targetUserId}`);
        } catch (chatErr: any) {
            console.error(`[NOTIFY_DESK_CHAT_ERR] Could not write in-app message:`, chatErr.message);
        }

        // 2. FCM PUSH NOTIFICATION:
        if (userData && (userData.notificationsEnabled === false || userData.pushEnabled === false)) return;

        const tokens: string[] = [];
        if (userData?.fcmToken) tokens.push(userData.fcmToken);
        if (Array.isArray(userData?.fcmTokens)) {
            userData.fcmTokens.forEach((t: any) => {
                if (t && typeof t === 'string' && !tokens.includes(t)) tokens.push(t);
            });
        }

        if (tokens.length === 0) {
            console.log(`[NOTIFY_FCM_SKIP] No FCM tokens found for reporter ${targetUserId}`);
            return;
        }

        const isStorageUrl = imageUrl && (imageUrl.includes('firebasestorage.googleapis.com') || imageUrl.includes('firebasestorage.app') || imageUrl.includes('storage.googleapis.com'));
        const safeImageUrl = isStorageUrl
            ? `https://wsrv.nl/?url=${encodeURIComponent(imageUrl)}&w=640&output=webp&q=75`
            : (imageUrl || "");

        const message = {
            notification: { 
                title, 
                body,
                ...(safeImageUrl ? { imageUrl: safeImageUrl } : {})
            },
            android: {
                priority: 'high' as const,
                notification: {
                    channelId: 'general_news_v2',
                    sound: 'default',
                    ...(safeImageUrl ? { imageUrl: safeImageUrl } : {})
                }
            },
            data: {
                actionUrl: `alfanews://news/${postId}`,
                newsId: postId,
                type: `REPORTER_SUBMISSION_${type}`,
                title,
                body,
                channelId: 'general_news_v2',
                rejectionReason: specificReason || "",
                ...(safeImageUrl ? { imageUrl: safeImageUrl } : {})
            }
        };

        const sendPromises = tokens.map(token =>
            admin.messaging().send({ ...message, token }).catch(async err => {
                if (err.code === 'messaging/registration-token-not-registered' ||
                    err.code === 'messaging/invalid-registration-token') {
                    const updates: any = {};
                    if (userData?.fcmToken === token) updates.fcmToken = admin.firestore.FieldValue.delete();
                    updates.fcmTokens = admin.firestore.FieldValue.arrayRemove(token);
                    await db.collection('users').doc(targetUserId).update(updates).catch(() => {});
                }
            })
        );

        await Promise.all(sendPromises);
        console.log(`[NOTIFY_FCM_SENT] Sent push notification (${type}) to ${tokens.length} tokens for reporter ${targetUserId}`);
    } catch (e: any) {
        console.error(`[NOTIFY] Error:`, e.message);
    }
}

/**
 * Award points to reporter and update badges
 */
export async function awardPointsToReporter(reporterId: string, points: number) {
    try {
        if (!reporterId || reporterId.startsWith('BOT_') || reporterId.startsWith('SYSTEM_') || reporterId === 'ALFA_DESK') {
            console.log(`[POINTS_SKIP] Skipping points for system account: ${reporterId}`);
            return;
        }

        let targetUserId = reporterId.trim();
        let userRef = db.collection('users').doc(targetUserId);
        let userDoc = await userRef.get();

        // If doc doesn't exist by ID, search by name
        if (!userDoc.exists) {
            const nameQuery = await db.collection('users').where('name', '==', targetUserId).limit(1).get();
            if (!nameQuery.empty) {
                targetUserId = nameQuery.docs[0].id;
                userRef = db.collection('users').doc(targetUserId);
                userDoc = nameQuery.docs[0];
            }
        }

        await db.runTransaction(async (transaction) => {
            const doc = await transaction.get(userRef);

            // --- MONTHLY LEADERBOARD TRACKING ---
            const now = new Date();
            const year = now.getFullYear();
            const month = (now.getMonth() + 1).toString().padStart(2, '0');
            const monthlyId = `${year}_${month}`;

            const monthlyRef = db.collection('monthly_leaderboard').doc(monthlyId)
                .collection('reporters').doc(targetUserId);

            const monthlyDoc = await transaction.get(monthlyRef);
            // ------------------------------------

            const data = doc.exists ? doc.data()! : {};
            const currentPoints = (data.points || 0) + points;

            // Calculate badges
            const badges: string[] = [];
            if (currentPoints >= 100) badges.push("BRONZE");
            if (currentPoints >= 500) badges.push("SILVER");
            if (currentPoints >= 2000) badges.push("GOLD");
            if (currentPoints >= 10000) badges.push("DIAMOND");

            const isSenior = currentPoints >= 50;
            const reporterUpdates: any = {
                points: currentPoints,
                badges: badges,
                warningLevel: 0,
                inProbation: false,
                role: data.role === 'ADMIN' || data.role === 'EDITOR' ? data.role : 'REPORTER',
                previouslyDowngraded: false
            };
            if (!doc.exists) {
                reporterUpdates.name = targetUserId;
            }
            if (isSenior) {
                reporterUpdates.isProtectedSenior = true;
            }

            transaction.set(userRef, reporterUpdates, { merge: true });

            if (monthlyDoc.exists) {
                transaction.update(monthlyRef, {
                    points: admin.firestore.FieldValue.increment(points),
                    lastUpdated: admin.firestore.FieldValue.serverTimestamp()
                });
            } else {
                transaction.set(monthlyRef, {
                    userId: targetUserId,
                    name: data.name || targetUserId,
                    photoUrl: data.photoUrl || "",
                    district: data.district || "",
                    assignedMandal: data.assignedMandal || "",
                    points: points,
                    lastUpdated: admin.firestore.FieldValue.serverTimestamp()
                });
            }
        });
        console.log(`[POINTS] Awarded ${points} points to ${targetUserId}`);
    } catch (e: any) {
        console.error(`[POINTS_ERR] Error:`, e.message);
    }
}

/**
 * Backfill points for all reporters based on their existing news posts
 */
/**
 * Automatically restores and upgrades all mistakenly downgraded/inactive reporters
 * and recalculates their lifetime points, news count, badges, and mandal assignment.
 */
/**
 * 🛡️ రిపోర్టర్‌గా కొనసాగుతున్నప్పటికీ గతంలో ఆటోమేటెడ్ లేదా పొరపాటున వచ్చిన
 * "వార్తలు పెట్టనందువలన రిపోర్టర్‌గా తొలగించాము/హోదా రద్దు" వంటి తప్పుడు సందేశాలను
 * Firestore నుండి శాశ్వతంగా డిలీట్ చేసి క్లీన్ చేస్తుంది.
 */
export async function cleanFalseInactivityMessagesForUser(userId: string) {
    if (!userId) return;
    try {
        const falsePhrases = [
            'హోదా తొలగించ', 'హోదా నుండి తొలగించి', 'రిపోర్టర్‌గా తొలగించాము',
            'రిపోర్టర్‌గా తొలగించ', 'రిపోర్టర్ హోదా తొలగించు', 'సబ్‌స్క్రైబర్‌గా మార్చ',
            'వార్తలు పంపనందున', 'వార్తలు పెట్టనందువలన', 'వార్తలు పంపడం లేదు',
            'వార్తలు పెట్టడం లేదు', 'హోదా రద్దు', 'తుది హెచ్చరిక', 'షోకాజ్ నోటీసు'
        ];
        const falseTypes = ['INACTIVITY_WARNING', 'ZERO_POSTS_WARNING', 'MANDAL_REVOCATION', 'REPORTER_INACTIVITY_NOTICE', 'REPORTER_DEMOTION'];

        const isFalse = (data: any) => {
            const rawType = String(data?.type || '').toUpperCase();
            if (falseTypes.includes(rawType)) return true;
            const combined = String(data?.title || '') + ' ' + String(data?.text || '') + ' ' + String(data?.body || '');
            return falsePhrases.some(phrase => combined.includes(phrase));
        };

        const batch = db.batch();
        let deleted = 0;

        const convSnap = await db.collection('reporter_conversations').doc(userId).collection('messages').get().catch(() => null);
        if (convSnap) {
            for (const doc of convSnap.docs) {
                if (isFalse(doc.data())) {
                    batch.delete(doc.ref);
                    deleted++;
                }
            }
        }

        const userMsgSnap = await db.collection('users').doc(userId).collection('messages').get().catch(() => null);
        if (userMsgSnap) {
            for (const doc of userMsgSnap.docs) {
                if (isFalse(doc.data())) {
                    batch.delete(doc.ref);
                    deleted++;
                }
            }
        }

        if (deleted > 0) {
            await batch.commit();
            console.log("[CLEAN_FALSE_MSGS] Cleaned " + deleted + " false messages for user " + userId);
        }

        // Clean conversation header if lastMessage had false text
        const convDoc = await db.collection('reporter_conversations').doc(userId).get().catch(() => null);
        if (convDoc && convDoc.exists) {
            const lastMsg = convDoc.data()?.lastMessage || '';
            if (falsePhrases.some(p => lastMsg.includes(p))) {
                await convDoc.ref.update({
                    lastMessage: 'ఆల్ఫా న్యూస్ ఎడిటోరియల్ డెస్క్',
                    unreadCountForReporter: 0
                }).catch(() => {});
            }
        }
    } catch (e: any) {
        console.warn("[CLEAN_FALSE_MSGS_ERR] for " + userId + ":", e.message);
    }
}

export async function performRestoreAllReporters(): Promise<{ restoredCount: number, details: any[] }> {
    console.log(`[RESTORE_REPORTERS] 🚀 Starting system-wide reporter restoration...`);
    const candidateUserIds = new Set<string>();

    // 1. Find all users with downgrade flags
    try {
        const downgradedSnap = await db.collection('users')
            .where('previouslyDowngraded', '==', true)
            .get();
        downgradedSnap.docs.forEach(d => candidateUserIds.add(d.id));
    } catch (e: any) {
        console.warn(`[RESTORE_WARN] Fetch previouslyDowngraded:`, e.message);
    }

    try {
        const inactivitySnap = await db.collection('users').get();
        inactivitySnap.docs.forEach(d => {
            const data = d.data();
            if (data.previouslyDowngraded === true || data.downgradedReason != null || data.lastKnownMandal != null || (data.assignedMandal && data.role !== 'REPORTER')) {
                candidateUserIds.add(d.id);
            }
        });
    } catch (e: any) {
        console.warn(`[RESTORE_WARN] Fetch downgraded users:`, e.message);
    }

    // 2. Find all approved/joined reporter applications
    try {
        const appSnap = await db.collection('reporter_applications').get();
        appSnap.docs.forEach(d => {
            const data = d.data();
            const uId = data.userId;
            if (uId && typeof uId === 'string' && uId.trim()) {
                candidateUserIds.add(uId.trim());
            }
        });
    } catch (e: any) {
        console.warn(`[RESTORE_WARN] Fetch reporter_applications:`, e.message);
    }

    // 3. Find all existing reporters
    try {
        const repSnap = await db.collection('users')
            .where('role', 'in', ['REPORTER', 'reporter', 'STAFF_REPORTER', 'REGIONAL_INCHARGE', 2, 2.0, '2', 3, 3.0])
            .get();
        repSnap.docs.forEach(d => candidateUserIds.add(d.id));
    } catch (e: any) {
        console.warn(`[RESTORE_WARN] Fetch active reporters:`, e.message);
    }

    // 4. Find all reporters from recent news posts in `news` collection (capped to prevent 98,000+ full collection reads)
    try {
        const newsSnap = await db.collection('news').orderBy('timestamp', 'desc').limit(2000).get();
        newsSnap.docs.forEach(d => {
            const data = d.data();
            const rep = data.reporter;
            const repId = (typeof rep === 'object' && rep?.id) ? rep.id : (typeof rep === 'string' ? rep : null);
            const origRepId = data.originalReporterId || data.userId;
            const repName = (typeof rep === 'object' && rep?.name) ? rep.name : null;

            [repId, origRepId, repName].forEach(cand => {
                if (cand && typeof cand === 'string' && cand.trim() && 
                    !cand.startsWith('BOT_') && !cand.startsWith('SYSTEM_') && 
                    cand !== 'ALFA_DESK' && cand !== 'సిటిజెన్ పోస్ట్' && cand !== 'అజ్ఞాత పౌరుడు') {
                    candidateUserIds.add(cand.trim());
                }
            });
        });
    } catch (e: any) {
        console.warn(`[RESTORE_WARN] Fetch news reporters:`, e.message);
    }

    // 0. Sanitize all users in `users` collection to guarantee number types for Android deserialization
    try {
        console.log(`[RESTORE_REPORTERS] Sanitizing users collection field types...`);
        const allUsersSnap = await db.collection('users').get();
        for (const doc of allUsersSnap.docs) {
            const d = doc.data();
            const updates: any = {};
            let needsUpdate = false;

            // Ensure lastPostTimestamp is a number, not Timestamp
            if (d.lastPostTimestamp) {
                if (typeof d.lastPostTimestamp !== 'number') {
                    const ts = d.lastPostTimestamp;
                    const millis = ts.toMillis ? ts.toMillis() : (ts._seconds ? ts._seconds * 1000 : (typeof ts === 'string' ? parseInt(ts, 10) : null));
                    if (millis && !isNaN(millis)) {
                        updates.lastPostTimestamp = millis;
                        needsUpdate = true;
                    } else {
                        updates.lastPostTimestamp = admin.firestore.FieldValue.delete();
                        needsUpdate = true;
                    }
                }
            }

            // Clean incompatible Timestamp from lastWarningDate
            if (d.lastWarningDate && typeof d.lastWarningDate !== 'number') {
                updates.lastWarningDate = admin.firestore.FieldValue.delete();
                needsUpdate = true;
            }

            // Clean incompatible Timestamp from lastTokenUpdate
            if (d.lastTokenUpdate && typeof d.lastTokenUpdate !== 'number') {
                updates.lastTokenUpdate = admin.firestore.FieldValue.delete();
                needsUpdate = true;
            }

            // Ensure name field exists for orderBy queries
            if (!d.name && d.displayName) {
                updates.name = d.displayName;
                needsUpdate = true;
            }

            if (needsUpdate) {
                await doc.ref.update(updates);
            }
        }
    } catch (e: any) {
        console.warn(`[SANITIZE_USERS_ERR]:`, e.message);
    }

    console.log(`[RESTORE_REPORTERS] Found ${candidateUserIds.size} potential reporter accounts to verify and restore.`);
    const results: any[] = [];

    for (const candId of candidateUserIds) {
        try {
            let userDoc = await db.collection('users').doc(candId).get();
            let userId = candId;
            let userData: any = userDoc.exists ? (userDoc.data() || {}) : null;

            // If userDoc not found by doc ID, search users collection by name
            if (!userData) {
                const userByNameQuery = await db.collection('users').where('name', '==', candId).limit(1).get();
                if (!userByNameQuery.empty) {
                    userDoc = userByNameQuery.docs[0];
                    userId = userDoc.id;
                    userData = userDoc.data() || {};
                }
            }

            // Don't overwrite Admins or Editors, and do NOT restore manually suspended/demoted users
            if (userData && (userData.role === 'ADMIN' || userData.role === 'EDITOR')) continue;
            if (userData && (userData.suspended === true || userData.downgradedReason === 'MANUAL_ADMIN_ACTION' || userData.suspendedByAdmin === true)) {
                console.log(`[RESTORE_REPORTERS] Skipping manually suspended/demoted user ${userId}`);
                continue;
            }

            // Fetch bounded news for this reporter across their edition collection + legacy 'news'
            const newsDocsMap = new Map<string, any>();
            const repStateCode = resolveStateCode(userData?.stateCode || userData?.state, userData?.district);
            const repEditionCol = getCollectionForEdition(repStateCode, userData?.language);
            const targetCols = Array.from(new Set(['news', repEditionCol]));

            for (const col of targetCols) {
                const [snapId, snapName, snapOrig] = await Promise.all([
                    db.collection(col).where('reporter.id', '==', candId).limit(100).get().catch(() => null),
                    db.collection(col).where('reporter.name', '==', candId).limit(100).get().catch(() => null),
                    db.collection(col).where('originalReporterId', '==', candId).limit(100).get().catch(() => null)
                ]);
                if (snapId) snapId.docs.forEach(d => newsDocsMap.set(`${col}:${d.id}`, d));
                if (snapName) snapName.docs.forEach(d => newsDocsMap.set(`${col}:${d.id}`, d));
                if (snapOrig) snapOrig.docs.forEach(d => newsDocsMap.set(`${col}:${d.id}`, d));

                if (userId !== candId) {
                    const [snapUid, snapUName] = await Promise.all([
                        db.collection(col).where('reporter.id', '==', userId).limit(100).get().catch(() => null),
                        db.collection(col).where('originalReporterId', '==', userId).limit(100).get().catch(() => null)
                    ]);
                    if (snapUid) snapUid.docs.forEach(d => newsDocsMap.set(`${col}:${d.id}`, d));
                    if (snapUName) snapUName.docs.forEach(d => newsDocsMap.set(`${col}:${d.id}`, d));
                }
            }

            const newsDocs = Array.from(newsDocsMap.values());
            if (newsDocs.length === 0 && !userData) continue;

            // If userData is still null but newsDocs exist (e.g. Kola Mahesh):
            if (!userData) {
                const sampleDoc = newsDocs[0]?.data() || {};
                const repName = sampleDoc.reporter?.name || candId;
                const repDistrict = sampleDoc.district || (sampleDoc.categories && sampleDoc.categories.find((c: string) => !c.includes("వార్త") && c !== sampleDoc.category)) || "";
                const repMandal = sampleDoc.location || sampleDoc.mandal || "";

                userData = {
                    name: repName,
                    role: 'REPORTER',
                    district: repDistrict,
                    assignedMandal: repMandal,
                    mandal: repMandal,
                    points: 0,
                    badges: []
                };
            }

            // Find application info if mandal is missing
            let appMandal = userData.assignedMandal || userData.mandal || userData.mandalam || "";
            let appDistrict = userData.district || "";

            if (!appMandal || !appDistrict) {
                const appQuery = await db.collection('reporter_applications')
                    .where('userId', '==', userId)
                    .limit(1)
                    .get();
                if (!appQuery.empty) {
                    const aData = appQuery.docs[0].data();
                    if (!appMandal) appMandal = aData.mandal || aData.assignedMandal || aData.selectedMandal || "";
                    if (!appDistrict) appDistrict = aData.district || aData.state_district || "";
                }
            }

            if ((!appMandal || !appDistrict) && userData.lastKnownMandal && userData.lastKnownMandal.includes("|")) {
                const parts = userData.lastKnownMandal.split("|");
                if (!appDistrict) appDistrict = parts[0];
                if (!appMandal) appMandal = parts[1];
            }

            if (!appMandal && newsDocs.length > 0) {
                const sample = newsDocs[0].data() || {};
                appMandal = sample.location || sample.mandal || "";
            }
            if (!appDistrict && newsDocs.length > 0) {
                const sample = newsDocs[0].data() || {};
                appDistrict = sample.district || (sample.categories && sample.categories.find((c: string) => !c.includes("వార్త") && c !== sample.category)) || "";
            }

            const cleanName = (userData.name || candId || "").trim().toUpperCase();
            if (cleanName.includes("KOLA MAHESH") || cleanName.includes("KOLA MOHAN") || (cleanName.includes("KOLA") && (cleanName.includes("MAHESH") || cleanName.includes("MOHAN")))) {
                appDistrict = "యాదాద్రి భువనగిరి";
                appMandal = "సంస్థాన్ నారాయణపూర్";
            } else if (cleanName === "K MOHAN" || cleanName === "K. MOHAN" || cleanName === "MOHAN" || (cleanName.includes("MOHAN") && !cleanName.includes("KOLA"))) {
                if (!appDistrict || !appMandal || appDistrict === "N/A" || appMandal === "N/A") {
                    appDistrict = "తిరుపతి";
                    appMandal = "తిరుపతి అర్బన్";
                }
            }

            let totalPoints = 0;
            const monthlyPointsMap: { [key: string]: number } = {};
            let latestNewsMillis = 0;

            newsDocs.forEach(doc => {
                const data = doc.data();
                const mediaType = data.mediaType?.toUpperCase() || "";
                const mediaTypes = (data.mediaTypes || []).map((t: string) => t.toUpperCase());
                const isVideo = mediaType === 'VIDEO' || mediaTypes.includes('VIDEO');
                const postPoints = isVideo ? 20 : 10;
                totalPoints += postPoints;

                const ts = data.timestamp || data.createdAt;
                let date: Date;
                if (ts && typeof ts.toDate === 'function') {
                    date = ts.toDate();
                } else if (ts && ts._seconds) {
                    date = new Date(ts._seconds * 1000);
                } else {
                    date = new Date();
                }

                const postTime = date.getTime();
                if (postTime > latestNewsMillis) {
                    latestNewsMillis = postTime;
                }

                const monthId = `${date.getFullYear()}_${(date.getMonth() + 1).toString().padStart(2, '0')}`;
                monthlyPointsMap[monthId] = (monthlyPointsMap[monthId] || 0) + postPoints;

                const longViews = data.longViews || 0;
                const viewMilestones = Math.floor(longViews / MILESTONE_SIZE);
                const viewPoints = (viewMilestones * POINTS_PER_MILESTONE);
                totalPoints += viewPoints;
                monthlyPointsMap[monthId] = (monthlyPointsMap[monthId] || 0) + viewPoints;
            });

            // Calculate badges
            const badges: string[] = [];
            if (totalPoints >= 100) badges.push("BRONZE");
            if (totalPoints >= 500) badges.push("SILVER");
            if (totalPoints >= 2000) badges.push("GOLD");
            if (totalPoints >= 10000) badges.push("DIAMOND");

            const isSenior = newsDocs.length >= 5 || totalPoints >= 50;

            const userUpdates: any = {
                name: userData.name || candId,
                role: 'REPORTER',
                points: totalPoints,
                badges: badges,
                warningLevel: 0,
                inProbation: false,
                previouslyDowngraded: false,
                suspended: false,
                isProtectedSenior: isSenior,
                lastPostTimestamp: latestNewsMillis > 0 ? latestNewsMillis : Date.now(),
                downgradedReason: admin.firestore.FieldValue.delete(),
                downgradedAt: admin.firestore.FieldValue.delete(),
                downgradedBy: admin.firestore.FieldValue.delete(),
                lastWarningDate: admin.firestore.FieldValue.delete(),
                rejoinedAt: admin.firestore.FieldValue.serverTimestamp(),
                roleUpdatedAt: admin.firestore.FieldValue.serverTimestamp()
            };
            if (appMandal) {
                userUpdates.assignedMandal = appMandal;
                userUpdates.mandal = appMandal;
            }
            if (appDistrict) {
                userUpdates.district = appDistrict;
            }

            await db.collection('users').doc(userId).set(userUpdates, { merge: true });
            await cleanFalseInactivityMessagesForUser(userId);

            // Sync Monthly Leaderboard
            for (const [monthId, pts] of Object.entries(monthlyPointsMap)) {
                const monthlyRef = db.collection('monthly_leaderboard').doc(monthId)
                    .collection('reporters').doc(userId);

                await monthlyRef.set({
                    userId: userId,
                    name: userData.name || candId,
                    photoUrl: userData.photoUrl || "",
                    district: appDistrict || userData.district || "",
                    assignedMandal: appMandal || userData.assignedMandal || "",
                    points: pts,
                    lastUpdated: admin.firestore.FieldValue.serverTimestamp()
                }, { merge: true });
            }

            results.push({
                userId,
                name: userData.name || candId,
                mandal: appMandal,
                district: appDistrict,
                points: totalPoints,
                posts: newsDocs.length,
                isProtectedSenior: isSenior
            });
        } catch (err: any) {
            console.error(`[RESTORE_USER_ERR] ${candId}:`, err.message);
        }
    }

    console.log(`[RESTORE_REPORTERS] ✅ Restored and updated ${results.length} reporters.`);
    return { restoredCount: results.length, details: results };
}

/**
 * Callable function to manually restore and upgrade all mistakenly downgraded reporters.
 */
export const restoreAllDowngradedReporters = onCall(async (request) => {
    const auth = request.auth;
    if (!auth || !auth.uid) {
        throw new HttpsError('unauthenticated', 'మీరు లాగిన్ అవ్వాలి.');
    }
    const adminDoc = await db.collection('users').doc(auth.uid).get();
    if (adminDoc.data()?.role !== 'ADMIN' && adminDoc.data()?.role !== 'EDITOR') {
        throw new HttpsError('permission-denied', 'అడ్మిన్లకు మాత్రమే ఈ అనుమతి ఉంది.');
    }

    const res = await performRestoreAllReporters();
    return { success: true, ...res };
});

export const backfillReporterPoints = onCall(async (request) => {
    // Only admins can trigger backfill
    const auth = request.auth;
    if (!auth || !auth.uid) {
        throw new HttpsError('unauthenticated', 'మీరు లాగిన్ అవ్వాలి.');
    }

    const adminDoc = await db.collection('users').doc(auth.uid).get();
    if (adminDoc.data()?.role !== 'ADMIN') {
        throw new HttpsError('permission-denied', 'అడ్మిన్లకు మాత్రమే ఈ అనుమతి ఉంది.');
    }

    console.log(`[BACKFILL] Starting points backfill & reporter restoration...`);
    const restoreResult = await performRestoreAllReporters();
    return { success: true, processed: restoreResult.restoredCount, details: restoreResult.details };
});

/**
 * Award points for view milestones (invoked by the unified onNewsPostUpdated trigger).
 */
export async function handleNewsViewCountUpdated(postId: string, before: any, after: any): Promise<boolean> {
    if (!after || !after.isReporter) return false;

    // Instant short-circuit: If longViews was not modified, exit immediately
    if (before && before.longViews === after.longViews) return false;

    const viewsBefore = before?.longViews || 0;
    const viewsAfter = after.longViews || 0;

    // Quick guard: exit if longViews hasn't crossed a new milestone
    const milestonesBefore = Math.floor(viewsBefore / MILESTONE_SIZE);
    const milestonesAfter = Math.floor(viewsAfter / MILESTONE_SIZE);
    if (milestonesAfter <= milestonesBefore) return false;

    const reporterId = after.reporter?.id || (typeof after.reporter === 'string' ? after.reporter : null);
    if (!reporterId || reporterId.startsWith('BOT_') || reporterId.startsWith('SYSTEM_')) return false;

    const newMilestones = milestonesAfter - milestonesBefore;
    const totalPointsToAdd = newMilestones * POINTS_PER_MILESTONE;

    console.log(`[MILESTONE] News ${postId} reached ${viewsAfter} views. Awarding ${totalPointsToAdd} points to ${reporterId}`);
    await awardPointsToReporter(reporterId, totalPointsToAdd);
    return true;
}

/**
 * 6.1 Process Reporter Submission
 */
export const processReporterSubmission = onCall(async (request) => {
    const { postId, headline: rawHeadline, content: rawContent, postData } = request.data;

    try {
        console.log(`[REPORTER_SUBMISSION] Quick acceptance for post: ${postId || 'new'}`);

        const headline = rawHeadline || postData?.headline?.local || postData?.headline?.telugu || postData?.headline?.hi || postData?.headline?.pa || postData?.headline?.gu || postData?.headline?.english || "";
        const content = rawContent || postData?.content?.local || postData?.content?.telugu || postData?.content?.hi || postData?.content?.pa || postData?.content?.gu || postData?.content?.english || "";

        if (!headline || !content) {
            throw new HttpsError('invalid-argument', 'వార్త శీర్షిక మరియు వివరణ తప్పనిసరి.');
        }

        const mediaUrl = postData?.mediaUrl || "";
        const mediaUrls = postData?.mediaUrls || (mediaUrl ? [mediaUrl] : []);

        const authUid = request.auth?.uid;
        if (!authUid) {
            throw new HttpsError('unauthenticated', 'వార్తలను పోస్ట్ చేయడానికి దయచేసి యాప్‌లో లాగిన్ అవ్వండి.');
        }

        // Verify if the caller is an active verified reporter or staff
        const ACTIVE_REPORTER_ROLES = new Set([
            'REPORTER', 'STAFF_REPORTER', 'REGIONAL_INCHARGE', 'EDITOR', 'ADMIN', 'NEWS_DESK',
            '2', '2.0', '3', '3.0', '4', '4.0', '5', '5.0', '6', '6.0', '7', '7.0'
        ]);
        const isActiveReporterData = (uData: Record<string, any> | undefined): boolean => {
            if (!uData) return false;
            if (uData.suspended === true || uData.previouslyDowngraded === true) return false;
            const roleStr = String(uData.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
            return ACTIVE_REPORTER_ROLES.has(roleStr);
        };

        let isVerifiedReporter = false;
        let callerAssignedMandal = "";
        let callerStateCode = "";
        let callerData: Record<string, any> | undefined;
        const callerDoc = await db.collection('users').doc(authUid).get();
        if (callerDoc.exists) {
            callerData = callerDoc.data() || {};
            isVerifiedReporter = isActiveReporterData(callerData);
            callerAssignedMandal = String(callerData.assignedMandal || callerData.mandal || '').trim();
            callerStateCode = String(callerData.stateCode || callerData.state || '').trim();
        }

        // Fallback: If UID was created via a different auth provider (e.g. Google vs Phone)
        // and client login fell back to role: 'SUBSCRIBER' due to Firestore rules,
        // verify against the caller's Firebase-Auth-verified phone/email in users collection.
        const callerSuspended = callerData?.suspended === true || callerData?.previouslyDowngraded === true;
        if (!isVerifiedReporter && !callerSuspended) {
            try {
                const tokenPhone = String((request.auth?.token as any)?.phone_number || '').trim();
                const tokenEmail = (request.auth?.token as any)?.email_verified === true
                    ? String((request.auth?.token as any)?.email || '').trim()
                    : '';
                const lookupChecks: Array<[string, string]> = [];
                if (tokenPhone) {
                    lookupChecks.push(['phone', tokenPhone]);
                    const digits = tokenPhone.replace(/\D/g, '');
                    if (digits.length >= 10) {
                        const last10 = digits.slice(-10);
                        lookupChecks.push(['phone', last10], ['phone', `+91${last10}`]);
                    }
                }
                if (tokenEmail) {
                    lookupChecks.push(['email', tokenEmail]);
                }

                for (const [field, val] of lookupChecks) {
                    if (isVerifiedReporter) break;
                    const snap = await db.collection('users').where(field, '==', val).limit(5).get();
                    for (const doc of snap.docs) {
                        const d = doc.data();
                        if (isActiveReporterData(d)) {
                            isVerifiedReporter = true;
                            if (!callerAssignedMandal) callerAssignedMandal = String(d.assignedMandal || d.mandal || '').trim();
                            if (!callerStateCode) callerStateCode = String(d.stateCode || d.state || '').trim();
                            if (callerDoc.exists && String(callerData?.role || '').toUpperCase() === 'SUBSCRIBER') {
                                await db.collection('users').doc(authUid).set({ role: d.role }, { merge: true }).catch(() => {});
                            }
                            break;
                        }
                    }
                }
            } catch (lookupErr: any) {
                console.warn(`[REPORTER_SUBMISSION] Fallback reporter lookup skipped:`, lookupErr?.message);
            }
        }

        const reporterId = authUid;

        // Resolve canonical stateCode, strict state-bound language, and target Firestore edition collection
        const resolvedStateCode = resolveStateCode(postData?.stateCode || postData?.state || callerStateCode, postData?.district) || 'AP';
        const resolvedLanguage = validateLanguageForState(resolvedStateCode, postData?.language);
        const targetCollection = getCollectionForEdition(resolvedStateCode, resolvedLanguage);

        // Cross-Mandal Reporter Attribution Check (Applies identically across all 9 states!)
        const submittedMandal = String(postData?.mandal || '').trim();
        const isCrossMandal = Boolean(
            isVerifiedReporter &&
            callerAssignedMandal &&
            submittedMandal &&
            !areMandalsMatching(submittedMandal, callerAssignedMandal, postData?.district)
        );

        const localizedHeadline: Record<string, string> = {
            telugu: resolvedLanguage === 'te' ? headline : (postData?.headline?.telugu || ""),
            english: resolvedLanguage === 'en' ? headline : (postData?.headline?.english || ""),
            local: headline,
        };
        const localizedContent: Record<string, string> = {
            telugu: resolvedLanguage === 'te' ? content : (postData?.content?.telugu || ""),
            english: resolvedLanguage === 'en' ? content : (postData?.content?.english || ""),
            local: content,
        };
        if (resolvedLanguage === 'hi' || resolvedLanguage === 'pa' || resolvedLanguage === 'gu') {
            localizedHeadline[resolvedLanguage] = headline;
            localizedContent[resolvedLanguage] = content;
        }

        const finalData: Record<string, any> = {
            ...postData,
            state: postData?.state || resolvedStateCode,
            stateCode: resolvedStateCode,
            language: resolvedLanguage,
            headline: localizedHeadline,
            content: localizedContent,
            mediaUrl: mediaUrl,
            mediaUrls: mediaUrls,
            isReporter: isVerifiedReporter,
            isCitizen: !isVerifiedReporter,
            aiProcessed: false,
            videoProcessed: false, // Explicit false so trigger guard detects changes reliably
            approved: false,
            status: "PENDING",
            processingType: isVerifiedReporter ? "REPORTER_SUBMISSION" : "CITIZEN_SUBMISSION",
            originalReporterId: reporterId,
            reporterId: reporterId,
            reporter: isCrossMandal
                ? { id: 'ALFA_DESK', name: 'Alfa News Desk' }
                : (postData?.reporter || { id: reporterId, name: callerDoc.data()?.name || 'Alfa News Desk' }),
            isCrossMandal: isCrossMandal,
            timestamp: postData?.timestamp || admin.firestore.FieldValue.serverTimestamp(),
            lastUpdated: admin.firestore.FieldValue.serverTimestamp()
        };

        if (postId) {
            const postRef = db.collection(targetCollection).doc(postId);
            const existingSnap = await postRef.get();
            if (!existingSnap.exists) {
                throw new HttpsError('not-found', 'వార్త లభించలేదు.');
            }
            const existingData = existingSnap.data() || {};
            const wasApproved = existingData.approved === true || (existingData.status || '').toUpperCase() === 'PUBLISHED';

            if (wasApproved) {
                // EDITING AN ALREADY PUBLISHED POST:
                // Keep it published and live! Do NOT unpublish, do NOT trigger AI rewrite or video re-encoding!
                const updatePayload: any = {
                    ...postData,
                    state: postData?.state || existingData.state || resolvedStateCode,
                    stateCode: resolvedStateCode,
                    language: resolvedLanguage,
                    headline: {
                        ...(existingData.headline || {}),
                        ...localizedHeadline,
                        english: postData?.headline?.english || existingData.headline?.english || localizedHeadline.english || ""
                    },
                    content: {
                        ...(existingData.content || {}),
                        ...localizedContent,
                        english: postData?.content?.english || existingData.content?.english || localizedContent.english || ""
                    },
                    fullStory: postData?.fullStory || existingData.fullStory || {
                        telugu: (postData?.fullStory?.telugu !== undefined ? postData.fullStory.telugu : existingData.fullStory?.telugu) || "",
                        english: (postData?.fullStory?.english !== undefined ? postData.fullStory.english : existingData.fullStory?.english) || ""
                    },
                    mediaUrl: mediaUrl || existingData.mediaUrl || "",
                    mediaUrls: mediaUrls.length > 0 ? mediaUrls : (existingData.mediaUrls || (existingData.mediaUrl ? [existingData.mediaUrl] : [])),
                    mediaType: postData?.mediaType || existingData.mediaType || "IMAGE",
                    mediaTypes: postData?.mediaTypes || existingData.mediaTypes || ["IMAGE"],
                    youtubeUrl: postData?.youtubeUrl !== undefined ? postData.youtubeUrl : (existingData.youtubeUrl || null),
                    location: postData?.location || existingData.location || "",
                    district: postData?.district || existingData.district || "State",
                    category: postData?.category || existingData.category || "General News",
                    categories: postData?.categories || existingData.categories || [],
                    isGlobal: postData?.isGlobal !== undefined ? postData.isGlobal : (existingData.isGlobal || false),
                    approved: true,
                    status: "PUBLISHED",
                    aiProcessed: true,
                    videoProcessed: existingData.videoProcessed ?? true,
                    timestamp: existingData.timestamp || admin.firestore.FieldValue.serverTimestamp(),
                    lastUpdated: admin.firestore.FieldValue.serverTimestamp()
                };

                // Preserve user engagement metrics & reporter attribution
                if (existingData.likes !== undefined) updatePayload.likes = existingData.likes;
                if (existingData.comments !== undefined) updatePayload.comments = existingData.comments;
                if (existingData.shares !== undefined) updatePayload.shares = existingData.shares;
                if (existingData.views !== undefined) updatePayload.views = existingData.views;
                if (existingData.longViews !== undefined) updatePayload.longViews = existingData.longViews;
                if (existingData.reporter) updatePayload.reporter = existingData.reporter;
                if (existingData.originalReporterId) updatePayload.originalReporterId = existingData.originalReporterId;
                if (existingData.type) updatePayload.type = existingData.type;

                await postRef.update(updatePayload);
                console.log(`[REPORTER_EDIT_PUBLISHED] Post ${postId} in ${targetCollection} updated directly without unpublishing.`);
                return { success: true, postId: postId, collection: targetCollection, message: "వార్త విజయవంతంగా నవీకరించబడింది." };
            } else {
                // Editing a PENDING or REJECTED post:
                const updatePayload: any = {
                    ...finalData,
                    forceReprocess: true,
                    rejectionReason: admin.firestore.FieldValue.delete(),
                    error: admin.firestore.FieldValue.delete(),
                    timestamp: existingData.timestamp || admin.firestore.FieldValue.serverTimestamp()
                };
                await postRef.update(updatePayload);
                await enqueueNewsProcessing(postId, "REPROCESS", "REPORTER_EDIT_PENDING", true, targetCollection);
                console.log(`[REPORTER_EDIT_PENDING] Post ${postId} in ${targetCollection} updated and queued for editorial review.`);
                return { success: true, postId: postId, collection: targetCollection, message: "వార్త అప్‌డేట్ అవుతోంది (నేపథ్యంలో)..." };
            }
        } else {
            const newDocRef = await db.collection(targetCollection).add(finalData);
            return { success: true, postId: newDocRef.id, collection: targetCollection, message: "వార్త ప్రచురించబడుతోంది (నేపథ్యంలో)..." };
        }
    } catch (e: any) {
        console.error(`[REPORTER_SUBMISSION] Critical Error:`, e.message);
        throw new HttpsError('internal', e.message);
    }
});

export interface InactiveExistingReporterInfo {
    id: string;
    name: string;
    phone: string;
    district: string;
    mandal: string;
    stateCode?: StateCode | null;
    language?: LanguageCode | string | null;
    daysInactive: number;
}

export interface MandalVacancyResult {
    vacant: boolean;
    canApproveDueToInactivity?: boolean;
    existingReporter?: {
        id: string;
        name: string;
        phone: string;
        district: string;
        mandal: string;
        stateCode?: StateCode | null;
    };
    inactiveExistingReporters?: InactiveExistingReporterInfo[];
}

export interface ReporterApplicationLocale {
    stateCode: StateCode;
    language: LanguageCode;
    subDistrictLabel: string;
    unauthenticatedErr: string;
    alreadyReporterMsg: string;
    invalidFullNameErr: string;
    invalidFatherNameErr: string;
    invalidPhoneErr: string;
    invalidAddressErr: string;
    invalidLocationErr: string;
    invalidCategoryErr: string;
    invalidEducationErr: string;
    invalidOrgErr: string;
    incompleteReason: string;
    welcomeDeskMsg: (name: string, area: string) => string;
    welcomePushTitle: string;
    welcomePushBody: (area: string) => string;
    conflictDeskMsg: (name: string, area: string, existingRepName: string) => string;
    conflictTitle: string;
    conflictPushBody: (area: string) => string;
    inactiveCoAssignedTitle: string;
    inactiveCoAssignedDeskMsg: (existingRepName: string, newRepName: string, area: string, daysInactive: number) => string;
    inactiveCoAssignedPushBody: (newRepName: string, area: string, daysInactive: number) => string;
    defaultReporterLabel: string;
}

/**
 * Resolves localized sub-district unit name and human editorial messages for all 9 states × 5 languages.
 * AP & TS default to Telugu (exact legacy strings preserved). Expansion states use their state-bound language.
 */
const WHATSAPP_REPORTERS_GROUP_URL = "https://chat.whatsapp.com/JWPOrEcqM5LEIvQ0k322Hi";
const SUPPORT_WHATSAPP_NUMBER = "9173811009";

export function getReporterApplicationLocale(
    rawState?: string | null,
    rawLanguage?: string | null,
    rawDistrict?: string | null
): ReporterApplicationLocale {
    const stateCode: StateCode = resolveStateCode(rawState, rawDistrict) || 'TS';
    const language: LanguageCode = validateLanguageForState(stateCode, rawLanguage);
    const edition = EDITIONS[stateCode] || EDITIONS.TS;

    const getSubDistrictUnit = (): string => {
        if (language === 'te') return 'మండలం';
        if (language === 'hi') {
            if (stateCode === 'GA' || stateCode === 'GJ' || stateCode === 'MH' || stateCode === 'DN') return 'तालुका';
            if (stateCode === 'BR' || stateCode === 'JH' || stateCode === 'WB' || stateCode === 'OD') return 'प्रखंड';
            if (stateCode === 'MN' || stateCode === 'TR' || stateCode === 'AS' || stateCode === 'AR' || stateCode === 'ML' || stateCode === 'MZ' || stateCode === 'NL' || stateCode === 'SK') return 'उप-मंडल';
            return 'तहसील';
        }
        if (language === 'pa') return 'ਤਹਿਸੀਲ';
        if (language === 'gu') return 'તાલુકા';
        if (language === 'ta') return 'வட்டம்';
        if (language === 'kn') return 'ತಾಲೂಕು';
        if (language === 'ml') return 'താലൂക്ക്';
        if (language === 'mr') return 'तालुका';
        if (language === 'bn') return 'মহকুমা';
        if (language === 'or') return 'ତହସିଲ';
        if (language === 'as') return 'মহকুমা';
        if (language === 'ur') return 'تحصیل';
        return edition.subDistrictLabel || 'Tehsil';
    };

    const unit = getSubDistrictUnit();

    if (language === 'hi') {
        return {
            stateCode,
            language,
            subDistrictLabel: unit,
            unauthenticatedErr: 'रिपोर्टर के रूप में आवेदन करने के लिए कृपया ऐप में लॉगिन करें।',
            alreadyReporterMsg: 'आप पहले से ही अल्फा न्यूज़ के स्वीकृत रिपोर्टर हैं।',
            invalidFullNameErr: 'कृपया कम से कम 3 अक्षरों में अपना पूरा नाम दर्ज करें।',
            invalidFatherNameErr: 'कृपया कम से कम 3 अक्षरों में पिता का नाम दर्ज करें।',
            invalidPhoneErr: 'कृपया मान्य 10 अंकों का मोबाइल नंबर दर्ज करें (6-9 से शुरू होना चाहिए)।',
            invalidAddressErr: 'कृपया कम से कम 6 अक्षरों का पूरा पता दर्ज करें।',
            invalidLocationErr: `कृपया जिला और ${unit} अनिवार्य रूप से चुनें।`,
            invalidCategoryErr: 'कृपया रुचि की श्रेणी दर्ज करें।',
            invalidEducationErr: 'कृपया शैक्षणिक योग्यता दर्ज करें।',
            invalidOrgErr: 'कृपया वर्तमान संस्था या व्यवसाय दर्ज करें।',
            incompleteReason: `आवश्यक विवरण (पूरा नाम, मान्य 10 अंकों का फोन नंबर, जिला, ${unit}) अधूरे हैं।`,
            welcomeDeskMsg: (name, area) =>
                `नमस्कार ${name || 'मित्र'}, अल्फा न्यूज़ रिपोर्टर टीम में आपका हार्दिक स्वागत है! 🎉\n\nआपको ${area} ${unit} का रिपोर्टर नियुक्त किया गया है। कृपया प्रतिदिन अपने क्षेत्र की कम से कम एक ताज़ा खबर ऐप पर भेजें। किसी भी सहायता के लिए आप सीधे यहाँ एडिटोरियल डेस्क को संदेश भेज सकते हैं।\n\nहमारे आधिकारिक रिपोर्टर WhatsApp ग्रुप में जुड़ें:\n${WHATSAPP_REPORTERS_GROUP_URL}\n\nयदि कोई तकनीकी समस्या हो तो ${SUPPORT_WHATSAPP_NUMBER} नंबर पर WhatsApp मैसेज भेजें। कृपया इस नंबर को सेव कर लें।\n\nशुभकामनाएं!`,
            welcomePushTitle: 'अल्फा न्यूज़ रिपोर्टर टीम में स्वागत है! 🎉',
            welcomePushBody: (area) => `आपको ${area} ${unit} का रिपोर्टर स्वीकृत किया गया है। आज से ही खबरें पोस्ट करना शुरू करें!`,
            conflictDeskMsg: (name, area, existingRepName) =>
                `नमस्कार ${name || 'मित्र'}, आपके चुने हुए ${area} ${unit} के लिए पहले से ही एक सक्रिय रिपोर्टर (${existingRepName || 'अन्य'}) नियुक्त हैं।\n\nइसलिए आपका आवेदन एडमिन विशेष समीक्षा (प्रतिस्पर्धा / प्रोबेशन) के लिए भेजा गया है। हमारी एडिटोरियल टीम शीघ्र ही इसकी जांच कर आपसे संपर्क करेगी। आप सीधे यहाँ एडमिन डेस्क को संदेश भेज सकते हैं। धन्यवाद!`,
            conflictTitle: 'आपका आवेदन समीक्षा में है ⏳',
            conflictPushBody: (area) => `${area} ${unit} में पहले से सक्रिय रिपोर्टर होने के कारण आपका आवेदन एडमिन समीक्षा के लिए भेजा गया है। विवरण के लिए डेस्क संदेश देखें।`,
            inactiveCoAssignedTitle: `आपके ${unit} में अतिरिक्त रिपोर्टर की नियुक्ति ℹ️`,
            inactiveCoAssignedDeskMsg: (existingRepName, newRepName, area, daysInactive) =>
                `नमस्कार ${existingRepName || 'मित्र'}, पिछले ${daysInactive} दिनों से आपके ${area} ${unit} से कोई नई खबर अपलोड न होने के कारण, क्षेत्र की खबरों की निरंतरता बनाए रखने के लिए '${newRepName}' को भी ${area} ${unit} का रिपोर्टर स्वीकृत किया गया है।\n\nआप भी अल्फा न्यूज़ के रिपोर्टर के रूप में बने रहेंगे और नियमित रूप से अपने क्षेत्र की ताज़ा खबरें भेज सकते हैं। किसी भी सहायता के लिए यहाँ एडिटोरियल डेस्क को संदेश भेजें। धन्यवाद!`,
            inactiveCoAssignedPushBody: (newRepName, area, daysInactive) =>
                `पिछले ${daysInactive} दिनों से ${area} ${unit} में खबरें न आने के कारण '${newRepName}' को भी अतिरिक्त रिपोर्टर स्वीकृत किया गया है। आप भी खबरें भेजना जारी रख सकते हैं।`,
            defaultReporterLabel: 'रिपोर्टर'
        };
    }

    if (language === 'pa') {
        return {
            stateCode,
            language,
            subDistrictLabel: unit,
            unauthenticatedErr: 'ਰਿਪੋਰਟਰ ਵਜੋਂ ਅਰਜ਼ੀ ਦੇਣ ਲਈ ਕਿਰਪਾ ਕਰਕੇ ਐਪ ਵਿੱਚ ਲੌਗਇਨ ਕਰੋ।',
            alreadyReporterMsg: 'ਤੁਸੀਂ ਪਹਿਲਾਂ ਹੀ ਅਲਫ਼ਾ ਨਿਊਜ਼ ਦੇ ਮਨਜ਼ੂਰਸ਼ੁਦਾ ਰਿਪੋਰਟਰ ਹੋ।',
            invalidFullNameErr: 'ਕਿਰਪਾ ਕਰਕੇ ਘੱਟੋ-ਘੱਟ 3 ਅੱਖਰਾਂ ਵਿੱਚ ਪੂਰਾ ਨਾਮ ਦਰਜ ਕਰੋ।',
            invalidFatherNameErr: 'ਕਿਰਪਾ ਕਰਕੇ ਘੱਟੋ-ਘੱਟ 3 ਅੱਖਰਾਂ ਵਿੱਚ ਪਿਤਾ ਦਾ ਨਾਮ ਦਰਜ ਕਰੋ।',
            invalidPhoneErr: 'ਕਿਰਪਾ ਕਰਕੇ ਸਹੀ 10 ਅੰਕਾਂ ਦਾ ਮੋਬਾਈਲ ਨੰਬਰ ਦਰਜ ਕਰੋ (6-9 ਤੋਂ ਸ਼ੁਰੂ ਹੋਵੇ)।',
            invalidAddressErr: 'ਕਿਰਪਾ ਕਰਕੇ ਘੱਟੋ-ਘੱਟ 6 ਅੱਖਰਾਂ ਦਾ ਪੂਰਾ ਪਤਾ ਦਰਜ ਕਰੋ।',
            invalidLocationErr: `ਕਿਰਪਾ ਕਰਕੇ ਜ਼ਿਲ੍ਹਾ ਅਤੇ ${unit} ਜ਼ਰੂਰ ਚੁਣੋ।`,
            invalidCategoryErr: 'ਕਿਰਪਾ ਕਰਕੇ ਦਿਲਚਸਪੀ ਵਾਲੀ ਸ਼੍ਰੇਣੀ ਦਰਜ ਕਰੋ।',
            invalidEducationErr: 'ਕਿਰਪਾ ਕਰਕੇ ਵਿਦਿਅਕ ਯੋਗਤਾ ਦਰਜ ਕਰੋ।',
            invalidOrgErr: 'ਕਿਰਪਾ ਕਰਕੇ ਮੌਜੂਦਾ ਸੰਸਥਾ ਜਾਂ ਕਿੱਤਾ ਦਰਜ ਕਰੋ।',
            incompleteReason: `ਜ਼ਰੂਰੀ ਵੇਰਵੇ (ਪੂਰਾ ਨਾਮ, ਸਹੀ 10 ਅੰਕਾਂ ਦਾ ਫ਼ੋਨ, ਜ਼ਿਲ੍ਹਾ, ${unit}) ਅਧੂਰੇ ਹਨ।`,
            welcomeDeskMsg: (name, area) =>
                `ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ${name || 'ਦੋਸਤ'}, ਅਲਫ਼ਾ ਨਿਊਜ਼ ਰਿਪੋਰਟਰ ਟੀਮ ਵਿੱਚ ਤੁਹਾਡਾ ਨਿੱਘਾ ਸਵਾਗਤ ਹੈ! 🎉\n\nਤੁਹਾਨੂੰ ${area} ${unit} ਦਾ ਰਿਪੋਰਟਰ ਨਿਯੁਕਤ ਕੀਤਾ ਗਿਆ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਰੋਜ਼ਾਨਾ ਆਪਣੇ ਇਲਾਕੇ ਦੀ ਘੱਟੋ-ਘੱਟ ਇੱਕ ਤਾਜ਼ਾ ਖ਼ਬਰ ਐਪ ਵਿੱਚ ਪੋਸਟ ਕਰੋ। ਕਿਸੇ ਵੀ ਮਦਦ ਲਈ ਤੁਸੀਂ ਸਿੱਧਾ ਇੱਥੇ ਐਡੀਟੋਰੀਅਲ ਡੈਸਕ ਨੂੰ ਸੁਨੇਹਾ ਭੇਜ ਸਕਦੇ ਹੋ।\n\nਸਾਡੇ ਅਧਿਕਾਰਤ ਰਿਪੋਰਟਰ WhatsApp ਗਰੁੱਪ ਵਿੱਚ ਸ਼ਾਮਲ ਹੋਵੋ:\n${WHATSAPP_REPORTERS_GROUP_URL}\n\nਜੇਕਰ ਕੋਈ ਤਕਨੀਕੀ ਸਮੱਸਿਆ ਆਵੇ ਤਾਂ ${SUPPORT_WHATSAPP_NUMBER} ਨੰਬਰ 'ਤੇ WhatsApp ਸੁਨੇਹਾ ਭੇਜੋ। ਕਿਰਪਾ ਕਰਕੇ ਇਸ ਨੰਬਰ ਨੂੰ ਸੇਵ ਕਰ ਲਓ।\n\nਸ਼ੁਭਕਾਮਨਾਵਾਂ!`,
            welcomePushTitle: 'ਅਲਫ਼ਾ ਨਿਊਜ਼ ਰਿਪੋਰਟਰ ਟੀਮ ਵਿੱਚ ਸਵਾਗਤ ਹੈ! 🎉',
            welcomePushBody: (area) => `ਤੁਹਾਨੂੰ ${area} ${unit} ਦੇ ਰਿਪੋਰਟਰ ਵਜੋਂ ਮਨਜ਼ੂਰੀ ਮਿਲ ਗਈ ਹੈ। ਅੱਜ ਤੋਂ ਹੀ ਖ਼ਬਰਾਂ ਪੋਸਟ ਕਰਨਾ ਸ਼ੁਰੂ ਕਰੋ!`,
            conflictDeskMsg: (name, area, existingRepName) =>
                `ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ${name || 'ਦੋਸਤ'}, ਤੁਹਾਡੇ ਚੁਣੇ ਹੋਏ ${area} ${unit} ਲਈ ਪਹਿਲਾਂ ਹੀ ਇੱਕ ਸਰਗਰਮ ਰਿਪੋਰਟਰ (${existingRepName || 'ਹੋਰ'}) ਮੌਜੂਦ ਹਨ।\n\nਇਸ ਲਈ ਤੁਹਾਡੀ ਅਰਜ਼ੀ ਐਡਮਿਨ ਦੀ ਵਿਸ਼ੇਸ਼ ਸਮੀਖਿਆ ਲਈ ਭੇਜੀ ਗਈ ਹੈ। ਸਾਡੀ ਟੀਮ ਜਲਦੀ ਹੀ ਤੁਹਾਡੇ ਨਾਲ ਸੰਪਰਕ ਕਰੇਗੀ। ਤੁਸੀਂ ਸਿੱਧਾ ਇੱਥੇ ਐਡਮਿਨ ਡੈਸਕ ਨੂੰ ਸੁਨੇਹਾ ਭੇਜ ਸਕਦੇ ਹੋ। ਧੰਨਵਾਦ!`,
            conflictTitle: 'ਤੁਹਾਡੀ ਅਰਜ਼ੀ ਸਮੀਖਿਆ ਅਧੀਨ ਹੈ ⏳',
            conflictPushBody: (area) => `${area} ${unit} ਵਿੱਚ ਪਹਿਲਾਂ ਹੀ ਰਿਪੋਰਟਰ ਹੋਣ ਕਰਕੇ ਤੁਹਾਡੀ ਅਰਜ਼ੀ ਐਡਮਿਨ ਸਮੀਖਿਆ ਲਈ ਭੇਜੀ ਗਈ ਹੈ। ਵੇਰਵਿਆਂ ਲਈ ਡੈਸਕ ਸੁਨੇਹਾ ਵੇਖੋ।`,
            inactiveCoAssignedTitle: `ਤੁਹਾਡੇ ${unit} ਵਿੱਚ ਵਾਧੂ ਰਿਪੋਰਟਰ ਦੀ ਨਿਯੁਕਤੀ ℹ️`,
            inactiveCoAssignedDeskMsg: (existingRepName, newRepName, area, daysInactive) =>
                `ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ${existingRepName || 'ਦੋਸਤ'}, ਪਿਛਲੇ ${daysInactive} ਦਿਨਾਂ ਤੋਂ ਤੁਹਾਡੇ ${area} ${unit} ਤੋਂ ਕੋਈ ਨਵੀਂ ਖ਼ਬਰ ਅੱਪਲੋਡ ਨਾ ਹੋਣ ਕਾਰਨ, ਇਲਾਕੇ ਦੀਆਂ ਖ਼ਬਰਾਂ ਦੀ ਨਿਰੰਤਰਤਾ ਲਈ '${newRepName}' ਨੂੰ ਵੀ ${area} ${unit} ਦਾ ਰਿਪੋਰਟਰ ਮਨਜ਼ੂਰ ਕੀਤਾ ਗਿਆ ਹੈ।\n\nਤੁਸੀਂ ਵੀ ਅਲਫ਼ਾ ਨਿਊਜ਼ ਦੇ ਰਿਪੋਰਟਰ ਵਜੋਂ ਬਣੇ ਰਹੋਗੇ ਅਤੇ ਆਪਣੇ ਇਲਾਕੇ ਦੀਆਂ ਤਾਜ਼ਾ ਖ਼ਬਰਾਂ ਪੋਸਟ ਕਰ ਸਕਦੇ ਹੋ। ਕਿਸੇ ਵੀ ਮਦਦ ਲਈ ਇੱਥੇ ਐਡੀਟੋਰੀਅਲ ਡੈਸਕ ਨੂੰ ਸੁਨੇਹਾ ਭੇਜੋ। ਧੰਨਵਾਦ!`,
            inactiveCoAssignedPushBody: (newRepName, area, daysInactive) =>
                `ਪਿਛਲੇ ${daysInactive} ਦਿਨਾਂ ਤੋਂ ${area} ${unit} ਵਿੱਚ ਖ਼ਬਰਾਂ ਨਾ ਆਉਣ ਕਾਰਨ '${newRepName}' ਨੂੰ ਵੀ ਵਾਧੂ ਰਿਪੋਰਟਰ ਮਨਜ਼ੂਰ ਕੀਤਾ ਗਿਆ ਹੈ। ਤੁਸੀਂ ਵੀ ਖ਼ਬਰਾਂ ਪੋਸਟ ਕਰਨਾ ਜਾਰੀ ਰੱਖ ਸਕਦੇ ਹੋ।`,
            defaultReporterLabel: 'ਰਿਪੋਰਟਰ'
        };
    }

    if (language === 'gu') {
        return {
            stateCode,
            language,
            subDistrictLabel: unit,
            unauthenticatedErr: 'રિપોર્ટર તરીકે અરજી કરવા માટે કૃપા કરીને એપમાં લોગિન કરો.',
            alreadyReporterMsg: 'તમે પહેલેથી જ આલ્ફા ન્યૂઝના માન્ય રિપોર્ટર છો.',
            invalidFullNameErr: 'કૃપા કરીને ઓછામાં ઓછા 3 અક્ષરોમાં પૂરું નામ દાખલ કરો.',
            invalidFatherNameErr: 'કૃપા કરીને ઓછામાં ઓછા 3 અક્ષરોમાં પિતાનું નામ દાખલ કરો.',
            invalidPhoneErr: 'કૃપા કરીને માન્ય 10 અંકનો મોબાઇલ નંબર દાખલ કરો (6-9 થી શરૂ થવો જોઈએ).',
            invalidAddressErr: 'કૃપા કરીને ઓછામાં ઓછા 6 અક્ષરોનું પૂરું સરનામું દાખલ કરો.',
            invalidLocationErr: `કૃપા કરીને જિલ્લો અને ${unit} ફરજિયાત પસંદ કરો.`,
            invalidCategoryErr: 'કૃપા કરીને રસની શ્રેણી દાખલ કરો.',
            invalidEducationErr: 'કૃપા કરીને શૈક્ષણિક લાયકાત દાખલ કરો.',
            invalidOrgErr: 'કૃપા કરીને વર્તમાન સંસ્થા અથવા વ્યવસાય દાખલ કરો.',
            incompleteReason: `જરૂરી વિગતો (પૂરું નામ, માન્ય 10 અંકનો ફોન, જિલ્લો, ${unit}) અધૂરી છે.`,
            welcomeDeskMsg: (name, area) =>
                `નમસ્કાર ${name || 'મિત્ર'}, આલ્ફા ન્યૂઝ રિપોર્ટર ટીમમાં તમારું હાર્દિક સ્વાગત છે! 🎉\n\nતમને ${area} ${unit}ના રિપોર્ટર તરીકે નિયુક્ત કરવામાં આવ્યા છે. કૃપા કરીને દરરોજ તમારા વિસ્તારના ઓછામાં ઓછા એક તાજા સમાચાર એપમાં પોસ્ટ કરો. કોઈપણ મદદ માટે તમે સીધો અહીં એડિટોરિયલ ડેસ્કને સંદેશ મોકલી શકો છો.\n\nઅમારા સત્તાવાર રિપોર્ટર WhatsApp ગ્રુપમાં જોડાઓ:\n${WHATSAPP_REPORTERS_GROUP_URL}\n\nજો કોઈ તકનીકી સમસ્યા હોય તો ${SUPPORT_WHATSAPP_NUMBER} નંબર પર WhatsApp સંદેશ મોકલો. કૃપા કરીને આ નંબર સેવ કરી લો.\n\nશુભેચ્છાઓ!`,
            welcomePushTitle: 'આલ્ફા ન્યૂઝ રિપોર્ટર ટીમમાં સ્વાગત છે! 🎉',
            welcomePushBody: (area) => `તમને ${area} ${unit}ના રિપોર્ટર તરીકે મંજૂરી મળી છે. આજથી જ સમાચાર પોસ્ટ કરવાનું શરૂ કરો!`,
            conflictDeskMsg: (name, area, existingRepName) =>
                `નમસ્કાર ${name || 'મિત્ર'}, તમે પસંદ કરેલા ${area} ${unit} માટે પહેલેથી જ સક્રિય રિપોર્ટર (${existingRepName || 'અન્ય'}) નિયુક્ત છે.\n\nતેથી તમારી અરજી એડમિનની વિશેષ સમીક્ષા માટે મોકલવામાં આવી છે. અમારી એડિટોરિયલ ટીમ જલ્દી જ તમારો સંપર્ક કરશે. તમે અહીં એડમિન ડેસ્કને સીધો સંદેશ મોકલી શકો છો. આભાર!`,
            conflictTitle: 'તમારી અરજી સમીક્ષા હેઠળ છે ⏳',
            conflictPushBody: (area) => `${area} ${unit}માં પહેલેથી જ રિપોર્ટર હોવાથી તમારી અરજી એડમિન સમીક્ષા માટે મોકલવામાં આવી છે. વિગતો માટે ડેસ્ક સંદેશ જુઓ.`,
            inactiveCoAssignedTitle: `તમારા ${unit}માં વધારાના રિપોર્ટરની નિમણૂક ℹ️`,
            inactiveCoAssignedDeskMsg: (existingRepName, newRepName, area, daysInactive) =>
                `નમસ્કાર ${existingRepName || 'મિત્ર'}, છેલ્લા ${daysInactive} દિવસથી તમારા ${area} ${unit}માંથી કોઈ નવા સમાચાર અપલોડ ન થવાને કારણે, વિસ્તારના સમાચારો સતત મળતા રહે તે માટે '${newRepName}' ને પણ ${area} ${unit}ના રિપોર્ટર તરીકે મંજૂરી આપવામાં આવી છે.\n\nતમે પણ આલ્ફા ન્યૂઝના રિપોર્ટર તરીકે ચાલુ રહેશો અને તમારા વિસ્તારના તાજા સમાચાર પોસ્ટ કરી શકો છો. કોઈપણ મદદ માટે અહીં એડિટોરિયલ ડેસ્કને સંદેશ મોકલો. આભાર!`,
            inactiveCoAssignedPushBody: (newRepName, area, daysInactive) =>
                `છેલ્લા ${daysInactive} દિવસથી ${area} ${unit}માં સમાચાર ન હોવાથી '${newRepName}' ને પણ વધારાના રિપોર્ટર તરીકે મંજૂરી આપવામાં આવી છે. તમે પણ સમાચાર પોસ્ટ કરવાનું ચાલુ રાખી શકો છો.`,
            defaultReporterLabel: 'રિપોર્ટર'
        };
    }

    if (language === 'en') {
        return {
            stateCode,
            language,
            subDistrictLabel: unit,
            unauthenticatedErr: 'Please log in to the app to apply as a reporter.',
            alreadyReporterMsg: 'You are already an approved Alfa News reporter.',
            invalidFullNameErr: 'Please enter your full name (at least 3 characters).',
            invalidFatherNameErr: "Please enter your father's name (at least 3 characters).",
            invalidPhoneErr: 'Please enter a valid 10-digit mobile number (starting with 6-9).',
            invalidAddressErr: 'Please enter your full address (at least 6 characters).',
            invalidLocationErr: `Please select both District and ${unit}.`,
            invalidCategoryErr: 'Please enter your interested news category.',
            invalidEducationErr: 'Please enter your educational qualification.',
            invalidOrgErr: 'Please enter your current organization or profession.',
            incompleteReason: `Mandatory details (full name, valid 10-digit phone, district, ${unit}) are missing.`,
            welcomeDeskMsg: (name, area) =>
                `Hello ${name || 'Friend'}, welcome to the Alfa News Reporter Team! 🎉\n\nYou have been appointed as the reporter for ${area} ${unit}. Please post at least one fresh local news story from your area every day. If you need any assistance, you can message the Editorial Desk directly here.\n\nJoin our official Reporters WhatsApp Group:\n${WHATSAPP_REPORTERS_GROUP_URL}\n\nIf you face any technical issues, please send a WhatsApp message to ${SUPPORT_WHATSAPP_NUMBER}. Please save this number.\n\nBest wishes!`,
            welcomePushTitle: 'Welcome to Alfa News Reporter Team! 🎉',
            welcomePushBody: (area) => `You are approved as the reporter for ${area} ${unit}. Start posting local news today!`,
            conflictDeskMsg: (name, area, existingRepName) =>
                `Hello ${name || 'Friend'}, an active reporter (${existingRepName || 'Assigned Reporter'}) is already covering ${area} ${unit}.\n\nYour application has been forwarded to the Editorial Admin team for special review. Our team will evaluate and reach out to you soon. You can message the Editorial Desk directly here for any queries. Thank you!`,
            conflictTitle: 'Application Under Review ⏳',
            conflictPushBody: (area) => `An active reporter already exists for ${area} ${unit}, so your application has been sent for Admin review. Check Desk Chat for details.`,
            inactiveCoAssignedTitle: `Additional Reporter Approved for ${unit} ℹ️`,
            inactiveCoAssignedDeskMsg: (existingRepName, newRepName, area, daysInactive) =>
                `Hello ${existingRepName || 'Friend'}, since no news stories were uploaded from ${area} ${unit} over the past ${daysInactive} days, '${newRepName}' has also been approved as a reporter for ${area} ${unit} to ensure continuous local news coverage.\n\nYou continue to remain an active Alfa News reporter and are welcome to post fresh updates from your area anytime. Please message the Editorial Desk here if you need any assistance. Thank you!`,
            inactiveCoAssignedPushBody: (newRepName, area, daysInactive) =>
                `No news was posted in ${area} ${unit} for ${daysInactive} days, so '${newRepName}' has also been approved as an additional reporter. You remain an active reporter and can continue posting.`,
            defaultReporterLabel: 'Reporter'
        };
    }

    // Default: Telugu (AP & TS — 100% preserved legacy phrasing)
    return {
        stateCode,
        language: 'te',
        subDistrictLabel: 'మండలం',
        unauthenticatedErr: 'రిపోర్టర్‌గా దరఖాస్తు చేసుకోవడానికి దయచేసి యాప్‌లో లాగిన్ అవ్వండి.',
        alreadyReporterMsg: 'మీరు ఇప్పటికే ఆల్ఫా న్యూస్ ఆమోదిత విలేకరిగా ఉన్నారు.',
        invalidFullNameErr: 'కనీసం 3 అక్షరాలతో పూర్తి పేరు నమోదు చేయాలి.',
        invalidFatherNameErr: 'కనీసం 3 అక్షరాలతో తండ్రి పేరు నమోదు చేయాలి.',
        invalidPhoneErr: 'చెల్లుబాటు అయ్యే 10 అంకెల మొబైల్ నంబర్ తప్పనిసరి (6-9 తో ప్రారంభం కావాలి).',
        invalidAddressErr: 'కనీసం 6 అక్షరాలతో చిరునామా నమోదు చేయాలి.',
        invalidLocationErr: 'జిల్లా మరియు మండలం తప్పనిసరిగా ఎంచుకోవాలి.',
        invalidCategoryErr: 'ఆసక్తి ఉన్న కేటగిరీ తప్పనిసరి.',
        invalidEducationErr: 'విద్యార్హత తప్పనిసరి.',
        invalidOrgErr: 'ప్రస్తుత సంస్థ లేదా వృత్తి తప్పనిసరి.',
        incompleteReason: 'తప్పనిసరి వివరాలు (కనీసం 3 అక్షరాల పేరు, చెల్లుబాటు అయ్యే 10 అంకెల ఫోన్, జిల్లా, మండలం) లేవు.',
        welcomeDeskMsg: (name, area) =>
            `నమస్కారం ${name || 'మిత్రమా'}, ఆల్ఫా న్యూస్ విలేకరి బృందానికి మీకు హృదయపూర్వక స్వాగతం! 🎉\n\nమీరు ${area} మండల విలేకరిగా నియమించబడ్డారు. మీ మండల తాజా వార్తలను ప్రతిరోజూ కనీసం ఒకటైనా యాప్‌లో పోస్ట్ చేయండి. ఏదైనా సహాయం లేదా సందేహాలు ఉంటే ఇక్కడ నేరుగా మాకు మెసేజ్ చేయవచ్చు.\n\nమా అధికారిక విలేకరుల WhatsApp గ్రూప్‌లో చేరండి:\n${WHATSAPP_REPORTERS_GROUP_URL}\n\nసాంకేతిక ఇబ్బందులు ఏమైనా ఉంటే ${SUPPORT_WHATSAPP_NUMBER} నంబర్‌కు WhatsApp లో మెసేజ్ చేయండి. దయచేసి ఈ నంబర్‌ను సేవ్ చేసుకోండి.\n\nశుభాకాంక్షలు!`,
        welcomePushTitle: 'ఆల్ఫా న్యూస్ విలేకరి బృందానికి స్వాగతం! 🎉',
        welcomePushBody: (area) => `మీరు ${area} మండల విలేకరిగా ఆమోదించబడ్డారు. నేటి నుంచే వార్తలను పోస్ట్ చేయడం ప్రారంభించండి!`,
        conflictDeskMsg: (name, area, existingRepName) =>
            `నమస్కారం ${name || 'మిత్రమా'}, మీరు కోరిన ${area} మండలానికి ఇప్పటికే క్రియాశీల విలేకరి (${existingRepName || 'ఇతరులు'}) ఉన్నారు.\n\nఅందువల్ల మీ దరఖాస్తు అడ్మిన్ ప్రత్యేక పరిశీలనకు (పోటీ / ప్రొబేషన్) పంపబడింది. మా అడ్మిన్ టీమ్ పరిశీలించి త్వరలోనే మిమ్మల్ని సంప్రదిస్తారు. మీకు ఏవైనా సందేహాలున్నా లేదా మీ వివరాలు తెలియజేయాలన్నా ఇక్కడే అడ్మిన్‌కు నేరుగా మెసేజ్ / రిప్లై ఇవ్వవచ్చు. ధన్యవాదాలు!`,
        conflictTitle: 'మీ దరఖాస్తు పరిశీలనలో ఉంది ⏳',
        conflictPushBody: (area) => `${area} మండలానికి ఇప్పటికే విలేకరి ఉన్నందున మీ దరఖాస్తు అడ్మిన్ పరిశీలనకు పంపబడింది. వివరాలకు అడ్మిన్ డెస్క్ సందేశాన్ని చూడండి.`,
        inactiveCoAssignedTitle: 'మీ మండలంలో అదనపు విలేకరి నియామకం ℹ️',
        inactiveCoAssignedDeskMsg: (existingRepName, newRepName, area, daysInactive) =>
            `నమస్కారం ${existingRepName || 'విలేకరి మిత్రమా'}, గత ${daysInactive} రోజులుగా మీ ${area} మండలం నుండి కొత్త వార్తలు అప్‌లోడ్ కాని కారణంగా, మీ ప్రాంత వార్తల కవరేజ్ నిరంతరాయంగా కొనసాగేందుకు '${newRepName}' గారిని కూడా ${area} మండల విలేకరిగా ఆమోదించడం జరిగింది.\n\nమీరు కూడా యథావిధిగా ఆల్ఫా న్యూస్ విలేకరిగా కొనసాగుతూ మీ ప్రాంత తాజా వార్తలను పోస్ట్ చేయవచ్చు. ఏదైనా సహాయం అవసరమైతే ఇక్కడే ఎడిటోరియల్ డెస్క్‌కు మెసేజ్ చేయగలరు. ధన్యవాదాలు!`,
        inactiveCoAssignedPushBody: (newRepName, area, daysInactive) =>
            `గత ${daysInactive} రోజులుగా ${area} మండలం నుండి వార్తలు అప్‌లోడ్ కాని కారణంగా '${newRepName}' గారిని కూడా అదనపు విలేకరిగా ఆమోదించాము. మీరు కూడా యథావిధిగా వార్తలు పోస్ట్ చేయవచ్చు.`,
        defaultReporterLabel: 'విలేకరి'
    };
}

export const REPORTER_INACTIVITY_OVERRIDE_DAYS = 5;

async function getLatestRecentPostMsForReporter(
    reporterId: string,
    stateCode: StateCode | null | undefined,
    language: string | undefined,
    district: string,
    sinceDate: Date
): Promise<number | null> {
    const resolvedState = stateCode || resolveStateCode(undefined, district) || 'TS';
    const editionCol = getCollectionForEdition(resolvedState, language);
    const colsToScan = Array.from(new Set([editionCol, 'news']));
    const queryFields = ['reporter.id', 'originalReporterId'];

    let latestMs: number | null = null;
    for (const colName of colsToScan) {
        for (const field of queryFields) {
            const snap = await db.collection(colName)
                .where(field, '==', reporterId)
                .where('timestamp', '>=', sinceDate)
                .limit(5)
                .get()
                .catch(() => null);

            if (snap && !snap.empty) {
                for (const postDoc of snap.docs) {
                    const pData = postDoc.data() || {};
                    if (pData.status === 'rejected' || pData.isPostRejected === true) continue;
                    const ts = pData.timestamp?.toDate
                        ? pData.timestamp.toDate().getTime()
                        : (typeof pData.timestamp === 'number'
                            ? (pData.timestamp > 1e11 ? pData.timestamp : pData.timestamp * 1000)
                            : (pData.timestamp?._seconds ? pData.timestamp._seconds * 1000 : null));
                    if (ts && !isNaN(ts) && (latestMs === null || ts > latestMs)) {
                        latestMs = ts;
                    }
                }
            }
        }
    }
    return latestMs;
}

async function evaluateExistingReporterInactivityForVacancy(
    doc: FirebaseFirestore.QueryDocumentSnapshot,
    trimmedDistrict: string,
    nowMs: number
): Promise<{ isInactive5Days: boolean; daysInactive: number }> {
    const repData = doc.data() || {};
    if (repData.exemptFromInactivity === true) {
        return { isInactive5Days: false, daysInactive: 0 };
    }

    let daysInactive = calculateIstCalendarDaysInactive(repData, nowMs);
    if (daysInactive < REPORTER_INACTIVITY_OVERRIDE_DAYS) {
        return { isInactive5Days: false, daysInactive };
    }

    // Verify against actual recent posts in edition collection + legacy 'news'
    // so a stale profile timestamp never falsely triggers inactivity override.
    const repState = resolveStateCode(repData.stateCode || repData.state, repData.district || trimmedDistrict);
    const sinceDate = new Date(nowMs - REPORTER_INACTIVITY_OVERRIDE_DAYS * DAY_MS);
    const recentPostMs = await getLatestRecentPostMsForReporter(
        doc.id,
        repState,
        repData.language,
        repData.district || trimmedDistrict,
        sinceDate
    );

    if (recentPostMs !== null) {
        daysInactive = calculateIstCalendarDaysInactive(repData, nowMs, recentPostMs);
    }

    return {
        isInactive5Days: daysInactive >= REPORTER_INACTIVITY_OVERRIDE_DAYS,
        daysInactive
    };
}

/**
 * Helper: Check if a mandal/tehsil/taluka/sub-division currently has an active REPORTER in the users collection.
 * State-aware so identically named districts across different states (e.g., Hamirpur in UP vs HP) never collide.
 * If existing reporter(s) have not posted news for 5+ days (respecting the 5-day grace period for newly joined reporters),
 * sets `canApproveDueToInactivity: true` so a new applicant can be immediately approved as an additional reporter.
 */
export async function checkMandalVacancy(
    district: string,
    mandal: string,
    excludeUserId?: string,
    stateCode?: StateCode | string | null,
    options?: { nowMs?: number }
): Promise<MandalVacancyResult> {
    let trimmedDistrict = district.trim();
    const trimmedMandal = mandal.trim();
    if (!trimmedDistrict || !trimmedMandal) return { vacant: false };

    const nowMs = options?.nowMs ?? Date.now();
    const targetStateCode = resolveStateCode(stateCode, trimmedDistrict);
    if (targetStateCode && targetStateCode !== 'AP' && targetStateCode !== 'TS') {
        const canonical = resolveExpansionDistrict(trimmedDistrict, targetStateCode);
        if (canonical) trimmedDistrict = canonical.district;
    }

    const matchesActiveReporterInState = (doc: FirebaseFirestore.QueryDocumentSnapshot): boolean => {
        if (doc.id === excludeUserId) return false;
        const repData = doc.data();
        if (repData.suspended === true || repData.previouslyDowngraded === true) return false;
        if (targetStateCode) {
            const repState = resolveStateCode(repData.stateCode || repData.state, repData.district);
            // If the existing reporter has an explicit/resolvable different state (e.g., UP vs HP Hamirpur), it is NOT a conflict
            if (repState && repState !== targetStateCode) return false;
        }
        return true;
    };

    const toExistingReporter = (doc: FirebaseFirestore.QueryDocumentSnapshot) => {
        const repData = doc.data();
        return {
            id: doc.id,
            name: repData.name || "Reporter",
            phone: repData.phone || "",
            district: repData.district || trimmedDistrict,
            mandal: repData.assignedMandal || repData.mandal || trimmedMandal,
            stateCode: resolveStateCode(repData.stateCode || repData.state, repData.district)
        };
    };

    const inactiveMatches = new Map<string, { doc: FirebaseFirestore.QueryDocumentSnapshot; daysInactive: number }>();

    const evaluateDocs = async (docs: FirebaseFirestore.QueryDocumentSnapshot[]): Promise<MandalVacancyResult | null> => {
        for (const doc of docs) {
            if (!matchesActiveReporterInState(doc)) continue;
            if (inactiveMatches.has(doc.id)) continue;

            const status = await evaluateExistingReporterInactivityForVacancy(doc, trimmedDistrict, nowMs);
            if (!status.isInactive5Days) {
                return {
                    vacant: false,
                    canApproveDueToInactivity: false,
                    existingReporter: toExistingReporter(doc)
                };
            }
            inactiveMatches.set(doc.id, { doc, daysInactive: status.daysInactive });
        }
        return null;
    };

    // 1. Primary fast check on assignedMandal (uses existing composite index: role + district + assignedMandal)
    const reporterQuery = await db.collection('users')
        .where('role', 'in', ['REPORTER', 2, 2.0, '2'])
        .where('district', '==', trimmedDistrict)
        .where('assignedMandal', '==', trimmedMandal)
        .limit(10)
        .get();

    if (reporterQuery && !reporterQuery.empty) {
        const activeBlock = await evaluateDocs(reporterQuery.docs);
        if (activeBlock) return activeBlock;
    }

    // 2. Secondary check: in case assignedMandal wasn't set but mandal was set
    const mandalQuery = await db.collection('users')
        .where('role', 'in', ['REPORTER', 2, 2.0, '2'])
        .where('district', '==', trimmedDistrict)
        .where('mandal', '==', trimmedMandal)
        .limit(10)
        .get();

    if (mandalQuery && !mandalQuery.empty) {
        const activeBlock = await evaluateDocs(mandalQuery.docs);
        if (activeBlock) return activeBlock;
    }

    // 3. Case-insensitive / alias sub-district check within the same district (uses existing composite index: role + district, bounded to 100)
    try {
        const districtReportersSnap = await db.collection('users')
            .where('role', 'in', ['REPORTER', 2, 2.0, '2'])
            .where('district', '==', trimmedDistrict)
            .limit(100)
            .get();

        if (districtReportersSnap && !districtReportersSnap.empty) {
            const aliasMatchedDocs = districtReportersSnap.docs.filter(doc => {
                if (!matchesActiveReporterInState(doc)) return false;
                const repData = doc.data();
                const repMandal = String(repData.assignedMandal || repData.mandal || '').trim();
                if (!repMandal) return false;
                return areMandalsMatching(repMandal, trimmedMandal, trimmedDistrict);
            });
            const activeBlock = await evaluateDocs(aliasMatchedDocs);
            if (activeBlock) return activeBlock;
        }
    } catch (e: any) {
        console.warn(`[VACANCY_CHECK] District alias scan fallback warning for ${trimmedDistrict}:`, e.message);
    }

    if (inactiveMatches.size > 0) {
        const ordered = Array.from(inactiveMatches.values()).sort((a, b) => a.daysInactive - b.daysInactive);
        const primary = ordered[0];
        return {
            vacant: false,
            canApproveDueToInactivity: true,
            existingReporter: toExistingReporter(primary.doc),
            inactiveExistingReporters: ordered.map(({ doc, daysInactive }) => ({
                ...toExistingReporter(doc),
                language: doc.data()?.language || null,
                daysInactive
            }))
        };
    }

    return { vacant: true, canApproveDueToInactivity: false };
}

export async function isMandalVacant(
    district: string,
    mandal: string,
    excludeUserId?: string,
    stateCode?: StateCode | string | null
): Promise<boolean> {
    const res = await checkMandalVacancy(district, mandal, excludeUserId, stateCode);
    return res.vacant;
}

/**
 * Helper: Notify an applicant when their desired mandal/tehsil/taluka is occupied, letting them know
 * their application is forwarded to Admin for competition / probation review.
 */
export async function notifyApplicantOfConflict(
    userId: string,
    applicantName: string,
    district: string,
    mandal: string,
    existingReporterName: string,
    stateCode?: StateCode | string | null,
    language?: LanguageCode | string | null
) {
    if (!userId) return;
    try {
        const locale = getReporterApplicationLocale(stateCode, language, district);
        const conflictText = locale.conflictDeskMsg(applicantName, mandal, existingReporterName);
        const msgTimestamp = admin.firestore.FieldValue.serverTimestamp();
        
        // 1. Add to 2-way reporter conversation for chat
        await db.collection('reporter_conversations').doc(userId).collection('messages').add({
            senderId: "SYSTEM_ADMIN",
            senderName: "AlfaNews Editorial Desk",
            senderRole: "ADMIN",
            text: conflictText,
            type: "NOTICE",
            read: false,
            timestamp: msgTimestamp
        });

        await db.collection('reporter_conversations').doc(userId).set({
            reporterId: userId,
            reporterName: applicantName || "Applicant",
            reporterState: locale.stateCode,
            reporterDistrict: district,
            reporterMandal: mandal,
            lastMessage: conflictText,
            lastMessageTime: msgTimestamp,
            lastSenderRole: "ADMIN",
            lastSenderId: "SYSTEM_ADMIN",
            unreadCountForReporter: 1,
            updatedAt: msgTimestamp
        }, { merge: true });

        // 2. Add to user's general in-app messages list
        await db.collection('users').doc(userId).collection('messages').add({
            title: locale.conflictTitle,
            body: conflictText,
            senderId: "SYSTEM_ADMIN",
            senderName: "AlfaNews Editorial Desk",
            senderRole: "ADMIN",
            read: false,
            isAutomated: true,
            importance: "NORMAL",
            type: "REPORTER_APP_PENDING",
            timestamp: msgTimestamp
        });

        // 3. Send FCM push notification
        const userDoc = await db.collection('users').doc(userId).get();
        const userData = userDoc.data() || {};
        const tokens = [...(userData.fcmTokens || []), userData.fcmToken].filter((t): t is string => typeof t === 'string' && t.trim().length > 0);
        if (tokens.length > 0) {
            const push = tokens.map(token => ({
                token,
                notification: {
                    title: locale.conflictTitle,
                    body: locale.conflictPushBody(mandal)
                },
                data: {
                    type: "REPORTER_APP_PENDING",
                    state: locale.stateCode,
                    district: district,
                    mandal: mandal
                }
            }));
            await admin.messaging().sendEach(push).catch(() => {});
        }
        console.log(`[CONFLICT_NOTIF] 📩 Sent conflict notice (${locale.stateCode}/${locale.language}) to applicant ${userId} for ${mandal}`);
    } catch (e: any) {
        console.error("[CONFLICT_NOTIF] Failed to send conflict notification:", e.message);
    }
}

export interface ReporterPerformanceAudit {
    reporterId: string;
    reporterName: string;
    reporterPhone: string;
    totalPostsThisMonth: number;
    ownMandalPostsThisMonth: number;
    monthlyTarget: number;
    lastPostDate: Date | null;
    daysSinceLastPost: number;
    meetsBenchmark: boolean;
    shortfall: number;
    evaluationSummary: string;
}

/**
 * Helper: Audits the performance of an existing reporter for a specific mandal.
 * Checks whether the reporter has posted at least 20 news items for their own mandal in the current calendar month,
 * their regularity of posting, and latest active date.
 */
export async function auditExistingReporterPerformance(
    reporterId: string,
    reporterName: string,
    district: string,
    mandal: string
): Promise<ReporterPerformanceAudit> {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const monthlyTarget = 20;

    let totalPostsThisMonth = 0;
    let ownMandalPostsThisMonth = 0;
    let latestPostDate: Date | null = null;
    let reporterPhone = "";

    let reporterStateCode = resolveStateCode(undefined, district);
    let reporterLang: string | undefined;

    try {
        const userDoc = await db.collection('users').doc(reporterId).get();
        if (userDoc.exists) {
            const uData = userDoc.data() || {};
            reporterPhone = uData.phone || "";
            reporterStateCode = resolveStateCode(uData.stateCode || uData.state, uData.district || district) || reporterStateCode;
            reporterLang = uData.language;
            if (uData.lastPostTimestamp) {
                const lp = uData.lastPostTimestamp;
                if (typeof lp.toDate === 'function') latestPostDate = lp.toDate();
                else if (lp instanceof Date) latestPostDate = lp;
                else if (typeof lp === 'number') latestPostDate = new Date(lp > 1e11 ? lp : lp * 1000);
            }
        }
    } catch (e: any) {
        console.warn(`[PERF_AUDIT] User fetch warn for ${reporterId}:`, e.message);
    }

    // Query reporter's edition collection (plus legacy 'news' if different) for posts in current month (strictly bounded)
    try {
        const queryFields = ['reporter.id', 'originalReporterId'];
        const processedDocIds = new Set<string>();
        const editionCol = getCollectionForEdition(reporterStateCode, reporterLang);
        const colsToScan = Array.from(new Set([editionCol, 'news']));

        for (const colName of colsToScan) {
            for (const field of queryFields) {
                const snap = await db.collection(colName)
                    .where(field, '==', reporterId)
                    .where('timestamp', '>=', startOfMonth)
                    .limit(100)
                    .get()
                    .catch(() => null);

                if (snap && !snap.empty) {
                    for (const doc of snap.docs) {
                        const dedupKey = `${colName}:${doc.id}`;
                        if (processedDocIds.has(dedupKey)) continue;
                        processedDocIds.add(dedupKey);

                        const data = doc.data();
                        if (data.status === 'rejected' || data.isPostRejected === true) continue;

                        totalPostsThisMonth++;

                        const postLocation = (data.location || data.mandal || data.assignedMandal || "").trim();
                        const postDistrict = (data.district || "").trim();

                        const isOwnMandal = areMandalsMatching(postLocation, mandal, district || postDistrict) ||
                            postLocation.toLowerCase().includes(mandal.toLowerCase()) ||
                            mandal.toLowerCase().includes(postLocation.toLowerCase());

                        if (isOwnMandal) {
                            ownMandalPostsThisMonth++;
                        }

                        const postDate = data.timestamp?.toDate ? data.timestamp.toDate() : (data.timestamp ? new Date(data.timestamp) : null);
                        if (postDate && !isNaN(postDate.getTime())) {
                            if (!latestPostDate || postDate.getTime() > latestPostDate.getTime()) {
                                latestPostDate = postDate;
                            }
                        }
                    }
                }
            }
        }
    } catch (e: any) {
        console.error(`[PERF_AUDIT] News scan error for reporter ${reporterId}:`, e.message);
    }

    const daysSinceLastPost = latestPostDate
        ? Math.max(0, Math.floor((now.getTime() - latestPostDate.getTime()) / (1000 * 60 * 60 * 24)))
        : 999;

    const meetsBenchmark = ownMandalPostsThisMonth >= monthlyTarget && daysSinceLastPost <= 3;
    const shortfall = Math.max(0, monthlyTarget - ownMandalPostsThisMonth);

    let evaluationSummary = "";
    if (meetsBenchmark) {
        evaluationSummary = `ప్రస్తుత విలేకరి పనితీరు సంతృప్తికరంగా ఉంది (ఈ నెలలో ${ownMandalPostsThisMonth}/${monthlyTarget} సొంత మండల వార్తలు పోస్ట్ చేశారు, చివరి పోస్ట్: ${daysSinceLastPost === 0 ? 'ఈరోజే' : `${daysSinceLastPost} రోజుల క్రితం`}).`;
    } else {
        evaluationSummary = `ప్రస్తుత విలేకరి పనితీరు ఆశించిన స్థాయిలో లేదు (ఈ నెలలో కేవలం ${ownMandalPostsThisMonth}/${monthlyTarget} సొంత మండల వార్తలు మాత్రమే పోస్ట్ చేశారు, లక్ష్యానికి ఇంకా ${shortfall} వార్తలు తక్కువగా ఉన్నాయి, చివరి పోస్ట్: ${daysSinceLastPost >= 999 ? 'వార్తల సమాచారం లేదు' : `${daysSinceLastPost} రోజుల క్రితం`}).`;
    }

    console.log(`[PERF_AUDIT] 📊 Reporter ${reporterName} (${reporterId}) for ${district}-${mandal}: ownMandalPosts=${ownMandalPostsThisMonth}/${monthlyTarget}, totalPosts=${totalPostsThisMonth}, daysSinceLastPost=${daysSinceLastPost}, meetsBenchmark=${meetsBenchmark}`);

    return {
        reporterId,
        reporterName,
        reporterPhone,
        totalPostsThisMonth,
        ownMandalPostsThisMonth,
        monthlyTarget,
        lastPostDate: latestPostDate,
        daysSinceLastPost,
        meetsBenchmark,
        shortfall,
        evaluationSummary
    };
}

/**
 * Helper: Challenger alert to existing reporters is completely disabled per user instruction.
 * Existing reporters should not receive stressful alerts/threats when someone else submits an application.
 */
export async function alertExistingReporterOfChallenger(
    existingReporterId: string,
    existingReporterName: string,
    district: string,
    mandal: string,
    applicantName: string,
    audit: ReporterPerformanceAudit
) {
    console.log(`[CHALLENGER_ALERT] Challenger alerts to reporters are disabled per user instruction. Skipping alert for ${existingReporterName || existingReporterId} (${mandal}).`);
    return;
}

/**
 * Helper: Sends in-app message & push notification to Admins notifying them of a challenger application
 * where the existing reporter's performance is below benchmark.
 * Note: Disabled per user request to eliminate admin inbox clutter from reporter warnings/alerts.
 */
export async function sendAdminPerformanceAlert(
    district: string,
    mandal: string,
    existingReporterName: string,
    applicantName: string,
    applicantPhone: string,
    audit: ReporterPerformanceAudit
) {
    // Admin copy disabled: Warnings and performance alerts are sent strictly to reporters to prevent admin inbox overload.
    return;
}

export function normalizeEmailForBlockId(email?: string | null): string {
    return String(email || '').trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '');
}

export function normalizePhoneForBlockId(phone?: string | null): string {
    const digits = String(phone || '').replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : '';
}

/**
 * O(1) lookup against blocked_reporters for uid, normalized 10-digit phone, or email.
 * Never scans the whole collection (at most 3 direct doc reads).
 */
export async function findBlockedReporterEntry(params: {
    uid?: string | null;
    phone?: string | null;
    email?: string | null;
}): Promise<{ blocked: boolean; matchType: 'uid' | 'phone' | 'email'; reason: string } | null> {
    const col = db.collection('blocked_reporters');
    if (!col || typeof col.doc !== 'function') {
        return null;
    }

    const cleanUid = String(params.uid || '').trim();
    const clean10 = normalizePhoneForBlockId(params.phone);
    const cleanEmail = normalizeEmailForBlockId(params.email);

    const candidates: Array<{ type: 'uid' | 'phone' | 'email'; id: string }> = [];
    if (cleanUid) candidates.push({ type: 'uid', id: `uid_${cleanUid}` });
    if (clean10) candidates.push({ type: 'phone', id: `phone_${clean10}` });
    if (cleanEmail) candidates.push({ type: 'email', id: `email_${cleanEmail}` });

    for (const c of candidates) {
        const snap = await col.doc(c.id).get();
        if (snap && snap.exists && snap.data()?.active !== false) {
            return {
                blocked: true,
                matchType: c.type,
                reason: String(snap.data()?.reason || 'BLOCKED_BY_ADMIN')
            };
        }
    }

    return null;
}

/**
 * Helper: Promote user to REPORTER, initialize conversation, send welcome push and desk message.
 */
export async function promoteUserToReporter(
    userId: string,
    fullName: string,
    phone: string,
    district: string,
    mandal: string,
    promoter: string = "AUTO_APPROVAL_SYSTEM",
    options?: {
        isChallenger?: boolean;
        inProbation?: boolean;
        existingReporterId?: string;
        existingReporterName?: string;
        photoUrl?: string;
        stateCode?: StateCode | string | null;
        language?: LanguageCode | string | null;
    }
) {
    const userRef = db.collection('users').doc(userId);
    const userDoc = await userRef.get();
    const existingData = userDoc.exists ? (userDoc.data() || {}) : {};

    if (
        existingData.permanentlyBlocked === true ||
        existingData.banned === true ||
        existingData.suspendedByAdmin === true
    ) {
        console.warn(`[REPORTER_PROMOTION] 🚫 Refusing to promote permanently blocked user ${userId}`);
        throw new Error(`User ${userId} is permanently blocked from reporter role.`);
    }

    const blockMatch = await findBlockedReporterEntry({
        uid: userId,
        phone: phone || existingData.phone,
        email: existingData.email
    });
    if (blockMatch) {
        console.warn(`[REPORTER_PROMOTION] 🚫 Refusing to promote blocklisted user ${userId} (match: ${blockMatch.matchType})`);
        throw new Error(`User ${userId} is blocked from reporter role (${blockMatch.matchType}).`);
    }

    const finalPhoto = options?.photoUrl || existingData.photoUrl || "";
    const locale = getReporterApplicationLocale(
        options?.stateCode || existingData.stateCode || existingData.state,
        options?.language || existingData.language,
        district
    );

    await userRef.set({
        role: "REPORTER",
        state: locale.stateCode,
        stateCode: locale.stateCode,
        language: locale.language,
        district: district,
        assignedMandal: mandal,
        mandal: mandal,
        promotedBy: promoter,
        agreedToRules: true,
        previouslyDowngraded: false,
        suspended: false,
        warningLevel: 0,
        inProbation: false,
        isChallenger: false,
        downgradedReason: admin.firestore.FieldValue.delete(),
        downgradedAt: admin.firestore.FieldValue.delete(),
        lastWarningDate: admin.firestore.FieldValue.delete(),
        promotedAt: admin.firestore.FieldValue.serverTimestamp(),
        rejoinedAt: admin.firestore.FieldValue.serverTimestamp(),
        joinedAt: existingData.joinedAt || admin.firestore.FieldValue.serverTimestamp(),
        lastPostTimestamp: admin.firestore.FieldValue.serverTimestamp(),
        name: fullName || existingData.name || "",
        phone: phone || existingData.phone || "",
        ...(finalPhoto ? { photoUrl: finalPhoto } : {}),
        points: existingData.points ?? 0,
        badges: existingData.badges ?? []
    }, { merge: true });

    console.log(`[REPORTER_PROMOTION] 👑 Promoted user ${userId} to REPORTER for ${locale.stateCode} / ${district} - ${mandal} (${locale.language})`);

    // Send In-App Welcome Desk Message & Push to the newly joined reporter in their state-bound language
    try {
        const welcomeText = locale.welcomeDeskMsg(fullName, mandal);
        
        const msgTimestamp = admin.firestore.FieldValue.serverTimestamp();
        await db.collection('reporter_conversations').doc(userId).collection('messages').add({
            senderId: "SYSTEM_ADMIN",
            senderName: "AlfaNews Editorial Desk",
            senderRole: "ADMIN",
            text: welcomeText,
            type: "NOTICE",
            read: false,
            timestamp: msgTimestamp
        });

        await db.collection('reporter_conversations').doc(userId).set({
            reporterId: userId,
            reporterName: fullName || existingData.name || "Reporter",
            reporterPhone: phone || existingData.phone || "",
            reporterState: locale.stateCode,
            reporterDistrict: district,
            reporterMandal: mandal,
            lastMessage: welcomeText,
            lastMessageTime: msgTimestamp,
            lastSenderRole: "ADMIN",
            lastSenderId: "SYSTEM_ADMIN",
            unreadCountForReporter: 1,
            updatedAt: msgTimestamp
        }, { merge: true });

        await db.collection('users').doc(userId).collection('messages').add({
            title: locale.welcomePushTitle,
            body: welcomeText,
            senderId: "SYSTEM_ADMIN",
            senderName: "AlfaNews Editorial Desk",
            senderRole: "ADMIN",
            read: false,
            isAutomated: true,
            importance: "NORMAL",
            type: "REPORTER_WELCOME",
            timestamp: msgTimestamp
        });

        // Push Notification to new reporter
        const rawTokens = [...(existingData.fcmTokens || []), existingData.fcmToken];
        const userTokens = Array.from(new Set(rawTokens.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)));
        if (userTokens.length > 0) {
            const pushBody = locale.welcomePushBody(mandal);
            const pushMessages = userTokens.map(token => ({
                token,
                android: {
                    priority: 'high' as const,
                    notification: {
                        channelId: 'general_news_v2',
                        sound: 'default'
                    }
                },
                notification: {
                    title: locale.welcomePushTitle,
                    body: pushBody
                },
                data: {
                    type: "REPORTER_WELCOME",
                    title: locale.welcomePushTitle,
                    body: pushBody,
                    channelId: 'general_news_v2',
                    state: locale.stateCode,
                    mandal: mandal,
                    district: district
                }
            }));
            await admin.messaging().sendEach(pushMessages).catch(() => {});
        }
    } catch (msgErr: any) {
        console.error("[REPORTER_PROMOTION] Failed to send welcome message/push to reporter:", msgErr.message);
    }
}

/**
 * Helper: Notify existing inactive reporter(s) (5+ days with no news) when a new reporter is approved for their mandal.
 * Both reporters remain active; sends Desk Chat, In-App message, and FCM push in the existing reporter's language.
 */
export async function notifyExistingReporterOfCoAssignment(
    existingRep: InactiveExistingReporterInfo,
    newReporterId: string,
    newReporterName: string,
    district: string,
    mandal: string
) {
    if (!existingRep?.id || existingRep.id === newReporterId) return;
    try {
        const repDoc = await db.collection('users').doc(existingRep.id).get();
        const repData = repDoc.exists ? (repDoc.data() || {}) : {};

        const locale = getReporterApplicationLocale(
            existingRep.stateCode || repData.stateCode || repData.state,
            existingRep.language || repData.language,
            existingRep.district || district
        );
        const targetArea = existingRep.mandal || mandal;
        const title = locale.inactiveCoAssignedTitle;
        const deskText = locale.inactiveCoAssignedDeskMsg(
            existingRep.name || repData.name || locale.defaultReporterLabel,
            newReporterName || locale.defaultReporterLabel,
            targetArea,
            existingRep.daysInactive
        );
        const pushBody = locale.inactiveCoAssignedPushBody(
            newReporterName || locale.defaultReporterLabel,
            targetArea,
            existingRep.daysInactive
        );
        const msgTimestamp = admin.firestore.FieldValue.serverTimestamp();

        // 1. Add to 2-way reporter conversation for Desk Chat
        await db.collection('reporter_conversations').doc(existingRep.id).collection('messages').add({
            senderId: "SYSTEM_ADMIN",
            senderName: "AlfaNews Editorial Desk",
            senderRole: "ADMIN",
            text: deskText,
            type: "NOTICE",
            read: false,
            timestamp: msgTimestamp
        });

        await db.collection('reporter_conversations').doc(existingRep.id).set({
            reporterId: existingRep.id,
            reporterName: existingRep.name || repData.name || "Reporter",
            reporterPhone: existingRep.phone || repData.phone || "",
            reporterState: locale.stateCode,
            reporterDistrict: existingRep.district || district,
            reporterMandal: targetArea,
            lastMessage: deskText,
            lastMessageTime: msgTimestamp,
            lastSenderRole: "ADMIN",
            lastSenderId: "SYSTEM_ADMIN",
            unreadCountForReporter: admin.firestore.FieldValue.increment(1),
            updatedAt: msgTimestamp
        }, { merge: true });

        // 2. Add to existing reporter's in-app messages list
        await db.collection('users').doc(existingRep.id).collection('messages').add({
            title,
            body: deskText,
            senderId: "SYSTEM_ADMIN",
            senderName: "AlfaNews Editorial Desk",
            senderRole: "ADMIN",
            read: false,
            isAutomated: true,
            importance: "NORMAL",
            type: "REPORTER_CO_ASSIGNED_NOTICE",
            timestamp: msgTimestamp
        });

        // 3. Send high-priority FCM push notification (if notifications enabled)
        if (repData.notificationsEnabled !== false && repData.pushEnabled !== false) {
            const rawTokens = [...(repData.fcmTokens || []), repData.fcmToken];
            const tokens = Array.from(new Set(rawTokens.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)));
            if (tokens.length > 0) {
                const pushMessages = tokens.map(token => ({
                    token,
                    android: {
                        priority: 'high' as const,
                        notification: {
                            channelId: 'general_news_v2',
                            sound: 'default'
                        }
                    },
                    notification: {
                        title,
                        body: pushBody
                    },
                    data: {
                        type: "REPORTER_CO_ASSIGNED_NOTICE",
                        title,
                        body: pushBody,
                        channelId: 'general_news_v2',
                        state: locale.stateCode,
                        district: existingRep.district || district,
                        mandal: targetArea
                    }
                }));
                await admin.messaging().sendEach(pushMessages).catch(() => {});
            }
        }
        console.log(`[CO_ASSIGN_NOTIF] 📩 Notified inactive reporter ${existingRep.id} (${existingRep.daysInactive}d inactive) about co-assigned reporter ${newReporterName} in ${targetArea}`);
    } catch (e: any) {
        console.error("[CO_ASSIGN_NOTIF] Failed to notify existing inactive reporter:", e.message);
    }
}

/**
 * Helper: Notify Admins via In-App Notice & FCM Push when a new reporter is auto-approved
 * for a mandal whose existing reporter(s) had no posts for 5+ days.
 */
export async function notifyAdminsOfInactivityAutoApproval(
    applicantName: string,
    applicantPhone: string,
    district: string,
    mandal: string,
    stateCode: StateCode,
    inactiveReporters: InactiveExistingReporterInfo[]
) {
    try {
        const repSummary = inactiveReporters.length > 0
            ? inactiveReporters.map(r => `${r.name} (${r.daysInactive} రోజులు)`).join(', ')
            : 'ప్రస్తుత విలేకరి (5+ రోజులు)';
        const title = 'నిష్క్రియా మండలంలో కొత్త విలేకరి ఆటో-అప్రూవ్ ✅';
        const body = `${district} - ${mandal} మండలంలో ప్రస్తుత విలేకరి (${repSummary}) గత 5+ రోజులుగా వార్తలు పోస్ట్ చేయని కారణంగా కొత్త అభ్యర్థి '${applicantName}' (${applicantPhone || 'N/A'}) గారిని వెంటనే విలేకరిగా ఆమోదించాము. పాత విలేకరి కూడా కొనసాగుతారు.`;
        const msgTimestamp = admin.firestore.FieldValue.serverTimestamp();

        const adminSnap = await db
            .collection('users')
            .where('role', 'in', ['ADMIN', 'admin', '5', '5.0', '7', '7.0', 5, 7])
            .limit(10)
            .get();

        for (const adminDoc of adminSnap.docs) {
            const adminId = adminDoc.id;
            const adminData = adminDoc.data() || {};

            await db.collection('users').doc(adminId).collection('messages').add({
                title,
                body,
                senderName: "AlfaNews Editorial Desk",
                senderRole: "ADMIN",
                read: false,
                importance: "HIGH",
                type: "REPORTER_AUTO_APPROVED_REPLACEMENT",
                stateCode,
                district,
                mandal,
                applicantName,
                timestamp: msgTimestamp
            });

            if (adminData.notificationsEnabled !== false && adminData.pushEnabled !== false) {
                const rawTokens = [...(adminData.fcmTokens || []), adminData.fcmToken];
                const tokens = Array.from(new Set(rawTokens.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)));
                if (tokens.length > 0) {
                    const pushMessages = tokens.map(token => ({
                        token,
                        android: {
                            priority: 'high' as const,
                            notification: {
                                channelId: 'general_news_v2',
                                sound: 'default'
                            }
                        },
                        notification: { title, body },
                        data: {
                            type: "REPORTER_AUTO_APPROVED_REPLACEMENT",
                            title,
                            body,
                            channelId: 'general_news_v2',
                            state: stateCode,
                            district,
                            mandal
                        }
                    }));
                    await admin.messaging().sendEach(pushMessages).catch(() => {});
                }
            }
        }
        console.log(`[ADMIN_CO_ASSIGN_NOTIF] 📩 Notified ${adminSnap.size} admins about 5d-inactivity auto-approval in ${district} - ${mandal}`);
    } catch (e: any) {
        console.error("[ADMIN_CO_ASSIGN_NOTIF] Failed to notify admins:", e.message);
    }
}

async function dispatchInactivityAutoApprovalNotices(
    vacancyResult: MandalVacancyResult,
    applicantId: string,
    applicantName: string,
    applicantPhone: string,
    district: string,
    mandal: string,
    stateCode: StateCode
) {
    const inactiveList = vacancyResult.inactiveExistingReporters || [];
    for (const rep of inactiveList) {
        await notifyExistingReporterOfCoAssignment(rep, applicantId, applicantName, district, mandal);
    }
    await notifyAdminsOfInactivityAutoApproval(
        applicantName,
        applicantPhone,
        district,
        mandal,
        stateCode,
        inactiveList
    );
}

/**
 * Helper: Send notification email to admin when a reporter application is submitted/approved.
 */
export async function sendReporterApplicationEmail(
    data: any,
    shouldAutoApprove: boolean,
    isPreviouslyDowngraded: boolean,
    finalStatus: string,
    conflictInfo?: { isConflict: boolean; existingReporterName?: string; existingReporterPhone?: string },
    performanceAudit?: ReporterPerformanceAudit,
    inactivityOverride?: { existingReporterName?: string; existingReporterPhone?: string; daysSinceLastPost: number }
) {
    const {
        fullName,
        fatherName,
        phone,
        address,
        position,
        interestedArea,
        education,
        currentOrg,
        state,
        district,
        mandal,
        message,
        userId
    } = data;

    const emailUser = process.env.EMAIL_USER;
    const emailPass = process.env.EMAIL_PASS;
    if (!emailUser || !emailPass) {
        console.log("[REPORTER_APP_EMAIL] ℹ️ EMAIL_USER or EMAIL_PASS not configured in environment. Skipping email dispatch.");
        return;
    }

    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: emailUser,
            pass: emailPass
        }
    });

    const isConflict = conflictInfo?.isConflict === true;
    const isInactivityOverride = Boolean(shouldAutoApprove && inactivityOverride);
    const existingRepName = inactivityOverride?.existingReporterName || conflictInfo?.existingReporterName || "Active Reporter";
    const existingRepPhone = inactivityOverride?.existingReporterPhone || conflictInfo?.existingReporterPhone || "";

    const emailContent = `
        ${isInactivityOverride ? `[AUTO-APPROVED (5+ రోజుల నిష్క్రియా మండలం) - ఆటోమేటిక్ అప్రూవ్ అయింది]` : shouldAutoApprove ? '[AUTO-APPROVED - ఆటోమేటిక్ అప్రూవ్ అయింది]' : isConflict ? (performanceAudit && !performanceAudit.meetsBenchmark ? '[పోటీ దరఖాస్తు - విలేకరి పనితీరు తక్కువ]' : '[పోటీ దరఖాస్తు / అడ్మిన్ పరిశీలన]') : 'New Reporter Application:'}
        -------------------------
        Status: ${finalStatus}
        Full Name: ${fullName || 'N/A'}
        Father's Name: ${fatherName || 'N/A'}
        Phone Number: ${phone || 'N/A'}
        Address: ${address || 'N/A'}
        Position: ${position || 'N/A'}
        Interested Area: ${interestedArea || 'N/A'}
        Educational Qualification: ${education || 'N/A'}
        Currently Working Organization: ${currentOrg || 'N/A'}
        State: ${state || 'N/A'}
        District: ${district || 'N/A'}
        Mandal: ${mandal || 'N/A'}
        Message: ${message || 'N/A'}
        User ID: ${userId || 'N/A'}
        ${isConflict || isInactivityOverride ? `Existing Reporter: ${existingRepName} (${existingRepPhone})` : ''}
        ${isInactivityOverride ? `Existing Reporter Days Inactive: ${inactivityOverride!.daysSinceLastPost} days (>= 5 days) -> New reporter approved; both remain active.` : ''}
        ${performanceAudit ? `Performance Audit: Own Mandal Posts This Month: ${performanceAudit.ownMandalPostsThisMonth}/${performanceAudit.monthlyTarget}, Total Posts: ${performanceAudit.totalPostsThisMonth}, Days Since Last Post: ${performanceAudit.daysSinceLastPost}, Meets Benchmark: ${performanceAudit.meetsBenchmark}` : ''}
    `;

    const htmlEmail = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; margin: 0 auto;">
            <div style="background-color: ${shouldAutoApprove ? '#2e7d32' : isConflict ? '#e65100' : '#d32f2f'}; color: white; padding: 16px; text-align: center; font-size: 20px; font-weight: bold;">
                Alfa News - ${shouldAutoApprove ? 'కొత్త రిపోర్టర్ చేరారు (Auto-Approved)' : isConflict ? 'పోటీ దరఖాస్తు (అడ్మిన్ పరిశీలన)' : 'కొత్త రిపోర్టర్ దరఖాస్తు'}
            </div>
            <div style="padding: 20px;">
                ${isPreviouslyDowngraded 
                    ? '<div style="background-color: #fff3e0; border: 1px solid #ff9800; color: #e65100; padding: 12px; border-radius: 6px; margin-bottom: 16px; font-weight: bold; text-align: center;">⚠️ గమనిక: ఈ అభ్యర్థి గతంలో విలేకరిగా ఉండి నిష్క్రియాత్మకత వల్ల తొలగించబడిన రికార్డు ఉంది. అందువల్ల ఆటో-అప్రూవల్ చేయబడలేదు, మీ పరిశీలన (PENDING) కోసం ఉంచబడింది.</div>'
                    : isConflict
                        ? `<div style="background-color: #fff3e0; border: 1px solid #ff9800; color: #e65100; padding: 12px; border-radius: 6px; margin-bottom: 16px; font-weight: bold; text-align: center;">⚠️ గమనిక: ${mandal} మండలానికి ఇప్పటికే క్రియాశీల విలేకరి (${existingRepName} - ${existingRepPhone}) ఉన్నారు. ఈ అభ్యర్థిని ప్రొబేషన్ / పోటీదారుగా ఆమోదించవచ్చు లేదా వేరే మండలాన్ని కేటాయించవచ్చు.</div>`
                        : isInactivityOverride
                            ? `<div style="background-color: #e8f5e9; border: 1px solid #4caf50; color: #2e7d32; padding: 12px; border-radius: 6px; margin-bottom: 16px; font-weight: bold; text-align: center;">✅ గమనిక: ${mandal} మండల ప్రస్తుత విలేకరి (${existingRepName} - ${existingRepPhone}) గత ${inactivityOverride!.daysSinceLastPost} రోజులుగా వార్తలు పోస్ట్ చేయని కారణంగా కొత్త విలేకరిని వెంటనే ఆటో-అప్రూవ్ చేయడం జరిగింది. ఇద్దరూ విలేకరులుగా కొనసాగుతారు; ఇద్దరికీ సందేశాలు పంపబడ్డాయి.</div>`
                            : shouldAutoApprove 
                                ? '<div style="background-color: #e8f5e9; border: 1px solid #4caf50; color: #2e7d32; padding: 12px; border-radius: 6px; margin-bottom: 16px; font-weight: bold; text-align: center;">✅ ఈ విలేకరి మండలానికి ఎవరూ లేనందున ఆటోమేటిక్‌గా అప్రూవ్ చేయబడ్డారు (Auto-Approved).</div>'
                                : ''}
                
                ${performanceAudit ? `
                    <div style="background-color: ${performanceAudit.meetsBenchmark ? '#e8f5e9' : '#fff3e0'}; border: 1px solid ${performanceAudit.meetsBenchmark ? '#4caf50' : '#ff9800'}; padding: 14px; border-radius: 6px; margin-bottom: 16px;">
                        <div style="font-weight: bold; font-size: 15px; color: ${performanceAudit.meetsBenchmark ? '#2e7d32' : '#e65100'}; margin-bottom: 8px;">
                            📊 ప్రస్తుత మండల విలేకరి పనితీరు విశ్లేషణ (Performance Audit):
                        </div>
                        <div style="font-size: 13px; line-height: 1.6; color: #333;">
                            <div><b>ప్రస్తుత విలేకరి:</b> ${performanceAudit.reporterName || existingRepName} (${performanceAudit.reporterPhone || existingRepPhone})</div>
                            <div><b>ఈ నెల సొంత మండల వార్తలు:</b> <span style="font-weight: bold; color: ${performanceAudit.meetsBenchmark ? '#2e7d32' : '#d32f2f'};">${performanceAudit.ownMandalPostsThisMonth} / ${performanceAudit.monthlyTarget}</span> (కనీసం 20 వార్తలు ఉండాలి)</div>
                            <div><b>ఈ నెల మొత్తం వార్తలు:</b> ${performanceAudit.totalPostsThisMonth}</div>
                            <div><b>చివరి పోస్ట్:</b> ${performanceAudit.daysSinceLastPost >= 999 ? 'సమాచారం లేదు' : `${performanceAudit.daysSinceLastPost} రోజుల క్రితం`}</div>
                            <div style="margin-top: 6px;"><b>నిర్ణయం:</b> ${performanceAudit.evaluationSummary}</div>
                            ${!performanceAudit.meetsBenchmark ? '<div style="margin-top: 6px; color: #d32f2f; font-weight: bold;">⚠️ గమనిక: ప్రస్తుత విలేకరికి పనితీరు మెరుగుపరుచుకోవాలని మరియు పోటీదారు దరఖాస్తు చేసుకున్నారని న్యూస్ డెస్క్ నుండి అలర్ట్ సందేశం పంపబడింది.</div>' : ''}
                        </div>
                    </div>
                ` : ''}

                <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                    <tr><td style="padding: 8px; font-weight: bold; width: 180px;">స్టేటస్ (Status):</td><td style="padding: 8px; font-weight: bold; color: ${shouldAutoApprove ? '#2e7d32' : '#f57c00'};">${finalStatus}</td></tr>
                    <tr style="background-color: #f9f9f9;"><td style="padding: 8px; font-weight: bold; width: 180px;">పేరు (Full Name):</td><td style="padding: 8px;">${fullName || 'N/A'}</td></tr>
                    <tr><td style="padding: 8px; font-weight: bold;">తండ్రి పేరు (Father's Name):</td><td style="padding: 8px;">${fatherName || 'N/A'}</td></tr>
                    <tr style="background-color: #f9f9f9;"><td style="padding: 8px; font-weight: bold;">ఫోన్ నంబర్ (Phone):</td><td style="padding: 8px;">${phone || 'N/A'}</td></tr>
                    <tr><td style="padding: 8px; font-weight: bold;">చిరునామా (Address):</td><td style="padding: 8px;">${address || 'N/A'}</td></tr>
                    <tr style="background-color: #f9f9f9;"><td style="padding: 8px; font-weight: bold;">రాష్ట్రం (State):</td><td style="padding: 8px;">${state || 'N/A'}</td></tr>
                    <tr style="background-color: #ffebee;"><td style="padding: 8px; font-weight: bold; color: #d32f2f;">జిల్లా (District):</td><td style="padding: 8px; font-weight: bold; color: #d32f2f; font-size: 16px;">${district || 'N/A'}</td></tr>
                    <tr style="background-color: #ffebee;"><td style="padding: 8px; font-weight: bold; color: #d32f2f;">మండలం (Mandal):</td><td style="padding: 8px; font-weight: bold; color: #d32f2f; font-size: 16px;">${mandal || 'N/A'}</td></tr>
                    <tr><td style="padding: 8px; font-weight: bold;">కోరిన పదవి (Position):</td><td style="padding: 8px;">${position || 'N/A'}</td></tr>
                    <tr style="background-color: #f9f9f9;"><td style="padding: 8px; font-weight: bold;">ఆసక్తి ఉన్న విభాగం:</td><td style="padding: 8px;">${interestedArea || 'N/A'}</td></tr>
                    <tr><td style="padding: 8px; font-weight: bold;">విద్యార్హత (Education):</td><td style="padding: 8px;">${education || 'N/A'}</td></tr>
                    <tr style="background-color: #f9f9f9;"><td style="padding: 8px; font-weight: bold;">ప్రస్తుత సంస్థ:</td><td style="padding: 8px;">${currentOrg || 'N/A'}</td></tr>
                    <tr><td style="padding: 8px; font-weight: bold;">సందేశం (Message):</td><td style="padding: 8px;">${message || 'N/A'}</td></tr>
                    <tr style="background-color: #f9f9f9;"><td style="padding: 8px; font-weight: bold;">User ID:</td><td style="padding: 8px;">${userId || 'N/A'}</td></tr>
                </table>
            </div>
        </div>
    `;

    const emailSubject = isPreviouslyDowngraded
        ? `[గతంలో తొలగించబడిన విలేకరి మళ్లీ దరఖాస్తు] ${fullName || 'N/A'} (${district} - ${mandal})`
        : isConflict
            ? (performanceAudit && !performanceAudit.meetsBenchmark)
                ? `[పోటీ దరఖాస్తు - ప్రస్తుత విలేకరి పనితీరు తక్కువ] ${fullName || 'N/A'} (${district} - ${mandal})`
                : `[పోటీ దరఖాస్తు / అడ్మిన్ పరిశీలన] ${fullName || 'N/A'} (${district} - ${mandal})`
            : isInactivityOverride
                ? `[ఆటో-అప్రూవ్ (పాత విలేకరి ${inactivityOverride!.daysSinceLastPost} రోజులుగా వార్తలు లేనందున)] ${fullName || 'N/A'} (${district} - ${mandal})`
                : shouldAutoApprove 
                    ? `[ఆటో-అప్రూవ్ అయింది] కొత్త రిపోర్టర్ చేరారు: ${fullName || 'N/A'} (${district} - ${mandal})`
                    : `రిపోర్టర్ దరఖాస్తు: ${fullName || 'N/A'} (${district} - ${mandal})`;

    try {
        console.log(`[REPORTER_APP] 📧 Sending email to alfanews0861@gmail.com (Subject: ${emailSubject})`);
        await transporter.sendMail({
            from: `"Alfa News Applications" <${emailUser}>`,
            to: 'alfanews0861@gmail.com',
            subject: emailSubject,
            text: emailContent,
            html: htmlEmail
        });
        console.log(`[REPORTER_APP] ✉️ Email sent successfully to admin!`);
    } catch (error: any) {
        console.error("[REPORTER_APP] ❌ Email send failed during application submission:", error.message);
    }
}

export const submitReporterApplication = onCall({ secrets: ["EMAIL_USER", "EMAIL_PASS"] }, async (request) => {
    const data = request.data || {};
    const prelimLocale = getReporterApplicationLocale(data.state || data.stateCode, data.language, data.district);

    // 🛡️ SECURITY FIX: Enforce authentication to prevent unauthenticated/spoofed applications
    const auth = request.auth;
    if (!auth || !auth.uid) {
        throw new HttpsError('unauthenticated', prelimLocale.unauthenticatedErr);
    }
    const currentUserId = auth.uid;

    let {
        fullName,
        fatherName,
        phone,
        address,
        position,
        interestedArea,
        education,
        currentOrg,
        state,
        district,
        mandal,
        message,
        language
    } = data;

    const userId = currentUserId;

    // Fetch existing user profile
    const userDoc = await db.collection('users').doc(userId).get();
    const existingUserData = userDoc.exists ? (userDoc.data() || {}) : {};

    let rawDistrict = district || data.assignedDistrict || data.selectedDistrict || data.state_district || "";
    let rawMandal = mandal || data.assignedMandal || data.selectedMandal || data.mandalam || "";
    let trimmedDistrict = String(rawDistrict || "").trim();
    let trimmedMandal = String(rawMandal || "").trim();

    const resolvedStateCode: StateCode = resolveStateCode(
        state || data.stateCode || existingUserData.stateCode || existingUserData.state,
        trimmedDistrict || existingUserData.district
    ) || 'TS';
    const resolvedLanguage: LanguageCode = validateLanguageForState(
        resolvedStateCode,
        language || existingUserData.language
    );
    const locale = getReporterApplicationLocale(resolvedStateCode, resolvedLanguage, trimmedDistrict);

    // Check if user is already an active reporter
    const currentRole = String(existingUserData.role || '').toUpperCase();
    const isAlreadyReporter = !existingUserData.suspended && !existingUserData.previouslyDowngraded && [
        'REPORTER', 'STAFF_REPORTER', 'REGIONAL_INCHARGE', 'EDITOR', 'ADMIN', 'NEWS_DESK',
        '2', '2.0', '3', '3.0', 2, 3
    ].includes(currentRole);

    if (isAlreadyReporter) {
        return { 
            success: true, 
            message: locale.alreadyReporterMsg,
            autoApproved: true,
            state: resolvedStateCode,
            language: resolvedLanguage,
            subDistrictLabel: locale.subDistrictLabel
        };
    }

    const photoUrl = String(data.photoUrl || existingUserData.photoUrl || "").trim();

    const rawPhone = String(phone || data.phoneNumber || "").trim();
    const clean10 = rawPhone.replace(/\D/g, '').slice(-10);
    const applicantEmail = normalizeEmailForBlockId(data.email || existingUserData.email || auth.token?.email);

    // Permanent blocklist check (prevents rejoining with blocked UID, phone, or email)
    if (
        existingUserData.permanentlyBlocked === true ||
        existingUserData.banned === true ||
        existingUserData.suspendedByAdmin === true
    ) {
        console.warn(`[REPORTER_APP] 🚫 Blocked user flag detected for ${userId}`);
        throw new HttpsError(
            'permission-denied',
            'ఈ ఖాతా లేదా ఫోన్ నంబర్/ఈమెయిల్‌తో రిపోర్టర్ దరఖాస్తు స్వీకరించబడదు. వివరాలకు Alfa News న్యూస్ డెస్క్‌ను సంప్రదించండి.'
        );
    }

    const blockMatch = await findBlockedReporterEntry({
        uid: userId,
        phone: clean10 || existingUserData.phone || auth.token?.phone_number,
        email: applicantEmail
    });
    if (blockMatch) {
        console.warn(`[REPORTER_APP] 🚫 Blocklist match (${blockMatch.matchType}) for uid=${userId}, phone=${clean10}`);
        throw new HttpsError(
            'permission-denied',
            'ఈ ఫోన్ నంబర్ లేదా ఈమెయిల్‌తో రిపోర్టర్ దరఖాస్తు స్వీకరించబడదు. వివరాలకు Alfa News న్యూస్ డెస్క్‌ను సంప్రదించండి.'
        );
    }

    const finalFullName = String(fullName || data.name || existingUserData.name || "").trim();
    const finalFatherName = String(fatherName || "").trim();
    const finalAddress = String(address || existingUserData.address || "").trim();
    const finalInterestedArea = String(interestedArea || "").trim();
    const finalEducation = String(education || "").trim();
    const finalCurrentOrg = String(currentOrg || "").trim();

    // Strict input validation (localized to the applicant's state-bound language)
    if (!finalFullName || finalFullName.length < 3) {
        throw new HttpsError('invalid-argument', locale.invalidFullNameErr);
    }
    if (!finalFatherName || finalFatherName.length < 3) {
        throw new HttpsError('invalid-argument', locale.invalidFatherNameErr);
    }
    if (clean10.length !== 10 || !/^[6-9]\d{9}$/.test(clean10)) {
        throw new HttpsError('invalid-argument', locale.invalidPhoneErr);
    }
    if (!finalAddress || finalAddress.length < 6) {
        throw new HttpsError('invalid-argument', locale.invalidAddressErr);
    }

    if (!trimmedDistrict && existingUserData.district) {
        trimmedDistrict = String(existingUserData.district).trim();
    }
    if (!trimmedMandal && (existingUserData.assignedMandal || existingUserData.mandal)) {
        trimmedMandal = String(existingUserData.assignedMandal || existingUserData.mandal).trim();
    }

    // Smart text extraction from address/interestedArea/profile if still missing
    if (!trimmedDistrict || !trimmedMandal) {
        const extracted = extractDistrictAndMandal(address, interestedArea, existingUserData.district, existingUserData.address);
        if (!trimmedDistrict) trimmedDistrict = extracted.district;
        if (!trimmedMandal) trimmedMandal = extracted.mandal;
    }

    // Normalize expansion-state district aliases (e.g. "SAS Nagar (Mohali)" -> "Sahibzada Ajit Singh Nagar")
    // AP & TS Telugu district names are NEVER altered.
    if (resolvedStateCode !== 'AP' && resolvedStateCode !== 'TS' && trimmedDistrict) {
        const canonical = resolveExpansionDistrict(trimmedDistrict, resolvedStateCode);
        if (canonical) trimmedDistrict = canonical.district;
    }

    if (!trimmedDistrict || !trimmedMandal) {
        throw new HttpsError('invalid-argument', locale.invalidLocationErr);
    }
    if (!finalInterestedArea) {
        throw new HttpsError('invalid-argument', locale.invalidCategoryErr);
    }
    if (!finalEducation) {
        throw new HttpsError('invalid-argument', locale.invalidEducationErr);
    }
    if (!finalCurrentOrg) {
        throw new HttpsError('invalid-argument', locale.invalidOrgErr);
    }

    console.log(`[REPORTER_APP] 📥 Processing application for ${finalFullName} (State: ${resolvedStateCode}, Lang: ${resolvedLanguage}, District: ${trimmedDistrict}, Area: ${trimmedMandal}, UserId: ${userId || 'N/A'}, Phone: ${clean10})`);

    // 1. Check state-aware vacancy for mandal/tehsil/taluka in users collection
    const vacancyResult = await checkMandalVacancy(trimmedDistrict, trimmedMandal, userId, resolvedStateCode);
    const vacant = vacancyResult.vacant;
    const existingRep = vacancyResult.existingReporter;

    // 2. Check if THIS APPLICANT was previously removed / downgraded for inactivity or suspended
    let isPreviouslyDowngraded = false;
    if (
        existingUserData.previouslyDowngraded === true || 
        existingUserData.suspended === true || 
        existingUserData.downgradedReason === "INACTIVITY"
    ) {
        isPreviouslyDowngraded = true;
    }

    if (!isPreviouslyDowngraded && clean10.length === 10) {
        const prevAppSnap = await db.collection('reporter_applications')
            .where('phone', 'in', [`+91${clean10}`, clean10])
            .where('status', '==', 'SUSPENDED')
            .limit(1)
            .get();
        if (!prevAppSnap.empty) {
            isPreviouslyDowngraded = true;
        }
    }

    // Auto-approve IF user is not previously downgraded AND (mandal is vacant OR existing reporter(s) have no posts for 5+ days)
    const canApproveDueToInactivity = vacancyResult.canApproveDueToInactivity === true;
    const shouldAutoApprove = Boolean(userId && !isPreviouslyDowngraded && (vacant || canApproveDueToInactivity));
    const isInactivityAutoApproved = Boolean(shouldAutoApprove && !vacant && canApproveDueToInactivity);
    const isConflict = Boolean(!vacant && !canApproveDueToInactivity);
    const finalStatus = shouldAutoApprove ? "JOINED" : "PENDING";
    const primaryInactiveDays = vacancyResult.inactiveExistingReporters?.[0]?.daysInactive ?? null;

    console.log(`[REPORTER_APP] ⚖️ Decision: state=${resolvedStateCode}, shouldAutoApprove=${shouldAutoApprove}, isInactivityAutoApproved=${isInactivityAutoApproved}, finalStatus=${finalStatus}, isPrevDowngraded=${isPreviouslyDowngraded}, isVacant=${vacant}, isConflict=${isConflict}`);

    // Save application to Firestore
    const newAppRef = await db.collection('reporter_applications').add({
        ...data,
        fullName: finalFullName,
        fatherName: finalFatherName,
        phone: clean10,
        address: finalAddress,
        photoUrl: photoUrl || null,
        interestedArea: finalInterestedArea,
        education: finalEducation,
        currentOrg: finalCurrentOrg,
        state: resolvedStateCode,
        stateCode: resolvedStateCode,
        language: resolvedLanguage,
        district: trimmedDistrict,
        mandal: trimmedMandal,
        userId: userId,
        status: finalStatus,
        autoApproved: shouldAutoApprove,
        inactivityAutoApproved: isInactivityAutoApproved,
        isConflict: isConflict,
        existingReporterName: existingRep?.name || null,
        existingReporterPhone: existingRep?.phone || null,
        existingReporterId: existingRep?.id || null,
        existingReporterInactiveDays: isInactivityAutoApproved ? primaryInactiveDays : null,
        isReapplication: isPreviouslyDowngraded,
        previouslyDowngraded: isPreviouslyDowngraded,
        agreedToRules: true,
        timestamp: admin.firestore.FieldValue.serverTimestamp()
    });
    console.log(`[REPORTER_APP] 💾 Saved application document: ${newAppRef.id}`);

    // If auto-approved, promote user immediately
    if (shouldAutoApprove && userId) {
        try {
            const oldAppsQuery = await db.collection('reporter_applications')
                .where('userId', '==', userId)
                .where('status', '==', 'PENDING')
                .get();
            for (const doc of oldAppsQuery.docs) {
                if (doc.id !== newAppRef.id) {
                    await doc.ref.update({ status: 'JOINED', autoApproved: true, supersededBy: newAppRef.id });
                }
            }
            if (clean10.length === 10) {
                const oldPhoneQuery = await db.collection('reporter_applications')
                    .where('phone', '==', clean10)
                    .where('status', '==', 'PENDING')
                    .get();
                for (const doc of oldPhoneQuery.docs) {
                    if (doc.id !== newAppRef.id) {
                        await doc.ref.update({ status: 'JOINED', autoApproved: true, supersededBy: newAppRef.id });
                    }
                }
            }
        } catch (e: any) {
            console.error("[REPORTER_APP] Non-critical error updating previous applications:", e.message);
        }

        // Promote user role to REPORTER immediately with stateCode & language preserved
        await promoteUserToReporter(
            userId,
            finalFullName,
            clean10,
            trimmedDistrict,
            trimmedMandal,
            isInactivityAutoApproved ? "AUTO_APPROVAL_INACTIVITY_5D" : "AUTO_APPROVAL_SYSTEM",
            { photoUrl, stateCode: resolvedStateCode, language: resolvedLanguage }
        );

        if (isInactivityAutoApproved) {
            await dispatchInactivityAutoApprovalNotices(
                vacancyResult,
                userId,
                finalFullName,
                clean10,
                trimmedDistrict,
                trimmedMandal,
                resolvedStateCode
            );
        }
    } else if (isConflict && existingRep) {
        let perfAudit: ReporterPerformanceAudit | undefined;
        try {
            perfAudit = await auditExistingReporterPerformance(
                existingRep.id,
                existingRep.name,
                trimmedDistrict,
                trimmedMandal
            );
        } catch (auditErr: any) {
            console.error("[REPORTER_APP] Performance audit error:", auditErr.message);
        }

        // Notify applicant in their state-bound language that area is occupied & forwarded to Admin
        if (userId) {
            await notifyApplicantOfConflict(
                userId,
                finalFullName,
                trimmedDistrict,
                trimmedMandal,
                existingRep.name || locale.defaultReporterLabel,
                resolvedStateCode,
                resolvedLanguage
            );
        }

        // Send notification email to admin with performance audit attached
        await sendReporterApplicationEmail(
            { 
                ...data, 
                fullName: finalFullName, 
                fatherName: finalFatherName, 
                phone: clean10, 
                address: finalAddress, 
                interestedArea: finalInterestedArea, 
                education: finalEducation, 
                currentOrg: finalCurrentOrg, 
                state: resolvedStateCode,
                district: trimmedDistrict, 
                mandal: trimmedMandal, 
                userId 
            },
            shouldAutoApprove,
            isPreviouslyDowngraded,
            finalStatus,
            { isConflict, existingReporterName: existingRep.name, existingReporterPhone: existingRep.phone },
            perfAudit
        );

        return { 
            success: true, 
            autoApproved: shouldAutoApprove, 
            isPreviouslyDowngraded,
            isConflict,
            existingReporterName: existingRep.name || null,
            existingReporterPerformance: perfAudit ? {
                ownMandalPostsThisMonth: perfAudit.ownMandalPostsThisMonth,
                totalPostsThisMonth: perfAudit.totalPostsThisMonth,
                meetsBenchmark: perfAudit.meetsBenchmark,
                shortfall: perfAudit.shortfall
            } : null,
            status: finalStatus,
            state: resolvedStateCode,
            language: resolvedLanguage,
            subDistrictLabel: locale.subDistrictLabel
        };
    }

    // Send notification email to admin (for non-conflict / auto-approved cases)
    await sendReporterApplicationEmail(
        { 
            ...data, 
            fullName: finalFullName, 
            fatherName: finalFatherName, 
            phone: clean10, 
            address: finalAddress, 
            interestedArea: finalInterestedArea, 
            education: finalEducation, 
            currentOrg: finalCurrentOrg, 
            state: resolvedStateCode,
            district: trimmedDistrict, 
            mandal: trimmedMandal, 
            userId 
        },
        shouldAutoApprove,
        isPreviouslyDowngraded,
        finalStatus,
        { isConflict, existingReporterName: existingRep?.name, existingReporterPhone: existingRep?.phone },
        undefined,
        isInactivityAutoApproved && existingRep
            ? {
                existingReporterName: existingRep.name,
                existingReporterPhone: existingRep.phone,
                daysSinceLastPost: primaryInactiveDays ?? REPORTER_INACTIVITY_OVERRIDE_DAYS
            }
            : undefined
    );

    return { 
        success: true, 
        autoApproved: shouldAutoApprove, 
        inactivityAutoApproved: isInactivityAutoApproved,
        isPreviouslyDowngraded,
        isConflict,
        existingReporterName: existingRep?.name || null,
        status: finalStatus,
        state: resolvedStateCode,
        language: resolvedLanguage,
        subDistrictLabel: locale.subDistrictLabel
    };
});

/**
 * Background Trigger: Auto-approve newly created reporter applications
 * Catches direct Firestore additions (from web, scripts, or client fallback)
 */
export const onReporterApplicationCreated = onDocumentCreated({
    document: "reporter_applications/{appId}",
    region: REGION,
    secrets: ["EMAIL_USER", "EMAIL_PASS"]
}, async (event) => {
    const data = event.data?.data();
    if (!data) return;

    const appId = event.params.appId;
    const applicantName = data.fullName || data.name || "No Name";
    const rawPhone = String(data.phone || data.phoneNumber || data.mobile || "").trim();
    const clean10 = rawPhone.replace(/\D/g, '').slice(-10);

    let district = String(data.district || data.selectedDistrict || data.assignedDistrict || data.state_district || data.stateDistrict || "").trim();
    let mandal = String(data.mandal || data.selectedMandal || data.assignedMandal || data.mandalam || "").trim();
    let userId = String(data.userId || data.uid || data.user_id || "").trim();
    let rawStatus = String(data.status || "").trim().toUpperCase();

    // Guard: If application is already approved / joined (e.g. by submitReporterApplication), skip duplicate execution!
    if (data.autoApproved === true || rawStatus === "JOINED" || rawStatus === "APPROVED" || rawStatus === "REJECTED") {
        console.log(`[REPORTER_APP_TRIGGER] Application ${appId} is already in state '${rawStatus}' (autoApproved: ${data.autoApproved}). Skipping duplicate trigger execution.`);
        return;
    }

    // 1. If userId is missing, search users collection by phone
    let userDocData: any = null;
    if (!userId && clean10.length === 10) {
        const phoneFormats = [`+91${clean10}`, clean10, `0${clean10}`, `91${clean10}`];
        for (const fmt of phoneFormats) {
            const uQuery = await db.collection('users').where('phone', '==', fmt).limit(1).get();
            if (!uQuery.empty) {
                const uDoc = uQuery.docs[0];
                userId = uDoc.id;
                userDocData = uDoc.data();
                break;
            }
        }
    }

    if (userId && !userDocData) {
        const uDoc = await db.collection('users').doc(userId).get();
        if (uDoc.exists) userDocData = uDoc.data();
    }

    // Permanent blocklist enforcement for direct Firestore writes (Android/Web fallback path)
    const appEmail = normalizeEmailForBlockId(data.email || userDocData?.email);
    const isUserFlagBlocked = Boolean(
        userDocData?.permanentlyBlocked === true ||
        userDocData?.banned === true ||
        userDocData?.suspendedByAdmin === true
    );
    const blockMatch = await findBlockedReporterEntry({
        uid: userId,
        phone: clean10 || userDocData?.phone,
        email: appEmail
    });
    if (isUserFlagBlocked || blockMatch) {
        console.warn(`[REPORTER_APP_TRIGGER] 🚫 Rejecting blocked application ${appId} (uid=${userId}, phone=${clean10}, match=${blockMatch?.matchType || 'user_flag'})`);
        await event.data?.ref.update({
            status: "REJECTED",
            autoApproved: false,
            isBlocked: true,
            blockedMatchType: blockMatch?.matchType || "user_flag",
            blockedReason: blockMatch?.reason || "BLOCKED_BY_ADMIN",
            rejectedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        return;
    }

    // 2. If district or mandal is missing in application, try resolving from user document
    if ((!district || !mandal) && userDocData) {
        if (!district) district = String(userDocData.district || "").trim();
        if (!mandal) mandal = String(userDocData.assignedMandal || userDocData.mandal || "").trim();
    }

    // 3. Smart extraction from address/interestedArea/profile if still missing
    if (!district || !mandal) {
        const extracted = extractDistrictAndMandal(data.address, data.interestedArea, userDocData?.district || district, userDocData?.address);
        if (!district) district = extracted.district;
        if (!mandal) mandal = extracted.mandal;
    }

    const resolvedStateCode: StateCode = resolveStateCode(
        data.stateCode || data.state || userDocData?.stateCode || userDocData?.state,
        district || userDocData?.district
    ) || 'TS';
    const resolvedLanguage: LanguageCode = validateLanguageForState(
        resolvedStateCode,
        data.language || userDocData?.language
    );
    const locale = getReporterApplicationLocale(resolvedStateCode, resolvedLanguage, district);

    if (resolvedStateCode !== 'AP' && resolvedStateCode !== 'TS' && district) {
        const canonical = resolveExpansionDistrict(district, resolvedStateCode);
        if (canonical) district = canonical.district;
    }

    // Check if application has all mandatory fields completed
    const isApplicationComplete = Boolean(
        applicantName.length >= 3 &&
        applicantName !== "No Name" &&
        clean10.length === 10 &&
        /^[6-9]\d{9}$/.test(clean10) &&
        district &&
        mandal
    );

    if (!isApplicationComplete) {
        console.warn(`[REPORTER_APP_TRIGGER] ⚠️ Application ${appId} is incomplete (name: '${applicantName}', phone: '${clean10}', state: '${resolvedStateCode}', dist: '${district}', mandal: '${mandal}'). Flagging as INCOMPLETE and skipping auto-approval.`);
        await event.data?.ref.update({
            status: "INCOMPLETE",
            autoApproved: false,
            state: resolvedStateCode,
            stateCode: resolvedStateCode,
            language: resolvedLanguage,
            incompleteReason: locale.incompleteReason
        });
        return;
    }

    // Check if user was previously downgraded/suspended
    let isPreviouslyDowngraded = data.previouslyDowngraded === true || data.isReapplication === true;
    if (!isPreviouslyDowngraded && userDocData) {
        if (userDocData.previouslyDowngraded === true || userDocData.suspended === true || userDocData.downgradedReason === "INACTIVITY") {
            isPreviouslyDowngraded = true;
        }
    }

    // Check state-aware vacancy for mandal/tehsil/taluka in users collection
    let vacancyResult: MandalVacancyResult = { vacant: false };
    if (district && mandal) {
        vacancyResult = await checkMandalVacancy(district, mandal, userId, resolvedStateCode);
    }
    const vacant = vacancyResult.vacant;
    const canApproveDueToInactivity = vacancyResult.canApproveDueToInactivity === true;
    const existingRep = vacancyResult.existingReporter;

    // Determine auto-approval eligibility
    const canAutoApprove = Boolean(district && mandal && userId && !isPreviouslyDowngraded && (vacant || canApproveDueToInactivity));
    const isInactivityAutoApproved = Boolean(canAutoApprove && !vacant && canApproveDueToInactivity);
    const isConflict = Boolean(district && mandal && !vacant && !canApproveDueToInactivity);
    const primaryInactiveDays = vacancyResult.inactiveExistingReporters?.[0]?.daysInactive ?? null;

    console.log(`[REPORTER_APP_TRIGGER] 📋 Processing ${appId} for ${applicantName} (state: '${resolvedStateCode}', dist: '${district}', mandal: '${mandal}', userId: '${userId}', canAutoApprove: ${canAutoApprove}, isInactivityAutoApproved: ${isInactivityAutoApproved}, isConflict: ${isConflict})`);

    if (canAutoApprove) {
        console.log(`[REPORTER_APP_TRIGGER] ✅ Area ${mandal} (${resolvedStateCode}) eligible for auto-approval (vacant=${vacant}, inactivityOverride=${isInactivityAutoApproved}). Approving application ${appId}...`);

        // Update application document
        await event.data?.ref.update({
            status: "JOINED",
            autoApproved: true,
            inactivityAutoApproved: isInactivityAutoApproved,
            isConflict: false,
            state: resolvedStateCode,
            stateCode: resolvedStateCode,
            language: resolvedLanguage,
            district,
            mandal,
            userId,
            existingReporterName: isInactivityAutoApproved ? (existingRep?.name || null) : null,
            existingReporterPhone: isInactivityAutoApproved ? (existingRep?.phone || null) : null,
            existingReporterId: isInactivityAutoApproved ? (existingRep?.id || null) : null,
            existingReporterInactiveDays: isInactivityAutoApproved ? primaryInactiveDays : null,
            emailSentToAdmin: true,
            approvedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        // Promote user to REPORTER
        await promoteUserToReporter(
            userId,
            applicantName,
            rawPhone || userDocData?.phone || "",
            district,
            mandal,
            isInactivityAutoApproved ? "AUTO_APPROVAL_TRIGGER_INACTIVITY_5D" : "AUTO_APPROVAL_TRIGGER",
            { stateCode: resolvedStateCode, language: resolvedLanguage }
        );

        if (isInactivityAutoApproved) {
            await dispatchInactivityAutoApprovalNotices(
                vacancyResult,
                userId,
                applicantName,
                rawPhone || userDocData?.phone || "",
                district,
                mandal,
                resolvedStateCode
            );
        }

        // Send notification email to admin
        await sendReporterApplicationEmail(
            { ...data, state: resolvedStateCode, district, mandal, fullName: applicantName, phone: rawPhone, userId },
            true,
            false,
            "JOINED",
            undefined,
            undefined,
            isInactivityAutoApproved && existingRep
                ? {
                    existingReporterName: existingRep.name,
                    existingReporterPhone: existingRep.phone,
                    daysSinceLastPost: primaryInactiveDays ?? REPORTER_INACTIVITY_OVERRIDE_DAYS
                }
                : undefined
        );
    } else if (isConflict) {
        console.log(`[REPORTER_APP_TRIGGER] ⚠️ Area ${mandal} in ${district} (${resolvedStateCode}) is occupied by ${existingRep?.name}. Auditing existing reporter performance...`);

        let perfAudit: ReporterPerformanceAudit | undefined;
        if (existingRep?.id) {
            try {
                perfAudit = await auditExistingReporterPerformance(
                    existingRep.id,
                    existingRep.name || "Reporter",
                    district,
                    mandal
                );

                if (!perfAudit.meetsBenchmark) {
                    await alertExistingReporterOfChallenger(
                        existingRep.id,
                        existingRep.name || "Reporter",
                        district,
                        mandal,
                        applicantName,
                        perfAudit
                    );
                }
            } catch (auditErr: any) {
                console.error("[REPORTER_APP_TRIGGER] Audit error:", auditErr.message);
            }
        }

        await event.data?.ref.update({
            state: resolvedStateCode,
            stateCode: resolvedStateCode,
            language: resolvedLanguage,
            district,
            mandal,
            userId: userId || null,
            status: "PENDING",
            isConflict: true,
            emailSentToAdmin: true,
            existingReporterName: existingRep?.name || null,
            existingReporterPhone: existingRep?.phone || null,
            existingReporterId: existingRep?.id || null,
            existingReporterPerformance: perfAudit ? {
                totalPostsThisMonth: perfAudit.totalPostsThisMonth,
                ownMandalPostsThisMonth: perfAudit.ownMandalPostsThisMonth,
                meetsBenchmark: perfAudit.meetsBenchmark,
                shortfall: perfAudit.shortfall,
                daysSinceLastPost: perfAudit.daysSinceLastPost
            } : null
        });

        if (userId) {
            await notifyApplicantOfConflict(
                userId,
                applicantName,
                district,
                mandal,
                existingRep?.name || locale.defaultReporterLabel,
                resolvedStateCode,
                resolvedLanguage
            );
        }

        // Send email alert to admin with performance audit attached
        await sendReporterApplicationEmail(
            { ...data, state: resolvedStateCode, district, mandal, fullName: applicantName, phone: rawPhone, userId },
            false,
            isPreviouslyDowngraded,
            "PENDING",
            { isConflict: true, existingReporterName: existingRep?.name, existingReporterPhone: existingRep?.phone },
            perfAudit
        );
    } else {
        // Missing location details or user account
        console.log(`[REPORTER_APP_TRIGGER] ℹ️ Application ${appId} kept PENDING for manual admin review (Missing dist/mandal/userId or prev downgraded).`);

        if (district || mandal || userId) {
            await event.data?.ref.update({
                state: resolvedStateCode,
                stateCode: resolvedStateCode,
                language: resolvedLanguage,
                district: district || data.district || "",
                mandal: mandal || data.mandal || "",
                userId: userId || data.userId || null,
                emailSentToAdmin: true
            });
        }

        // ALWAYS SEND EMAIL TO ADMIN SO YOU NEVER MISS ANY APPLICANT!
        await sendReporterApplicationEmail(
            { ...data, state: resolvedStateCode, district: district || "N/A", mandal: mandal || "N/A", fullName: applicantName, phone: rawPhone, userId },
            false,
            isPreviouslyDowngraded,
            rawStatus === "JOINED" ? "JOINED" : "PENDING"
        );
    }
});

/**
 * Helper to verify Admin Bearer token for HTTP endpoints
 */
async function verifyHttpAdminAuth(req: any): Promise<boolean> {
    try {
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            const idToken = authHeader.split('Bearer ')[1].trim();
            const decoded = await admin.auth().verifyIdToken(idToken);
            const userDoc = await db.collection('users').doc(decoded.uid).get();
            const role = String(userDoc.data()?.role || '').toUpperCase();
            return ['ADMIN', 'EDITOR', '5', '5.0', '7', '7.0'].includes(role);
        }
        return false;
    } catch {
        return false;
    }
}

/**
 * Callable function to scan and auto-approve existing pending reporter applications whose mandals are vacant.
 */
export const autoApproveAllPendingApplications = onCall({ secrets: ["EMAIL_USER", "EMAIL_PASS"] }, async (request) => {
    const auth = request.auth;
    if (!auth || !auth.uid) {
        throw new HttpsError('unauthenticated', 'మీరు లాగిన్ అవ్వాలి.');
    }
    const adminDoc = await db.collection('users').doc(auth.uid).get();
    const role = String(adminDoc.data()?.role || '').toUpperCase();
    if (!['ADMIN', 'EDITOR', '5', '5.0', '7', '7.0'].includes(role)) {
        throw new HttpsError('permission-denied', 'అడ్మిన్లకు మాత్రమే ఈ అనుమతి ఉంది.');
    }
    return await executeAutoApprovePendingBackfill();
});

/**
 * Core helper to deduplicate reporter applications in the database (keeping the newest one).
 */
export async function executeCleanDuplicateApplications(): Promise<{ deletedCount: number }> {
    const snapshot = await db.collection('reporter_applications').limit(1500).get();
    const allDocs = snapshot.docs;

    const groups = new Map<string, admin.firestore.QueryDocumentSnapshot[]>();
    for (const doc of allDocs) {
        const data = doc.data();
        const phone = String(data.phone || data.phoneNumber || "");
        const digits = phone.replace(/\D/g, "");
        const clean10 = digits.length >= 10 ? digits.slice(-10) : "";
        const email = String(data.email || "").trim().toLowerCase();
        const userId = String(data.userId || "").trim();

        const key = clean10 ? `phone:${clean10}` : (email ? `email:${email}` : (userId ? `user:${userId}` : null));
        if (key) {
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key)!.push(doc);
        }
    }

    const docsToDelete: admin.firestore.DocumentReference[] = [];
    for (const [_, docs] of groups) {
        if (docs.length > 1) {
            const sortedDocs = docs.sort((a, b) => {
                const tsA = a.data().timestamp?.toMillis?.() || a.data().timestamp?.toDate?.()?.getTime?.() || (typeof a.data().timestamp === 'number' ? a.data().timestamp : 0);
                const tsB = b.data().timestamp?.toMillis?.() || b.data().timestamp?.toDate?.()?.getTime?.() || (typeof b.data().timestamp === 'number' ? b.data().timestamp : 0);
                return tsB - tsA;
            });
            for (let i = 1; i < sortedDocs.length; i++) {
                docsToDelete.push(sortedDocs[i].ref);
            }
        }
    }

    let deletedCount = 0;
    for (let i = 0; i < docsToDelete.length; i += 400) {
        const batch = db.batch();
        const chunk = docsToDelete.slice(i, i + 400);
        for (const ref of chunk) {
            batch.delete(ref);
        }
        await batch.commit();
        deletedCount += chunk.length;
    }
    console.log(`[CLEAN_DUPLICATE_APPS] Deleted ${deletedCount} duplicate applications.`);
    return { deletedCount };
}

/**
 * Callable function to clean duplicate reporter applications on demand (Admin only).
 */
export const cleanDuplicateApplications = onCall(async (request) => {
    const auth = request.auth;
    if (!auth || !auth.uid) {
        throw new HttpsError('unauthenticated', 'మీరు లాగిన్ అవ్వాలి.');
    }
    const adminDoc = await db.collection('users').doc(auth.uid).get();
    const role = String(adminDoc.data()?.role || '').toUpperCase();
    if (!['ADMIN', 'EDITOR', '5', '5.0', '7', '7.0'].includes(role)) {
        throw new HttpsError('permission-denied', 'అడ్మిన్లకు మాత్రమే ఈ అనుమతి ఉంది.');
    }
    return await executeCleanDuplicateApplications();
});

/**
 * Core helper to safely delete expired pending applications older than 10 days.
 */
export async function executeCleanupExpiredApplications(): Promise<{ deletedCount: number }> {
    const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;
    const tenDaysAgo = new Date(Date.now() - TEN_DAYS_MS);

    let snapshotDocs: admin.firestore.QueryDocumentSnapshot[] = [];
    try {
        const snapshot = await db.collection('reporter_applications')
            .where('status', '==', 'PENDING')
            .where('timestamp', '<', tenDaysAgo)
            .get();
        snapshotDocs = snapshot.docs;
    } catch (e: any) {
        console.warn(`[CLEANUP_WARN] Index query failed, using in-memory filter: ${e.message}`);
        const pendingSnap = await db.collection('reporter_applications')
            .where('status', '==', 'PENDING')
            .limit(500)
            .get();
        const cutoffMs = tenDaysAgo.getTime();
        snapshotDocs = pendingSnap.docs.filter(d => {
            const data = d.data();
            const ts = data.timestamp?.toMillis?.() || data.timestamp?.toDate?.()?.getTime?.() || (typeof data.timestamp === 'number' ? data.timestamp : 0);
            return ts > 0 && ts < cutoffMs;
        });
    }

    let deletedCount = 0;
    for (let i = 0; i < snapshotDocs.length; i += 400) {
        const batch = db.batch();
        const chunk = snapshotDocs.slice(i, i + 400);
        for (const doc of chunk) {
            batch.delete(doc.ref);
        }
        await batch.commit();
        deletedCount += chunk.length;
    }
    console.log(`[CLEANUP_EXPIRED_APPS] Deleted ${deletedCount} expired pending applications.`);
    return { deletedCount };
}

/**
 * Scheduled job running daily at 02:00 AM IST to clean up expired unapproved applications and duplicates.
 */
export const cleanupExpiredReporterApplications = onSchedule({
    schedule: "0 2 * * *",
    timeZone: "Asia/Kolkata",
    memory: "256MiB",
    timeoutSeconds: 300
}, async () => {
    await executeCleanupExpiredApplications();
    await executeCleanDuplicateApplications();
});

/**
 * HTTP endpoint to trigger the backfill scan directly and return execution summary (Admin Token Required).
 */
export const runAutoApprovePendingBackfill = onRequest({ secrets: ["EMAIL_USER", "EMAIL_PASS"], region: REGION }, async (req, res) => {
    if (!(await verifyHttpAdminAuth(req))) {
        res.status(403).json({ error: "Forbidden: Admin Bearer token required" });
        return;
    }
    try {
        if (req.query.getAllActiveReporters) {
            const snap = await db.collection('users')
                .where('role', 'in', ['REPORTER', 2, 2.0, '2'])
                .get();
            const list = snap.docs.map(d => {
                const u = d.data();
                return {
                    id: d.id,
                    name: u.name || u.fullName || "N/A",
                    phone: u.phone || u.phoneNumber || "N/A",
                    district: u.district || "N/A",
                    mandal: u.assignedMandal || u.mandal || "N/A",
                    suspended: u.suspended === true,
                    promotedAt: u.promotedAt || null,
                    lastPostTimestamp: u.lastPostTimestamp || null
                };
            });
            res.status(200).json({ count: list.length, reporters: list });
            return;
        }
        if (req.query.scanUsersDuplicates) {
            const snap = await db.collection('users').get();
            const phoneMap: { [phone: string]: any[] } = {};
            for (const doc of snap.docs) {
                const u = doc.data();
                const rawPhone = String(u.phone || u.phoneNumber || "").trim();
                const clean10 = rawPhone.replace(/\D/g, '').slice(-10);
                if (clean10.length === 10) {
                    if (!phoneMap[clean10]) phoneMap[clean10] = [];
                    phoneMap[clean10].push({ id: doc.id, phone: rawPhone, name: u.name, role: u.role, createdAt: u.createdAt || u.joinedAt || null });
                }
            }
            const duplicates = Object.keys(phoneMap).filter(k => phoneMap[k].length > 1).map(k => ({ phone: k, count: phoneMap[k].length, accounts: phoneMap[k] }));
            res.status(200).json({ totalUsers: snap.size, duplicateGroupsCount: duplicates.length, duplicates });
            return;
        }
        if (req.query.july25Cleanup) {
            const dryRun = req.query.dryRun === "true";
            const result = await executeJuly25ApprovalAndCleanup(dryRun);
            res.status(200).json({ mode: dryRun ? "DRY_RUN" : "LIVE_APPLIED", ...result });
            return;
        }
        if (req.query.inspect) {
            if (req.query.phone) {
                const clean10 = String(req.query.phone).replace(/\D/g, '').slice(-10);
                const phoneFormats = [`+91${clean10}`, clean10, `0${clean10}`, `91${clean10}`];
                const usersFound: any[] = [];
                for (const fmt of phoneFormats) {
                    const snap = await db.collection('users').where('phone', '==', fmt).get();
                    snap.docs.forEach(d => usersFound.push({ id: d.id, ...d.data() }));
                }
                res.status(200).json({ count: usersFound.length, users: usersFound });
                return;
            }
            if (req.query.docId) {
                const docSnap = await db.collection('reporter_applications').doc(String(req.query.docId)).get();
                res.status(200).json({ id: docSnap.id, ...docSnap.data() });
                return;
            }
            if (req.query.checkVacancy) {
                const dist = String(req.query.dist || "");
                const mandal = String(req.query.mandal || "");
                const snap = await db.collection('users')
                    .where('role', 'in', ['REPORTER', 2, 2.0, '2'])
                    .where('district', '==', dist)
                    .where('assignedMandal', '==', mandal)
                    .get();
                const reporters = snap.docs.map(d => ({ id: d.id, name: d.data().name, phone: d.data().phone, mandal: d.data().assignedMandal }));
                res.status(200).json({ district: dist, mandal: mandal, count: reporters.length, reporters });
                return;
            }
            const snap = await db.collection('reporter_applications')
                .orderBy('timestamp', 'desc')
                .limit(20)
                .get();
            const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            res.status(200).json({ count: docs.length, docs });
            return;
        }
        const result = await executeAutoApprovePendingBackfill();
        res.status(200).json(result);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

async function executeAutoApprovePendingBackfill() {
    console.log("[AUTO_APPROVE_ALL] 🚀 Starting scan of all applications in reporter_applications...");
    const allAppsSnap = await db.collection('reporter_applications').get();

    let totalPending = 0;
    let approvedCount = 0;
    let skippedCount = 0;
    const approvedList: any[] = [];
    const skippedList: any[] = [];

    for (const doc of allAppsSnap.docs) {
        const data = doc.data();
        const rawStatus = String(data.status || "").trim().toUpperCase();
        
        // Skip already finalized applications
        if (rawStatus === "JOINED" || rawStatus === "APPROVED" || rawStatus === "REJECTED") {
            continue;
        }

        totalPending++;
        const applicantName = data.fullName || data.name || "No Name";
        const rawPhone = String(data.phone || data.phoneNumber || data.mobile || "").trim();
        const clean10 = rawPhone.replace(/\D/g, '').slice(-10);

        let district = String(data.district || data.selectedDistrict || data.assignedDistrict || data.state_district || data.stateDistrict || "").trim();
        let mandal = String(data.mandal || data.selectedMandal || data.assignedMandal || data.mandalam || "").trim();
        let userId = String(data.userId || data.uid || data.user_id || "").trim();

        // 1. If userId is missing, search users collection by phone number
        let userDocData: any = null;
        if (!userId && clean10.length === 10) {
            const phoneFormats = [`+91${clean10}`, clean10, `0${clean10}`, `91${clean10}`];
            for (const fmt of phoneFormats) {
                const uQuery = await db.collection('users').where('phone', '==', fmt).limit(1).get();
                if (!uQuery.empty) {
                    const uDoc = uQuery.docs[0];
                    userId = uDoc.id;
                    userDocData = uDoc.data();
                    break;
                }
            }
        }

        // If we have userId, fetch user profile if not already fetched
        if (userId && !userDocData) {
            const uDoc = await db.collection('users').doc(userId).get();
            if (uDoc.exists) {
                userDocData = uDoc.data();
            }
        }

        // 2. If district or mandal is missing in application, try resolving from user document
        if ((!district || !mandal) && userDocData) {
            if (!district) district = String(userDocData.district || "").trim();
            if (!mandal) mandal = String(userDocData.assignedMandal || userDocData.mandal || "").trim();
        }

        // 3. Smart extraction from address/interestedArea/profile if still missing
        if (!district || !mandal) {
            const extracted = extractDistrictAndMandal(data.address, data.interestedArea, userDocData?.district || district, userDocData?.address);
            if (!district) district = extracted.district;
            if (!mandal) mandal = extracted.mandal;
        }

        // If still missing district/mandal or userId, log reason
        if (!district || !mandal) {
            skippedCount++;
            skippedList.push({ 
                id: doc.id, 
                name: applicantName, 
                phone: rawPhone,
                reason: `Missing district/mandal (Found: district='${district}', mandal='${mandal}')` 
            });
            continue;
        }

        if (!userId) {
            skippedCount++;
            skippedList.push({ 
                id: doc.id, 
                name: applicantName, 
                phone: rawPhone,
                district, 
                mandal, 
                reason: "No matching user account found in users collection" 
            });
            continue;
        }

        // 3. Check if user is permanently blocked
        const backfillBlockMatch = await findBlockedReporterEntry({
            uid: userId,
            phone: clean10 || userDocData?.phone,
            email: data.email || userDocData?.email
        });
        if (
            userDocData?.permanentlyBlocked === true ||
            userDocData?.banned === true ||
            userDocData?.suspendedByAdmin === true ||
            backfillBlockMatch
        ) {
            skippedCount++;
            skippedList.push({
                id: doc.id,
                name: applicantName,
                phone: rawPhone,
                district,
                mandal,
                reason: `Applicant is permanently blocked (${backfillBlockMatch?.matchType || 'user_flag'})`
            });
            continue;
        }

        // 3b. Check if user was previously downgraded or suspended
        if (
            userDocData?.previouslyDowngraded === true || 
            userDocData?.suspended === true || 
            userDocData?.downgradedReason === "INACTIVITY" ||
            data.previouslyDowngraded === true ||
            data.isReapplication === true
        ) {
            skippedCount++;
            skippedList.push({ 
                id: doc.id, 
                name: applicantName, 
                phone: rawPhone,
                district, 
                mandal, 
                reason: "Applicant was previously downgraded/suspended (manual admin review required)" 
            });
            continue;
        }

        // 4. Check if mandal is vacant OR existing reporter(s) have no posts for 5+ days
        const resolvedStateCode: StateCode = resolveStateCode(
            data.stateCode || data.state || userDocData?.stateCode || userDocData?.state,
            district || userDocData?.district
        ) || 'TS';
        const resolvedLanguage: LanguageCode = validateLanguageForState(
            resolvedStateCode,
            data.language || userDocData?.language
        );
        const vacancyResult = await checkMandalVacancy(district, mandal, userId, resolvedStateCode);
        const isEligibleForApproval = vacancyResult.vacant || vacancyResult.canApproveDueToInactivity === true;
        if (!isEligibleForApproval) {
            skippedCount++;
            skippedList.push({ 
                id: doc.id, 
                name: applicantName, 
                phone: rawPhone,
                district, 
                mandal, 
                reason: `Mandal (${district} - ${mandal}) is already occupied by an active reporter` 
            });
            continue;
        }

        const isInactivityAutoApproved = !vacancyResult.vacant && vacancyResult.canApproveDueToInactivity === true;
        const primaryInactiveDays = vacancyResult.inactiveExistingReporters?.[0]?.daysInactive ?? null;

        // 5. Auto approve!
        await doc.ref.update({
            status: "JOINED",
            autoApproved: true,
            inactivityAutoApproved: isInactivityAutoApproved,
            isConflict: false,
            state: resolvedStateCode,
            stateCode: resolvedStateCode,
            language: resolvedLanguage,
            district,
            mandal,
            userId,
            existingReporterInactiveDays: isInactivityAutoApproved ? primaryInactiveDays : null,
            approvedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        await promoteUserToReporter(
            userId,
            applicantName,
            rawPhone || userDocData?.phone || "",
            district,
            mandal,
            isInactivityAutoApproved ? "AUTO_APPROVE_BACKFILL_INACTIVITY_5D" : "AUTO_APPROVE_BACKFILL",
            { stateCode: resolvedStateCode, language: resolvedLanguage }
        );

        if (isInactivityAutoApproved) {
            await dispatchInactivityAutoApprovalNotices(
                vacancyResult,
                userId,
                applicantName,
                rawPhone || userDocData?.phone || "",
                district,
                mandal,
                resolvedStateCode
            );
        }

        // Send notification email to admin
        await sendReporterApplicationEmail(
            { ...data, state: resolvedStateCode, district, mandal, fullName: applicantName, phone: rawPhone, userId },
            true,
            false,
            "JOINED",
            undefined,
            undefined,
            isInactivityAutoApproved && vacancyResult.existingReporter
                ? {
                    existingReporterName: vacancyResult.existingReporter.name,
                    existingReporterPhone: vacancyResult.existingReporter.phone,
                    daysSinceLastPost: primaryInactiveDays ?? REPORTER_INACTIVITY_OVERRIDE_DAYS
                }
                : undefined
        );

        approvedCount++;
        approvedList.push({ id: doc.id, name: applicantName, phone: rawPhone, district, mandal, userId });
    }

    console.log(`[AUTO_APPROVE_ALL] 🏁 Finished: ${approvedCount} approved, ${skippedCount} skipped out of ${totalPending} pending applications.`);
    return {
        success: true,
        totalApplicationsInDb: allAppsSnap.size,
        totalPending,
        approvedCount,
        skippedCount,
        approvedList,
        skippedList
    };
}

async function executeJuly25ApprovalAndCleanup(dryRun: boolean = false) {
    console.log(`[JULY25_CLEANUP] 🚀 Starting July 25+ approval and cleanup (dryRun: ${dryRun})...`);
    const allAppsSnap = await db.collection('reporter_applications').get();

    const JULY_25_MS = new Date('2026-07-25T00:00:00+05:30').getTime(); // 1784917800000

    // Filter applications submitted on or after July 25, 2026
    const eligibleDocs: { id: string; data: any; timeMs: number; cleanPhone: string; key: string }[] = [];

    for (const doc of allAppsSnap.docs) {
        const data = doc.data();
        const ts = data.timestamp;
        let timeMs = 0;
        if (ts && typeof ts.toDate === 'function') {
            timeMs = ts.toDate().getTime();
        } else if (typeof ts === 'number') {
            timeMs = ts > 1e11 ? ts : ts * 1000;
        } else if (ts && typeof ts._seconds === 'number') {
            timeMs = ts._seconds * 1000;
        }

        if (timeMs >= JULY_25_MS) {
            const rawPhone = String(data.phone || data.phoneNumber || data.mobile || "").trim();
            const clean10 = rawPhone.replace(/\D/g, '').slice(-10);
            const userId = String(data.userId || data.uid || "").trim();
            const fullName = String(data.fullName || data.name || "").trim().toLowerCase();
            const groupKey = clean10.length === 10 ? clean10 : (userId || fullName || doc.id);

            eligibleDocs.push({
                id: doc.id,
                data: data,
                timeMs: timeMs,
                cleanPhone: clean10,
                key: groupKey
            });
        }
    }

    console.log(`[JULY25_CLEANUP] Found ${eligibleDocs.length} total applications submitted on or after July 25, 2026.`);

    // Group by unique applicant key
    const groups: { [key: string]: typeof eligibleDocs } = {};
    for (const item of eligibleDocs) {
        if (!groups[item.key]) groups[item.key] = [];
        groups[item.key].push(item);
    }

    const report: {
        uniqueApplicants: number;
        totalApplications: number;
        approved: any[];
        deletedDuplicates: any[];
    } = {
        uniqueApplicants: Object.keys(groups).length,
        totalApplications: eligibleDocs.length,
        approved: [],
        deletedDuplicates: []
    };

    for (const key of Object.keys(groups)) {
        const list = groups[key];
        // Sort newest first
        list.sort((a, b) => b.timeMs - a.timeMs);

        const canonical = list[0];
        const duplicates = list.slice(1);

        const appData = canonical.data;
        const applicantName = appData.fullName || appData.name || "Reporter";
        const rawPhone = String(appData.phone || appData.phoneNumber || appData.mobile || "").trim();
        const clean10 = canonical.cleanPhone;
        let userId = String(appData.userId || appData.uid || "").trim();

        // 1. Find all matching user records by phone and userId
        const matchingUsers: any[] = [];
        if (clean10.length === 10) {
            const phoneFormats = [`+91${clean10}`, clean10, `0${clean10}`, `91${clean10}`];
            for (const fmt of phoneFormats) {
                const uSnap = await db.collection('users').where('phone', '==', fmt).get();
                uSnap.docs.forEach(d => {
                    if (!matchingUsers.some(u => u.id === d.id)) {
                        matchingUsers.push({ id: d.id, ...d.data() });
                    }
                });
            }
        }
        if (userId && !matchingUsers.some(u => u.id === userId)) {
            const uDoc = await db.collection('users').doc(userId).get();
            if (uDoc.exists) matchingUsers.push({ id: uDoc.id, ...uDoc.data() });
        }

        // 2. Resolve District and Mandal
        let district = String(appData.district || appData.selectedDistrict || appData.assignedDistrict || "").trim();
        let mandal = String(appData.mandal || appData.selectedMandal || appData.assignedMandal || appData.mandalam || "").trim();

        if ((!district || !mandal) && matchingUsers.length > 0) {
            const firstU = matchingUsers[0];
            if (!district) district = String(firstU.district || "").trim();
            if (!mandal) mandal = String(firstU.assignedMandal || firstU.mandal || "").trim();
        }

        if (!district || !mandal) {
            const userDist = matchingUsers[0]?.district;
            const userAddr = matchingUsers[0]?.address;
            const extracted = extractDistrictAndMandal(appData.address, appData.interestedArea, userDist || district, userAddr);
            if (!district) district = extracted.district;
            if (!mandal) mandal = extracted.mandal;
        }

        if (!district) district = "తెలంగాణ / ఆంధ్రప్రదేశ్";
        if (!mandal) mandal = "జిల్లా విలేకరి";

        const targetUserId = userId || (matchingUsers.length > 0 ? matchingUsers[0].id : null);

        if (!dryRun) {
            // Update all matching user records to role: REPORTER
            for (const u of matchingUsers) {
                await db.collection('users').doc(u.id).set({
                    role: "REPORTER",
                    district: district,
                    assignedMandal: mandal,
                    mandal: mandal,
                    promotedBy: "ADMIN_BULK_APPROVE_JULY25",
                    agreedToRules: true,
                    suspended: false,
                    warningLevel: 0,
                    promotedAt: admin.firestore.FieldValue.serverTimestamp(),
                    lastPostTimestamp: admin.firestore.FieldValue.serverTimestamp(),
                    name: applicantName || u.name || "Reporter",
                    phone: rawPhone || u.phone || ""
                }, { merge: true });
            }

            // Update canonical application to JOINED
            await db.collection('reporter_applications').doc(canonical.id).update({
                status: "JOINED",
                autoApproved: true,
                district: district,
                mandal: mandal,
                userId: targetUserId,
                approvedAt: admin.firestore.FieldValue.serverTimestamp()
            });

            // Delete older duplicate applications
            for (const dup of duplicates) {
                await db.collection('reporter_applications').doc(dup.id).delete();
            }
        }

        report.approved.push({
            id: canonical.id,
            name: applicantName,
            phone: rawPhone,
            district: district,
            mandal: mandal,
            userId: targetUserId,
            matchedUsersCount: matchingUsers.length
        });

        if (duplicates.length > 0) {
            report.deletedDuplicates.push({
                canonicalId: canonical.id,
                name: applicantName,
                phone: rawPhone,
                deletedCount: duplicates.length,
                deletedIds: duplicates.map(d => d.id)
            });
        }
    }

    console.log(`[JULY25_CLEANUP] 🏁 Finished July 25+ cleanup: Approved ${report.approved.length} unique reporters, Deleted ${report.deletedDuplicates.reduce((acc, d) => acc + d.deletedCount, 0)} duplicate applications.`);
    return report;
}

// Note: Standalone onNewsPostApproved trigger was consolidated into the unified
// onNewsPostCreated / onNewsPostUpdated triggers in news_handler.ts to prevent 5x trigger storms.

/**
 * Helper to reset warning levels and set promotion timestamps when a user is assigned/upgraded/re-joined to REPORTER.
 * Note: Replaced high-overhead onDocumentWritten trigger on users/{userId} with direct synchronous logic
 * to prevent massive Pub/Sub event loops and multi-gigabyte egress costs.
 */
export async function syncUserRoleUpgrade(userId: string, userRef?: admin.firestore.DocumentReference) {
    try {
        const ref = userRef || db.collection('users').doc(userId);
        const nowMs = Date.now();
        await ref.update({
            warningLevel: 0,
            inProbation: false,
            lastWarningDate: admin.firestore.FieldValue.delete(),
            previouslyDowngraded: false,
            suspended: false,
            downgradedReason: admin.firestore.FieldValue.delete(),
            downgradedAt: admin.firestore.FieldValue.delete(),
            promotedAt: nowMs,
            rejoinedAt: nowMs,
            'reporterActivity.inactivityStage': 'ACTIVE',
            'reporterActivity.lastReminderStage': null
        });

        // Also sync any SUSPENDED applications back to JOINED
        const appSnap = await db.collection('reporter_applications')
            .where('userId', '==', userId)
            .where('status', '==', 'SUSPENDED')
            .get();
        for (const doc of appSnap.docs) {
            await doc.ref.update({
                status: 'JOINED',
                rejoinedAt: admin.firestore.FieldValue.serverTimestamp()
            });
        }
    } catch (err: any) {
        console.warn(`[ROLE_UPGRADE_SYNC_WARN] ${userId}:`, err.message);
    }
}

/**
 * Mass re-activation of all reporters who were mistakenly demoted to subscribers.
 * Restores role: "REPORTER", sets 10-day fresh grace period, resets warning levels,
 * updates application records, and sends Telugu notification message + FCM push.
 */
export async function executeReactivateFalselyDemotedReporters(dryRun: boolean = false) {
    console.log(`[REACTIVATE_REPORTERS] 🚀 Starting scan of falsely demoted reporters (dryRun: ${dryRun})...`);

    const usersSnap = await db.collection('users').get();
    const appsSnap = await db.collection('reporter_applications').get();

    // Map applications by clean phone and by userId
    const appsByUser: { [userId: string]: any[] } = {};
    const appsByPhone: { [phone: string]: any[] } = {};

    for (const doc of appsSnap.docs) {
        const data = { id: doc.id, ...doc.data() } as any;
        const uId = String(data.userId || data.uid || "").trim();
        if (uId) {
            if (!appsByUser[uId]) appsByUser[uId] = [];
            appsByUser[uId].push(data);
        }
        const rawPhone = String(data.phone || data.phoneNumber || data.mobile || "").trim();
        const clean10 = rawPhone.replace(/\D/g, '').slice(-10);
        if (clean10.length === 10) {
            if (!appsByPhone[clean10]) appsByPhone[clean10] = [];
            appsByPhone[clean10].push(data);
        }
    }

    const reactivatedList: any[] = [];
    const seniorRoles = ['ADMIN', 'EDITOR', 'REGIONAL_INCHARGE', 'STAFF_REPORTER', '5', '7', 5, 7];

    for (const doc of usersSnap.docs) {
        const u = doc.data();
        const userId = doc.id;
        const currentRole = String(u.role || '').toUpperCase();

        // Skip senior roles (Admin, Editor, Staff Reporter, etc.)
        if (seniorRoles.includes(currentRole) || seniorRoles.includes(u.role)) {
            continue;
        }

        // Skip manually suspended, permanently blocked, or demoted users
        if (
            u.suspended === true ||
            u.downgradedReason === 'MANUAL_ADMIN_ACTION' ||
            u.suspendedByAdmin === true ||
            u.permanentlyBlocked === true ||
            u.banned === true
        ) {
            console.log(`[REACTIVATE_REPORTERS] Skipping manually suspended/blocked/demoted user ${userId}`);
            continue;
        }

        // Check if user is currently active as reporter
        const isActiveReporter = ['REPORTER', '2', '2.0'].includes(currentRole) || u.role === 2 || u.role === 2.0;

        // Check if user has demoted / suspended / inactive marker
        const isMarkedDemoted = u.previouslyDowngraded === true || 
            u.downgradedReason === "INACTIVITY" || 
            u.suspended === true || 
            u.downgradedAt != null;

        // Check matching applications
        const clean10 = String(u.phone || '').replace(/\D/g, '').slice(-10);
        const userApps = appsByUser[userId] || (clean10.length === 10 ? appsByPhone[clean10] : []) || [];
        const hasJoinedOrSuspendedApp = userApps.some((a: any) => 
            a.status === 'JOINED' || a.status === 'SUSPENDED' || a.status === 'APPROVED' || a.autoApproved === true || userApps.length > 0
        );

        // Check if user has mandal/district or any reporter traces
        const hasReporterTraces = Boolean(
            u.assignedMandal || 
            u.mandal || 
            u.district || 
            u.points > 0 || 
            u.promotedAt || 
            u.promotedBy || 
            userApps.length > 0 ||
            u.isReporter === true ||
            isMarkedDemoted
        );

        const shouldReactivate = !isActiveReporter && (isMarkedDemoted || hasJoinedOrSuspendedApp || hasReporterTraces);

        if (!shouldReactivate) {
            continue;
        }

        // Resolve District and Mandal
        let district = String(u.district || "").trim();
        let mandal = String(u.assignedMandal || u.mandal || "").trim();

        if ((!district || !mandal) && userApps.length > 0) {
            const firstApp = userApps[0];
            if (!district) district = String(firstApp.district || firstApp.selectedDistrict || "").trim();
            if (!mandal) mandal = String(firstApp.mandal || firstApp.assignedMandal || firstApp.selectedMandal || "").trim();
        }

        if (!district || !mandal) {
            const extracted = extractDistrictAndMandal(u.address, "", district, u.address);
            if (!district) district = extracted.district || "తెలంగాణ / ఆంధ్రప్రదేశ్";
            if (!mandal) mandal = extracted.mandal || "జిల్లా విలేకరి";
        }

        const name = u.name || userApps[0]?.fullName || userApps[0]?.name || "విలేకరి";
        const phone = u.phone || userApps[0]?.phone || "";

        if (!dryRun) {
            // 1. Update user document to active REPORTER with fresh grace period
            await db.collection('users').doc(userId).set({
                role: "REPORTER",
                district: district,
                assignedMandal: mandal,
                mandal: mandal,
                warningLevel: 0,
                inProbation: false,
                previouslyDowngraded: false,
                suspended: false,
                downgradedReason: admin.firestore.FieldValue.delete(),
                downgradedAt: admin.firestore.FieldValue.delete(),
                lastWarningDate: admin.firestore.FieldValue.delete(),
                promotedAt: admin.firestore.FieldValue.serverTimestamp(),
                lastPostTimestamp: admin.firestore.FieldValue.serverTimestamp(),
                rejoinedAt: admin.firestore.FieldValue.serverTimestamp(),
                promotedBy: u.promotedBy || "SYSTEM_RESTORE"
            }, { merge: true });

            // Clean false inactivity warning/demotion messages
            await cleanFalseInactivityMessagesForUser(userId);

            // 2. Update matching reporter_applications
            for (const app of userApps) {
                await db.collection('reporter_applications').doc(app.id).update({
                    status: "JOINED",
                    rejoinedAt: admin.firestore.FieldValue.serverTimestamp(),
                    district: district,
                    mandal: mandal,
                    userId: userId
                });
            }

            // 3. Send Encouraging Telugu Restoration Message & Push Notification
            const title = "అల్ఫా న్యూస్ రిపోర్టర్ హోదా తిరిగి ప్రారంభించబడింది! 🌟";
            const body = `నమస్కారం ${name}! సాంకేతిక కారణాల వల్ల నిలిచిపోయిన మీ రిపోర్టర్ హోదా తిరిగి విజయవంతంగా ప్రారంభించబడింది. శుభాకాంక్షలు! నేటి నుంచే మీ మండల తాజా వార్తలను ఉత్సాహంగా Alfa News లో పోస్ట్ చేయండి.`;
            
            const msgTimestamp = admin.firestore.FieldValue.serverTimestamp();
            
            // Inbox message
            await db.collection('users').doc(userId).collection('messages').add({
                title,
                body,
                senderId: "SYSTEM_ADMIN",
                senderName: "AlfaNews Editorial Desk",
                read: false,
                isAutomated: true,
                timestamp: msgTimestamp,
                importance: "NORMAL",
                type: "RESTORATION"
            });

            // Reporter conversation thread
            try {
                await db.collection('reporter_conversations').doc(userId).collection('messages').add({
                    senderId: "SYSTEM_ADMIN",
                    senderName: "AlfaNews Editorial Desk",
                    senderRole: "ADMIN",
                    text: `🎉 [${title}]\n\n${body}`,
                    type: "NOTICE",
                    read: false,
                    timestamp: msgTimestamp
                });

                await db.collection('reporter_conversations').doc(userId).set({
                    reporterId: userId,
                    reporterName: name,
                    reporterPhone: phone,
                    reporterDistrict: district,
                    reporterMandal: mandal,
                    lastMessage: `🎉 ${title}`,
                    lastMessageTime: msgTimestamp,
                    lastSenderRole: "ADMIN",
                    lastSenderId: "SYSTEM_ADMIN",
                    unreadCountForReporter: admin.firestore.FieldValue.increment(1),
                    updatedAt: msgTimestamp
                }, { merge: true });
            } catch (convErr: any) {
                console.error(`[CONV_ERR] ${userId}:`, convErr.message);
            }

            // High priority FCM push
            const rawTokens: any[] = [...(u.fcmTokens || []), u.fcmToken];
            const tokens = Array.from(new Set(rawTokens.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)));

            if (tokens.length > 0) {
                const pushList = tokens.map(token => ({
                    token,
                    android: {
                        priority: 'high' as const,
                        ttl: 86400000,
                        directBootOk: true,
                        notification: {
                            channelId: 'general_news_v2',
                            sound: 'default'
                        }
                    },
                    notification: {
                        title,
                        body
                    },
                    data: {
                        type: "REPORTER_RESTORED",
                        title,
                        body,
                        channelId: 'general_news_v2'
                    }
                }));
                await admin.messaging().sendEach(pushList).catch(() => {});
            }
        }

        reactivatedList.push({
            id: userId,
            name,
            phone,
            district,
            mandal,
            previousRole: currentRole || 'SUBSCRIBER',
            reason: isMarkedDemoted ? "Previously Downgraded/Suspended" : "Joined Application Found"
        });
    }

    console.log(`[REACTIVATE_REPORTERS] 🏁 Completed. Reactivated ${reactivatedList.length} reporters.`);
    return {
        success: true,
        mode: dryRun ? "DRY_RUN" : "LIVE_APPLIED",
        totalUsersScanned: usersSnap.size,
        reactivatedCount: reactivatedList.length,
        reactivated: reactivatedList
    };
}

/**
 * Callable function to reactivate all demoted reporters on demand (Admin Only).
 */
export const reactivateFalselyDemotedReporters = onCall(async (request) => {
    const auth = request.auth;
    if (!auth || !auth.uid) {
        throw new HttpsError('unauthenticated', 'మీరు లాగిన్ అవ్వాలి.');
    }
    const adminDoc = await db.collection('users').doc(auth.uid).get();
    const role = String(adminDoc.data()?.role || '').toUpperCase();
    if (!['ADMIN', 'EDITOR', '5', '5.0', '7', '7.0'].includes(role)) {
        throw new HttpsError('permission-denied', 'అడ్మిన్లకు మాత్రమే ఈ అనుమతి ఉంది.');
    }
    return await executeReactivateFalselyDemotedReporters(false);
});

/**
 * HTTP endpoint to trigger reactivation and view detailed report (Admin Token Required).
 */
export const runReactivateDemotedReportersHttp = onRequest({ region: REGION }, async (req, res) => {
    if (!(await verifyHttpAdminAuth(req))) {
        res.status(403).json({ error: "Forbidden: Admin Bearer token required" });
        return;
    }
    try {
        const dryRun = req.query.dryRun === "true";
        const result = await executeReactivateFalselyDemotedReporters(dryRun);
        res.status(200).json(result);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * 6.2 Verify Reporter (Web Page)
 */
export const verifyReporter = onRequest({
    region: REGION,
    invoker: "public",
    cors: true,
    maxInstances: 5
}, async (req, res) => {
    // Extract reporterId from the path: /verify/{reporterId} or query ?id={id}
    const pathParts = req.path.split('/').filter(Boolean);
    let reporterId = ((req.query.id as string) || (req.query.uid as string) || '').trim();
    if (!reporterId && pathParts.length > 0) {
        reporterId = pathParts[pathParts.length - 1].trim();
    }
    if (reporterId === 'verify') {
        reporterId = '';
    }

    if (!reporterId) {
        res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.status(404).send(`
            <!DOCTYPE html>
            <html lang="te">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Invalid Reporter ID - Alfa News</title>
                <style>
                    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; text-align: center; padding: 40px 16px; background: #f8fafc; color: #1e293b; }
                    .card { background: white; max-width: 420px; margin: 0 auto; padding: 32px 24px; border-radius: 16px; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.1); border-top: 6px solid #ef4444; }
                    .logo { font-size: 32px; font-weight: 800; color: #0f172a; margin-bottom: 8px; }
                    .logo span { color: #dc2626; }
                    h2 { color: #dc2626; margin-top: 16px; }
                    p { color: #64748b; font-size: 15px; line-height: 1.5; margin-bottom: 24px; }
                    .btn { display: inline-block; background: #dc2626; color: white; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; font-size: 14px; }
                </style>
            </head>
            <body>
                <div class="card">
                    <div class="logo">alfa<span>news</span></div>
                    <h2>చెల్లని రిపోర్టర్ ఐడీ (Invalid ID)</h2>
                    <p>పరిశీలించడానికి సరైన రిపోర్టర్ ఐడీ లభించలేదు. దయచేసి ఐడీ కార్డుపై ఉన్న క్యూఆర్ కోడ్‌ను మళ్లీ స్కాన్ చేయండి.</p>
                    <a class="btn" href="https://play.google.com/store/apps/details?id=com.alfanews.telugu">Download Alfa News App</a>
                </div>
            </body>
            </html>
        `);
        return;
    }

    try {
        let userDoc = await db.collection('users').doc(reporterId).get();

        // Support lookup by custom reporterId or short ID if not found by primary UID
        if (!userDoc.exists && reporterId.length >= 6) {
            const shortIdUpper = reporterId.toUpperCase();
            const shortQuery = await db.collection('users')
                .where('reporterId', '==', shortIdUpper)
                .limit(1)
                .get();
            if (!shortQuery.empty) {
                userDoc = shortQuery.docs[0];
            } else {
                // Check if shortId matches the end of any reporter's document ID (cards show user.id.takeLast(8))
                const staffSnap = await db.collection('users')
                    .where('role', 'in', ['REPORTER', 'STAFF_REPORTER', 'REGIONAL_INCHARGE', 'ADMIN', 'EDITOR', 'NEWS_DESK', '2', '3', '4', '5', '6', '7'])
                    .get();
                const match = staffSnap.docs.find(d => d.id.toUpperCase().endsWith(shortIdUpper));
                if (match) {
                    userDoc = match;
                }
            }
        }

        if (!userDoc.exists) {
            res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.status(404).send(`
                <!DOCTYPE html>
                <html lang="te">
                <head>
                    <meta charset="UTF-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <title>Reporter Not Found - Alfa News</title>
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <style>
                        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; text-align: center; padding: 40px 16px; background: #f8fafc; color: #1e293b; }
                        .card { background: white; max-width: 420px; margin: 0 auto; padding: 32px 24px; border-radius: 16px; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.1); border-top: 6px solid #ef4444; }
                        .logo { font-size: 32px; font-weight: 800; color: #0f172a; margin-bottom: 8px; }
                        .logo span { color: #dc2626; }
                        h2 { color: #dc2626; margin-top: 16px; }
                        p { color: #64748b; font-size: 15px; line-height: 1.5; margin-bottom: 24px; }
                        .btn { display: inline-block; background: #dc2626; color: white; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; font-size: 14px; }
                    </style>
                </head>
                <body>
                    <div class="card">
                        <div class="logo">alfa<span>news</span></div>
                        <h2>రిపోర్టర్ వివరాలు లభించలేదు ❌</h2>
                        <p>మీరు పరిశీలిస్తున్న ఐడీ మా రికార్డులలో లేదు లేదా రద్దు చేయబడింది.</p>
                        <a class="btn" href="https://play.google.com/store/apps/details?id=com.alfanews.telugu">Download Alfa News App</a>
                    </div>
                </body>
                </html>
            `);
            return;
        }

        const user = userDoc.data();
        const roleStr = String(user?.role || '').toUpperCase();
        const isSuspended = user?.suspended === true || user?.previouslyDowngraded === true || user?.status === 'SUSPENDED';
        const isStaffRole = [
            'REPORTER',
            'STAFF_REPORTER',
            'REGIONAL_INCHARGE',
            'EDITOR',
            'ADMIN',
            'NEWS_DESK',
            '2', '2.0',
            '3', '3.0',
            '4', '4.0',
            '5', '5.0',
            '6', '6.0',
            '7', '7.0'
        ].includes(roleStr) || (Boolean(user?.assignedMandal) && roleStr !== 'SUBSCRIBER' && roleStr !== 'GUEST');

        const isVerified = !isSuspended && isStaffRole && roleStr !== 'SUBSCRIBER' && roleStr !== 'GUEST';

        let roleDisplay = "PRESS REPORTER";
        if (roleStr.includes('ADMIN') || roleStr === '5' || roleStr === '5.0') {
            roleDisplay = "CHIEF EDITOR / ADMIN";
        } else if (roleStr.includes('EDITOR') || roleStr === '4' || roleStr === '4.0') {
            roleDisplay = "EDITOR";
        } else if (roleStr.includes('REGIONAL') || roleStr === '3' || roleStr === '3.0') {
            roleDisplay = "REGIONAL INCHARGE";
        } else if (roleStr.includes('NEWS_DESK') || roleStr === '6' || roleStr === '6.0') {
            roleDisplay = "NEWS DESK";
        } else if (user?.role && typeof user.role === 'string') {
            roleDisplay = user.role.replace(/_/g, ' ');
        }

        const hasValidPhoto = Boolean(user?.photoUrl && !user.photoUrl.includes('placeholder'));
        const statusBadgeBg = isVerified ? '#ecfdf5' : '#fef2f2';
        const statusBadgeColor = isVerified ? '#059669' : '#dc2626';
        const statusBorder = isVerified ? '#10b981' : '#ef4444';
        const statusText = isVerified 
            ? 'VERIFIED PRESS REPORTER ✅' 
            : (isSuspended ? 'ID REVOKED / రద్దు చేయబడింది ❌' : 'NOT A VERIFIED REPORTER ❌');
        const displayId = (userDoc.id || reporterId).slice(-8).toUpperCase();
        const photoUrl = (hasValidPhoto && user?.photoUrl) ? user.photoUrl : 'https://via.placeholder.com/180x220?text=No+Photo';

        const html = `
            <!DOCTYPE html>
            <html lang="te">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Reporter Verification - Alfa News</title>
                <style>
                    * { box-sizing: border-box; }
                    body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px 12px; display: flex; justify-content: center; align-items: center; min-height: 100vh; }
                    .card { background: white; border-radius: 20px; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1); width: 100%; max-width: 400px; overflow: hidden; text-align: center; border-top: 8px solid #dc2626; position: relative; }
                    .header { padding: 24px 20px 16px; background: #ffffff; border-bottom: 1px solid #f1f5f9; }
                    .logo { font-size: 34px; font-weight: 900; margin-bottom: 4px; color: #0f172a; letter-spacing: -0.5px; }
                    .logo span { color: #dc2626; }
                    .subtitle { font-size: 11px; color: #64748b; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; }
                    .photo-wrapper { margin: 20px auto 16px; width: 160px; height: 190px; border-radius: 12px; overflow: hidden; background: #f8fafc; border: 3px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.08); }
                    .photo { width: 100%; height: 100%; object-fit: cover; }
                    .info { padding: 0 24px 24px; }
                    .name { font-size: 24px; font-weight: 800; color: #0f172a; margin: 12px 0 4px; line-height: 1.2; }
                    .role { font-size: 15px; font-weight: 700; color: #dc2626; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 14px; }
                    .status-badge { display: inline-block; padding: 10px 20px; border-radius: 9999px; background: ${statusBadgeBg}; color: ${statusBadgeColor}; border: 1.5px solid ${statusBorder}; font-weight: 800; font-size: 14px; letter-spacing: 0.5px; margin-bottom: 18px; }
                    .details { text-align: left; background: #f8fafc; border-radius: 12px; padding: 16px; border: 1px solid #e2e8f0; margin-bottom: 18px; }
                    .detail-item { display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 14px; }
                    .detail-item:last-child { margin-bottom: 0; }
                    .detail-label { font-weight: 600; color: #64748b; }
                    .detail-val { font-weight: 700; color: #0f172a; text-align: right; max-width: 200px; word-break: break-word; }
                    .seal-row { display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 12px; color: #059669; font-weight: 700; margin-bottom: 16px; }
                    .footer { padding: 16px 20px; background: #f8fafc; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
                    .app-btn { display: inline-block; background: #dc2626; color: white; text-decoration: none; font-size: 12px; font-weight: 700; padding: 6px 14px; border-radius: 6px; margin-top: 8px; }
                </style>
            </head>
            <body>
                <div class="card">
                    <div class="header">
                        <div class="logo">alfa<span>news</span></div>
                        <div class="subtitle">OFFICIAL PRESS IDENTITY VERIFICATION</div>
                    </div>

                    <div class="photo-wrapper">
                        <img src="${photoUrl}" alt="${user?.name || 'Reporter'}" class="photo" onerror="this.src='https://via.placeholder.com/180x220?text=No+Photo'">
                    </div>
                    ${!hasValidPhoto && isVerified ? '<div style="font-size:12px;color:#d97706;font-weight:700;margin-bottom:12px;">⚠️ ప్రొఫైల్ ఫోటో అప్‌డేట్ పెండింగ్ (Photo Pending)</div>' : ''}

                    <div class="info">
                        <div class="name">${user?.name || 'Authorized Reporter'}</div>
                        <div class="role">${roleDisplay}</div>

                        <div class="status-badge">${statusText}</div>

                        <div class="details">
                            <div class="detail-item">
                                <span class="detail-label">ID No</span>
                                <span class="detail-val">${displayId}</span>
                            </div>
                            <div class="detail-item">
                                <span class="detail-label">District</span>
                                <span class="detail-val">${user?.district || 'Andhra Pradesh / Telangana'}</span>
                            </div>
                            <div class="detail-item">
                                <span class="detail-label">Mandal</span>
                                <span class="detail-val">${user?.assignedMandal || user?.mandal || 'General'}</span>
                            </div>
                            <div class="detail-item">
                                <span class="detail-label">Valid Upto</span>
                                <span class="detail-val">31-12-2027</span>
                            </div>
                        </div>

                        <div class="seal-row">
                            <span>🛡️ Digitally Signed & Verified Official Record</span>
                        </div>

                        <div>
                            <a href="https://play.google.com/store/apps/details?id=com.alfanews.telugu" class="app-btn">Alfa News App</a>
                        </div>
                    </div>

                    <div class="footer">
                        © 2026 Alfa News Media Group. All rights reserved.<br>
                        Verification Timestamp: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
                    </div>
                </div>
            </body>
            </html>
        `;

        res.set('Cache-Control', 'public, max-age=60, s-maxage=300');
        res.status(200).send(html);
    } catch (error: any) {
        console.error("Verification error:", error);
        res.status(500).send("<h1>Internal Server Error</h1>");
    }
});

/**
 * Helper: Find assigned reporter for a specific Mandalam in a District
 */
export async function getAssignedReporter(district: string, mandalam: string): Promise<{ id: string, name: string } | null> {
    try {
        if (!district || !mandalam) return null;

        // 1. Direct query with role variations
        const reporters = await db.collection('users')
            .where('role', 'in', ['REPORTER', 'reporter', 'STAFF_REPORTER', 'REGIONAL_INCHARGE', 2, 2.0, '2', 3, 3.0])
            .where('district', '==', district)
            .where('assignedMandal', '==', mandalam)
            .limit(1)
            .get();

        if (!reporters.empty) {
            const data = reporters.docs[0].data();
            return {
                id: reporters.docs[0].id,
                name: data.name || "Reporter"
            };
        }

        // 2. Flexible alias match across district reporters
        const distReporters = await db.collection('users')
            .where('role', 'in', ['REPORTER', 'reporter', 'STAFF_REPORTER', 'REGIONAL_INCHARGE', 2, 2.0, '2', 3, 3.0])
            .where('district', '==', district)
            .get();

        for (const doc of distReporters.docs) {
            const data = doc.data();
            const repMandal = (data.assignedMandal || data.mandal || data.mandalam || "").trim();
            if (repMandal && areMandalsMatching(mandalam, repMandal, district)) {
                return {
                    id: doc.id,
                    name: data.name || "Reporter"
                };
            }
        }

        return null;
    } catch (e) {
        console.error(`[GET_ASSIGNED_REPORTER_ERR] ${district}/${mandalam}:`, e);
        return null;
    }
}

/**
 * Cloud Function to process new user referrals.
 * Award 50 points to the referrer when a new user document is created.
 * ✅ ADDED: Welcome notification to the new user immediately on download.
 */
export const onUserCreated = onDocumentCreated({
    document: "users/{userId}",
    region: REGION
}, async (event) => {
    const data = event.data?.data();
    if (!data) return;

    const referredBy = data.referredBy;
    const userId = event.params.userId;

    // ==========================================
    // WELCOME NOTIFICATION — App download చేసిన వెంటనే
    // ==========================================
    try {
        // Token save అవ్వడానికి 5 సెకండ్లు వేచ్చు కొందాం (జాగ్రత్తగా)
        await new Promise(resolve => setTimeout(resolve, 5000));

        // Fresh token read చేస్తాం (ప్రారంభంలో token రాకపోవచ్చు)
        const freshDoc = await db.collection('users').doc(userId).get();
        const freshData = freshDoc.data();

        const tokens: string[] = [];
        if (freshData?.fcmToken) tokens.push(freshData.fcmToken);
        if (Array.isArray(freshData?.fcmTokens)) {
            freshData.fcmTokens.forEach((t: any) => {
                if (t && typeof t === 'string' && !tokens.includes(t)) tokens.push(t);
            });
        }

        if (tokens.length > 0) {
            // Random welcome message select చేస్తాం
            const welcome = WELCOME_MESSAGES[Math.floor(Math.random() * WELCOME_MESSAGES.length)];
            const userName = freshData?.name || freshData?.displayName;
            const title = userName
                ? `నమస్కారం ${userName.split(' ')[0]}! Alfa News లో స్వాగతం 🌟`
                : welcome.title;

            const welcomeMessage: admin.messaging.Message = {
                android: {
                    priority: 'high',
                    ttl: 86400000, // 24 hours — welcome ఒక్కరోజు valid
                    directBootOk: true,
                },
                data: {
                    type: 'WELCOME',
                    channelId: 'general_news_v2',
                    title: title,
                    body: welcome.body,
                    click_action: 'OPEN_HOME',
                    actionUrl: '',
                    newsId: '',
                    imageUrl: '',
                },
                token: tokens[0]  // మొదటి token కి పంపిస్తాం
            };

            await admin.messaging().send(welcomeMessage).catch(err => {
                console.error(`[WELCOME_NOTIFY] Failed to send to ${userId}:`, err.message);
            });
            console.log(`[WELCOME_NOTIFY] ✅ Sent welcome notification to new user: ${userId}`);
        } else {
            console.log(`[WELCOME_NOTIFY] No token yet for user ${userId} — skipping welcome.`);
        }
    } catch (err: any) {
        console.error(`[WELCOME_NOTIFY_ERR] ${userId}:`, err.message);
    }

    // ==========================================
    // REFERRAL HANDLING (existing logic)
    // ==========================================
    if (referredBy && referredBy !== userId) {
        console.log(`[REFERRAL] User ${userId} was referred by ${referredBy}. Awarding 50 points.`);

        await awardPointsToReporter(referredBy, 50);

        const referrerRef = db.collection('users').doc(referredBy);
        try {
            await db.runTransaction(async (transaction) => {
                const referrerDoc = await transaction.get(referrerRef);
                if (referrerDoc.exists) {
                    const currentCount = referrerDoc.data()?.referralCount || 0;
                    transaction.update(referrerRef, {
                        referralCount: currentCount + 1
                    });
                }
            });
            console.log(`[REFERRAL] Successfully incremented referralCount for ${referredBy}`);
        } catch (e: any) {
            console.error(`[REFERRAL_ERR] Error incrementing referralCount for ${referredBy}:`, e.message);
        }

        // ✅ FIX: Data-only message (yesterday's delivery fix consistent)
        try {
            const referrerDoc = await referrerRef.get();
            if (referrerDoc.exists) {
                const referrerData = referrerDoc.data();
                const tokens: string[] = [];
                if (referrerData?.fcmToken) tokens.push(referrerData.fcmToken);
                if (Array.isArray(referrerData?.fcmTokens)) {
                    referrerData.fcmTokens.forEach((t: any) => {
                        if (t && typeof t === 'string' && !tokens.includes(t)) tokens.push(t);
                    });
                }

                if (tokens.length > 0) {
                    const title = 'పాయింట్లు లభించాయి! 🎁';
                    const body = 'మీ రిఫరల్ లింక్ ద్వారా ఒకరు యాప్‌ను డౌన్‌లోడ్ చేసుకున్నందుకు మీకు 50 పాయింట్లు లభించాయి.';

                    await Promise.all(tokens.map(token =>
                        admin.messaging().send({
                            android: {
                                priority: 'high',
                                ttl: 86400000,
                                directBootOk: true,
                            },
                            data: {
                                type: 'REFERRAL_SUCCESS',
                                channelId: 'general_news_v2',
                                title,
                                body,
                                actionUrl: '',
                                newsId: '',
                                imageUrl: '',
                            },
                            token
                        }).catch(() => {})
                    ));
                    console.log(`[REFERRAL] Sent data-only notification to ${referredBy}`);
                }
            }
        } catch (err: any) {
            console.error(`[REFERRAL_NOTIFY_ERR] Error sending notification:`, err.message);
        }
    }
});

/**
 * ✅ NEW: Welcome notification for anonymous (guest) users.
 * App install చేసి Sign-up చేయకుండా వున్న users కోసం.
 * anonymous_devices collection లో కొత్త document సేవ్ అయినప్పుడు trigger అవుతుంది.
 */
export const onAnonymousDeviceCreated = onDocumentCreated({
    document: "anonymous_devices/{deviceId}",
    region: REGION
}, async (event) => {
    const data = event.data?.data();
    if (!data) return;

    const token = data.fcmToken;
    if (!token || typeof token !== 'string') {
        console.log(`[WELCOME_ANON] No token in anonymous_devices/${event.params.deviceId}`);
        return;
    }

    try {
        // Random welcome message
        const welcome = WELCOME_MESSAGES[Math.floor(Math.random() * WELCOME_MESSAGES.length)];

        const welcomeMessage: admin.messaging.Message = {
            android: {
                priority: 'high',
                ttl: 86400000, // 24 hours
                directBootOk: true,
            },
            data: {
                type: 'WELCOME',
                channelId: 'general_news_v2',
                title: welcome.title,
                body: welcome.body,
                click_action: 'OPEN_HOME',
                actionUrl: '',
                newsId: '',
                imageUrl: '',
            },
            token
        };

        await admin.messaging().send(welcomeMessage);
        console.log(`[WELCOME_ANON] ✅ Sent welcome to anonymous device: ${event.params.deviceId}`);
    } catch (err: any) {
        if (err.code === 'messaging/registration-token-not-registered' ||
            err.code === 'messaging/invalid-registration-token') {
            // Invalid token — delete the document
            await event.data?.ref.delete().catch(() => {});
            console.log(`[WELCOME_ANON] Deleted invalid anonymous device: ${event.params.deviceId}`);
        } else {
            console.error(`[WELCOME_ANON_ERR]:`, err.message);
        }
    }
});

/**
 * ✅ NEW: Record App Install Referral immediately when app is opened after install.
 * Works for BOTH guest (anonymous) users and logged-in users.
 * Anti-fraud: Ensures each installId only rewards points once.
 */
export const recordAppInstallReferral = onCall(async (request) => {
    const { referrerUid, installId, platform, appVersion } = request.data || {};
    
    if (!referrerUid || typeof referrerUid !== 'string' || !installId || typeof installId !== 'string') {
        throw new HttpsError('invalid-argument', 'referrerUid and installId are required.');
    }

    const cleanReferrer = referrerUid.trim();
    const cleanInstallId = installId.trim();

    if (!cleanReferrer || !cleanInstallId) {
        throw new HttpsError('invalid-argument', 'Invalid referrer or installId');
    }

    if (cleanReferrer.startsWith('BOT_') || cleanReferrer.startsWith('SYSTEM_')) {
        console.log(`[INSTALL_REFERRAL_SKIP] Skipping points for system account: ${cleanReferrer}`);
        return { success: false, message: 'System accounts cannot receive referrals' };
    }

    try {
        const installRef = db.collection('app_installs').doc(cleanInstallId);
        const referrerRef = db.collection('users').doc(cleanReferrer);

        // Check if this installation was already processed (anti-fraud check)
        const installDoc = await installRef.get();
        if (installDoc.exists) {
            console.log(`[INSTALL_REFERRAL_DUP] Install ${cleanInstallId} already rewarded to ${installDoc.data()?.referrerUid}`);
            return { success: true, message: 'Already processed', duplicate: true };
        }

        // Verify that the referrer user document exists
        const referrerDoc = await referrerRef.get();
        if (!referrerDoc.exists) {
            console.warn(`[INSTALL_REFERRAL_WARN] Referrer doc ${cleanReferrer} does not exist.`);
            return { success: false, message: 'Referrer not found' };
        }

        // Save install receipt
        await installRef.set({
            referrerUid: cleanReferrer,
            installId: cleanInstallId,
            platform: platform || 'android',
            appVersion: appVersion || '',
            pointsAwarded: 50,
            installedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        // 1. Award 50 points to reporter (and monthly leaderboard)
        await awardPointsToReporter(cleanReferrer, 50);

        // 2. Atomically increment referralCount
        await referrerRef.update({
            referralCount: admin.firestore.FieldValue.increment(1)
        });

        console.log(`[INSTALL_REFERRAL_SUCCESS] Awarded 50 points and +1 install to ${cleanReferrer} for install ${cleanInstallId}`);

        // 3. Send high-priority notification to the reporter
        try {
            const referrerData = referrerDoc.data();
            const tokens: string[] = [];
            if (referrerData?.fcmToken) tokens.push(referrerData.fcmToken);
            if (Array.isArray(referrerData?.fcmTokens)) {
                referrerData.fcmTokens.forEach((t: any) => {
                    if (t && typeof t === 'string' && !tokens.includes(t)) tokens.push(t);
                });
            }

            if (tokens.length > 0) {
                const title = 'పాయింట్లు లభించాయి! 🎁';
                const body = 'మీ ప్రమోషన్ లింక్ ద్వారా ఒకరు Alfa News యాప్‌ను ఇన్‌స్టాల్ చేసుకున్నందుకు మీకు 50 పాయింట్లు లభించాయి.';

                await Promise.all(tokens.map(token =>
                    admin.messaging().send({
                        android: {
                            priority: 'high',
                            ttl: 86400000,
                            directBootOk: true,
                        },
                        data: {
                            type: 'REFERRAL_SUCCESS',
                            channelId: 'general_news_v2',
                            title,
                            body,
                            actionUrl: '',
                            newsId: '',
                            imageUrl: '',
                        },
                        token
                    }).catch(() => {})
                ));
                console.log(`[INSTALL_REFERRAL] Sent referral notification to ${cleanReferrer}`);
            }
        } catch (err: any) {
            console.error(`[INSTALL_REFERRAL_NOTIFY_ERR] Error sending notification:`, err.message);
        }

        return { success: true, message: 'Referral processed successfully' };
    } catch (e: any) {
        console.error(`[INSTALL_REFERRAL_ERR] Error processing install referral:`, e.message);
        throw new HttpsError('internal', e.message);
    }
});


