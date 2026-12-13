export const DEFAULT_IMAGE = "https://wsrv.nl/?url=https%3A%2F%2Falfanews.app%2Fdefault_news_image.jpg&w=640&output=webp&q=75";

/**
 * Returns an optimized Cloudflare-backed WebP image URL via wsrv.nl proxy.
 * Reduces raw 2-10MB mobile uploads down to ~25KB WebP at 640px width.
 */
export const getOptimizedImageUrl = (url?: string | null, width = 640): string => {
  if (!url || typeof url !== 'string' || url.trim() === '') return DEFAULT_IMAGE;
  const trimmed = url.trim();
  if (trimmed.includes('wsrv.nl') || trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return `https://wsrv.nl/?url=${encodeURIComponent(trimmed)}&w=${width}&output=webp&q=75`;
};

/**
 * Preloads images into the browser HTTP / memory cache ahead of time.
 */
export const preloadImages = (urls: (string | undefined | null)[], width = 640): void => {
  if (typeof window === 'undefined') return;
  urls.forEach((url) => {
    if (url && typeof url === 'string' && !url.includes('youtu')) {
      const img = new Image();
      img.src = getOptimizedImageUrl(url, width);
    }
  });
};
