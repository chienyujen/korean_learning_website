import { useEffect, useRef, useState } from 'react';
import { useSpeech } from './speech';

type Status = 'idle' | 'requesting' | 'recording' | 'stopping';

function supported() {
  return typeof window.MediaRecorder === 'function' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function';
}

export function Recorder({ stage }: { stage: string }) {
  const speech = useSpeech();
  const speechRef = useRef(speech);
  speechRef.current = speech;
  const [available] = useState(supported);
  const [status, setStatus] = useState<Status>('idle');
  const [url, setUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const active = useRef(false);
  const generation = useRef(0);
  const pending = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const urlRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const controls = useRef({
    releaseMicrophone() {
      const stream = streamRef.current;
      streamRef.current = null;
      stream?.getTracks().forEach((track) => track.stop());
    },
    pausePlayback() {
      audioRef.current?.pause();
      if (active.current) setPlaying(false);
    },
    clearRecording() {
      const audio = audioRef.current;
      audioRef.current = null;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
      if (active.current) {
        setUrl(null);
        setPlaying(false);
      }
    },
    stop() {
      if (pending.current) {
        pending.current = false;
        generation.current++;
        if (active.current) setStatus('idle');
      }
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        if (active.current) setStatus('stopping');
        try {
          recorder.stop();
        } catch {
          recorderRef.current = null;
          if (active.current) {
            setStatus('idle');
            setError('錄音失敗，請再試一次，或繼續進行自評。');
          }
        }
      }
      controls.current.releaseMicrophone();
    },
    dispose() {
      generation.current++;
      pending.current = false;
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // The microphone is released below even if recording already ended.
          }
        }
      }
      controls.current.releaseMicrophone();
      controls.current.clearRecording();
    },
  });

  useEffect(() => {
    active.current = true;
    const current = controls.current;
    const unsubscribe = speechRef.current.onBeforeSpeak(() => {
      current.stop();
      current.pausePlayback();
    });
    const onPageHide = () => {
      current.dispose();
      setStatus('idle');
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      unsubscribe();
      window.removeEventListener('pagehide', onPageHide);
      active.current = false;
      current.dispose();
    };
  }, []);

  useEffect(() => {
    controls.current.stop();
  }, [stage]);

  async function start() {
    if (!available || pending.current || recorderRef.current) return;
    const current = controls.current;
    current.pausePlayback();
    speech.stop();
    setError(null);
    setStatus('requesting');
    pending.current = true;
    const token = ++generation.current;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (reason) {
      if (!active.current || token !== generation.current) return;
      pending.current = false;
      setStatus('idle');
      const denied = reason instanceof DOMException &&
        (reason.name === 'NotAllowedError' || reason.name === 'SecurityError');
      setError(denied
        ? '麥克風權限未開啟。您仍可直接說出韓語，並完成自評。'
        : '目前無法使用麥克風。您仍可直接說出韓語，並完成自評。');
      return;
    }

    if (!active.current || token !== generation.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    pending.current = false;
    streamRef.current = stream;

    try {
      speechRef.current.stop();
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onerror = () => {
        if (!active.current || token !== generation.current) return;
        current.dispose();
        setStatus('idle');
        setError('錄音失敗，請再試一次，或繼續進行自評。');
      };
      recorder.onstop = () => {
        if (!active.current || token !== generation.current) return;
        current.releaseMicrophone();
        recorderRef.current = null;
        setStatus('idle');
        const type = recorder.mimeType || chunks[0]?.type || '';
        const blob = new Blob(chunks, type ? { type } : undefined);
        if (blob.size === 0) {
          setError('沒有錄到聲音，請再試一次，或繼續進行自評。');
          return;
        }
        current.clearRecording();
        const nextUrl = URL.createObjectURL(blob);
        urlRef.current = nextUrl;
        setUrl(nextUrl);
      };
      recorder.start();
      setStatus('recording');
    } catch {
      current.dispose();
      setStatus('idle');
      setError('目前無法錄音。您仍可直接說出韓語，並完成自評。');
    }
  }

  function togglePlayback() {
    const current = controls.current;
    if (playing) {
      current.pausePlayback();
      return;
    }
    if (!urlRef.current) return;
    speech.stop();
    setError(null);
    if (!audioRef.current) {
      const audio = new Audio(urlRef.current);
      audio.onended = () => {
        if (active.current) setPlaying(false);
      };
      audioRef.current = audio;
    }
    const audio = audioRef.current;
    audio.currentTime = 0;
    setPlaying(true);
    audio.play().catch((reason: unknown) => {
      if (!active.current || audioRef.current !== audio) return;
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      setPlaying(false);
      setError('無法播放錄音，請重新錄音，或繼續進行自評。');
    });
  }

  return (
    <section className="recorder" aria-label="錄音比較">
      <h2>錄音比較</h2>
      {!available ? (
        <p className="muted">目前的瀏覽器不支援錄音。您仍可直接說出韓語，並完成自評。</p>
      ) : (
        <>
          <p className="muted small">錄音是選用功能，只保留在目前這一題，離開後即清除。</p>
          {status === 'recording' && <p className="recording-text" role="status">正在錄音…</p>}
          {status === 'requesting' && <p className="muted" role="status">等待麥克風權限…</p>}
          <div className="recorder-controls">
            {status === 'recording' ? (
              <button className="secondary" onClick={() => controls.current.stop()}>停止錄音</button>
            ) : status === 'requesting' ? (
              <button className="secondary" onClick={() => controls.current.stop()}>取消錄音</button>
            ) : (
              <button className="secondary" disabled={status === 'stopping'} onClick={start}>
                {url ? '重新錄音' : '開始錄音'}
              </button>
            )}
            {url && (
              <button className="secondary" disabled={status !== 'idle'} onClick={togglePlayback}>
                {playing ? '停止播放錄音' : '播放我的錄音'}
              </button>
            )}
          </div>
        </>
      )}
      {error && <p className="notice recorder-error" role="status">{error}</p>}
    </section>
  );
}
