import { expect, test, type Locator, type Page } from '@playwright/test';
import type { Session } from '../src/progress';
import { clips, mockClips } from './audio-helper';
import { button, coursePath, goHome, mockSpeech, openNodeMenu, openWithProgress, startPathLesson } from './helpers';

const item = (menu: Locator, name: string) => menu.getByRole('button', { name, exact: true });
const activities = (menu: Locator) => menu.getByRole('button').filter({ hasNotText: '✕' });

function session(lessonId: string, queue: string[], position = 0, extra: Partial<Session> = {}): Session {
  return {
    id: `saved-${lessonId}`, lessonId, date: '2026-12-27', queue, position, stage: 'question',
    usedHint: false, retry: false, lastAttemptId: null, carriedOver: false, includesSpeaking: true, ...extra,
  };
}

const savedSession = (page: Page, id: string) => page.evaluate(
  (key) => JSON.parse(localStorage.getItem('korean-learning-progress')!).activeSessions[key], id);

test('旅遊節點選單提供三種練習，韓文節點只提供課程', async ({ page }) => {
  await mockSpeech(page);
  await page.goto('./');
  const hangul = await openNodeMenu(page, '21 個母音');
  await expect(activities(hangul)).toHaveText(['課程']);
  await item(hangul, '關閉選單').click();

  const menu = await openNodeMenu(page, '基本問候與溝通求助');
  await expect(activities(menu)).toHaveText(['課程', '聽力練習', '對話模擬']);
  await expect(item(menu, '對話模擬')).toBeDisabled();
  await expect(menu).toContainText('完成課程後解鎖');
  await item(menu, '聽力練習').click();
  await expect(page).toHaveURL(/#\/lesson\/first-greetings-listening$/);
  await expect(button(page, '播放聽力')).toBeVisible();
  await goHome(page);
  await expect(item(await openNodeMenu(page, '基本問候與溝通求助'), '聽力練習 · 繼續')).toBeVisible();
});

test('完成課程後可從選單開始和繼續對話模擬', async ({ page }) => {
  await mockClips(page, { autoEnd: false });
  await openWithProgress(page, '', { completedLessonIds: ['immigration-dialogue-lesson'] });
  const menu = await openNodeMenu(page, '入境審查');
  await expect(activities(menu)).toHaveText(['課程 · 再練一次', '聽力練習', '對話模擬', '查看對話']);
  await expect(menu).not.toContainText('完成課程後解鎖');
  await item(menu, '對話模擬').click();
  await expect(page.getByRole('heading', { name: '輪到您回應' })).toBeVisible();
  expect((await clips(page)).playing).toBe('immigration-passport-slow');
  await goHome(page);
  await item(await openNodeMenu(page, '入境審查'), '對話模擬 · 繼續').click();
  await expect(page.getByRole('heading', { name: '輪到您回應' })).toBeVisible();
});

test('已完成的聽力練習和對話模擬顯示再練一次，進行中時優先顯示繼續', async ({ page }) => {
  await mockSpeech(page);
  await openWithProgress(page, '', {
    completedLessonIds: ['first-greetings', 'first-greetings-listening'],
    completedSimulations: { 'greetings-dialogue-1': 1 },
  });
  for (const name of ['聽力練習', '對話模擬']) {
    await item(await openNodeMenu(page, '基本問候與溝通求助'), `${name} · 再練一次`).click();
    await expect(coursePath(page)).toHaveCount(0);
    await goHome(page);
    const menu = await openNodeMenu(page, '基本問候與溝通求助');
    await expect(item(menu, `${name} · 繼續`)).toBeVisible();
    await item(menu, '關閉選單').click();
  }
});

test('直接完成課程後可查看對話，完成畫面保留其他練習入口', async ({ page }) => {
  await mockClips(page, { autoEnd: false });
  await openWithProgress(page, 'lesson/first-greetings', {
    activeSessions: { 'first-greetings': session('first-greetings', ['first-greetings-hello-speaking']) },
  });
  await button(page, '顯示答案').click();
  await button(page, '順利說出').click();
  await button(page, '完成課程').click();
  await expect(button(page, '前往聽力練習')).toBeVisible();
  await expect(button(page, '開始對話模擬：初次見面')).toBeEnabled();
  await expect(page.getByRole('link', { name: '返回這個旅遊情境' })).toHaveCount(0);
  await goHome(page);

  await item(await openNodeMenu(page, '基本問候與溝通求助'), '查看對話').click();
  const dialogue = page.getByRole('region', { name: '初次見面' });
  await expect(dialogue).toContainText('안녕하세요.');
  await dialogue.getByRole('button', { name: '重播' }).click();
  expect((await clips(page)).playing).toMatch(/-normal$/);
  await dialogue.getByRole('button', { name: '查看羅馬拼音' }).first().click();
  await expect(dialogue).toContainText('annyeonghaseyo.');
  await dialogue.getByRole('button', { name: /^加入收藏/ }).first().click();
  await expect(dialogue.getByRole('button', { name: /^取消收藏/ })).toHaveCount(1);

  await dialogue.getByRole('button', { name: '朗讀這句' }).first().click();
  await page.goBack();
  await expect(coursePath(page)).toBeVisible();
  expect((await clips(page)).playing).toBeNull();
});

test('沒有課程紀錄或重練進行中時都能查看對話', async ({ page }) => {
  await mockSpeech(page);
  await openWithProgress(page, '', { completedLessonIds: ['first-greetings'] });
  await item(await openNodeMenu(page, '基本問候與溝通求助'), '查看對話').click();
  await page.reload();
  await expect(page.getByRole('region', { name: '初次見面' })).toContainText('안녕하세요.');
  expect(await savedSession(page, 'first-greetings')).toBeUndefined();
  await button(page, '回到首頁').click();

  await startPathLesson(page, '基本問候與溝通求助', '課程 · 再練一次');
  await button(page, '開始作答').click();
  await goHome(page);
  const before = await savedSession(page, 'first-greetings');
  const menu = await openNodeMenu(page, '基本問候與溝通求助');
  await expect(item(menu, '課程 · 繼續')).toBeVisible();
  await item(menu, '查看對話').click();
  await expect(page.getByRole('region', { name: '初次見面' })).toBeVisible();
  await goHome(page);
  expect(await savedSession(page, 'first-greetings')).toEqual(before);
  await startPathLesson(page, '基本問候與溝通求助', '課程 · 繼續');
  await expect(page.getByRole('heading', { name: '選出正確的問候語' })).toBeVisible();
});

test('開啟未完成課程的對話網址後，從課程路徑開始的課程照常朗讀', async ({ page }) => {
  await mockClips(page, { autoEnd: false });
  await openWithProgress(page, 'dialogue/first-greetings');
  await startPathLesson(page, '基本問候與溝通求助', '課程');
  await expect(button(page, '開始作答')).toBeVisible();
  expect((await clips(page)).playing).toBe('hello-normal');
});

test('舊的旅遊情境網址開啟課程路徑', async ({ page }) => {
  await page.goto('./#/scenario/basic-greetings');
  await expect(coursePath(page)).toBeVisible();
  await expect(coursePath(page).getByRole('link')).toHaveCount(0);
  await expect(page.getByRole('region', { name: '情境課程' })).toHaveCount(0);
});
