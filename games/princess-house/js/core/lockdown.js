/* Toddler-proof browser lockdown, fullscreen entry, Wake Lock, back-trap, and parent-gate helper. */

let wakeLockSentinel = null;
let guardPushed = false;
let initialized = false;

async function acquireWakeLock() {
  if (typeof navigator === 'undefined' || !navigator.wakeLock) return;
  try {
    if (document.visibilityState !== 'visible') return;
    if (wakeLockSentinel && !wakeLockSentinel.released) return;
    wakeLockSentinel = await navigator.wakeLock.request('screen');
    wakeLockSentinel.addEventListener('release', () => {
      wakeLockSentinel = null;
    });
  } catch (_err) {
    // Gracefully unsupported in headless/older browsers
  }
}

export function enterFullscreenAndLock() {
  if (typeof document === 'undefined') return;
  try {
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    }
  } catch (_err) {
    // Ignore when blocked by iframe/browser policy
  }
  try {
    if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('landscape').catch(() => {});
    }
  } catch (_err) {
    // Orientation lock is optional
  }
  acquireWakeLock();
  pushBackGuard();
}

export function pushBackGuard() {
  if (guardPushed || typeof history === 'undefined') return;
  try {
    history.pushState({ princessHouseGuard: true }, '');
    guardPushed = true;
  } catch (_err) {
    // Ignore in restricted iframe history
  }
}

export function installLockdown({ onBackPress, onResume } = {}) {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // Prevent pinch zoom, multi-touch hijacking, and pull-to-refresh
  window.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  window.addEventListener(
    'touchmove',
    (e) => {
      // Allow horizontal scrolling ONLY inside explicit scrollable carousels
      const allowScroll = e.target && e.target.closest && e.target.closest('[data-scroll-strip="true"]');
      if ((e.touches && e.touches.length > 1) || !allowScroll) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
    window.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
  });

  window.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    },
    { passive: false }
  );

  ['contextmenu', 'selectstart', 'dragstart'].forEach((evt) => {
    window.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
  });

  // Block disruptive browser shortcuts
  window.addEventListener(
    'keydown',
    (e) => {
      const key = (e.key || '').toLowerCase();
      if (
        key === 'f5' ||
        key === 'backspace' ||
        (e.altKey && (key === 'arrowleft' || key === 'arrowright')) ||
        ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0', 'r', 'w', 'l', 'p', 's'].includes(key))
      ) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  // Back-button guard (push back after first user gesture)
  window.addEventListener('popstate', () => {
    if (guardPushed) {
      try {
        history.pushState({ princessHouseGuard: true }, '');
      } catch (_err) {
        // Ignore
      }
      if (typeof onBackPress === 'function') onBackPress();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      acquireWakeLock();
      if (typeof onResume === 'function') onResume();
    }
  });
}

/* Single-pointer palm/mash guard: remembers the first active pointerId per element. */
export function createPointerGuard(cooldownMs = 140) {
  let activeId = null;
  let lastTrigger = 0;
  return {
    tryStart(e) {
      if (activeId !== null) return false;
      const now = performance.now();
      if (now - lastTrigger < cooldownMs) return false;
      activeId = e.pointerId;
      return true;
    },
    isActive(e) {
      return activeId === e.pointerId;
    },
    end(e) {
      if (activeId === e.pointerId) {
        activeId = null;
        lastTrigger = performance.now();
        return true;
      }
      return false;
    },
    reset() {
      activeId = null;
    },
  };
}

/* Parent gate: press-and-hold 3000ms with radial SVG progress callback. */
export function attachParentHold(buttonEl, { holdMs = 3000, ringCircleEl, onUnlock } = {}) {
  if (!buttonEl) return () => {};
  const circumference = ringCircleEl ? 2 * Math.PI * Number(ringCircleEl.getAttribute('r') || 22) : 138;
  if (ringCircleEl) {
    ringCircleEl.style.strokeDasharray = `${circumference}`;
    ringCircleEl.style.strokeDashoffset = `${circumference}`;
  }

  let rafId = 0;
  let startTs = 0;
  let pointerId = null;

  const setProgress = (p) => {
    if (ringCircleEl) {
      ringCircleEl.style.strokeDashoffset = `${circumference * (1 - Math.min(1, Math.max(0, p)))}`;
    }
  };

  const cancel = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    pointerId = null;
    startTs = 0;
    setProgress(0);
    buttonEl.classList.remove('is-holding');
  };

  const tick = (now) => {
    if (!startTs) return;
    const progress = (now - startTs) / holdMs;
    setProgress(progress);
    if (progress >= 1) {
      cancel();
      if (typeof onUnlock === 'function') onUnlock();
      return;
    }
    rafId = requestAnimationFrame(tick);
  };

  const onDown = (e) => {
    if (pointerId !== null) return;
    pointerId = e.pointerId;
    startTs = performance.now();
    buttonEl.classList.add('is-holding');
    try {
      buttonEl.setPointerCapture(e.pointerId);
    } catch (_err) {
      // Optional
    }
    rafId = requestAnimationFrame(tick);
  };

  const onUp = (e) => {
    if (e.pointerId === pointerId) cancel();
  };

  buttonEl.addEventListener('pointerdown', onDown);
  buttonEl.addEventListener('pointerup', onUp);
  buttonEl.addEventListener('pointercancel', onUp);
  buttonEl.addEventListener('pointerleave', onUp);

  return () => {
    cancel();
    buttonEl.removeEventListener('pointerdown', onDown);
    buttonEl.removeEventListener('pointerup', onUp);
    buttonEl.removeEventListener('pointercancel', onUp);
    buttonEl.removeEventListener('pointerleave', onUp);
  };
}
