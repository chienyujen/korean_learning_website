import { openBasicScenario } from './helpers';
import { expect, test, type Page } from '@playwright/test';

type Rating = '順利說出' | '猶豫後說出' | '說不出來';

function at(day: number, time = '10:00:00') {
  const date = new Date(Date.UTC(2026, 11, 27 + day));
  return new Date(`${date.toISOString().slice(0, 10)}T${time}+08:00`);
}

async function setup(page: Page, sentences = ['hello']) {
  await page.clock.install({ time: at(0) });
  await page.addInitScript(() => {
    const state = { autoEnd: true, current: null as SpeechSynthesisUtterance | null };
    Object.defineProperty(window, '__reviewAudio', { value: state });
    const synth = Object.assign(new EventTarget(), {
      speaking: false,
      pending: false,
      getVoices: () => [{ name: 'Yuna', lang: 'ko-KR' }],
      cancel: () => {},
      speak: (utterance: SpeechSynthesisUtterance) => {
        state.current = utterance;
        if (state.autoEnd) setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 0);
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
  await page.evaluate((ids) => {
    localStorage.setItem('korean-learning-progress', JSON.stringify({
      version: 1,
      assessment: { status: 'skipped', completedAt: '2026-12-27T01:00:00.000Z' },
      itemProgress: {},
      attempts: [],
      favorites: ['hello'],
      settings: { speechSpeed: 'normal' },
      studyDates: [],
      introducedSentenceIds: ids,
      completedLessonIds: [],
      activeSessions: {
        'first-greetings': {
          id: 'existing-session',
          lessonId: 'first-greetings',
          date: '2026-12-27',
          queue: ids.map((id) => `first-greetings-${id}-speaking`),
          position: 0,
          stage: 'question',
          usedHint: false,
          retry: false,
          lastAttemptId: null,
          carriedOver: false,
          includesSpeaking: true,
        },
      },
    }));
  }, sentences);
  await page.reload();
}

async function setDay(page: Page, day: number) {
  await page.clock.setSystemTime(at(day));
  await page.goto('./#/');
  await page.reload();
}

async function speak(page: Page, rating: Rating = '順利說出') {
  await page.getByRole('button', { name: '顯示答案' }).click();
  await page.getByRole('button', { name: rating, exact: true }).click();
}

async function next(page: Page) {
  await page.getByRole('button', { name: /^(下一題|完成課程|完成複習)$/ }).click();
}

const review = (page: Page) => page.getByRole('region', { name: '間隔複習', exact: true });
const sentenceCard = (page: Page, chinese = '您好') =>
  review(page).getByRole('listitem').filter({ has: page.getByText(chinese, { exact: true }) });

test('同一句完成兩次回想後開始計時，超時仍可完成並暫停於隱藏頁面', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: '繼續練習' }).click();
  await expect(page.getByRole('timer')).toHaveCount(0);
  await speak(page);
  await page.getByRole('button', { name: '完成課程' }).click();
  await page.getByRole('button', { name: '回到首頁' }).click();

  await setDay(page, 1);
  await review(page).getByRole('button', { name: '開始到期複習' }).click();
  await expect(page.getByRole('heading', { name: '說出「您好」' })).toBeVisible();
  await expect(page.getByRole('timer')).toHaveCount(0);
  await speak(page);
  await next(page);
  await page.getByRole('button', { name: '回到首頁' }).click();

  await setDay(page, 4);
  await review(page).getByRole('button', { name: '開始到期複習' }).click();
  const timer = page.getByRole('timer');
  await expect(timer).toContainText('15');
  await page.clock.runFor(10000);

  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(30000);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(timer).toContainText('5');
  await expect(page.getByText(/已達 15 秒/)).toHaveCount(0);

  await page.clock.runFor(5500);
  await expect(page.getByText(/已達 15 秒/)).toBeVisible();
  await speak(page, '順利說出');
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('超過 15 秒');
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('2027-01-01');
  await next(page);
  await page.getByRole('button', { name: '回到首頁' }).click();
  await expect(sentenceCard(page)).toContainText('成功口說 2 天');
});

const feedback = (page: Page) => page.getByRole('region', { name: '作答回饋' });

async function home(page: Page) {
  await page.getByRole('button', { name: '返回首頁' }).click();
  await expect(page.getByRole('heading', { name: '旅遊韓語練習' })).toBeVisible();
}

async function startReview(page: Page) {
  await review(page).getByRole('button', { name: /^(開始|繼續)到期複習$/ }).click();
}

async function skipListening(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  if (await page.getByRole('heading', { name: '聽懂對方的意思' }).isVisible()) {
    await listenHello(page);
    await next(page);
  }
  await expect(page.getByRole('heading', { name: '說出「您好」' })).toBeVisible();
}

async function listenHello(page: Page, answer = '您好。很高興見到您。', hint = false) {
  await page.getByRole('button', { name: /^(播放聽力|重播聽力)$/ }).click();
  if (hint) await page.getByRole('button', { name: '查看羅馬拼音' }).click();
  await page.getByRole('button', { name: answer, exact: true }).click();
}

test('不同日期成功口說並通過對應聽力後掌握句子，失敗會取消掌握', async ({ page }) => {
  test.setTimeout(60000);
  await setup(page);
  await page.getByRole('button', { name: '繼續練習' }).click();
  await speak(page);
  await expect(feedback(page)).toContainText('下一次複習：2026-12-28');
  await page.getByRole('button', { name: '再練一次', exact: true }).click();
  await speak(page);
  await next(page);
  await home(page);
  await expect(sentenceCard(page)).toContainText('成功口說 1 天');

  // Repeating the whole lesson on the same day still counts as one successful day.
  await page.getByRole('button', { name: '再練一次整堂課' }).click();
  await page.getByRole('button', { name: '안녕하세요.', exact: true }).click();
  await home(page);

  await setDay(page, 1);
  await startReview(page);
  await expect(page.getByRole('heading', { name: '說出「您好」' })).toBeVisible();
  await page.clock.runFor(14000);
  await speak(page);
  await expect(feedback(page)).toContainText('下一次複習：2026-12-31');
  await next(page);
  await home(page);

  await setDay(page, 3);
  await expect(review(page).getByRole('button', { name: '開始到期複習' })).toHaveCount(0);

  await setDay(page, 4);
  await startReview(page);
  await expect(page.getByRole('timer')).toBeVisible();
  await page.clock.runFor(5000);
  await page.getByRole('button', { name: '顯示答案' }).click();
  await page.clock.runFor(20000);
  await page.getByRole('button', { name: '順利說出' }).click();
  await expect(feedback(page)).toContainText('下一次複習：2027-01-07');
  await next(page);
  await home(page);
  await expect(sentenceCard(page)).toContainText('成功口說 3 天');
  await expect(sentenceCard(page)).not.toContainText('已掌握');

  await openBasicScenario(page);
  await page.getByRole('region', { name: '聽力練習', exact: true }).getByRole('button', { name: '開始聽力練習' }).click();
  await listenHello(page, '您好。很高興見到您。', true);
  await page.getByRole('button', { name: '再練一次', exact: true }).click();
  await listenHello(page);
  await home(page);
  await expect(sentenceCard(page)).not.toContainText('已掌握');

  await setDay(page, 5);
  await startReview(page);
  await expect(page.getByRole('heading', { name: '聽懂對方的意思' })).toBeVisible();
  await listenHello(page);
  await next(page);
  await home(page);
  await expect(sentenceCard(page)).toContainText('已掌握');

  await setDay(page, 6);
  await startReview(page);
  await listenHello(page);
  await next(page);
  await home(page);

  await setDay(page, 11);
  await startReview(page);
  await expect(page.getByRole('heading', { name: '聽懂對方的意思' })).toBeVisible();
  await listenHello(page);
  await next(page);
  await expect(page.getByRole('heading', { name: '說出「您好」' })).toBeVisible();
  await speak(page);
  await expect(feedback(page)).toContainText('下一次複習：2027-01-21');
  await expect(feedback(page)).toContainText('已掌握這句話');
  await next(page);
  await home(page);

  // Hesitation and hints preserve mastery and bring the review forward.
  await setDay(page, 25);
  await startReview(page);
  await skipListening(page);
  await speak(page, '猶豫後說出');
  await expect(feedback(page)).toContainText('下一次複習：2027-01-22');
  await next(page);
  await home(page);
  await expect(sentenceCard(page)).toContainText('已掌握');

  await setDay(page, 26);
  await startReview(page);
  await skipListening(page);
  await page.getByRole('button', { name: '查看羅馬拼音' }).click();
  await speak(page);
  await expect(feedback(page)).toContainText('下一次複習：2027-01-23');
  await next(page);
  await home(page);
  await expect(sentenceCard(page)).toContainText('已掌握');

  await setDay(page, 27);
  await startReview(page);
  await skipListening(page);
  await expect(page.getByRole('heading', { name: '說出「您好」' })).toBeVisible();
  await speak(page, '說不出來');
  await expect(feedback(page)).toContainText('下一次複習：2027-01-24');
  await expect(feedback(page)).toContainText('這句話會在本次練習稍後再次出現。');
  await next(page);
  await expect(page.getByText('口說回想 · 再練一次', { exact: true })).toBeVisible();
  await speak(page);
  await next(page);
  await home(page);
  await page.reload();
  await expect(sentenceCard(page)).not.toContainText('已掌握');
  await expect(sentenceCard(page)).toContainText('成功口說 4 天');
  await expect(sentenceCard(page)).toContainText('複習日期：2027-01-24');

  await setDay(page, 28);
  await startReview(page);
  await skipListening(page);
  await speak(page);
  await expect(feedback(page)).toContainText('下一次複習：2027-01-25');
  await next(page);
  await home(page);
  await expect(sentenceCard(page)).toContainText('已掌握');
});

test('反應較慢的句子優先複習，到期複習包含句子與韓文並可接續', async ({ page }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 320, height: 568 });
  await setup(page, ['hello', 'say-again', 'say-slowly']);
  await page.getByRole('button', { name: '繼續練習' }).click();
  for (let i = 0; i < 3; i++) {
    await speak(page);
    await next(page);
  }
  await home(page);

  await page.getByRole('link', { name: '開啟韓文課程' }).click();
  await page.getByRole('button', { name: '開始簡短母音複習' }).click();
  for (const answer of ['a', 'eo', 'o', 'eu']) {
    await page.getByRole('button', { name: '開始作答' }).click();
    await page.getByRole('group', { name: '答案選項' }).getByRole('button', { name: answer, exact: true }).click();
    await next(page);
  }
  await home(page);

  await setDay(page, 1);
  await expect(review(page)).toContainText('今天有 7 項到期複習。');
  await startReview(page);
  await expect(page.getByText('第 1 / 7 題')).toBeVisible();

  for (const goal of ['說出「您好」', '說出「請再說一次」', '說出「請說慢一點」']) {
    await expect(page.getByRole('heading', { name: goal })).toBeVisible();
    await speak(page);
    await expect(feedback(page)).toContainText('下一次複習：2026-12-31');
    await next(page);
  }
  for (const answer of ['a', 'eo', 'o', 'eu']) {
    await page.getByRole('group', { name: '答案選項' }).getByRole('button', { name: answer, exact: true }).click();
    await next(page);
  }
  await expect(page.getByRole('heading', { name: '複習完成' })).toBeVisible();
  await home(page);

  await setDay(page, 4);
  await startReview(page);
  await expect(page.getByRole('heading', { name: '說出「您好」' })).toBeVisible();
  await speak(page);
  await next(page);
  await expect(page.getByRole('heading', { name: '說出「請再說一次」' })).toBeVisible();
  await speak(page);
  await next(page);
  await expect(page.getByRole('heading', { name: '說出「請說慢一點」' })).toBeVisible();
  await page.clock.runFor(16000);
  await speak(page);
  await next(page);
  await home(page);

  await setDay(page, 5);
  await expect(review(page)).toContainText('今天有 5 項到期複習。');
  await startReview(page);
  await expect(page.getByRole('heading', { name: '說出「請說慢一點」' })).toBeVisible();

  // Leave and resume the same question, retaining elapsed time.
  await page.clock.runFor(6000);
  await home(page);
  await startReview(page);
  await expect(page.getByRole('timer')).toContainText('剩餘 9 秒');
  await page.reload();
  await expect(page.getByRole('heading', { name: '說出「請說慢一點」' })).toBeVisible();
  await expect(page.getByRole('timer')).toContainText(/剩餘 [89] 秒/);

  await page.getByRole('button', { name: '靜音模式' }).click();
  await expect(page.getByRole('timer')).toHaveCount(0);
  for (const word of ['천천히', '말해', '주세요']) {
    await page.getByRole('group', { name: '可選詞語' }).getByRole('button', { name: word, exact: true }).click();
  }
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(feedback(page)).toContainText('不計入口說或聽力成功紀錄');
  await next(page);

  await expect(page.getByText('韓文複習', { exact: true })).toBeVisible();
  const options = page.getByRole('group', { name: '答案選項' });
  await options.getByRole('button').filter({ hasNotText: /^a$/ }).first().click();
  await expect(feedback(page)).toContainText('下一次複習：2027-01-02');
  await expect(feedback(page)).toContainText('這個項目會在本次練習稍後再次出現。');
  await page.reload();
  await expect(page.getByText('韓文複習', { exact: true })).toBeVisible();

  for (const answer of ['eo', 'o']) {
    await options.getByRole('button', { name: answer, exact: true }).click();
    await next(page);
  }
  await expect(page.getByText('韓文複習 · 再練一次', { exact: true })).toBeVisible();
  await options.getByRole('button', { name: 'a', exact: true }).click();
  await next(page);
  await options.getByRole('button', { name: 'eu', exact: true }).click();
  await next(page);
  await expect(page.getByRole('heading', { name: '複習完成' })).toBeVisible();
  await home(page);

  await expect(sentenceCard(page, '請說慢一點')).toContainText('成功口說 2 天');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await page.getByRole('button', { name: '靜音模式' }).click();
  await expect(review(page)).toContainText('今天有 1 項到期複習。');
  await startReview(page);
  await expect(page.getByRole('heading', { name: '說出「請說慢一點」' })).toBeVisible();
  await speak(page);
  await next(page);
  await home(page);
  await expect(sentenceCard(page, '請說慢一點')).toContainText('成功口說 3 天');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('korean-learning-progress')!));
  expect(saved.favorites).toEqual(['hello']);
});

test('語音提示播放結束後才開始計時，提交答案時停止', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: '繼續練習' }).click();
  await speak(page);
  await next(page);
  await home(page);

  for (const day of [0, 1]) {
    if (day > 0) await setDay(page, day);
    if (day === 0) {
      await openBasicScenario(page);
      await page.getByRole('region', { name: '聽力練習', exact: true }).getByRole('button', { name: '開始聽力練習' }).click();
    }
    else {
      await startReview(page);
      await expect(page.getByRole('heading', { name: '說出「您好」' })).toBeVisible();
      await speak(page);
      await next(page);
    }
    await expect(page.getByRole('heading', { name: '聽懂對方的意思' })).toBeVisible();
    await expect(page.getByRole('timer')).toHaveCount(0);
    await listenHello(page);
    await home(page);
  }

  await setDay(page, 4);
  await startReview(page);
  await expect(page.getByRole('heading', { name: '說出「您好」' })).toBeVisible();
  await speak(page);
  await next(page);
  await expect(page.getByRole('heading', { name: '聽懂對方的意思' })).toBeVisible();
  await page.evaluate(() => {
    (window as unknown as { __reviewAudio: { autoEnd: boolean } }).__reviewAudio.autoEnd = false;
  });
  await expect(page.getByRole('timer')).toContainText('語音播放結束後開始計時');
  await page.clock.runFor(20000);
  await expect(page.getByText(/已達 15 秒/)).toHaveCount(0);

  await page.getByRole('button', { name: '播放聽力' }).click();
  await page.clock.runFor(20000);
  await expect(page.getByRole('timer')).toContainText('語音播放結束後開始計時');

  await page.evaluate(() => {
    const state = (window as unknown as { __reviewAudio: { current: SpeechSynthesisUtterance } }).__reviewAudio;
    state.current.onend?.(new Event('end') as SpeechSynthesisEvent);
  });
  await expect(page.getByRole('timer')).toContainText('剩餘 15 秒');
  await page.clock.runFor(10000);
  await expect(page.getByRole('timer')).toContainText('剩餘 5 秒');
  await page.getByRole('button', { name: '您好。很高興見到您。', exact: true }).click();
  await expect(feedback(page)).toContainText('答對了');
  await expect(feedback(page)).toContainText('下一次複習：2027-01-07');
  await expect(page.getByRole('timer')).toHaveCount(0);
});

