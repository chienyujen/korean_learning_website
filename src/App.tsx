import { useRef, type ReactNode } from 'react';
import { course, getSentence, type Lesson } from './content';
import { DialogueSimulation, playTurn as playSimulationTurn, SimulationSummary, simulationUsesPracticeLayout } from './DialogueSimulation';
import { SpeechProvider, useSpeechController } from './speech';
import { AssessmentView, assessmentUsesPracticeLayout, HangulHome, HangulPractice, hangulUsesPracticeLayout } from './Hangul';
import { getHangul, leaveHangul } from './hangul-progress';
import { getHangulItem } from './hangul-content';
import { FavoritesView } from './Favorites';
import { HangulReviewQuestion, hangulReviewId } from './ReviewPanel';
import { currentExercise, DAILY_LESSON_ID, EXTRA_LESSON_ID, isDailyLesson, FAVORITES_LESSON_ID, getLesson, isAnswered, isAudioExercise, nextExercise, rolloverSession, startSession, updateSession, type Progress } from './progress';
import { BackupView, ExportButtons } from './BackupPanel';
import { DailyCategory, dailyCategoryLabel, DailySummary, useToday } from './DailyPanel';
import { isFinalWeek, isFinished, planDaily, restoreDeferredToDaily, startDaily, todaySession, type ExtraMode } from './daily';
import { useDailyClock } from './useDailyClock';
import { navigate, useRoutes } from './routes';
import { Home } from './CoursePages';
import { DialogueView } from './DialogueView';
import { readableDialogueLesson } from './course-path';
import { LessonView, lessonUsesPracticeLayout } from './LessonView';
import { PracticeShellProvider } from './PracticeLayout';
import { getPracticeMode } from './practice-modes';
import { useProgress } from './useProgress';
import { BottomTabs, MeTab, ReviewTab } from './Tabs';
import './tabs.css';

/** 'tabs' shows the top bar and bottom tabs, 'practice' only the top bar, 'layout' neither. */
type Chrome = 'tabs' | 'practice' | 'layout';
const screen = (chrome: Chrome, view: ReactNode) => ({ chrome, view });

export default function App() {
  const { progress, progressRef, storageError, update, restore } = useProgress();
  const stopSpeech = useRef<() => void>(() => {});
  const routes = useRoutes(({ previousLesson: previous, previousHangul, previousDialogue, keepSpeech }) => {
    if (!keepSpeech && readableDialogueLesson(progressRef.current, previousDialogue)) stopSpeech.current();
    if (previous) {
      if (!keepSpeech) stopSpeech.current();
      const previousSession = progressRef.current.activeSessions[previous];
      if (previousSession && previousSession.position < previousSession.queue.length &&
          isAnswered(previousSession)) {
        update((current) => nextExercise(current, previous));
      }
    }
    if (previousHangul) {
      if (!keepSpeech) stopSpeech.current();
      if (leaveHangul(progressRef.current, previousHangul) !== progressRef.current) {
        update((current) => leaveHangul(current, previousHangul));
      }
    }
  });
  const {
    lesson: route,
    hangul: hangulRoute,
    dialogue: dialogueRoute,
    favorites: favoritesRoute,
    tab,
  } = routes;
  const speech = useSpeechController(progress.settings.speechSpeed, (speechSpeed) => {
    update((current) => ({ ...current, settings: { ...current.settings, speechSpeed } }));
  }, Boolean(progress.settings.silentMode));

  stopSpeech.current = speech.stop;

  const dialogueLesson = readableDialogueLesson(progress, dialogueRoute);
  const today = useToday();
  const lesson = route ? getLesson(route) : undefined;
  const session = lesson ? progress.activeSessions[lesson.id] : undefined;
  const dailyRoute = Boolean(lesson && isDailyLesson(lesson.id));
  const dailyExpired = dailyRoute && (!session || session.date !== today);
  const tracking = dailyRoute && session && !dailyExpired && session.position < session.queue.length;
  const trackingId = tracking && session ? session.id : null;
  const trackingLesson = tracking && session ? session.lessonId : null;

  useDailyClock(trackingId, trackingLesson, update);

  function beginDaily(extra?: ExtraMode) {
    update((current) => startDaily(current, extra));
    const id = extra ? EXTRA_LESSON_ID : DAILY_LESSON_ID;
    const current = progressRef.current.activeSessions[id];
    if (!current) return;
    speech.stop();
    const exercise = currentExercise(current);
    if (exercise && current.stage === 'demo') speech.speak(getSentence(exercise.sentenceId));
    else if (current.stage === 'demo') {
      const hangulId = hangulReviewId(current);
      if (hangulId) speech.speak(getHangulItem(hangulId));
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
    const mode = getPracticeMode(target.id)?.start;
    if (mode) {
      if (mode.canStart && !mode.canStart(progressRef.current)) return;
      update(mode.run);
      const current = progressRef.current.activeSessions[target.id];
      if (!mode.canNavigate(current)) return;
      speech.stop();
      const exercise = current ? currentExercise(current) : undefined;
      if (mode.speakDemo && current?.stage === 'demo' && exercise) {
        speech.speak(getSentence(exercise.sentenceId));
      }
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
    if (exercise && current.stage === 'demo') speech.speak(getSentence(exercise.sentenceId));
    navigate(target.id);
  }

  const hangulSession = hangulRoute?.startsWith('hangul/') && getHangul(progress).sessions[hangulRoute.slice('hangul/'.length)];
  const categoryLabel = dailyRoute && session && !dailyExpired && session.position < session.queue.length && !session.simulationSummary
    ? dailyCategoryLabel(session)
    : null;
  const dailyCategory = categoryLabel ? <DailyCategory label={categoryLabel} /> : undefined;

  // Each branch picks its view and the surrounding chrome together.
  const { chrome, view } =
    tab === 'me' ? screen('tabs', 
      <MeTab
        settings={progress.settings}
        onToggleSilent={toggleSilent}
        onSpeed={(speechSpeed) => update((current) => ({ ...current, settings: { ...current.settings, speechSpeed } }))}
      >
        <BackupView
          getProgress={() => progressRef.current}
          onRestore={(imported) => {
            const error = restore(imported);
            if (!error) speech.stop();
            return error;
          }}
        />
      </MeTab>
    ) : tab === 'review' ? screen('tabs', 
      <ReviewTab progress={progress} onBegin={begin} showFavorites={favoritesRoute}>
        <FavoritesView
          progress={progress}
          update={update}
          onStart={() => begin(getLesson(FAVORITES_LESSON_ID)!)}
        />
      </ReviewTab>
    ) : hangulRoute === 'assessment' ? screen(assessmentUsesPracticeLayout(progress) ? 'layout' : 'practice', 
      <AssessmentView progress={progress} update={update} onTravel={() => begin(course.lessons[0])} />
    ) : hangulRoute === 'hangul' ? screen('tabs', 
      <HangulHome progress={progress} update={update} />
    ) : hangulRoute?.startsWith('hangul/') ? screen(!hangulSession ? 'tabs' : hangulUsesPracticeLayout(hangulSession) ? 'layout' : 'practice', 
      <HangulPractice
        key={hangulRoute}
        progress={progress}
        update={update}
        lessonId={hangulRoute.slice('hangul/'.length)}
      />
    ) : dailyExpired ? screen('practice', 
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
    ) : dailyRoute && session && !dailyExpired && session.simulationSummary ? screen('practice', 
      <SimulationSummary progress={progress} session={session} update={update} onHome={goHome} />
    ) : dailyRoute && session && session.position >= session.queue.length ? screen('practice', 
      <DailySummary progress={progress} session={session} onHome={goHome} onStart={beginDaily} />
    ) : lesson && session?.simulation ? screen(simulationUsesPracticeLayout(progress, session) ? 'layout' : 'practice', 
      <DialogueSimulation
        key={`${session.id}-${session.position}`}
        progress={progress}
        session={session}
        update={update}
        onHome={goHome}
      />
    ) : lesson && session && hangulReviewId(session) ? screen('layout', 
      <HangulReviewQuestion
        key={`${session.id}-${session.position}`}
        progress={progress}
        session={session}
        itemId={hangulReviewId(session)!}
        update={update}
      />
    ) : lesson && session ? screen(lessonUsesPracticeLayout(session) ? 'layout' : 'practice', 
      <LessonView
        key={`${session.id}-${session.position}${lesson.id === FAVORITES_LESSON_ID ? `-${session.queue[session.position] ?? ''}` : ''}`}
        lesson={lesson}
        session={session}
        progress={progress}
        update={update}
        onHome={goHome}
        onBegin={begin}
      />
    ) : dialogueLesson ? screen('practice',
      <DialogueView key={dialogueLesson.id} lesson={dialogueLesson} progress={progress} update={update} onHome={goHome} />
    ) : screen('tabs',
      <Home progress={progress} update={update} onBegin={begin} onDaily={beginDaily} />
    );
  const practicing = chrome !== 'tabs';
  const inPracticeLayout = chrome === 'layout';

  return (
    <SpeechProvider value={speech}>
    <PracticeShellProvider value={{ onExit: goHome, silent: Boolean(progress.settings.silentMode), onToggleSilent: toggleSilent, category: dailyCategory }}>
    <div className={practicing ? 'app' : 'app app-with-tabs'}>
      {!inPracticeLayout && <header className="topbar">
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
          {(lesson || hangulRoute || tab !== 'learn' || dialogueLesson) && <button className="text-button" onClick={goHome}>返回首頁</button>}
        </div>
      </header>}
      {storageError && (
        <section className="notice backup-warning" aria-label="儲存問題">
          <p role="alert">{storageError}</p>
          <p>請下載備份，保留目前頁面中的學習進度。</p>
          <ExportButtons getProgress={() => progressRef.current} />
        </section>
      )}
      {hangulRoute?.startsWith('hangul/') && !hangulSession && (
        <div className="hangul-toolbar">
          <a className="secondary-link" href="#/hangul">返回韓文課程列表</a>
        </div>
      )}
      {!inPracticeLayout && dailyCategory}
      {view}
      {!practicing && <BottomTabs active={tab} />}
    </div>
    </PracticeShellProvider>
    </SpeechProvider>
  );
}
