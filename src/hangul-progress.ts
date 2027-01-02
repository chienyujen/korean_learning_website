import { getHangulItem, hangulLessons, vowelItems } from './hangul-content.ts';
import { REVIEW_INTERVALS } from './review-intervals.ts';
import { localDate, skipRemainingSimulationTurns, REVIEW_LESSON_ID, updateSession, type AssessmentAnswer, type Progress } from './progress.ts';
import { addDays } from './review.ts';
import { type SessionBase } from './session-base.ts';
import { queueEntries, withQueueEntries } from './session-queue.ts';

export interface HangulSession extends SessionBase {
  selected: string | null;
}

export interface HangulItemProgress {
  attempts: number;
  needsPractice: boolean;
  introduced: boolean;
  lastPracticedAt: string | null;
  reviewDate: string;
  successes: number;
}

export interface HangulAttempt {
  sessionId: string;
  lessonId: string;
  itemId: string;
  answer: string;
  correct: boolean;
  usedHint: boolean;
  retry: boolean;
  needsPractice: boolean;
  answeredAt: string;
  date: string;
}

export interface HangulProgress {
  items: Record<string, HangulItemProgress>;
  sessions: Record<string, HangulSession>;
  completedLessonIds: string[];
  attempts: HangulAttempt[];
}

export function getHangul(progress: Progress): HangulProgress {
  return progress.hangul ?? { items: {}, sessions: {}, completedLessonIds: [], attempts: [] };
}

export function startAssessment(progress: Progress): Progress {
  if (progress.assessment?.status === 'in-progress') return progress;
  return { ...progress, assessment: { status: 'in-progress', answers: [] } };
}

export function skipAssessment(progress: Progress): Progress {
  return { ...progress, assessment: { status: 'skipped', completedAt: new Date().toISOString() } };
}

export function answerAssessment(progress: Progress, itemId: string, answer: string | null): Progress {
  const assessment = progress.assessment;
  if (!assessment || assessment.status !== 'in-progress') return progress;
  const item = vowelItems[assessment.answers.length];
  if (!item || item.id !== itemId) return progress;
  const vowelAnswer = item.romanization;
  const result = answer === null ? 'uncertain' : answer === vowelAnswer ? 'correct' : 'incorrect';
  const answers: AssessmentAnswer[] = [...assessment.answers, { itemId, answer, result }];
  const now = new Date();
  const date = localDate(now);
  const next: Progress = {
    ...progress,
    assessment: { status: 'in-progress', answers },
    studyDates: [...new Set([...progress.studyDates, date])],
  };
  if (answers.length < vowelItems.length) return next;

  const hangul = getHangul(progress);
  const items = { ...hangul.items };
  for (const entry of answers) {
    const correct = entry.result === 'correct';
    items[entry.itemId] = {
      attempts: items[entry.itemId]?.attempts ?? 0,
      needsPractice: !correct,
      introduced: correct || (items[entry.itemId]?.introduced ?? false),
      lastPracticedAt: now.toISOString(),
      reviewDate: correct ? addDays(localDate(), 1) : date,
      successes: correct ? 1 : 0,
    };
  }
  return {
    ...next,
    assessment: { status: 'completed', completedAt: now.toISOString(), answers },
    hangul: { ...hangul, items },
  };
}

export function priorityVowelIds(progress: Progress): string[] {
  const assessment = progress.assessment;
  if (assessment?.status !== 'completed') return [];
  return assessment.answers.filter((answer) => answer.result !== 'correct').map((answer) => answer.itemId);
}

/** The targeted or shortened vowel session recommended after the assessment, until it is completed. */
export function pendingVowelIntro(progress: Progress): { id: 'quick-vowels' | 'priority'; description: string } | null {
  const { completedLessonIds } = getHangul(progress);
  if (progress.assessment?.status === 'skipped' && !completedLessonIds.includes('quick-vowels')) {
    return { id: 'quick-vowels', description: '先用 4 個母音做簡短複習，再學習其他韓文內容。' };
  }
  const priority = priorityVowelIds(progress);
  if (priority.length > 0 && !completedLessonIds.includes('priority')) {
    return { id: 'priority', description: `優先學習：${priority.map((id) => getHangulItem(id).korean).join('、')}` };
  }
  return null;
}

export function dueHangulIds(progress: Progress): string[] {
  const today = localDate();
  const untaughtPriority = new Set(
    getHangul(progress).completedLessonIds.includes('priority')
      ? []
      : priorityVowelIds(progress).filter((id) => (getHangul(progress).items[id]?.attempts ?? 0) === 0),
  );
  return Object.entries(getHangul(progress).items)
    .filter(([id, item]) => item.reviewDate <= today && !untaughtPriority.has(id))
    .sort(([, a], [, b]) => Number(b.needsPractice) - Number(a.needsPractice))
    .map(([id]) => id);
}

export function hangulTitle(lessonId: string): string {
  if (lessonId === 'priority') return '優先學習的母音';
  if (lessonId === 'quick-vowels') return '簡短母音複習';
  if (lessonId === 'review') return '韓文複習';
  return hangulLessons.find((lesson) => lesson.id === lessonId)?.title ?? '韓文課程';
}

function stageFor(hangul: HangulProgress, id: string | undefined): HangulSession['stage'] {
  if (!id) return 'question';
  return hangul.items[id]?.introduced ? 'question' : 'demo';
}

export function isActive(session: HangulSession | undefined): session is HangulSession {
  return Boolean(session && session.position < session.queue.length);
}

function answered(session: HangulSession): boolean {
  return session.stage === 'feedback' || session.retry;
}

export function setHangulSession(progress: Progress, session: HangulSession): Progress {
  const hangul = getHangul(progress);
  return { ...progress, hangul: { ...hangul, sessions: { ...hangul.sessions, [session.lessonId]: session } } };
}

export function startHangulSession(progress: Progress, lessonId: string, queue: string[], carriedOver = false): Progress {
  const hangul = getHangul(progress);
  return setHangulSession(progress, {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    lessonId,
    date: localDate(),
    queue,
    position: 0,
    stage: stageFor(hangul, queue[0]),
    usedHint: false,
    retry: false,
    selected: null,
    carriedOver,
  });
}

export function updateHangulSession(progress: Progress, lessonId: string, changes: Partial<HangulSession>): Progress {
  const session = getHangul(progress).sessions[lessonId];
  return session ? setHangulSession(progress, { ...session, ...changes }) : progress;
}

function introduceHangul(progress: Progress, id: string): Progress {
  const hangul = getHangul(progress);
  const previous = hangul.items[id];
  const item: HangulItemProgress = previous ? { ...previous, introduced: true } : {
    attempts: 0,
    needsPractice: true,
    introduced: true,
    lastPracticedAt: null,
    reviewDate: localDate(),
    successes: 0,
  };
  return { ...progress, hangul: { ...hangul, items: { ...hangul.items, [id]: item } } };
}

export function finishHangulDemo(progress: Progress, lessonId: string): Progress {
  const session = getHangul(progress).sessions[lessonId];
  const id = session?.queue[session.position];
  if (!session || !id) return progress;
  return updateHangulSession(introduceHangul(progress, id), lessonId, {
    stage: 'question',
    usedHint: false,
  });
}

export function finishUnifiedHangulDemo(progress: Progress, lessonId: string, itemId: string): Progress {
  return updateSession(introduceHangul(progress, itemId), lessonId, { stage: 'question' });
}

export function isHangulLearned(progress: Progress, id: string): boolean {
  const item = getHangul(progress).items[id];
  return Boolean(item && (item.attempts > 0 || (item.introduced && !item.needsPractice)));
}

export function nextHangul(progress: Progress, lessonId: string): Progress {
  const hangul = getHangul(progress);
  const session = hangul.sessions[lessonId];
  if (!isActive(session)) return progress;
  const position = session.position + 1;
  const next = updateHangulSession(progress, lessonId, {
    position,
    stage: stageFor(hangul, session.queue[position]),
    usedHint: false,
    retry: false,
    selected: null,
  });
  if (position >= session.queue.length) {
    const current = getHangul(next);
    return {
      ...next,
      hangul: {
        ...current,
        completedLessonIds: [...new Set([...current.completedLessonIds, lessonId])],
      },
    };
  }
  return next;
}

export function rolloverHangul(progress: Progress, lessonId: string): Progress {
  const session = getHangul(progress).sessions[lessonId];
  if (!isActive(session) || session.date === localDate()) return progress;
  const remaining = session.queue.slice(session.position + (answered(session) ? 1 : 0));
  if (remaining.length === 0) return nextHangul(progress, lessonId);
  const next = startHangulSession(progress, lessonId, remaining, true);
  if (!answered(session) && session.usedHint) {
    return updateHangulSession(next, lessonId, { usedHint: true });
  }
  return next;
}

export function resumeHangul(progress: Progress): Progress {
  let next = progress;
  for (const session of Object.values(getHangul(progress).sessions)) {
    if (!isActive(session)) continue;
    if (session.date !== localDate()) next = rolloverHangul(next, session.lessonId);
    else if (answered(session)) next = nextHangul(next, session.lessonId);
  }
  return next;
}

export function leaveHangul(progress: Progress, lessonId: string): Progress {
  const session = getHangul(progress).sessions[lessonId];
  return isActive(session) && answered(session) ? nextHangul(progress, lessonId) : progress;
}

export function recordHangulAnswer(progress: Progress, lessonId: string, answer: string): Progress {
  const base = getHangul(progress).sessions[lessonId]?.retry ? progress : rolloverHangul(progress, lessonId);
  const session = getHangul(base).sessions[lessonId];
  if (!isActive(session) || session.stage !== 'question') return base;
  const recorded = scoreHangulAnswer(base, lessonId, session.queue[session.position], session, answer);
  return updateHangulSession(recorded, lessonId, { stage: 'feedback', selected: answer });
}

function scoreHangulAnswer(
  base: Progress,
  lessonId: string,
  itemId: string,
  session: Pick<SessionBase, 'id' | 'usedHint' | 'retry'>,
  answer: string,
): Progress {
  const hangul = getHangul(base);
  const item = getHangulItem(itemId);
  const correct = answer === item.answer;
  const needsPractice = !correct || session.usedHint || session.retry;
  const now = new Date();
  const date = localDate(now);
  const previous = hangul.items[item.id];
  let itemProgress: HangulItemProgress;

  if (session.retry && previous) {
    itemProgress = { ...previous, attempts: previous.attempts + 1, lastPracticedAt: now.toISOString() };
  } else {
    const previousAttempts = hangul.attempts.filter((previousAttempt) => previousAttempt.itemId === item.id && !previousAttempt.retry);
    const assessment = base.assessment?.status === 'completed' ? base.assessment : undefined;
    const assessedToday = Boolean(assessment && localDate(new Date(assessment.completedAt)) === date &&
      assessment.answers.some((entry) => entry.itemId === item.id && entry.result === 'correct'));
    const weakenedToday = previousAttempts.some((item) => item.date === date && item.needsPractice);
    const practicedToday = previousAttempts.some((item) => item.date === date) || assessedToday;
    const scheduled = Boolean(previous && (previous.attempts > 0 || previous.successes > 0));
    const canAdvance = !scheduled ||
      (date >= previous!.reviewDate && !practicedToday && !weakenedToday);

    itemProgress = {
      attempts: (previous?.attempts ?? 0) + 1,
      needsPractice,
      introduced: true,
      lastPracticedAt: now.toISOString(),
      reviewDate: previous?.reviewDate ?? addDays(localDate(), 1),
      successes: previous?.successes ?? 0,
    };
    if (needsPractice) {
      itemProgress.successes = correct ? itemProgress.successes : 0;
      itemProgress.reviewDate = addDays(localDate(), 1);
    } else if (canAdvance) {
      itemProgress.successes += 1;
      itemProgress.reviewDate = addDays(
        localDate(),
        REVIEW_INTERVALS[Math.min(itemProgress.successes - 1, REVIEW_INTERVALS.length - 1)],
      );
    } else if (weakenedToday) {
      itemProgress.needsPractice = true;
    }
  }

  const attempt: HangulAttempt = {
    sessionId: session.id,
    lessonId,
    itemId: item.id,
    answer,
    correct,
    usedHint: session.usedHint,
    retry: session.retry,
    needsPractice,
    answeredAt: now.toISOString(),
    date,
  };
  return {
    ...base,
    studyDates: [...new Set([...base.studyDates, date])],
    hangul: {
      ...hangul,
      items: { ...hangul.items, [item.id]: itemProgress },
      attempts: [...hangul.attempts, attempt],
    },
  };
}

export function recordUnifiedHangulAnswer(progress: Progress, itemId: string, answer: string, lessonId = REVIEW_LESSON_ID): Progress {
  const review = progress.activeSessions[lessonId];
  if (!review || review.stage !== 'question') return progress;
  const recorded = scoreHangulAnswer(progress, lessonId, itemId, review, answer);
  const entries = queueEntries(review);
  let persistFlags = Boolean(review.deferredRetryQueue);
  if (answer !== getHangulItem(itemId).answer && !review.retry) {
    const index = skipRemainingSimulationTurns(review, Math.min(review.position + 3, entries.length));
    entries.splice(index, 0, { id: review.queue[review.position], retry: true });
    persistFlags = true;
  }
  return updateSession(recorded, lessonId, {
    stage: 'feedback',
    hangulAnswer: answer,
    deferredRetryPending: false,
    ...withQueueEntries(review, entries, persistFlags),
  });
}
