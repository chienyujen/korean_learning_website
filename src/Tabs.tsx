import { useEffect, useRef, type ReactNode } from 'react';
import { course, type Lesson } from './content';
import { DeferredPractice } from './CoursePages';
import { getHangul } from './hangul-progress';
import { getLesson, REVIEW_LESSON_ID, type Progress, type SpeechSpeed } from './progress';
import { dueReviews, sentenceReviews } from './review';
import { ReviewHome } from './ReviewPanel';
import { tabRoutes, type Tab } from './routes';

const tabs: { id: Tab; label: string; icon: string }[] = [
  { id: 'learn', label: '學習', icon: 'M4 5.5C7 4.5 10 5 12 7c2-2 5-2.5 8-1.5V19c-3-1-6-.5-8 1.5C10 18.5 7 18 4 19zM12 7v13.5' },
  { id: 'review', label: '複習', icon: 'M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5' },
  { id: 'hangul', label: '韓文', icon: 'M4 6h8M8 3.5V6M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM17 3.5v17M17 12h4' },
  { id: 'me', label: '我的', icon: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6' },
];

export function BottomTabs({ active }: { active: Tab }) {
  return (
    <nav className="bottom-tabs" aria-label="主要分頁">
      <div className="bottom-tabs-inner">
        {tabs.map(({ id, label, icon }) => (
          <a key={id} className="bottom-tab" href={tabRoutes[id]} aria-current={id === active ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor"
              strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d={icon} />
            </svg>
            {label}
          </a>
        ))}
      </div>
    </nav>
  );
}

export function ReviewTab({ progress, onBegin, showFavorites, children }: {
  progress: Progress;
  onBegin: (lesson: Lesson) => void;
  showFavorites: boolean;
  children: ReactNode;
}) {
  const favorites = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showFavorites) return;
    // Wait for the route change to reset scrolling first.
    const frame = requestAnimationFrame(() => favorites.current?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [showFavorites]);
  const reviews = sentenceReviews(progress);
  const weak = course.sentences.filter((sentence) => sentence.core && reviews[sentence.id]?.needsPractice);
  const empty = Object.keys(reviews).length === 0 && Object.keys(getHangul(progress).items).length === 0 &&
    dueReviews(progress).length === 0;
  return (
    <main>
      <h1>複習</h1>
      {empty ? (
        <section className="card">
          <h2>還沒有可以複習的內容</h2>
          <p>開始練習後，到期複習、句子進度和待加強句子會出現在這裡。</p>
          <a className="secondary-link" href="#/">前往學習</a>
        </section>
      ) : (
        <>
          <ReviewHome progress={progress} onStart={() => onBegin(getLesson(REVIEW_LESSON_ID)!)} />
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
      )}
      <DeferredPractice progress={progress} onBegin={onBegin} />
      <div ref={favorites} className="tab-anchor">{children}</div>
    </main>
  );
}

const speeds: { id: SpeechSpeed; label: string }[] = [
  { id: 'slow', label: '慢速' },
  { id: 'normal', label: '正常' },
];

export function MeTab({ settings, onToggleSilent, onSpeed, children }: {
  settings: Progress['settings'];
  onToggleSilent: () => void;
  onSpeed: (speed: SpeechSpeed) => void;
  children: ReactNode;
}) {
  const silent = Boolean(settings.silentMode);
  return (
    <main>
      <h1>我的</h1>
      <section className="card settings-card" aria-label="練習設定">
        <h2>練習設定</h2>
        <button className="secondary silent-toggle full-width" aria-label="靜音模式" aria-pressed={silent} onClick={onToggleSilent}>
          靜音模式：{silent ? '開啟' : '關閉'}
        </button>
        <p className="muted small">開啟後不播放語音，口說與聽力練習會延後。</p>
        <div role="group" aria-labelledby="default-speed">
          <h3 id="default-speed">預設語速</h3>
          <div className="hangul-buttons">
            {speeds.map(({ id, label }) => (
              <button key={id} className="secondary" aria-pressed={settings.speechSpeed === id} onClick={() => onSpeed(id)}>
                {settings.speechSpeed === id && <span aria-hidden="true">✓ </span>}{label}
              </button>
            ))}
          </div>
        </div>
      </section>
      {children}
    </main>
  );
}
