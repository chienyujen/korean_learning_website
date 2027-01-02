import { expect, type Locator, type Page } from '@playwright/test';
import type { Progress, Session } from '../src/progress';
import { button, mockSpeech, openWithProgress } from './helpers';

export async function box(locator: Locator) {
  const result = await locator.boundingBox();
  expect(result).not.toBeNull();
  return result!;
}

export const fontSize = (locator: Locator) => locator.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));

export async function openSession(page: Page, lessonId: string, queue: string[], extra: Partial<Session> = {}, saved: Partial<Progress> = {}) {
  await mockSpeech(page);
  const session: Session = {
    id: `session-${lessonId}`, lessonId, date: '2026-12-27', queue, position: 0, stage: 'question',
    usedHint: false, retry: false, lastAttemptId: null, carriedOver: false, includesSpeaking: true, ...extra,
  };
  await openWithProgress(page, `lesson/${lessonId}`, { activeSessions: { [lessonId]: session }, ...saved });
}

/** Checks that exit, progress, and the silent toggle share one row in that order. */
export async function expectTopBar(page: Page, label = '課程進度') {
  const exit = button(page, '返回首頁');
  const bar = page.getByRole('progressbar', { name: label, exact: true });
  const silent = button(page, '靜音模式');
  await expect(bar).toBeVisible();
  await expect(exit).toHaveCount(1);
  await expect(silent).toHaveCount(1);
  const [left, middle, right] = [await box(exit), await box(bar), await box(silent)];
  const center = middle.y + middle.height / 2;
  expect(left.x + left.width).toBeLessThanOrEqual(middle.x);
  expect(middle.x + middle.width).toBeLessThanOrEqual(right.x);
  expect(center).toBeGreaterThan(left.y);
  expect(center).toBeLessThan(left.y + left.height);
  expect(center).toBeGreaterThan(right.y);
  expect(center).toBeLessThan(right.y + right.height);
  return { left, middle, right };
}

export async function expectPinned(page: Page, locator: Locator) {
  await expect(locator).toBeInViewport({ ratio: 1 });
  const { y, height } = await box(locator);
  expect(page.viewportSize()!.height - (y + height)).toBeLessThan(48);
}
