import React, { useEffect, useId, useRef, useState } from 'react';

export const ADSTERRA_PLACEMENT_ID = '9d408d17a619f63581b05d7ecddc0d2e';
export const ADSTERRA_CONTAINER_ID = `container-${ADSTERRA_PLACEMENT_ID}`;
export const ADSTERRA_SCRIPT_SRC = `https://bicea.org/21/${ADSTERRA_PLACEMENT_ID}`;

/**
 * Single persistent DOM container + coordinator so:
 * 1. Only ONE `#container-9d408d17a619f63581b05d7ecddc0d2e` ever exists in the DOM.
 * 2. React reconciler never clears Adsterra's injected DOM nodes during modal/edition reloads.
 * 3. Already-loaded native ads move seamlessly across views without hitting Adsterra's
 *    per-session reload throttling.
 */
let activeInstanceId: string | null = null;
const visibleInstances = new Set<string>();
const activeSubscribers = new Set<(activeId: string | null) => void>();

let persistentContainer: HTMLDivElement | null = null;
let sharedHasAd = false;
let isLoadingScript = false;
let loadAttemptCount = 0;
const adStatusSubscribers = new Set<(loaded: boolean, failed: boolean) => void>();
let sharedFailed = false;
let activeScriptEl: HTMLScriptElement | null = null;
let sharedObserver: MutationObserver | null = null;
let sharedTimeout: ReturnType<typeof setTimeout> | null = null;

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

function getPersistentContainer(): HTMLDivElement {
  if (!persistentContainer) {
    persistentContainer = document.createElement('div');
    persistentContainer.id = ADSTERRA_CONTAINER_ID;
    persistentContainer.className = 'w-full';
  }
  return persistentContainer;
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
  if (typeof document === 'undefined') return;
  const container = getPersistentContainer();

  if (hasVisualAdContent(container)) {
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

  // Subscribe to global Adsterra load status
  useEffect(() => {
    const handleStatus = (loaded: boolean, failed: boolean) => {
      if (isActive) {
        onAdStateChangeRef.current?.(loaded, failed);
        if (loaded) onAdLoadedRef.current?.();
        else if (failed) onAdFailedRef.current?.();
      }
    };
    adStatusSubscribers.add(handleStatus);
    if (isActive) {
      handleStatus(sharedHasAd, sharedFailed);
    }
    return () => {
      adStatusSubscribers.delete(handleStatus);
    };
  }, [isActive]);

  // Observe visibility in viewport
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
      { rootMargin: '250px 0px', threshold: 0 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      updateVisibility(instanceId, false);
    };
  }, [instanceId]);

  // Attach the persistent Adsterra container into this slot when active
  useEffect(() => {
    const slot = slotRef.current;
    if (!isActive || !slot) {
      return;
    }

    const container = getPersistentContainer();
    if (container.parentNode !== slot) {
      slot.appendChild(container);
    }

    // Small delay allows React StrictMode double-mount to settle cleanly
    const timer = setTimeout(() => {
      ensureAdsterraLoaded();
    }, 100);

    return () => {
      clearTimeout(timer);
      if (container.parentNode === slot) {
        slot.removeChild(container);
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
