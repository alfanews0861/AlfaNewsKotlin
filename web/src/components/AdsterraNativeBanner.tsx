import React, { useEffect, useId, useRef, useState } from 'react';

export const ADSTERRA_PLACEMENT_ID = '9d408d17a619f63581b05d7ecddc0d2e';
export const ADSTERRA_CONTAINER_ID = `container-${ADSTERRA_PLACEMENT_ID}`;
export const ADSTERRA_SCRIPT_SRC = `https://bicea.org/21/${ADSTERRA_PLACEMENT_ID}`;

/**
 * Single persistent DOM container + offscreen preloading staging host + coordinator so:
 * 1. Only ONE `#container-9d408d17a619f63581b05d7ecddc0d2e` ever exists in the DOM.
 * 2. Ads preload in an offscreen staging host right after first paint, warming both script & creative images.
 * 3. React reconciler never clears Adsterra's injected DOM nodes during modal/edition reloads.
 * 4. Already-loaded native ads reparent instantly (0ms) into upcoming ad slots ~1 screen before view.
 */
let activeInstanceId: string | null = null;
const visibleInstances = new Set<string>();
const activeSubscribers = new Set<(activeId: string | null) => void>();

let stagingHost: HTMLDivElement | null = null;
let persistentContainer: HTMLDivElement | null = null;
let sharedHasAd = false;
let isLoadingScript = false;
let loadAttemptCount = 0;
const adStatusSubscribers = new Set<(loaded: boolean, failed: boolean) => void>();
let sharedFailed = false;
let activeScriptEl: HTMLScriptElement | null = null;
let sharedObserver: MutationObserver | null = null;
let sharedTimeout: ReturnType<typeof setTimeout> | null = null;
const preloadedImageUrls = new Set<string>();

function hasVisualAdContent(el: HTMLElement | null): boolean {
  if (!el) return false;
  if (el.querySelector('a, img, iframe, [class*="__stand"], [class*="__bn"]')) {
    return true;
  }
  return Array.from(el.children).some(
    (child) =>
      child.tagName !== 'STYLE' &&
      child.tagName !== 'SCRIPT' &&
      (child.textContent?.trim().length || 0) > 0
  );
}

function warmAdCreativeImages(el: HTMLElement | null) {
  if (!el || typeof Image === 'undefined') return;
  const imgs = el.querySelectorAll('img');
  imgs.forEach((img) => {
    const src = img.currentSrc || img.getAttribute('src') || '';
    if (!src || preloadedImageUrls.has(src)) return;
    preloadedImageUrls.add(src);
    try {
      img.loading = 'eager';
      img.decoding = 'async';
      const preloader = new Image();
      preloader.decoding = 'async';
      preloader.src = src;
    } catch {
      // Ignore image warm-up errors
    }
  });
}

function getStagingHost(): HTMLDivElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  if (!stagingHost || !stagingHost.isConnected) {
    stagingHost = document.createElement('div');
    stagingHost.setAttribute('data-alfa-ad-preload-host', 'true');
    stagingHost.setAttribute('aria-hidden', 'true');
    stagingHost.style.position = 'fixed';
    stagingHost.style.left = '-9999px';
    stagingHost.style.top = '0';
    stagingHost.style.width = '380px';
    stagingHost.style.opacity = '0';
    stagingHost.style.pointerEvents = 'none';
    stagingHost.style.visibility = 'hidden';
    stagingHost.style.overflow = 'hidden';
    stagingHost.style.zIndex = '-1';
    document.body.appendChild(stagingHost);
  }
  return stagingHost;
}

function getPersistentContainer(): HTMLDivElement {
  if (!persistentContainer) {
    persistentContainer = document.createElement('div');
    persistentContainer.id = ADSTERRA_CONTAINER_ID;
    persistentContainer.className = 'w-full';
  }
  return persistentContainer;
}

function parkContainerInStagingHost() {
  const container = getPersistentContainer();
  const host = getStagingHost();
  if (host && container.parentNode !== host) {
    host.appendChild(container);
  }
}

function notifyAdStatus() {
  adStatusSubscribers.forEach((cb) => cb(sharedHasAd, sharedFailed));
}

function notifyActiveSubscribers() {
  activeSubscribers.forEach((cb) => cb(activeInstanceId));
}

function updateVisibility(instanceId: string, isVisible: boolean) {
  if (isVisible) {
    visibleInstances.add(instanceId);
    if (!activeInstanceId || !visibleInstances.has(activeInstanceId)) {
      activeInstanceId = instanceId;
      notifyActiveSubscribers();
    }
  } else {
    visibleInstances.delete(instanceId);
    if (activeInstanceId === instanceId) {
      const next = visibleInstances.values().next();
      activeInstanceId = next.done ? null : next.value;
      notifyActiveSubscribers();
    }
  }
}

function ensureAdsterraLoaded() {
  if (typeof document === 'undefined' || !document.body) return;
  const container = getPersistentContainer();

  // Adsterra locates #container-<id> in the live DOM; ensure it is attached (either in an active slot or staging host)
  if (!container.isConnected) {
    parkContainerInStagingHost();
  }

  if (hasVisualAdContent(container)) {
    warmAdCreativeImages(container);
    sharedHasAd = true;
    sharedFailed = false;
    notifyAdStatus();
    return;
  }

  if (isLoadingScript) return;
  // Avoid hammering Adsterra endpoint if repeated attempts already returned empty/blocked
  if (loadAttemptCount >= 2 && sharedFailed) return;

  isLoadingScript = true;
  sharedFailed = false;
  loadAttemptCount += 1;
  notifyAdStatus();

  if (!sharedObserver) {
    sharedObserver = new MutationObserver(() => {
      if (hasVisualAdContent(container)) {
        warmAdCreativeImages(container);
        sharedHasAd = true;
        sharedFailed = false;
        isLoadingScript = false;
        if (sharedTimeout) {
          clearTimeout(sharedTimeout);
          sharedTimeout = null;
        }
        notifyAdStatus();
      }
    });
    sharedObserver.observe(container, { childList: true, subtree: true });
  }

  if (activeScriptEl && activeScriptEl.parentNode) {
    activeScriptEl.parentNode.removeChild(activeScriptEl);
  }

  const script = document.createElement('script');
  script.async = true;
  script.setAttribute('fetchpriority', 'high');
  script.setAttribute('data-cfasync', 'false');
  script.src = ADSTERRA_SCRIPT_SRC;
  script.onerror = () => {
    isLoadingScript = false;
    if (!hasVisualAdContent(container)) {
      sharedFailed = true;
      notifyAdStatus();
    }
  };
  activeScriptEl = script;
  document.body.appendChild(script);

  if (sharedTimeout) clearTimeout(sharedTimeout);
  sharedTimeout = setTimeout(() => {
    isLoadingScript = false;
    if (!hasVisualAdContent(container)) {
      sharedFailed = true;
      notifyAdStatus();
    }
  }, 7000);
}

/**
 * Returns the current global Adsterra preload status synchronously
 * so ad cards can mount without a loading spinner flash when already preloaded.
 */
export function getAdsterraStatus(): { loaded: boolean; failed: boolean } {
  return { loaded: sharedHasAd, failed: sharedFailed && !sharedHasAd };
}

/**
 * Preloads Adsterra native ads in the background into an offscreen staging container
 * so the first ad card (card 5) and portal banners appear instantaneously with decoded creatives.
 */
export function preloadAdsterraAds(): void {
  if (typeof document === 'undefined' || !document.body) return;
  const container = getPersistentContainer();
  if (!container.isConnected) {
    parkContainerInStagingHost();
  }
  ensureAdsterraLoaded();
}

interface AdsterraNativeBannerProps {
  className?: string;
  onAdLoaded?: () => void;
  onAdFailed?: () => void;
  onAdStateChange?: (loaded: boolean, failed?: boolean) => void;
  alwaysReserveSpace?: boolean;
}

export const AdsterraNativeBanner: React.FC<AdsterraNativeBannerProps> = ({
  className = '',
  onAdLoaded,
  onAdFailed,
  onAdStateChange,
}) => {
  const instanceId = useId();
  const hostRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const onAdLoadedRef = useRef(onAdLoaded);
  const onAdFailedRef = useRef(onAdFailed);
  const onAdStateChangeRef = useRef(onAdStateChange);
  onAdLoadedRef.current = onAdLoaded;
  onAdFailedRef.current = onAdFailed;
  onAdStateChangeRef.current = onAdStateChange;

  const [isActive, setIsActive] = useState<boolean>(false);

  // Subscribe to active-slot coordinator
  useEffect(() => {
    const handleActiveChange = (nextActiveId: string | null) => {
      setIsActive(nextActiveId === instanceId);
    };
    activeSubscribers.add(handleActiveChange);
    setIsActive(activeInstanceId === instanceId);

    return () => {
      activeSubscribers.delete(handleActiveChange);
      updateVisibility(instanceId, false);
    };
  }, [instanceId]);

  // Subscribe to global Adsterra load status immediately (even before viewport intersection)
  useEffect(() => {
    const handleStatus = (loaded: boolean, failed: boolean) => {
      onAdStateChangeRef.current?.(loaded, failed);
      if (loaded) onAdLoadedRef.current?.();
      else if (failed) onAdFailedRef.current?.();
    };
    adStatusSubscribers.add(handleStatus);
    if (sharedHasAd || sharedFailed) {
      handleStatus(sharedHasAd, sharedFailed);
    }
    return () => {
      adStatusSubscribers.delete(handleStatus);
    };
  }, []);

  // Observe visibility with generous 900px ahead margin so preloaded container attaches before user swipes into view
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      updateVisibility(instanceId, true);
      return () => updateVisibility(instanceId, false);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        updateVisibility(instanceId, entry.isIntersecting);
      },
      { rootMargin: '900px 0px', threshold: 0 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      updateVisibility(instanceId, false);
    };
  }, [instanceId]);

  // Attach the preloaded persistent Adsterra container into this slot when active
  useEffect(() => {
    const slot = slotRef.current;
    if (!isActive || !slot) {
      return;
    }

    const container = getPersistentContainer();
    if (container.parentNode !== slot) {
      slot.appendChild(container);
    }

    if (sharedHasAd) {
      warmAdCreativeImages(container);
      onAdStateChangeRef.current?.(true, false);
      onAdLoadedRef.current?.();
    } else {
      const timer = setTimeout(() => {
        ensureAdsterraLoaded();
      }, 60);
      return () => {
        clearTimeout(timer);
        if (container.parentNode === slot) {
          parkContainerInStagingHost();
        }
      };
    }

    return () => {
      if (container.parentNode === slot) {
        parkContainerInStagingHost();
      }
    };
  }, [isActive]);

  return (
    <div ref={hostRef} className={`w-full min-h-[100px] ${className}`}>
      <div ref={slotRef} className="w-full" />
    </div>
  );
};

export default AdsterraNativeBanner;
