/**
 * Utility functions for AlfaNews Portal
 */
import { getOptimizedImageUrl } from '../../utils/imageHelper';

const MONTHS_BY_LANG: Record<string, string[]> = {
  te: ['జనవరి', 'ఫిబ్రవరి', 'మార్చి', 'ఏప్రిల్', 'మే', 'జూన్', 'జూలై', 'ఆగస్టు', 'సెప్టెంబర్', 'అక్టోబర్', 'నవంబర్', 'డిసెంబర్'],
  hi: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
  pa: ['ਜਨਵਰੀ', 'ਫ਼ਰਵਰੀ', 'ਮਾਰਚ', 'ਅਪ੍ਰੈਲ', 'ਮਈ', 'ਜੂਨ', 'ਜੁਲਾਈ', 'ਅਗਸਤ', 'ਸਤੰਬਰ', 'ਅਕਤੂਬਰ', 'ਨਵੰਬਰ', 'ਦਸੰਬਰ'],
  gu: ['જાન્યુઆરી', 'ફેબ્રુઆરી', 'માર્ચ', 'એપ્રિલ', 'મે', 'જૂન', 'જુલાઈ', 'ઓગસ્ટ', 'સપ્ટેમ્બર', 'ઓક્ટોબર', 'નવેમ્બર', 'ડિસેમ્બર'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

const WEEKDAYS_BY_LANG: Record<string, string[]> = {
  te: ['ఆదివారం', 'సోమవారం', 'మంగళవారం', 'బుధవారం', 'గురువారం', 'శుక్రవారం', 'శనివారం'],
  hi: ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
  pa: ['ਐਤਵਾਰ', 'ਸੋਮਵਾਰ', 'ਮੰਗਲਵਾਰ', 'ਬੁੱਧਵਾਰ', 'ਵੀਰਵਾਰ', 'ਸ਼ੁੱਕਰਵਾਰ', 'ਸ਼ਨੀਵਾਰ'],
  gu: ['રવિવાર', 'સોમવાર', 'મંગળવાર', 'બુધવાર', 'ગુરુવાર', 'શુક્રવાર', 'શનિવાર'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

export function formatLocalizedDate(date: Date, language: string = 'te'): string {
  const code = String(language || 'te').toLowerCase();
  const days = WEEKDAYS_BY_LANG[code] || WEEKDAYS_BY_LANG.en;
  const months = MONTHS_BY_LANG[code] || MONTHS_BY_LANG.en;
  return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatRelativeTime(timestamp?: number | null, language: string = 'te'): string {
  const code = String(language || 'te').toLowerCase();
  const labels: Record<string, { now: string; min: string; hr: string; day: string; wk: string }> = {
    te: { now: 'ఇప్పుడే', min: 'నిమిషాల క్రితం', hr: 'గంటల క్రితం', day: 'రోజుల క్రితం', wk: 'వారాల క్రితం' },
    hi: { now: 'अभी', min: 'मिनट पहले', hr: 'घंटे पहले', day: 'दिन पहले', wk: 'सप्ताह पहले' },
    pa: { now: 'ਹੁਣੇ', min: 'ਮਿੰਟ ਪਹਿਲਾਂ', hr: 'ਘੰਟੇ ਪਹਿਲਾਂ', day: 'ਦਿਨ ਪਹਿਲਾਂ', wk: 'ਹਫ਼ਤੇ ਪਹਿਲਾਂ' },
    gu: { now: 'હમણાં જ', min: 'મિનિટ પહેલાં', hr: 'કલાક પહેલાં', day: 'દિવસ પહેલાં', wk: 'અઠવાડિયા પહેલાં' },
    en: { now: 'Just now', min: 'm ago', hr: 'h ago', day: 'd ago', wk: 'w ago' },
  };
  const l = labels[code] || labels.en;

  if (!timestamp) return l.now;
  const now = Date.now();
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));

  if (diffSec < 60) return l.now;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return code === 'en' ? `${diffMin}${l.min}` : `${diffMin} ${l.min}`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return code === 'en' ? `${diffHours}${l.hr}` : `${diffHours} ${l.hr}`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return code === 'en' ? `${diffDays}${l.day}` : `${diffDays} ${l.day}`;
  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks < 4) return code === 'en' ? `${diffWeeks}${l.wk}` : `${diffWeeks} ${l.wk}`;

  const date = new Date(timestamp);
  const months = MONTHS_BY_LANG[code] || MONTHS_BY_LANG.en;
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatRelativeTimeTelugu(timestamp?: number | null): string {
  return formatRelativeTime(timestamp, 'te');
}

export const FALLBACK_NEWS_IMAGE = 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&auto=format&fit=crop&q=60';
export const FALLBACK_SPECIAL_IMAGE = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=800&auto=format&fit=crop&q=60';

/**
 * Resolves a portal article image through the Cloudflare wsrv.nl edge cache proxy,
 * falling back to a non-Firebase-Storage placeholder when no media URL is present.
 */
export function getPortalImageUrl(
  rawUrl?: string | null,
  width: number = 640,
  fallback: string = FALLBACK_NEWS_IMAGE
): string {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) return fallback;
  return getOptimizedImageUrl(trimmed, width);
}
