import { course, getSentence, type Exercise, type Lesson } from './content';
import type { HangulProgress } from './hangul-progress';

export type SpeechSpeed = 'slow' | 'normal';

export type SpeakingRating = 'fluent' | 'hesitant' | 'unable';
export type SpeakingHint = 'romanization' | 'start';

export interface Attempt {
  id: string;
  sessionId: string;
  lessonId: string;
  exerciseId: string;
  itemId: string;
  type: Exercise['type'];
  answer: string;
  correct: boolean;
  usedHint: boolean;
  retry: boolean;
  needsPractice: boolean;
  answeredAt: string;
  date: string;
  speakingRating?: SpeakingRating;
  independentSuccess?: boolean;
}

export interface Session {
  id: string;
  lessonId: string;
  date: string;
  queue: string[];
  position: number;
  stage: 'demo' | 'question' | 'feedback';
  usedHint: boolean;
  retry: boolean;
  lastAttemptId: string | null;
  carriedOver: boolean;
  includesSpeaking?: boolean;
  answerRevealed?: boolean;
  speakingHints?: SpeakingHint[];
  deferredRetryQueue?: boolean[];
  deferredRetryPending?: boolean;
}

export interface ItemProgress {
  attempts: number;
  needsPractice: boolean;
  lastPracticedAt: string;
}

export interface AssessmentAnswer {
  itemId: string;
  answer: string | null;
  result: 'correct' | 'incorrect' | 'uncertain';
}

export type Assessment =
  | { status: 'in-progress'; answers: AssessmentAnswer[] }
  | { status: 'completed'; completedAt: string; answers: AssessmentAnswer[] }
  | { status: 'skipped'; completedAt: string };

export interface Progress {
  version: 1;
  assessment: Assessment | null;
  hangul?: HangulProgress;
  itemProgress: Record<string, ItemProgress>;
  attempts: Attempt[];
  favorites: string[];
  settings: { speechSpeed: SpeechSpeed; silentMode?: boolean };
  studyDates: string[];
  introducedSentenceIds: string[];
  completedLessonIds: string[];
  activeSessions: Record<string, Session>;
}

const STORAGE_KEY = 'korean-learning-progress';

export function localDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function uniqueId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function emptyProgress(): Progress {
  return {
    version: 1,
    assessment: null,
    itemProgress: {},
    attempts: [],
    favorites: [],
    settings: { speechSpeed: 'normal' },
    studyDates: [],
    introducedSentenceIds: [],
    completedLessonIds: [],
    activeSessions: {},
  };
}

export function loadProgress(): { progress: Progress; error: string | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { progress: emptyProgress(), error: null };
    const parsed = JSON.parse(raw) as Progress;
    if (parsed.version !== 1 || !parsed.activeSessions || !Array.isArray(parsed.attempts)) {
      throw new Error('Invalid progress');
    }
    return { progress: parsed, error: null };
  } catch {
    return {
      progress: emptyProgress(),
      error: '無法讀取瀏覽器中的學習進度。請確認瀏覽器允許網站儲存資料。',
    };
  }
}

export function saveProgress(progress: Progress): string | null {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    return null;
  } catch {
    return '無法儲存學習進度。瀏覽器儲存空間可能無法使用或已滿，這次仍可繼續練習。';
  }
}

export function getLesson(id: string): Lesson | undefined {
  return course.lessons.find((lesson) => lesson.id === id);
}

export function currentExercise(session: Session): Exercise | undefined {
  const lesson = getLesson(session.lessonId);
  const id = session.queue[session.position];
  return lesson?.exercises.find((exercise) => exercise.id === id);
}

function withSession(progress: Progress, session: Session): Progress {
  return {
    ...progress,
    activeSessions: { ...progress.activeSessions, [session.lessonId]: session },
  };
}

function stageFor(progress: Progress, lesson: Lesson, exerciseId: string | undefined): Session['stage'] {
  const exercise = lesson.exercises.find((item) => item.id === exerciseId);
  if (!exercise) return 'question';
  return progress.introducedSentenceIds.includes(exercise.sentenceId) ? 'question' : 'demo';
}

export function startSession(
  progress: Progress,
  lesson: Lesson,
  queue?: string[],
  carriedOver = false,
  deferredRetryQueue?: boolean[],
): Progress {
  const items = queue ?? lesson.exercises.map((exercise) => exercise.id);
  return withSession(progress, {
    id: uniqueId(),
    lessonId: lesson.id,
    date: localDate(),
    queue: items,
    position: 0,
    stage: stageFor(progress, lesson, items[0]),
    usedHint: false,
    retry: deferredRetryQueue?.[0] ?? false,
    lastAttemptId: null,
    carriedOver,
    includesSpeaking: true,
    ...(deferredRetryQueue ? { deferredRetryQueue, deferredRetryPending: deferredRetryQueue[0] ?? false } : {}),
  });
}

export function updateSession(progress: Progress, lessonId: string, changes: Partial<Session>): Progress {
  const session = progress.activeSessions[lessonId];
  if (!session) return progress;
  return withSession(progress, { ...session, ...changes });
}

export function finishDemo(progress: Progress, lessonId: string): Progress {
  const session = progress.activeSessions[lessonId];
  const exercise = currentExercise(session);
  if (!exercise) return progress;
  return updateSession(
    {
      ...progress,
      introducedSentenceIds: [...new Set([...progress.introducedSentenceIds, exercise.sentenceId])],
    },
    lessonId,
    { stage: 'question', usedHint: false },
  );
}

export function nextExercise(progress: Progress, lessonId: string): Progress {
  const session = progress.activeSessions[lessonId];
  const lesson = getLesson(lessonId);
  if (!session || !lesson) return progress;
  const position = session.position + 1;
  let next = updateSession(progress, lessonId, {
    position,
    stage: stageFor(progress, lesson, session.queue[position]),
    usedHint: false,
    retry: session.deferredRetryQueue?.[position] ?? false,
    deferredRetryPending: session.deferredRetryQueue?.[position] ?? false,
    answerRevealed: false,
    speakingHints: [],
    lastAttemptId: null,
  });
  if (position >= session.queue.length) {
    next = {
      ...next,
      completedLessonIds: [...new Set([...next.completedLessonIds, lessonId])],
    };
  }
  return next;
}

export function isAnswered(session: Session): boolean {
  return session.stage === 'feedback' || (session.retry && !session.deferredRetryPending);
}

function addSpeakingToExistingSessions(progress: Progress): Progress {
  let next = progress;
  for (const session of Object.values(progress.activeSessions)) {
    const lesson = getLesson(session.lessonId);
    if (!lesson || session.includesSpeaking || session.position >= session.queue.length) continue;
    const speaking = lesson.exercises
      .filter((exercise) => exercise.type === 'speaking' && !session.queue.includes(exercise.id))
      .map((exercise) => exercise.id);
    next = updateSession(next, session.lessonId, {
      queue: [...session.queue, ...speaking],
      includesSpeaking: true,
    });
  }
  return next;
}

export function resumeSessions(progress: Progress): Progress {
  let next = addSpeakingToExistingSessions(progress);
  for (const session of Object.values(progress.activeSessions)) {
    const lesson = getLesson(session.lessonId);
    if (!lesson) continue;
    if (session.position >= session.queue.length) continue;
    if (session.date !== localDate()) {
      next = rolloverSession(next, session.lessonId);
    } else if (isAnswered(session)) {
      next = nextExercise(next, session.lessonId);
    }
  }
  return next;
}

export function rolloverSession(progress: Progress, lessonId: string): Progress {
  const session = progress.activeSessions[lessonId];
  const lesson = getLesson(lessonId);
  if (!session || !lesson || session.date === localDate()) return progress;
  if (session.position >= session.queue.length) return progress;
  const start = session.position + (isAnswered(session) ? 1 : 0);
  const remaining = session.queue.slice(start);
  if (remaining.length === 0) return nextExercise(progress, lessonId);
  const next = startSession(progress, lesson, remaining, true, session.deferredRetryQueue?.slice(start));
  if (!isAnswered(session) && (session.usedHint || session.answerRevealed)) {
    return updateSession(next, lessonId, {
      usedHint: session.usedHint,
      speakingHints: session.speakingHints ?? [],
      answerRevealed: session.answerRevealed ?? false,
    });
  }
  return next;
}

export function recordAnswer(
  progress: Progress,
  lessonId: string,
  answer: string,
  correct: boolean,
  speakingRating?: SpeakingRating,
): Progress {
  const session = progress.activeSessions[lessonId];
  const exercise = currentExercise(session);
  if (!exercise || session.stage !== 'question') return progress;
  if (exercise.type === 'speaking' && (!session.answerRevealed || !speakingRating)) return progress;
  const now = new Date();
  const date = localDate(now);
  const needsPractice = !correct || session.usedHint || session.retry;
  const queue = [...session.queue];
  let deferredRetryQueue = session.deferredRetryQueue;
  if (exercise.type === 'speaking' && speakingRating === 'unable' && !session.retry) {
    const flags = session.queue.map((_, index) => session.deferredRetryQueue?.[index] ?? false);
    const index = Math.min(session.position + 3, queue.length);
    queue.splice(index, 0, exercise.id);
    flags.splice(index, 0, true);
    deferredRetryQueue = flags;
  }
  const attempt: Attempt = {
    id: uniqueId(),
    sessionId: session.id,
    lessonId,
    exerciseId: exercise.id,
    itemId: getSentence(exercise.sentenceId).id,
    type: exercise.type,
    answer,
    correct,
    usedHint: session.usedHint,
    retry: session.retry,
    needsPractice,
    answeredAt: now.toISOString(),
    date,
    ...(speakingRating
      ? {
          speakingRating,
          independentSuccess: speakingRating === 'fluent' && !session.usedHint && !session.retry,
        }
      : {}),
  };
  const previous = progress.itemProgress[attempt.itemId];
  const next: Progress = {
    ...progress,
    attempts: [...progress.attempts, attempt],
    studyDates: [...new Set([...progress.studyDates, date])],
    itemProgress: {
      ...progress.itemProgress,
      [attempt.itemId]: {
        attempts: (previous?.attempts ?? 0) + 1,
        needsPractice: session.retry ? (previous?.needsPractice ?? needsPractice) : needsPractice,
        lastPracticedAt: attempt.answeredAt,
      },
    },
  };
  return updateSession(next, lessonId, {
    stage: 'feedback',
    lastAttemptId: attempt.id,
    deferredRetryPending: false,
    queue,
    ...(deferredRetryQueue ? { deferredRetryQueue } : {}),
  });
}
