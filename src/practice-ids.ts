export const HANGUL_REVIEW_PREFIX = 'review-hangul:';
export const SIMULATION_PREFIX = 'simulation-';

export type QueueItem =
  | { kind: 'hangul'; id: string; hangulId: string }
  | { kind: 'simulation'; id: string }
  | { kind: 'exercise'; id: string };

export function decodeQueueItem(id: string): QueueItem {
  if (id.startsWith(HANGUL_REVIEW_PREFIX)) {
    return { kind: 'hangul', id, hangulId: id.slice(HANGUL_REVIEW_PREFIX.length) };
  }
  if (id.startsWith(SIMULATION_PREFIX)) return { kind: 'simulation', id };
  return { kind: 'exercise', id };
}

export function encodeHangulItem(id: string): string {
  return `${HANGUL_REVIEW_PREFIX}${id}`;
}

export function decodeHangulItem(id: string | undefined): string | null {
  if (!id) return null;
  const item = decodeQueueItem(id);
  return item.kind === 'hangul' ? item.hangulId : null;
}

export function isSimulationId(id: string | undefined): boolean {
  return Boolean(id && decodeQueueItem(id).kind === 'simulation');
}

export function simulationLessonId(dialogueId: string): string {
  return `${SIMULATION_PREFIX}${dialogueId}`;
}

export function simulationDialogueFromLesson(lessonId: string): string {
  return lessonId.slice(SIMULATION_PREFIX.length);
}

export function simulationTurnId(scriptId: string, index: number): string {
  return `${scriptId}-turn-${index + 1}`;
}

export function simulationScriptFromTurn(turnId: string): string {
  return turnId.replace(/-turn-\d+$/, '');
}

export const DEFERRED_LESSON_ID = 'deferred-practice';
export const REVIEW_LESSON_ID = 'due-review';
export const DAILY_LESSON_ID = 'daily-practice';
export const EXTRA_LESSON_ID = 'daily-extra';

export function isDailyLesson(id: string | undefined): boolean {
  return id === DAILY_LESSON_ID || id === EXTRA_LESSON_ID;
}
export const FAVORITES_LESSON_ID = 'favorite-practice';
