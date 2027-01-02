import { useEffect, useState } from 'react';
import { course, getSentence, listeningLessons, type Exercise, type Lesson, type Sentence } from './content';
import { ListeningQuestion } from './Listening';
import { playTurn as playSimulationTurn, SimulationEntry } from './DialogueSimulation';
import { SilentQuestion } from './SilentQuestion';
import { SpeechControls, useSpeech } from './speech';
import { SpeakingQuestion } from './Speaking';
import { Recorder } from './Recorder';
import { FavoriteButton } from './Favorites';
import { ResponseTimer, useSessionTimer } from './ResponseTimer';
import { sentenceReviews, timerEnabled } from './review';
import { currentExercise, isDailyLesson, FAVORITES_LESSON_ID, finishDemo, isAudioExercise, isSilentSubstitute, listeningSpeed, nextExercise, recordAnswer, rolloverSession, silentExerciseType, REVIEW_LESSON_ID, updateSession, type Progress, type Session, type SpeakingRating, type SpeechSpeed } from './progress';
import { type UpdateProgress } from './practice-ui';
import { ratingLabels } from './practice-ui';
import { WordOrdering, checkWordOrder } from './WordOrdering';
import { DeferredPractice } from './CoursePages';
import { getPracticeMode } from './practice-modes';
import { type PracticeProps } from './practice-ui';
import { PracticeLayout } from './PracticeLayout';

/** Whether LessonView renders this session inside PracticeLayout. */
export function lessonUsesPracticeLayout(session: Session): boolean {
  return Boolean(currentExercise(session));
}

export function LessonView({
  lesson,
  session,
  progress,
  update,
  onHome,
  onBegin,
}: PracticeProps & {
  lesson: Lesson;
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
  const timer = useSessionTimer({
    session,
    update,
    enabled: timed,
    active: timed && !session.answerRevealed,
    requiresAudio: exercise?.type === 'listening',
    initial: session.timing,
    resetKey: recordingAttempt,
  });

  useEffect(() => {
    if (silentSubstitute && session.stage === 'question' && !session.silentExposed) {
      update((current) => updateSession(current, lesson.id, { silentExposed: true }));
    }
    // The update callback writes through the latest progress reference.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [silentSubstitute, session.stage, session.silentExposed, lesson.id]);

  if (!exercise) {
    const mode = getPracticeMode(lesson.id);
    const isReview = lesson.id === REVIEW_LESSON_ID;
    const isFavorites = lesson.id === FAVORITES_LESSON_ID;
    const attempts = progress.attempts.filter((attempt) => attempt.lessonId === lesson.id);
    const needs = lesson.exercises
      .filter((item) => !mode?.summaryUsesSessionQueue || session.queue.includes(item.id))
      .map((item) => item.sentenceId)
      .filter((id, index, all) => all.indexOf(id) === index && progress.itemProgress[id]?.needsPractice);
    return (
      <>
        <main>
          <p className="eyebrow">{lesson.title}</p>
          <h1>{mode?.summary?.title ?? '課程完成'}</h1>
          <p className="lead">{mode?.summary?.description ?? '您已完成這堂課的練習。再讀一次完整對話，把句子連起來。'}</p>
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
              <p className="notice needs-practice">建議再練習：{needs.map((id) => getSentence(id).chinese.replace(/。$/, '')).join('、')}</p>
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
                <SpeechControls source={dialogue.sentenceIds.map((id) => getSentence(id))} />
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
      speech.speak(sentence, speed ?? listeningSpeed(progress, sentence.id), false);
    } else {
      speech.speak(sentence);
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
    speech.speak(sentence);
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
    if (next && current.stage === 'demo') speech.speak(getSentence(next.sentenceId));
    if (latestProgress.activeSessions[lesson.id]?.simulation) {
      playSimulationTurn(latestProgress, lesson.id, speech, update);
    }
    window.scrollTo(0, 0);
  }

  return (
    <PracticeLayout
      title={lesson.title}
      completed={session.position}
      total={session.queue.length}
      actions={<>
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
              const { answer, correct } = checkWordOrder(sentence, selected);
              submit(answer, correct);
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
            <button className="primary" onClick={advance}>{isLast ? (getPracticeMode(lesson.id)?.finishLabel ?? '完成課程') : '下一題'}</button>
          </>
        )}
      </>}
    >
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
            <SpeechControls source={sentence} />
            <div className="favorite-action">
              <FavoriteButton sentence={sentence} progress={progress} update={update} />
            </div>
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
          <p className="notice needs-practice">剛才已看過靜音練習的內容，這次作答會記錄為需要再練習。</p>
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
                <WordOrdering sentence={sentence} selected={selected} onSelect={setSelected} showRomanization={session.usedHint} />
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
                    exercise,
                    sentence,
                    attempt.answer,
                    attempt.correct,
                    Boolean(attempt.silent),
                    attempt.silent ? attempt.type : exercise.type,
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
            <SpeechControls source={sentence} />
            {attempt.silent && (
              <p className="notice">這次靜音作答不計入口說或聽力成功紀錄。恢復聲音後可以補做延後的練習。</p>
            )}
            {attempt.usedHint && <p className="notice needs-practice">這次作答使用了提示，這句話需要再練習。</p>}
            {attempt.speakingRating && !attempt.usedHint && !attempt.retry && attempt.needsPractice && (
              <p className="notice needs-practice">這句話需要再練習。</p>
            )}
            {attempt.timedOut && (
              <p className="notice needs-practice">這次回應超過 15 秒，已保留原有進度，並安排較早複習。</p>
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
    </PracticeLayout>
  );
}

function feedbackMessage(
  exercise: Exercise,
  sentence: Sentence,
  answer: string,
  correct: boolean,
  silent = false,
  type: Exercise['type'] = exercise.type,
): string {
  const meaning = sentence.chinese.replace(/。$/, '');
  if (correct) return `這句話的意思是「${meaning}」。`;
  if (silent && type === 'choice') {
    return `您選擇的意思是「${answer.replace(/。$/, '')}」。這句話的意思是「${meaning}」。`;
  }
  if (type === 'listening') {
    if (exercise.listeningKind === 'response') {
      const correctOption = getSentence(exercise.correctOptionId ?? exercise.sentenceId);
      const chosen = course.sentences.find((item) => item.korean === answer);
      return `${chosen ? `您選擇的回應意思是「${chosen.chinese.replace(/。$/, '')}」。` : ''}對方說的是「${meaning}」，合適的回應是「${correctOption.chinese.replace(/。$/, '')}」。`;
    }
    return `您選擇的意思是「${answer.replace(/。$/, '')}」。對方說的是「${meaning}」。`;
  }
  if (type === 'choice') {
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

function DialogueLine({ sentence, progress, update }: { sentence: Sentence; progress: Progress; update: UpdateProgress }) {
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
      <SpeechControls source={sentence} compact />
      <div className="favorite-action">
        <FavoriteButton sentence={sentence} progress={progress} update={update} />
      </div>
    </article>
  );
}
