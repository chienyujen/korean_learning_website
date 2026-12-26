import { course } from './content';
import { hangulItems, vowelItems } from './hangul-content';
import {
  getLesson,
  isDailyLesson,
  localDate,
  REVIEW_LESSON_ID,
  type Progress,
} from './progress';
import { getSimulationTurn, simulationLessonId, simulationScripts } from './simulation-content';
import { decodeQueueItem, isSimulationId, simulationDialogueFromLesson } from './practice-ids';

type Data = Record<string, unknown>;
type Check = (value: unknown) => void;

export class BackupError extends Error {}

function ensure(condition: unknown): asserts condition {
  if (!condition) throw new BackupError('備份檔案格式不正確或內容不完整。現有學習進度沒有變更。');
}

function isObject(value: unknown): value is Data {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const str: Check = (value) => ensure(typeof value === 'string');
const bool: Check = (value) => ensure(typeof value === 'boolean');
const num: Check = (value) => ensure(typeof value === 'number' && Number.isFinite(value) && value >= 0);
const int: Check = (value) => {
  num(value);
  ensure(Number.isInteger(value));
};

const date: Check = (value) => {
  ensure(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value));
  const parsed = new Date(`${value}T00:00:00Z`);
  ensure(!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value);
};

const timestamp: Check = (value) => ensure(typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value)));

function oneOf(...options: unknown[]): Check {
  return (value) => ensure(options.includes(value));
}

function nullable(check: Check): Check {
  return (value) => {
    if (value !== null) check(value);
  };
}

function list(check: Check): Check {
  return (value) => {
    ensure(Array.isArray(value));
    value.forEach(check);
  };
}

function record(check: Check, keyCheck: Check = str): Check {
  return (value) => {
    ensure(isObject(value));
    for (const [key, entry] of Object.entries(value)) {
      keyCheck(key);
      check(entry);
    }
  };
}

function shape(required: Record<string, Check>, optional: Record<string, Check> = {}): Check {
  return (value) => {
    ensure(isObject(value));
    for (const [key, check] of Object.entries(required)) check(value[key]);
    for (const [key, check] of Object.entries(optional)) {
      if (Object.prototype.hasOwnProperty.call(value, key)) check(value[key]);
    }
  };
}

function known(ids: Set<string>): Check {
  return (value) => ensure(typeof value === 'string' && ids.has(value));
}

const strings = list(str);
const speed = oneOf('slow', 'normal');

function checkKeys(value: unknown) {
  // Iterative traversal avoids overflowing the stack on deeply nested files.
  const pending: unknown[] = [value];
  while (pending.length > 0) {
    const current = pending.pop();
    if (Array.isArray(current)) {
      for (const entry of current) pending.push(entry);
    } else if (isObject(current)) {
      for (const [key, entry] of Object.entries(current)) {
        ensure(key !== '__proto__' && key !== 'constructor' && key !== 'prototype');
        pending.push(entry);
      }
    }
  }
}

function validateProgress(value: unknown): asserts value is Progress {
  const sentences = known(new Set(course.sentences.map((item) => item.id)));
  const hangul = known(new Set(hangulItems.map((item) => item.id)));
  const vowels = known(new Set(vowelItems.map((item) => item.id)));

  const assessmentAnswer = shape({
    itemId: vowels,
    answer: nullable(str),
    result: oneOf('correct', 'incorrect', 'uncertain'),
  });

  const sessionBase = {
    id: str,
    lessonId: str,
    date,
    queue: strings,
    position: int,
    stage: oneOf('demo', 'question', 'feedback'),
    usedHint: bool,
    retry: bool,
    carriedOver: bool,
  };

  const session = shape(
    { ...sessionBase, lastAttemptId: nullable(str) },
    {
      includesSpeaking: bool,
      answerRevealed: bool,
      speakingHints: list(oneOf('romanization', 'start')),
      deferredRetryQueue: list(bool),
      deferredRetryPending: bool,
      nonAudioFallback: bool,
      silentExposed: bool,
      timing: shape({ elapsedMs: num, stopped: bool }, { audioCompleted: bool }),
      hangulAnswer: str,
      daily: shape({
        items: record(shape({ kind: oneOf('review', 'new', 'simulation'), seconds: num })),
        elapsedMs: num,
        newSentenceIds: list(sentences),
      }),
      simulation: shape(
        { scriptId: str, attemptIds: strings },
        { partnerPlayed: bool, partnerFinished: bool, partnerHint: bool },
      ),
      simulationSummary: shape({ scriptId: str, attemptIds: strings }),
    },
  );

  const attemptBase = {
    sessionId: str,
    lessonId: str,
    itemId: str,
    answer: str,
    correct: bool,
    usedHint: bool,
    retry: bool,
    needsPractice: bool,
    answeredAt: timestamp,
    date,
  };

  shape(
    {
      version: oneOf(1),
      assessment: nullable((assessment) => {
        ensure(isObject(assessment));
        if (assessment.status === 'in-progress') {
          shape({ status: str, answers: list(assessmentAnswer) })(assessment);
          ensure((assessment.answers as unknown[]).length < vowelItems.length);
        } else if (assessment.status === 'completed') {
          shape({ status: str, completedAt: timestamp, answers: list(assessmentAnswer) })(assessment);
        } else {
          shape({ status: oneOf('skipped'), completedAt: timestamp })(assessment);
        }
      }),
      itemProgress: record(shape({ attempts: int, needsPractice: bool, lastPracticedAt: timestamp })),
      attempts: list(shape(
        {
          ...attemptBase,
          id: str,
          exerciseId: str,
          itemId: sentences,
          type: oneOf('choice', 'ordering', 'speaking', 'listening'),
        },
        {
          speakingRating: oneOf('fluent', 'hesitant', 'unable'),
          independentSuccess: bool,
          listeningSpeed: speed,
          relatedSentenceId: str,
          silent: bool,
          responseTimeMs: num,
          timedOut: bool,
        },
      )),
      favorites: strings,
      settings: shape({ speechSpeed: speed }, { silentMode: bool }),
      studyDates: list(date),
      introducedSentenceIds: list(sentences),
      completedLessonIds: strings,
      activeSessions: record(session),
    },
    {
      hangul: shape({
        items: record(shape({
          attempts: int,
          needsPractice: bool,
          introduced: bool,
          lastPracticedAt: nullable(timestamp),
          reviewDate: date,
          successes: int,
        }), hangul),
        sessions: record(shape({ ...sessionBase, selected: nullable(str) })),
        completedLessonIds: strings,
        attempts: list(shape({ ...attemptBase, itemId: hangul })),
      }),
      deferredExercises: list(shape({ lessonId: str, exerciseId: str })),
      introducedDates: record(date),
      reviewSchedule: record(date),
      completedSimulations: record(int),
    },
  )(value);

  const progress = value as Progress;
  for (const [key, active] of Object.entries(progress.activeSessions)) {
    const lesson = getLesson(key);
    ensure(lesson && active.lessonId === key && active.position <= active.queue.length);
    const exerciseIds = new Set(lesson.exercises.map((exercise) => exercise.id));
    for (const id of active.queue) {
      const decoded = decodeQueueItem(id);
      if ((isDailyLesson(key) || key === REVIEW_LESSON_ID) && decoded.kind === 'hangul') {
        hangul(decoded.hangulId);
      } else if (isDailyLesson(key) && decoded.kind === 'simulation') {
        ensure(getSimulationTurn(id) && active.daily?.items[id]?.kind === 'simulation');
      } else {
        ensure(exerciseIds.has(id));
      }
    }
    const standalone = isSimulationId(key);
    if (standalone) ensure(active.simulation);
    if (active.simulation) {
      const scripts = standalone
        ? simulationScripts(simulationDialogueFromLesson(key))
        : isDailyLesson(key)
          ? course.dialogues.flatMap((dialogue) => simulationScripts(dialogue.id))
          : [];
      const script = scripts.find((item) => item.id === active.simulation!.scriptId);
      ensure(script);
      if (isDailyLesson(key) && active.position < active.queue.length) {
        const current = active.queue[active.position];
        ensure(script.turns.some((turn) => turn.id === current));
      }
      if (standalone) {
        ensure(getLesson(simulationLessonId(script.dialogueId)));
      }
    } else if (isDailyLesson(key) && active.position < active.queue.length) {
      ensure(!isSimulationId(active.queue[active.position]));
    }
  }

  for (const [key, active] of Object.entries(progress.hangul?.sessions ?? {})) {
    ensure(active.lessonId === key && active.position <= active.queue.length);
    active.queue.forEach(hangul);
  }
}

export function createBackup(progress: Progress): File {
  const content = JSON.stringify({
    format: 'korean-learning-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    progress,
  }, null, 2);
  return new File([content], `korean-learning-backup-${localDate()}.json`, { type: 'application/json' });
}

export function parseBackup(text: string): Progress {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BackupError('無法讀取備份檔案，請選擇本網站匯出的 JSON 檔案。現有學習進度沒有變更。');
  }
  ensure(isObject(parsed) && parsed.format === 'korean-learning-backup');
  if (typeof parsed.version === 'number' && parsed.version !== 1) {
    throw new BackupError('不支援這個備份版本，請使用相容版本的網站匯入。現有學習進度沒有變更。');
  }
  ensure(parsed.version === 1 && isObject(parsed.progress));
  if (typeof parsed.progress.version === 'number' && parsed.progress.version !== 1) {
    throw new BackupError('不支援這個學習進度版本，請使用相容版本的網站匯入。現有學習進度沒有變更。');
  }
  checkKeys(parsed);
  validateProgress(parsed.progress);
  return parsed.progress;
}
