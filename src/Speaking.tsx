import type { Exercise, Sentence } from './content';
import type { Session, SpeakingHint } from './progress';
import { SpeechControls } from './speech';
import { RevealedRomanization } from './Romanization';

export function SpeakingQuestion({
  exercise,
  sentence,
  session,
  onHint,
}: {
  exercise: Exercise;
  sentence: Sentence;
  session: Session;
  onHint: (hint: SpeakingHint) => void;
}) {
  const hints = session.speakingHints ?? [];
  return (
    <section>
      <p className="eyebrow">{session.retry ? '口說回想 · 再練一次' : '口說回想'}</p>
      <h1>{exercise.goal}</h1>
      <p className="lead">{exercise.prompt}</p>
      {session.answerRevealed ? (
        <>
          <div className="card demonstration">
            <p className="eyebrow">正確答案</p>
            <p className="korean large" lang="ko">{sentence.korean}</p>
            <RevealedRomanization text={sentence.romanization} initiallyVisible={hints.includes('romanization')} />
            <p className="translation">{sentence.chinese}</p>
          </div>
          <SpeechControls source={session.simulation ? sentence.korean : sentence} />
          <p className="muted">對照答案與標準朗讀，評估您剛才的口說表現。</p>
          {session.usedHint && <p className="notice needs-practice">已使用提示，這次作答會記錄為需要再練習。</p>}
        </>
      ) : (
        <>
          <div className="card speaking-prompt">
            <p>請先用韓語說出這句話，說完後再顯示答案。</p>
          </div>
          <div className="hint-area">
            {hints.includes('romanization') && (
              <p className="romanization" lang="ko-Latn">{sentence.romanization}</p>
            )}
            {hints.includes('start') && (
              <p>
                開頭提示：<span className="speaking-hint" lang="ko">{sentence.words[0].korean}</span>
              </p>
            )}
            {session.usedHint && <p className="muted">已使用提示，這次作答會記錄為需要再練習。</p>}
            <div className="speaking-hints">
              {!hints.includes('romanization') && (
                <button className="secondary" onClick={() => onHint('romanization')}>查看羅馬拼音</button>
              )}
              {!hints.includes('start') && (
                <button className="secondary" onClick={() => onHint('start')}>查看開頭提示</button>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
