import { answerVisibleQuestion, type StepOptions } from './practice-helper';
import { savedProgress } from './helpers';
import { expectNoHorizontalOverflow } from './helpers';
import { mockSpeech } from './helpers';
import { expect, test, type Page } from '@playwright/test';
import { course, listeningLessons } from '../src/content';
import type { Attempt, Progress } from '../src/progress';

type AudioState = { spoken: string[] };

async function setup(page: Page, date: string, progress?: Progress) {
  await page.clock.install({ time: new Date(date.includes('T') ? date : `${date}T10:00:00+08:00`) });
  await mockSpeech(page, { objectState: '__audio' });
  await page.goto('./');
  if (progress) {
    await page.evaluate((value) => localStorage.setItem('korean-learning-progress', JSON.stringify(value)), progress);
    await page.reload();
  }
}

async function setTime(page: Page, date: string, reload = true) {
  await page.clock.setSystemTime(new Date(date.includes('T') ? date : `${date}T10:00:00+08:00`));
  if (reload) {
    await page.goto('./#/');
    await page.reload();
  } else {
    await page.clock.runFor(1000);
  }
}

function blank(): Progress {
  return savedProgress({ assessment: { status: 'skipped', completedAt: '2027-03-20T01:00:00.000Z' }, favorites: ['hello'] });
}

function learn(
  progress: Progress,
  sentenceId: string,
  options: { date?: string; rating?: 'fluent' | 'hesitant' | 'unable' } = {},
) {
  const date = options.date ?? '2027-03-25';
  const exercise = [...course.lessons, ...listeningLessons].flatMap((lesson) => lesson.exercises)
    .find((item) => item.sentenceId === sentenceId && (item.type === 'speaking' || item.type === 'listening'))!;
  const rating = options.rating ?? 'fluent';
  const correct = rating === 'fluent';
  const answeredAt = new Date(`${date}T09:00:00+08:00`).toISOString();
  const attempt: Attempt = {
    id: `saved-${progress.attempts.length}`,
    sessionId: 'saved-session',
    lessonId: exercise.type === 'listening' ? 'first-greetings-listening' : 'first-greetings',
    exerciseId: exercise.id,
    itemId: sentenceId,
    type: exercise.type,
    answer: '',
    correct,
    usedHint: false,
    retry: false,
    needsPractice: !correct,
    answeredAt,
    date,
    independentSuccess: correct,
    ...(exercise.type === 'speaking' ? { speakingRating: rating } : { relatedSentenceId: exercise.relatedSentenceId }),
  };
  progress.attempts.push(attempt);
  progress.itemProgress[sentenceId] = {
    attempts: (progress.itemProgress[sentenceId]?.attempts ?? 0) + 1,
    needsPractice: !correct,
    lastPracticedAt: answeredAt,
  };
  if (!progress.introducedSentenceIds.includes(sentenceId)) progress.introducedSentenceIds.push(sentenceId);
  if (!progress.studyDates.includes(date)) progress.studyDates.push(date);
}

function learnHangul(progress: Progress, id: string, needsPractice = false) {
  progress.hangul ??= { items: {}, sessions: {}, completedLessonIds: [], attempts: [] };
  progress.hangul.items[id] = {
    attempts: 1,
    needsPractice,
    introduced: true,
    lastPracticedAt: '2027-03-25T01:00:00.000Z',
    reviewDate: '2027-03-26',
    successes: needsPractice ? 0 : 1,
  };
}

function completedDialogue(): Progress {
  const progress = blank();
  for (const id of ['hello', 'say-again', 'say-slowly']) learn(progress, id);
  progress.completedLessonIds = ['first-greetings'];
  return progress;
}

const today = (page: Page) => page.getByRole('region', { name: '今日任務', exact: true });
const saved = (page: Page): Promise<Progress> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('korean-learning-progress')!));
const spoken = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { __audio: AudioState }).__audio.spoken);

async function home(page: Page) {
  await page.getByRole('button', { name: '返回首頁', exact: true }).click();
  await expect(page.getByRole('heading', { name: '旅遊韓語練習' })).toBeVisible();
}

interface Step {
  category: string;
  label: string;
  dialogue?: string;
}

async function step(page: Page, options: StepOptions = {}): Promise<Step> {
  const { category, label, dialogue } = await answerVisibleQuestion(page, options, { finalWeek: true, spoken });
  return { category, label, ...(dialogue ? { dialogue } : {}) };
}

async function finish(page: Page, checkLayout = false): Promise<Step[]> {
  const steps: Step[] = [];
  for (let i = 0; i < 80; i++) {
    await expect(page.locator('main h1')).toBeVisible();
    let heading = await page.locator('main h1').innerText();
    if (heading === '對話模擬完成') {
      if (checkLayout) await expectNoHorizontalOverflow(page);
      await page.getByRole('button', { name: /^繼續(每日練習|加練)$/ }).click();
      await expect(page.getByRole('heading', { name: '對話模擬完成', exact: true })).toHaveCount(0);
      heading = await page.locator('main h1').innerText();
    }
    if (heading === '每日練習完成' || heading === '加練完成') return steps;
    if (checkLayout) await expectNoHorizontalOverflow(page);
    steps.push(await step(page));
  }
  throw new Error('Practice did not finish');
}

function expectOnlyReview(steps: Step[]) {
  expect(steps.length).toBeGreaterThan(0);
  for (const item of steps) {
    expect(item.category).toMatch(/^(複習 · (旅遊句子|韓文拼讀)|總複習 · 對話模擬)$/);
  }
}

test('3 月 26 日開始總複習，包含已學對話的完整模擬', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 320, height: 568 });
  await setup(page, '2027-03-25T23:59:00+08:00', completedDialogue());
  await expect(today(page)).toContainText('新內容');
  await expect(today(page)).not.toContainText('出發前總複習');

  await setTime(page, '2027-03-26T00:00:00+08:00', false);
  await expect(today(page)).toContainText('出發前總複習');
  await expect(today(page)).toContainText('對話模擬');
  await expect(today(page)).not.toContainText('新內容');
  await expectNoHorizontalOverflow(page);

  await page.getByRole('button', { name: '開始今日練習' }).click();
  const steps = await finish(page, true);
  expectOnlyReview(steps);
  expect(steps.filter((item) => item.category.startsWith('複習')).map((item) => item.label))
    .toEqual(['안녕하세요.', '다시 한번 말해 주세요.', '천천히 말해 주세요.']);
  expect(steps.filter((item) => item.dialogue)).toEqual([
    { category: '總複習 · 對話模擬', label: '안녕하세요.', dialogue: '初次見面' },
    { category: '總複習 · 對話模擬', label: '다시 한번 말해 주세요.', dialogue: '初次見面' },
    { category: '總複習 · 對話模擬', label: '천천히 말해 주세요.', dialogue: '初次見面' },
    { category: '總複習 · 對話模擬', label: '對方的最後回應', dialogue: '初次見面' },
  ]);
  await expect(page.getByRole('region', { name: '練習總結' })).toContainText('新句子：0 句');
  await expect(page.getByRole('button', { name: '加練新內容' })).toHaveCount(0);
  await page.getByRole('button', { name: '加練總複習' }).click();
  const extra = await finish(page, true);
  expectOnlyReview(extra);
  expect(extra.filter((item) => item.dialogue).map((item) => item.label))
    .toEqual(['안녕하세요.', '천천히 말해 주세요.', '다시 한번 말해 주세요.', '對方的最後回應']);
  await home(page);
  await expect(today(page)).toContainText('今天的加練已完成');
});

for (const date of ['2027-03-26', '2027-04-01']) {
  test(`${date} 尚未學習任何內容時說明無法安排總複習`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await setup(page, date);
    await expect(today(page)).toContainText('您還沒有學過任何內容');
    await expect(today(page)).toContainText('自由選擇');
    await expect(today(page)).not.toContainText('新內容約');
    await expect(page.getByRole('button', { name: '開始今日練習' })).toBeDisabled();
    await expectNoHorizontalOverflow(page);
    await page.reload();
    await expect(today(page)).toContainText('您還沒有學過任何內容');
  });
}

test('4 月 1 日優先複習較弱的核心句子，未學完的對話不安排模擬', async ({ page }) => {
  test.setTimeout(90000);
  const progress = blank();
  learnHangul(progress, 'hangul-vowel-a');
  learnHangul(progress, 'hangul-vowel-eo', true);
  learn(progress, 'partner-hello', { date: '2027-03-31', rating: 'unable' });
  learn(progress, 'hello', { date: '2027-03-31' });
  learn(progress, 'from-taiwan', { date: '2027-03-31' });
  learn(progress, 'say-slowly', { date: '2027-03-31', rating: 'hesitant' });
  progress.introducedSentenceIds.push('partner-okay');
  progress.introducedDates = { 'partner-okay': '2027-03-31' };
  await setup(page, '2027-04-01T23:30:00+08:00', progress);

  await expect(today(page)).toContainText('出發前總複習');
  await expect(today(page)).toContainText('完成一段對話的初次學習後');
  await page.getByRole('button', { name: '開始今日練習' }).click();
  const steps = await finish(page);
  expectOnlyReview(steps);
  expect(steps.some((item) => item.dialogue)).toBe(false);
  expect(steps.slice(0, 3).map((item) => item.label))
    .toEqual(['천천히 말해 주세요.', '안녕하세요.', '저는 대만에서 왔어요.']);
  expect(steps.slice(3).map((item) => item.label).sort())
    .toEqual(['ㅏ', 'ㅓ', '안녕하세요. 만나서 반가워요.'].sort());
  expect(steps.at(-1)?.label).toBe('ㅏ');

  await page.getByRole('button', { name: '加練總複習' }).click();
  const extra = await finish(page);
  expectOnlyReview(extra);
  expect(extra.some((item) => item.dialogue)).toBe(false);
  expect(extra.map((item) => item.label)).not.toContain('네, 천천히 말할게요.');
  expect(new Set(extra.map((item) => item.label)).size).toBe(6);

  await setTime(page, '2027-04-02');
  await expect(today(page)).not.toContainText('出發前總複習');
  await expect(today(page)).toContainText('新內容');
});

test('只學過韓文或一個句子時，只複習已學內容', async ({ page }) => {
  const progress = blank();
  learnHangul(progress, 'hangul-vowel-a');
  await setup(page, '2027-03-28', progress);
  await page.getByRole('button', { name: '開始今日練習' }).click();
  const steps = await finish(page);
  expect(steps.map((item) => [item.category, item.label])).toEqual([['複習 · 韓文拼讀', 'ㅏ']]);

  await home(page);
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await step(page);
  await home(page);
  await setTime(page, '2027-03-29');
  await page.getByRole('button', { name: '開始今日練習' }).click();
  const next = await finish(page);
  expect(next.map((item) => [item.category, item.label])).toEqual([
    ['複習 · 旅遊句子', '안녕하세요.'],
    ['複習 · 韓文拼讀', 'ㅏ'],
  ]);
});

test('靜音總複習延後口說與聽力，恢復聲音後補做', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 320, height: 568 });
  const progress = completedDialogue();
  learn(progress, 'partner-hello');
  progress.settings.silentMode = true;
  await setup(page, '2027-04-01', progress);

  await page.getByRole('button', { name: '開始今日練習' }).click();
  await expect(page.getByText('靜音模式 · 閱讀選擇', { exact: true })).toBeVisible();
  const first = await step(page);
  expect(first.label).toBe('안녕하세요.');

  // Resume in the middle of the dialogue simulation.
  for (let i = 0; i < 3; i++) await step(page);
  await expect(page.locator('.daily-category')).toHaveText('總複習 · 對話模擬');
  await step(page);
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  await page.reload();
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  await expect(page.getByRole('region', { name: '對方的回應' })).toContainText('안녕하세요. 만나서 반가워요.');
  await expectNoHorizontalOverflow(page);

  const rest = await finish(page, true);
  expectOnlyReview(rest);
  expect(rest.filter((item) => item.dialogue).map((item) => item.label))
    .toEqual(['다시 한번 말해 주세요.', '천천히 말해 주세요.', '對方的最後回應']);
  expect(await spoken(page)).toEqual([]);

  await home(page);
  await page.getByRole('link', { name: '複習', exact: true }).click();
  await expect(page.getByRole('region', { name: '延後的練習' })).toContainText('關閉靜音模式後');
  const reviews = page.getByRole('region', { name: '間隔複習', exact: true });
  await expect(reviews.getByRole('listitem').filter({ has: page.getByText('您好', { exact: true }) }))
    .toContainText('成功口說 1 天');
  await page.getByRole('button', { name: '靜音模式' }).click();
  await page.getByRole('link', { name: '學習', exact: true }).click();
  await page.getByRole('button', { name: '加練總複習' }).click();
  await expect(page.getByRole('heading', { name: '說出「您好」' })).toBeVisible();
  await expect(page.getByRole('button', { name: '顯示答案' })).toBeVisible();
  const extra = await finish(page);
  expectOnlyReview(extra);
  await home(page);
  await page.getByRole('link', { name: '複習', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: '複習', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: '延後的練習' })).toHaveCount(0);
});

test('3 月 25 日未完成的練習保留答案，隔天改為總複習', async ({ page }) => {
  test.setTimeout(90000);
  await setup(page, '2027-03-25T23:50:00+08:00');
  await page.getByRole('button', { name: '開始今日練習' }).click();
  await expect(page.locator('.daily-category')).toHaveText('新內容 · 韓文拼讀');
  const previous = await step(page);
  await expect(page.locator('.daily-category')).toHaveText('新內容 · 旅遊句子');
  const sentence = await step(page, { advance: false });
  expect(sentence.label).toBe('안녕하세요.');

  await setTime(page, '2027-03-26T00:00:01+08:00', false);
  await expect(page.getByRole('heading', { name: '開始新一天的練習' })).toBeVisible();
  await expect(page.getByText('先前完成的作答已保留。今天會安排新的每日練習。')).toBeVisible();
  await page.getByRole('button', { name: '開始今日練習' }).click();
  await expect(page.locator('.daily-category')).toContainText('複習');
  await expect(page.getByText('第 1 / 2 題')).toBeVisible();

  const current = await step(page, { advance: false });
  expect(current.label).toBe('안녕하세요.');
  await home(page);
  await page.reload();
  await page.getByRole('button', { name: '繼續今日練習' }).click();
  const rest = await finish(page);
  expectOnlyReview(rest);
  expect(rest.map((item) => item.label)).toEqual([previous.label]);

  await home(page);
  await expect(page.getByText('連續學習 2 天')).toBeVisible();
  await expect(page.getByRole('region', { name: '旅遊情境掌握程度' })).toContainText('已學習 1 句');
  const progress = await saved(page);
  expect(progress.attempts.filter((item) => item.date === '2027-03-25').map((item) => item.itemId))
    .toEqual(['hello']);
  expect(progress.hangul?.attempts.filter((item) => item.date === '2027-03-25')).toHaveLength(1);
});

test('對話模擬中答錯會在該段對話結束後重練', async ({ page }) => {
  test.setTimeout(90000);
  const progress = completedDialogue();
  learnHangul(progress, 'hangul-vowel-a');
  await setup(page, '2027-03-30', progress);
  await page.getByRole('button', { name: '開始今日練習' }).click();
  for (let i = 0; i < 3; i++) await step(page);

  // A failed review must not interrupt the following dialogue.
  const failed = await step(page, { wrong: true });
  expect(failed.category).toBe('複習 · 韓文拼讀');
  await expect(page.locator('.daily-category')).toHaveText('總複習 · 對話模擬');
  const dialogue = [await step(page, { wrong: true })];
  for (let i = 0; i < 5; i++) {
    if ((await page.locator('main h1').innerText()) === '對話模擬完成') {
      await page.getByRole('button', { name: '繼續每日練習' }).click();
    }
    if ((await page.locator('main h1').innerText()) === '每日練習完成') break;
    dialogue.push(await step(page));
  }
  await expect(page.getByRole('heading', { name: '每日練習完成' })).toBeVisible();
  expect(dialogue.map((item) => item.label)).toEqual([
    '안녕하세요.',
    '다시 한번 말해 주세요.',
    '천천히 말해 주세요.',
    '對方的最後回應',
    '안녕하세요.',
    'ㅏ',
  ]);
});
