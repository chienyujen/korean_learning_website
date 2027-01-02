import { useState } from 'react';
import { getSentence, type Exercise, type Sentence } from './content';
import type { Session, SpeechSpeed } from './progress';
import { useSpeech } from './speech';

export function ListeningQuestion({
  exercise,
  sentence,
  session,
  speed,
  onAnswer,
  onHint,
  onFallback,
}: {
  exercise: Exercise;
  sentence: Sentence;
  session: Session;
  speed: SpeechSpeed;
  onAnswer: (answer: string, correct: boolean, speed: SpeechSpeed) => void;
  onHint: () => void;
  onFallback: () => void;
}) {
  const speech = useSpeech();
  const [played, setPlayed] = useState(false);
  const [playedSpeed, setPlayedSpeed] = useState<SpeechSpeed>(speed);
  const available = speech.canSpeak(sentence, played ? playedSpeed : speed);
  const otherAvailable = speech.canSpeak(sentence, playedSpeed === 'slow' ? 'normal' : 'slow');

  function play(requested: SpeechSpeed = played ? playedSpeed : speed) {
    if (speech.speak(sentence, requested, false, undefined, () => setPlayed(false))) {
      setPlayedSpeed(requested);
      setPlayed(true);
    }
  }

  return (
    <section>
      <p className="eyebrow">{session.retry ? '聽力練習 · 再練一次' : '聽力練習'}</p>
      <h1>{exercise.goal}</h1>
      <p className="lead">{exercise.prompt}</p>
      <div className="card speaking-prompt">
        <p className="muted">本次語速：{speed === 'slow' ? '慢速' : '正常'}</p>
        <div className="listening-controls">
          <button className="primary" disabled={!available} onClick={() => play(played ? playedSpeed : speed)}>
            {played ? '重播聽力' : '播放聽力'}
          </button>
          {played && (
            <button
              className="secondary"
              disabled={!otherAvailable}
              onClick={() => play(playedSpeed === 'slow' ? 'normal' : 'slow')}
            >
              {playedSpeed === 'slow' ? '正常速度重播' : '慢速重播'}
            </button>
          )}
        </div>
        {!available && (
          <p className="notice">
            目前無法使用韓語語音。請在 iPhone 的「設定」中檢查輔助使用的語音內容，確認已下載韓語語音，並重新開啟網站。您仍可繼續閱讀與練習。
          </p>
        )}
        {speech.error && <p className="notice" role="status">{speech.error}</p>}
        {(!available || speech.error) && (
          <div className="listening-controls fallback-action">
            <button className="secondary" onClick={onFallback}>改做不需語音的練習</button>
          </div>
        )}
      </div>
      <div className="choices">
        {exercise.optionIds?.map((id) => {
          const option = getSentence(id);
          const meaning = exercise.listeningKind !== 'response';
          return (
            <button
              className="choice"
              key={id}
              disabled={!played}
              onClick={() => onAnswer(
                meaning ? option.chinese : option.korean,
                id === (exercise.correctOptionId ?? exercise.sentenceId),
                playedSpeed,
              )}
            >
              {meaning ? option.chinese : (
                <>
                  <span className="korean" lang="ko">{option.korean}</span>
                  <span className="translation">{option.chinese}</span>
                </>
              )}
            </button>
          );
        })}
      </div>
      <div className="hint-area">
        {session.usedHint ? (
          <>
            <p className="romanization">{sentence.romanization}</p>
            <p className="muted">已使用提示，這次作答會記錄為需要再練習。</p>
          </>
        ) : (
          <button className="secondary" onClick={onHint}>查看羅馬拼音</button>
        )}
      </div>
    </section>
  );
}
