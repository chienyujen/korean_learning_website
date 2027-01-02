import { startPathLesson, openNodeMenu, pathNode, expectNoHorizontalOverflow } from './helpers';
import { expect, test, type Page } from '@playwright/test';
import { answerChoices } from './helpers';

async function checkLayout(page: Page) {
  await expectNoHorizontalOverflow(page);
  for (const button of await page.locator('button:visible').all()) {
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
}

test('裝置偏好深色時仍維持淺色外觀', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(250, 248, 240)');
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(51, 59, 59)');
  const start = page.getByRole('button', { name: '開始今日練習' });
  await expect(start).toHaveCSS('background-color', 'rgb(137, 181, 208)');
  await expect(start).toHaveCSS('color', 'rgb(51, 59, 59)');
});

for (const [answer, heading, color] of [
  ['안녕하세요.', '答對了', 'rgb(243, 237, 181)'],
  ['다시 한번 말해 주세요.', '再看一次正確答案', 'rgb(240, 196, 200)'],
]) {
  test(`回饋「${heading}」同時用文字和顏色呈現`, async ({ page }) => {
    await page.goto('./');
    await startPathLesson(page);
    await page.getByRole('button', { name: '開始作答' }).click();
    await page.getByRole('button', { name: answer, exact: true }).click();
    const feedback = page.getByRole('region', { name: '作答回饋' });
    await expect(feedback.getByRole('heading', { name: heading })).toBeVisible();
    await expect(feedback).toHaveCSS('background-color', color);
  });
}

test('手機畫面沒有水平捲動', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant-TW');
  await checkLayout(page);

  await page.setViewportSize({ width: 320, height: 568 });
  await checkLayout(page);
  const menu = await openNodeMenu(page, '基本問候與溝通求助');
  await checkLayout(page);
  await menu.getByRole('button', { name: '課程', exact: true }).click();
  await expect(pathNode(page, '基本問候與溝通求助')).toHaveCount(0);
  await checkLayout(page);
  const startBox = await page.getByRole('button', { name: '開始作答' }).boundingBox();
  expect(startBox!.y).toBeGreaterThan(page.viewportSize()!.height / 2);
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
