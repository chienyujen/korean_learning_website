import { useEffect, useState } from 'react';
import { course, getSentence } from './content';
import { getHangulItem } from './hangul-content';
import {
  DAILY_LESSON_ID,
  EXTRA_LESSON_ID,
  localDate,
  type Progress,
  type Session,
} from './progress';
import { HANGUL_REVIEW_PREFIX, sentenceReviews } from './review';
import { getSimulationTurn } from './simulation-content';
import {
  calendarDifference,
  duration,
  isFinalWeek,
  isFinished,
  minutes,
  planDaily,
  sessionItems,
  studyStreak,
  todaySession,
  type DailyItem,
  type ExtraMode,
} from './daily';

export function useToday(): string {
  const [today, setToday] = useState(localDate);
  useEffect(() => {
    const refresh = () => setToday(localDate());
    const interval = window.setInterval(refresh, 1000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return today;
}

function itemLabel(id: string): string {
  if (id.startsWith(HANGUL_REVIEW_PREFIX)) {
    return getHangulItem(id.slice(HANGUL_REVIEW_PREFIX.length)).korean;
  }
  return id;
}

export function DailyCategory({ session }: { session: Session }) {
  const id = session.queue[session.position];
  const item = session.daily?.items[id];
  if (!item) return null;
  if (item.kind === 'simulation') return <p className="eyebrow daily-category">總複習 · 對話模擬</p>;
  const type = id.startsWith(HANGUL_REVIEW_PREFIX) ? '韓文拼讀' : '旅遊句子';
  return (
    <p className="eyebrow daily-category">
      {item.kind === 'review' ? '複習' : '新內容'} · {type}
    </p>
  );
}

function TaskList({ items }: { items: DailyItem[] }) {
  const reviews = items.filter((item) => item.kind === 'review');
  if (isFinalWeek()) {
    const simulations = items.filter((item) => item.kind === 'simulation');
    const dialogues = new Set(simulations.flatMap((item) => {
      const turn = getSimulationTurn(item.id);
      return turn ? [turn.id.replace(/-turn-\d+$/, '')] : [];
    }));
    return (
      <>
        <p className="daily-total">預計 {minutes(duration(items))} 分鐘</p>
        <ul className="review-list daily-tasks">
          <li className="review-line"><span>複習約 {minutes(duration(reviews))} 分鐘</span><span className="muted">{reviews.length} 項</span></li>
          <li className="review-line"><span>對話模擬約 {minutes(duration(simulations))} 分鐘</span><span className="muted">{dialogues.size} 段</span></li>
        </ul>
      </>
    );
  }
  const hangul = items.filter((item) => item.kind === 'new' && item.id.startsWith(HANGUL_REVIEW_PREFIX));
  const travel = items.filter((item) => item.kind === 'new' && !item.id.startsWith(HANGUL_REVIEW_PREFIX));
  return (
    <>
      <p className="daily-total">預計 {minutes(duration(items))} 分鐘</p>
      <ul className="review-list daily-tasks">
        <li className="review-line"><span>複習約 {minutes(duration(reviews))} 分鐘</span><span className="muted">{reviews.length} 項</span></li>
        <li>
          <div className="review-line"><span>新內容約 {minutes(duration(items, 'new'))} 分鐘</span><span className="muted">{hangul.length + travel.length} 項</span></div>
          <p className="muted small">韓文拼讀 {hangul.length} 項 · 旅遊句子 {travel.length} 項</p>
        </li>
      </ul>
    </>
  );
}

export function DailyHome({
  progress,
  onStart,
}: {
  progress: Progress;
  onStart: (extra?: ExtraMode) => void;
}) {
  const today = localDate();
  const days = calendarDifference(today, '2027-04-02');
  const session = todaySession(progress);
  const extra = todaySession(progress, EXTRA_LESSON_ID);
  const finished = isFinished(session);
  const items = session ? sessionItems(session) : planDaily(progress);
  const reviews = sentenceReviews(progress);
  const weak = course.sentences.filter((sentence) => sentence.core && reviews[sentence.id]?.needsPractice);
  const streak = studyStreak(progress);

  return (
    <>
      <section className="card daily-home" aria-label="今日任務">
        <div className="daily-stats">
          <p>
            {days > 0 ? `距離 2027/4/2 出發還有 ${days} 天` :
              days === 0 ? '今天是 2027/4/2，出發日' : '2027/4/2 出發日期已過'}
          </p>
          <p>連續學習 {streak} 天</p>
        </div>
        <h2>今日任務</h2>
        {isFinalWeek(today) && (
          <>
            <h3>出發前總複習</h3>
            <p className="muted">出發前一週會優先複習核心句子和較不熟練的內容，並練習已學完的完整對話。</p>
          </>
        )}
        {items.length > 0 ? <TaskList items={items} /> : isFinalWeek(today) ? (
          <p>您還沒有學過任何內容，因此目前無法安排總複習或對話模擬。您可以自由選擇下方的旅遊情境或開啟韓文課程開始學習，學過的內容就會加入總複習。</p>
        ) : <p>目前沒有可安排的練習。</p>}
        {isFinalWeek(today) && items.length > 0 && !items.some((item) => item.kind === 'simulation') && (
          <p className="muted">目前只安排已學內容的複習。完成一段對話的初次學習後，總複習也會加入該段對話模擬。</p>
        )}
        {session && !finished && (
          <>
            <progress max={session.queue.length} value={session.position} aria-label="每日練習進度" />
            <p className="muted">今日已完成 {session.position} / {session.queue.length} 題</p>
          </>
        )}
        {finished && (
          <>
            <p className="success-text">今天的每日練習已完成</p>
            <a className="secondary-link" href={`#/lesson/${DAILY_LESSON_ID}`}>查看今日總結</a>
            <ExtraOptions progress={progress} onStart={onStart} />
            {isFinished(extra) && (
              <a className="secondary-link" href={`#/lesson/${EXTRA_LESSON_ID}`}>查看加練總結</a>
            )}
          </>
        )}
      </section>
      <section className="card" aria-label="旅遊情境掌握程度">
        <h2>旅遊情境掌握程度</h2>
        <ul className="review-list">
          {course.scenarios.map((scenario) => {
            const ids = new Set(course.lessons.filter((lesson) => lesson.scenarioId === scenario.id)
              .flatMap((lesson) => lesson.exercises.map((exercise) => exercise.sentenceId)));
            const sentences = course.sentences.filter((sentence) => sentence.core && ids.has(sentence.id));
            const mastered = sentences.filter((sentence) => reviews[sentence.id]?.mastered).length;
            const learned = sentences.filter((sentence) =>
              progress.attempts.some((attempt) => attempt.itemId === sentence.id)).length;
            return (
              <li key={scenario.id}>
                <div className="review-line">
                  <strong>{scenario.title}</strong>
                  <span>已掌握 {mastered} / {sentences.length} 句</span>
                </div>
                <progress className="scenario-progress" max={Math.max(1, sentences.length)} value={mastered}
                  aria-label={`${scenario.title}掌握程度`} />
                <p className="muted small">已學習 {learned} 句</p>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="card" aria-label="待加強句子">
        <h2>待加強句子</h2>
        {weak.length > 0 ? (
          <ul className="review-list">
            {weak.map((sentence) => (
              <li key={sentence.id}>
                <span className="korean" lang="ko">{sentence.korean}</span>
                <span className="muted">{sentence.chinese}</span>
              </li>
            ))}
          </ul>
        ) : <p className="muted">目前沒有待加強的句子。</p>}
      </section>
    </>
  );
}

export function ExtraOptions({ progress, onStart }: { progress: Progress; onStart: (extra?: ExtraMode) => void }) {
  const extra = todaySession(progress, EXTRA_LESSON_ID);
  if (extra && isFinished(extra)) {
    return <p className="muted daily-note">今天的加練已完成，明天再繼續。</p>;
  }
  if (extra) {
    return (
      <div className="daily-extra">
        <button className="primary hangul-wide" onClick={() => onStart('review')}>繼續加練</button>
      </div>
    );
  }
  const reviewPlan = planDaily(progress, 'review');
  if (isFinalWeek()) {
    return (
      <div className="daily-extra">
        <h3>想再練一下嗎？</h3>
        <p className="muted small">每天可加練最多約 15 分鐘，繼續複習已學內容並練習完整對話。</p>
        <div className="hangul-buttons">
          <button className="secondary" disabled={reviewPlan.length === 0}
            onClick={() => onStart('review')}>加練總複習</button>
        </div>
      </div>
    );
  }
  const newPlan = planDaily(progress, 'new');
  return (
    <div className="daily-extra">
      <h3>想再練一下嗎？</h3>
      <p className="muted small">每天可加練最多約 15 分鐘。</p>
      <div className="hangul-buttons">
        <button className="secondary" disabled={!reviewPlan.some((item) => item.kind === 'review')}
          onClick={() => onStart('review')}>加練複習</button>
        <button className="secondary" disabled={!newPlan.some((item) => item.kind === 'new')}
          onClick={() => onStart('new')}>加練新內容</button>
      </div>
    </div>
  );
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const mins = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return mins > 0 ? `${mins} 分 ${rest} 秒` : `${rest} 秒`;
}

export function DailySummary({
  progress,
  session,
  onHome,
  onStart,
}: {
  progress: Progress;
  session: Session;
  onHome: () => void;
  onStart: (extra?: ExtraMode) => void;
}) {
  const attempts = progress.attempts.filter((attempt) => attempt.sessionId === session.id);
  const hangulAttempts = (progress.hangul?.attempts ?? []).filter((attempt) => attempt.sessionId === session.id);
  const practiced = new Set([
    ...attempts.map((attempt) => `sentence:${attempt.exerciseId}`),
    ...hangulAttempts.map((attempt) => `hangul:${attempt.itemId}`),
  ]);
  const reviews = sentenceReviews(progress);
  const weakSentences = [...new Set(attempts.map((attempt) => attempt.itemId))]
    .filter((id) => reviews[id]?.needsPractice);
  const weakHangul = [...new Set(hangulAttempts.map((attempt) => attempt.itemId))]
    .filter((id) => progress.hangul?.items[id]?.needsPractice);
  const newSentences = session.daily?.newSentenceIds ?? [];
  const weakCount = weakSentences.length + weakHangul.length;
  const extra = session.lessonId === EXTRA_LESSON_ID;

  return (
    <>
      <main>
        <p className="eyebrow">{extra ? '加練' : '每日練習'}</p>
        <h1>{extra ? '加練完成' : '每日練習完成'}</h1>
        <p className="lead">這次練習的進度已保存。</p>
        <section className="card" aria-label="練習總結">
          <p>練習項目：{practiced.size} 項</p>
          <p>新句子：{newSentences.length} 句</p>
          {newSentences.length > 0 && (
            <ul className="review-list daily-summary-list">
              {newSentences.map((id) => {
                const sentence = getSentence(id);
                return <li key={id}><span lang="ko">{sentence.korean}</span> {sentence.chinese}</li>;
              })}
            </ul>
          )}
          <p>待加強項目：{weakCount} 項</p>
          {weakCount > 0 && (
            <p className="muted">
              {[
                ...weakSentences.map((id) => getSentence(id).chinese.replace(/。$/, '')),
                ...weakHangul.map((id) => itemLabel(`${HANGUL_REVIEW_PREFIX}${id}`)),
              ].join('、')}
            </p>
          )}
          <p>使用時間：{formatTime(session.daily?.elapsedMs ?? 0)}</p>
        </section>
        {!extra && (
          <section className="card">
            <ExtraOptions progress={progress} onStart={onStart} />
          </section>
        )}
      </main>
      <footer className="actions">
        <button className="primary" onClick={onHome}>回到首頁</button>
      </footer>
    </>
  );
}
