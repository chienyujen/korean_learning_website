import { getHangulItem, hangulLessons, vowelItems } from './hangul-content.ts';
import { REVIEW_INTERVALS } from './review-intervals.ts';
import { localDate, outsideDailySimulation, REVIEW_LESSON_ID, updateSession, type AssessmentAnswer, type Progress } from './progress.ts';

export interface HangulSession {
  id: string;
  lessonId: string;
  date: string;
  queue: string[];
  position: number;
  stage: 'demo' | 'question' | 'feedback';
  usedHint: boolean;
  retry: boolean;
  selected: string | null;
  carriedOver: boolean;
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

function withHangul(progress: Progress, hangul: HangulProgress): Progress {
  return { ...progress, hangul };
}

export function daysFromNow(days: number): string {
  const now = new Date();
  return localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));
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
      reviewDate: correct ? daysFromNow(1) : date,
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
  return withHangul(progress, { ...hangul, sessions: { ...hangul.sessions, [session.lessonId]: session } });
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

export function finishHangulDemo(progress: Progress, lessonId: string): Progress {
  const hangul = getHangul(progress);
  const session = hangul.sessions[lessonId];
  const id = session?.queue[session.position];
  if (!session || !id) return progress;
  const previous = hangul.items[id];
  const items = { ...hangul.items };
  if (previous) items[id] = { ...previous, introduced: true };
  else {
    items[id] = {
      attempts: 0,
      needsPractice: true,
      introduced: true,
      lastPracticedAt: null,
      reviewDate: localDate(),
      successes: 0,
    };
  }
  return updateHangulSession(withHangul(progress, { ...hangul, items }), lessonId, {
    stage: 'question',
    usedHint: false,
  });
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
    return withHangul(next, {
      ...current,
      completedLessonIds: [...new Set([...current.completedLessonIds, lessonId])],
    });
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
  const hangul = getHangul(base);
  const session = hangul.sessions[lessonId];
  if (!isActive(session) || session.stage !== 'question') return base;
  const item = getHangulItem(session.queue[session.position]);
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
      reviewDate: previous?.reviewDate ?? daysFromNow(1),
      successes: previous?.successes ?? 0,
    };
    if (needsPractice) {
      itemProgress.successes = correct ? itemProgress.successes : 0;
      itemProgress.reviewDate = daysFromNow(1);
    } else if (canAdvance) {
      itemProgress.successes += 1;
      itemProgress.reviewDate = daysFromNow(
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
  return updateHangulSession(
    {
      ...base,
      studyDates: [...new Set([...base.studyDates, date])],
      hangul: {
        ...hangul,
        items: { ...hangul.items, [item.id]: itemProgress },
        attempts: [...hangul.attempts, attempt],
      },
    },
    lessonId,
    { stage: 'feedback', selected: answer },
  );
}

export function recordUnifiedHangulAnswer(progress: Progress, itemId: string, answer: string, lessonId = REVIEW_LESSON_ID): Progress {
  const review = progress.activeSessions[lessonId];
  if (!review || review.stage !== 'question') return progress;
  const hangul = getHangul(progress);
  const temporary: HangulSession = {
    id: review.id,
    lessonId,
    date: localDate(),
    queue: [itemId],
    position: 0,
    stage: 'question',
    usedHint: review.usedHint,
    retry: review.retry,
    selected: null,
    carriedOver: review.carriedOver,
  };
  const recorded = recordHangulAnswer(setHangulSession(progress, temporary), lessonId, answer);
  const nextHangulProgress = getHangul(recorded);
  const sessions = { ...nextHangulProgress.sessions };
  if (hangul.sessions[lessonId]) sessions[lessonId] = hangul.sessions[lessonId];
  else delete sessions[lessonId];

  const queue = [...review.queue];
  let flags = review.deferredRetryQueue;
  if (answer !== getHangulItem(itemId).answer && !review.retry) {
    flags = queue.map((_, index) => review.deferredRetryQueue?.[index] ?? false);
    const index = outsideDailySimulation(review, Math.min(review.position + 3, queue.length));
    queue.splice(index, 0, review.queue[review.position]);
    flags.splice(index, 0, true);
  }
  return updateSession(
    { ...recorded, hangul: { ...nextHangulProgress, sessions } },
    lessonId,
    {
      stage: 'feedback',
      hangulAnswer: answer,
      deferredRetryPending: false,
      queue,
      ...(flags ? { deferredRetryQueue: flags } : {}),
    },
  );
}
