import { course, listeningLessons, type Exercise } from './content.ts';
import { dueHangulIds, getHangul } from './hangul-progress.ts';
import { hangulItems } from './hangul-content.ts';
import { localDate, type Attempt, type Progress } from './progress.ts';
import { REVIEW_INTERVALS } from './review-intervals.ts';
import { courseExercises } from './learning.ts';
import { supplementalListening } from './simulation-content.ts';
import { encodeHangulItem } from './practice-ids.ts';

export const RESPONSE_LIMIT_MS = 15000;
export { HANGUL_REVIEW_PREFIX } from './practice-ids.ts';

export interface SentenceReview {
  sentenceId: string;
  reviewDate: string;
  successes: number;
  speakingDays: string[];
  listening: boolean;
  mastered: boolean;
  needsPractice: boolean;
  slow: boolean;
  responseTimeMs: number;
  lastAdvanced: string | null;
  weakenedOn: string | null;
  speakingLapsed: boolean;
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return localDate(new Date(year, month - 1, day + days));
}

export function scenarioMastery(
  progress: Progress,
  scenarioId: string,
  reviews: Record<string, SentenceReview> = sentenceReviews(progress),
) {
  const ids = new Set(course.lessons.filter((lesson) => lesson.scenarioId === scenarioId)
    .flatMap((lesson) => lesson.exercises.map((exercise) => exercise.sentenceId)));
  const sentences = course.sentences.filter((sentence) => sentence.core && ids.has(sentence.id));
  const attempted = new Set(progress.attempts.map((attempt) => attempt.itemId));
  return {
    total: sentences.length,
    mastered: sentences.filter((sentence) => reviews[sentence.id]?.mastered).length,
    learned: sentences.filter((sentence) => attempted.has(sentence.id)).length,
  };
}

export function completedRecalls(progress: Progress, sentenceId: string, type: 'speaking' | 'listening' = 'speaking'): number {
  return progress.attempts.filter((attempt) =>
    attempt.itemId === sentenceId && attempt.type === type && !attempt.silent,
  ).length;
}

export function timerEnabled(progress: Progress, exercise: Exercise | undefined): boolean {
  if (!exercise || (exercise.type !== 'speaking' && exercise.type !== 'listening')) return false;
  return completedRecalls(progress, exercise.sentenceId, exercise.type) >= 2;
}

function blank(sentenceId: string, date: string): SentenceReview {
  return {
    sentenceId,
    reviewDate: addDays(date, 1),
    successes: 0,
    speakingDays: [],
    listening: false,
    mastered: false,
    needsPractice: false,
    slow: false,
    responseTimeMs: 0,
    lastAdvanced: null,
    weakenedOn: null,
    speakingLapsed: false,
  };
}

function relatedId(attempt: Attempt): string | undefined {
  if (attempt.type !== 'listening' || attempt.silent) return undefined;
  return attempt.relatedSentenceId ??
    listeningLessons.flatMap((lesson) => lesson.exercises)
      .find((exercise) => exercise.id === attempt.exerciseId)?.relatedSentenceId;
}

export function sentenceReviews(progress: Progress): Record<string, SentenceReview> {
  const result: Record<string, SentenceReview> = {};
  const learned = new Set<string>();
  const intervals = REVIEW_INTERVALS;

  for (const attempt of progress.attempts) {
    const date = attempt.date;
    const existing = learned.has(attempt.itemId) ? result[attempt.itemId] : undefined;
    const item = existing ?? { ...blank(attempt.itemId, date), listening: result[attempt.itemId]?.listening ?? false };
    result[attempt.itemId] = item;
    learned.add(attempt.itemId);
    const tomorrow = addDays(date, 1);
    const failed = !attempt.correct && attempt.speakingRating !== 'hesitant';
    const slow = Boolean(attempt.timedOut);
    const weak = attempt.usedHint || slow || attempt.speakingRating === 'hesitant';

    if (attempt.silent) {
      if (failed || attempt.usedHint) {
        item.reviewDate = tomorrow;
        item.weakenedOn = date;
        item.needsPractice = true;
      }
      if (failed) {
        item.speakingLapsed = true;
        const listening = listeningLessons.flatMap((lesson) => lesson.exercises)
          .find((exercise) => exercise.id === attempt.exerciseId && exercise.type === 'listening');
        const related = listening?.relatedSentenceId;
        if (related) {
          const core = result[related] ?? blank(related, date);
          result[related] = core;
          core.listening = false;
          if (learned.has(related)) {
            core.needsPractice = true;
            if (core.reviewDate > tomorrow) core.reviewDate = tomorrow;
            core.weakenedOn = date;
          }
        }
      }
    } else if (failed) {
      item.successes = 0;
      item.reviewDate = tomorrow;
      item.weakenedOn = date;
      item.needsPractice = true;
      item.slow = false;
      item.responseTimeMs = 0;
    } else if (weak) {
      if (!attempt.retry || item.reviewDate > tomorrow) item.reviewDate = tomorrow;
      item.weakenedOn = date;
      item.needsPractice = true;
      if (slow) {
        item.slow = true;
        item.responseTimeMs = attempt.responseTimeMs ?? RESPONSE_LIMIT_MS;
      }
    } else if (!attempt.retry) {
      const canAdvance = !existing ||
        (date >= item.reviewDate && item.lastAdvanced !== date && item.weakenedOn !== date);
      if (canAdvance) {
        item.successes += 1;
        item.reviewDate = addDays(date, intervals[Math.min(item.successes - 1, intervals.length - 1)]);
        item.lastAdvanced = date;
        item.needsPractice = false;
        item.slow = false;
        item.responseTimeMs = attempt.responseTimeMs ?? 0;
      } else if (item.weakenedOn !== date) {
        item.needsPractice = false;
        item.slow = false;
        item.responseTimeMs = attempt.responseTimeMs ?? 0;
      }
    }

    const independent = attempt.correct && !attempt.usedHint && !attempt.retry && !attempt.silent &&
      (!attempt.timedOut || attempt.type === 'listening') && (attempt.independentSuccess ?? true);

    if (!attempt.silent) {
      if (attempt.type === 'speaking') {
        if (failed) item.speakingLapsed = true;
        else if (independent && attempt.speakingRating === 'fluent') {
          if (!item.speakingDays.includes(date)) item.speakingDays.push(date);
          item.speakingLapsed = false;
        }
      } else if ((attempt.type === 'choice' || attempt.type === 'ordering') && failed) {
        item.speakingLapsed = true;
      }

      const related = relatedId(attempt);
      if (related) {
        const core = result[related] ?? blank(related, date);
        result[related] = core;
        if (failed) {
          core.listening = false;
          if (learned.has(related) && core.reviewDate > tomorrow) {
            core.reviewDate = tomorrow;
            core.weakenedOn = date;
          }
        } else if (independent) core.listening = true;
      }
    }
  }

  for (const id of progress.introducedSentenceIds) {
    if (!learned.has(id)) {
      const introduced = progress.introducedDates?.[id];
      const item = blank(id, introduced ?? localDate());
      if (!introduced) item.reviewDate = localDate();
      item.listening = result[id]?.listening ?? false;
      result[id] = item;
      learned.add(id);
    }
  }

  for (const [id, item] of Object.entries(result)) {
    // Listening to a partner response does not by itself introduce the learner's sentence.
    if (!learned.has(id)) {
      delete result[id];
      continue;
    }
    item.mastered = item.speakingDays.length >= 3 && item.listening && !item.speakingLapsed;
  }
  return result;
}

export function reviewExercise(
  sentenceId: string,
  progress?: Progress,
  reviews?: Record<string, SentenceReview>,
): Exercise | undefined {
  const exercises = courseExercises;
  const speaking = exercises.find((exercise) => exercise.sentenceId === sentenceId && exercise.type === 'speaking');
  if (speaking) return speaking;
  if (progress) {
    const listening = exercises.filter((exercise) =>
      exercise.sentenceId === sentenceId && exercise.type === 'listening');
    if (listening.length > 1) {
      const current = reviews ?? sentenceReviews(progress);
      const missing = listening.find((exercise) => {
        const related = exercise.relatedSentenceId ? current[exercise.relatedSentenceId] : undefined;
        return related && !related.listening;
      });
      if (missing) return missing;
    }
  }
  return exercises.find((exercise) => exercise.sentenceId === sentenceId && exercise.type === 'listening') ??
    exercises.find((exercise) => exercise.sentenceId === sentenceId && exercise.type === 'ordering') ??
    exercises.find((exercise) => exercise.sentenceId === sentenceId);
}

function getCourseExercise(id: string): Exercise | undefined {
  return courseExercises.find((exercise) => exercise.id === id) ??
    supplementalListening.find((exercise) => exercise.id === id);
}

export interface DueReview {
  id: string;
  kind: 'sentence' | 'hangul';
  itemId: string;
  priority: number;
  slowness: number;
  reviewDate: string;
}

export function hasReviewContent(progress: Progress): boolean {
  return Object.keys(sentenceReviews(progress)).length > 0 || Object.keys(getHangul(progress).items).length > 0 ||
    dueReviews(progress).length > 0;
}

export function dueReviews(progress: Progress): DueReview[] {
  const today = localDate();
  const reviews = sentenceReviews(progress);
  const deferred = new Set((progress.deferredExercises ?? []).map((item) => item.exerciseId));
  const due: DueReview[] = [];

  function addSentence(sentenceId: string, item: SentenceReview) {
    const exercise = reviewExercise(sentenceId, progress, reviews);
    if (!exercise || due.some((entry) => entry.id === exercise.id)) return;
    const isDeferred = deferred.has(exercise.id);
    due.push({
      id: exercise.id,
      kind: 'sentence',
      itemId: sentenceId,
      priority: isDeferred && !progress.settings.silentMode ? 0 :
        item && (item.needsPractice || item.slow) ? 1 : 2,
      slowness: item?.slow ? item.responseTimeMs : 0,
      reviewDate: item?.reviewDate ?? today,
    });
  }

  for (const item of Object.values(reviews)) {
    if (item.reviewDate <= today) addSentence(item.sentenceId, item);
  }

  if (!progress.settings.silentMode) {
    for (const pending of progress.deferredExercises ?? []) {
      const exercise = [...courseExercises, ...supplementalListening]
        .find((entry) => entry.id === pending.exerciseId);
      if (!exercise) continue;
      if (due.some((entry) => entry.id === exercise.id)) continue;
      const sameSentence = due.filter((entry) => entry.itemId === exercise.sentenceId);
      if (sameSentence.length > 0) {
        const distinctListening = exercise.type === 'listening' && sameSentence.every((entry) =>
          getCourseExercise(entry.id)?.type === 'listening');
        if (!distinctListening) continue;
      }
      due.push({
        id: exercise.id,
        kind: 'sentence',
        itemId: exercise.sentenceId,
        priority: 0,
        slowness: reviews[exercise.sentenceId]?.slow ? reviews[exercise.sentenceId].responseTimeMs : 0,
        reviewDate: reviews[exercise.sentenceId]?.reviewDate ?? today,
      });
    }
  }

  const hangul = getHangul(progress);
  for (const id of dueHangulIds(progress)) {
    if (!hangulItems.some((item) => item.id === id)) continue;
    const item = hangul.items[id];
    due.push({
      id: encodeHangulItem(id),
      kind: 'hangul',
      itemId: id,
      priority: item.needsPractice ? 1 : 2,
      slowness: 0,
      reviewDate: item.reviewDate,
    });
  }

  return due.sort((a, b) =>
    a.priority - b.priority ||
    b.slowness - a.slowness ||
    a.reviewDate.localeCompare(b.reviewDate),
  );
}
