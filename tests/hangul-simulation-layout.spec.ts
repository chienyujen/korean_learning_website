import { expect, test, type Locator, type Page } from '@playwright/test';
import { vowelItems } from '../src/hangul-content';
import type { HangulSession } from '../src/hangul-progress';
import type { Progress, Session } from '../src/progress';
import { simulationScripts } from '../src/simulation-content';
import { button, expectNoHorizontalOverflow, mockSpeech, openWithProgress } from './helpers';

const a = 'hangul-vowel-a';
const eo = 'hangul-vowel-eo';
const learned = {
  attempts: 1, needsPractice: false, introduced: true, lastPracticedAt: '2026-12-26T01:00:00.000Z',
  reviewDate: '2026-12-27', successes: 1,
};

async function box(locator: Locator) {
  const result = await locator.boundingBox();
  expect(result).not.toBeNull();
  return result!;
}

async function expectTopBar(page: Page, label: string) {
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

async function expectPinned(page: Page, locator: Locator) {
  await expect(locator).toBeInViewport({ ratio: 1 });
  const { y, height } = await box(locator);
  expect(page.viewportSize()!.height - (y + height)).toBeLessThan(48);
}

async function expectHome(page: Page) {
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole('link', { name: '學習', exact: true })).toHaveAttribute('aria-current', 'page');
}

async function openHangul(page: Page, lessonId: string, queue: string[], extra: Partial<HangulSession> = {}, saved: Partial<Progress> = {}) {
  await mockSpeech(page);
  const session: HangulSession = {
    id: 'hangul-session', lessonId, date: '2026-12-27', queue, position: 0, stage: 'question',
    usedHint: false, retry: false, carriedOver: false, selected: null, ...extra,
  };
  await openWithProgress(page, `hangul/${lessonId}`, {
    hangul: { items: { [a]: learned, [eo]: learned }, sessions: { [lessonId]: session }, completedLessonIds: [], attempts: [] },
    ...saved,
  });
}

for (const [name, id] of [['韓文課程', 'vowels'], ['韓文複習', 'review']]) {
  test(`${name}使用共用練習版面，離開和完成後都回到首頁`, async ({ page }) => {
    await openHangul(page, id, [a, eo]);
    await expectTopBar(page, '韓文課程進度');
    await expect(page.getByRole('link', { name: '返回韓文課程列表' })).toHaveCount(0);

    await button(page, '查看提示').click();
    await expect(page.getByText(/提示：/)).toBeVisible();
    await button(page, 'a').click();
    await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('使用了提示');
    await expectPinned(page, button(page, '再練一次'));
    await expectPinned(page, button(page, '下一題'));

    await button(page, '返回首頁').click();
    await expectHome(page);
    await page.goto(`./#/hangul/${id}`);
    await expect(page.getByText('第 2 / 2 題')).toBeVisible();
    await button(page, 'eo').click();
    await button(page, '完成課程').click();
    await expect(page.getByRole('heading', { name: '韓文課程完成' })).toBeVisible();
    await button(page, '回到首頁').click();
    await expectHome(page);
  });
}

const answeredVowels = (count: number) => vowelItems.slice(0, count).map((item) => ({
  itemId: item.id, answer: item.romanization, result: 'correct' as const,
}));

test('母音測驗使用共用練習版面，離開後保留作答', async ({ page }) => {
  await openWithProgress(page, 'assessment', { assessment: { status: 'in-progress', answers: [] } });
  await expectTopBar(page, '測驗進度');
  await expectPinned(page, button(page, '不確定'));
  await button(page, 'a').click();
  await expect(page.getByText('第 2 / 21 題')).toBeVisible();
  await button(page, '返回首頁').click();
  await expectHome(page);
  await page.goto('./#/assessment');
  await expect(page.getByText('第 2 / 21 題')).toBeVisible();
});

for (const [name, finish, heading] of [['完成', 'ui', '母音測驗結果'], ['跳過', '跳過測驗', '已跳過母音測驗']]) {
  test(`${name}母音測驗後可以回到首頁，也可以直接開始旅遊課程`, async ({ page }) => {
    await mockSpeech(page);
    await openWithProgress(page, 'assessment', { assessment: { status: 'in-progress', answers: answeredVowels(20) } });
    await button(page, finish).click();
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await button(page, '回到首頁').click();
    await expectHome(page);
    await page.goto('./#/assessment');
    await button(page, '開始旅遊句子').click();
    await expect(page.getByText('annyeonghaseyo.', { exact: true })).toBeVisible();
  });
}

const vowel = `review-hangul:${a}`;
const hello = 'first-greetings-hello-choice';
const again = 'first-greetings-say-again-choice';

async function openSession(page: Page, lessonId: string, queue: string[], extra: Partial<Session> = {}, saved: Partial<Progress> = {}) {
  await mockSpeech(page);
  const session: Session = {
    id: `session-${lessonId}`, lessonId, date: '2026-12-27', queue, position: 0, stage: 'question',
    usedHint: false, retry: false, lastAttemptId: null, carriedOver: false, includesSpeaking: true, ...extra,
  };
  await openWithProgress(page, `lesson/${lessonId}`, {
    activeSessions: { [lessonId]: session },
    hangul: { items: { [a]: learned }, sessions: {}, completedLessonIds: [], attempts: [] },
    ...saved,
  });
}

function daily(queue: string[], kind: 'review' | 'new' | 'simulation'): Partial<Session> {
  return { daily: { items: Object.fromEntries(queue.map((id) => [id, { kind, seconds: 60 }])), elapsedMs: 0, newSentenceIds: [] } };
}

async function expectCategoryBeside(page: Page, category: string, count: string) {
  const label = await box(page.getByText(category, { exact: true }));
  const position = await box(page.getByText(count, { exact: true }));
  expect(Math.abs(label.y + label.height / 2 - (position.y + position.height / 2))).toBeLessThan(4);
  expect(label.x + label.width).toBeLessThanOrEqual(position.x);
}

test('間隔複習在句子題和韓文題之間切換時版面保持一致', async ({ page }) => {
  await openSession(page, 'due-review', [hello, vowel, again]);
  const before = await expectTopBar(page, '課程進度');
  await button(page, '안녕하세요.').click();
  await button(page, '下一題').click();
  await expect(page.getByText('第 2 / 3 題')).toBeVisible();
  await expect(page.getByText('間隔複習', { exact: true })).toBeVisible();
  expect(await expectTopBar(page, '課程進度')).toEqual(before);
  await button(page, 'a').click();
  await expectPinned(page, button(page, '再練一次'));
  await button(page, '下一題').click();
  await expect(page.getByText('第 3 / 3 題')).toBeVisible();
  expect(await expectTopBar(page, '課程進度')).toEqual(before);
});

test('每日練習中的韓文題使用共用練習版面並顯示精簡的類別標籤', async ({ page }) => {
  await openSession(page, 'daily-practice', [vowel, hello], { stage: 'demo', ...daily([vowel, hello], 'new') });
  await expectTopBar(page, '課程進度');
  await expectCategoryBeside(page, '新內容 · 韓文拼讀', '第 1 / 2 題');
  await expectPinned(page, button(page, '開始作答'));
  await button(page, '開始作答').click();
  await button(page, 'a').click();
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('答對了');
  await expectPinned(page, button(page, '下一題'));
  await button(page, '返回首頁').click();
  await expectHome(page);
});

const script = simulationScripts('greetings-dialogue-1')[0];
const turns = script.turns.map((turn) => turn.id);
const simulation = { scriptId: script.id, attemptIds: [] };
const unlocked = { completedLessonIds: ['first-greetings'] };
const partner = (page: Page) => page.getByRole('region', { name: '對方的回應' });

async function expectProminentReplay(page: Page) {
  const replay = await box(partner(page).getByRole('button', { name: '慢速朗讀' }));
  const other = await box(partner(page).getByRole('button', { name: '正常朗讀' }));
  expect(replay.width * replay.height).toBeGreaterThan(1.8 * other.width * other.height);
}

test('對話模擬使用共用練習版面，並有一個明顯的播放按鈕', async ({ page }) => {
  await openSession(page, 'simulation-greetings-dialogue-1', turns, { position: 1, simulation }, unlocked);
  await expectTopBar(page, '對話模擬進度');
  await expect(page.getByText('對話模擬 · 初次見面', { exact: true })).toBeVisible();
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  expect((await box(button(page, '播放對方的韓語'))).height).toBeGreaterThanOrEqual(72);
  await button(page, '播放對方的韓語').click();
  await expectProminentReplay(page);
  await expectPinned(page, button(page, '顯示答案'));

  await button(page, '顯示答案').click();
  await button(page, '順利說出').click();
  await expectPinned(page, button(page, '下一回合'));
  await button(page, '返回首頁').click();
  await expectHome(page);

  await page.goto('./#/lesson/simulation-greetings-dialogue-1');
  await expect(page.getByText('第 3 / 3 回合')).toBeVisible();
  await button(page, '播放對方的韓語').click();
  await button(page, '顯示答案').click();
  await button(page, '順利說出').click();
  await button(page, '下一回合').click();
  await expect(page.getByText('對話結尾')).toBeVisible();
  await button(page, '完成對話模擬').click();
  await expect(page.getByRole('heading', { name: '對話模擬完成' })).toBeVisible();
  await button(page, '回到首頁').click();
  await expectHome(page);
});

test('每日練習中的對話模擬回合使用共用練習版面，並保留類別和對話名稱', async ({ page }) => {
  await openSession(page, 'daily-practice', turns, { position: 1, simulation, ...daily(turns, 'simulation') }, unlocked);
  await expectTopBar(page, '對話模擬進度');
  await expectCategoryBeside(page, '總複習 · 對話模擬', '第 2 / 3 回合');
  await expect(page.getByText('初次見面', { exact: true })).toBeVisible();
  await button(page, '播放對方的韓語').click();
  await expectProminentReplay(page);
  await expectPinned(page, button(page, '顯示答案'));
});

const fontSize = (locator: Locator) => locator.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));

test('韓文字母在示範和題目中都以大字呈現', async ({ page }) => {
  await openHangul(page, 'vowels', [a], { stage: 'demo' });
  expect(await fontSize(page.getByRole('region', { name: '韓文示範' }).getByText('ㅏ', { exact: true }))).toBeGreaterThanOrEqual(56);
  await button(page, '開始作答').click();
  expect(await fontSize(page.getByLabel('題目韓文'))).toBeGreaterThanOrEqual(56);
});

async function expectClearOfActions(page: Page, content: Locator, action: Locator, bottomAction = action) {
  await expectNoHorizontalOverflow(page);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expectPinned(page, bottomAction);
  const { y, height } = await box(content);
  expect(y + height).toBeLessThanOrEqual((await box(action)).y);
}

test.describe('小型手機畫面', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
  });

  test('韓文連音題的內容不會被固定操作列遮住', async ({ page }) => {
    await openHangul(page, 'liaison', ['hangul-liaison-korean', 'hangul-liaison-water'], { stage: 'demo' });
    await expectTopBar(page, '韓文課程進度');
    await expectClearOfActions(page, page.getByRole('region', { name: '韓文示範' }), button(page, '開始作答'));
    await button(page, '開始作答').click();
    await expectNoHorizontalOverflow(page);
    await button(page, '한구거를 배워요.').click();
    await expectClearOfActions(page, page.getByRole('region', { name: '作答回饋' }), button(page, '下一題'));
  });

  test('母音測驗的內容不會被固定操作列遮住', async ({ page }) => {
    await openWithProgress(page, 'assessment', { assessment: { status: 'in-progress', answers: answeredVowels(20) } });
    await expectTopBar(page, '測驗進度');
    await expectClearOfActions(page, page.getByRole('group', { name: '答案選項' }), button(page, '不確定'));
    await button(page, 'ui').click();
    await expectClearOfActions(page, page.getByText('您現在可以開始旅遊句子，或繼續學習韓文拼讀。'), button(page, '回到首頁'), button(page, '開始旅遊句子'));
  });

  test('對話模擬的內容不會被固定操作列遮住', async ({ page }) => {
    await openSession(page, 'daily-practice', turns, { position: 1, simulation, ...daily(turns, 'simulation') }, unlocked);
    await expectTopBar(page, '對話模擬進度');
    await button(page, '播放對方的韓語').click();
    await button(page, '顯示答案').click();
    await button(page, '順利說出').click();
    await expectClearOfActions(page, page.getByRole('region', { name: '作答回饋' }), button(page, '下一回合'));
  });
});
