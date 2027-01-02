import { PracticeLayout } from './PracticeLayout';
import { course, getSentence } from './content';
import { currentExercise, EXTRA_LESSON_ID, isDailyLesson, isSilentSubstitute, listeningSpeed, nextExercise, recordAnswer, rolloverSession, simulationDialogueId, simulationUnlocked, silentExerciseType, startSimulation, updateSession, type Attempt, type Progress, type Session, type SpeakingRating, type SpeechSpeed } from './progress';
import { getSimulationTurn, simulationLessonId, simulationScripts, type SimulationTurn } from './simulation-content';
import { navigateKeepingSpeech } from './routes';
import { SpeechControls, useSpeech } from './speech';
import { Recorder } from './Recorder';
import { SpeakingQuestion } from './Speaking';
import { RevealedRomanization } from './Romanization';
import { SilentQuestion } from './SilentQuestion';
import { useEffect, useState } from 'react';
import { sentenceReviews, timerEnabled } from './review';
import { ResponseTimer, useSessionTimer } from './ResponseTimer';
import { simulationDialogueFromLesson } from './practice-ids';
import { type UpdateProgress } from './practice-ui';
import { ratingLabels } from './practice-ui';
import { checkWordOrder } from './WordOrdering';
import { type PracticeProps } from './practice-ui';



/** Starts or resumes a simulation, playing its first turn inside the tap. */
export function useBeginSimulation({ progress, update }: { progress: Progress; update: UpdateProgress }) {
  const speech = useSpeech();
  return (dialogueId: string) => {
    if (!simulationUnlocked(progress, dialogueId)) return;
    const id = simulationLessonId(dialogueId);
    speech.stop();
    let latest = progress;
    update((current) => {
      latest = startSimulation(current, dialogueId);
      return latest;
    });
    playTurn(latest, id, speech, update);
    navigateKeepingSpeech(id);
  };
}

export function SimulationEntry({
  progress,
  update,
  dialogueIds,
}: {
  progress: Progress;
  update: UpdateProgress;
  dialogueIds: string[];
}) {
  const begin = useBeginSimulation({ progress, update });
  const dialogues = course.dialogues.filter((item) => dialogueIds.includes(item.id));
  if (dialogues.length === 0) return null;
  return (
    <section className="card" aria-label="對話模擬">
      <h2>對話模擬</h2>
      {dialogues.map((dialogue) => {
        const id = simulationLessonId(dialogue.id);
        const unlocked = simulationUnlocked(progress, dialogue.id);
        const session = progress.activeSessions[id];
        const active = Boolean(session && session.position < session.queue.length);
        return (
          <div className="simulation-entry" key={dialogue.id}>
            <h3>{dialogue.title}</h3>
            <p className="muted">
              {unlocked ? '扮演自己，聆聽對方的韓語並連續回應。' : '完成這段對話的初次學習後，即可解鎖對話模擬。'}
            </p>
            <button
              className="secondary full-width"
              aria-label={`${active ? '繼續對話模擬' : session ? '再做一次對話模擬' : '開始對話模擬'}：${dialogue.title}`}
              disabled={!unlocked}
              onClick={() => begin(dialogue.id)}
            >
              {active ? '繼續對話模擬' : session ? '再做一次對話模擬' : '開始對話模擬'}
            </button>
          </div>
        );
      })}
    </section>
  );
}

type Speech = ReturnType<typeof useSpeech>;


export function playTurn(
  progress: Progress,
  lessonId: string,
  speech: Speech,
  update: UpdateProgress,
  requestedSpeed?: SpeechSpeed,
  force = false,
) {
  const session = progress.activeSessions[lessonId];
  const turn = getSimulationTurn(session?.queue[session.position]);
  if (!session?.simulation || !turn || turn.partnerIds.length === 0 || speech.silent) return;
  if (!force && session.simulation.partnerFinished) return;
  const sessionId = session.id;
  const position = session.position;

  function change(values: { partnerPlayed?: boolean; partnerFinished?: boolean }) {
    update((current) => {
      const active = current.activeSessions[lessonId];
      if (!active?.simulation || active.id !== sessionId || active.position !== position) return current;
      return updateSession(current, lessonId, {
        simulation: { ...active.simulation, ...values },
      });
    });
  }

  const speed = requestedSpeed ?? listeningSpeed(progress, turn.partnerIds[0]);
  const started = speech.speak(turn.partnerIds.map(getSentence), speed, false, () => {
    change({ partnerFinished: true });
  }, () => {
    change({ partnerPlayed: false, partnerFinished: false });
  });
  if (started) change({ partnerPlayed: true });
}

function simulationOpen(progress: Progress, session: Session): boolean {
  const dialogueId = simulationDialogueId(session);
  return course.dialogues.some((item) => item.id === dialogueId) && simulationUnlocked(progress, dialogueId);
}

/** Whether DialogueSimulation renders this session inside PracticeLayout. */
export function simulationUsesPracticeLayout(progress: Progress, session: Session): boolean {
  return simulationOpen(progress, session) && Boolean(getSimulationTurn(session.queue[session.position]));
}

export function DialogueSimulation({
  progress,
  session,
  update,
  onHome,
}: PracticeProps & {
  onHome: () => void;
}) {
  if (!simulationOpen(progress, session)) {
    return (
      <>
        <main>
          <h1>對話模擬尚未解鎖</h1>
          <p>完成這段對話的初次學習後，即可解鎖對話模擬。</p>
        </main>
        <footer className="actions"><button className="primary" onClick={onHome}>回到首頁</button></footer>
      </>
    );
  }
  const turn = getSimulationTurn(session.queue[session.position]);
  if (!turn) {
    return <SimulationSummary progress={progress} session={session} update={update} onHome={onHome} />;
  }
  return <SimulationTurnView progress={progress} session={session} turn={turn} update={update} />;
}

function SimulationTurnView({
  progress,
  session,
  turn,
  update,
}: PracticeProps & {
  turn: SimulationTurn;
}) {
  const speech = useSpeech();
  const lessonId = session.lessonId;
  const simulation = session.simulation!;
  const script = simulationScripts(simulationDialogueId(session))
    .find((item) => item.id === simulation.scriptId);
  const dialogue = course.dialogues.find((item) => item.id === script?.dialogueId);
  const exercise = currentExercise(session)!;
  const learner = turn.learnerId ? getSentence(turn.learnerId) : undefined;
  const partners = turn.partnerIds.map(getSentence);
  const partnerSpeed = partners.length > 0 ? listeningSpeed(progress, turn.partnerIds[0]) : 'slow';
  const available = partners.length > 0 && speech.canSpeak(partners, partnerSpeed);
  // Once the answer is shown, the learner's own replay becomes the prominent control.
  const revealed = session.stage === 'feedback' || Boolean(session.answerRevealed);
  const replaySpeeds: SpeechSpeed[] = partnerSpeed === 'normal' && !revealed ? ['normal', 'slow'] : ['slow', 'normal'];
  const silent = isSilentSubstitute(progress, session);
  const attempt = progress.attempts.find((item) => item.id === session.lastAttemptId);
  const learnerTurns = script?.turns.filter((item) => item.learnerId) ?? [];
  const turnIndex = learnerTurns.findIndex((item) => item.id === turn.id);
  const needsAudio = partners.length > 0 && !silent && !simulation.partnerPlayed;
  const isLast = session.position >= session.queue.length - 1;
  const timed = Boolean(learner) && !silent && timerEnabled(progress, exercise) &&
    session.stage === 'question' && (!session.answerRevealed || Boolean(session.timing));
  const [retryCount, setRetryCount] = useState(0);
  const timer = useSessionTimer({
    session,
    update,
    enabled: timed,
    active: timed && !session.answerRevealed,
    requiresAudio: partners.length > 0,
    // Earlier versions could save a finished flag after a failed replay.
    audioReady: Boolean(simulation.partnerFinished && simulation.partnerPlayed),
    initial: session.timing,
    resetKey: retryCount,
  });

  const [selected, setSelected] = useState<number[]>([]);

  useEffect(() => {
    if (learner && silent && session.stage === 'question' && !session.silentExposed) {
      update((current) => updateSession(current, lessonId, { silentExposed: true }));
    }
    // The update callback writes through the latest progress reference.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [silent, session.stage, session.silentExposed, lessonId]);

  function submitSilent(answer: string, correct: boolean) {
    update((current) => recordAnswer(rolloverSession(current, lessonId, true), lessonId, answer, correct));
  }

  function play(speed?: SpeechSpeed) {
    playTurn(progress, lessonId, speech, update, speed, true);
  }

  function hint(value: 'romanization' | 'start') {
    update((current) => updateSession(current, lessonId, {
      usedHint: true,
      speakingHints: [...new Set([...(current.activeSessions[lessonId].speakingHints ?? []), value])],
    }));
  }

  function revealAnswer() {
    if (!learner || needsAudio) return;
    const timing = timed ? timer.stop() : undefined;
    update((current) => {
      const base = rolloverSession(current, lessonId, true);
      return updateSession(base, lessonId, { answerRevealed: true, ...(timing ? { timing } : {}) });
    });
    speech.speak(learner);
  }

  function rate(rating: SpeakingRating) {
    update((current) => recordAnswer(
      rolloverSession(current, lessonId, true),
      lessonId,
      ratingLabels[rating],
      rating === 'fluent',
      rating,
    ));
  }

  function advance() {
    speech.stop();
    let latest = progress;
    update((current) => {
      latest = rolloverSession(nextExercise(current, lessonId), lessonId);
      return latest;
    });
    playTurn(latest, lessonId, speech, update);
    window.scrollTo(0, 0);
  }

  return (
    <PracticeLayout
      title={`對話模擬 · ${dialogue?.title}`}
      categoryDetail={dialogue?.title}
      completed={session.position}
      total={session.queue.length}
      progressLabel="對話模擬進度"
      progressText={session.retry ? '再練一次' : learner ? `第 ${turnIndex + 1} / ${learnerTurns.length} 回合` : '對話結尾'}
      actions={<>
        {!learner && (
          <button className="primary" disabled={needsAudio} onClick={advance}>
            {isLast ? '完成對話模擬' : '繼續重練'}
          </button>
        )}
        {learner && session.stage === 'question' && silent && silentExerciseType(exercise) === 'ordering' && (
          <button
            className="primary"
            disabled={selected.length !== learner.words.length}
            onClick={() => {
              const { answer, correct } = checkWordOrder(learner, selected);
              submitSilent(answer, correct);
            }}
          >
            確認答案
          </button>
        )}
        {learner && session.stage === 'question' && !silent && (
          session.answerRevealed ? (
            <div className="rating-actions" role="group" aria-label="口說自評">
              {(Object.keys(ratingLabels) as SpeakingRating[]).map((rating) => (
                <button className="secondary" key={rating} onClick={() => rate(rating)}>
                  {ratingLabels[rating]}
                </button>
              ))}
            </div>
          ) : (
            <button className="primary" disabled={needsAudio} onClick={revealAnswer}>顯示答案</button>
          )
        )}
        {learner && session.stage === 'feedback' && (
          <>
            <button className="secondary" onClick={() => {
              speech.stop();
              setSelected([]);
              setRetryCount((value) => value + 1);
              update((current) => updateSession(current, lessonId, {
                stage: 'question',
                usedHint: false,
                retry: true,
                answerRevealed: false,
                speakingHints: [],
                timing: undefined,
              }));
            }}>再練一次</button>
            <button className="primary" onClick={advance}>{isLast ? '完成對話模擬' : '下一回合'}</button>
          </>
        )}
      </>}
    >
        {script?.variation && <p className="eyebrow">變化對話 · 留意對方這次的回應</p>}
        {session.carriedOver && session.position === 0 && (
          <p className="notice">先前完成的作答已保留，今天從剩下的回合繼續。</p>
        )}

        {timed && (
          <ResponseTimer
            elapsedMs={session.answerRevealed && session.timing ? session.timing.elapsedMs : timer.elapsedMs}
            stopped={Boolean(session.answerRevealed)}
            waitingForAudio={timer.waitingForAudio}
          />
        )}

        {partners.length > 0 && (
          <section className="card speaking-prompt simulation-partner" aria-label="對方的回應">
            <p className="speaker">{[...new Set(partners.map((partner) => partner.speakerRole))].join('、')}</p>
            {(silent || simulation.partnerHint || session.stage === 'feedback' || session.answerRevealed) &&
              partners.map((partner) => (
                <div key={partner.id}>
                  <p className="korean" lang="ko">{partner.korean}</p>
                  {(simulation.partnerHint || session.stage === 'feedback' || session.answerRevealed) &&
                    <p>{partner.chinese}</p>}
                </div>
              ))}
            {!speech.silent && (
              <div className="listening-controls">
                {!simulation.partnerPlayed ? (
                  <button className="primary" disabled={!available} onClick={() => play()}>
                    播放對方的韓語
                  </button>
                ) : (
                  <>
                    {replaySpeeds.map((speed) => (
                      <button
                        key={speed}
                        className={speed === partnerSpeed && !revealed ? 'primary' : 'secondary'}
                        disabled={!speech.canSpeak(partners, speed)}
                        onClick={() => play(speed)}
                      >
                        {speed === 'slow' ? '慢速朗讀' : '正常朗讀'}
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
            {learner && !silent && session.stage === 'question' && !session.answerRevealed && !simulation.partnerHint && (
              <div className="hint-area">
                <button className="secondary" onClick={() => update((current) => {
                  const active = current.activeSessions[lessonId];
                  if (!active.simulation) return current;
                  return updateSession(current, lessonId, {
                    usedHint: true,
                    simulation: { ...active.simulation, partnerHint: true },
                  });
                })}>查看對方的話</button>
              </div>
            )}
            {!speech.silent && !available && (
              <p className="notice">
                目前無法使用韓語語音。請在 iPhone 的「設定」中檢查輔助使用的語音內容，確認已下載韓語語音，並重新開啟網站。您仍可繼續閱讀與練習。
              </p>
            )}
            {speech.error && <p className="notice" role="status">{speech.error}</p>}
            {!speech.silent && !silent && (!available || speech.error) && (
              <div className="listening-controls fallback-action">
                <button className="secondary" onClick={() => {
                  speech.stop();
                  setSelected([]);
                  update((current) => updateSession(current, lessonId, {
                    nonAudioFallback: true,
                    silentExposed: true,
                  }));
                }}>改做不需語音的練習</button>
              </div>
            )}
          </section>
        )}

        {!learner && (
          <section>
            <h1>對方的最後回應</h1>
            <p className="lead">{silent ? '請閱讀對方最後的回應。' : '請聆聽對方最後的回應。'}</p>
          </section>
        )}

        {learner && session.stage === 'question' && silent && (
          <>
            <p className="lead">{turn.prompt.replace('請聆聽對方的韓語', '請閱讀對方的韓語')}</p>
            <SilentQuestion
              exercise={exercise}
              sentence={learner}
              session={session}
              selected={selected}
              onSelect={setSelected}
              onAnswer={submitSilent}
              onHint={() => update((current) => updateSession(current, lessonId, { usedHint: true }))}
            />
          </>
        )}

        {learner && session.stage === 'question' && !silent && session.silentExposed && (
          <p className="notice needs-practice">剛才已看過靜音練習的內容，這次作答會記錄為需要再練習。</p>
        )}

        {learner && session.stage === 'question' && !silent && (
          <section>
            <SpeakingQuestion
              key={`${session.id}-${session.position}-${retryCount}`}
              exercise={{ ...exercise, goal: '輪到您回應', prompt: turn.prompt }}
              sentence={learner}
              session={session}
              onHint={hint}
            />
          </section>
        )}

        {learner && session.stage === 'feedback' && attempt && (
          <section className={`feedback ${attempt.correct ? 'correct' : 'incorrect'}`} aria-label="作答回饋" aria-live="polite">
            <h1>
              {attempt.speakingRating
                ? ratingLabels[attempt.speakingRating]
                : attempt.correct ? '答對了' : '再看一次正確答案'}
            </h1>
            <div className="card demonstration">
              <p className="eyebrow">正確答案</p>
              <p className="korean large" lang="ko">{learner.korean}</p>
              <RevealedRomanization key={attempt.id} text={learner.romanization} />
              <p className="translation">{learner.chinese}</p>
            </div>
            <p>{learner.feedback}</p>
            <SpeechControls source={learner} />
            {attempt.silent && (
              <p className="notice">這次靜音作答不計入口說或聽力成功紀錄。恢復聲音後可以補做延後的練習。</p>
            )}
            {attempt.usedHint && <p className="notice needs-practice">這次作答使用了提示，這句話需要再練習。</p>}
            {attempt.timedOut && (
              <p className="notice needs-practice">這次回應超過 15 秒，已保留原有進度，並安排較早複習。</p>
            )}
            {attempt.needsPractice && !attempt.usedHint && !attempt.timedOut && (
              <p className="notice needs-practice">這句話需要再練習。</p>
            )}
            {!attempt.correct && attempt.speakingRating !== 'hesitant' && !attempt.retry && (
              <p>這句話會在這段對話結束後再次出現。</p>
            )}
            {attempt.retry && <p className="muted">這次重練用於加強記憶。</p>}
            {sentenceReviews(progress)[attempt.itemId] && (
              <p className="muted">下一次複習：{sentenceReviews(progress)[attempt.itemId].reviewDate}</p>
            )}
          </section>
        )}
        {learner && !silent && exercise.type === 'speaking' && (
          <Recorder key={retryCount} stage={session.stage === 'question' && session.answerRevealed ? 'revealed' : session.stage} />
        )}
    </PracticeLayout>
  );
}

function resultLabel(attempt: Attempt): string {
  const reasons: string[] = [];
  if (attempt.speakingRating) reasons.push(ratingLabels[attempt.speakingRating]);
  else if (attempt.silent) reasons.push(attempt.correct ? '靜音模式答對' : '靜音模式答錯');
  if (attempt.usedHint) reasons.push('使用了提示');
  if (attempt.timedOut) reasons.push('超過 15 秒');
  return reasons.join(' · ');
}

export function SimulationSummary({
  progress,
  session,
  update,
  onHome,
}: PracticeProps & {
  onHome: () => void;
}) {
  const speech = useSpeech();
  const embedded = isDailyLesson(session.lessonId);
  const result = embedded ? session.simulationSummary : session.simulation;
  const embeddedScript = embedded
    ? course.dialogues.flatMap((item) => simulationScripts(item.id)).find((item) => item.id === result?.scriptId)
    : undefined;
  const dialogueId = embedded ? embeddedScript?.dialogueId ?? '' : simulationDialogueFromLesson(session.lessonId);
  const dialogue = course.dialogues.find((item) => item.id === dialogueId);
  const script = simulationScripts(dialogueId).find((item) => item.id === result?.scriptId);
  const attempts = (result?.attemptIds ?? [])
    .map((id) => progress.attempts.find((attempt) => attempt.id === id))
    .filter((attempt): attempt is Attempt => Boolean(attempt));
  const turns = (script?.turns ?? []).filter((turn) => turn.learnerId);
  const results = turns.flatMap((turn, index) => {
    const attempt = attempts.find((item) => item.exerciseId === turn.id && !item.retry);
    return attempt ? [{ turn, index, attempt }] : [];
  });
  const fluent = results.filter(({ attempt }) => !attempt.silent && !attempt.needsPractice);
  const silent = results.filter(({ attempt }) => attempt.silent && !attempt.needsPractice);
  const practice = results.filter(({ attempt }) => attempt.needsPractice);

  function group(title: string, items: typeof results, empty: string, tone?: string) {
    return (
      <section className="card" aria-label={title}>
        <h2><span className={items.length > 0 ? tone : undefined}>{title}</span></h2>
        {items.length === 0 ? <p className="muted">{empty}</p> : (
          <ul className="simulation-results">
            {items.map(({ turn, index, attempt }) => {
              const sentence = getSentence(turn.learnerId!);
              return (
                <li key={turn.id}>
                  <p className="speaker">第 {index + 1} 回合</p>
                  <p className="korean" lang="ko">{sentence.korean}</p>
                  <p>{sentence.chinese}</p>
                  <p className="muted small">{resultLabel(attempt)}</p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }

  return (
    <>
      <main>
        <p className="eyebrow">對話模擬 · {dialogue?.title}</p>
        <h1>對話模擬完成</h1>
        <p className="lead">每個回合的結果都已加入您的學習進度。</p>
        {group('順利的回合', fluent, '這次沒有順利完成的口說回合。', 'success-text')}
        {silent.length > 0 && group('靜音模式答對的回合', silent, '')}
        {group('需要再練習的回合', practice, '這次沒有需要再練習的回合。', 'practice-text')}
      </main>
      <footer className="actions simulation-summary-actions">
        {embedded ? (
          <button className="primary" onClick={() => {
            speech.stop();
            let latest = progress;
            update((current) => {
              latest = rolloverSession(
                updateSession(current, session.lessonId, { simulationSummary: undefined }),
                session.lessonId,
              );
              return latest;
            });
            const current = latest.activeSessions[session.lessonId];
            if (current && current.position < current.queue.length) {
              if (current.simulation) playTurn(latest, session.lessonId, speech, update);
              else if (current.stage === 'demo') {
                const exercise = currentExercise(current);
                if (exercise) speech.speak(getSentence(exercise.sentenceId));
              }
            }
            window.scrollTo(0, 0);
          }}>{session.lessonId === EXTRA_LESSON_ID ? '繼續加練' : '繼續每日練習'}</button>
        ) : <>
        <button className="secondary" onClick={() => {
          speech.stop();
          let latest = progress;
          update((current) => {
            latest = startSimulation(current, dialogueId);
            return latest;
          });
          playTurn(latest, session.lessonId, speech, update);
          window.scrollTo(0, 0);
        }}>再做一次對話模擬</button>
        <button className="primary" onClick={onHome}>回到首頁</button>
        </>}
      </footer>
    </>
  );
}

