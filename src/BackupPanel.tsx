import { useRef, useState } from 'react';
import { BackupError, createBackup, parseBackup } from './backup';
import type { Progress } from './progress';

export function downloadBackup(progress: Progress) {
  const file = createBackup(progress);
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function supportsFileSharing(): boolean {
  try {
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
    const file = new File(['{}'], 'backup.json', { type: 'application/json' });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export function ExportButtons({ getProgress }: { getProgress: () => Progress }) {
  const [error, setError] = useState<string | null>(null);
  const [canShare] = useState(supportsFileSharing);
  const [sharing, setSharing] = useState(false);

  async function share() {
    setError(null);
    setSharing(true);
    try {
      const file = createBackup(getProgress());
      await navigator.share({ files: [file], title: '旅遊韓語學習進度備份' });
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
        setError('無法分享備份檔案，請改用「下載備份」。');
      }
    } finally {
      setSharing(false);
    }
  }

  return (
    <>
      <button className="primary" onClick={() => {
        setError(null);
        try {
          downloadBackup(getProgress());
        } catch {
          setError('無法下載備份檔案，請再試一次。');
        }
      }}>下載備份</button>
      {canShare && (
        <button className="secondary" disabled={sharing} onClick={() => void share()}>
          分享或儲存備份
        </button>
      )}
      {error && <p className="notice" role="alert">{error}</p>}
    </>
  );
}

export function BackupView({
  getProgress,
  onRestore,
}: {
  getProgress: () => Progress;
  onRestore: (progress: Progress) => string | null;
}) {
  const [pending, setPending] = useState<{ progress: Progress; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const selection = useRef(0);

  async function selectFile(file: File | undefined) {
    if (!file) return;
    const current = ++selection.current;
    setPending(null);
    setError(null);
    setMessage(null);
    try {
      const progress = parseBackup(await file.text());
      if (current === selection.current) setPending({ progress, name: file.name });
    } catch (reason) {
      if (current !== selection.current) return;
      setError(reason instanceof BackupError
        ? reason.message
        : '無法讀取備份檔案。現有學習進度沒有變更。');
    }
  }

  return (
    <section aria-label="備份與還原">
      <h2>備份與還原</h2>
      <section className="card backup-section" aria-label="匯出學習進度">
        <h2>匯出學習進度</h2>
        <p>將完整學習進度儲存成檔案，清除瀏覽器資料或更換裝置後即可還原。</p>
        <ExportButtons getProgress={getProgress} />
      </section>
      <section className="card backup-section" aria-label="匯入學習進度">
        <h2>匯入學習進度</h2>
        <label className="secondary backup-file">
          選擇備份檔案
          <input
            type="file"
            aria-label="選擇備份檔案"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              void selectFile(file);
            }}
          />
        </label>
        {pending && (
          <div className="backup-confirm" role="group" aria-label="確認還原學習進度">
            <h3>要還原這份備份嗎？</h3>
            <p>{pending.name}</p>
            <p>還原會取代目前的全部學習進度。建議先下載目前進度的備份。</p>
            <div className="backup-actions">
              <button className="primary" onClick={() => {
                const failure = onRestore(pending.progress);
                setPending(null);
                if (failure) setError(failure);
                else setMessage('已還原學習進度。');
              }}>確認還原</button>
              <button className="secondary" onClick={() => {
                setPending(null);
                setMessage('已取消匯入，現有學習進度沒有變更。');
              }}>取消匯入</button>
            </div>
          </div>
        )}
        {error && <p className="notice" role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
      </section>
    </section>
  );
}
