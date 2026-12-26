import { course, listeningLessons, type Exercise } from './content.ts';
import type { Progress } from './progress.ts';

export const courseLessons = [...course.lessons, ...listeningLessons];
export const courseExercises = courseLessons.flatMap((lesson) => lesson.exercises);
const exercisesById = new Map(courseExercises.map((exercise) => [exercise.id, exercise]));

function equivalentKey(exercise: Exercise): string {
  return exercise.type === 'listening'
    ? `${exercise.sentenceId}:listening:${exercise.relatedSentenceId ?? ''}`
    : `${exercise.sentenceId}:${exercise.type}`;
}

export function learnedExerciseCheck(progress: Progress): (exercise: Exercise) => boolean {
  const learned = new Set<string>();
  const equivalents = new Set<string>();
  const spoken = new Set<string>();

  for (const attempt of progress.attempts) {
    learned.add(attempt.exerciseId);
    const original = exercisesById.get(attempt.exerciseId);
    if (original) {
      equivalents.add(equivalentKey(original));
      if (original.type === 'speaking') spoken.add(original.sentenceId);
    }
  }
  for (const lesson of courseLessons) {
    if (progress.completedLessonIds.includes(lesson.id)) {
      for (const exercise of lesson.exercises) {
        learned.add(exercise.id);
        equivalents.add(equivalentKey(exercise));
      }
    }
  }
  return (exercise) =>
    learned.has(exercise.id) ||
    equivalents.has(equivalentKey(exercise)) ||
    ((exercise.type === 'choice' || exercise.type === 'ordering') && spoken.has(exercise.sentenceId));
}

export function completeLearnedLessons(progress: Progress): Progress {
  const learned = learnedExerciseCheck(progress);
  const completed = courseLessons
    .filter((lesson) => !progress.completedLessonIds.includes(lesson.id) &&
      lesson.exercises.length > 0 && lesson.exercises.every(learned))
    .map((lesson) => lesson.id);
  return completed.length > 0
    ? { ...progress, completedLessonIds: [...progress.completedLessonIds, ...completed] }
    : progress;
}
