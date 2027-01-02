import { expect, type Page } from '@playwright/test';
import type { Progress } from '../src/progress';
import { observeClipsThroughSpeech } from './audio-helper';

export async function answerChoices(page: Page) {
  const choices = [
    { goal: '選出正確的問候語', answer: '안녕하세요.' },
    { goal: '請對方重複剛才的話', answer: '다시 한번 말해 주세요.' },
    { goal: '請對方放慢說話速度', answer: '천천히 말해 주세요.' },
  ];
  for (const choice of choices) {
    await expect(page.getByRole('button', { name: '開始作答' })).toBeVisible();
    await page.getByRole('button', { name: '開始作答' }).click();
    await expect(page.getByRole('heading', { name: choice.goal })).toBeVisible();
    await page.getByRole('button', { name: choice.answer, exact: true }).click();
    await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('答對了');
    await page.getByRole('button', { name: '下一題' }).click();
  }
}

export const coursePath = (page: Page) => page.getByRole('region', { name: '課程路徑', exact: true });
export const pathSection = (page: Page, scenario: string) =>
  coursePath(page).getByRole('region', { name: scenario, exact: true });
export const pathNode = (page: Page, title: string) =>
  coursePath(page).getByRole('button', { name: new RegExp(`^${title}，`) });

export async function openNodeMenu(page: Page, title: string) {
  await pathNode(page, title).click();
  const menu = page.getByRole('dialog', { name: title, exact: true });
  await expect(menu).toBeVisible();
  return menu;
}

/** Opens a lesson from the course path, checking the expected menu action when given. */
export async function startPathLesson(page: Page, title = '基本問候與溝通求助', action?: '課程' | '課程 · 繼續' | '課程 · 再練一次') {
  const menu = await openNodeMenu(page, title);
  await menu.getByRole('button', action ? { name: action, exact: true } : { name: /^課程/ }).click();
  await expect(coursePath(page)).toHaveCount(0);
}

/** Starts an activity from a node's menu, checking the exact label when given. */
export async function startPathActivity(
  page: Page,
  activity: '聽力練習' | '對話模擬' | '查看對話',
  title = '基本問候與溝通求助',
  label?: string,
) {
  const menu = await openNodeMenu(page, title);
  await menu.getByRole('button', label ? { name: label, exact: true } : { name: new RegExp(`^${activity}`) }).click();
  await expect(coursePath(page)).toHaveCount(0);
}

/** Checks how many answers are stored for the first lesson. */
export async function expectSavedAttempts(page: Page, count: number) {
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('korean-learning-progress')!) as Progress)
    .attempts.filter((attempt) => attempt.lessonId === 'first-greetings').length)).toBe(count);
}

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

export async function openTab(page: Page, name: '學習' | '複習' | '韓文' | '我的') {
  await page.getByRole('link', { name, exact: true }).click();
}

export async function goHome(page: Page) {
  await button(page, '返回首頁').click();
  await expect(page.getByRole('heading', { name: '旅遊韓語練習' })).toBeVisible();
}

/** Stores progress and opens a route on 2026-12-27 in Taipei. */
export async function openWithProgress(page: Page, route: string, overrides: Partial<Progress> = {}) {
  await page.clock.install({ time: new Date('2026-12-27T10:00:00+08:00') });
  await page.goto('./');
  await page.evaluate((value) => localStorage.setItem('korean-learning-progress', JSON.stringify(value)), savedProgress(overrides));
  await page.goto(`./#/${route}`);
  await page.reload();
}

export async function expectNoHorizontalOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

export function savedProgress(overrides: Partial<Progress> = {}): Progress {
  return {
    version: 1,
    assessment: null,
    itemProgress: {},
    attempts: [],
    favorites: [],
    settings: { speechSpeed: 'normal' },
    studyDates: [],
    introducedSentenceIds: [],
    completedLessonIds: [],
    activeSessions: {},
    ...overrides,
  };
}

interface SpeechMockOptions {
  recordAs?: '__courseAudio' | '__spoken' | '__hangulSpoken';
  objectState?: '__audio';
  available?: boolean;
  autoEnd?: boolean;
  defaultRate?: boolean;
  controllable?: boolean;
  separateClips?: boolean;
}

export async function mockSpeech(page: Page, options: SpeechMockOptions = {}) {
  if (!options.separateClips) await observeClipsThroughSpeech(page, options.available);
  await page.addInitScript((config) => {
    const spoken: string[] = [];
    const audio = { spoken };
    const review = { autoEnd: config.autoEnd ?? true, current: null as SpeechSynthesisUtterance | null };
    if (config.recordAs) Object.defineProperty(window, config.recordAs, { value: spoken });
    if (config.objectState) Object.defineProperty(window, config.objectState, { value: audio });
    if (config.controllable) Object.defineProperty(window, '__reviewAudio', { value: review });
    const synth = Object.assign(new EventTarget(), {
      speaking: false,
      pending: false,
      getVoices: () => config.available === false ? [] : [{ name: 'Yuna', lang: 'ko-KR' }],
      cancel: () => {},
      speak: (utterance: SpeechSynthesisUtterance) => {
        spoken.push(utterance.text);
        review.current = utterance;
        if (review.autoEnd) {
          setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 0);
        }
      },
    });
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        text: string;
        constructor(text: string) {
          this.text = text;
          if (config.defaultRate) Object.assign(this, { rate: 1 });
        }
      },
      configurable: true,
    });
  }, options);
}
