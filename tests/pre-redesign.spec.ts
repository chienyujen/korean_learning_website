import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import manifest from '../src/audio-manifest.json' with { type: 'json' };
import type { Progress } from '../src/progress';
import { button, coursePath, goHome, mockSpeech, openTab, pathNode, startPathActivity, startPathLesson } from './helpers';
import { answerVisibleQuestion } from './practice-helper';

// Generated with the progress and backup code from before the redesign (commit f070ece).
const backupText = readFileSync(new URL('./fixtures/pre-redesign-backup.json', import.meta.url), 'utf8');
const saved: Progress = JSON.parse(backupText).progress;

const stored = (page: Page): Promise<Progress> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('korean-learning-progress')!));

async function setup(page: Page) {
  await page.clock.install({ time: new Date('2026-12-27T11:00:00+08:00') });
  await mockSpeech(page);
  await page.goto('./');
}

async function openSaved(page: Page, hash = '#/') {
  await setup(page);
  await page.evaluate((value) => localStorage.setItem('korean-learning-progress', JSON.stringify(value)), saved);
  await page.goto(`./${hash}`);
  await page.reload();
}

async function expectProgressKept(page: Page) {
  await expect(page.getByRole('region', { name: '儲存問題' })).toHaveCount(0);
  await expect(page.getByText('連續學習 2 天')).toBeVisible();
  await expect(pathNode(page, '基本問候與溝通求助')).toHaveAccessibleName(/已完成/);
  await expect(pathNode(page, '21 個母音')).toHaveAccessibleName(/已完成/);
  await openTab(page, '複習');
  await expect(page.getByRole('list', { name: '收藏句列表' })).toContainText('안녕하세요.');
  await expect(page.getByRole('region', { name: '間隔複習', exact: true })).toContainText('成功口說 1 天');
  await openTab(page, '我的');
  await expect(button(page, '慢速')).toHaveAttribute('aria-pressed', 'true');
  await openTab(page, '學習');
  expect((await stored(page)).attempts).toEqual(saved.attempts);
}

test('改版前的學習進度在新首頁和各分頁正常顯示', async ({ page }) => {
  await openSaved(page);
  await expectProgressKept(page);
  await startPathActivity(page, '查看對話');
  await expect(page.getByRole('button', { name: '取消收藏：您好', exact: true })).toBeVisible();
});

test('改版前未完成的練習都能從原本的位置繼續', async ({ page }) => {
  await openSaved(page);

  await startPathLesson(page, '道謝與自我介紹', '課程 · 繼續');
  await expect(page.getByText('第 3 / 9 題')).toBeVisible();
  await answerVisibleQuestion(page);
  await expect(page.getByText('第 4 / 9 題')).toBeVisible();
  await goHome(page);

  await startPathActivity(page, '聽力練習', undefined, '聽力練習 · 繼續');
  await expect(page.getByText('第 2 / 4 題')).toBeVisible();
  await goHome(page);

  await startPathActivity(page, '對話模擬', undefined, '對話模擬 · 繼續');
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  await expect(button(page, '顯示答案')).toBeEnabled();
  await goHome(page);

  await startPathLesson(page, '送氣音', '課程 · 繼續');
  await expect(page.getByText('第 2 / 4 題')).toBeVisible();
  await goHome(page);

  await button(page, '繼續今日練習').click();
  await expect(page.getByRole('heading', { name: '說出「請說慢一點」' })).toBeVisible();
});

test('改版前的網址仍可開啟對應畫面', async ({ page }) => {
  await openSaved(page, '#/scenario/basic-greetings');
  await expect(coursePath(page)).toBeVisible();
  await page.goto('./#/lesson/first-greetings');
  await expect(page.getByRole('heading', { name: '課程完成' })).toBeVisible();
  await page.goto('./#/lesson/simulation-greetings-dialogue-1');
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  await page.goto('./#/hangul/aspirated-consonants');
  await expect(page.getByText('第 2 / 4 題')).toBeVisible();
  await page.goto('./#/favorites');
  await expect(page.getByRole('list', { name: '收藏句列表' })).toContainText('안녕하세요.');
  await page.goto('./#/backup');
  await expect(button(page, '下載備份')).toBeVisible();
});

test('改版前匯出的備份可以還原並繼續練習', async ({ page }) => {
  await setup(page);
  await openTab(page, '我的');
  await page.getByLabel('選擇備份檔案').setInputFiles({
    name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(backupText),
  });
  await button(page, '確認還原').click();
  await expect(page.getByText('已還原學習進度。')).toBeVisible();
  await openTab(page, '學習');
  await expectProgressKept(page);
  await startPathLesson(page, '道謝與自我介紹', '課程 · 繼續');
  await expect(page.getByText('第 3 / 9 題')).toBeVisible();
});

test('所有朗讀音檔都隨網站在部署路徑下提供', async ({ request }) => {
  test.setTimeout(60000);
  const files = Object.values(manifest).flatMap((entry) => [entry.normal, entry.slow]);
  expect(files.length).toBeGreaterThan(0);
  const missing: string[] = [];
  for (let index = 0; index < files.length; index += 25) {
    await Promise.all(files.slice(index, index + 25).map(async (file) => {
      const response = await request.get(`audio/${file}`);
      if (!response.ok() || !response.headers()['content-type']?.includes('audio')) missing.push(file);
      await response.dispose();
    }));
  }
  expect(missing).toEqual([]);
});
