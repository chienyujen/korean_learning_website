import { useState } from 'react';
import { course, type Sentence } from './content';
import { FAVORITES_LESSON_ID, toggleFavorite, type Progress } from './progress';
import { reviewExercise, sentenceReviews } from './review';
import { type UpdateProgress } from './practice-ui';



export function FavoriteButton({ sentence, progress, update }: { sentence: Sentence; progress: Progress; update: UpdateProgress }) {
  const saved = (progress.favorites ?? []).includes(sentence.id);
  const label = saved ? '取消收藏' : '加入收藏';
  return (
    <button
      className="secondary favorite-toggle"
      aria-label={`${label}：${sentence.chinese.replace(/[。？?]$/, '')}`}
      onClick={() => update((current) => toggleFavorite(current, sentence.id))}
    >
      <span aria-hidden="true">{saved ? '★ ' : '☆ '}</span>{label}
    </button>
  );
}

function FavoriteCard({ sentence, progress, update, reviewDate }: { sentence: Sentence; progress: Progress; update: UpdateProgress; reviewDate?: string }) {
  const [showRomanization, setShowRomanization] = useState(false);
  return (
    <li className="card favorite-card">
      <p className="korean" lang="ko">{sentence.korean}</p>
      {showRomanization && <p className="romanization">{sentence.romanization}</p>}
      <p>{sentence.chinese}</p>
      {reviewDate && <p className="muted small">複習日期：{reviewDate}</p>}
      <div className="favorite-controls">
        <FavoriteButton sentence={sentence} progress={progress} update={update} />
        {!showRomanization && (
          <button className="text-button" onClick={() => setShowRomanization(true)}>查看羅馬拼音</button>
        )}
      </div>
    </li>
  );
}

export function favoriteSentences(progress: Progress): Sentence[] {
  return [...new Set(progress.favorites ?? [])]
    .map((id) => course.sentences.find((sentence) => sentence.id === id))
    .filter((sentence): sentence is Sentence => Boolean(sentence && reviewExercise(sentence.id)));
}

export function FavoritesView({ progress, update, onStart }: { progress: Progress; update: UpdateProgress; onStart: () => void }) {
  const favorites = favoriteSentences(progress);
  const reviews = sentenceReviews(progress);
  const session = progress.activeSessions[FAVORITES_LESSON_ID];
  const active = Boolean(session && session.position < session.queue.length);
  const available = course.sentences.filter((sentence) =>
    reviewExercise(sentence.id) && !favorites.some((item) => item.id === sentence.id),
  );
  return (
    <>
    <section aria-label="收藏句">
      <h2>收藏句</h2>
      {favorites.length === 0 ? (
        <section className="card">
          <p>目前沒有收藏句。您可以在課程示範、完整對話或練習回饋中收藏想加強的句子。</p>
        </section>
      ) : (
        <>
          <p className="lead">共 {favorites.length} 句</p>
          <ul className="favorite-list" aria-label="收藏句列表">
            {favorites.map((sentence) => (
              <FavoriteCard key={sentence.id} sentence={sentence} progress={progress} update={update} reviewDate={reviews[sentence.id]?.reviewDate} />
            ))}
          </ul>
        </>
      )}
      {available.length > 0 && (
        <details className="favorite-picker">
          <summary>從課程句子中選擇</summary>
          <ul className="favorite-list" aria-label="可收藏的課程句子">
            {available.map((sentence) => (
              <FavoriteCard key={sentence.id} sentence={sentence} progress={progress} update={update} />
            ))}
          </ul>
        </details>
      )}
    {favorites.length > 0 && (
      <div className="favorite-start">
        <button className="primary" onClick={onStart}>
          {active ? '繼續收藏句練習' : '開始收藏句練習'}
        </button>
      </div>
    )}
    </section>
    </>
  );
}
