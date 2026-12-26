import {
  currentExercise,
  startDeferredSession,
  startFavoriteSession,
  startReviewSession,
  type Progress,
  type Session,
} from './progress';
import {
  DAILY_LESSON_ID,
  DEFERRED_LESSON_ID,
  EXTRA_LESSON_ID,
  FAVORITES_LESSON_ID,
  REVIEW_LESSON_ID,
} from './practice-ids';

interface PracticeMode {
  title: string;
  description: string;
  finishLabel: string;
  marksLessonComplete: boolean;
  summaryUsesSessionQueue?: boolean;
  audioOnly?: boolean;
  summary?: { title: string; description: string };
  start?: {
    run: (progress: Progress) => Progress;
    canStart?: (progress: Progress) => boolean;
    canNavigate: (session: Session | undefined) => boolean;
    speakDemo: boolean;
  };
}

export const practiceModes: Record<string, PracticeMode> = {
  [DEFERRED_LESSON_ID]: {
    title: '補做延後練習',
    description: '補做先前延後的口說回想與聽力練習。',
    finishLabel: '完成課程',
    marksLessonComplete: true,
    audioOnly: true,
    start: {
      run: (progress) => startDeferredSession(progress),
      canStart: (progress) => !progress.settings.silentMode,
      canNavigate: () => true,
      speakDemo: false,
    },
  },
  [DAILY_LESSON_ID]: {
    title: '每日練習',
    description: '複習已學內容，並學習韓文拼讀與旅遊句子。',
    finishLabel: '完成每日練習',
    marksLessonComplete: false,
  },
  [EXTRA_LESSON_ID]: {
    title: '加練',
    description: '複習已學內容，並學習韓文拼讀與旅遊句子。',
    finishLabel: '完成加練',
    marksLessonComplete: false,
  },
  [FAVORITES_LESSON_ID]: {
    title: '收藏句練習',
    description: '集中練習您收藏的句子。',
    finishLabel: '完成收藏句練習',
    marksLessonComplete: false,
    summaryUsesSessionQueue: true,
    summary: {
      title: '收藏句練習完成',
      description: '這次收藏句練習已結束，進度已保存。',
    },
    start: {
      run: (progress) => startFavoriteSession(progress),
      canNavigate: (session) => Boolean(session && currentExercise(session)),
      speakDemo: true,
    },
  },
  [REVIEW_LESSON_ID]: {
    title: '間隔複習',
    description: '複習已學過且到期的句子與韓文項目。',
    finishLabel: '完成複習',
    marksLessonComplete: false,
    summaryUsesSessionQueue: true,
    summary: {
      title: '複習完成',
      description: '您已完成這次到期複習，進度已保存。',
    },
    start: {
      run: (progress) => startReviewSession(progress),
      canNavigate: (session) => Boolean(session && session.position < session.queue.length),
      speakDemo: false,
    },
  },
};

export function getPracticeMode(id: string): PracticeMode | undefined {
  return Object.prototype.hasOwnProperty.call(practiceModes, id) ? practiceModes[id] : undefined;
}
