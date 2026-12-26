import { useState } from 'react';
import { getHangulItem, hangulLessons, vowelAssessmentOptions, vowelItems, vowelLetters, type HangulItem } from './hangul-content';
import {
  answerAssessment,
  dueHangulIds,
  finishHangulDemo,
  getHangul,
  hangulTitle,
  isActive,
  nextHangul,
  priorityVowelIds,
  recordHangulAnswer,
  rolloverHangul,
  skipAssessment,
  startAssessment,
  startHangulSession,
  updateHangulSession,
} from './hangul-progress';
import type { Progress } from './progress';
import { SpeechControls, useSpeech } from './speech';

export type Update = (change: (current: Progress) => Progress) => void;

export function goTo(path: string) {
  window.location.hash = `#/${path}`;
}

export function AssessmentInvitation({ progress, update }: { progress: Progress; update: Update }) {
  const inProgress = progress.assessment?.status === 'in-progress';
  return (
    <section className="card assessment-invitation">
      <p className="eyebrow">開始之前</p>
      <h2>先了解您記得哪些母音</h2>
      <p>21 題簡短選擇題，不確定時可以直接選擇「不確定」。您也可以跳過測驗，先做簡短的母音複習。</p>
      <div className="hangul-buttons">
        <button className="primary" onClick={() => {
          update(startAssessment);
          goTo('assessment');
        }}>
          {inProgress ? '繼續母音測驗' : '開始母音測驗'}
        </button>
        <button className="secondary" onClick={() => {
          update(skipAssessment);
          goTo('assessment');
        }}>
          跳過測驗
        </button>
      </div>
    </section>
  );
}

function letters(ids: string[]): string {
  return ids.map((id) => getHangulItem(id).korean).join('、');
}

export function AssessmentView({
  progress,
  update,
  onTravel,
}: {
  progress: Progress;
  update: Update;
  onTravel: () => void;
}) {
  const assessment = progress.assessment;

  if (!assessment) {
    return <main><AssessmentInvitation progress={progress} update={update} /></main>;
  }

  if (assessment.status === 'in-progress') {
    const index = assessment.answers.length;
    const vowel = vowelLetters[index];
    return (
      <>
        <main>
          <div className="progress-row">
            <span>母音測驗</span>
            <span>第 {index + 1} / {vowelLetters.length} 題</span>
          </div>
          <progress max={vowelLetters.length} value={index} aria-label="測驗進度" />
          <h1>這個母音怎麼讀？</h1>
          <div className="card demonstration">
            <p className="korean large hangul-letter" lang="ko" aria-label="測驗母音">{vowel.letter}</p>
          </div>
          <div className="choices hangul-choices" role="group" aria-label="答案選項">
            {vowelAssessmentOptions(vowel.id).map((option) => (
              <button className="choice" key={option} onClick={() => update((current) => answerAssessment(current, vowel.id, option))}>
                {option}
              </button>
            ))}
          </div>
        </main>
        <footer className="actions">
          <button className="secondary" onClick={() => update((current) => answerAssessment(current, vowel.id, null))}>
            不確定
          </button>
          <button className="text-button" onClick={() => update(skipAssessment)}>跳過測驗</button>
        </footer>
      </>
    );
  }

  if (assessment.status === 'skipped') {
    return (
      <>
        <main>
          <h1>已跳過母音測驗</h1>
          <p className="lead">韓文課程會從簡短的母音複習開始。您現在也可以直接學習旅遊句子。</p>
        </main>
        <footer className="actions hangul-actions">
          <button className="primary" onClick={onTravel}>開始旅遊句子</button>
          <button className="secondary" onClick={() => goTo('hangul')}>開始韓文課程</button>
        </footer>
      </>
    );
  }

  const correct = assessment.answers.filter((answer) => answer.result === 'correct').map((answer) => answer.itemId);
  const priority = priorityVowelIds(progress);
  const reviewDates = correct
    .map((id) => getHangul(progress).items[id]?.reviewDate)
    .filter((date): date is string => Boolean(date))
    .sort();

  return (
    <>
      <main>
        <section className="card" aria-label="母音測驗結果">
          <h1>母音測驗結果</h1>
          <p>答對 {correct.length} 個，共 {vowelItems.length} 個母音。</p>
          {priority.length > 0 ? (
            <>
              <p>優先學習：{letters(priority)}</p>
              <p className="muted">答錯或不確定的母音會先教學。</p>
            </>
          ) : (
            <p>所有母音都答對了，可以開始學習子音。</p>
          )}
          {correct.length > 0 && (
            <>
              <p>後續複習：{letters(correct)}</p>
              {reviewDates[0] && <p className="muted">複習日期：{reviewDates[0]}</p>}
            </>
          )}
        </section>
        <p className="lead">您現在可以開始旅遊句子，或繼續學習韓文拼讀。</p>
      </main>
      <footer className="actions hangul-actions">
        <button className="primary" onClick={onTravel}>開始旅遊句子</button>
        <button className="secondary" onClick={() => goTo('hangul')}>開始韓文課程</button>
      </footer>
    </>
  );
}

interface HangulProps {
  progress: Progress;
  update: Update;
}

function useBeginHangul({ progress, update }: HangulProps) {
  const speech = useSpeech();
  return (lessonId: string) => {
    let queue: string[];
    if (lessonId === 'priority') queue = priorityVowelIds(progress);
    else if (lessonId === 'quick-vowels') queue = ['hangul-vowel-a', 'hangul-vowel-eo', 'hangul-vowel-o', 'hangul-vowel-eu'];
    else if (lessonId === 'review') queue = dueHangulIds(progress);
    else {
      queue = hangulLessons.find((lesson) => lesson.id === lessonId)?.itemIds ?? [];
      if (lessonId === 'vowels') {
        const priority = priorityVowelIds(progress);
        queue = [...priority, ...queue.filter((id) => !priority.includes(id))];
      }
    }

    let nextProgress = rolloverHangul(progress, lessonId);
    if (!isActive(getHangul(nextProgress).sessions[lessonId])) {
      if (queue.length === 0) return;
      nextProgress = startHangulSession(nextProgress, lessonId, queue);
    }
    update(() => nextProgress);
    speech.stop();
    const session = getHangul(nextProgress).sessions[lessonId];
    if (session.stage === 'demo') speech.speak(getHangulItem(session.queue[session.position]).speech);
    goTo(`hangul/${lessonId}`);
  };
}

export function HangulHome(props: HangulProps) {
  const { progress, update } = props;
  const begin = useBeginHangul(props);
  const hangul = getHangul(progress);
  const priority = priorityVowelIds(progress);
  const due = dueHangulIds(progress);
  const assessment = progress.assessment;
  const pending = !assessment || assessment.status === 'in-progress';

  let recommended: { id: string; label: string; description: string } | null = null;
  if (assessment?.status === 'skipped' && !hangul.completedLessonIds.includes('quick-vowels')) {
    recommended = {
      id: 'quick-vowels',
      label: '開始簡短母音複習',
      description: '先用 4 個母音做簡短複習，再學習其他韓文內容。',
    };
  } else if (priority.length > 0 && !hangul.completedLessonIds.includes('priority')) {
    recommended = {
      id: 'priority',
      label: '開始優先學習的母音',
      description: `優先學習：${letters(priority)}`,
    };
  } else {
    const next = hangulLessons.find((lesson) => {
      if (hangul.completedLessonIds.includes(lesson.id)) return false;
      if (lesson.id === 'vowels' && assessment?.status === 'completed') return false;
      return true;
    });
    if (next) {
      recommended = {
        id: next.id,
        label: `開始建議課程：${next.title}`,
        description: next.description,
      };
    }
  }

  const upcoming = Object.values(hangul.items).map((item) => item.reviewDate).sort()[0];

  return (
    <main>
      <p className="eyebrow">韓文拼讀</p>
      <h1>韓文課程</h1>
      <p className="lead">點選答案，練習辨認韓文字母和拼讀音節。每堂課都可以隨時開始。</p>

      {pending && <AssessmentInvitation progress={progress} update={update} />}

      {recommended && (
        <section className="card recommended-card">
          <p className="eyebrow">建議下一步</p>
          <h2>{hangulTitle(recommended.id)}</h2>
          <p>{recommended.description}</p>
          <button className="primary hangul-wide" onClick={() => begin(recommended!.id)}>
            {isActive(hangul.sessions[recommended.id]) ? `繼續${hangulTitle(recommended.id)}` : recommended.label}
          </button>
        </section>
      )}

      {(due.length > 0 || upcoming || isActive(hangul.sessions.review)) && (
        <section className="card" aria-label="韓文複習">
          <h2>韓文複習</h2>
          {due.length > 0 || isActive(hangul.sessions.review) ? (
            <>
              <p>今天可以複習 {due.length} 個韓文項目。</p>
              <button className="secondary hangul-wide" onClick={() => begin('review')}>
                {isActive(hangul.sessions.review) ? '繼續韓文複習' : '開始韓文複習'}
              </button>
            </>
          ) : (
            <p className="muted">下一次複習：{upcoming}</p>
          )}
        </section>
      )}

      {assessment?.status === 'completed' && (
        <a className="secondary-link" href="#/assessment">查看母音測驗結果</a>
      )}

      <div className="hangul-lessons">
        {hangulLessons.map((lesson) => {
          const session = hangul.sessions[lesson.id];
          const active = isActive(session);
          const completed = hangul.completedLessonIds.includes(lesson.id);
          const count = lesson.itemIds.filter((id) => (hangul.items[id]?.attempts ?? 0) > 0).length;
          return (
            <section className="card" key={lesson.id} aria-label={lesson.title}>
              <h2>{lesson.title}</h2>
              <p>{lesson.description}</p>
              <p className="muted">
                已練習 {count} / {lesson.itemIds.length} 項
                {completed && <span className="success-text"> · 已完成</span>}
              </p>
              <button className="secondary hangul-wide" onClick={() => begin(lesson.id)}>
                {active ? '繼續' : completed ? '再練' : '開始'}{lesson.id === 'vowels' ? ' ' : ''}{lesson.title}
              </button>
            </section>
          );
        })}
      </div>
    </main>
  );
}

export function HangulPractice({
  progress,
  update,
  lessonId,
}: HangulProps & { lessonId: string }) {
  const speech = useSpeech();
  const hangul = getHangul(progress);
  const session = hangul.sessions[lessonId];

  if (!session) return <HangulHome progress={progress} update={update} />;

  if (session.position >= session.queue.length) {
    const needs = session.queue.filter((id) => hangul.items[id]?.needsPractice);
    return (
      <>
        <main>
          <p className="eyebrow">{hangulTitle(lessonId)}</p>
          <h1>韓文課程完成</h1>
          <section className="card">
            <p>本次完成 {session.queue.length} 題，進度已保存。</p>
            {needs.length > 0 ? (
              <p>建議再練習：{letters(needs)}</p>
            ) : (
              <p>本次練習的項目都答對了。</p>
            )}
          </section>
        </main>
        <footer className="actions">
          <button className="primary" onClick={() => goTo('hangul')}>返回韓文課程</button>
        </footer>
      </>
    );
  }

  const item = getHangulItem(session.queue[session.position]);
  const isLast = session.position === session.queue.length - 1;

  function submit(answer: string) {
    update((current) => recordHangulAnswer(current, lessonId, answer));
    speech.speak(item.speech);
  }

  function advance() {
    const next = rolloverHangul(nextHangul(progress, lessonId), lessonId);
    update(() => next);
    speech.stop();
    const current = getHangul(next).sessions[lessonId];
    if (isActive(current) && current.stage === 'demo') {
      speech.speak(getHangulItem(current.queue[current.position]).speech);
    }
    window.scrollTo(0, 0);
  }

  return (
    <>
      <main>
        <div className="progress-row">
          <span>{hangulTitle(lessonId)}</span>
          <span>第 {session.position + 1} / {session.queue.length} 題</span>
        </div>
        <progress max={session.queue.length} value={session.position} aria-label="韓文課程進度" />
        {session.carriedOver && session.position === 0 && (
          <p className="notice">先前完成的作答已保留，今天從剩下的題目繼續。</p>
        )}

        {session.stage === 'demo' && (
          <section aria-label="韓文示範">
            <p className="eyebrow">先看示範</p>
            <h1>{item.goal}</h1>
            <HangulCard item={item} showRomanization />
            <p>{item.explanation}</p>
            <SpeechControls text={item.speech} />
          </section>
        )}

        {session.stage === 'question' && (
          <section>
            <p className="eyebrow">{session.retry ? '再練一次' : '點選練習'}</p>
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
                <button className="secondary" onClick={() => update((current) => updateHangulSession(current, lessonId, { usedHint: true }))}>
                  查看提示
                </button>
              )}
            </div>
          </section>
        )}

        {session.stage === 'feedback' && (
          <section
            className={`feedback ${session.selected === item.answer ? 'correct' : 'incorrect'}`}
            aria-label="作答回饋"
            aria-live="polite"
          >
            <h1>{session.selected === item.answer ? '答對了' : '再看一次正確答案'}</h1>
            <p>
              {session.selected !== item.answer && (
                <>您選擇了「{session.selected}」。{item.options.find((option) => option.label === session.selected)?.explanation} </>
              )}
              正確答案是「{item.answer}」。
            </p>
            <HangulCard key={`${session.id}-${session.position}-${hangul.attempts.length}`} item={item} showRomanization={false} />
            <p>{item.explanation}</p>
            <SpeechControls text={item.speech} />
            {session.usedHint && <p className="notice">這次作答使用了提示，這個項目需要再練習。</p>}
            {session.retry && <p className="muted">這次重練用於加強記憶。</p>}
          </section>
        )}
      </main>
      <footer className="actions">
        {session.stage === 'demo' && (
          <button className="primary" onClick={() => {
            speech.stop();
            update((current) => finishHangulDemo(current, lessonId));
          }}>
            開始作答
          </button>
        )}
        {session.stage === 'feedback' && (
          <>
            <button className="secondary" onClick={() => {
              speech.stop();
              update((current) => updateHangulSession(current, lessonId, {
                stage: 'question',
                usedHint: false,
                retry: true,
                selected: null,
              }));
            }}>
              再練一次
            </button>
            <button className="primary" onClick={advance}>{isLast ? '完成課程' : '下一題'}</button>
          </>
        )}
      </footer>
    </>
  );
}

function HangulCard({ item, showRomanization }: { item: HangulItem; showRomanization: boolean }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="card demonstration">
      <p className={`korean large ${item.korean.length > 3 ? 'hangul-phrase' : 'hangul-letter'}`} lang="ko">{item.korean}</p>
      {(showRomanization || revealed) && <p className="romanization">{item.romanization}</p>}
      <p className="translation">{item.meaning}</p>
      {!showRomanization && !revealed && (
        <button className="text-button" onClick={() => setRevealed(true)}>查看羅馬拼音</button>
      )}
    </div>
  );
}
