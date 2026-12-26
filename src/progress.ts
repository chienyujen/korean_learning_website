import { course, getSentence, listeningLessons, type Exercise, type Lesson } from './content';
import type { HangulProgress } from './hangul-progress';
import { completeLearnedLessons, courseExercises } from './learning';
import { hangulLessons } from './hangul-content';
import { dueReviews, RESPONSE_LIMIT_MS, reviewExercise, sentenceReviews } from './review';
import {
  getSimulationLesson,
  getSimulationTurn,
  partnerListeningExercise,
  SIMULATION_PREFIX,
  supplementalListening,
  simulationLessonId,
  simulationScripts,
  type SimulationScript,
} from './simulation-content';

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
  listeningSpeed?: SpeechSpeed;
  relatedSentenceId?: string;
  silent?: boolean;
  responseTimeMs?: number;
  timedOut?: boolean;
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
  nonAudioFallback?: boolean;
  silentExposed?: boolean;
  timing?: { elapsedMs: number; stopped: boolean; audioCompleted?: boolean };
  hangulAnswer?: string;
  daily?: {
    items: Record<string, { kind: 'review' | 'new' | 'simulation'; seconds: number }>;
    elapsedMs: number;
    newSentenceIds: string[];
  };
  simulation?: {
    scriptId: string;
    attemptIds: string[];
    partnerPlayed?: boolean;
    partnerFinished?: boolean;
    partnerHint?: boolean;
  };
  simulationSummary?: {
    scriptId: string;
    attemptIds: string[];
  };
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
  deferredExercises?: { lessonId: string; exerciseId: string }[];
  studyDates: string[];
  introducedSentenceIds: string[];
  introducedDates?: Record<string, string>;
  reviewSchedule?: Record<string, string>;
  completedLessonIds: string[];
  activeSessions: Record<string, Session>;
  completedSimulations?: Record<string, number>;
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

export const DEFERRED_LESSON_ID = 'deferred-practice';
export const REVIEW_LESSON_ID = 'due-review';
export const DAILY_LESSON_ID = 'daily-practice';
export const EXTRA_LESSON_ID = 'daily-extra';

export function isDailyLesson(id: string | undefined): boolean {
  return id === DAILY_LESSON_ID || id === EXTRA_LESSON_ID;
}
export const FAVORITES_LESSON_ID = 'favorite-practice';

export function isAudioExercise(exercise: Exercise | undefined): boolean {
  return exercise?.type === 'speaking' || exercise?.type === 'listening';
}

export function getLesson(id: string): Lesson | undefined {
  const simulation = getSimulationLesson(id);
  if (simulation) return simulation;
  if (id === DEFERRED_LESSON_ID) {
    return {
      id,
      scenarioId: course.scenarios[0].id,
      title: '補做延後練習',
      description: '補做先前延後的口說回想與聽力練習。',
      dialogueIds: [],
      exercises: [...courseExercises, ...supplementalListening]
        .filter((exercise) => isAudioExercise(exercise)),
    };
  }
  if (isDailyLesson(id)) {
    return {
      id,
      scenarioId: course.scenarios[0].id,
      title: id === DAILY_LESSON_ID ? '每日練習' : '加練',
      description: '複習已學內容，並學習韓文拼讀與旅遊句子。',
      dialogueIds: [],
      exercises: [...courseExercises, ...supplementalListening],
    };
  }
  if (id === FAVORITES_LESSON_ID) {
    return {
      id,
      scenarioId: course.scenarios[0].id,
      title: '收藏句練習',
      description: '集中練習您收藏的句子。',
      dialogueIds: [],
      exercises: [...courseExercises, ...supplementalListening],
    };
  }
  if (id === REVIEW_LESSON_ID) {
    return {
      id,
      scenarioId: course.scenarios[0].id,
      title: '間隔複習',
      description: '複習已學過且到期的句子與韓文項目。',
      dialogueIds: [],
      exercises: [...courseExercises, ...supplementalListening],
    };
  }
  return [...course.lessons, ...listeningLessons].find((lesson) => lesson.id === id);
}

export function isSilentSubstitute(progress: Progress, session: Session): boolean {
  return isAudioExercise(currentExercise(session)) &&
    Boolean(progress.settings.silentMode || session.nonAudioFallback);
}

function resetSimulationTurn(session: Session): Partial<Session> {
  if (!session.simulation) return {};
  return {
    simulation: {
      scriptId: session.simulation.scriptId,
      attemptIds: session.simulation.attemptIds,
    },
  };
}

export function silentExerciseType(exercise: Exercise): 'choice' | 'ordering' {
  const sentence = getSentence(exercise.sentenceId);
  if (sentence.words.length < 2) return 'choice';
  if (exercise.type === 'speaking') return 'ordering';
  const exercises = [...listeningLessons].flatMap((lesson) => lesson.exercises);
  const index = exercises.findIndex((item) => item.id === exercise.id);
  return index % 2 === 1 ? 'ordering' : 'choice';
}

export function startDeferredSession(progress: Progress): Progress {
  const lesson = getLesson(DEFERRED_LESSON_ID)!;
  let next = rolloverSession(progress, DEFERRED_LESSON_ID);
  const pending = (next.deferredExercises ?? []).map((item) => item.exerciseId);
  const existing = next.activeSessions[DEFERRED_LESSON_ID];
  if (!existing || existing.position >= existing.queue.length) {
    return pending.length ? startSession(next, lesson, pending) : next;
  }

  // Skip remaining items that were completed elsewhere, preserving answered feedback.
  const current = existing;
  const start = current.position;
  const remaining: string[] = [];
  const flags: boolean[] = [];
  for (let index = start; index < current.queue.length; index++) {
    const id = current.queue[index];
    const keepCurrentAnswered = index === start && isAnswered(current);
    const scheduledRetry = Boolean(current.deferredRetryQueue?.[index]);
    if (keepCurrentAnswered || scheduledRetry || pending.includes(id)) {
      remaining.push(id);
      flags.push(current.deferredRetryQueue?.[index] ?? false);
    }
  }
  for (const id of pending) {
    if (!remaining.includes(id)) {
      remaining.push(id);
      flags.push(false);
    }
  }
  if (remaining.length === 0) return next;
  const queue = [...current.queue.slice(0, start), ...remaining];
  const allFlags = [
    ...current.queue.slice(0, start).map((_, index) => current.deferredRetryQueue?.[index] ?? false),
    ...flags,
  ];
  const changedCurrent = remaining[0] !== current.queue[start];
  next = updateSession(next, DEFERRED_LESSON_ID, {
    queue,
    ...(current.deferredRetryQueue ? { deferredRetryQueue: allFlags } : {}),
    ...(changedCurrent
      ? {
          stage: stageFor(next, lesson, remaining[0]),
          usedHint: false,
          retry: flags[0],
          deferredRetryPending: flags[0],
          answerRevealed: false,
          speakingHints: [],
          lastAttemptId: null,
          nonAudioFallback: false,
          silentExposed: false,
        }
      : {}),
  });
  return next;
}

export function currentExercise(session: Session): Exercise | undefined {
  const lesson = getLesson(session.lessonId);
  const id = session.queue[session.position];
  if (isDailyLesson(session.lessonId) && id?.startsWith(SIMULATION_PREFIX)) {
    const script = dailySimulationScript(session, id);
    return script ? getSimulationLesson(simulationLessonId(script.dialogueId))?.exercises
      .find((exercise) => exercise.id === id) : undefined;
  }
  return lesson?.exercises.find((exercise) => exercise.id === id);
}

function dailySimulationScript(session: Session, id: string | undefined): SimulationScript | undefined {
  if (!isDailyLesson(session.lessonId) || !id || session.daily?.items[id]?.kind !== 'simulation') return undefined;
  for (const dialogue of course.dialogues) {
    for (const script of simulationScripts(dialogue.id)) {
      if (script.turns.some((turn) => turn.id === id)) return script;
    }
  }
  return undefined;
}

export function outsideDailySimulation(session: Session, index: number): number {
  if (!isDailyLesson(session.lessonId) || index <= 0 || index >= session.queue.length) return index;
  const previous = dailySimulationScript(session, session.queue[index - 1]);
  if (!previous) return index;
  while (index < session.queue.length && dailySimulationScript(session, session.queue[index])?.id === previous.id) {
    index++;
  }
  return index;
}

export function simulationDialogueId(session: Session): string {
  if (!isDailyLesson(session.lessonId)) return session.lessonId.slice(SIMULATION_PREFIX.length);
  return dailySimulationScript(session, session.queue[session.position])?.dialogueId ?? '';
}

function withSession(progress: Progress, session: Session): Progress {
  return {
    ...progress,
    activeSessions: { ...progress.activeSessions, [session.lessonId]: session },
  };
}

function stageFor(progress: Progress, lesson: Lesson, exerciseId: string | undefined): Session['stage'] {
  if (isDailyLesson(lesson.id) && exerciseId?.startsWith('review-hangul:')) {
    const id = exerciseId.slice('review-hangul:'.length);
    return progress.hangul?.items[id]?.introduced ? 'question' : 'demo';
  }
  const exercise = lesson.exercises.find((item) => item.id === exerciseId);
  if (!exercise || exercise.type === 'listening' || getSimulationLesson(lesson.id)) return 'question';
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
      introducedDates: {
        ...progress.introducedDates,
        [exercise.sentenceId]: progress.introducedDates?.[exercise.sentenceId] ?? localDate(),
      },
    },
    lessonId,
    { stage: 'question', usedHint: false },
  );
}

export function nextExercise(progress: Progress, lessonId: string): Progress {
  const session = progress.activeSessions[lessonId];
  const lesson = getLesson(lessonId);
  if (!session || !lesson) return progress;
  let position = session.position + 1;
  const embedded = isDailyLesson(lessonId) && Boolean(session.simulation);
  if (session.simulation && session.position < session.queue.length) {
    const turn = getSimulationTurn(session.queue[session.position]);
    if (turn && !turn.learnerId && isSilentSubstitute(progress, session)) {
      const deferredExercises = deferPartnerListening(
        progress.deferredExercises, simulationDialogueId(session), turn.partnerIds);
      if (deferredExercises) progress = { ...progress, deferredExercises };
    }
  }
  const currentScript = embedded ? dailySimulationScript(session, session.queue[session.position]) : undefined;
  const followingScript = isDailyLesson(lessonId)
    ? dailySimulationScript(session, session.queue[session.position + 1]) : undefined;
  const nextIsDialogueRetry = Boolean(session.deferredRetryQueue?.[session.position + 1]) &&
    !session.deferredRetryQueue?.[session.position];
  const continuesDialogue = Boolean(currentScript && followingScript && currentScript.id === followingScript.id &&
    !nextIsDialogueRetry);

  if (lessonId === EXTRA_LESSON_ID && (session.daily?.elapsedMs ?? 0) >= 15 * 60 * 1000 && !continuesDialogue) {
    position = session.queue.length;
  }
  const nextScript = dailySimulationScript(session, session.queue[position]);
  const simulationChanges: Partial<Session> = embedded || nextScript
    ? {
        simulation: continuesDialogue && position < session.queue.length
          ? { scriptId: session.simulation!.scriptId, attemptIds: session.simulation!.attemptIds }
          : nextScript ? { scriptId: nextScript.id, attemptIds: [] } : undefined,
      }
    : resetSimulationTurn(session);
  let next = updateSession(progress, lessonId, {
    ...simulationChanges,
    position,
    stage: stageFor(progress, lesson, session.queue[position]),
    usedHint: false,
    retry: session.deferredRetryQueue?.[position] ?? false,
    deferredRetryPending: session.deferredRetryQueue?.[position] ?? false,
    answerRevealed: false,
    speakingHints: [],
    lastAttemptId: null,
    ...(session.timing !== undefined ? { timing: undefined } : {}),
    ...(session.nonAudioFallback !== undefined ? { nonAudioFallback: false } : {}),
    ...(session.silentExposed !== undefined ? { silentExposed: false } : {}),
  });
  if ((position >= session.queue.length && session.simulation) || (embedded && !continuesDialogue)) {
    const dialogueId = embedded ? currentScript!.dialogueId : lesson.dialogueIds[0];
    const retryOnly = embedded && Boolean(session.deferredRetryQueue?.[session.position]);
    if (!retryOnly) {
      next = {
        ...next,
        completedSimulations: {
          ...next.completedSimulations,
          [dialogueId]: (next.completedSimulations?.[dialogueId] ?? 0) + 1,
        },
      };
      if (embedded && session.simulation) {
        next = updateSession(next, lessonId, {
          simulationSummary: {
            scriptId: session.simulation.scriptId,
            attemptIds: session.simulation.attemptIds,
          },
        });
      }
    }
  }
  if (position >= session.queue.length && lessonId !== REVIEW_LESSON_ID && lessonId !== FAVORITES_LESSON_ID && !session.simulation && !isDailyLesson(lessonId)) {
    next = {
      ...next,
      completedLessonIds: [...new Set([...next.completedLessonIds, lessonId])],
    };
  }
  next = completeLearnedLessons(next);
  if (isDailyLesson(lessonId)) {
    const hangul = next.hangul;
    if (hangul) {
      const finished = hangulLessons
        .filter((item) => !hangul.completedLessonIds.includes(item.id) &&
          item.itemIds.every((id) => (hangul.items[id]?.attempts ?? 0) > 0 ||
            Boolean(hangul.items[id]?.introduced && !hangul.items[id]?.needsPractice)))
        .map((item) => item.id);
      if (finished.length > 0) {
        next = { ...next, hangul: { ...hangul, completedLessonIds: [...hangul.completedLessonIds, ...finished] } };
      }
    }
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
  return completeLearnedLessons(next);
}

export function rolloverSession(progress: Progress, lessonId: string, preserveCurrent = false): Progress {
  const session = progress.activeSessions[lessonId];
  const lesson = getLesson(lessonId);
  if (!session || !lesson || session.date === localDate()) return progress;
  if (isDailyLesson(lessonId)) {
    // A submitted answer is still saved; afterwards the previous day's session is discarded.
    if (preserveCurrent) return progress;
    const activeSessions = { ...progress.activeSessions };
    delete activeSessions[lessonId];
    return { ...progress, activeSessions };
  }
  if (session.position >= session.queue.length) return progress;
  if (lessonId === REVIEW_LESSON_ID) {
    const due = dueReviews(progress).map((item) => item.id);
    const currentId = session.queue[session.position];
    if (due.length === 0) {
      return updateSession(progress, lessonId, {
        date: localDate(),
        position: session.queue.length,
        stage: 'question',
        timing: undefined,
      });
    }
    const next = startSession(progress, lesson, due, true);
    if (!isAnswered(session) && due.includes(currentId) &&
        (preserveCurrent || session.usedHint || session.answerRevealed || session.nonAudioFallback || session.silentExposed ||
          session.timing?.stopped)) {
      const reordered = [currentId, ...due.filter((id) => id !== currentId)];
      return updateSession(next, lessonId, {
        queue: reordered,
        stage: session.stage,
        usedHint: session.usedHint,
        speakingHints: session.speakingHints ?? [],
        answerRevealed: session.answerRevealed ?? false,
        ...(session.nonAudioFallback ? { nonAudioFallback: true } : {}),
        ...(session.silentExposed ? { silentExposed: true } : {}),
        ...(session.timing ? { timing: session.timing } : {}),
      });
    }
    return next;
  }
  const start = session.position + (isAnswered(session) ? 1 : 0);
  const remaining = session.queue.slice(start);
  if (remaining.length === 0) return nextExercise(progress, lessonId);
  let next = startSession(progress, lesson, remaining, true, session.deferredRetryQueue?.slice(start));
  if (session.simulation) {
    next = updateSession(next, lessonId, {
      simulation: isAnswered(session)
        ? { scriptId: session.simulation.scriptId, attemptIds: session.simulation.attemptIds }
        : session.simulation,
    });
  }
  if (!isAnswered(session) && (session.usedHint || session.answerRevealed || session.nonAudioFallback || session.silentExposed || session.timing)) {
    return updateSession(next, lessonId, {
      ...(session.timing ? { timing: session.timing } : {}),
      usedHint: session.usedHint,
      speakingHints: session.speakingHints ?? [],
      answerRevealed: session.answerRevealed ?? false,
      ...(session.nonAudioFallback ? { nonAudioFallback: true } : {}),
      ...(session.silentExposed ? { silentExposed: true } : {}),
    });
  }
  return next;
}

export function listeningSpeed(progress: Progress, sentenceId: string): SpeechSpeed {
  return progress.attempts.some((attempt) =>
    attempt.type === 'listening' && attempt.itemId === sentenceId && attempt.independentSuccess,
  ) ? 'normal' : 'slow';
}

type DeferredExercise = NonNullable<Progress['deferredExercises']>[number];

function deferPartnerListening(
  deferred: DeferredExercise[] | undefined,
  dialogueId: string,
  partnerIds: string[],
): DeferredExercise[] | undefined {
  let result = deferred;
  for (const partnerId of partnerIds) {
    const exercise = partnerListeningExercise(dialogueId, partnerId);
    if (!exercise) continue;
    const existing = result ?? [];
    if (existing.some((item) => item.exerciseId === exercise.id)) continue;
    const lesson = listeningLessons.find((item) => item.exercises.some((entry) => entry.id === exercise.id));
    result = [...existing, { lessonId: lesson?.id ?? DEFERRED_LESSON_ID, exerciseId: exercise.id }];
  }
  return result;
}

export function recordAnswer(
  progress: Progress,
  lessonId: string,
  answer: string,
  correct: boolean,
  speakingRating?: SpeakingRating,
  speed?: SpeechSpeed,
): Progress {
  const session = progress.activeSessions[lessonId];
  const exercise = currentExercise(session);
  if (!exercise || session.stage !== 'question') return progress;
  const silent = isSilentSubstitute(progress, session);
  if (!silent && exercise.type === 'speaking' && (!session.answerRevealed || !speakingRating)) return progress;
  const now = new Date();
  const date = localDate(now);
  const usedHint = session.usedHint ||
    (!silent && isAudioExercise(exercise) && Boolean(session.silentExposed)) ||
    (silent && Boolean(session.answerRevealed));
  const timed = !silent && (exercise.type === 'speaking' || exercise.type === 'listening') &&
    session.timing !== undefined;
  const timedOut = timed && session.timing!.elapsedMs > RESPONSE_LIMIT_MS;
  const needsPractice = !correct || usedHint || session.retry || timedOut;
  const queue = [...session.queue];
  let deferredRetryQueue = session.deferredRetryQueue;
  if (!correct && speakingRating !== 'hesitant' && !session.retry) {
    const flags = session.queue.map((_, index) => session.deferredRetryQueue?.[index] ?? false);
    // Keep the original dialogue continuous and retry failed turns after it ends.
    let index = session.simulation ? queue.length : Math.min(session.position + 3, queue.length);
    if (isDailyLesson(lessonId)) {
      if (session.simulation) {
        index = session.position + 1;
        while (index < queue.length &&
          dailySimulationScript(session, queue[index])?.id === session.simulation.scriptId) index++;
      } else {
        index = outsideDailySimulation(session, index);
      }
    }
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
    type: silent ? silentExerciseType(exercise) : exercise.type,
    answer,
    correct,
    usedHint,
    retry: session.retry,
    needsPractice,
    answeredAt: now.toISOString(),
    date,
    ...(timed ? { responseTimeMs: Math.round(session.timing!.elapsedMs), timedOut } : {}),
    ...(silent ? { silent: true, independentSuccess: false } : {}),
    ...(!silent && speakingRating
      ? {
          speakingRating,
          independentSuccess: speakingRating === 'fluent' && !usedHint && !session.retry && !timedOut,
        }
      : {}),
    ...(!silent && exercise.type === 'listening'
      ? {
          listeningSpeed: speed ?? listeningSpeed(progress, exercise.sentenceId),
          relatedSentenceId: exercise.relatedSentenceId,
          independentSuccess: correct && !usedHint && !session.retry,
        }
      : {}),
  };
  let daily = session.daily;
  if (daily) {
    const sentence = getSentence(attempt.itemId);
    const known = progress.attempts.some((item) => item.itemId === sentence.id) ||
      daily.items[exercise.id]?.kind === 'review';
    if (sentence.core && !known && !daily.newSentenceIds.includes(sentence.id)) {
      daily = { ...daily, newSentenceIds: [...daily.newSentenceIds, sentence.id] };
    }
  }
  const previous = progress.itemProgress[attempt.itemId];
  let deferredExercises = progress.deferredExercises;
  if (session.simulation) {
    const turn = getSimulationTurn(exercise.id);
    const immediateRetry = session.retry && !session.deferredRetryPending;
    const previousAttempt = progress.attempts.find((item) => item.id === session.lastAttemptId);
    if (turn && silent && (!immediateRetry || previousAttempt?.silent)) {
      deferredExercises = deferPartnerListening(deferredExercises, simulationDialogueId(session), turn.partnerIds);
    }
  }
  if (isAudioExercise(exercise)) {
    const immediateRetry = session.retry && !session.deferredRetryPending;
    const previousAttempt = progress.attempts.find((item) => item.id === session.lastAttemptId);
    const deferredExercise = session.simulation
      ? [...course.lessons, ...listeningLessons].flatMap((lesson) => lesson.exercises)
          .find((item) => item.type === exercise.type && item.sentenceId === exercise.sentenceId) ?? exercise
      : exercise;
    if (silent) {
      if (!immediateRetry || previousAttempt?.silent) {
        const existing = deferredExercises ?? [];
        if (!existing.some((item) => item.exerciseId === deferredExercise.id)) {
          const originalLesson = [...course.lessons, ...listeningLessons]
            .find((lesson) => lesson.exercises.some((item) => item.id === deferredExercise.id));
          deferredExercises = [
            ...existing,
            { lessonId: originalLesson?.id ?? lessonId, exerciseId: deferredExercise.id },
          ];
        }
      }
    } else if (deferredExercises) {
      deferredExercises = deferredExercises.filter((item) => item.exerciseId !== deferredExercise.id);
    }
  }
  const next: Progress = {
    ...progress,
    ...(deferredExercises ? { deferredExercises } : {}),
    attempts: [...progress.attempts, attempt],
    studyDates: [...new Set([...progress.studyDates, date])],
    itemProgress: {
      ...progress.itemProgress,
      [attempt.itemId]: {
        attempts: (previous?.attempts ?? 0) + 1,
        needsPractice: silent
          ? (previous?.needsPractice ?? false) || needsPractice
          : session.retry ? (previous?.needsPractice ?? needsPractice) : needsPractice,
        lastPracticedAt: attempt.answeredAt,
      },
    },
  };
  const reviewSchedule = Object.fromEntries(
    Object.values(sentenceReviews(next)).map((item) => [item.sentenceId, item.reviewDate]),
  );
  return updateSession({ ...next, reviewSchedule }, lessonId, {
    ...(daily ? { daily } : {}),
    ...(session.simulation ? {
      simulation: {
        ...session.simulation,
        attemptIds: [...session.simulation.attemptIds, attempt.id],
      },
    } : {}),
    stage: 'feedback',
    lastAttemptId: attempt.id,
    deferredRetryPending: false,
    queue,
    ...(deferredRetryQueue ? { deferredRetryQueue } : {}),
  });
}

export function simulationUnlocked(progress: Progress, dialogueId: string): boolean {
  return course.lessons.some((lesson) =>
    lesson.dialogueIds.includes(dialogueId) && progress.completedLessonIds.includes(lesson.id),
  );
}

export function nextSimulationScript(progress: Progress, dialogueId: string): SimulationScript | undefined {
  const scripts = simulationScripts(dialogueId);
  if (scripts.length === 0) return undefined;
  const completed = progress.completedSimulations?.[dialogueId] ?? 0;
  return completed === 0 || scripts.length === 1
    ? scripts[0]
    : scripts[1 + ((completed - 1) % (scripts.length - 1))];
}

export function startSimulation(progress: Progress, dialogueId: string): Progress {
  if (!simulationUnlocked(progress, dialogueId)) return progress;
  const id = simulationLessonId(dialogueId);
  const lesson = getLesson(id);
  const scripts = simulationScripts(dialogueId);
  if (!lesson || scripts.length === 0) return progress;
  const rolled = rolloverSession(progress, id);
  const existing = rolled.activeSessions[id];
  if (existing && existing.position < existing.queue.length) return rolled;
  const script = nextSimulationScript(rolled, dialogueId)!;
  return updateSession(startSession(rolled, lesson, script.turns.map((turn) => turn.id)), id, {
    stage: 'question',
    simulation: { scriptId: script.id, attemptIds: [] },
  });
}

export function startReviewSession(progress: Progress): Progress {
  const lesson = getLesson(REVIEW_LESSON_ID)!;
  const next = rolloverSession(progress, REVIEW_LESSON_ID);
  const due = dueReviews(next).map((item) => item.id);
  const existing = next.activeSessions[REVIEW_LESSON_ID];
  if (!existing || existing.position >= existing.queue.length) {
    return due.length ? startSession(next, lesson, due) : next;
  }

  const remaining: string[] = [];
  const flags: boolean[] = [];
  for (let index = existing.position; index < existing.queue.length; index++) {
    const id = existing.queue[index];
    const retry = Boolean(existing.deferredRetryQueue?.[index]) || (index === existing.position && existing.retry);
    if ((index === existing.position && isAnswered(existing)) || retry || due.includes(id)) {
      remaining.push(id);
      flags.push(existing.deferredRetryQueue?.[index] ?? false);
    }
  }
  for (const id of due) {
    if (!remaining.includes(id)) {
      remaining.push(id);
      flags.push(false);
    }
  }
  if (remaining.length === 0) {
    return updateSession(next, REVIEW_LESSON_ID, { position: existing.queue.length });
  }
  const changed = remaining[0] !== existing.queue[existing.position];
  return updateSession(next, REVIEW_LESSON_ID, {
    queue: [...existing.queue.slice(0, existing.position), ...remaining],
    deferredRetryQueue: [
      ...existing.queue.slice(0, existing.position).map((_, index) => existing.deferredRetryQueue?.[index] ?? false),
      ...flags,
    ],
    ...(changed ? {
      stage: stageFor(next, lesson, remaining[0]),
      usedHint: false,
      retry: flags[0],
      deferredRetryPending: flags[0],
      answerRevealed: false,
      speakingHints: [],
      lastAttemptId: null,
      nonAudioFallback: false,
      silentExposed: false,
      timing: undefined,
    } : {}),
  });
}

function favoriteExercises(progress: Progress): Exercise[] {
  const result: Exercise[] = [];
  for (const id of new Set(progress.favorites ?? [])) {
    const exercise = reviewExercise(id);
    if (exercise) result.push(exercise);
  }
  return result;
}

function syncFavoriteSession(progress: Progress, includeNew = false): Progress {
  const session = progress.activeSessions[FAVORITES_LESSON_ID];
  const lesson = getLesson(FAVORITES_LESSON_ID)!;
  if (!session || session.position >= session.queue.length) return progress;
  const favorites = new Set(progress.favorites ?? []);
  const remaining: string[] = [];
  const flags: boolean[] = [];
  for (let index = session.position; index < session.queue.length; index++) {
    const id = session.queue[index];
    const exercise = lesson.exercises.find((item) => item.id === id);
    const keepAnswered = index === session.position && isAnswered(session);
    if (keepAnswered || (exercise && favorites.has(exercise.sentenceId))) {
      remaining.push(id);
      flags.push(session.deferredRetryQueue?.[index] ?? false);
    }
  }
  const previous = session.queue.slice(0, session.position);
  if (includeNew) {
    const present = new Set([...previous, ...remaining].map((id) =>
      lesson.exercises.find((exercise) => exercise.id === id)?.sentenceId,
    ));
    for (const exercise of favoriteExercises(progress)) {
      if (!present.has(exercise.sentenceId)) {
        remaining.push(exercise.id);
        flags.push(false);
      }
    }
  }
  const queue = [...previous, ...remaining];
  const changedCurrent = remaining[0] !== session.queue[session.position];
  return updateSession(progress, FAVORITES_LESSON_ID, {
    queue,
    ...(session.deferredRetryQueue ? {
      deferredRetryQueue: [
        ...previous.map((_, index) => session.deferredRetryQueue?.[index] ?? false),
        ...flags,
      ],
    } : {}),
    ...(changedCurrent ? {
      stage: stageFor(progress, lesson, remaining[0]),
      usedHint: false,
      retry: flags[0] ?? false,
      deferredRetryPending: flags[0] ?? false,
      answerRevealed: false,
      speakingHints: [],
      lastAttemptId: null,
      timing: undefined,
      nonAudioFallback: false,
      silentExposed: false,
    } : {}),
  });
}

export function toggleFavorite(progress: Progress, sentenceId: string): Progress {
  const favorites = progress.favorites ?? [];
  const next = {
    ...progress,
    favorites: favorites.includes(sentenceId)
      ? favorites.filter((id) => id !== sentenceId)
      : [...favorites, sentenceId],
  };
  return favorites.includes(sentenceId) ? syncFavoriteSession(next) : next;
}

export function startFavoriteSession(progress: Progress): Progress {
  const queue = favoriteExercises(progress).map((exercise) => exercise.id);
  if (queue.length === 0) return progress;
  const next = syncFavoriteSession(rolloverSession(progress, FAVORITES_LESSON_ID), true);
  const existing = next.activeSessions[FAVORITES_LESSON_ID];
  if (existing && existing.position < existing.queue.length) return next;
  return startSession(next, getLesson(FAVORITES_LESSON_ID)!, queue);
}
