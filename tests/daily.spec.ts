import { answerVisibleQuestion, type StepOptions } from './practice-helper';
import { expectNoHorizontalOverflow } from './helpers';
import { mockSpeech } from './helpers';
import { expect, test, type Page } from '@playwright/test';
import { openBasicScenario } from './helpers';

function at(day: number, time = '10:00:00') {
  const date = new Date(Date.UTC(2026, 11, 27 + day));
  return new Date(`${date.toISOString().slice(0, 10)}T${time}+08:00`);
}

async function setup(page: Page) {
  await page.clock.install({ time: at(0) });
  await mockSpeech(page);
  await page.goto('./');
}

async function setDay(page: Page, day: number) {
  await page.clock.setSystemTime(at(day));
  await page.goto('./#/');
  await page.reload();
}

const today = (page: Page) => page.getByRole('region', { name: '今日任務', exact: true });

async function home(page: Page) {
  await page.getByRole('button', { name: '返回首頁', exact: true }).click();
  await expect(page.getByRole('heading', { name: '旅遊韓語練習' })).toBeVisible();
}

const answer = (page: Page, options: StepOptions = {}) => answerVisibleQuestion(page, options);

async function finish(page: Page) {
  const steps: Awaited<ReturnType<typeof answer>>[] = [];
  for (let i = 0; i < 80; i++) {
    await expect(page.locator('main h1')).toBeVisible();
    const heading = await page.locator('main h1').innerText();
    if (heading === '每日練習完成' || heading === '加練完成') return steps;
    steps.push(await answer(page));
  }
  throw new Error('Practice did not finish');
}

test('首頁顯示出發倒數，第一天以新內容安排十五分鐘的每日練習', async ({ page }) => {
  test.setTimeout(90000);
  await setup(page);
  await expect(page.getByText('距離 2027/4/2 出發還有 96 天')).toBeVisible();
  await expect(today(page)).toContainText('複習約 0 分鐘');
  await expect(today(page)).toContainText('新內容約 15 分鐘');
  await expect(today(page)).toContainText('韓文拼讀');

  await page.getByRole('button', { name: '開始今日練習' }).click();
  await expect(page.locator('.daily-category')).toContainText('新內容');
  const steps = await finish(page);
  expect(steps).toHaveLength(15);
  expect(steps.every((step) => step.category.includes('新內容'))).toBe(true);
  expect(steps.some((step) => step.category.includes('韓文拼讀'))).toBe(true);
  expect(steps.filter((step) => step.category.includes('旅遊')).slice(0, 3).map((step) => step.label))
    .toEqual(['안녕하세요.', '다시 한번 말해 주세요.', '천천히 말해 주세요.']);

  const summary = page.getByRole('region', { name: '練習總結' });
  await expect(summary).toContainText('練習項目：15 項');
  await expect(summary).toContainText('新句子：3 句');
  await expect(summary).toContainText('待加強項目：0 項');
  await expect(summary).toContainText('使用時間');
});


test('完成後返回首頁可再次查看總結', async ({ page }) => {
  test.setTimeout(90000);
  await setup(page);
  await page.getByRole('button', { name: '開始今日練習' }).click();
  await finish(page);
  await home(page);
  await expect(today(page)).toContainText('今天的每日練習已完成');
  await page.getByRole('link', { name: '查看今日總結' }).click();
  await expect(page.getByRole('heading', { name: '每日練習完成' })).toBeVisible();
  await setDay(page, 1);
  await expect(page.getByRole('button', { name: '開始今日練習' })).toBeVisible();
});

test('自由選課後跳過已學內容，隔天依優先順序安排複習', async ({ page }) => {
  test.setTimeout(90000);
  await setup(page);
  await page.getByRole('button', { name: '跳過測驗' }).click();
  await home(page);

  // Learn one sentence through a freely selected lesson, answering incorrectly.
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await answer(page, { wrong: true });
  await home(page);

  await page.getByRole('link', { name: '韓文', exact: true }).click();
  await page.getByRole('button', { name: '開始簡短母音複習' }).click();
  for (let i = 0; i < 4; i++) await answer(page);
  await home(page);

  await page.getByRole('button', { name: '靜音模式' }).click();
  await openBasicScenario(page);
  await page.getByRole('region', { name: '聽力練習', exact: true })
    .getByRole('button', { name: '開始聽力練習' }).click();
  await answer(page);
  await home(page);
  await page.getByRole('button', { name: '靜音模式' }).click();

  await setDay(page, 1);
  await expect(today(page)).toContainText('複習約 5 分鐘');
  await expect(today(page)).toContainText('新內容約 10 分鐘');
  await page.getByRole('button', { name: '開始今日練習' }).click();

  const first = await answer(page);
  expect(first.category).toContain('複習');
  expect(first.label).toBe('안녕하세요. 만나서 반가워요.');
  const second = await answer(page);
  expect(second.category).toContain('複習');
  expect(second.label).toBe('안녕하세요.');

  const rest = await finish(page);
  const all = [first, second, ...rest];
  expect(all.filter((step) => step.category.startsWith('複習'))).toHaveLength(5);
  expect(all.filter((step) => step.category.startsWith('新內容'))).toHaveLength(10);
  const newTravel = all.filter((step) => step.category === '新內容 · 旅遊句子');
  expect(newTravel[0].heading).toBe('請對方重複剛才的話');
  expect(all.filter((step) => step.category.startsWith('新內容')).map((step) => step.label))
    .not.toContain('안녕하세요.');
  expect(all.filter((step) => step.category === '新內容 · 韓文拼讀').map((step) => step.label))
    .not.toContain('ㅏ');
});

test('少量複習由新內容補足，完成後可加練且每天只加練一次', async ({ page }) => {
  test.setTimeout(120000);
  await setup(page);
  await expect(today(page).getByRole('button', { name: /加練/ })).toHaveCount(0);
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await answer(page);
  await home(page);

  await setDay(page, 1);
  await expect(today(page)).toContainText('複習約 1 分鐘');
  await expect(today(page)).toContainText('新內容約 14 分鐘');
  await page.getByRole('button', { name: '開始今日練習' }).click();
  await expect(page.locator('.daily-category')).toHaveText('複習 · 旅遊句子');
  await expect(page.getByRole('heading', { name: '說出「您好」' })).toBeVisible();
  await page.clock.runFor(65000);
  await answer(page, { wrong: true });
  const steps = await finish(page);
  expect(steps).toHaveLength(15); // Fourteen remaining planned items and one retry.

  const summary = page.getByRole('region', { name: '練習總結' });
  await expect(summary).toContainText('練習項目：15 項');
  await expect(summary).toContainText('使用時間：1 分');

  await page.getByRole('button', { name: '加練新內容' }).click();
  await expect(page.locator('.daily-category')).toContainText('新內容');
  const extraFirst = await answer(page);
  await home(page);
  await today(page).getByRole('button', { name: '繼續加練' }).click();
  const extraRest = await finish(page);
  expect([extraFirst, ...extraRest].length).toBeLessThanOrEqual(15);
  expect([extraFirst, ...extraRest].length).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { name: '加練完成' })).toBeVisible();
  await home(page);
  await page.reload();
  await expect(today(page)).toContainText('今天的加練已完成');
  await expect(page.getByRole('button', { name: /^加練/ })).toHaveCount(0);
});

test('當天中斷可繼續，缺席數天後保留答案並產生正常練習', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 320, height: 568 });
  await setup(page);
  await page.getByRole('button', { name: '開始今日練習' }).click();

  // First item is a vowel; answer it incorrectly to create an item needing practice.
  await answer(page, { wrong: true });
  await expect(page.getByRole('heading', { name: '選出正確的問候語' })).toBeVisible();
  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('button', { name: '查看羅馬拼音' }).click();
  await home(page);
  await page.getByRole('button', { name: '繼續今日練習' }).click();
  await expect(page.getByText('已使用提示，這次作答會記錄為需要再練習。')).toBeVisible();
  await answer(page, { advance: false });
  await page.reload();
  await expect(page.getByRole('heading', { name: '請對方重複剛才的話' })).toBeVisible();
  await expect(page.getByText(/^第 3 \/ 16 題$/)).toBeVisible();

  await setDay(page, 5);
  await expect(page.getByRole('button', { name: '開始今日練習' })).toBeVisible();
  await expect(today(page)).toContainText('預計 15 分鐘');
  await expect(today(page)).toContainText('複習約 2 分鐘');
  await expect(today(page)).toContainText('新內容約 13 分鐘');
  await page.getByRole('link', { name: '複習', exact: true }).click();
  await expect(page.getByRole('region', { name: '待加強句子' })).toContainText('您好');
  await page.getByRole('link', { name: '學習', exact: true }).click();
  await expect(page.getByText('連續學習 0 天')).toBeVisible();

  await page.getByRole('button', { name: '開始今日練習' }).click();
  await expect(page.getByText('第 1 / 15 題')).toBeVisible();
  const steps = await finish(page);
  expect(steps).toHaveLength(15);
  expect(steps.slice(0, 2).every((step) => step.category.startsWith('複習'))).toBe(true);
  expect(steps.filter((step) => step.category.startsWith('新內容')).map((step) => step.heading))
    .not.toContain('選出正確的問候語');

  const checkLayout = async () => {
    await expectNoHorizontalOverflow(page);
  };
  await checkLayout();

  await page.getByRole('button', { name: '加練複習' }).click();
  await expect(page.locator('.daily-category')).toContainText('複習');
  await checkLayout();
  const extra = await finish(page);
  expect(extra.length).toBeLessThanOrEqual(15);
  await home(page);
  await checkLayout();
  await expect(today(page)).toContainText('預計 15 分鐘');
  await expect(page.getByText('連續學習 1 天')).toBeVisible();
  await expect(page.getByRole('region', { name: '旅遊情境掌握程度' })).toContainText('基本問候與求助');
});

test.describe('裝置本地日期', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('連續學習天數與每日安排依本地午夜計算', async ({ page }) => {
    await setup(page);
    await page.getByRole('button', { name: '開始第一堂課' }).click();
    await answer(page);
    await answer(page);
    await home(page);
    await page.clock.setSystemTime(new Date('2027-03-30T23:50:00-07:00'));
    await page.reload();
    await expect(page.getByText('距離 2027/4/2 出發還有 3 天')).toBeVisible();

    await page.getByRole('button', { name: '開始今日練習' }).click();
    await answer(page);
    await home(page);
    await expect(page.getByText('連續學習 1 天')).toBeVisible();

    // 00:10 local time is already the same UTC day as the previous evening.
    await page.clock.setSystemTime(new Date('2027-03-31T00:10:00-07:00'));
    await page.reload();
    await expect(page.getByRole('button', { name: '開始今日練習' })).toBeVisible();
    await expect(page.getByText('連續學習 1 天')).toBeVisible();
    await page.getByRole('button', { name: '開始今日練習' }).click();
    await answer(page);
    await answer(page);
    await home(page);
    await expect(page.getByText('連續學習 2 天')).toBeVisible();

    await page.clock.setSystemTime(new Date('2027-04-01T12:00:00-07:00'));
    await page.reload();
    await page.getByRole('button', { name: '開始今日練習' }).click();
    await answer(page);

    await page.clock.setSystemTime(new Date('2027-04-02T00:01:00-07:00'));
    await page.clock.runFor(1000);
    await expect(page.getByRole('heading', { name: '開始新一天的練習' })).toBeVisible();
    await home(page);
    await expect(page.getByText('今天是 2027/4/2，出發日')).toBeVisible();
    await expect(page.getByText('連續學習 3 天')).toBeVisible();

    await page.clock.setSystemTime(new Date('2027-04-03T12:00:00-07:00'));
    await page.reload();
    await expect(page.getByText('連續學習 0 天')).toBeVisible();
    await expect(today(page)).toContainText('預計 15 分鐘');
  });
});
