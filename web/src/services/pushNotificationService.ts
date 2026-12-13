import { db, app } from './firebase';
import * as _firestore from 'firebase/firestore';
import * as _messaging from 'firebase/messaging';
import * as _functions from 'firebase/functions';
import { getDistrictTopicName, getEdgeProxiedImageUrl } from '../utils/notificationHelpers';
import {
  getStoredStateCode,
  getEditionTopic,
  getLanguageTopic,
  resolveStateCode,
  type StateCode,
} from '../data/editions';

const { doc, setDoc, arrayUnion } = _firestore as any;
const { getMessaging, getToken, onMessage } = _messaging as any;
const { getFunctions, httpsCallable } = _functions as any;

const VAPID_KEY = 'BGYAhkRQ0Wr8u18LCWTg7nkA-QOWNktBzgRaviW_yZt4MOESNNGtRWJLpsD0YhnD8hlixiLKwCHB-2r4WfWVN-0';
const STORAGE_TOKEN_KEY = 'alfa_web_fcm_token';
const STORAGE_ENABLED_KEY = 'alfa_web_push_enabled';
const STORAGE_DISTRICT_TOPIC_KEY = 'alfa_web_district_topic';
const STORAGE_EDITION_TOPIC_KEY = 'alfa_web_edition_topic';
const STORAGE_LANGUAGE_TOPIC_KEY = 'alfa_web_language_topic';

export type WebPushPermissionStatus = 'unsupported' | 'denied' | 'granted' | 'default';

export interface WebPushRegistrationResult {
  success: boolean;
  status: WebPushPermissionStatus;
  token?: string;
  error?: string;
}

export function getWebPushStatus(): WebPushPermissionStatus {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }
  return Notification.permission as WebPushPermissionStatus;
}

export function isWebPushSubscribed(): boolean {
  if (typeof window === 'undefined') return false;
  return getWebPushStatus() === 'granted' && localStorage.getItem(STORAGE_ENABLED_KEY) === 'true';
}

async function subscribeTopics(token: string, topics: string[]): Promise<void> {
  const uniqueTopics = Array.from(new Set(topics.filter(Boolean)));
  if (uniqueTopics.length === 0) return;
  const functions = getFunctions(app, 'asia-south1');
  const subscribeFn = httpsCallable(functions, 'subscribeToNewsTopic');
  await Promise.all(
    uniqueTopics.map((topic) =>
      subscribeFn({ token, topic }).catch((err: any) => {
        console.warn(`[WebPush] Topic subscribe failed for ${topic}:`, err?.message || err);
      })
    )
  );
}

async function unsubscribeTopic(token: string, topic: string): Promise<void> {
  try {
    const functions = getFunctions(app, 'asia-south1');
    const unsubscribeFn = httpsCallable(functions, 'unsubscribeFromNewsTopic');
    await unsubscribeFn({ token, topic });
  } catch (err: any) {
    console.warn(`[WebPush] Topic unsubscribe failed for ${topic}:`, err?.message || err);
  }
}

async function syncEditionTopicsForToken(
  token: string,
  stateOverride?: string | null,
  langOverride?: string | null
): Promise<void> {
  const resolvedState: StateCode =
    (stateOverride ? resolveStateCode(stateOverride) : null) || getStoredStateCode();
  const storedLang = langOverride || localStorage.getItem('app_language');
  const editionTopic = getEditionTopic(resolvedState, storedLang);
  const prevEditionTopic = localStorage.getItem(STORAGE_EDITION_TOPIC_KEY);
  const prevLangTopic = localStorage.getItem(STORAGE_LANGUAGE_TOPIC_KEY);
  const isLegacyTelugu = resolvedState === 'AP' || resolvedState === 'TS';

  const toSubscribe: string[] = [editionTopic];
  const toUnsubscribe: string[] = [];

  if (prevEditionTopic && prevEditionTopic !== editionTopic) {
    toUnsubscribe.push(prevEditionTopic);
  }

  if (isLegacyTelugu) {
    toSubscribe.push('all_users', 'breaking_news');
    if (prevLangTopic) {
      toUnsubscribe.push(prevLangTopic);
      localStorage.removeItem(STORAGE_LANGUAGE_TOPIC_KEY);
    }
  } else {
    // Non-AP/TS Pan-India readers strictly unsubscribe from legacy Telugu all_users/breaking_news
    // and subscribe to their state edition topic + language-scoped national breaking topic.
    const langTopic = getLanguageTopic(resolvedState, storedLang);
    toSubscribe.push(langTopic);
    toUnsubscribe.push('all_users', 'breaking_news');
    if (prevLangTopic && prevLangTopic !== langTopic) {
      toUnsubscribe.push(prevLangTopic);
    }
    localStorage.setItem(STORAGE_LANGUAGE_TOPIC_KEY, langTopic);
  }

  localStorage.setItem(STORAGE_EDITION_TOPIC_KEY, editionTopic);

  await Promise.all([
    subscribeTopics(token, toSubscribe),
    ...Array.from(new Set(toUnsubscribe)).map((topic) => unsubscribeTopic(token, topic)),
  ]);
}

/**
 * Requests browser push permission, registers the service worker & FCM token,
 * saves token for authenticated users (and locally for guests), and subscribes
 * strictly to state/language-appropriate topics (AP/TS -> all_users + edition;
 * other 34 states/UTs -> edition_<lang>_<state> + news_lang_<lang>).
 */
export const requestNotificationPermission = async (
  options?: string | { userId?: string | null; district?: string | null; stateCode?: string | null; language?: string | null }
): Promise<WebPushRegistrationResult> => {
  const userId = typeof options === 'string' ? options : options?.userId || null;
  const district = typeof options === 'string' ? null : options?.district || localStorage.getItem('user_local_district');
  const stateCode = typeof options === 'string' ? null : options?.stateCode || null;
  const language = typeof options === 'string' ? null : options?.language || null;

  try {
    const currentStatus = getWebPushStatus();
    if (currentStatus === 'unsupported') {
      return { success: false, status: 'unsupported', error: 'ఈ బ్రౌజర్‌లో నోటిఫికేషన్లు అందుబాటులో లేవు.' };
    }

    let permission: NotificationPermission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }

    if (permission !== 'granted') {
      localStorage.setItem(STORAGE_ENABLED_KEY, 'false');
      return {
        success: false,
        status: permission as WebPushPermissionStatus,
        error: 'నోటిఫికేషన్ అనుమతి నిరాకరించబడింది. బ్రౌజర్ సెట్టింగ్స్‌లో అనుమతించండి.',
      };
    }

    let registration: ServiceWorkerRegistration | undefined;
    try {
      registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    } catch (swErr) {
      console.warn('[WebPush] Explicit SW registration fallback:', swErr);
    }

    const messaging = getMessaging(app);
    const token: string = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      ...(registration ? { serviceWorkerRegistration: registration } : {}),
    });

    if (!token) {
      return { success: false, status: 'granted', error: 'నోటిఫికేషన్ టోకెన్ పొందలేకపోయాము.' };
    }

    localStorage.setItem(STORAGE_TOKEN_KEY, token);
    localStorage.setItem(STORAGE_ENABLED_KEY, 'true');

    if (userId && userId !== 'guest-user') {
      const userRef = doc(db, 'users', userId);
      await setDoc(
        userRef,
        {
          fcmTokens: arrayUnion(token),
          webFcmToken: token,
          pushEnabled: true,
          notificationsEnabled: true,
          lastTokenUpdate: Date.now(),
        },
        { merge: true }
      ).catch((e: any) => console.warn('[WebPush] User doc token sync failed:', e?.message || e));
    }

    await syncEditionTopicsForToken(token, stateCode, language);

    if (district) {
      const distTopic = getDistrictTopicName(district);
      if (distTopic.startsWith('district_')) {
        await subscribeTopics(token, [distTopic]);
        localStorage.setItem(STORAGE_DISTRICT_TOPIC_KEY, distTopic);
      }
    }

    return { success: true, status: 'granted', token };
  } catch (error: any) {
    console.error('[WebPush] Registration error:', error);
    return {
      success: false,
      status: getWebPushStatus(),
      error: error?.message || 'నోటిఫికేషన్ యాక్టివేషన్ విఫలమైంది.',
    };
  }
};

/**
 * Keeps a subscribed web browser synced with the user's selected district, state edition, and language topics.
 */
export const syncWebDistrictTopic = async (district: string | null): Promise<void> => {
  if (typeof window === 'undefined' || !isWebPushSubscribed()) return;
  const token = localStorage.getItem(STORAGE_TOKEN_KEY);
  if (!token) return;

  await syncEditionTopicsForToken(token);

  const prevTopic = localStorage.getItem(STORAGE_DISTRICT_TOPIC_KEY);
  const nextTopic = district ? getDistrictTopicName(district) : null;

  if (prevTopic && prevTopic !== nextTopic && prevTopic.startsWith('district_')) {
    await unsubscribeTopic(token, prevTopic);
  }
  if (nextTopic && nextTopic.startsWith('district_') && nextTopic !== prevTopic) {
    await subscribeTopics(token, [nextTopic]);
    localStorage.setItem(STORAGE_DISTRICT_TOPIC_KEY, nextTopic);
  }
};

/**
 * Listens for foreground FCM messages while the web tab is active and displays a native alert.
 */
export const listenForForegroundMessages = (
  onForegroundAlert?: (alert: { title: string; body: string; newsId?: string; imageUrl?: string }) => void
): (() => void) => {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return () => {};
    const messaging = getMessaging(app);
    const unsubscribe = onMessage(messaging, (payload: any) => {
      const title = payload?.notification?.title || payload?.data?.title || 'Alfa News';
      const body = payload?.notification?.body || payload?.data?.body || '';
      const newsId = payload?.data?.newsId || '';
      const colName = String(payload?.data?.collectionName || '').trim();
      const rawImage = payload?.notification?.image || payload?.data?.imageUrl || '';
      const imageUrl = getEdgeProxiedImageUrl(rawImage);

      if (onForegroundAlert) {
        onForegroundAlert({ title, body, newsId, imageUrl });
      }

      if (Notification.permission === 'granted') {
        const notif = new Notification(title, {
          body,
          icon: '/app_icon.png',
          badge: '/app_icon.png',
          ...(imageUrl ? { image: imageUrl } : {}),
        } as NotificationOptions);
        notif.onclick = () => {
          window.focus();
          if (newsId) {
            const colQuery = colName && colName !== 'news' ? `?col=${encodeURIComponent(colName)}` : '';
            window.location.href = `/news/${encodeURIComponent(newsId)}${colQuery}`;
          }
          notif.close();
        };
      }
    });
    return typeof unsubscribe === 'function' ? unsubscribe : () => {};
  } catch {
    return () => {};
  }
};
