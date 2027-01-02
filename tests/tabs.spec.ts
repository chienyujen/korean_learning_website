import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalOverflow, mockSpeech } from './helpers';
import { vowelItems } from '../src/hangul-content';

const tabs = (page: Page) => page.getByRole('navigation', { name: '主要分頁' });
const tab = (page: Page, name: string) => tabs(page).getByRole('link', { name, exact: true });

async function expectActive(page: Page, name: string) {
  await expect(tab(page, name)).toHaveAttribute('aria-current', 'page');
  await expect(tabs(page).locator('[aria-current="page"]')).toHaveCount(1);
}

test('學習者用底部分頁切換四個區域，並看得出目前所在分頁', async ({ page }) => {
  await page.goto('./');
  await expect(tabs(page).getByRole('link')).toHaveText(['學習', '複習', '韓文', '我的']);
  await expectActive(page, '學習');
  await expect(tab(page, '學習')).toHaveCSS('background-color', 'rgb(137, 181, 208)');

  const box = (await tabs(page).boundingBox())!;
  expect(Math.abs(box.y + box.height - page.viewportSize()!.height)).toBeLessThanOrEqual(1);
  const start = (await page.getByRole('button', { name: '開始今日練習' }).boundingBox())!;
  expect(start.y + start.height).toBeLessThanOrEqual(box.y);

  for (const [name, heading] of [['複習', '複習'], ['韓文', '韓文課程'], ['我的', '我的'], ['學習', '旅遊韓語練習']]) {
    const target = (await tab(page, name).boundingBox())!;
    expect(target.width).toBeGreaterThanOrEqual(44);
    expect(target.height).toBeGreaterThanOrEqual(44);
    await tab(page, name).click();
    await expectActive(page, name);
    await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible();
  }
});

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

test('首頁只留下每日練習和課程，尚無內容的複習分頁顯示說明', async ({ page }) => {
  await page.goto('./');
  await expect(region(page, '今日任務')).toBeVisible();
  await expect(region(page, '旅遊情境')).toBeVisible();
  for (const name of ['待加強句子', '收藏句', '學習進度備份', '韓文課程']) {
    await expect(region(page, name)).toHaveCount(0);
  }
  await tab(page, '複習').click();
  await expect(page.getByText('還沒有可以複習的內容')).toBeVisible();
  await expect(region(page, '收藏句')).toContainText('目前沒有收藏句。');
  await page.getByRole('link', { name: '前往學習' }).click();
  await expectActive(page, '學習');
});

test('複習分頁集中到期複習、句子進度、待加強句子、收藏句與延後的練習', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T10:00:00+08:00') });
  await mockSpeech(page);
  await page.goto('./');
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await page.getByRole('button', { name: '加入收藏：您好', exact: true }).click();
  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('button', { name: '다시 한번 말해 주세요.', exact: true }).click();
  await page.goto('./#/review');

  await page.getByRole('banner').getByRole('button', { name: '靜音模式' }).click();
  await page.getByRole('button', { name: '開始收藏句練習' }).click();
  await page.locator('.choices button').first().click();
  await page.getByRole('button', { name: /^(下一題|完成收藏句練習)$/ }).click();

  await page.clock.setSystemTime(new Date('2026-12-28T10:00:00+08:00'));
  await page.goto('./#/review');
  await page.reload();
  await expect(region(page, '間隔複習')).toContainText('今天有 1 項到期複習。');
  await expect(region(page, '間隔複習')).toContainText('句子進度');
  await expect(region(page, '待加強句子')).toContainText('您好');
  await expect(region(page, '收藏句')).toContainText('안녕하세요.');
  await expect(page.getByRole('button', { name: /^(開始|繼續)收藏句練習$/ })).toBeVisible();
  await expect(region(page, '延後的練習')).toContainText('有 1 題延後的口說與聽力練習');
  await expect(page.getByText('還沒有可以複習的內容')).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 568 });
  await expectNoHorizontalOverflow(page);

  await tab(page, '學習').click();
  await expect(region(page, '今日任務')).toBeVisible();
  await expect(region(page, '間隔複習')).toHaveCount(0);
  await expect(region(page, '延後的練習')).toHaveCount(0);
  await tab(page, '複習').click();
  await page.getByRole('button', { name: '開始到期複習' }).click();
  await expect(page.getByText('第 1 / 1 題')).toBeVisible();
});

test('我的分頁包含備份與設定，靜音模式和預設語速在各畫面同步', async ({ page }) => {
  await mockSpeech(page);
  await page.goto('./#/me');
  await expect(region(page, '匯出學習進度')).toBeVisible();
  await expect(region(page, '匯入學習進度')).toBeVisible();
  const top = page.getByRole('banner').getByRole('button', { name: '靜音模式' });
  const setting = region(page, '練習設定').getByRole('button', { name: '靜音模式' });
  const slow = region(page, '練習設定').getByRole('button', { name: '慢速', exact: true });
  const normal = region(page, '練習設定').getByRole('button', { name: '正常', exact: true });

  await setting.click();
  await expect(top).toHaveAttribute('aria-pressed', 'true');
  await top.click();
  await expect(setting).toHaveAttribute('aria-pressed', 'false');
  await setting.click();
  await expect(normal).toHaveAttribute('aria-pressed', 'true');
  await slow.click();
  await page.reload();
  await expect(setting).toHaveAttribute('aria-pressed', 'true');
  await expect(slow).toHaveAttribute('aria-pressed', 'true');

  for (const name of ['複習', '韓文', '學習']) {
    await tab(page, name).click();
    await expectActive(page, name);
    await expect(top).toHaveAttribute('aria-pressed', 'true');
  }
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await expect(top).toHaveAttribute('aria-pressed', 'true');
  await top.click();
  await expect(page.getByRole('button', { name: '慢速朗讀' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '正常朗讀' }).click();
  await page.goto('./#/me');
  await expect(setting).toHaveAttribute('aria-pressed', 'false');
  await expect(normal).toHaveAttribute('aria-pressed', 'true');
  await page.setViewportSize({ width: 320, height: 568 });
  await expectNoHorizontalOverflow(page);
});

test('分頁網址可直接開啟、重新整理，並支援瀏覽器返回', async ({ page }) => {
  await page.goto('./#/review');
  await expectActive(page, '複習');
  await page.reload();
  await expectActive(page, '複習');
  await tab(page, '我的').click();
  await expect(page).toHaveURL(/#\/me$/);
  await page.reload();
  await expectActive(page, '我的');
  await page.goBack();
  await expectActive(page, '複習');
  await page.goForward();
  await expectActive(page, '我的');
});

test('舊的收藏句與備份網址開啟對應分頁', async ({ page }) => {
  await page.goto('./#/favorites');
  await expectActive(page, '複習');
  await expect(page.getByRole('heading', { name: '收藏句', exact: true })).toBeInViewport();
  await page.goto('./#/backup');
  await expectActive(page, '我的');
  await expect(region(page, '匯出學習進度')).toBeVisible();
});

test('練習進行中隱藏底部分頁', async ({ page }) => {
  await mockSpeech(page);
  await page.goto('./');
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await expect(page.getByRole('button', { name: '開始作答' })).toBeVisible();
  await expect(tabs(page)).toHaveCount(0);
  await page.goBack();
  await expectActive(page, '學習');

  await tab(page, '韓文').click();
  await page.getByRole('button', { name: '開始母音測驗' }).click();
  await expect(page.getByRole('heading', { name: '這個母音怎麼讀？' })).toBeVisible();
  await expect(tabs(page)).toHaveCount(0);
  await page.goBack();
  await page.getByRole('button', { name: '開始基本子音' }).click();
  await expect(page.getByRole('progressbar', { name: '韓文課程進度' })).toBeVisible();
  await expect(tabs(page)).toHaveCount(0);
});

test('韓文分頁保留課程列表、建議下一步、韓文複習和母音測驗結果', async ({ page }) => {
  await page.goto('./#/hangul');
  await page.getByRole('button', { name: '開始母音測驗' }).click();
  await page.getByRole('group', { name: '答案選項' }).getByRole('button', { name: vowelItems[0].romanization, exact: true }).click();
  for (let index = 1; index < vowelItems.length; index++) {
    await expect(page.getByText(`第 ${index + 1} / 21 題`)).toBeVisible();
    await page.getByRole('button', { name: '不確定' }).click();
  }
  await page.goto('./#/');
  await tab(page, '韓文').click();
  await expect(page.getByText('建議下一步')).toBeVisible();
  await expect(region(page, '韓文複習')).toBeVisible();
  await expect(region(page, '21 個母音')).toBeVisible();
  await page.getByRole('link', { name: '查看母音測驗結果' }).click();
  await expect(region(page, '母音測驗結果')).toContainText('答對 1 個');
});

test('各分頁都顯示儲存問題警告與匯出功能', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('Storage denied', 'SecurityError'); },
    });
  });
  await page.goto('./');
  for (const name of ['學習', '複習', '韓文', '我的']) {
    await tab(page, name).click();
    await expectActive(page, name);
    await expect(region(page, '儲存問題').getByRole('button', { name: '下載備份' })).toBeVisible();
  }
});
