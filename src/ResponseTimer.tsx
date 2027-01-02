import { useEffect, useRef, useState } from 'react';
import { RESPONSE_LIMIT_MS } from './review';
import { useSpeech } from './speech';
import { updateSession, type Session } from './progress';
import type { UpdateProgress } from './practice-ui';

import type { Timing } from './session-base';
export type { Timing };

interface Options {
  enabled: boolean;
  active: boolean;
  requiresAudio: boolean;
  initial?: Timing;
  resetKey: number;
  persist: (timing: Timing) => void;
  audioReady?: boolean;
}

export function useResponseTimer(options: Options) {
  const speech = useSpeech();
  const state = useRef({
    elapsedMs: options.initial?.elapsedMs ?? 0,
    startedAt: null as number | null,
    stopped: options.initial?.stopped ?? false,
    audioCompleted: options.initial?.audioCompleted ?? false,
    audioPlaying: false,
  });
  const latest = useRef(options);
  latest.current = options;
  const speechRef = useRef(speech);
  speechRef.current = speech;
  const [, setTick] = useState(0);

  function elapsed(): number {
    const current = state.current;
    return current.elapsedMs + (current.startedAt === null ? 0 : Math.max(0, Date.now() - current.startedAt));
  }

  function pause() {
    const current = state.current;
    if (current.startedAt !== null) {
      current.elapsedMs = elapsed();
      current.startedAt = null;
    }
  }

  function snapshot(): Timing {
    return {
      elapsedMs: elapsed(),
      stopped: state.current.stopped,
      ...(latest.current.requiresAudio ? { audioCompleted: state.current.audioCompleted } : {}),
    };
  }

  function sync() {
    const current = state.current;
    const opts = latest.current;
    const running = opts.enabled && opts.active && !current.stopped &&
      document.visibilityState !== 'hidden' && !current.audioPlaying &&
      (!opts.requiresAudio || current.audioCompleted);
    if (running) {
      if (current.startedAt === null) current.startedAt = Date.now();
    } else {
      pause();
    }
    setTick((value) => value + 1);
  }

  const previousReset = useRef(options.resetKey);
  useEffect(() => {
    if (previousReset.current !== options.resetKey) {
      previousReset.current = options.resetKey;
      state.current = {
        elapsedMs: 0,
        startedAt: null,
        stopped: false,
        audioCompleted: false,
        audioPlaying: false,
      };
    }
  }, [options.resetKey]);

  useEffect(() => {
    const current = state.current;
    current.audioPlaying = speechRef.current.isPlaying();
    if (latest.current.audioReady) current.audioCompleted = true;
    if (!latest.current.enabled) return;

    const save = () => {
      if (latest.current.enabled && latest.current.active) latest.current.persist(snapshot());
    };
    const onVisibility = () => {
      sync();
      if (document.visibilityState === 'hidden') save();
    };
    const onPageHide = () => {
      pause();
      save();
    };
    const unsubscribe = speechRef.current.onPlaybackChange((playing, failed) => {
      pause();
      state.current.audioPlaying = playing;
      // A failed playback locks the answer again, so the timer waits for the next one.
      if (!playing && latest.current.requiresAudio) state.current.audioCompleted = !failed;
      sync();
    });

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    sync();
    const interval = window.setInterval(() => {
      if (state.current.startedAt !== null) setTick((value) => value + 1);
    }, 250);

    return () => {
      window.clearInterval(interval);
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      pause();
      save();
    };
    // The timer is reconfigured when the question or its active state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.enabled, options.active, options.requiresAudio, options.resetKey, options.audioReady]);

  function stop(): Timing | undefined {
    if (!latest.current.enabled) return undefined;
    pause();
    state.current.stopped = true;
    setTick((value) => value + 1);
    return snapshot();
  }

  return {
    stop,
    elapsedMs: elapsed(),
    stopped: state.current.stopped,
    waitingForAudio: options.requiresAudio && (!state.current.audioCompleted || state.current.audioPlaying),
  };
}

export function useSessionTimer({
  session,
  update,
  ...options
}: Omit<Options, 'persist'> & {
  session: Session;
  update: UpdateProgress;
}) {
  return useResponseTimer({
    ...options,
    persist: (timing) => {
      update((current) => {
        const active = current.activeSessions[session.lessonId];
        if (!active || active.id !== session.id || active.position !== session.position ||
            active.stage !== 'question') return current;
        return updateSession(current, session.lessonId, { timing });
      });
    },
  });
}

export function ResponseTimer({
  elapsedMs,
  stopped,
  waitingForAudio,
}: {
  elapsedMs: number;
  stopped: boolean;
  waitingForAudio: boolean;
}) {
  const remaining = Math.max(0, Math.ceil((RESPONSE_LIMIT_MS - elapsedMs) / 1000));
  return (
    <div className="response-timer">
      <p role="timer" aria-label="回應計時" aria-live="off">
        {stopped
          ? `回應時間：${Math.floor(elapsedMs / 1000)} 秒`
          : waitingForAudio
            ? '語音播放結束後開始計時'
            : `15 秒回應目標 · 剩餘 ${remaining} 秒`}
      </p>
      {elapsedMs >= RESPONSE_LIMIT_MS && (
        <p className="notice needs-practice" role="status">已達 15 秒，您仍可繼續完成作答。這句話會安排在明天複習。</p>
      )}
    </div>
  );
}
