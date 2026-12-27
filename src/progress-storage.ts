import type { Progress } from './progress';

const STORAGE_KEY = 'korean-learning-progress';

export function emptyProgress(): Progress {
  return {
    version: 1,
    assessment: null,
    itemProgress: {},
    attempts: [],
    favorites: [],
    settings: { speechSpeed: 'normal' },
    studyDates: [],
    introducedSentenceIds: [],
    completedLessonIds: [],
    activeSessions: {},
  };
}

export function loadProgress(): { progress: Progress; error: string | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { progress: emptyProgress(), error: null };
    const parsed = JSON.parse(raw) as Progress;
    if (parsed.version !== 1 || !parsed.activeSessions || !Array.isArray(parsed.attempts)) {
      throw new Error('Invalid progress');
    }
    return { progress: parsed, error: null };
  } catch {
    return {
      progress: emptyProgress(),
      error: '無法讀取瀏覽器中的學習進度。請確認瀏覽器允許網站儲存資料。',
    };
  }
}

export function saveProgress(progress: Progress): string | null {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    return null;
  } catch {
    return '無法儲存學習進度。瀏覽器儲存空間可能無法使用或已滿，這次仍可繼續練習。';
  }
}

