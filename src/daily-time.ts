import type { Progress } from './progress';

let clock: { lessonId: string; sessionId: string; last: number } | null = null;

export function beginDailyClock(lessonId: string, sessionId: string) {
  clock = { lessonId, sessionId, last: Date.now() };
}

export function endDailyClock() {
  clock = null;
}

export function collectDailyTime(progress: Progress): Progress {
  if (!clock) return progress;
  const now = Date.now();
  const delta = Math.max(0, now - clock.last);
  clock.last = now;
  const session = progress.activeSessions[clock.lessonId];
  if (!delta || !session?.daily || session.id !== clock.sessionId) return progress;
  return {
    ...progress,
    activeSessions: {
      ...progress.activeSessions,
      [clock.lessonId]: {
        ...session,
        daily: { ...session.daily, elapsedMs: session.daily.elapsedMs + delta },
      },
    },
  };
}
