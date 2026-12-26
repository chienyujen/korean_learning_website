import type { Session } from './progress';

export interface QueueEntry {
  id: string;
  retry: boolean;
}

export function queueEntries(session: Pick<Session, 'queue' | 'deferredRetryQueue'>): QueueEntry[] {
  return session.queue.map((id, index) => ({
    id,
    retry: session.deferredRetryQueue?.[index] ?? false,
  }));
}

export function withQueueEntries(
  session: Pick<Session, 'deferredRetryQueue'>,
  entries: QueueEntry[],
  persistFlags = Boolean(session.deferredRetryQueue),
): Pick<Session, 'queue' | 'deferredRetryQueue'> {
  return {
    queue: entries.map((entry) => entry.id),
    ...(persistFlags ? { deferredRetryQueue: entries.map((entry) => entry.retry) } : {}),
  };
}

export function resetQuestion(stage: Session['stage'], retry: boolean): Partial<Session> {
  return {
    stage,
    usedHint: false,
    retry,
    deferredRetryPending: retry,
    answerRevealed: false,
    speakingHints: [],
    lastAttemptId: null,
    nonAudioFallback: false,
    silentExposed: false,
  };
}
