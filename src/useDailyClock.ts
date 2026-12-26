import { useEffect, useRef } from 'react';
import { beginDailyClock, endDailyClock } from './daily-time';
import type { UpdateProgress } from './practice-ui';

export function useDailyClock(trackingId: string | null, trackingLesson: string | null, update: UpdateProgress) {
  const latest = useRef(update);
  latest.current = update;
  useEffect(() => {
    if (!trackingId || !trackingLesson) return;
    let running = false;
    const start = () => {
      if (running || document.visibilityState === 'hidden') return;
      beginDailyClock(trackingLesson, trackingId);
      running = true;
    };
    const flush = () => {
      if (running) latest.current((current) => current);
    };
    const stop = () => {
      if (!running) return;
      flush();
      endDailyClock();
      running = false;
    };
    const visibility = () => {
      if (document.visibilityState === 'hidden') stop();
      else start();
    };
    start();
    const interval = window.setInterval(flush, 5000);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', start);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', stop);
      window.removeEventListener('pageshow', start);
      stop();
    };
  }, [trackingId, trackingLesson]);

}
