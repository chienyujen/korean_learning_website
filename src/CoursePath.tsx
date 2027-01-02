import { useEffect, useRef, useState } from 'react';
import type { Lesson } from './content';
import { coursePath, type ActivityStatus, type PathActivity, type PathNode } from './course-path';
import { useBeginSimulation } from './DialogueSimulation';
import { useBeginHangul } from './Hangul';
import type { UpdateProgress } from './practice-ui';
import type { Progress } from './progress';
import { openDialogue } from './routes';
import './course-path.css';

const stateLabels = { completed: '已完成', current: '下一堂', upcoming: '尚未完成' };
const activityLabels: Record<PathActivity['kind'], string> = {
  lesson: '課程', listening: '聽力練習', simulation: '對話模擬', dialogue: '查看對話',
};
const statusLabels: Record<ActivityStatus, string> = { start: '', resume: ' · 繼續', repeat: ' · 再練一次' };
const kindLabel = (node: PathNode) => node.kind === 'hangul' ? '韓文拼讀' : '旅遊課程';

export function CoursePath({ progress, update, onBegin }: {
  progress: Progress;
  update: UpdateProgress;
  onBegin: (lesson: Lesson) => void;
}) {
  const beginHangul = useBeginHangul({ progress, update });
  const beginSimulation = useBeginSimulation({ progress, update });
  const [openId, setOpenId] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const sections = coursePath(progress);
  const open = sections.flatMap((section) => section.nodes).find((node) => node.id === openId);

  function close() {
    setOpenId(null);
    opener.current?.focus({ preventScroll: true });
  }

  return (
    <section aria-label="課程路徑" className="course-path">
      <h2>課程路徑</h2>
      <p className="muted small">依建議順序排列，也可以從任何一堂課開始。</p>
      {sections.map(({ scenario, mastered, total, nodes }) => (
        <section key={scenario.id} aria-label={scenario.title} className="path-section">
          <header className="path-header">
            <div className="path-header-row">
              <h3>{scenario.title}</h3>
              <span className="path-mastery">已掌握 {mastered} / {total} 句</span>
            </div>
          </header>
          <ol className="path-nodes">
            {nodes.map((node) => (
              <li key={node.id}>
                <button
                  className={`path-node path-${node.state}`}
                  aria-label={`${node.title}，${kindLabel(node)}，${stateLabels[node.state]}`}
                  aria-current={node.state === 'current' ? 'step' : undefined}
                  aria-haspopup="dialog"
                  onClick={(event) => {
                    opener.current = event.currentTarget;
                    setOpenId(node.id);
                  }}
                >
                  {node.state === 'current' && <span className="path-current-tag">下一堂</span>}
                  <span className="path-dot" aria-hidden="true">
                    {node.state === 'completed' ? '✓' : node.kind === 'hangul' ? '한' : '★'}
                  </span>
                  <span className="path-label">{node.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {open && (
        <NodeMenu
          node={open}
          onClose={close}
          onStart={(activity) => {
            setOpenId(null);
            if (activity.kind === 'listening') onBegin(activity.lesson);
            else if (activity.kind === 'simulation') beginSimulation(activity.dialogueId);
            else if (activity.kind === 'dialogue') openDialogue(activity.lesson.id);
            else if (open.kind === 'hangul') beginHangul(open.startId);
            else onBegin(open.lesson);
          }}
        />
      )}
    </section>
  );
}

function NodeMenu({ node, onClose, onStart }: { node: PathNode; onClose: () => void; onStart: (activity: PathActivity) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    if (!element.open) element.showModal();
  }, []);

  function dismiss() {
    dialog.current?.close();
    onClose();
  }

  return (
    <dialog
      ref={dialog}
      className="node-menu"
      aria-labelledby="node-menu-title"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <div className="node-menu-body">
        <div className="node-menu-top">
          <div>
            <p className="eyebrow">{kindLabel(node)}</p>
            <h3 id="node-menu-title">{node.title}</h3>
          </div>
          <button className="node-menu-close" aria-label="關閉選單" onClick={dismiss}>✕</button>
        </div>
        <p>{node.description}</p>
        {node.kind === 'travel' && node.inProgress && (
          <p className="muted small">本次已完成 {node.inProgress.answered} / {node.inProgress.total} 題</p>
        )}
        <div className="node-menu-actions">
          {node.activities.map((activity) => {
            const locked = activity.kind === 'simulation' && activity.locked;
            return (
              <div key={activity.kind}>
                <button
                  className={`${activity.kind === 'lesson' ? 'primary' : 'secondary'} full-width`}
                  disabled={locked}
                  aria-describedby={locked ? 'node-menu-locked' : undefined}
                  onClick={() => onStart(activity)}
                >
                  {activityLabels[activity.kind]}{statusLabels[activity.status]}
                </button>
                {locked && <p id="node-menu-locked" className="muted small node-menu-locked">完成課程後解鎖</p>}
              </div>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
