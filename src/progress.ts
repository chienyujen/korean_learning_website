import { course, getSentence, listeningLessons, type Exercise, type Lesson } from './content';
import { isHangulLearned, type HangulProgress } from './hangul-progress';
import { completeLearnedLessons, courseExercises, courseLessons } from './learning';
import { hangulLessons } from './hangul-content';
import { dueReviews, RESPONSE_LIMIT_MS, reviewExercise, sentenceReviews } from './review';
import { getSimulationLesson, getSimulationTurn, supplementalListening, simulationLessonId, simulationScripts, type SimulationScript } from './simulation-content';
import { decodeHangulItem, isSimulationId, simulationDialogueFromLesson } from './practice-ids';
import { DEFERRED_LESSON_ID, REVIEW_LESSON_ID, EXTRA_LESSON_ID, FAVORITES_LESSON_ID, isDailyLesson } from './practice-ids';
import { getPracticeMode } from './practice-modes';
import { queueEntries, resetQuestion, withQueueEntries } from './session-queue';
import { type SessionBase, type Timing, type DailyItemDetails } from './session-base';
import { deferredAfterAnswer, deferPartnerListening } from './deferred-progress';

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

export interface Session extends SessionBase {
  lastAttemptId: string | null;
  includesSpeaking?: boolean;
  answerRevealed?: boolean;
  speakingHints?: SpeakingHint[];
  deferredRetryQueue?: boolean[];
  deferredRetryPending?: boolean;
  nonAudioFallback?: boolean;
  silentExposed?: boolean;
  timing?: Timing;
  hangulAnswer?: string;
  daily?: {
    items: Record<string, DailyItemDetails>;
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

export function localDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function uniqueId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export { emptyProgress, loadProgress, saveProgress } from './progress-storage';

export {
  DEFERRED_LESSON_ID,
  REVIEW_LESSON_ID,
  DAILY_LESSON_ID,
  EXTRA_LESSON_ID,
  FAVORITES_LESSON_ID,
  isDailyLesson,
} from './practice-ids';

export function isAudioExercise(exercise: Exercise | undefined): boolean {
  return exercise?.type === 'speaking' || exercise?.type === 'listening';
}

export function getLesson(id: string): Lesson | undefined {
  const simulation = getSimulationLesson(id);
  if (simulation) return simulation;
  const mode = getPracticeMode(id);
  if (mode) {
    const exercises = [...courseExercises, ...supplementalListening];
    return {
      id,
      scenarioId: course.scenarios[0].id,
      title: mode.title,
      description: mode.description,
      dialogueIds: [],
      exercises: mode.audioOnly ? exercises.filter((exercise) => isAudioExercise(exercise)) : exercises,
    };
  }
  return courseLessons.find((lesson) => lesson.id === id);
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
  const entries = queueEntries(current);
  const start = current.position;
  const remaining = entries.slice(start).filter((entry, offset) =>
    (offset === 0 && isAnswered(current)) || entry.retry || pending.includes(entry.id));
  for (const id of pending) {
    if (!remaining.some((entry) => entry.id === id)) remaining.push({ id, retry: false });
  }
  if (remaining.length === 0) return next;
  const changedCurrent = remaining[0].id !== current.queue[start];
  next = updateSession(next, DEFERRED_LESSON_ID, {
    ...withQueueEntries(current, [...entries.slice(0, start), ...remaining]),
    ...(changedCurrent
      ? resetQuestion(stageFor(next, lesson, remaining[0].id), remaining[0].retry)
      : {}),
  });
  return next;
}

export function currentExercise(session: Session): Exercise | undefined {
  const lesson = getLesson(session.lessonId);
  const id = session.queue[session.position];
  if (isDailyLesson(session.lessonId) && isSimulationId(id)) {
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

export function skipRemainingSimulationTurns(session: Session, index: number): number {
  if (!isDailyLesson(session.lessonId) || index <= 0 || index >= session.queue.length) return index;
  const previous = dailySimulationScript(session, session.queue[index - 1]);
  if (!previous) return index;
  while (index < session.queue.length && dailySimulationScript(session, session.queue[index])?.id === previous.id) {
    index++;
  }
  return index;
}

export function simulationDialogueId(session: Session): string {
  if (!isDailyLesson(session.lessonId)) return simulationDialogueFromLesson(session.lessonId);
  return dailySimulationScript(session, session.queue[session.position])?.dialogueId ?? '';
}

function withSession(progress: Progress, session: Session): Progress {
  return {
    ...progress,
    activeSessions: { ...progress.activeSessions, [session.lessonId]: session },
  };
}

function stageFor(progress: Progress, lesson: Lesson, exerciseId: string | undefined): Session['stage'] {
  const hangulId = decodeHangulItem(exerciseId);
  if (isDailyLesson(lesson.id) && hangulId !== null) {
    const id = hangulId;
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
  const reset = resetQuestion(
    stageFor(progress, lesson, session.queue[position]),
    session.deferredRetryQueue?.[position] ?? false,
  );
  if (session.nonAudioFallback === undefined) delete reset.nonAudioFallback;
  if (session.silentExposed === undefined) delete reset.silentExposed;
  let next = updateSession(progress, lessonId, {
    ...simulationChanges,
    position,
    ...reset,
    ...(session.timing !== undefined ? { timing: undefined } : {}),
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
  if (position >= session.queue.length && (getPracticeMode(lessonId)?.marksLessonComplete ?? true) && !session.simulation) {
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
          item.itemIds.every((id) => isHangulLearned(next, id)))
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

function queueAfterAnswer(
  session: Session,
  exercise: Exercise,
  correct: boolean,
  speakingRating?: SpeakingRating,
): Pick<Session, 'queue' | 'deferredRetryQueue'> {
  const lessonId = session.lessonId;
  const entries = queueEntries(session);
  let persistRetryFlags = Boolean(session.deferredRetryQueue);
  if (!correct && speakingRating !== 'hesitant' && !session.retry) {
    // Keep the original dialogue continuous and retry failed turns after it ends.
    let index = session.simulation ? entries.length : Math.min(session.position + 3, entries.length);
    if (isDailyLesson(lessonId)) {
      if (session.simulation) {
        index = session.position + 1;
        while (index < entries.length &&
          dailySimulationScript(session, entries[index].id)?.id === session.simulation.scriptId) index++;
      } else {
        index = skipRemainingSimulationTurns(session, index);
      }
    }
    entries.splice(index, 0, { id: exercise.id, retry: true });
    persistRetryFlags = true;
  }
  return withQueueEntries(session, entries, persistRetryFlags);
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
  const updatedQueue = queueAfterAnswer(session, exercise, correct, speakingRating);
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
  const deferredExercises = deferredAfterAnswer(
    progress, session, exercise, silent, session.simulation ? simulationDialogueId(session) : '',
  );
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
    ...updatedQueue,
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

  const entries = queueEntries(existing);
  const remaining = entries.slice(existing.position).filter((entry, offset) => {
    const isCurrent = offset === 0;
    const retry = entry.retry || (isCurrent && existing.retry);
    return (isCurrent && isAnswered(existing)) || retry || due.includes(entry.id);
  });
  for (const id of due) {
    if (!remaining.some((entry) => entry.id === id)) remaining.push({ id, retry: false });
  }
  if (remaining.length === 0) {
    return updateSession(next, REVIEW_LESSON_ID, { position: existing.queue.length });
  }
  const changed = remaining[0].id !== existing.queue[existing.position];
  return updateSession(next, REVIEW_LESSON_ID, {
    ...withQueueEntries(existing, [...entries.slice(0, existing.position), ...remaining], true),
    ...(changed ? {
      ...resetQuestion(stageFor(next, lesson, remaining[0].id), remaining[0].retry),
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
  const entries = queueEntries(session);
  const previous = entries.slice(0, session.position);
  const remaining = entries.slice(session.position).filter((entry, offset) => {
    const exercise = lesson.exercises.find((item) => item.id === entry.id);
    const keepAnswered = offset === 0 && isAnswered(session);
    return keepAnswered || (exercise && favorites.has(exercise.sentenceId));
  });
  if (includeNew) {
    const present = new Set(entries.slice(0, session.position).concat(remaining).map((entry) =>
      lesson.exercises.find((exercise) => exercise.id === entry.id)?.sentenceId,
    ));
    for (const exercise of favoriteExercises(progress)) {
      if (!present.has(exercise.sentenceId)) {
        remaining.push({ id: exercise.id, retry: false });
      }
    }
  }
  const changedCurrent = remaining[0]?.id !== session.queue[session.position];
  return updateSession(progress, FAVORITES_LESSON_ID, {
    ...withQueueEntries(session, [...previous, ...remaining]),
    ...(changedCurrent ? {
      ...resetQuestion(stageFor(progress, lesson, remaining[0]?.id), remaining[0]?.retry ?? false),
      timing: undefined,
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
