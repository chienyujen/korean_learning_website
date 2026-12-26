import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { SpeechSpeed } from './progress';

interface SpeechContextValue {
  silent: boolean;
  silence: () => void;
  available: boolean;
  error: string | null;
  speed: SpeechSpeed;
  speak: (text: string, speed?: SpeechSpeed, rememberSpeed?: boolean, onEnd?: () => void) => boolean;
  stop: () => void;
  onBeforeSpeak: (listener: () => void) => () => void;
  playing: boolean;
  isPlaying: () => boolean;
  onPlaybackChange: (listener: (playing: boolean) => void) => () => void;
}

const SpeechContext = createContext<SpeechContextValue | null>(null);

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
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const [beforeSpeak] = useState(() => new Set<() => void>());
  const [playbackListeners] = useState(() => new Set<(playing: boolean) => void>());
  const [playing, setPlaying] = useState(false);

  function setPlayback(value: boolean) {
    setPlaying(value);
    for (const listener of playbackListeners) listener(value);
  }

  function onPlaybackChange(listener: (playing: boolean) => void) {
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

  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const refresh = () => setAvailable(Boolean(findKoreanVoice()));
    refresh();
    synth.addEventListener('voiceschanged', refresh);
    return () => {
      synth.removeEventListener('voiceschanged', refresh);
      synth.cancel();
    };
  }, []);

  function stop() {
    const synth = window.speechSynthesis;
    const active = utteranceRef.current !== null;
    utteranceRef.current = null;
    if (synth && (active || synth.speaking || synth.pending)) synth.cancel();
    if (active) setPlayback(false);
  }

  function silence() {
    silentRef.current = true;
    stop();
    window.speechSynthesis?.cancel();
    for (const listener of beforeSpeak) listener();
  }

  function speak(text: string, requestedSpeed?: SpeechSpeed, rememberSpeed = true, onEnd?: () => void): boolean {
    if (silentRef.current) return false;
    for (const listener of beforeSpeak) listener();
    const voice = findKoreanVoice();
    setAvailable(Boolean(voice));
    setError(null);
    if (!voice) return false;
    const synth = window.speechSynthesis;
    synth.cancel();
    const selected = requestedSpeed ?? speed;
    if (rememberSpeed && requestedSpeed && requestedSpeed !== speed) onSpeedChange(requestedSpeed);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = 'ko-KR';
    utterance.rate = selected === 'slow' ? 0.65 : 1;
    utterance.onerror = (event) => {
      if (utteranceRef.current !== utterance) return;
      utteranceRef.current = null;
      setPlayback(false);
      if (event.error === 'canceled' || event.error === 'interrupted') return;
      setError('朗讀失敗，請再試一次，或繼續進行不需語音的練習。');
    };
    utterance.onend = () => {
      if (utteranceRef.current === utterance) {
        utteranceRef.current = null;
        onEnd?.();
        setPlayback(false);
      }
    };
    utteranceRef.current = utterance;
    setPlayback(true);
    try {
      synth.speak(utterance);
      return true;
    } catch {
      utteranceRef.current = null;
      setPlayback(false);
      setError('朗讀失敗，請再試一次，或繼續進行不需語音的練習。');
      return false;
    }
  }

  return {
    available, error, speed, speak, stop, onBeforeSpeak, silent, silence,
    playing, isPlaying: () => utteranceRef.current !== null, onPlaybackChange,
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

export function SpeechControls({ text, compact = false }: { text: string; compact?: boolean }) {
  const speech = useSpeech();
  if (speech.silent) return null;
  if (compact) {
    return (
      <div className="speech">
        <button className="secondary" disabled={!speech.available || speech.silent} onClick={() => speech.speak(text)}>
          朗讀這句
        </button>
      </div>
    );
  }
  return (
    <div className="speech">
      <div className="speech-controls">
        <button className="secondary" disabled={!speech.available || speech.silent} aria-pressed={speech.speed === 'slow'} onClick={() => speech.speak(text, 'slow')}>
          慢速朗讀
        </button>
        <button className="secondary" disabled={!speech.available || speech.silent} aria-pressed={speech.speed === 'normal'} onClick={() => speech.speak(text, 'normal')}>
          正常朗讀
        </button>
        <button className="secondary" disabled={!speech.available || speech.silent} onClick={() => speech.speak(text)}>
          重播
        </button>
      </div>
      {speech.silent && <p className="muted small">靜音模式已開啟，您可以繼續閱讀與練習。</p>}
      {!speech.silent && !speech.available && (
        <p className="notice">
          目前無法使用韓語語音。請在 iPhone 的「設定」中檢查輔助使用的語音內容，確認已下載韓語語音，並重新開啟網站。您仍可繼續閱讀與練習。
        </p>
      )}
      {speech.error && <p className="notice" role="status">{speech.error}</p>}
    </div>
  );
}
