import { expect, test, type Page } from '@playwright/test';
import { clips, finishClip, mockClips, withoutClips } from './audio-helper';
import { mockSpeech, openBasicScenario, savedProgress } from './helpers';

const builtIn = (page: Page) => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function openCompletedLesson(page: Page) {
  await page.goto('./');
  const progress = savedProgress({
    completedLessonIds: ['first-greetings'],
    activeSessions: {
      'first-greetings': {
        id: 'done', lessonId: 'first-greetings', date: '2026-12-27',
        queue: ['first-greetings-hello-speaking'], position: 1, stage: 'question',
        usedHint: false, retry: false, lastAttemptId: null, carriedOver: false,
      },
    },
  });
  await page.evaluate((value) => localStorage.setItem('korean-learning-progress', JSON.stringify(value)), progress);
  await page.goto('./#/lesson/first-greetings');
  await page.reload();
  await expect(page.getByRole('heading', { name: '課程完成' })).toBeVisible();
}

async function openListening(page: Page) {
  await page.goto('./');
  await openBasicScenario(page);
  await page.getByRole('region', { name: '聽力練習', exact: true }).getByRole('button', { name: '開始聽力練習' }).click();
}

test('示範句播放對應語速的朗讀音檔', async ({ page }) => {
  await mockSpeech(page, { separateClips: true, recordAs: '__spoken' });
  await mockClips(page);
  await page.goto('./');
  await button(page, '開始第一堂課').click();
  await button(page, '慢速朗讀').click();
  await button(page, '重播').click();
  await button(page, '正常朗讀').click();
  expect((await clips(page)).played).toEqual(['hello-normal', 'hello-slow', 'hello-slow', 'hello-normal']);
  expect(await builtIn(page)).toEqual([]);
});

test('朗讀音檔可以從網站載入', async ({ page }) => {
  await mockClips(page);
  await page.goto('./');
  await button(page, '開始第一堂課').click();
  const path = await page.evaluate(() => (window as unknown as { __clips: { played: string[] } }).__clips.played[0]);
  const loaded = await page.request.get(path);
  expect(loaded.ok()).toBe(true);
  expect(loaded.headers()['content-type']).toContain('audio');
});

test('聽力練習先播放慢速朗讀音檔', async ({ page }) => {
  await mockClips(page);
  await openListening(page);
  await button(page, '播放聽力').click();
  await button(page, '正常速度重播').click();
  expect((await clips(page)).played).toEqual(['partner-hello-slow', 'partner-hello-normal']);
});

test('整段旅遊對話依序播放，離開時停止', async ({ page }) => {
  await mockClips(page, { autoEnd: false });
  await openCompletedLesson(page);
  await button(page, '正常朗讀').click();
  expect((await clips(page)).played).toEqual(['hello-normal']);
  await finishClip(page);
  expect((await clips(page)).playing).toBe('partner-hello-normal');

  await button(page, '朗讀這句').last().click();
  expect((await clips(page)).playing).toBe('partner-okay-normal');
  await finishClip(page);
  expect((await clips(page)).played).toHaveLength(3);

  await button(page, '正常朗讀').click();
  await page.evaluate(() => { window.location.hash = '#/'; });
  await expect.poll(async () => (await clips(page)).playing).toBeNull();
});

test('靜音模式會停止朗讀音檔', async ({ page }) => {
  await mockClips(page, { autoEnd: false });
  await page.goto('./');
  await button(page, '開始第一堂課').click();
  expect((await clips(page)).playing).toBe('hello-normal');
  await button(page, '靜音模式').click();
  expect((await clips(page)).playing).toBeNull();
});

test('沒有內建語音時仍可播放朗讀音檔', async ({ page }) => {
  await mockSpeech(page, { separateClips: true, available: false });
  await mockClips(page);
  await page.goto('./');
  await button(page, '開始第一堂課').click();
  await expect(button(page, '慢速朗讀')).toBeEnabled();
  await expect(page.getByText(/目前無法使用韓語語音/)).toHaveCount(0);
  expect((await clips(page)).played).toEqual(['hello-normal']);
});

test('朗讀音檔載入失敗的句子改用內建語音，並繼續播放後面的句子', async ({ page }) => {
  await mockSpeech(page, { separateClips: true, recordAs: '__spoken' });
  await mockClips(page, { failing: ['partner-hello'] });
  await openCompletedLesson(page);
  await button(page, '正常朗讀').click();
  await expect.poll(async () => (await clips(page)).played).toEqual([
    'hello-normal', 'say-again-normal', 'partner-nice-to-meet-you-normal', 'say-slowly-normal', 'partner-okay-normal',
  ]);
  expect(await builtIn(page)).toEqual(['안녕하세요. 만나서 반가워요.']);
});

test('無法使用朗讀音檔時改用內建語音', async ({ page }) => {
  await mockSpeech(page, { separateClips: true, recordAs: '__spoken' });
  await withoutClips(page);
  await page.goto('./');
  await button(page, '開始第一堂課').click();
  await expect.poll(() => builtIn(page)).toEqual(['안녕하세요.']);
});

test('朗讀音檔和內建語音都無法使用時可改做替代練習', async ({ page }) => {
  await mockSpeech(page, { separateClips: true, available: false });
  await mockClips(page, { failing: ['partner-hello'] });
  await openListening(page);
  await button(page, '播放聽力').click();
  await expect(page.getByText(/目前無法使用韓語語音/)).toBeVisible();
  await expect(button(page, '播放聽力')).toBeDisabled();
  await expect(button(page, '您好。很高興見到您。')).toBeDisabled();
  await button(page, '改做不需語音的練習').click();
  await expect(page.getByText('靜音模式 · 閱讀選擇', { exact: true })).toBeVisible();
});
