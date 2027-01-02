import { course, listeningLessons, type Lesson, type Scenario } from './content';
import { hangulLessons } from './hangul-content';
import { getHangul, isActive, pendingVowelIntro } from './hangul-progress';
import { isAnswered, simulationUnlocked, type Progress } from './progress';
import { scenarioMastery, sentenceReviews } from './review';
import { simulationLessonId } from './simulation-content';

export type PathNodeState = 'completed' | 'current' | 'upcoming';

export type ActivityStatus = 'start' | 'resume' | 'repeat';

export type PathActivity =
  | { kind: 'lesson'; status: ActivityStatus }
  | { kind: 'listening'; status: ActivityStatus; lesson: Lesson }
  | { kind: 'simulation'; status: ActivityStatus; dialogueId: string; locked: boolean }
  | { kind: 'dialogue'; status: 'start'; lesson: Lesson };

function activityStatus(resumable: boolean, completed: boolean): ActivityStatus {
  return resumable ? 'resume' : completed ? 'repeat' : 'start';
}

export type PathNode = {
  id: string;
  title: string;
  description: string;
  state: PathNodeState;
  activities: PathActivity[];
} & (
  | { kind: 'hangul'; startId: string }
  | { kind: 'travel'; lesson: Lesson; inProgress?: { answered: number; total: number } }
);

/** The lesson whose dialogue may be read, once that lesson is completed. */
export function readableDialogueLesson(progress: Progress, lessonId: string | null | undefined): Lesson | undefined {
  if (!lessonId || !progress.completedLessonIds.includes(lessonId)) return undefined;
  return course.lessons.find((item) => item.id === lessonId);
}

function activeSession(progress: Progress, id: string) {
  const session = progress.activeSessions[id];
  return session && session.position < session.queue.length ? session : undefined;
}

/** Each travel lesson maps to one dialogue and one listening set. */
function travelActivities(progress: Progress, lesson: Lesson, completed: boolean): PathActivity[] {
  const dialogueId = lesson.dialogueIds[0];
  const listening = listeningLessons.find((item) => item.dialogueIds.includes(dialogueId));
  const activities: PathActivity[] = [];
  if (listening) {
    activities.push({
      kind: 'listening', lesson: listening,
      status: activityStatus(Boolean(activeSession(progress, listening.id)), progress.completedLessonIds.includes(listening.id)),
    });
  }
  activities.push({
    kind: 'simulation', dialogueId, locked: !simulationUnlocked(progress, dialogueId),
    status: activityStatus(
      Boolean(activeSession(progress, simulationLessonId(dialogueId))),
      (progress.completedSimulations?.[dialogueId] ?? 0) > 0,
    ),
  });
  if (completed) activities.push({ kind: 'dialogue', status: 'start', lesson });
  return activities;
}

export interface PathSection {
  scenario: Scenario;
  mastered: number;
  total: number;
  nodes: PathNode[];
}

/** Derives the ordered course path: one Hangul lesson opens each travel scenario. */
export function coursePath(progress: Progress): PathSection[] {
  const reviews = sentenceReviews(progress);
  let currentFound = false;
  const hangulProgress = getHangul(progress);
  const intro = pendingVowelIntro(progress);
  const stateOf = (completed: boolean): PathNodeState => {
    if (completed) return 'completed';
    if (currentFound) return 'upcoming';
    currentFound = true;
    return 'current';
  };
  const progressOf = (resumable: boolean, completed: boolean): Pick<PathNode, 'state' | 'activities'> => ({
    state: stateOf(completed),
    activities: [{ kind: 'lesson', status: activityStatus(resumable, completed) }],
  });

  return course.scenarios.map((scenario, index) => {
    const hangul = hangulLessons[index];
    const nodes: PathNode[] = [];
    if (hangul) {
      const completed = hangulProgress.completedLessonIds.includes(hangul.id);
      // Keep the full vowel lesson once it has been started or completed.
      const useIntro = hangul.id === 'vowels' && !completed && !isActive(hangulProgress.sessions.vowels);
      const start = (useIntro && intro) || hangul;
      nodes.push({
        kind: 'hangul', id: hangul.id, startId: start.id, title: hangul.title, description: start.description,
        ...progressOf(isActive(hangulProgress.sessions[start.id]), completed),
      });
    }
    for (const lesson of course.lessons) {
      if (lesson.scenarioId === scenario.id) {
        const session = activeSession(progress, lesson.id);
        const completed = progress.completedLessonIds.includes(lesson.id);
        const { state, activities } = progressOf(Boolean(session), completed);
        nodes.push({
          kind: 'travel', id: lesson.id, title: lesson.title, description: lesson.description, lesson, state,
          activities: [...activities, ...travelActivities(progress, lesson, completed)],
          inProgress: session && {
            answered: Math.min(session.position + (isAnswered(session) ? 1 : 0), session.queue.length),
            total: session.queue.length,
          },
        });
      }
    }
    const { mastered, total } = scenarioMastery(progress, scenario.id, reviews);
    return { scenario, mastered, total, nodes };
  });
}
