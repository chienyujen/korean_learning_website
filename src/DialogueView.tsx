import { useState } from 'react';
import { course, getSentence, type Lesson, type Sentence } from './content';
import { FavoriteButton } from './Favorites';
import type { UpdateProgress } from './practice-ui';
import type { Progress } from './progress';
import { SpeechControls } from './speech';

interface DialogueProps {
  progress: Progress;
  update: UpdateProgress;
}

/** Reads a completed lesson's dialogue without touching any lesson session. */
export function DialogueView({ lesson, progress, update, onHome }: DialogueProps & { lesson: Lesson; onHome: () => void }) {
  return (
    <>
      <main>
        <p className="eyebrow">{lesson.title}</p>
        <h1>查看對話</h1>
        <LessonDialogues lesson={lesson} progress={progress} update={update} />
      </main>
      <footer className="actions">
        <button className="primary" onClick={onHome}>回到首頁</button>
      </footer>
    </>
  );
}

export function LessonDialogues({ lesson, progress, update }: DialogueProps & { lesson: Lesson }) {
  return lesson.dialogueIds.map((id) => {
    const dialogue = course.dialogues.find((item) => item.id === id);
    if (!dialogue) return null;
    return (
      <section className="dialogue" aria-label={dialogue.title} key={id}>
        <h2>{dialogue.title}</h2>
        <p className="muted">{dialogue.context}</p>
        <SpeechControls source={dialogue.sentenceIds.map((sentenceId) => getSentence(sentenceId))} />
        {dialogue.sentenceIds.map((sentenceId) => (
          <DialogueLine key={sentenceId} sentence={getSentence(sentenceId)} progress={progress} update={update} />
        ))}
      </section>
    );
  });
}

function DialogueLine({ sentence, progress, update }: DialogueProps & { sentence: Sentence }) {
  const [showRomanization, setShowRomanization] = useState(false);
  return (
    <article className={`dialogue-line ${sentence.speaker}`}>
      <p className="speaker">{sentence.speakerRole}</p>
      <p className="korean" lang="ko">{sentence.korean}</p>
      {showRomanization && <p className="romanization">{sentence.romanization}</p>}
      <p>{sentence.chinese}</p>
      {!showRomanization && (
        <button className="text-button" onClick={() => setShowRomanization(true)}>查看羅馬拼音</button>
      )}
      <SpeechControls source={sentence} compact />
      <div className="favorite-action">
        <FavoriteButton sentence={sentence} progress={progress} update={update} />
      </div>
    </article>
  );
}
