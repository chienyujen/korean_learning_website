import { type Lesson } from './content';
import { AssessmentInvitation } from './Hangul';
import { DEFERRED_LESSON_ID, getLesson, type Progress } from './progress';
import { DailyHome, DailyStats } from './DailyPanel';
import { type ExtraMode } from './daily';
import { type UpdateProgress } from './practice-ui';
import { CoursePath } from './CoursePath';

export function Home({ progress, update, onBegin, onDaily }: {
  progress: Progress;
  update: UpdateProgress;
  onBegin: (lesson: Lesson) => void;
  onDaily: (extra?: ExtraMode) => void;
}) {
  return (
    <main className="home-main">
      <h1 className="visually-hidden">旅遊韓語練習</h1>
      <DailyStats progress={progress} />
      {(!progress.assessment || progress.assessment.status === 'in-progress') && (
        <AssessmentInvitation progress={progress} update={update} />
      )}
      <DailyHome progress={progress} onStart={onDaily} />
      <CoursePath progress={progress} update={update} onBegin={onBegin} />
    </main>
  );
}

export function DeferredPractice({ progress, onBegin }: { progress: Progress; onBegin: (lesson: Lesson) => void }) {
  const count = progress.deferredExercises?.length ?? 0;
  if (count === 0) return null;
  return (
    <section className="card" aria-label="延後的練習">
      <h2>延後的練習</h2>
      <p>有 {count} 題延後的口說與聽力練習</p>
      {progress.settings.silentMode && <p className="muted">關閉靜音模式後，就可以補做這些練習。</p>}
      <button
        className="secondary"
        disabled={Boolean(progress.settings.silentMode)}
        onClick={() => onBegin(getLesson(DEFERRED_LESSON_ID)!)}
      >
        補做延後練習
      </button>
    </section>
  );
}
