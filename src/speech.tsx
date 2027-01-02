import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AUDIO_DIR, type AudioManifest } from './audio-manifest';
import audioManifest from './audio-manifest.json';
import type { Sentence } from './content';
import type { HangulItem } from './hangul-content';
import type { SpeechSpeed } from './progress';

type SpokenItem = Sentence | HangulItem;
/** Items prefer their pre-generated audio and fall back to the built-in voice. */
export type SpeechSource = SpokenItem | SpokenItem[];

type PlaybackListener = (playing: boolean, failed: boolean) => void;

interface SpeechContextValue {
  silent: boolean;
  silence: () => void;
  canSpeak: (source: SpeechSource, speed?: SpeechSpeed) => boolean;
  error: string | null;
  speed: SpeechSpeed;
  speak: (source: SpeechSource, speed?: SpeechSpeed, rememberSpeed?: boolean, onEnd?: () => void, onFail?: () => void) => boolean;
  stop: () => void;
  onBeforeSpeak: (listener: () => void) => () => void;
  isPlaying: () => boolean;
  /** `failed` is true when playback ended because the item could not be played. */
  onPlaybackChange: (listener: PlaybackListener) => () => void;
}

interface Item {
  text: string;
  id: string;
}

interface Playback {
  items: Item[];
  index: number;
  speed: SpeechSpeed;
  onEnd?: () => void;
  onFail?: () => void;
  clip?: HTMLAudioElement;
  utterance?: SpeechSynthesisUtterance;
}

const SpeechContext = createContext<SpeechContextValue | null>(null);
const manifest: AudioManifest = audioManifest;
const RETRY_AFTER_MS = 60_000;
const FAILURE = '朗讀失敗，請再試一次，或繼續進行不需語音的練習。';

function toItems(source: SpeechSource): Item[] {
  return (Array.isArray(source) ? source : [source]).map((item) => ({
    text: 'speech' in item ? item.speech : item.korean,
    id: item.id,
  }));
}

let clipsSupported: boolean | undefined;
function supportsClips(): boolean {
  clipsSupported ??= Boolean(document.createElement('audio').canPlayType?.('audio/mpeg'));
  return clipsSupported;
}

function findClip(item: Item, speed: SpeechSpeed, failed: Set<string>): string | undefined {
  if (!supportsClips()) return undefined;
  const entry = manifest[item.id];
  if (!entry || entry.text !== item.text) return undefined;
  const file = entry[speed];
  return file && !failed.has(file) ? file : undefined;
}

function hasClips(items: Item[], speed: SpeechSpeed, failed: Set<string>): boolean {
  return items.every((item) => findClip(item, speed, failed));
}

function releaseClip(playback: Playback) {
  if (!playback.clip) return;
  playback.clip.onended = null;
  playback.clip.onerror = null;
  playback.clip = undefined;
}

function findKoreanVoice(): SpeechSynthesisVoice | undefined {
  if (!('speechSynthesis' in window) || !window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    return undefined;
  }
  const voices = window.speechSynthesis.getVoices();
  const normalize = (lang: string) => lang.toLowerCase().replace('_', '-');
  return (
    voices.find((voice) => normalize(voice.lang) === 'ko-kr') ??
    voices.find((voice) => normalize(voice.lang) === 'ko' || normalize(voice.lang).startsWith('ko-'))
  );
}

export function useSpeechController(
  speed: SpeechSpeed,
  onSpeedChange: (speed: SpeechSpeed) => void,
  silent = false,
): SpeechContextValue {
  const silentRef = useRef(silent);
  silentRef.current = silent;
  const [available, setAvailable] = useState(() => Boolean(findKoreanVoice()));
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(() => new Set<string>());
  const failedRef = useRef(failed);
  const playbackRef = useRef<Playback | null>(null);
  // iOS only lets an element play outside a tap after that same element played during one.
  const playerRef = useRef<HTMLAudioElement | null>(null);
  const [beforeSpeak] = useState(() => new Set<() => void>());
  const [playbackListeners] = useState(() => new Set<PlaybackListener>());
  function setPlayback(value: boolean, failed = false) {
    for (const listener of playbackListeners) listener(value, failed);
  }

  function onPlaybackChange(listener: PlaybackListener) {
    playbackListeners.add(listener);
    return () => {
      playbackListeners.delete(listener);
    };
  }

  function onBeforeSpeak(listener: () => void) {
    beforeSpeak.add(listener);
    return () => {
      beforeSpeak.delete(listener);
    };
  }

  function halt(playback: Playback | null) {
    const synth = window.speechSynthesis;
    const speaking = Boolean(playback?.utterance);
    const clip = playback?.clip;
    if (playback && clip) {
      releaseClip(playback);
      clip.pause();
    }
    if (playback) playback.utterance = undefined;
    if (synth && (speaking || synth.speaking || synth.pending)) synth.cancel();
  }

  useEffect(() => {
    const synth = window.speechSynthesis;
    const refresh = () => setAvailable(Boolean(findKoreanVoice()));
    window.addEventListener('online', retryClips);
    if (synth) {
      refresh();
      synth.addEventListener('voiceschanged', refresh);
    }
    return () => {
      window.removeEventListener('online', retryClips);
      halt(playbackRef.current);
      playbackRef.current = null;
      if (synth) {
        synth.removeEventListener('voiceschanged', refresh);
        synth.cancel();
      }
    };
  }, []);

  function retryClips() {
    failedRef.current = new Set();
    setFailed(failedRef.current);
  }

  useEffect(() => {
    if (failed.size === 0) return;
    const timer = setTimeout(retryClips, RETRY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [failed]);

  function stop() {
    const active = playbackRef.current;
    playbackRef.current = null;
    halt(active);
    if (active) setPlayback(false);
  }

  function silence() {
    silentRef.current = true;
    stop();
    window.speechSynthesis?.cancel();
    for (const listener of beforeSpeak) listener();
  }

  function canSpeak(source: SpeechSource, requestedSpeed = speed): boolean {
    return available || hasClips(toItems(source), requestedSpeed, failed);
  }

  function end(playback: Playback, completed: boolean) {
    if (playbackRef.current !== playback) return;
    playbackRef.current = null;
    if (completed) playback.onEnd?.();
    else playback.onFail?.();
    setPlayback(false, !completed);
  }

  function advance(playback: Playback) {
    playback.index += 1;
    if (playback.index >= playback.items.length) end(playback, true);
    else playItem(playback);
  }

  function playBuiltIn(playback: Playback): boolean {
    const voice = findKoreanVoice();
    if (!voice) {
      setAvailable(false);
      end(playback, false);
      return false;
    }
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(playback.items[playback.index].text);
    utterance.voice = voice;
    utterance.lang = 'ko-KR';
    utterance.rate = playback.speed === 'slow' ? 0.65 : 1;
    const current = () => playbackRef.current === playback && playback.utterance === utterance;
    utterance.onerror = (event) => {
      if (!current()) return;
      playback.utterance = undefined;
      end(playback, false);
      if (event.error === 'canceled' || event.error === 'interrupted') return;
      setError(FAILURE);
    };
    utterance.onend = () => {
      if (!current()) return;
      playback.utterance = undefined;
      advance(playback);
    };
    playback.utterance = utterance;
    try {
      synth.speak(utterance);
      return true;
    } catch {
      playback.utterance = undefined;
      end(playback, false);
      setError(FAILURE);
      return false;
    }
  }

  function playClip(playback: Playback, file: string) {
    const player = (playerRef.current ??= new Audio());
    const index = playback.index;
    const current = () => playbackRef.current === playback && playback.clip === player && playback.index === index;
    const fail = (reason?: unknown) => {
      if (!current()) return;
      releaseClip(playback);
      player.pause();
      if (reason instanceof DOMException && reason.name === 'NotAllowedError') {
        if (findKoreanVoice()) playBuiltIn(playback);
        else {
          end(playback, false);
          setError(FAILURE);
        }
        return;
      }
      failedRef.current = new Set(failedRef.current).add(file);
      setFailed(failedRef.current);
      playBuiltIn(playback);
    };
    playback.clip = player;
    player.onended = () => {
      if (!current()) return;
      releaseClip(playback);
      advance(playback);
    };
    player.onerror = () => fail();
    player.src = `${import.meta.env.BASE_URL}${AUDIO_DIR}${file}`;
    player.play().catch(fail);
  }

  function playItem(playback: Playback): boolean {
    const file = findClip(playback.items[playback.index], playback.speed, failedRef.current);
    if (!file) return playBuiltIn(playback);
    playClip(playback, file);
    return true;
  }

  function speak(source: SpeechSource, requestedSpeed?: SpeechSpeed, rememberSpeed = true, onEnd?: () => void, onFail?: () => void): boolean {
    if (silentRef.current) return false;
    for (const listener of beforeSpeak) listener();
    const voice = findKoreanVoice();
    setAvailable(Boolean(voice));
    setError(null);
    const items = toItems(source);
    const selected = requestedSpeed ?? speed;
    if (items.length === 0) return false;
    if (!voice && !hasClips(items, selected, failedRef.current)) {
      stop();
      return false;
    }
    const previous = playbackRef.current;
    playbackRef.current = null;
    halt(previous);
    if (rememberSpeed && requestedSpeed && requestedSpeed !== speed) onSpeedChange(requestedSpeed);
    const playback: Playback = { items, index: 0, speed: selected, onEnd, onFail };
    playbackRef.current = playback;
    setPlayback(true);
    return playItem(playback);
  }

  return {
    canSpeak, error, speed, speak, stop, onBeforeSpeak, silent, silence,
    isPlaying: () => playbackRef.current !== null, onPlaybackChange,
  };
}

export function SpeechProvider({ value, children }: { value: SpeechContextValue; children: ReactNode }) {
  return <SpeechContext.Provider value={value}>{children}</SpeechContext.Provider>;
}

export function useSpeech(): SpeechContextValue {
  const context = useContext(SpeechContext);
  if (!context) throw new Error('SpeechProvider is missing');
  return context;
}

const ReplayFirstContext = createContext(false);

/** Puts the replay control first for layouts that show it as the main playback button. */
export function ReplayFirstProvider({ children }: { children: ReactNode }) {
  return <ReplayFirstContext.Provider value={true}>{children}</ReplayFirstContext.Provider>;
}

export function SpeechControls({ source, compact = false }: {
  source: SpeechSource;
  compact?: boolean;
}) {
  const speech = useSpeech();
  const replayFirst = useContext(ReplayFirstContext);
  if (speech.silent) return null;
  const available = speech.canSpeak(source);
  const slow = speech.canSpeak(source, 'slow');
  const normal = speech.canSpeak(source, 'normal');
  if (compact) {
    return (
      <div className="speech">
        <button className="secondary" disabled={!available} onClick={() => speech.speak(source)}>
          朗讀這句
        </button>
      </div>
    );
  }
  const replay = (
    <button className="secondary speech-replay" disabled={!available} onClick={() => speech.speak(source)}>
      重播
    </button>
  );
  return (
    <div className="speech">
      <div className="speech-controls">
        {replayFirst && replay}
        <button className="secondary" disabled={!slow} aria-pressed={speech.speed === 'slow'} onClick={() => speech.speak(source, 'slow')}>
          慢速朗讀
        </button>
        <button className="secondary" disabled={!normal} aria-pressed={speech.speed === 'normal'} onClick={() => speech.speak(source, 'normal')}>
          正常朗讀
        </button>
        {!replayFirst && replay}
      </div>
      {!slow && !normal && (
        <p className="notice">
          目前無法使用韓語語音。請在 iPhone 的「設定」中檢查輔助使用的語音內容，確認已下載韓語語音，並重新開啟網站。您仍可繼續閱讀與練習。
        </p>
      )}
      {speech.error && <p className="notice" role="status">{speech.error}</p>}
    </div>
  );
}
