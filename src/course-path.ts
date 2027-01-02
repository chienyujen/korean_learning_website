import { course, type Lesson, type Scenario } from './content';
import { hangulLessons } from './hangul-content';
import { getHangul, isActive, pendingVowelIntro } from './hangul-progress';
import type { Progress } from './progress';
import { scenarioMastery, sentenceReviews } from './review';

export type PathNodeState = 'completed' | 'current' | 'upcoming';

export type ActivityStatus = 'start' | 'resume' | 'repeat';

export interface PathActivity {
  kind: 'lesson';
  status: ActivityStatus;
}

function activityStatus(resumable: boolean, completed: boolean): ActivityStatus {
  return resumable ? 'resume' : completed ? 'repeat' : 'start';
}

export type PathNode = {
  id: string;
  title: string;
  description: string;
  state: PathNodeState;
  activities: PathActivity[];
} & ({ kind: 'hangul'; startId: string } | { kind: 'travel'; lesson: Lesson });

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
        const session = progress.activeSessions[lesson.id];
        nodes.push({
          kind: 'travel', id: lesson.id, title: lesson.title, description: lesson.description, lesson,
          ...progressOf(Boolean(session && session.position < session.queue.length), progress.completedLessonIds.includes(lesson.id)),
        });
      }
    }
    const { mastered, total } = scenarioMastery(progress, scenario.id, reviews);
    return { scenario, mastered, total, nodes };
  });
}
