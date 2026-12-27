import { course, listeningLessons, type Lesson, type Scenario } from './content';
import { SimulationEntry } from './DialogueSimulation';
import { AssessmentInvitation } from './Hangul';
import { ReviewHome } from './ReviewPanel';
import { DEFERRED_LESSON_ID, EXTRA_LESSON_ID, isDailyLesson, getLesson, isAnswered, REVIEW_LESSON_ID, type Progress } from './progress';
import { DailyHome } from './DailyPanel';
import { isFinalWeek, isFinished, planDaily, todaySession, type ExtraMode } from './daily';
import { type UpdateProgress } from './practice-ui';

export function Home({ progress, update, onBegin, onDaily }: {
  progress: Progress;
  update: UpdateProgress;
  onBegin: (lesson: Lesson) => void;
  onDaily: (extra?: ExtraMode) => void;
}) {
  const daily = todaySession(progress);
  const extra = todaySession(progress, EXTRA_LESSON_ID);
  return (
    <>
      <main>
        <section className="hero">
          <p className="eyebrow">為韓國旅程做準備</p>
          <h1>旅遊韓語練習</h1>
          <p className="lead">一次練習一個小目標，慢慢把常用句子記起來。</p>
          <div className="hero-art" aria-hidden="true">
            <span lang="ko">안녕하세요</span>
          </div>
        </section>
        {(!progress.assessment || progress.assessment.status === 'in-progress') && (
          <AssessmentInvitation progress={progress} update={update} />
        )}
        <DailyHome progress={progress} onStart={onDaily} />
        <section aria-label="旅遊情境" className="scenario-section">
          <h2>旅遊情境</h2>
          <p className="muted">依常用程度排列，您可以從任何一個情境開始學習。</p>
          <div className="scenario-list">
            {course.scenarios.map((item) => {
              const lessons = course.lessons.filter((lesson) => lesson.scenarioId === item.id);
              const completed = lessons.filter((lesson) => progress.completedLessonIds.includes(lesson.id)).length;
              return (
                <a className="card scenario-link" key={item.id} href={`#/scenario/${item.id}`}>
                  <span className="scenario-title">{item.title}</span>
                  <span>{item.description}</span>
                  <span className="muted small">已完成 {completed} / {lessons.length} 堂課</span>
                </a>
              );
            })}
          </div>
        </section>
        <ReviewHome progress={progress} onStart={() => onBegin(getLesson(REVIEW_LESSON_ID)!)} />
        <section className="card" aria-label="收藏句">
          <h2>收藏句</h2>
          <p>收集難記或想加強的句子，集中練習。</p>
          <a className="secondary-link" href="#/favorites">查看收藏句</a>
        </section>
        <DeferredPractice progress={progress} onBegin={onBegin} />
        <section className="card" aria-label="學習進度備份">
          <h2>學習進度備份</h2>
          <p>儲存學習進度，或從備份檔案還原。</p>
          <a className="secondary-link" href="#/backup">備份與還原</a>
        </section>
        <section className="card" aria-label="韓文課程">
          <p className="eyebrow">韓文拼讀</p>
          <h2>韓文課程</h2>
          <p>學習母音、子音、音節組合、收音與常見連音。</p>
          <a className="secondary-link" href="#/hangul">開啟韓文課程</a>
        </section>
      </main>
      <footer className="actions home-actions">
        {!isFinished(daily) ? (
          <button className="primary" onClick={() => onDaily()}
            disabled={!daily && isFinalWeek() && planDaily(progress).length === 0}>
            {daily ? '繼續今日練習' : '開始今日練習'}
          </button>
        ) : extra && !isFinished(extra) ? (
          <button className="primary" onClick={() => onDaily('review')}>繼續加練</button>
        ) : null}
        {course.lessons.slice(0, 1).map((lesson) => {
          const session = progress.activeSessions[lesson.id];
          const active = session && session.position < session.queue.length;
          const completed = progress.completedLessonIds.includes(lesson.id);
          return (
            <button className="secondary" key={lesson.id} onClick={() => onBegin(lesson)}>
              {active ? '繼續練習' : completed ? '再練一次整堂課' : '開始第一堂課'}
            </button>
          );
        })}
      </footer>
    </>
  );
}

export function ScenarioView({ scenario, progress, update, onBegin }: {
  scenario: Scenario;
  progress: Progress;
  update: UpdateProgress;
  onBegin: (lesson: Lesson) => void;
}) {
  const lessons = course.lessons.filter((lesson) => lesson.scenarioId === scenario.id);
  const next = lessons.find((lesson) => {
    const session = progress.activeSessions[lesson.id];
    return session && session.position < session.queue.length;
  }) ?? lessons.find((lesson) => !progress.completedLessonIds.includes(lesson.id));
  const nextSession = next ? progress.activeSessions[next.id] : undefined;

  return (
    <>
      <main>
        <a className="secondary-link" href="#/">返回所有旅遊情境</a>
        <section className="scenario-heading">
          <p className="eyebrow">旅遊情境</p>
          <h1>{scenario.title}</h1>
          <p className="lead">{scenario.description}</p>
        </section>
        <section aria-label="情境課程">
          {lessons.map((lesson) => {
            const session = progress.activeSessions[lesson.id];
            const active = session && session.position < session.queue.length;
            const completed = progress.completedLessonIds.includes(lesson.id);
            const answered = session ? session.position + (isAnswered(session) ? 1 : 0) : 0;
            const label = active ? '繼續課程' : completed ? '再練一次課程' : '開始課程';
            return (
              <article className="card lesson-card" key={lesson.id} aria-label={lesson.title}>
                <h2>{lesson.title}</h2>
                <p>{lesson.description}</p>
                <p className="muted">
                  {lesson.exercises.length} 題 · 選擇題、詞語排序與口說回想 · 初學不限時
                </p>
                {session?.carriedOver && active && (
                  <p className="notice">先前完成的作答已保留，今天可以繼續練習剩下的題目。</p>
                )}
                {active && (
                  <>
                    <progress max={session.queue.length} value={Math.min(answered, session.queue.length)} aria-label="課程進度" />
                    <p className="muted">本次已完成 {Math.min(answered, session.queue.length)} / {session.queue.length} 題</p>
                  </>
                )}
                {completed && !active && (
                  <>
                    <p className="success-text">已完成這堂課</p>
                    <a className="secondary-link" href={`#/lesson/${lesson.id}`}>查看課程對話</a>
                  </>
                )}
                <p className="muted">累積作答紀錄：{progress.attempts.filter((attempt) =>
                  attempt.lessonId === lesson.id ||
                  (isDailyLesson(attempt.lessonId) && lesson.exercises.some((exercise) => exercise.id === attempt.exerciseId))
                ).length} 次</p>
                <button className="secondary full-width" aria-label={`${label}：${lesson.title}`} onClick={() => onBegin(lesson)}>
                  {label}
                </button>
              </article>
            );
          })}
        </section>
        <SimulationEntry progress={progress} update={update} dialogueIds={lessons.flatMap((lesson) => lesson.dialogueIds)} />
        {listeningLessons.filter((item) => item.scenarioId === scenario.id).map((item) => {
          const activeSession = progress.activeSessions[item.id];
          const active = activeSession && activeSession.position < activeSession.queue.length;
          return (
            <section className="card" key={item.id} aria-label={item.title}>
              <h2>{item.title}</h2>
              <p>{item.description}</p>
              <button
                className="secondary"
                aria-label={`${active ? '繼續聽力練習' : '開始聽力練習'}：${course.dialogues.find((dialogue) => dialogue.id === item.dialogueIds[0])?.title ?? item.title}`}
                onClick={() => onBegin(item)}
              >
                {active ? '繼續聽力練習' : '開始聽力練習'}
              </button>
            </section>
          );
        })}
      </main>
      {next && (
        <footer className="actions">
          <button className="primary" onClick={() => onBegin(next)}>
            {nextSession && nextSession.position < nextSession.queue.length ? '繼續練習' : '開始練習'} · {next.title}
          </button>
        </footer>
      )}
    </>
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
