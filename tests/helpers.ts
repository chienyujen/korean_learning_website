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

export async function openBasicScenario(page: Page) {
  await page.getByRole('region', { name: '旅遊情境', exact: true })
    .getByRole('link', { name: /基本問候與求助/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: '基本問候與求助' })).toBeVisible();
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
