import { useEffect, useRef, useState } from 'react';
import { collectDailyTime } from './daily-time';
import { getHangul, resumeHangul, rolloverHangul } from './hangul-progress';
import { loadProgress, resumeSessions, rolloverSession, saveProgress, type Progress } from './progress';

export function useProgress() {
  const [initial] = useState(() => {
    const loaded = loadProgress();
    return { ...loaded, progress: resumeHangul(resumeSessions(loaded.progress)) };
  });
  const [progress, setProgress] = useState<Progress>(initial.progress);
  const progressRef = useRef(progress);
  const [storageError, setStorageError] = useState(initial.error);

  function update(change: (current: Progress) => Progress) {
    const changed = change(progressRef.current);
    const next = collectDailyTime(changed);
    progressRef.current = next;
    setProgress(next);
    setStorageError(saveProgress(next));
  }

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const current = progressRef.current;
      let next = current;
      for (const session of Object.values(current.activeSessions)) {
        next = rolloverSession(next, session.lessonId);
      }
      for (const id of Object.keys(getHangul(next).sessions)) {
        next = rolloverHangul(next, id);
      }
      if (next !== current) update(() => next);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    if (initial.progress.attempts.length > 0 || Object.keys(initial.progress.activeSessions).length > 0 || initial.progress.hangul) {
      const error = saveProgress(progressRef.current);
      if (error) setStorageError(error);
    }
  }, [initial]);

  function restore(imported: Progress): string | null {
    const restored = resumeHangul(resumeSessions(imported));
    const error = saveProgress(restored);
    if (error) {
      setStorageError(error);
      return '無法儲存匯入的備份。現有學習進度沒有變更。';
    }
    progressRef.current = restored;
    setProgress(restored);
    setStorageError(null);
    return null;
  }

  return { progress, progressRef, storageError, update, restore };
}
