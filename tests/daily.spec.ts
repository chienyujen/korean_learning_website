import { expect, test, type Page } from '@playwright/test';
import { openBasicScenario } from './helpers';
import { course, listeningLessons } from '../src/content';
import { hangulItems } from '../src/hangul-content';

function at(day: number, time = '10:00:00') {
  const date = new Date(Date.UTC(2026, 11, 27 + day));
  return new Date(`${date.toISOString().slice(0, 10)}T${time}+08:00`);
}

async function setup(page: Page) {
  await page.clock.install({ time: at(0) });
  await page.addInitScript(() => {
    const synth = Object.assign(new EventTarget(), {
      speaking: false,
      pending: false,
      getVoices: () => [{ name: 'Yuna', lang: 'ko-KR' }],
      cancel: () => {},
      speak: (utterance: SpeechSynthesisUtterance) => {
        setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 0);
      },
    });
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        text: string;
        constructor(text: string) { this.text = text; }
      },
      configurable: true,
    });
  });
  await page.goto('./');
}

async function setDay(page: Page, day: number) {
  await page.clock.setSystemTime(at(day));
  await page.goto('./#/');
  await page.reload();
}

const today = (page: Page) => page.getByRole('region', { name: '今日任務', exact: true });
const feedback = (page: Page) => page.getByRole('region', { name: '作答回饋' });

async function home(page: Page) {
  await page.getByRole('link', { name: /旅遊韓語/ }).click();
  await expect(page.getByRole('heading', { name: '旅遊韓語練習' })).toBeVisible();
}

interface StepOptions {
  wrong?: boolean;
  advance?: boolean;
}

// Answer the visible question as a learner would, using only what is on screen.
async function answer(page: Page, options: StepOptions = {}) {
  await expect(page.locator('main h1')).toBeVisible();
  const category = (await page.locator('.daily-category').count())
    ? (await page.locator('.daily-category').innerText()).trim()
    : '';
  const heading = (await page.locator('main h1').innerText()).trim();
  let label = heading;

  if (await page.getByRole('button', { name: '開始作答' }).isVisible()) {
    label = (await page.locator('.demonstration .korean').innerText()).trim();
    await page.getByRole('button', { name: '開始作答' }).click();
  }

  const hangulOptions = page.getByRole('group', { name: '答案選項' });
  if (await hangulOptions.isVisible()) {
    const prompt = (await page.locator('main .lead').innerText()).trim();
    const question = page.getByLabel('題目韓文');
    const korean = (await question.count()) ? (await question.innerText()).trim() : undefined;
    const item = hangulItems.find((entry) => entry.prompt === prompt && entry.question === korean &&
      entry.goal === heading);
    if (!item) throw new Error(`Unknown Hangul question: ${heading} / ${prompt} / ${korean}`);
    label = item.korean;
    const selected = options.wrong ? item.options.find((option) => option.label !== item.answer)!.label : item.answer;
    await hangulOptions.getByRole('button', { name: selected, exact: true }).click();
  } else if (await page.getByRole('button', { name: '顯示答案' }).isVisible()) {
    const exercise = course.lessons.flatMap((lesson) => lesson.exercises)
      .find((entry) => entry.type === 'speaking' && entry.goal === heading)!;
    label = course.sentences.find((sentence) => sentence.id === exercise.sentenceId)!.korean;
    await page.getByRole('button', { name: '顯示答案' }).click();
    await page.getByRole('button', { name: options.wrong ? '說不出來' : '順利說出', exact: true }).click();
  } else if (await page.getByRole('button', { name: '播放聽力' }).isVisible()) {
    const buttons = page.locator('.choices button');
    const texts = await buttons.allInnerTexts();
    // The current listening question is identified through the saved session only to choose the answer.
    const exerciseId = await currentExerciseId(page);
    const exercise = listeningLessons.flatMap((lesson) => lesson.exercises).find((entry) => entry.id === exerciseId)!;
    const correct = course.sentences.find((sentence) => sentence.id === (exercise.correctOptionId ?? exercise.sentenceId))!;
    label = course.sentences.find((sentence) => sentence.id === exercise.sentenceId)!.korean;
    await page.getByRole('button', { name: '播放聽力' }).click();
    const index = texts.findIndex((text) =>
      exercise.listeningKind === 'response' ? text.includes(correct.korean) : text.trim() === correct.chinese,
    );
    await buttons.nth(options.wrong ? (index + 1) % texts.length : index).click();
  } else if (await page.getByRole('button', { name: '確認答案' }).isVisible()) {
    const sentence = course.sentences.find((entry) =>
      heading === `排列「${entry.chinese.replace('。', '')}」`)!;
    label = sentence.korean;
    const words = options.wrong ? [...sentence.words].reverse() : sentence.words;
    for (const word of words) {
      await page.getByRole('group', { name: '可選詞語' })
        .getByRole('button', { name: word.korean, exact: true }).first().click();
    }
    await page.getByRole('button', { name: '確認答案' }).click();
  } else if (heading === '閱讀韓語並選出意思') {
    label = (await page.locator('.demonstration .korean').innerText()).trim();
    const sentence = course.sentences.find((entry) => entry.korean === label)!;
    const buttons = page.locator('.choices button');
    if (options.wrong) await buttons.filter({ hasNotText: sentence.chinese }).first().click();
    else await page.getByRole('button', { name: sentence.chinese, exact: true }).click();
  } else {
    const exercise = course.lessons.flatMap((lesson) => lesson.exercises)
      .find((entry) => entry.type === 'choice' && entry.goal === heading);
    if (!exercise) throw new Error(`Unknown question: ${heading}`);
    const sentence = course.sentences.find((entry) => entry.id === exercise.sentenceId)!;
    label = sentence.korean;
    const selected = options.wrong
      ? course.sentences.find((entry) => entry.id === exercise.optionIds!.find((id) => id !== sentence.id))!
      : sentence;
    await page.locator('.choices').getByRole('button').filter({ hasText: selected.korean }).first().click();
  }

  await expect(feedback(page)).toBeVisible();
  if (options.advance !== false) {
    await page.getByRole('button', { name: /^(下一題|完成課程|完成複習|完成每日練習|完成加練)$/ }).click();
  }
  return { category, label, heading };
}

async function currentExerciseId(page: Page): Promise<string> {
  return page.evaluate(() => {
    const progress = JSON.parse(localStorage.getItem('korean-learning-progress')!);
    const id = location.hash.replace('#/lesson/', '');
    const session = progress.activeSessions[id];
    return session.queue[session.position];
  });
}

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
  await expect(summary).toContainText('新句子：5 句');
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

  await page.getByRole('link', { name: '開啟韓文課程' }).click();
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
  await expect(page.getByRole('region', { name: '待加強句子' })).toContainText('您好');
  await expect(page.getByText('連續學習 0 天')).toBeVisible();

  await page.getByRole('button', { name: '開始今日練習' }).click();
  await expect(page.getByText('第 1 / 15 題')).toBeVisible();
  const steps = await finish(page);
  expect(steps).toHaveLength(15);
  expect(steps.slice(0, 2).every((step) => step.category.startsWith('複習'))).toBe(true);
  expect(steps.filter((step) => step.category.startsWith('新內容')).map((step) => step.heading))
    .not.toContain('選出正確的問候語');

  const checkLayout = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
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
