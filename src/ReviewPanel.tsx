import { course } from './content';
import { finishUnifiedHangulDemo, getHangul, recordUnifiedHangulAnswer } from './hangul-progress';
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
import { dueReviews, sentenceReviews } from './review';
import { playTurn } from './DialogueSimulation';
import { RevealedRomanization } from './Romanization';
import { decodeHangulItem } from './practice-ids';
import { HangulDemo, HangulFeedback, HangulQuestion } from './HangulPracticeParts';
import { useToday } from './useToday';
import { type PracticeProps } from './practice-ui';
export function ReviewHome({ progress, onStart }: { progress: Progress; onStart: () => void }) {
  useToday();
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
        <button className="primary full-width" onClick={onStart}>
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
                    <span className={item.mastered ? 'success-text' : item.needsPractice ? 'practice-text' : 'muted'}>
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

export function hangulReviewId(session: Session | undefined): string | null {
  if (!session || (session.lessonId !== REVIEW_LESSON_ID && !isDailyLesson(session.lessonId))) return null;
  const id = session.queue[session.position];
  return decodeHangulItem(id);
}

export function HangulReviewQuestion({
  progress,
  session,
  itemId,
  update,
}: PracticeProps & {
  itemId: string;
}) {
  const speech = useSpeech();
  const lessonId = session.lessonId;
  const daily = isDailyLesson(lessonId);
  const item = getHangulItem(itemId);
  const isLast = session.position === session.queue.length - 1;
  const answer = session.hangulAnswer;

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
          <HangulDemo item={item} />
        ) : session.stage === 'question' ? (
          <HangulQuestion
            item={item}
            label={session.retry ? '韓文複習 · 再練一次' : daily && session.daily?.items[session.queue[session.position]]?.kind === 'new' ? '韓文拼讀' : '韓文複習'}
            usedHint={session.usedHint}
            onSubmit={submit}
            onHint={() => update((current) => updateSession(current, lessonId, { usedHint: true }))}
          />
        ) : (
          <HangulFeedback item={item} answer={answer}>
            <div className="card demonstration">
              <p className="korean large" lang="ko">{item.korean}</p>
              <RevealedRomanization key={`${session.id}-${session.position}-${session.retry}`} text={item.romanization} />
              <p className="translation">{item.meaning}</p>
            </div>
            <p>{item.explanation}</p>
            <SpeechControls source={item.speech} />
            {session.usedHint && <p className="notice needs-practice">這次作答使用了提示，這個項目需要再練習。</p>}
            {answer !== item.answer && !session.retry && <p>這個項目會在本次練習稍後再次出現。</p>}
            {session.retry && <p className="muted">這次重練用於加強記憶。</p>}
            <p className="muted">下一次複習：{getHangul(progress).items[itemId]?.reviewDate}</p>
          </HangulFeedback>
        )}
      </main>
      <footer className="actions">
        {session.stage === 'demo' && (
          <button className="primary" onClick={() => {
            speech.stop();
            update((current) => daily ? finishUnifiedHangulDemo(current, lessonId, itemId) : updateSession(current, lessonId, { stage: 'question' }));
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
