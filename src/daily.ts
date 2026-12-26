import { course, listeningLessons, type Exercise } from './content';
import { findSimulationScript, simulationScripts, supplementalListening } from './simulation-content';
import { learnedExerciseCheck } from './learning';
import { queueEntries, withQueueEntries, type QueueEntry } from './session-queue';
import { hangulItems, hangulLessons } from './hangul-content';
import { getHangul, priorityVowelIds } from './hangul-progress';
import {
  DAILY_LESSON_ID,
  EXTRA_LESSON_ID,
  getLesson,
  isAnswered,
  localDate,
  nextSimulationScript,
  rolloverSession,
  simulationUnlocked,
  startSession,
  updateSession,
  type Progress,
  type Session,
} from './progress';
import { addDays, dueReviews, HANGUL_REVIEW_PREFIX, reviewExercise, sentenceReviews } from './review';

export interface DailyItem {
  id: string;
  kind: 'review' | 'new' | 'simulation';
  seconds: number;
}

const ITEM_SECONDS = 60;
const TOTAL_SECONDS = 15 * 60;
const REVIEW_SECONDS = 5 * 60;
const QUICK_VOWELS = ['hangul-vowel-a', 'hangul-vowel-eo', 'hangul-vowel-o', 'hangul-vowel-eu'];

export function travelCourse(): Exercise[] {
  const result: Exercise[] = [];
  const added = new Set<string>();
  for (const lesson of course.lessons) {
    result.push(...lesson.exercises);
    for (const listening of listeningLessons) {
      if (!added.has(listening.id) &&
          listening.dialogueIds.some((id) => lesson.dialogueIds.includes(id))) {
        result.push(...listening.exercises);
        added.add(listening.id);
      }
    }
  }
  for (const listening of listeningLessons) {
    if (!added.has(listening.id)) result.push(...listening.exercises);
  }
  return result;
}

export { learnedExerciseCheck } from './learning';

export function hangulLearned(progress: Progress, id: string): boolean {
  const item = getHangul(progress).items[id];
  return Boolean(item && (item.attempts > 0 || (item.introduced && !item.needsPractice)));
}

function newHangul(progress: Progress): string[] {
  const hangul = getHangul(progress);
  const priority = priorityVowelIds(progress);
  const initial = progress.assessment?.status === 'completed' ? priority : QUICK_VOWELS;
  const ordered = [
    ...initial,
    ...hangulLessons.flatMap((lesson) => {
      if (lesson.id === 'vowels' && progress.assessment?.status === 'completed') return [];
      if (hangul.completedLessonIds.includes(lesson.id)) return [];
      return lesson.itemIds;
    }),
  ];
  return [...new Set(ordered)]
    .filter((id) => !hangulLearned(progress, id))
    .map((id) => `${HANGUL_REVIEW_PREFIX}${id}`);
}

export function dailyReviews(progress: Progress): string[] {
  const all = travelCourse();
  const result: string[] = [];
  const deferredSentences = new Set<string>();

  if (!progress.settings.silentMode) {
    for (const pending of progress.deferredExercises ?? []) {
      const exercise = all.find((item) => item.id === pending.exerciseId) ??
        supplementalListening.find((item) => item.id === pending.exerciseId);
      if (exercise && !result.includes(exercise.id)) {
        result.push(exercise.id);
        deferredSentences.add(exercise.sentenceId);
      }
    }
  }

  const answered = new Set(progress.attempts.map((attempt) => attempt.itemId));
  const learned = learnedExerciseCheck(progress);
  const pendingSentences = new Set(all.filter((exercise) => !learned(exercise)).map((exercise) => exercise.sentenceId));
  const pendingHangul = new Set(newHangul(progress));
  for (const review of dueReviews(progress)) {
    if (review.kind === 'sentence' && deferredSentences.has(review.itemId)) continue;
    // Content whose demonstration was seen but never answered remains part of new learning.
    if (review.kind === 'sentence' && !answered.has(review.itemId) && pendingSentences.has(review.itemId)) continue;
    if (review.kind === 'hangul' && pendingHangul.has(review.id)) continue;
    if (!result.includes(review.id)) result.push(review.id);
  }
  return result;
}

function furtherReviews(progress: Progress): string[] {
  const reviews = sentenceReviews(progress);
  const sentences = Object.values(reviews)
    .sort((a, b) =>
      Number(b.needsPractice || b.slow) - Number(a.needsPractice || a.slow) ||
      Number(a.mastered) - Number(b.mastered) ||
      a.reviewDate.localeCompare(b.reviewDate))
    .map((item) => reviewExercise(item.sentenceId, progress, reviews)?.id)
    .filter((id): id is string => Boolean(id));
  const hangul = Object.entries(getHangul(progress).items)
    .filter(([id]) => hangulLearned(progress, id))
    .sort(([, a], [, b]) =>
      Number(b.needsPractice) - Number(a.needsPractice) ||
      a.reviewDate.localeCompare(b.reviewDate))
    .map(([id]) => `${HANGUL_REVIEW_PREFIX}${id}`);

  const result = [...dailyReviews(progress)];
  // Alternate sentence and Hangul practice when earlier reviews are not yet due.
  for (let index = 0; index < Math.max(sentences.length, hangul.length); index++) {
    for (const id of [sentences[index], hangul[index]]) {
      if (id && !result.includes(id)) result.push(id);
    }
  }
  return result;
}

export function duration(items: DailyItem[], kind?: DailyItem['kind']): number {
  return items.filter((item) => !kind || item.kind === kind)
    .reduce((sum, item) => sum + item.seconds, 0);
}

export function sessionItems(session: Session): DailyItem[] {
  if (!session.daily) return [];
  const daily = session.daily;
  return session.queue.flatMap((id, index) => session.deferredRetryQueue?.[index] ? [] : [{
    id,
    kind: daily.items[id]?.kind ?? 'new',
    seconds: daily.items[id]?.seconds ?? ITEM_SECONDS,
  }]);
}

export type ExtraMode = 'review' | 'new';

export function isFinalWeek(date = localDate()): boolean {
  return date >= '2027-03-26' && date <= '2027-04-01';
}

function planFinalWeek(progress: Progress, extra?: ExtraMode): DailyItem[] {
  const all = travelCourse();
  const byId = new Map([...all, ...supplementalListening].map((exercise) => [exercise.id, exercise]));
  const sentences = new Map(course.sentences.map((sentence) => [sentence.id, sentence]));
  const learned = new Set(progress.attempts.map((attempt) => attempt.itemId));
  for (const lesson of [...course.lessons, ...listeningLessons]) {
    if (progress.completedLessonIds.includes(lesson.id)) {
      for (const exercise of lesson.exercises) learned.add(exercise.sentenceId);
    }
  }

  const deferred = new Map<string, string[]>();
  if (!progress.settings.silentMode) {
    for (const pending of progress.deferredExercises ?? []) {
      const exercise = byId.get(pending.exerciseId);
      if (exercise && learned.has(exercise.sentenceId)) {
        deferred.set(exercise.sentenceId, [...(deferred.get(exercise.sentenceId) ?? []), exercise.id]);
      }
    }
  }

  const reviews = sentenceReviews(progress);
  const candidates: { ids: string[]; priority: number; reviewDate: string }[] = [];
  for (const item of Object.values(reviews)) {
    const sentence = sentences.get(item.sentenceId);
    if (!sentence || !learned.has(sentence.id)) continue;
    const pending = deferred.get(sentence.id);
    const exercise = reviewExercise(sentence.id, progress, reviews);
    const ids = pending?.length ? pending : exercise ? [exercise.id] : [];
    if (ids.length === 0) continue;
    const weak = item.needsPractice || item.slow;
    const priority = sentence.core
      ? weak ? 0 : pending ? 1 : !item.mastered ? 2 : 3
      : weak ? 4 : pending ? 5 : 6;
    candidates.push({ ids, priority, reviewDate: item.reviewDate });
  }
  for (const [id, item] of Object.entries(getHangul(progress).items)) {
    if (!hangulLearned(progress, id) || !hangulItems.some((entry) => entry.id === id)) continue;
    candidates.push({
      ids: [`${HANGUL_REVIEW_PREFIX}${id}`],
      priority: item.needsPractice ? 4 : 6,
      reviewDate: item.reviewDate,
    });
  }
  if (!progress.settings.silentMode) {
    // Partner lines skipped during a silent simulation may not have their own review record.
    const missing = (progress.deferredExercises ?? [])
      .map((pending) => byId.get(pending.exerciseId))
      .filter((exercise): exercise is Exercise => Boolean(exercise && !learned.has(exercise.sentenceId)))
      .map((exercise) => exercise.id);
    if (missing.length > 0) candidates.push({ ids: missing, priority: 5, reviewDate: localDate() });
  }
  candidates.sort((a, b) => a.priority - b.priority || a.reviewDate.localeCompare(b.reviewDate));
  const reviewIds = [...new Set(candidates.flatMap((candidate) => candidate.ids))];

  const basic = extra ? todaySession(progress, DAILY_LESSON_ID) : undefined;
  const practicedToday = new Set(
    Object.entries(basic?.daily?.items ?? {})
      .filter(([, item]) => item.kind === 'simulation')
      .map(([id]) => id),
  );
  const simulations = course.dialogues
    .filter((dialogue) => simulationUnlocked(progress, dialogue.id))
    .flatMap((dialogue) => {
      const script = nextSimulationScript(progress, dialogue.id);
      if (!script || script.turns.length === 0) return [];
      const core = dialogue.sentenceIds.map((id) => sentences.get(id)).filter((sentence) => sentence?.core);
      const weak = core.some((sentence) => {
        const review = sentence && reviews[sentence.id];
        return Boolean(review && (review.needsPractice || review.slow));
      });
      return [{
        weak,
        repeated: simulationScripts(dialogue.id).some((item) =>
          item.turns.some((turn) => practicedToday.has(turn.id))),
        completed: progress.completedSimulations?.[dialogue.id] ?? 0,
        items: script.turns.map((turn): DailyItem => ({
          id: turn.id,
          kind: 'simulation',
          seconds: turn.learnerId ? ITEM_SECONDS : ITEM_SECONDS / 2,
        })),
      }];
    })
    .sort((a, b) =>
      Number(a.repeated) - Number(b.repeated) ||
      Number(b.weak) - Number(a.weak) ||
      a.completed - b.completed);

  const selectedSimulations: DailyItem[] = [];
  let simulationIndex = 0;
  function addSimulations(limit: number) {
    while (simulationIndex < simulations.length) {
      const simulation = simulations[simulationIndex].items;
      if (duration(selectedSimulations) + duration(simulation) > limit) break;
      selectedSimulations.push(...simulation);
      simulationIndex++;
    }
  }

  // Reserve part of the session for complete dialogues, then fill unused time with reviews.
  addSimulations(reviewIds.length > 0 ? TOTAL_SECONDS / 2 : TOTAL_SECONDS);
  if (selectedSimulations.length === 0 && simulations.length > 0 &&
      duration(simulations[0].items) <= TOTAL_SECONDS) {
    selectedSimulations.push(...simulations[0].items);
    simulationIndex++;
  }

  const selectedReviews: DailyItem[] = [];
  for (const id of reviewIds) {
    if (duration(selectedReviews) + duration(selectedSimulations) + ITEM_SECONDS > TOTAL_SECONDS) break;
    selectedReviews.push({ id, kind: 'review', seconds: ITEM_SECONDS });
  }
  addSimulations(TOTAL_SECONDS - duration(selectedReviews));
  return [...selectedReviews, ...selectedSimulations];
}

export function planDaily(progress: Progress, extra?: ExtraMode): DailyItem[] {
  if (isFinalWeek()) return planFinalWeek(progress, extra);
  const used = new Set<string>();
  const reviews: DailyItem[] = [];
  const fresh: DailyItem[] = [];

  function add(target: DailyItem[], id: string, kind: DailyItem['kind'], limit: number): boolean {
    if (used.has(id)) return false;
    if (duration(target) + ITEM_SECONDS > limit) return false;
    used.add(id);
    target.push({ id, kind, seconds: ITEM_SECONDS });
    return true;
  }

  const learned = learnedExerciseCheck(progress);
  const travel = travelCourse().filter((exercise) => !learned(exercise)).map((exercise) => exercise.id);
  const hangul = newHangul(progress);

  function addNew(limit: number) {
    let h = 0;
    let t = 0;
    while (duration(fresh) + ITEM_SECONDS <= limit) {
      while (h < hangul.length && used.has(hangul[h])) h++;
      while (t < travel.length && used.has(travel[t])) t++;
      const hasHangul = h < hangul.length;
      const hasTravel = t < travel.length;
      if (!hasHangul && !hasTravel) break;
      const hangulTime = fresh.filter((item) => item.id.startsWith(HANGUL_REVIEW_PREFIX)).length * ITEM_SECONDS;
      const chooseHangul = hasHangul && (!hasTravel || hangulTime < (duration(fresh) + ITEM_SECONDS) / 3);
      if (chooseHangul) add(fresh, hangul[h++], 'new', limit);
      else add(fresh, travel[t++], 'new', limit);
    }
  }

  if (!extra) {
    for (const id of dailyReviews(progress)) {
      if (duration(reviews) >= REVIEW_SECONDS) break;
      add(reviews, id, 'review', REVIEW_SECONDS);
    }
    addNew(TOTAL_SECONDS - duration(reviews));
    // Once the course is exhausted, continue with previously learned material.
    for (const id of furtherReviews(progress)) {
      if (duration(reviews) + duration(fresh) >= TOTAL_SECONDS) break;
      add(reviews, id, 'review', TOTAL_SECONDS - duration(fresh));
    }
    return [...reviews, ...fresh];
  }

  if (extra === 'new') {
    addNew(TOTAL_SECONDS);
    for (const id of furtherReviews(progress)) {
      if (duration(reviews) + duration(fresh) >= TOTAL_SECONDS) break;
      add(reviews, id, 'review', TOTAL_SECONDS - duration(fresh));
    }
  } else {
    for (const id of furtherReviews(progress)) {
      if (duration(reviews) >= TOTAL_SECONDS) break;
      add(reviews, id, 'review', TOTAL_SECONDS);
    }
    addNew(TOTAL_SECONDS - duration(reviews));
  }
  return [...reviews, ...fresh];
}

export function todaySession(progress: Progress, id = DAILY_LESSON_ID): Session | undefined {
  const session = progress.activeSessions[id];
  return session?.date === localDate() ? session : undefined;
}

export function isFinished(session: Session | undefined): boolean {
  return Boolean(session && session.position >= session.queue.length);
}

export function startDaily(progress: Progress, extra?: ExtraMode): Progress {
  let next = rolloverSession(progress, DAILY_LESSON_ID);
  next = rolloverSession(next, EXTRA_LESSON_ID);
  const id = extra ? EXTRA_LESSON_ID : DAILY_LESSON_ID;
  if (extra && !isFinished(todaySession(next, DAILY_LESSON_ID))) return next;
  const existing = todaySession(next, id);
  if (existing) return skipCompletedElsewhere(next, id);

  const items = planDaily(next, extra);
  if (items.length === 0) return next;
  next = startSession(next, getLesson(id)!, items.map((item) => item.id));
  const first = items[0];
  const script = first.kind === 'simulation'
    ? course.dialogues.flatMap((dialogue) => simulationScripts(dialogue.id))
      .find((item) => item.turns.some((turn) => turn.id === first.id))
    : undefined;
  return updateSession(next, id, {
    daily: {
      items: Object.fromEntries(items.map((item) => [item.id, { kind: item.kind, seconds: item.seconds }])),
      elapsedMs: 0,
      newSentenceIds: [],
    },
    ...(script ? { stage: 'question' as const, simulation: { scriptId: script.id, attemptIds: [] } } : {}),
  });
}

const MAX_RESTORED_DEFERRED = REVIEW_SECONDS / ITEM_SECONDS;

// Return deferred audio practice to unfinished daily sessions when sound is restored.
export function restoreDeferredToDaily(progress: Progress): Progress {
  if (progress.settings.silentMode) return progress;
  let next = progress;
  const exercises = new Map([...travelCourse(), ...supplementalListening].map((exercise) => [exercise.id, exercise]));
  for (const id of [DAILY_LESSON_ID, EXTRA_LESSON_ID]) {
    const session = todaySession(next, id);
    if (!session?.daily || isFinished(session)) continue;
    const daily = session.daily;
    const additions: QueueEntry[] = [];
    const moved = new Set<number>();
    const items = { ...daily.items };

    let index = session.position + 1;
    const current = session.queue[session.position];
    if (daily.items[current]?.kind === 'simulation') {
      const script = findSimulationScript(current);
      while (index < session.queue.length && daily.items[session.queue[index]]?.kind === 'simulation' &&
             findSimulationScript(session.queue[index])?.id === script?.id) index++;
    }

    for (const pending of next.deferredExercises ?? []) {
      if (additions.length >= MAX_RESTORED_DEFERRED) break;
      const exerciseId = pending.exerciseId;
      if (!exercises.has(exerciseId) || additions.some((entry) => entry.id === exerciseId)) continue;
      if (current === exerciseId && !isAnswered(session)) continue;
      const later = session.queue.findIndex((queued, i) => i > session.position && queued === exerciseId);
      if (later >= 0) {
        const retry = Boolean(session.deferredRetryQueue?.[later]);
        // Preserve scheduled retries and avoid moving an item that is already next.
        if (retry) continue;
        moved.add(later);
      }
      additions.push({ id: exerciseId, retry: false });
    }
    if (additions.length === 0) continue;

    const entries = queueEntries(session);
    const before = entries.slice(0, index);
    const after = entries.slice(index).filter((_, i) => !moved.has(index + i));
    for (const entry of additions) {
      if (items[entry.id]?.kind !== 'new') items[entry.id] = { kind: 'review', seconds: ITEM_SECONDS };
    }
    next = updateSession(next, id, {
      ...withQueueEntries(session, [...before, ...additions, ...after]),
      daily: { ...daily, items },
    });
  }
  return next;
}

// If the learner practiced elsewhere during an interruption, skip new exercises already completed.
function skipCompletedElsewhere(progress: Progress, id: string): Progress {
  const session = progress.activeSessions[id];
  if (!session?.daily || isFinished(session)) return progress;
  const learned = learnedExerciseCheck(progress);
  const exercises = new Map(travelCourse().map((exercise) => [exercise.id, exercise]));
  const daily = session.daily;
  const queue = session.queue.slice(0, session.position);
  const flags = session.queue.slice(0, session.position).map((_, index) => session.deferredRetryQueue?.[index] ?? false);

  for (let index = session.position; index < session.queue.length; index++) {
    const itemId = session.queue[index];
    const retry = Boolean(session.deferredRetryQueue?.[index]);
    const preserve = retry || (index === session.position &&
      (isAnswered(session) || session.usedHint || session.answerRevealed || session.silentExposed ||
        Boolean(session.timing)));
    let completed = false;
    if (!preserve && daily.items[itemId]?.kind === 'new') {
      if (itemId.startsWith(HANGUL_REVIEW_PREFIX)) {
        completed = hangulLearned(progress, itemId.slice(HANGUL_REVIEW_PREFIX.length));
      } else {
        const exercise = exercises.get(itemId);
        completed = Boolean(exercise && learned(exercise));
      }
    }
    if (!completed) {
      queue.push(itemId);
      flags.push(retry);
    }
  }
  if (queue.length === session.queue.length) return progress;

  const currentId = queue[session.position];
  const changed = currentId !== session.queue[session.position];
  let stage = session.stage;
  if (changed) {
    if (!currentId) stage = 'question';
    else if (currentId.startsWith(HANGUL_REVIEW_PREFIX)) {
      stage = progress.hangul?.items[currentId.slice(HANGUL_REVIEW_PREFIX.length)]?.introduced ? 'question' : 'demo';
    } else {
      const exercise = exercises.get(currentId);
      stage = exercise && exercise.type !== 'listening' && !progress.introducedSentenceIds.includes(exercise.sentenceId)
        ? 'demo' : 'question';
    }
  }
  return updateSession(progress, id, {
    queue,
    ...(session.deferredRetryQueue ? { deferredRetryQueue: flags } : {}),
    ...(changed ? {
      stage,
      usedHint: false,
      retry: flags[session.position] ?? false,
      deferredRetryPending: flags[session.position] ?? false,
      answerRevealed: false,
      speakingHints: [],
      lastAttemptId: null,
      timing: undefined,
      nonAudioFallback: false,
      silentExposed: false,
    } : {}),
  });
}

export function calendarDifference(from: string, to: string): number {
  const utc = (value: string) => {
    const [year, month, day] = value.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((utc(to) - utc(from)) / 86400000);
}

export function studyStreak(progress: Progress): number {
  const dates = new Set([
    ...progress.studyDates,
    ...progress.attempts.map((attempt) => attempt.date),
    ...(progress.hangul?.attempts.map((attempt) => attempt.date) ?? []),
  ]);
  let day = localDate();
  if (!dates.has(day)) day = addDays(day, -1);
  let streak = 0;
  while (dates.has(day)) {
    streak++;
    day = addDays(day, -1);
  }
  return streak;
}

export function minutes(seconds: number): string {
  return String(Math.round((seconds / 60) * 10) / 10);
}
