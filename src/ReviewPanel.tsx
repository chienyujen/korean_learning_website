import { useEffect, useState } from 'react';
import { course } from './content';
import { daysFromNow, getHangul, recordUnifiedHangulAnswer } from './hangul-progress';
import { getHangulItem } from './hangul-content';
import { SpeechControls, useSpeech } from './speech';
import {
  EXTRA_LESSON_ID,
  isDailyLesson,
  localDate,
  nextExercise,
  REVIEW_LESSON_ID,
  rolloverSession,
  updateSession,
  type Progress,
  type Session,
} from './progress';
import { dueReviews, HANGUL_REVIEW_PREFIX, sentenceReviews } from './review';
import { playTurn } from './DialogueSimulation';
import { RevealedRomanization } from './Romanization';
export function ReviewHome({ progress, onStart }: { progress: Progress; onStart: () => void }) {
  const [, setToday] = useState(localDate);
  useEffect(() => {
    const refresh = () => setToday(localDate());
    const interval = window.setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const reviews = sentenceReviews(progress);
  const due = dueReviews(progress);
  const session = progress.activeSessions[REVIEW_LESSON_ID];
  const active = Boolean(session && session.position < session.queue.length && session.date === localDate());
  const core = course.sentences.filter((sentence) => sentence.core && reviews[sentence.id]);
  const partners = course.sentences.filter((sentence) => !sentence.core && reviews[sentence.id]);
  const hangul = getHangul(progress);
  const hangulCount = Object.keys(hangul.items).length;
  const upcoming = [
    ...Object.values(reviews).map((item) => item.reviewDate),
    ...Object.values(hangul.items).map((item) => item.reviewDate),
  ].filter((date) => date > localDate()).sort()[0];

  if (Object.keys(reviews).length === 0 && hangulCount === 0 && due.length === 0) return null;

  return (
    <section className="card review-home" aria-label="間隔複習">
      <p className="eyebrow">記住學過的內容</p>
      <h2>間隔複習</h2>
      <p>今天有 {due.length} 項到期複習。</p>
      {due.length === 0 && upcoming && <p className="muted">下一次複習：{upcoming}</p>}
      {(due.length > 0 || active) && (
        <button className="primary hangul-wide" onClick={onStart}>
          {active ? '繼續到期複習' : '開始到期複習'}
        </button>
      )}
      {core.length > 0 && (
        <>
          <h3>句子進度 · 已掌握 {core.filter((sentence) => reviews[sentence.id].mastered).length} / {core.length} 句</h3>
          <ul className="review-list">
            {core.map((sentence) => {
              const item = reviews[sentence.id];
              return (
                <li key={sentence.id}>
                  <div className="review-line">
                    <strong>{sentence.chinese.replace(/。$/, '')}</strong>
                    <span className={item.mastered ? 'success-text' : 'muted'}>
                      {item.mastered ? '已掌握' : item.needsPractice ? '需要再練習' : '學習中'}
                    </span>
                  </div>
                  <p className="muted small">
                    成功口說 {item.speakingDays.length} 天 · {item.listening ? '已聽懂對應回應' : '尚需完成對應聽力'}
                  </p>
                  <p className="muted small">複習日期：{item.reviewDate}</p>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {(partners.length > 0 || hangulCount > 0) && (
        <p className="muted small review-summary">
          已練習 {partners.length} 句對方回應、{hangulCount} 個韓文項目。
        </p>
      )}
    </section>
  );
}

function finishDailyHangulDemo(progress: Progress, lessonId: string, itemId: string): Progress {
  const hangul = getHangul(progress);
  const previous = hangul.items[itemId];
  const item = previous ? { ...previous, introduced: true } : {
    attempts: 0,
    needsPractice: true,
    introduced: true,
    lastPracticedAt: null,
    reviewDate: daysFromNow(0),
    successes: 0,
  };
  return updateSession(
    { ...progress, hangul: { ...hangul, items: { ...hangul.items, [itemId]: item } } },
    lessonId,
    { stage: 'question' },
  );
}
export function hangulReviewId(session: Session | undefined): string | null {
  if (!session || (session.lessonId !== REVIEW_LESSON_ID && !isDailyLesson(session.lessonId))) return null;
  const id = session.queue[session.position];
  return id?.startsWith(HANGUL_REVIEW_PREFIX) ? id.slice(HANGUL_REVIEW_PREFIX.length) : null;
}

export function HangulReviewQuestion({
  progress,
  session,
  itemId,
  update,
}: {
  progress: Progress;
  session: Session;
  itemId: string;
  update: (change: (current: Progress) => Progress) => void;
}) {
  const speech = useSpeech();
  const lessonId = session.lessonId;
  const daily = isDailyLesson(lessonId);
  const item = getHangulItem(itemId);
  const isLast = session.position === session.queue.length - 1;
  const answer = session.hangulAnswer;
  const correct = answer === item.answer;

  function submit(selected: string) {
    update((current) => {
      const active = current.activeSessions[lessonId];
      const base = active.retry ? current : rolloverSession(current, lessonId, true);
      return recordUnifiedHangulAnswer(base, itemId, selected, lessonId);
    });
    speech.speak(item.speech);
  }

  return (
    <>
      <main>
        <div className="progress-row">
          <span>{daily ? (lessonId === EXTRA_LESSON_ID ? '加練' : '每日練習') : '間隔複習'}</span>
          <span>第 {session.position + 1} / {session.queue.length} 題</span>
        </div>
        <progress max={session.queue.length} value={session.position} aria-label="課程進度" />
        {session.stage === 'demo' ? (
          <section aria-label="韓文示範">
            <p className="eyebrow">先看示範</p>
            <h1>{item.goal}</h1>
            <div className="card demonstration">
              <p className="korean large" lang="ko">{item.korean}</p>
              <p className="romanization">{item.romanization}</p>
              <p className="translation">{item.meaning}</p>
            </div>
            <p>{item.explanation}</p>
            <SpeechControls text={item.speech} />
          </section>
        ) : session.stage === 'question' ? (
          <section>
            <p className="eyebrow">{session.retry ? '韓文複習 · 再練一次' : daily && session.daily?.items[session.queue[session.position]]?.kind === 'new' ? '韓文拼讀' : '韓文複習'}</p>
            <h1>{item.goal}</h1>
            <p className="lead">{item.prompt}</p>
            {item.question && (
              <div className="card demonstration">
                <p className={`korean large ${item.question.length > 3 ? 'hangul-phrase' : 'hangul-letter'}`} lang="ko" aria-label="題目韓文">{item.question}</p>
              </div>
            )}
            <div className="choices hangul-choices" role="group" aria-label="答案選項">
              {item.options.map((option) => (
                <button className="choice" key={option.label} onClick={() => submit(option.label)}>
                  {option.korean ? <span className="korean" lang="ko">{option.label}</span> : option.label}
                </button>
              ))}
            </div>
            <div className="hint-area">
              {session.usedHint ? (
                <p className="notice">提示：{item.hint} 這次作答會記錄為需要再練習。</p>
              ) : (
                <button className="secondary" onClick={() => update((current) => updateSession(current, lessonId, { usedHint: true }))}>
                  查看提示
                </button>
              )}
            </div>
          </section>
        ) : (
          <section className={`feedback ${correct ? 'correct' : 'incorrect'}`} aria-label="作答回饋" aria-live="polite">
            <h1>{correct ? '答對了' : '再看一次正確答案'}</h1>
            <p>
              {!correct && <>您選擇了「{answer}」。{item.options.find((option) => option.label === answer)?.explanation} </>}
              正確答案是「{item.answer}」。
            </p>
            <div className="card demonstration">
              <p className="korean large" lang="ko">{item.korean}</p>
              <RevealedRomanization key={`${session.id}-${session.position}-${session.retry}`} text={item.romanization} />
              <p className="translation">{item.meaning}</p>
            </div>
            <p>{item.explanation}</p>
            <SpeechControls text={item.speech} />
            {session.usedHint && <p className="notice">這次作答使用了提示，這個項目需要再練習。</p>}
            {!correct && !session.retry && <p>這個項目會在本次練習稍後再次出現。</p>}
            {session.retry && <p className="muted">這次重練用於加強記憶。</p>}
            <p className="muted">下一次複習：{getHangul(progress).items[itemId]?.reviewDate}</p>
          </section>
        )}
      </main>
      <footer className="actions">
        {session.stage === 'demo' && (
          <button className="primary" onClick={() => {
            speech.stop();
            update((current) => daily ? finishDailyHangulDemo(current, lessonId, itemId) : updateSession(current, lessonId, { stage: 'question' }));
          }}>開始作答</button>
        )}
        {session.stage === 'feedback' && (
          <>
            <button className="secondary" onClick={() => {
              speech.stop();
              update((current) => updateSession(current, lessonId, {
                stage: 'question',
                usedHint: false,
                retry: true,
                hangulAnswer: undefined,
              }));
            }}>再練一次</button>
            <button className="primary" onClick={() => {
              speech.stop();
              let latest = progress;
              update((current) => {
                latest = rolloverSession(nextExercise(current, lessonId), lessonId);
                return latest;
              });
              if (isDailyLesson(lessonId) && latest.activeSessions[lessonId]?.simulation) {
                playTurn(latest, lessonId, speech, update);
              }
              window.scrollTo(0, 0);
            }}>{isLast ? (daily ? (lessonId === EXTRA_LESSON_ID ? '完成加練' : '完成每日練習') : '完成複習') : '下一題'}</button>
          </>
        )}
      </footer>
    </>
  );
}
