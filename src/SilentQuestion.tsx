import { course, getSentence, type Exercise, type Sentence } from './content';
import { silentExerciseType, type Session } from './progress';
import { WordOrdering } from './WordOrdering';

export function SilentQuestion({
  exercise,
  sentence,
  session,
  selected,
  onSelect: setSelected,
  onAnswer,
  onHint,
}: {
  exercise: Exercise;
  sentence: Sentence;
  session: Session;
  selected: number[];
  onSelect: (selected: number[]) => void;
  onAnswer: (answer: string, correct: boolean) => void;
  onHint: () => void;
}) {
  const type = silentExerciseType(exercise);
  const otherSentences = course.sentences.filter((item, index, all) =>
    item.id !== sentence.id && item.speaker === sentence.speaker &&
    item.chinese !== sentence.chinese &&
    all.findIndex((other) => other.speaker === item.speaker && other.chinese === item.chinese) === index,
  );
  const options = [
    ...otherSentences.slice(0, 2).map((item) => item.id),
    sentence.id,
  ];
  const rotation = sentence.id.length % options.length;
  const orderedOptions = [...options.slice(rotation), ...options.slice(0, rotation)];

  return (
    <section>
      <p className="eyebrow">靜音模式 · {type === 'choice' ? '閱讀選擇' : '詞語排序'}</p>
      <h1>{type === 'choice' ? '閱讀韓語並選出意思' : `排列「${sentence.chinese.replace(/。$/, '')}」`}</h1>
      <p className="notice">
        原本的{exercise.type === 'speaking' ? '口說回想' : '聽力練習'}會延後，恢復聲音後可以補做。
      </p>
      {type === 'choice' ? (
        <>
          <div className="card demonstration">
            <p className="korean large" lang="ko">{sentence.korean}</p>
            {session.usedHint && <p className="romanization">{sentence.romanization}</p>}
          </div>
          <p className="lead">閱讀上面的韓語，選出這句話的意思。</p>
          <div className="choices">
            {orderedOptions.map((id) => {
              const option = getSentence(id);
              return (
                <button
                  className="choice"
                  key={id}
                  onClick={() => onAnswer(option.chinese, option.id === sentence.id)}
                >
                  {option.chinese}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div className="ordering">
          <p className="lead">點選詞語，組成「{sentence.chinese.replace(/。$/, '')}」。</p>
          <WordOrdering sentence={sentence} selected={selected} onSelect={setSelected} showRomanization={session.usedHint} />
        </div>
      )}
      <div className="hint-area">
        {session.usedHint ? (
          <p className="muted">已使用提示，這次作答會記錄為需要再練習。</p>
        ) : (
          <button className="secondary" onClick={onHint}>查看羅馬拼音</button>
        )}
      </div>
    </section>
  );
}
