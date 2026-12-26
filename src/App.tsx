import { useEffect, useRef, useState } from 'react';
import { course, getSentence, type Exercise, type Lesson, type Sentence } from './content';
import { SpeechControls, SpeechProvider, useSpeech, useSpeechController } from './speech';
import { AssessmentInvitation, AssessmentView, HangulHome, HangulPractice } from './Hangul';
import { leaveHangul, resumeHangul, rolloverHangul, getHangul } from './hangul-progress';
import { SpeakingQuestion } from './Speaking';
import { Recorder } from './Recorder';
import {
  currentExercise,
  finishDemo,
  getLesson,
  isAnswered,
  loadProgress,
  nextExercise,
  recordAnswer,
  resumeSessions,
  rolloverSession,
  saveProgress,
  startSession,
  updateSession,
  type Progress,
  type Session,
  type SpeakingRating,
} from './progress';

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
  const speech = useSpeechController(
    progress.settings.speechSpeed,
    (speechSpeed) => {
      update((current) => ({ ...current, settings: { ...current.settings, speechSpeed } }));
    },
    Boolean(progress.settings.silentMode),
    (silentMode) => {
      update((current) => ({ ...current, settings: { ...current.settings, silentMode } }));
    },
  );

  function update(change: (current: Progress) => Progress) {
    const next = change(progressRef.current);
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

  const lesson = route ? getLesson(route) : undefined;
  const session = lesson ? progress.activeSessions[lesson.id] : undefined;

  function goHome() {
    speech.stop();
    if (lesson && session && session.position < session.queue.length &&
        isAnswered(session)) {
      update((current) => nextExercise(current, lesson.id));
    }
    navigate();
  }

  function begin(target: Lesson) {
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
        {(lesson || hangulRoute) && <button className="text-button" onClick={goHome}>返回首頁</button>}
      </header>
      {storageError && <p className="notice" role="alert">{storageError}</p>}
      {(hangulRoute || progress.settings.silentMode) && (
        <div className="hangul-toolbar">
          {hangulRoute?.startsWith('hangul/') ? (
            <a className="secondary-link" href="#/hangul">返回韓文課程列表</a>
          ) : <span />}
          <button
            className="secondary"
            aria-pressed={Boolean(progress.settings.silentMode)}
            onClick={() => speech.setSilent(!progress.settings.silentMode)}
          >
            {progress.settings.silentMode ? '關閉靜音模式' : '開啟靜音模式'}
          </button>
        </div>
      )}
      {hangulRoute === 'assessment' ? (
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
      ) : lesson && session ? (
        <LessonView
          key={`${session.id}-${session.position}`}
          lesson={lesson}
          session={session}
          progress={progress}
          update={update}
          onHome={goHome}
        />
      ) : (
        <Home progress={progress} update={update} onBegin={begin} />
      )}
    </div>
    </SpeechProvider>
  );
}

function Home({ progress, update, onBegin }: { progress: Progress; update: Update; onBegin: (lesson: Lesson) => void }) {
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
        {course.lessons.map((lesson) => {
          const session = progress.activeSessions[lesson.id];
          const scenario = course.scenarios.find((item) => item.id === lesson.scenarioId);
          const active = session && session.position < session.queue.length;
          const completed = progress.completedLessonIds.includes(lesson.id);
          const answered = session
            ? session.position + (isAnswered(session) ? 1 : 0)
            : 0;
          return (
            <section className="card lesson-card" key={lesson.id}>
              <p className="eyebrow">{scenario?.title}</p>
              <h2>{lesson.title}</h2>
              <p>{lesson.description}</p>
              <p className="muted">
                {lesson.exercises.length} 題 · 選擇題、詞語排序與口說回想 · 不限時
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
              <p className="muted">累積作答紀錄：{progress.attempts.filter((attempt) => attempt.lessonId === lesson.id).length} 次</p>
            </section>
          );
        })}
        <section className="card" aria-label="韓文課程">
          <p className="eyebrow">韓文拼讀</p>
          <h2>韓文課程</h2>
          <p>學習母音、子音、音節組合、收音與常見連音。</p>
          <a className="secondary-link" href="#/hangul">開啟韓文課程</a>
        </section>
      </main>
      <footer className="actions">
        {course.lessons.map((lesson) => {
          const session = progress.activeSessions[lesson.id];
          const active = session && session.position < session.queue.length;
          const completed = progress.completedLessonIds.includes(lesson.id);
          return (
            <button className="primary" key={lesson.id} onClick={() => onBegin(lesson)}>
              {active ? '繼續練習' : completed ? '再練一次整堂課' : '開始第一堂課'}
            </button>
          );
        })}
      </footer>
    </>
  );
}

type Update = (change: (current: Progress) => Progress) => void;

function LessonView({
  lesson,
  session,
  progress,
  update,
  onHome,
}: {
  lesson: Lesson;
  session: Session;
  progress: Progress;
  update: Update;
  onHome: () => void;
}) {
  const speech = useSpeech();
  const [selected, setSelected] = useState<number[]>([]);
  const [feedbackRomanization, setFeedbackRomanization] = useState(false);
  const [recordingAttempt, setRecordingAttempt] = useState(0);
  const exercise = currentExercise(session);

  if (!exercise) {
    const attempts = progress.attempts.filter((attempt) => attempt.lessonId === lesson.id);
    const needs = lesson.exercises
      .map((item) => item.sentenceId)
      .filter((id, index, all) => all.indexOf(id) === index && progress.itemProgress[id]?.needsPractice);
    return (
      <>
        <main>
          <p className="eyebrow">{lesson.title}</p>
          <h1>課程完成</h1>
          <p className="lead">您已完成這堂課的練習。再讀一次完整對話，把句子連起來。</p>
          <section className="card">
            <p>累積作答紀錄：{attempts.length} 次</p>
            {attempts.some((item) => item.sessionId === session.id && item.type === 'speaking') && (
              <p>
                本次口說獨立順利說出：
                {attempts.filter((item) => item.sessionId === session.id && item.independentSuccess).length} 句
              </p>
            )}
            {needs.length > 0 ? (
              <p>建議再練習：{needs.map((id) => getSentence(id).chinese.replace('。', '')).join('、')}</p>
            ) : (
              <p>本次練習沒有需要加強的句子。</p>
            )}
          </section>
          {lesson.dialogueIds.map((id) => {
            const dialogue = course.dialogues.find((item) => item.id === id);
            if (!dialogue) return null;
            return (
              <section className="dialogue" aria-label={dialogue.title} key={id}>
                <h2>{dialogue.title}</h2>
                <p className="muted">{dialogue.context}</p>
                <SpeechControls text={dialogue.sentenceIds.map((id) => getSentence(id).korean).join(' ')} />
                {dialogue.sentenceIds.map((sentenceId) => (
                  <DialogueLine key={sentenceId} sentence={getSentence(sentenceId)} />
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

  function submit(answer: string, correct: boolean) {
    if (!exercise) return;
    update((current) => {
      const base = current.activeSessions[lesson.id].retry ? current : rolloverSession(current, lesson.id);
      return recordAnswer(base, lesson.id, answer, correct);
    });
    speech.speak(sentence.korean);
  }

  function revealAnswer() {
    if (!exercise) return;
    update((current) => {
      const session = current.activeSessions[lesson.id];
      const base = session.retry && !session.deferredRetryPending ? current : rolloverSession(current, lesson.id);
      return updateSession(base, lesson.id, { answerRevealed: true });
    });
    speech.speak(sentence.korean);
  }

  function rateSpeaking(rating: SpeakingRating) {
    update((current) => {
      const active = current.activeSessions[lesson.id];
      const base = active.retry && !active.deferredRetryPending ? current : rolloverSession(current, lesson.id);
      return recordAnswer(base, lesson.id, ratingLabels[rating], rating === 'fluent', rating);
    });
  }

  function revealHint() {
    update((current) => updateSession(current, lesson.id, { usedHint: true }));
  }

  function advance() {
    const nextProgress = rolloverSession(nextExercise(progress, lesson.id), lesson.id);
    update(() => nextProgress);
    speech.stop();
    const current = nextProgress.activeSessions[lesson.id];
    const next = currentExercise(current);
    if (next && current.stage === 'demo') speech.speak(getSentence(next.sentenceId).korean);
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

        {session.stage === 'question' && exercise.type === 'speaking' && (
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

        {session.stage === 'question' && exercise.type !== 'speaking' && (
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
                ? `這句話的意思是「${sentence.chinese.replace('。', '')}」。`
                : feedbackMessage(exercise, sentence, attempt.answer, attempt.correct)}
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
            <SpeechControls text={sentence.korean} />
            {attempt.usedHint && <p className="notice">這次作答使用了提示，這句話需要再練習。</p>}
            {attempt.speakingRating && !attempt.usedHint && !attempt.retry && attempt.needsPractice && (
              <p className="notice">這句話需要再練習。</p>
            )}
            {attempt.speakingRating === 'unable' && !attempt.retry && (
              <p>這句話會在本次練習稍後再次出現。</p>
            )}
            {attempt.retry && <p className="muted">這次重練用於加強記憶。</p>}
          </section>
        )}
        {exercise.type === 'speaking' && session.stage !== 'demo' && (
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
        {session.stage === 'question' && exercise.type === 'speaking' && (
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
        {session.stage === 'question' && exercise.type === 'ordering' && (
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
                }));
              }}
            >
              再練一次
            </button>
            <button className="primary" onClick={advance}>{isLast ? '完成課程' : '下一題'}</button>
          </>
        )}
      </footer>
    </>
  );
}

function feedbackMessage(exercise: Exercise, sentence: Sentence, answer: string, correct: boolean): string {
  const meaning = sentence.chinese.replace('。', '');
  if (correct) return `這句話的意思是「${meaning}」。`;
  if (exercise.type === 'choice') {
    const chosen = course.sentences.find((item) => item.korean === answer);
    return chosen
      ? `您選擇的句子意思是「${chosen.chinese.replace('。', '')}」。本題要表達的是「${meaning}」。`
      : `本題要表達的是「${meaning}」。`;
  }
  const words = answer.split(' ');
  const index = sentence.words.findIndex((word, i) => word.korean !== words[i]);
  if (index >= 0) {
    return `您排列的是「${answer}」。第 ${index + 1} 個詞應該是「${sentence.words[index].korean}」（${sentence.words[index].meaning}）。`;
  }
  return `本題要表達的是「${meaning}」。`;
}

function DialogueLine({ sentence }: { sentence: Sentence }) {
  const [showRomanization, setShowRomanization] = useState(false);
  return (
    <article className={`dialogue-line ${sentence.speaker}`}>
      <p className="speaker">{sentence.speaker === 'learner' ? '您' : '當地人'}</p>
      <p className="korean" lang="ko">{sentence.korean}</p>
      {showRomanization && <p className="romanization">{sentence.romanization}</p>}
      <p>{sentence.chinese}</p>
      {!showRomanization && (
        <button className="text-button" onClick={() => setShowRomanization(true)}>查看羅馬拼音</button>
      )}
      <SpeechControls text={sentence.korean} compact />
    </article>
  );
}
