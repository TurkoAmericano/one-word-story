import { useEffect, useRef } from 'react';

const REFRESH_INTERVAL_MS = 10 * 1000;
// Stop after this long without a visit, so a forgotten tab doesn't keep the
// server and database awake. Coming back to the tab starts it again.
const IDLE_LIMIT_MS = 30 * 60 * 1000;

// Calls refresh regularly while the page is visible, and straight away when the
// user comes back to it.
const useAutoRefresh = (refresh, enabled = true) => {
  const latestRefresh = useRef(refresh);

  useEffect(() => {
    latestRefresh.current = refresh;
  });

  useEffect(() => {
    if (!enabled) return undefined;

    let lastActive = Date.now();

    const interval = setInterval(() => {
      if (!document.hidden && Date.now() - lastActive < IDLE_LIMIT_MS) {
        latestRefresh.current();
      }
    }, REFRESH_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        lastActive = Date.now();
        latestRefresh.current();
      }
    };

    const handleActivity = () => {
      const wasIdle = Date.now() - lastActive >= IDLE_LIMIT_MS;
      lastActive = Date.now();
      if (wasIdle) latestRefresh.current();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pointerdown', handleActivity);
    window.addEventListener('keydown', handleActivity);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pointerdown', handleActivity);
      window.removeEventListener('keydown', handleActivity);
    };
  }, [enabled]);
};

export default useAutoRefresh;
