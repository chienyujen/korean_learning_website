import { expect, test, type Locator, type Page } from '@playwright/test';
import type { Progress, Session } from '../src/progress';
import { answerVisibleQuestion } from './practice-helper';
import { expectNoHorizontalOverflow, mockSpeech, button, openWithProgress } from './helpers';

const hello = 'first-greetings-hello-choice';
const again = 'first-greetings-say-again-choice';

async function box(locator: Locator) {
  const result = await locator.boundingBox();
  expect(result).not.toBeNull();
  return result!;
}

async function open(page: Page, lessonId: string, queue: string[], extra: Partial<Session> = {}, saved: Partial<Progress> = {}) {
  await mockSpeech(page);
  const session: Session = {
    id: `session-${lessonId}`, lessonId, date: '2026-12-27', queue, position: 0, stage: 'question',
    usedHint: false, retry: false, lastAttemptId: null, carriedOver: false, includesSpeaking: true, ...extra,
  };
  await openWithProgress(page, `lesson/${lessonId}`, { activeSessions: { [lessonId]: session }, ...saved });
}

async function expectTopBar(page: Page) {
  const exit = button(page, '返回首頁');
  const bar = page.getByRole('progressbar', { name: '課程進度' });
  const silent = button(page, '靜音模式');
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
  expect(center).toBeLessThan((await box(page.getByRole('heading', { level: 1 }))).y);
}

test('練習畫面上方依序是離開按鈕、進度條和靜音模式開關', async ({ page }) => {
  await open(page, 'first-greetings', [hello, again]);
  await expectTopBar(page);
  await button(page, '靜音模式').click();
  await expect(button(page, '靜音模式')).toHaveAttribute('aria-pressed', 'true');
  await button(page, '返回首頁').click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(button(page, '靜音模式')).toHaveAttribute('aria-pressed', 'true');
});

const area = async (locator: Locator) => {
  const { width, height } = await box(locator);
  return width * height;
};
const fontSize = (locator: Locator) => locator.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));

test('示範句以大字呈現，重播是最明顯的播放按鈕', async ({ page }) => {
  await open(page, 'first-greetings', [hello, again], { stage: 'demo' });
  expect(await fontSize(page.getByText('안녕하세요.', { exact: true }))).toBeGreaterThanOrEqual(44);
  const replay = await area(button(page, '重播'));
  expect(replay).toBeGreaterThan(1.8 * await area(button(page, '慢速朗讀')));
  expect(replay).toBeGreaterThan(1.8 * await area(button(page, '正常朗讀')));
  await button(page, '慢速朗讀').click();
  await expect(button(page, '慢速朗讀')).toHaveAttribute('aria-pressed', 'true');
});

test('播放按鈕的閱讀順序和畫面順序一致', async ({ page }) => {
  await open(page, 'first-greetings', [hello, again], { stage: 'demo' });
  const controls = page.getByRole('button', { name: /^(重播|慢速朗讀|正常朗讀)$/ });
  await expect(controls).toHaveText(['重播', '慢速朗讀', '正常朗讀']);
  const [replay, slow, normal] = [await box(controls.nth(0)), await box(controls.nth(1)), await box(controls.nth(2))];
  expect(replay.y).toBeLessThan(slow.y);
  expect(slow.x).toBeLessThan(normal.x);
});

test('聽力練習的播放按鈕比另一種語速的重播更明顯', async ({ page }) => {
  await open(page, 'first-greetings-listening', ['first-greetings-partner-hello-listening']);
  expect((await box(button(page, '播放聽力'))).height).toBeGreaterThanOrEqual(72);
  await button(page, '播放聽力').click();
  expect(await area(button(page, '重播聽力'))).toBeGreaterThan(1.8 * await area(button(page, '正常速度重播')));
});
test('每日練習的類別標籤和題數排在同一列', async ({ page }) => {
  await open(page, 'daily-practice', [hello, again], {
    daily: { items: { [hello]: { kind: 'new', seconds: 60 }, [again]: { kind: 'new', seconds: 60 } }, elapsedMs: 0, newSentenceIds: [] },
  });
  const category = await box(page.getByText('新內容 · 旅遊句子', { exact: true }));
  const count = await box(page.getByText('第 1 / 2 題', { exact: true }));
  expect(Math.abs(category.y + category.height / 2 - (count.y + count.height / 2))).toBeLessThan(4);
  expect(category.width).toBeLessThan(page.viewportSize()!.width / 2);
  await expect(page.getByText('新內容 · 旅遊句子', { exact: true })).toHaveCSS('background-color', 'rgb(220, 235, 244)');
});
const speaking = 'first-greetings-hello-speaking';
const listening = 'first-greetings-partner-hello-listening';
const flows: { name: string; id: string; queue: string[]; extra?: Partial<Session>; saved?: Partial<Progress>; done: string; finish: string }[] = [
  { name: '旅遊課程', id: 'first-greetings', queue: [hello, speaking], done: '課程完成', finish: '完成課程' },
  { name: '聽力練習', id: 'first-greetings-listening', queue: [listening, 'first-greetings-partner-nice-to-meet-you-listening'], done: '課程完成', finish: '完成課程' },
  {
    name: '每日練習', id: 'daily-practice', queue: [hello, speaking], done: '每日練習完成', finish: '完成每日練習',
    extra: { daily: { items: { [hello]: { kind: 'review', seconds: 60 }, [speaking]: { kind: 'review', seconds: 60 } }, elapsedMs: 0, newSentenceIds: [] } },
  },
  { name: '複習', id: 'due-review', queue: [hello, speaking], done: '複習完成', finish: '完成複習' },
  { name: '收藏句練習', id: 'favorite-practice', queue: [hello, speaking], saved: { favorites: ['hello'] }, done: '收藏句練習完成', finish: '完成收藏句練習' },
];

async function expectPinned(page: Page, locator: Locator) {
  await expect(locator).toBeInViewport({ ratio: 1 });
  const { y, height } = await box(locator);
  expect(page.viewportSize()!.height - (y + height)).toBeLessThan(48);
}

for (const flow of flows) {
  test(`${flow.name}離開後保留進度，完成後回到首頁`, async ({ page }) => {
    await open(page, flow.id, flow.queue, flow.extra, flow.saved);
    await expectTopBar(page);
    await answerVisibleQuestion(page, { advance: false });
    await expectPinned(page, button(page, '再練一次'));
    await expectPinned(page, button(page, '下一題'));

    await button(page, '返回首頁').click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.getByRole('progressbar', { name: '課程進度' })).toHaveCount(0);

    await page.goto(`./#/lesson/${flow.id}`);
    await expect(page.getByText('第 2 / 2 題')).toBeVisible();
    await answerVisibleQuestion(page, { advance: false });
    await button(page, flow.finish).click();
    await expect(page.getByRole('heading', { name: flow.done })).toBeVisible();
    await button(page, '回到首頁').click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.getByRole('heading', { name: flow.done })).toHaveCount(0);
  });
}

test('內容較長時可以捲到固定操作列上方', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, 'first-greetings', [hello, again]);
  await button(page, '다시 한번 말해 주세요.').click();
  const feedback = page.getByRole('region', { name: '作答回饋' });
  await expect(feedback).toContainText('再看一次正確答案');
  await expectNoHorizontalOverflow(page);
  await expectPinned(page, button(page, '下一題'));
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expectPinned(page, button(page, '下一題'));
  const content = await box(feedback);
  expect(content.y + content.height).toBeLessThanOrEqual((await box(button(page, '下一題'))).y);
});