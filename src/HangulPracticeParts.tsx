import type { ReactNode } from 'react';
import type { HangulItem } from './hangul-content';
import { SpeechControls } from './speech';

export function hangulSize(text: string): string {
  return `korean large ${text.length > 3 ? 'hangul-phrase' : 'hangul-letter'}`;
}

export function HangulDemo({ item }: { item: HangulItem }) {
  return (
    <section aria-label="韓文示範">
      <p className="eyebrow">先看示範</p>
      <h1>{item.goal}</h1>
      <div className="card demonstration">
        <p className={hangulSize(item.korean)} lang="ko">{item.korean}</p>
        <p className="romanization">{item.romanization}</p>
        <p className="translation">{item.meaning}</p>
      </div>
      <p>{item.explanation}</p>
      <SpeechControls source={item} />
    </section>
  );
}

export function HangulQuestion({
  item,
  label,
  usedHint,
  onSubmit,
  onHint,
}: {
  item: HangulItem;
  label: string;
  usedHint: boolean;
  onSubmit: (answer: string) => void;
  onHint: () => void;
}) {
  return (
    <section>
      <p className="eyebrow">{label}</p>
      <h1>{item.goal}</h1>
      <p className="lead">{item.prompt}</p>
      {item.question && (
        <div className="card demonstration">
          <p className={hangulSize(item.question)} lang="ko" aria-label="題目韓文">{item.question}</p>
        </div>
      )}
      <div className="choices hangul-choices" role="group" aria-label="答案選項">
        {item.options.map((option) => (
          <button className="choice" key={option.label} onClick={() => onSubmit(option.label)}>
            {option.korean ? <span className="korean" lang="ko">{option.label}</span> : option.label}
          </button>
        ))}
      </div>
      <div className="hint-area">
        {usedHint ? (
          <p className="notice needs-practice">提示：{item.hint} 這次作答會記錄為需要再練習。</p>
        ) : (
          <button className="secondary" onClick={onHint}>查看提示</button>
        )}
      </div>
    </section>
  );
}

export function HangulFeedback({
  item,
  answer,
  children,
}: {
  item: HangulItem;
  answer: string | null | undefined;
  children: ReactNode;
}) {
  const correct = answer === item.answer;
  return (
    <section className={`feedback ${correct ? 'correct' : 'incorrect'}`} aria-label="作答回饋" aria-live="polite">
      <h1>{correct ? '答對了' : '再看一次正確答案'}</h1>
      <p>
        {!correct && <>您選擇了「{answer}」。{item.options.find((option) => option.label === answer)?.explanation} </>}
        正確答案是「{item.answer}」。
      </p>
      {children}
    </section>
  );
}
