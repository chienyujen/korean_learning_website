import type { Sentence } from './content';

export function checkWordOrder(sentence: Sentence, selected: number[]): { answer: string; correct: boolean } {
  const answer = selected.map((index) => sentence.words[index].korean).join(' ');
  const expected = sentence.words.map((word) => word.korean).join(' ');
  return { answer, correct: answer === expected };
}

export function WordOrdering({
  sentence,
  selected,
  onSelect,
  showRomanization,
}: {
  sentence: Sentence;
  selected: number[];
  onSelect: (selected: number[]) => void;
  showRomanization: boolean;
}) {
  return (
    <>
      <div className="word-area selected-words" role="group" aria-label="已選詞語">
        {selected.length === 0 && <p className="muted">點選下方詞語來組句</p>}
        {selected.map((index) => (
          <button
            className="word"
            key={index}
            onClick={() => onSelect(selected.filter((item) => item !== index))}
          >
            <span lang="ko">{sentence.words[index].korean}</span>
            {showRomanization && <span className="romanization">{sentence.words[index].romanization}</span>}
          </button>
        ))}
      </div>
      <div className="word-area" role="group" aria-label="可選詞語">
        {sentence.words.map((_, index) => index).reverse()
          .filter((index) => !selected.includes(index))
          .map((index) => (
            <button className="word" key={index} onClick={() => onSelect([...selected, index])}>
              <span lang="ko">{sentence.words[index].korean}</span>
              {showRomanization && <span className="romanization">{sentence.words[index].romanization}</span>}
            </button>
          ))}
      </div>
      <p className="muted small">點選已選詞語可以移除。</p>
    </>
  );
}
