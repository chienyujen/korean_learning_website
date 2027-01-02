import { createContext, useContext, type ReactNode } from 'react';
import { ReplayFirstProvider } from './speech';
import './practice-layout.css';

interface PracticeShell {
  onExit: () => void;
  silent: boolean;
  onToggleSilent: () => void;
  category?: ReactNode;
}

const PracticeShellContext = createContext<PracticeShell | null>(null);

/** Supplies the app-wide controls that every practice screen shows. */
export function PracticeShellProvider({ value, children }: { value: PracticeShell; children: ReactNode }) {
  return <PracticeShellContext.Provider value={value}>{children}</PracticeShellContext.Provider>;
}

export function PracticeLayout({
  title,
  categoryDetail,
  completed,
  total,
  progressLabel = '課程進度',
  progressText = `第 ${completed + 1} / ${total} 題`,
  actions,
  children,
}: {
  title: ReactNode;
  /** Shown under the daily category when that category replaces the title. */
  categoryDetail?: string;
  completed: number;
  total: number;
  progressLabel?: string;
  progressText?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const shell = useContext(PracticeShellContext);
  if (!shell) throw new Error('PracticeShellProvider is missing');
  return (
    <div className="practice-layout">
      <header className="practice-bar">
        <button className="practice-exit" aria-label="返回首頁" title="返回首頁" onClick={shell.onExit}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M5 5l14 14M19 5L5 19" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
          </svg>
        </button>
        <progress max={total} value={completed} aria-label={progressLabel} />
        <button className="secondary silent-toggle" aria-pressed={shell.silent} onClick={shell.onToggleSilent}>
          靜音模式
        </button>
      </header>
      <main>
        <div className="progress-row">
          <span className="practice-title">
            {shell.category ?? title}
            {shell.category && categoryDetail && <span className="practice-category-detail">{categoryDetail}</span>}
          </span>
          <span className="practice-count">{progressText}</span>
        </div>
        <ReplayFirstProvider>{children}</ReplayFirstProvider>
      </main>
      <footer className="actions">{actions}</footer>
    </div>
  );
}
