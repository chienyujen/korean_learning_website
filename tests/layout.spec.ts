import { expect, test, type Page } from '@playwright/test';
import { answerChoices } from './helpers';

async function checkLayout(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  for (const button of await page.locator('button:visible').all()) {
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
}

test('手機畫面支援淺色與深色模式，且沒有水平捲動', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant-TW');
  const light = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await checkLayout(page);

  const start = page.getByRole('button', { name: '開始第一堂課' });
  const startBox = await start.boundingBox();
  expect(startBox!.y).toBeGreaterThan(page.viewportSize()!.height / 2);

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(light);

  await page.setViewportSize({ width: 320, height: 568 });
  await checkLayout(page);
  await start.click();
  await checkLayout(page);
  const fontSize = await page.getByText('안녕하세요.', { exact: true }).evaluate((element) =>
    parseFloat(getComputedStyle(element).fontSize),
  );
  expect(fontSize).toBeGreaterThanOrEqual(32);

  await answerChoices(page);
  await checkLayout(page);
  await page.getByRole('button', { name: '查看羅馬拼音' }).click();
  await checkLayout(page);

  const failed: string[] = [];
  page.on('response', (response) => {
    if (response.status() >= 400) failed.push(response.url());
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: '排列「請再說一次」' })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/korean_learning_website/');
  expect(failed).toEqual([]);
  await checkLayout(page);
});
