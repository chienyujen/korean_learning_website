import { listeningLessons, type Exercise } from './content';
import { courseExercises, courseLessons } from './learning';
import { DEFERRED_LESSON_ID } from './practice-ids';
import { isAudioExercise, type Progress, type Session } from './progress';
import { getSimulationTurn, partnerListeningExercise } from './simulation-content';

type DeferredExercise = NonNullable<Progress['deferredExercises']>[number];

export function deferPartnerListening(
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

export function deferredAfterAnswer(
  progress: Progress,
  session: Session,
  exercise: Exercise,
  silent: boolean,
  dialogueId: string,
): DeferredExercise[] | undefined {
  const lessonId = session.lessonId;
  let deferredExercises = progress.deferredExercises;
  if (session.simulation) {
    const turn = getSimulationTurn(exercise.id);
    const immediateRetry = session.retry && !session.deferredRetryPending;
    const previousAttempt = progress.attempts.find((item) => item.id === session.lastAttemptId);
    if (turn && silent && (!immediateRetry || previousAttempt?.silent)) {
      deferredExercises = deferPartnerListening(deferredExercises, dialogueId, turn.partnerIds);
    }
  }
  if (isAudioExercise(exercise)) {
    const immediateRetry = session.retry && !session.deferredRetryPending;
    const previousAttempt = progress.attempts.find((item) => item.id === session.lastAttemptId);
    const deferredExercise = session.simulation
      ? courseExercises
          .find((item) => item.type === exercise.type && item.sentenceId === exercise.sentenceId) ?? exercise
      : exercise;
    if (silent) {
      if (!immediateRetry || previousAttempt?.silent) {
        const existing = deferredExercises ?? [];
        if (!existing.some((item) => item.exerciseId === deferredExercise.id)) {
          const originalLesson = courseLessons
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
  return deferredExercises;
}
