import { observeClipsThroughSpeech } from './audio-helper';
import { expectNoHorizontalOverflow } from './helpers';
import { openBasicScenario } from './helpers';
import { expect, test, type Page } from '@playwright/test';

type AudioState = {
  spoken: { text: string; rate: number }[];
  current: SpeechSynthesisUtterance | null;
  autoEnd: boolean;
  available: boolean;
};

const day = (offset: number) => new Date(Date.UTC(2026, 11, 27 + offset, 2, 0, 0));

async function setup(page: Page, options: { completed?: boolean; silent?: boolean; available?: boolean } = {}) {
  await page.clock.install({ time: day(0) });
  await observeClipsThroughSpeech(page, options.available);
  await page.addInitScript((available) => {
    const state: AudioState = { spoken: [], current: null, autoEnd: true, available };
    Object.defineProperty(window, '__dialogueAudio', { value: state });
    const synth = Object.assign(new EventTarget(), {
      speaking: false,
      pending: false,
      getVoices: () => state.available ? [{ name: 'Yuna', lang: 'ko-KR' }] : [],
      cancel: () => {},
      speak: (utterance: SpeechSynthesisUtterance) => {
        state.current = utterance;
        state.spoken.push({ text: utterance.text, rate: utterance.rate });
        if (state.autoEnd) setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 0);
      },
    });
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        text: string;
        rate = 1;
        constructor(text: string) { this.text = text; }
      },
      configurable: true,
    });
  }, options.available ?? true);
  await page.goto('./');
  await page.evaluate(({ completed, silent }) => {
    localStorage.setItem('korean-learning-progress', JSON.stringify({
      version: 1,
      assessment: { status: 'skipped', completedAt: '2026-12-27T01:00:00.000Z' },
      itemProgress: {},
      attempts: [],
      favorites: ['hello'],
      settings: { speechSpeed: 'normal', silentMode: silent },
      studyDates: [],
      introducedSentenceIds: ['hello', 'say-again', 'say-slowly'],
      completedLessonIds: completed ? ['first-greetings'] : [],
      activeSessions: completed ? {} : {
        'first-greetings': {
          id: 'existing-session',
          lessonId: 'first-greetings',
          date: '2026-12-27',
          queue: ['first-greetings-say-slowly-speaking'],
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
  }, { completed: options.completed ?? true, silent: options.silent ?? false });
  await page.reload();
}

async function showBasicScenario(page: Page) {
  if (!page.url().includes('#/scenario/basic-greetings')) await openBasicScenario(page);
}

const entry = (page: Page) => page.getByRole('region', { name: '對話模擬', exact: true }).locator('.simulation-entry').filter({ has: page.getByRole('heading', { name: '初次見面', exact: true }) });
async function rate(page: Page, answer: string, rating = '順利說出') {
  await page.getByRole('button', { name: '顯示答案' }).click();
  await expect(page.getByRole('main')).toContainText(answer);
  await page.getByRole('button', { name: rating, exact: true }).click();
}

test('完成初次學習後才解鎖該段對話模擬', async ({ page }) => {
  await setup(page, { completed: false });
  await showBasicScenario(page);
  await expect(entry(page)).toContainText('初次見面');
  await showBasicScenario(page);
  await expect(entry(page).getByRole('button', { name: '開始對話模擬' })).toBeDisabled();
  await page.goto('./#/simulation/greetings-dialogue-1');
  await expect(page.getByRole('heading', { name: '輪到您回應' })).toHaveCount(0);
  await page.goto('./#/');

  await page.getByRole('button', { name: '繼續練習' }).click();
  await rate(page, '천천히 말해 주세요.');
  await page.getByRole('button', { name: '完成課程' }).click();
  await expect(page.getByRole('heading', { name: '課程完成' })).toBeVisible();
  await expect(page.getByRole('button', { name: '開始對話模擬' })).toBeEnabled();
  await page.getByRole('button', { name: '回到首頁' }).click();
  await page.reload();
  await showBasicScenario(page);
  await entry(page).getByRole('button', { name: '開始對話模擬' }).click();
  await expect(page.getByRole('heading', { name: '輪到您回應' })).toBeVisible();
});
const spoken = (page: Page) => page.evaluate(() =>
  (window as unknown as { __dialogueAudio: AudioState }).__dialogueAudio.spoken.map((item) => item.text));

async function next(page: Page) {
  await page.getByRole('button', { name: '下一回合', exact: true }).click();
}

async function hidden(page: Page) {
  const main = page.getByRole('main');
  for (const text of [
    '안녕하세요', '만나서 반가워요', '다시 한번 말해 주세요', '천천히 말해 주세요',
    '천천히 말할게요', 'annyeonghaseyo', 'dasi hanbeon', 'cheoncheonhi',
  ]) {
    await expect(main).not.toContainText(text);
  }
}

test('學習者依序完成整段對話模擬並保存每回合結果', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await setup(page);
  await showBasicScenario(page);
  await entry(page).getByRole('button', { name: '開始對話模擬' }).click();
  await expect(page.getByText('第 1 / 3 回合')).toBeVisible();
  await hidden(page);
  await rate(page, '안녕하세요.');
  await expectNoHorizontalOverflow(page);

  await next(page);
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  await expect.poll(async () => (await spoken(page)).at(-1)).toBe('안녕하세요. 만나서 반가워요.');
  await hidden(page);
  await page.getByRole('button', { name: '慢速朗讀' }).click();
  expect(await page.evaluate(() =>
    (window as unknown as { __dialogueAudio: AudioState }).__dialogueAudio.spoken.at(-1))).toEqual({
    text: '안녕하세요. 만나서 반가워요.', rate: 0.65,
  });
  await rate(page, '다시 한번 말해 주세요.', '猶豫後說出');

  await next(page);
  await expect.poll(async () => (await spoken(page)).at(-1)).toBe('만나서 반가워요.');
  await hidden(page);
  await rate(page, '천천히 말해 주세요.');

  await next(page);
  await expect.poll(async () => (await spoken(page)).at(-1)).toBe('네, 천천히 말할게요.');
  await hidden(page);
  await page.getByRole('button', { name: '完成對話模擬' }).click();

  await expect(page.getByRole('heading', { name: '對話模擬完成' })).toBeVisible();
  const fluent = page.getByRole('region', { name: '順利的回合' });
  const practice = page.getByRole('region', { name: '需要再練習的回合' });
  await expect(fluent).toContainText('안녕하세요.');
  await expect(fluent).toContainText('천천히 말해 주세요.');
  await expect(practice).toContainText('다시 한번 말해 주세요.');
  await expectNoHorizontalOverflow(page);

  await page.reload();
  await expect(fluent).toContainText('안녕하세요.');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('korean-learning-progress')!));
  expect(saved.favorites).toEqual(['hello']);
  expect(saved.completedLessonIds).toContain('first-greetings');
  expect(saved.attempts.map((item: { itemId: string; type: string; needsPractice: boolean }) =>
    [item.itemId, item.type, item.needsPractice])).toEqual([
    ['hello', 'speaking', false],
    ['say-again', 'speaking', true],
    ['say-slowly', 'speaking', false],
  ]);

  await page.getByRole('button', { name: '回到首頁' }).click();
  await page.getByRole('link', { name: '複習', exact: true }).click();
  const reviews = page.getByRole('region', { name: '間隔複習', exact: true });
  await expect(reviews.getByRole('listitem').filter({ has: page.getByText('您好', { exact: true }) })).toContainText('成功口說 1 天');
  await expect(reviews.getByRole('listitem').filter({ has: page.getByText('請再說一次', { exact: true }) })).toContainText('需要再練習');
});

test('對話模擬的提示會記錄為需要再練習，中斷後可繼續', async ({ page }) => {
  await setup(page);
  await showBasicScenario(page);
  await entry(page).getByRole('button', { name: '開始對話模擬' }).click();
  await page.getByRole('button', { name: '查看開頭提示' }).click();
  await expect(page.getByRole('main')).toContainText('開頭提示：안녕하세요');
  await rate(page, '안녕하세요.');
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('使用了提示');

  // Reloading after an answer resumes at the next unanswered turn.
  await page.reload();
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  await hidden(page);
  await expect(page.getByRole('button', { name: '顯示答案' })).toBeDisabled();
  await page.getByRole('button', { name: '播放對方的韓語' }).click();
  await page.getByRole('button', { name: '查看對方的話' }).click();
  await expect(page.getByRole('region', { name: '對方的回應' })).toContainText('안녕하세요. 만나서 반가워요.');
  await expect(page.getByRole('region', { name: '對方的回應' })).toContainText('您好。很高興見到您。');

  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.reload();
  await showBasicScenario(page);
  await entry(page).getByRole('button', { name: '繼續對話模擬' }).click();
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  await expect(page.getByRole('region', { name: '對方的回應' })).toContainText('안녕하세요. 만나서 반가워요.');
  await rate(page, '다시 한번 말해 주세요.');
  await next(page);

  await expect(page.getByText('第 3 / 3 回合')).toBeVisible();
  await hidden(page);
  await page.getByRole('button', { name: '查看羅馬拼音' }).click();
  await expect(page.getByRole('main')).toContainText('cheoncheonhi malhae juseyo.');
  await page.getByRole('button', { name: '顯示答案' }).click();
  await page.reload();
  await expect(page.getByRole('main')).toContainText('천천히 말해 주세요.');
  await page.getByRole('button', { name: '順利說出', exact: true }).click();
  await next(page);
  await page.getByRole('button', { name: '完成對話模擬' }).click();

  const practice = page.getByRole('region', { name: '需要再練習的回合' });
  await expect(practice.getByRole('listitem')).toHaveCount(3);
  await expect(page.getByRole('region', { name: '順利的回合' }).getByRole('listitem')).toHaveCount(0);
  await page.getByRole('button', { name: '回到首頁' }).click();
  await page.getByRole('link', { name: '複習', exact: true }).click();
  const reviews = page.getByRole('region', { name: '間隔複習', exact: true });
  for (const chinese of ['您好', '請再說一次', '請說慢一點']) {
    const card = reviews.getByRole('listitem').filter({ has: page.getByText(chinese, { exact: true }) });
    await expect(card).toContainText('需要再練習');
    await expect(card).toContainText('成功口說 0 天');
    await expect(card).toContainText('複習日期：2026-12-28');
  }
});

async function completeOriginal(page: Page) {
  await showBasicScenario(page);
  await entry(page).getByRole('button', { name: '開始對話模擬' }).click();
  await rate(page, '안녕하세요.');
  await next(page);
  await rate(page, '다시 한번 말해 주세요.');
  await next(page);
  await rate(page, '천천히 말해 주세요.');
  await next(page);
  await page.getByRole('button', { name: '完成對話模擬' }).click();
  await expect(page.getByRole('heading', { name: '對話模擬完成' })).toBeVisible();
}

test('完成初次對話模擬後，後續模擬依不同回應調整答案', async ({ page }) => {
  await setup(page);
  await completeOriginal(page);
  await page.getByRole('button', { name: '再做一次對話模擬' }).click();
  await expect(page.getByRole('main')).toContainText('變化對話');
  await rate(page, '안녕하세요.');
  await next(page);

  await expect.poll(async () => (await spoken(page)).at(-1)).toBe('제가 너무 빨리 말하나요?');
  await hidden(page);
  await expect(page.getByRole('main')).toContainText('請說慢一點');
  await hidden(page);
  await page.reload();
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  await expect(page.getByRole('main')).toContainText('變化對話');
  if (await page.getByRole('button', { name: '播放對方的韓語' }).isVisible()) {
    await page.getByRole('button', { name: '播放對方的韓語' }).click();
  }
  await rate(page, '천천히 말해 주세요.');
  await next(page);

  await expect.poll(async () => (await spoken(page)).at(-1)).toBe('다시 말씀드릴까요?');
  await rate(page, '다시 한번 말해 주세요.');
  await next(page);
  await expect.poll(async () => (await spoken(page)).at(-1)).toBe('네, 알겠어요.');
  await page.getByRole('button', { name: '完成對話模擬' }).click();
  await expect(page.getByRole('region', { name: '順利的回合' }).getByRole('listitem')).toHaveCount(3);

  await page.getByRole('button', { name: '再做一次對話模擬' }).click();
  await rate(page, '안녕하세요.');
  await next(page);
  await expect.poll(async () => (await spoken(page)).at(-1)).toBe('제 말을 잘 들으셨어요?');
  await rate(page, '다시 한번 말해 주세요.');
  await next(page);
  await expect.poll(async () => (await spoken(page)).at(-1)).toBe('제가 말이 빠른가요?');
  await rate(page, '천천히 말해 주세요.');
  await next(page);
  await expect.poll(async () => (await spoken(page)).at(-1)).toBe('네, 천천히 말할게요.');
  await page.getByRole('button', { name: '完成對話模擬' }).click();
  await expect(page.getByRole('heading', { name: '對話模擬完成' })).toBeVisible();
});

test('對話模擬在對方說完後開始計時，超時仍可完成作答', async ({ page }) => {
  test.setTimeout(60000);
  await setup(page);
  await showBasicScenario(page);
  await entry(page).getByRole('button', { name: '開始對話模擬' }).click();
  await expect(page.getByRole('timer')).toHaveCount(0);
  await rate(page, '안녕하세요.');
  await next(page);
  await rate(page, '다시 한번 말해 주세요.');
  await next(page);
  await rate(page, '천천히 말해 주세요.');
  await next(page);
  await page.getByRole('button', { name: '完成對話模擬' }).click();

  // A second spoken recall enables timing for each sentence.
  await page.getByRole('button', { name: '再做一次對話模擬' }).click();
  await expect(page.getByRole('timer')).toHaveCount(0);
  await rate(page, '안녕하세요.');
  await next(page);
  await rate(page, '천천히 말해 주세요.');
  await next(page);
  await rate(page, '다시 한번 말해 주세요.');
  await next(page);
  await page.getByRole('button', { name: '完成對話模擬' }).click();

  await page.getByRole('button', { name: '再做一次對話模擬' }).click();
  const timer = page.getByRole('timer');
  await expect(timer).toContainText('剩餘 15 秒');
  await page.clock.runFor(3000);
  await page.getByRole('button', { name: '顯示答案' }).click();
  await expect(timer).toContainText('回應時間：3 秒');
  await page.clock.runFor(20000);
  await page.getByRole('button', { name: '順利說出', exact: true }).click();

  await page.evaluate(() => {
    (window as unknown as { __dialogueAudio: AudioState }).__dialogueAudio.autoEnd = false;
  });
  await next(page);
  await expect(timer).toContainText('語音播放結束後開始計時');
  await page.clock.runFor(20000);
  await expect(page.getByText(/已達 15 秒/)).toHaveCount(0);
  await page.evaluate(() => {
    const state = (window as unknown as { __dialogueAudio: AudioState }).__dialogueAudio;
    state.autoEnd = true;
    state.current?.onend?.(new Event('end') as SpeechSynthesisEvent);
  });
  await expect(timer).toContainText('剩餘 15 秒');
  await page.clock.runFor(16000);
  await expect(page.getByText(/已達 15 秒/)).toBeVisible();

  await page.reload();
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  await expect(page.getByText(/已達 15 秒/)).toBeVisible();
  await rate(page, '다시 한번 말해 주세요.');
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('超過 15 秒');
  await next(page);
  await rate(page, '천천히 말해 주세요.');
  await next(page);
  await page.getByRole('button', { name: '完成對話模擬' }).click();
  await expect(page.getByRole('region', { name: '需要再練習的回合' })).toContainText('超過 15 秒');
  await expect(page.getByRole('region', { name: '順利的回合' }).getByRole('listitem')).toHaveCount(2);
});

test('靜音模式可完成對話模擬，恢復聲音後補做延後的口說', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await setup(page, { silent: true });
  await showBasicScenario(page);
  await entry(page).getByRole('button', { name: '開始對話模擬' }).click();
  await expect(page.getByRole('timer')).toHaveCount(0);
  await page.getByRole('button', { name: '您好。', exact: true }).click();
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('不計入口說或聽力成功紀錄');
  await next(page);

  await expect(page.getByRole('region', { name: '對方的回應' })).toContainText('안녕하세요. 만나서 반가워요.');
  await page.reload();
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  const bank = page.getByRole('group', { name: '可選詞語' });
  for (const word of ['다시', '한번', '말해', '주세요']) {
    await bank.getByRole('button', { name: word, exact: true }).click();
  }
  await expectNoHorizontalOverflow(page);
  await page.getByRole('button', { name: '確認答案' }).click();
  await next(page);

  await expect(page.getByRole('region', { name: '對方的回應' })).toContainText('만나서 반가워요.');
  for (const word of ['주세요', '말해', '천천히']) {
    await bank.getByRole('button', { name: word, exact: true }).click();
  }
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('再看一次正確答案');
  await next(page);

  await expect(page.getByRole('region', { name: '對方的回應' })).toContainText('네, 천천히 말할게요.');
  await page.getByRole('button', { name: '繼續重練' }).click();
  await expect(page.getByText('再練一次', { exact: true })).toBeVisible();
  for (const word of ['천천히', '말해', '주세요']) {
    await bank.getByRole('button', { name: word, exact: true }).click();
  }
  await page.getByRole('button', { name: '確認答案' }).click();
  await page.getByRole('button', { name: '完成對話模擬' }).click();

  await expect(page.getByRole('region', { name: '靜音模式答對的回合' }).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByRole('region', { name: '需要再練習的回合' })).toContainText('천천히 말해 주세요.');
  await expect(page.getByRole('region', { name: '順利的回合' }).getByRole('listitem')).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  expect(await spoken(page)).toEqual([]);

  await page.getByRole('button', { name: '回到首頁' }).click();
  await page.getByRole('link', { name: '複習', exact: true }).click();
  await expect(page.getByText('有 6 題延後的口說與聽力練習')).toBeVisible();
  await page.getByRole('button', { name: '靜音模式' }).click();
  await page.getByRole('button', { name: '補做延後練習' }).click();
  await expect(page.getByRole('heading', { name: '說出「您好」' })).toBeVisible();
});

test('隔天繼續對話模擬時保留前一天的回合結果', async ({ page }) => {
  await setup(page);
  await showBasicScenario(page);
  await entry(page).getByRole('button', { name: '開始對話模擬' }).click();
  await rate(page, '안녕하세요.');

  await page.clock.setSystemTime(day(1));
  await page.reload();
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  await expect(page.getByText('先前完成的作答已保留，今天從剩下的回合繼續。')).toBeVisible();
  await page.getByRole('button', { name: '播放對方的韓語' }).click();
  await rate(page, '다시 한번 말해 주세요.');
  await next(page);
  await rate(page, '천천히 말해 주세요.');
  await next(page);
  await page.getByRole('button', { name: '完成對話模擬' }).click();
  await expect(page.getByRole('region', { name: '順利的回合' }).getByRole('listitem')).toHaveCount(3);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('korean-learning-progress')!));
  expect(saved.attempts.map((item: { date: string }) => item.date)).toEqual([
    '2026-12-27', '2026-12-28', '2026-12-28',
  ]);
});

test('沒有韓語語音時可改用閱讀完成對話模擬', async ({ page }) => {
  await setup(page, { available: false });
  await showBasicScenario(page);
  await entry(page).getByRole('button', { name: '開始對話模擬' }).click();
  await rate(page, '안녕하세요.');
  await next(page);
  await expect(page.getByText(/目前無法使用韓語語音/)).toBeVisible();
  await page.getByRole('button', { name: '改做不需語音的練習' }).click();
  await expect(page.getByRole('region', { name: '對方的回應' })).toContainText('안녕하세요. 만나서 반가워요.');
  await page.reload();
  await expect(page.getByText('靜音模式 · 詞語排序', { exact: true })).toBeVisible();

  for (const word of ['다시', '한번', '말해', '주세요']) {
    await page.getByRole('group', { name: '可選詞語' }).getByRole('button', { name: word, exact: true }).click();
  }
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('答對了');
  expect(await spoken(page)).toEqual([]);
});
