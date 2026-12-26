import { useEffect, useRef, useState } from 'react';
import { course, getSentence, listeningLessons, type Exercise, type Lesson, type Scenario, type Sentence } from './content';
import { ListeningQuestion } from './Listening';
import { DialogueSimulation, playTurn as playSimulationTurn, SimulationEntry, SimulationSummary } from './DialogueSimulation';
import { SilentQuestion } from './SilentQuestion';
import { SpeechControls, SpeechProvider, useSpeech, useSpeechController } from './speech';
import { AssessmentInvitation, AssessmentView, HangulHome, HangulPractice } from './Hangul';
import { leaveHangul, resumeHangul, rolloverHangul, getHangul } from './hangul-progress';
import { getHangulItem } from './hangul-content';
import { SpeakingQuestion } from './Speaking';
import { Recorder } from './Recorder';
import { FavoriteButton, FavoritesView } from './Favorites';
import { ResponseTimer, useResponseTimer } from './ResponseTimer';
import { sentenceReviews, timerEnabled } from './review';
import { HangulReviewQuestion, hangulReviewId, ReviewHome } from './ReviewPanel';
import {
  currentExercise,
  DAILY_LESSON_ID,
  DEFERRED_LESSON_ID,
  EXTRA_LESSON_ID,
  isDailyLesson,
  FAVORITES_LESSON_ID,
  finishDemo,
  getLesson,
  isAnswered,
  isAudioExercise,
  isSilentSubstitute,
  listeningSpeed,
  loadProgress,
  nextExercise,
  recordAnswer,
  resumeSessions,
  rolloverSession,
  saveProgress,
  silentExerciseType,
  REVIEW_LESSON_ID,
  startDeferredSession,
  startFavoriteSession,
  startReviewSession,
  startSession,
  updateSession,
  type Progress,
  type Session,
  type SpeakingRating,
  type SpeechSpeed,
} from './progress';

import { BackupView, ExportButtons } from './BackupPanel';
import { DailyCategory, DailyHome, DailySummary, useToday } from './DailyPanel';
import { isFinalWeek, isFinished, planDaily, restoreDeferredToDaily, startDaily, todaySession, type ExtraMode } from './daily';
import { beginDailyClock, collectDailyTime, endDailyClock } from './daily-time';

const ratingLabels: Record<SpeakingRating, string> = {
  fluent: '順利說出',
  hesitant: '猶豫後說出',
  unable: '說不出來',
};

function readRoute(): string | null {
  const match = window.location.hash.match(/^#\/lesson\/([^/]+)$/);
  return match ? match[1] : null;
}

function readHangulRoute(): string | null {
  const hash = window.location.hash;
  if (hash === '#/assessment') return 'assessment';
  if (hash === '#/hangul') return 'hangul';
  const match = hash.match(/^#\/hangul\/([^/]+)$/);
  return match ? `hangul/${match[1]}` : null;
}

function readScenarioRoute(): string | null {
  const match = window.location.hash.match(/^#\/scenario\/([^/]+)$/);
  return match ? match[1] : null;
}

function navigate(lessonId?: string) {
  window.location.hash = lessonId ? `#/lesson/${lessonId}` : '#/';
}

export default function App() {
  const [initial] = useState(() => {
    const loaded = loadProgress();
    return { ...loaded, progress: resumeHangul(resumeSessions(loaded.progress)) };
  });
  const [progress, setProgress] = useState<Progress>(initial.progress);
  const progressRef = useRef(progress);
  const [storageError, setStorageError] = useState(initial.error);
  const [route, setRoute] = useState(readRoute);
  const [hangulRoute, setHangulRoute] = useState(readHangulRoute);
  const [scenarioRoute, setScenarioRoute] = useState(readScenarioRoute);
  const [favoritesRoute, setFavoritesRoute] = useState(() => window.location.hash === '#/favorites');
  const [backupRoute, setBackupRoute] = useState(() => window.location.hash === '#/backup');
  const speech = useSpeechController(progress.settings.speechSpeed, (speechSpeed) => {
    update((current) => ({ ...current, settings: { ...current.settings, speechSpeed } }));
  }, Boolean(progress.settings.silentMode));

  function update(change: (current: Progress) => Progress) {
    const changed = change(progressRef.current);
    const next = collectDailyTime(changed);
    progressRef.current = next;
    setProgress(next);
    setStorageError(saveProgress(next));
  }

  useEffect(() => {
    const onHash = (event: HashChangeEvent) => {
      const previous = new URL(event.oldURL).hash.match(/^#\/lesson\/([^/]+)$/)?.[1];
      const currentRoute = readRoute();
      if (previous && previous !== currentRoute) {
        window.speechSynthesis?.cancel();
        const previousSession = progressRef.current.activeSessions[previous];
        if (previousSession && previousSession.position < previousSession.queue.length &&
            isAnswered(previousSession)) {
          update((current) => nextExercise(current, previous));
        }
      }
      const previousHash = new URL(event.oldURL).hash;
      const nextHangulRoute = readHangulRoute();
      const previousHangul = previousHash.match(/^#\/hangul\/([^/]+)$/)?.[1];
      if (previousHangul && nextHangulRoute !== `hangul/${previousHangul}`) {
        window.speechSynthesis?.cancel();
        if (leaveHangul(progressRef.current, previousHangul) !== progressRef.current) {
          update((current) => leaveHangul(current, previousHangul));
        }
      }
      setHangulRoute(nextHangulRoute);
      setScenarioRoute(readScenarioRoute());
      setFavoritesRoute(window.location.hash === '#/favorites');
      setBackupRoute(window.location.hash === '#/backup');
      setRoute(currentRoute);
      window.scrollTo(0, 0);
    };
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
    window.addEventListener('hashchange', onHash);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    if (initial.progress.attempts.length > 0 || Object.keys(initial.progress.activeSessions).length > 0 || initial.progress.hangul) {
      const error = saveProgress(progressRef.current);
      if (error) setStorageError(error);
    }
  }, [initial]);

  const scenario = scenarioRoute ? course.scenarios.find((item) => item.id === scenarioRoute) : undefined;
  const today = useToday();
  const lesson = route ? getLesson(route) : undefined;
  const session = lesson ? progress.activeSessions[lesson.id] : undefined;
  const dailyRoute = Boolean(lesson && isDailyLesson(lesson.id));
  const dailyExpired = dailyRoute && (!session || session.date !== today);
  const tracking = dailyRoute && session && !dailyExpired && session.position < session.queue.length;
  const trackingId = tracking && session ? session.id : null;
  const trackingLesson = tracking && session ? session.lessonId : null;

  useEffect(() => {
    if (!trackingId || !trackingLesson) return;
    let running = false;
    const start = () => {
      if (running || document.visibilityState === 'hidden') return;
      beginDailyClock(trackingLesson, trackingId);
      running = true;
    };
    const flush = () => {
      if (running) update((current) => current);
    };
    const stop = () => {
      if (!running) return;
      flush();
      endDailyClock();
      running = false;
    };
    const visibility = () => {
      if (document.visibilityState === 'hidden') stop();
      else start();
    };
    start();
    const interval = window.setInterval(flush, 5000);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', start);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', stop);
      window.removeEventListener('pageshow', start);
      stop();
    };
    // The update function writes through progressRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackingId, trackingLesson]);

  function beginDaily(extra?: ExtraMode) {
    update((current) => startDaily(current, extra));
    const id = extra ? EXTRA_LESSON_ID : DAILY_LESSON_ID;
    const current = progressRef.current.activeSessions[id];
    if (!current) return;
    speech.stop();
    const exercise = currentExercise(current);
    if (exercise && current.stage === 'demo') speech.speak(getSentence(exercise.sentenceId).korean);
    else if (current.stage === 'demo') {
      const hangulId = hangulReviewId(current);
      if (hangulId) speech.speak(getHangulItem(hangulId).speech);
    }
    if (current.simulation && !current.simulationSummary) playSimulationTurn(progressRef.current, id, speech, update);
    navigate(id);
  }

  function goHome() {
    speech.stop();
    if (lesson && session && session.position < session.queue.length &&
        isAnswered(session)) {
      update((current) => nextExercise(current, lesson.id));
    }
    navigate();
  }

  function toggleSilent() {
    const silentMode = !progressRef.current.settings.silentMode;
    if (silentMode) speech.silence();
    update((current) => {
      let next: Progress = { ...current, settings: { ...current.settings, silentMode } };
      const activeLesson = route ? getLesson(route) : undefined;
      const active = activeLesson ? current.activeSessions[activeLesson.id] : undefined;
      if (silentMode && active && active.stage === 'question' && isAudioExercise(currentExercise(active))) {
        next = updateSession(next, active.lessonId, { silentExposed: true });
      }
      if (!silentMode) next = restoreDeferredToDaily(next);
      return next;
    });
  }

  function begin(target: Lesson) {
    if (target.id === FAVORITES_LESSON_ID) {
      update(startFavoriteSession);
      const current = progressRef.current.activeSessions[FAVORITES_LESSON_ID];
      const exercise = current ? currentExercise(current) : undefined;
      if (current && exercise) {
        speech.stop();
        if (current.stage === 'demo') speech.speak(getSentence(exercise.sentenceId).korean);
        navigate(target.id);
      }
      return;
    }
    if (target.id === REVIEW_LESSON_ID) {
      update(startReviewSession);
      const current = progressRef.current.activeSessions[REVIEW_LESSON_ID];
      if (current && current.position < current.queue.length) {
        speech.stop();
        navigate(target.id);
      }
      return;
    }
    if (target.id === DEFERRED_LESSON_ID) {
      if (progressRef.current.settings.silentMode) return;
      update(startDeferredSession);
      speech.stop();
      navigate(target.id);
      return;
    }
    update((current) => {
      const rolled = rolloverSession(current, target.id);
      const existing = rolled.activeSessions[target.id];
      if (existing && existing.position < existing.queue.length) return rolled;
      return startSession(rolled, target);
    });
    const current = progressRef.current.activeSessions[target.id];
    const exercise = currentExercise(current);
    speech.stop();
    if (exercise && current.stage === 'demo') speech.speak(getSentence(exercise.sentenceId).korean);
    navigate(target.id);
  }

  return (
    <SpeechProvider value={speech}>
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/" onClick={(event) => {
          event.preventDefault();
          goHome();
        }}>
          <span className="brand-mark" aria-hidden="true">한</span>
          旅遊韓語
        </a>
        <div className="topbar-actions">
          <button
            className="secondary silent-toggle"
            aria-pressed={Boolean(progress.settings.silentMode)}
            onClick={toggleSilent}
          >
            靜音模式
          </button>
          {(lesson || hangulRoute || favoritesRoute || scenario || backupRoute) && <button className="text-button" onClick={goHome}>返回首頁</button>}
        </div>
      </header>
      {storageError && (
        <section className="notice backup-warning" aria-label="儲存問題">
          <p role="alert">{storageError}</p>
          <p>請下載備份，保留目前頁面中的學習進度。</p>
          <ExportButtons getProgress={() => progressRef.current} />
        </section>
      )}
      {hangulRoute?.startsWith('hangul/') && (
        <div className="hangul-toolbar">
          <a className="secondary-link" href="#/hangul">返回韓文課程列表</a>
        </div>
      )}
      {dailyRoute && session && !dailyExpired && session.position < session.queue.length && !session.simulationSummary && (
        <DailyCategory session={session} />
      )}
      {backupRoute ? (
        <BackupView
          getProgress={() => progressRef.current}
          onRestore={(imported) => {
            const restored = resumeHangul(resumeSessions(imported));
            const error = saveProgress(restored);
            if (error) {
              setStorageError(error);
              return '無法儲存匯入的備份。現有學習進度沒有變更。';
            }
            speech.stop();
            progressRef.current = restored;
            setProgress(restored);
            setStorageError(null);
            return null;
          }}
        />
      ) : favoritesRoute ? (
        <FavoritesView
          progress={progress}
          update={update}
          onStart={() => begin(getLesson(FAVORITES_LESSON_ID)!)}
        />
      ) : hangulRoute === 'assessment' ? (
        <AssessmentView progress={progress} update={update} onTravel={() => begin(course.lessons[0])} />
      ) : hangulRoute === 'hangul' ? (
        <HangulHome progress={progress} update={update} />
      ) : hangulRoute?.startsWith('hangul/') ? (
        <HangulPractice
          key={hangulRoute}
          progress={progress}
          update={update}
          lessonId={hangulRoute.slice('hangul/'.length)}
        />
      ) : dailyExpired ? (
        <>
          <main>
            <h1>開始新一天的練習</h1>
            <p className="lead">先前完成的作答已保留。今天會安排新的每日練習。</p>
          </main>
          <footer className="actions">
            <button className="primary" onClick={() => {
              const current = todaySession(progressRef.current);
              if (isFinished(current)) navigate(DAILY_LESSON_ID);
              else if (isFinalWeek() && !current && planDaily(progressRef.current).length === 0) goHome();
              else beginDaily();
            }}>開始今日練習</button>
          </footer>
        </>
      ) : dailyRoute && session && !dailyExpired && session.simulationSummary ? (
        <SimulationSummary progress={progress} session={session} update={update} onHome={goHome} />
      ) : dailyRoute && session && session.position >= session.queue.length ? (
        <DailySummary progress={progress} session={session} onHome={goHome} onStart={beginDaily} />
      ) : lesson && session?.simulation ? (
        <DialogueSimulation
          key={`${session.id}-${session.position}`}
          progress={progress}
          session={session}
          update={update}
          onHome={goHome}
        />
      ) : lesson && session && hangulReviewId(session) ? (
        <HangulReviewQuestion
          key={`${session.id}-${session.position}`}
          progress={progress}
          session={session}
          itemId={hangulReviewId(session)!}
          update={update}
        />
      ) : lesson && session ? (
        <LessonView
          key={`${session.id}-${session.position}${lesson.id === FAVORITES_LESSON_ID ? `-${session.queue[session.position] ?? ''}` : ''}`}
          lesson={lesson}
          session={session}
          progress={progress}
          update={update}
          onHome={goHome}
          onBegin={begin}
        />
      ) : scenario ? (
        <ScenarioView scenario={scenario} progress={progress} update={update} onBegin={begin} />
      ) : (
        <Home progress={progress} update={update} onBegin={begin} onDaily={beginDaily} />
      )}
    </div>
    </SpeechProvider>
  );
}

function Home({ progress, update, onBegin, onDaily }: {
  progress: Progress;
  update: Update;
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

function ScenarioView({ scenario, progress, update, onBegin }: {
  scenario: Scenario;
  progress: Progress;
  update: Update;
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
                <button className="secondary hangul-wide" aria-label={`${label}：${lesson.title}`} onClick={() => onBegin(lesson)}>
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

function DeferredPractice({ progress, onBegin }: { progress: Progress; onBegin: (lesson: Lesson) => void }) {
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

type Update = (change: (current: Progress) => Progress) => void;

function LessonView({
  lesson,
  session,
  progress,
  update,
  onHome,
  onBegin,
}: {
  lesson: Lesson;
  session: Session;
  progress: Progress;
  update: Update;
  onHome: () => void;
  onBegin: (lesson: Lesson) => void;
}) {
  const speech = useSpeech();
  const [selected, setSelected] = useState<number[]>([]);
  const [feedbackRomanization, setFeedbackRomanization] = useState(false);
  const [recordingAttempt, setRecordingAttempt] = useState(0);
  const exercise = currentExercise(session);
  const silentSubstitute = isSilentSubstitute(progress, session);
  const timed = !silentSubstitute && timerEnabled(progress, exercise) &&
    session.stage === 'question' && (!session.answerRevealed || Boolean(session.timing));
  const timer = useResponseTimer({
    enabled: timed,
    active: timed && !session.answerRevealed,
    requiresAudio: exercise?.type === 'listening',
    initial: session.timing,
    resetKey: recordingAttempt,
    persist: (timing) => {
      update((current) => {
        const active = current.activeSessions[lesson.id];
        if (!active || active.id !== session.id || active.position !== session.position ||
            active.stage !== 'question') return current;
        return updateSession(current, lesson.id, { timing });
      });
    },
  });

  useEffect(() => {
    if (silentSubstitute && session.stage === 'question' && !session.silentExposed) {
      update((current) => updateSession(current, lesson.id, { silentExposed: true }));
    }
    // The update callback writes through the latest progress reference.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [silentSubstitute, session.stage, session.silentExposed, lesson.id]);

  if (!exercise) {
    const isReview = lesson.id === REVIEW_LESSON_ID;
    const isFavorites = lesson.id === FAVORITES_LESSON_ID;
    const attempts = progress.attempts.filter((attempt) => attempt.lessonId === lesson.id);
    const needs = lesson.exercises
      .filter((item) => (!isReview && !isFavorites) || session.queue.includes(item.id))
      .map((item) => item.sentenceId)
      .filter((id, index, all) => all.indexOf(id) === index && progress.itemProgress[id]?.needsPractice);
    return (
      <>
        <main>
          <p className="eyebrow">{lesson.title}</p>
          <h1>{isFavorites ? '收藏句練習完成' : isReview ? '複習完成' : '課程完成'}</h1>
          <p className="lead">{isFavorites ? '這次收藏句練習已結束，進度已保存。' : isReview ? '您已完成這次到期複習，進度已保存。' : '您已完成這堂課的練習。再讀一次完整對話，把句子連起來。'}</p>
          <section className="card">
            <p>累積作答紀錄：{attempts.length + (isReview ? (progress.hangul?.attempts.filter((item) => item.lessonId === REVIEW_LESSON_ID).length ?? 0) : 0)} 次</p>
            {attempts.some((item) => item.sessionId === session.id && item.type === 'speaking') && (
              <p>
                本次口說獨立順利說出：
                {attempts.filter((item) => item.sessionId === session.id && item.type === 'speaking' && item.independentSuccess).length} 句
              </p>
            )}
            {attempts.some((item) => item.sessionId === session.id && item.type === 'listening') && (
              <p>
                本次聽力獨立答對：
                {attempts.filter((item) => item.sessionId === session.id && item.type === 'listening' && item.independentSuccess).length} 題
              </p>
            )}
            {needs.length > 0 ? (
              <p>建議再練習：{needs.map((id) => getSentence(id).chinese.replace(/。$/, '')).join('、')}</p>
            ) : (
              <p>本次練習沒有需要加強的句子。</p>
            )}
          </section>
          {course.lessons.some((item) => item.id === lesson.id) && (
            <SimulationEntry progress={progress} update={update} dialogueIds={lesson.dialogueIds} />
          )}
          {isFavorites && <a className="secondary-link" href="#/favorites">返回收藏句</a>}
          {course.lessons.some((item) => item.id === lesson.id) && (
            <a className="secondary-link" href={`#/scenario/${lesson.scenarioId}`}>返回這個旅遊情境</a>
          )}
          <DeferredPractice progress={progress} onBegin={onBegin} />
          {course.lessons.some((item) => item.id === lesson.id) && listeningLessons
            .filter((item) => item.dialogueIds.some((id) => lesson.dialogueIds.includes(id)))
            .map((item) => (
              <section className="card" key={item.id}>
                <h2>聽力練習</h2>
                <p>{item.description}</p>
                <button className="secondary" onClick={() => onBegin(item)}>前往聽力練習</button>
              </section>
            ))}
          {lesson.dialogueIds.map((id) => {
            const dialogue = course.dialogues.find((item) => item.id === id);
            if (!dialogue) return null;
            return (
              <section className="dialogue" aria-label={dialogue.title} key={id}>
                <h2>{dialogue.title}</h2>
                <p className="muted">{dialogue.context}</p>
                <SpeechControls text={dialogue.sentenceIds.map((id) => getSentence(id).korean).join(' ')} />
                {dialogue.sentenceIds.map((sentenceId) => (
                  <DialogueLine key={sentenceId} sentence={getSentence(sentenceId)} progress={progress} update={update} />
                ))}
              </section>
            );
          })}
        </main>
        <footer className="actions">
          <button className="primary" onClick={onHome}>回到首頁</button>
        </footer>
      </>
    );
  }

  const sentence = getSentence(exercise.sentenceId);
  const attempt = progress.attempts.find((item) => item.id === session.lastAttemptId);
  const isLast = session.position === session.queue.length - 1;

  function submit(answer: string, correct: boolean, speed?: SpeechSpeed) {
    if (!exercise) return;
    const timing = timed ? timer.stop() : undefined;
    update((current) => {
      const base = current.activeSessions[lesson.id].retry ? current : rolloverSession(current, lesson.id, true);
      const prepared = timing && currentExercise(base.activeSessions[lesson.id])?.id === exercise.id
        ? updateSession(base, lesson.id, { timing })
        : base;
      return recordAnswer(prepared, lesson.id, answer, correct, undefined, speed);
    });
    if (exercise.type === 'listening') {
      speech.speak(sentence.korean, speed ?? listeningSpeed(progress, sentence.id), false);
    } else {
      speech.speak(sentence.korean);
    }
  }

  function revealAnswer() {
    if (!exercise) return;
    const timing = timed ? timer.stop() : undefined;
    update((current) => {
      const session = current.activeSessions[lesson.id];
      const base = session.retry && !session.deferredRetryPending ? current : rolloverSession(current, lesson.id, true);
      return updateSession(base, lesson.id, { answerRevealed: true, ...(timing ? { timing } : {}) });
    });
    speech.speak(sentence.korean);
  }

  function rateSpeaking(rating: SpeakingRating) {
    update((current) => {
      const active = current.activeSessions[lesson.id];
      const base = active.retry && !active.deferredRetryPending ? current : rolloverSession(current, lesson.id, true);
      return recordAnswer(base, lesson.id, ratingLabels[rating], rating === 'fluent', rating);
    });
  }

  function revealHint() {
    update((current) => updateSession(current, lesson.id, { usedHint: true }));
  }

  function advance() {
    const nextProgress = rolloverSession(nextExercise(progress, lesson.id), lesson.id);
    let latestProgress = nextProgress;
    if (isDailyLesson(lesson.id)) {
      update((current) => {
        latestProgress = rolloverSession(nextExercise(current, lesson.id), lesson.id);
        return latestProgress;
      });
    } else {
      update(() => nextProgress);
    }
    speech.stop();
    const current = nextProgress.activeSessions[lesson.id];
    const next = currentExercise(current);
    if (next && current.stage === 'demo') speech.speak(getSentence(next.sentenceId).korean);
    if (latestProgress.activeSessions[lesson.id]?.simulation) {
      playSimulationTurn(latestProgress, lesson.id, speech, update);
    }
    window.scrollTo(0, 0);
  }

  const bankOrder = sentence.words.map((_, index) => index).reverse();

  return (
    <>
      <main>
        <div className="progress-row">
          <span>{lesson.title}</span>
          <span>第 {session.position + 1} / {session.queue.length} 題</span>
        </div>
        <progress max={session.queue.length} value={session.position} aria-label="課程進度" />
        {session.carriedOver && session.position === 0 && (
          <p className="notice">先前完成的作答已保留，今天從剩下的題目繼續。</p>
        )}

        {session.stage === 'demo' && (
          <section>
            <p className="eyebrow">先看示範</p>
            <h1>{exercise.goal}</h1>
            <div className="card demonstration">
              <p className="korean large" lang="ko">{sentence.korean}</p>
              <p className="romanization">{sentence.romanization}</p>
              <p className="translation">{sentence.chinese}</p>
              <div className="favorite-action">
                <FavoriteButton sentence={sentence} progress={progress} update={update} />
              </div>
            </div>
            <SpeechControls text={sentence.korean} />
            {sentence.words.length > 1 && (
              <ul className="word-meanings">
                {sentence.words.map((word, index) => (
                  <li key={index}>
                    <span lang="ko">{word.korean}</span>
                    <span>{word.meaning}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {timed && (
          <ResponseTimer
            elapsedMs={session.answerRevealed && session.timing ? session.timing.elapsedMs : timer.elapsedMs}
            stopped={Boolean(session.answerRevealed)}
            waitingForAudio={timer.waitingForAudio}
          />
        )}

        {session.stage === 'question' && silentSubstitute && (
          <SilentQuestion
            exercise={exercise}
            sentence={sentence}
            session={session}
            selected={selected}
            onSelect={setSelected}
            onAnswer={(answer, correct) => submit(answer, correct)}
            onHint={revealHint}
          />
        )}

        {session.stage === 'question' && !silentSubstitute && session.silentExposed && isAudioExercise(exercise) && (
          <p className="notice">剛才已看過靜音練習的內容，這次作答會記錄為需要再練習。</p>
        )}

        {session.stage === 'question' && !silentSubstitute && exercise.type === 'speaking' && (
          <SpeakingQuestion
            exercise={exercise}
            sentence={sentence}
            session={session}
            onHint={(hint) => update((current) => updateSession(current, lesson.id, {
              usedHint: true,
              speakingHints: [...new Set([...(current.activeSessions[lesson.id].speakingHints ?? []), hint])],
            }))}
          />
        )}

        {session.stage === 'question' && !silentSubstitute && exercise.type === 'listening' && (
          <ListeningQuestion
            key={recordingAttempt}
            exercise={exercise}
            sentence={sentence}
            session={session}
            speed={listeningSpeed(progress, sentence.id)}
            onAnswer={(answer, correct, speed) => submit(answer, correct, speed)}
            onHint={revealHint}
            onFallback={() => {
              speech.stop();
              setSelected([]);
              update((current) => updateSession(current, lesson.id, {
                nonAudioFallback: true,
                silentExposed: true,
              }));
            }}
          />
        )}

        {session.stage === 'question' && !['speaking', 'listening'].includes(exercise.type) && (
          <section>
            <p className="eyebrow">
              {session.retry ? '再練一次' : exercise.type === 'choice' ? '選擇題' : '詞語排序'}
            </p>
            <h1>{exercise.goal}</h1>
            <p className="lead">{exercise.prompt}</p>
            {exercise.type === 'choice' ? (
              <div className="choices">
                {exercise.optionIds?.map((id) => {
                  const option = getSentence(id);
                  return (
                    <button
                      className="choice"
                      key={id}
                      onClick={() => submit(option.korean, option.id === sentence.id)}
                    >
                      <span className="korean" lang="ko">{option.korean}</span>
                      {session.usedHint && <span className="romanization">{option.romanization}</span>}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="ordering">
                <div className="word-area selected-words" role="group" aria-label="已選詞語">
                  {selected.length === 0 && <p className="muted">點選下方詞語來組句</p>}
                  {selected.map((index) => (
                    <button
                      className="word"
                      key={index}
                      onClick={() => setSelected(selected.filter((item) => item !== index))}
                    >
                      <span lang="ko">{sentence.words[index].korean}</span>
                      {session.usedHint && <span className="romanization">{sentence.words[index].romanization}</span>}
                    </button>
                  ))}
                </div>
                <div className="word-area" role="group" aria-label="可選詞語">
                  {bankOrder.filter((index) => !selected.includes(index)).map((index) => (
                    <button className="word" key={index} onClick={() => setSelected([...selected, index])}>
                      <span lang="ko">{sentence.words[index].korean}</span>
                      {session.usedHint && <span className="romanization">{sentence.words[index].romanization}</span>}
                    </button>
                  ))}
                </div>
                <p className="muted small">點選已選詞語可以移除。</p>
              </div>
            )}
            <div className="hint-area">
              {session.usedHint ? (
                <p className="muted">已使用提示，這次作答會記錄為需要再練習。</p>
              ) : (
                <button className="secondary" onClick={revealHint}>查看羅馬拼音</button>
              )}
            </div>
          </section>
        )}

        {session.stage === 'feedback' && attempt && (
          <section className={`feedback ${attempt.correct ? 'correct' : 'incorrect'}`} aria-label="作答回饋" aria-live="polite">
            <h1>
              {attempt.speakingRating
                ? ratingLabels[attempt.speakingRating]
                : attempt.correct ? '答對了' : '再看一次正確答案'}
            </h1>
            <p>
              {attempt.speakingRating
                ? `這句話的意思是「${sentence.chinese.replace(/。$/, '')}」。`
                : feedbackMessage(
                    attempt.silent ? { ...exercise, type: attempt.type } : exercise,
                    sentence,
                    attempt.answer,
                    attempt.correct,
                    Boolean(attempt.silent),
                  )}
            </p>
            <div className="card demonstration">
              <p className="eyebrow">正確答案</p>
              <p className="korean large" lang="ko">{sentence.korean}</p>
              {feedbackRomanization && <p className="romanization">{sentence.romanization}</p>}
              <p className="translation">{sentence.chinese}</p>
              {!feedbackRomanization && (
                <button className="text-button" onClick={() => setFeedbackRomanization(true)}>查看羅馬拼音</button>
              )}
            </div>
            <p>{sentence.feedback}</p>
            <div className="favorite-action">
              <FavoriteButton sentence={sentence} progress={progress} update={update} />
            </div>
            <SpeechControls text={sentence.korean} />
            {attempt.silent && (
              <p className="notice">這次靜音作答不計入口說或聽力成功紀錄。恢復聲音後可以補做延後的練習。</p>
            )}
            {attempt.usedHint && <p className="notice">這次作答使用了提示，這句話需要再練習。</p>}
            {attempt.speakingRating && !attempt.usedHint && !attempt.retry && attempt.needsPractice && (
              <p className="notice">這句話需要再練習。</p>
            )}
            {attempt.timedOut && (
              <p className="notice">這次回應超過 15 秒，已保留原有進度，並安排較早複習。</p>
            )}
            {!attempt.correct && attempt.speakingRating !== 'hesitant' && !attempt.retry && (
              <p>這句話會在本次練習稍後再次出現。</p>
            )}
            {attempt.retry && <p className="muted">這次重練用於加強記憶。</p>}
            {sentenceReviews(progress)[attempt.itemId] && (
              <p className="muted">下一次複習：{sentenceReviews(progress)[attempt.itemId].reviewDate}</p>
            )}
            {sentence.core && sentenceReviews(progress)[sentence.id]?.mastered && (
              <p className="success-text">已掌握這句話</p>
            )}
          </section>
        )}
        {exercise.type === 'speaking' && session.stage !== 'demo' && !silentSubstitute && (

          <Recorder key={recordingAttempt} stage={session.stage === 'question' && session.answerRevealed ? 'revealed' : session.stage} />
        )}
      </main>
      <footer className="actions">
        {session.stage === 'demo' && (
          <button className="primary" onClick={() => {
            speech.stop();
            update((current) => finishDemo(current, lesson.id));
          }}>
            開始作答
          </button>
        )}
        {session.stage === 'question' && !silentSubstitute && exercise.type === 'speaking' && (
          session.answerRevealed ? (
            <div className="rating-actions" role="group" aria-label="口說自評">
              {(Object.keys(ratingLabels) as SpeakingRating[]).map((rating) => (
                <button className="secondary" key={rating} onClick={() => rateSpeaking(rating)}>
                  {ratingLabels[rating]}
                </button>
              ))}
            </div>
          ) : (
            <button className="primary" onClick={revealAnswer}>顯示答案</button>
          )
        )}
        {session.stage === 'question' &&
          (exercise.type === 'ordering' || (silentSubstitute && silentExerciseType(exercise) === 'ordering')) && (
          <button
            className="primary"
            disabled={selected.length !== sentence.words.length}
            onClick={() => {
              const answer = selected.map((index) => sentence.words[index].korean).join(' ');
              const expected = sentence.words.map((word) => word.korean).join(' ');
              submit(answer, answer === expected);
            }}
          >
            確認答案
          </button>
        )}
        {session.stage === 'feedback' && (
          <>
            <button
              className="secondary"
              onClick={() => {
                speech.stop();
                setSelected([]);
                setFeedbackRomanization(false);
                setRecordingAttempt((value) => value + 1);
                update((current) => updateSession(current, lesson.id, {
                  stage: 'question',
                  usedHint: false,
                  retry: true,
                  answerRevealed: false,
                  speakingHints: [],
                  timing: undefined,
                }));
              }}
            >
              再練一次
            </button>
            <button className="primary" onClick={advance}>{isLast ? (lesson.id === REVIEW_LESSON_ID ? '完成複習' :
              lesson.id === DAILY_LESSON_ID ? '完成每日練習' :
              lesson.id === EXTRA_LESSON_ID ? '完成加練' :
              lesson.id === FAVORITES_LESSON_ID ? '完成收藏句練習' : '完成課程') : '下一題'}</button>
          </>
        )}
      </footer>
    </>
  );
}

function feedbackMessage(exercise: Exercise, sentence: Sentence, answer: string, correct: boolean, silent = false): string {
  const meaning = sentence.chinese.replace(/。$/, '');
  if (correct) return `這句話的意思是「${meaning}」。`;
  if (silent && exercise.type === 'choice') {
    return `您選擇的意思是「${answer.replace(/。$/, '')}」。這句話的意思是「${meaning}」。`;
  }
  if (exercise.type === 'listening') {
    if (exercise.listeningKind === 'response') {
      const correctOption = getSentence(exercise.correctOptionId ?? exercise.sentenceId);
      const chosen = course.sentences.find((item) => item.korean === answer);
      return `${chosen ? `您選擇的回應意思是「${chosen.chinese.replace(/。$/, '')}」。` : ''}對方說的是「${meaning}」，合適的回應是「${correctOption.chinese.replace(/。$/, '')}」。`;
    }
    return `您選擇的意思是「${answer.replace(/。$/, '')}」。對方說的是「${meaning}」。`;
  }
  if (exercise.type === 'choice') {
    const chosen = course.sentences.find((item) => item.korean === answer);
    return chosen
      ? `您選擇的句子意思是「${chosen.chinese.replace(/。$/, '')}」。本題要表達的是「${meaning}」。`
      : `本題要表達的是「${meaning}」。`;
  }
  const words = answer.split(' ');
  const index = sentence.words.findIndex((word, i) => word.korean !== words[i]);
  if (index >= 0) {
    return `您排列的是「${answer}」。第 ${index + 1} 個詞應該是「${sentence.words[index].korean}」（${sentence.words[index].meaning}）。`;
  }
  return `本題要表達的是「${meaning}」。`;
}

function DialogueLine({ sentence, progress, update }: { sentence: Sentence; progress: Progress; update: Update }) {
  const [showRomanization, setShowRomanization] = useState(false);
  return (
    <article className={`dialogue-line ${sentence.speaker}`}>
      <p className="speaker">{sentence.speakerRole}</p>
      <p className="korean" lang="ko">{sentence.korean}</p>
      {showRomanization && <p className="romanization">{sentence.romanization}</p>}
      <p>{sentence.chinese}</p>
      {!showRomanization && (
        <button className="text-button" onClick={() => setShowRomanization(true)}>查看羅馬拼音</button>
      )}
      <SpeechControls text={sentence.korean} compact />
      <div className="favorite-action">
        <FavoriteButton sentence={sentence} progress={progress} update={update} />
      </div>
    </article>
  );
}
