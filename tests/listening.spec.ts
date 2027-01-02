import { observeClipsThroughSpeech } from './audio-helper';
import { expectNoHorizontalOverflow } from './helpers';
import { openBasicScenario } from './helpers';
import { expect, test, type Page } from '@playwright/test';

type Spoken = { text: string; lang: string; rate: number };
type AudioState = { spoken: Spoken[]; playing: boolean; available: boolean };

async function mockAudio(page: Page, available = true) {
  await observeClipsThroughSpeech(page, available);
  await page.addInitScript((initialAvailable) => {
    const state: AudioState = { spoken: [], playing: false, available: initialAvailable };
    Object.defineProperty(window, '__audio', { value: state });
    const synth = new EventTarget() as EventTarget & Record<string, unknown>;
    synth.getVoices = () => state.available
      ? [{ name: 'Yuna', lang: 'ko-KR', default: true, localService: true, voiceURI: 'ko' }]
      : [{ name: 'English', lang: 'en-US', default: true, localService: true, voiceURI: 'en' }];
    synth.cancel = () => { state.playing = false; };
    synth.speak = (utterance: SpeechSynthesisUtterance) => {
      state.spoken.push({ text: utterance.text, lang: utterance.lang, rate: utterance.rate });
      state.playing = true;
    };
    Object.defineProperty(synth, 'speaking', { get: () => state.playing });
    synth.pending = false;
    class Utterance {
      text: string;
      lang = '';
      rate = 1;
      voice = null;
      onend = null;
      onerror = null;
      constructor(text: string) { this.text = text; }
    }
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true });
  }, available);
}

async function audio(page: Page): Promise<AudioState> {
  return page.evaluate(() => (window as unknown as { __audio: AudioState }).__audio);
}

async function seedSpeaking(page: Page) {
  await page.goto('./');
  await page.evaluate(() => {
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    localStorage.setItem('korean-learning-progress', JSON.stringify({
      version: 1,
      assessment: null,
      itemProgress: {},
      attempts: [],
      favorites: ['hello'],
      settings: { speechSpeed: 'normal' },
      studyDates: [],
      introducedSentenceIds: ['hello', 'say-again', 'say-slowly'],
      completedLessonIds: [],
      activeSessions: {
        'first-greetings': {
          id: 'existing-session',
          lessonId: 'first-greetings',
          date,
          queue: [
            'first-greetings-hello-speaking',
            'first-greetings-say-again-speaking',
            'first-greetings-say-slowly-speaking',
          ],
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
  });
  await page.reload();
  await page.getByRole('button', { name: '繼續練習' }).click();
}

test('靜音模式停止聲音，保存延後的口說與聽力，恢復聲音後可補做', async ({ page }) => {
  await mockAudio(page);
  await seedSpeaking(page);
  await page.getByRole('button', { name: '顯示答案' }).click();
  await expect.poll(async () => (await audio(page)).playing).toBe(true);

  const silent = page.getByRole('button', { name: '靜音模式' });
  await silent.click();
  await expect(silent).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await audio(page)).playing).toBe(false);
  await expect(page.getByRole('button', { name: '順利說出' })).toHaveCount(0);
  await expect(page.getByText('靜音模式 · 閱讀選擇', { exact: true })).toBeVisible();

  const before = (await audio(page)).spoken.length;
  await page.getByRole('button', { name: '您好。', exact: true }).click();
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('不計入口說或聽力成功紀錄');
  await page.getByRole('button', { name: '下一題' }).click();

  await expect(page.getByText('靜音模式 · 詞語排序', { exact: true })).toBeVisible();
  const bank = page.getByRole('group', { name: '可選詞語' });
  for (const word of ['다시', '한번', '말해', '주세요']) {
    await bank.getByRole('button', { name: word, exact: true }).click();
  }
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('答對了');
  await page.getByRole('button', { name: '下一題' }).click();

  await silent.click();
  await expect(page.getByRole('heading', { name: '說出「請說慢一點」' })).toBeVisible();
  await silent.click();
  await expect(page.getByText('靜音模式 · 詞語排序', { exact: true })).toBeVisible();
  for (const word of ['천천히', '말해', '주세요']) {
    await bank.getByRole('button', { name: word, exact: true }).click();
  }
  await page.getByRole('button', { name: '確認答案' }).click();
  await page.getByRole('button', { name: '完成課程' }).click();
  await page.getByRole('button', { name: '回到首頁' }).click();

  await openBasicScenario(page);
  await page.getByRole('region', { name: '聽力練習', exact: true }).getByRole('button', { name: '開始聽力練習' }).click();
  await expect(page.getByText('靜音模式 · 閱讀選擇', { exact: true })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('안녕하세요. 만나서 반가워요.');
  await page.getByRole('button', { name: '您好。很高興見到您。', exact: true }).click();
  await page.getByRole('button', { name: '下一題' }).click();
  await expect(page.getByText('靜音模式 · 詞語排序', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回首頁' }).click();

  expect((await audio(page)).spoken.length).toBe(before);
  await page.reload();
  await expect(silent).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: '複習', exact: true }).click();
  await expect(page.getByText('有 4 題延後的口說與聽力練習')).toBeVisible();
  await expect(page.getByRole('button', { name: '補做延後練習' })).toBeDisabled();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('korean-learning-progress')!));
  expect(saved.favorites).toEqual(['hello']);
  expect(saved.attempts).toHaveLength(4);
  for (const attempt of saved.attempts) {
    expect(attempt.silent).toBe(true);
    expect(attempt.independentSuccess ?? false).toBe(false);
  }

  await silent.click();
  await page.getByRole('button', { name: '補做延後練習' }).click();
  for (const goal of ['說出「您好」', '說出「請再說一次」', '說出「請說慢一點」']) {
    await expect(page.getByRole('heading', { name: goal })).toBeVisible();
    await page.getByRole('button', { name: '顯示答案' }).click();
    await page.getByRole('button', { name: '順利說出' }).click();
    await page.getByRole('button', { name: '下一題' }).click();
  }
  await expect(page.getByRole('heading', { name: '聽懂對方的意思' })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('안녕하세요');
  await page.getByRole('button', { name: '播放聽力' }).click();
  await page.getByRole('button', { name: '您好。很高興見到您。', exact: true }).click();
  await page.getByRole('button', { name: '完成課程' }).click();
  await page.getByRole('button', { name: '回到首頁' }).click();
  await page.getByRole('link', { name: '複習', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: '複習', exact: true })).toBeVisible();
  await expect(page.getByText(/題延後的口說與聽力練習/)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: '複習', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '補做延後練習' })).toHaveCount(0);
});

test('聽力練習隱藏對方原文，慢速播放並提供具體回饋', async ({ page }) => {
  await mockAudio(page);
  await page.goto('./');
  await openBasicScenario(page);
  await page.getByRole('region', { name: '聽力練習', exact: true }).getByRole('button', { name: '開始聽力練習' }).click();
  await expect(page.getByRole('heading', { name: '聽懂對方的意思' })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('안녕하세요');
  await expect(page.getByRole('main')).not.toContainText('annyeonghaseyo');
  expect((await audio(page)).spoken).toEqual([]);

  await page.getByRole('button', { name: '播放聽力' }).click();
  await expect.poll(async () => (await audio(page)).spoken).toEqual([
    { text: '안녕하세요. 만나서 반가워요.', lang: 'ko-KR', rate: 0.65 },
  ]);
  await page.getByRole('button', { name: '重播聽力' }).click();
  await expect.poll(async () => (await audio(page)).spoken.length).toBe(2);

  await page.getByRole('button', { name: '好的，我會慢慢說。', exact: true }).click();
  const feedback = page.getByRole('region', { name: '作答回饋' });
  await expect(feedback).toContainText('再看一次正確答案');
  await expect(feedback).toContainText('您選擇的意思是「好的，我會慢慢說」。對方說的是「您好。很高興見到您」。');
  await expect(feedback).toContainText('안녕하세요. 만나서 반가워요.');
  await expect(feedback).toContainText('初次見面');
});

test('聽力答對後進展到正常語速，並可選擇合適回應', async ({ page }) => {
  await mockAudio(page);
  await page.goto('./');
  await openBasicScenario(page);
  await page.getByRole('region', { name: '聽力練習', exact: true }).getByRole('button', { name: '開始聽力練習' }).click();

  await page.getByRole('button', { name: '播放聽力' }).click();
  await page.getByRole('button', { name: '您好。很高興見到您。', exact: true }).click();
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('答對了');
  await page.getByRole('button', { name: '下一題' }).click();

  await page.getByRole('button', { name: '播放聽力' }).click();
  await page.getByRole('button', { name: '很高興見到您。', exact: true }).click();
  await page.getByRole('button', { name: '下一題' }).click();

  await page.getByRole('button', { name: '播放聽力' }).click();
  await page.getByRole('button', { name: '查看羅馬拼音' }).click();
  await page.getByRole('button', { name: '好的，我會慢慢說。', exact: true }).click();
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('使用了提示');
  await page.getByRole('button', { name: '下一題' }).click();

  await expect(page.getByRole('heading', { name: '聽懂後選擇合適的回應' })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('다시 말씀드릴까요');
  await page.getByRole('button', { name: '播放聽力' }).click();
  await expect.poll(async () => (await audio(page)).spoken.at(-1)).toEqual({
    text: '다시 말씀드릴까요?', lang: 'ko-KR', rate: 0.65,
  });
  await page.getByRole('button', { name: /다시 한번 말해 주세요/ }).click();
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('答對了');
  await page.getByRole('button', { name: '完成課程' }).click();
  await page.getByRole('button', { name: '回到首頁' }).click();

  await page.reload();
  await openBasicScenario(page);
  await page.getByRole('region', { name: '聽力練習', exact: true }).getByRole('button', { name: '開始聽力練習' }).click();
  await page.getByRole('button', { name: '播放聽力' }).click();
  await expect.poll(async () => (await audio(page)).spoken.at(-1)?.rate).toBe(1);
  await page.getByRole('button', { name: '重播聽力' }).click();
  await expect.poll(async () => (await audio(page)).spoken.at(-1)?.rate).toBe(1);
  await page.getByRole('button', { name: '慢速重播' }).click();
  await expect.poll(async () => (await audio(page)).spoken.at(-1)?.rate).toBe(0.65);
  await page.getByRole('button', { name: '您好。很高興見到您。', exact: true }).click();
  await page.getByRole('button', { name: '下一題' }).click();
  await page.getByRole('button', { name: '播放聽力' }).click();
  await expect.poll(async () => (await audio(page)).spoken.at(-1)?.rate).toBe(1);
  await page.getByRole('button', { name: '很高興見到您。', exact: true }).click();
  await page.getByRole('button', { name: '下一題' }).click();
  await page.getByRole('button', { name: '播放聽力' }).click();
  await expect.poll(async () => (await audio(page)).spoken.at(-1)).toEqual({
    text: '네, 천천히 말할게요.', lang: 'ko-KR', rate: 0.65,
  });
});

test('韓語語音無法使用時可改做閱讀練習，之後補做聽力', async ({ page }) => {
  await mockAudio(page, false);
  await page.goto('./');
  await openBasicScenario(page);
  await page.getByRole('region', { name: '聽力練習', exact: true }).getByRole('button', { name: '開始聽力練習' }).click();
  await expect(page.getByText(/目前無法使用韓語語音/)).toBeVisible();
  await expect(page.getByRole('button', { name: '播放聽力' })).toBeDisabled();
  await page.getByRole('button', { name: '改做不需語音的練習' }).click();
  await expect(page.getByText('靜音模式 · 閱讀選擇', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('靜音模式 · 閱讀選擇', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '好的，我會慢慢說。', exact: true }).click();
  const feedback = page.getByRole('region', { name: '作答回饋' });
  await expect(feedback).toContainText('您選擇的意思是「好的，我會慢慢說」');
  await expect(feedback).toContainText('不計入口說或聽力成功紀錄');
  expect((await audio(page)).spoken).toEqual([]);
  await page.getByRole('button', { name: '返回首頁' }).click();

  await page.evaluate(() => {
    (window as unknown as { __audio: AudioState }).__audio.available = true;
    window.speechSynthesis.dispatchEvent(new Event('voiceschanged'));
  });
  await page.getByRole('link', { name: '複習', exact: true }).click();
  await page.getByRole('button', { name: '補做延後練習' }).click();
  await expect(page.getByRole('heading', { name: '聽懂對方的意思' })).toBeVisible();
  await page.getByRole('button', { name: '播放聽力' }).click();
  await expect.poll(async () => (await audio(page)).spoken.at(-1)?.rate).toBe(0.65);
  await page.getByRole('button', { name: '您好。很高興見到您。', exact: true }).click();
  await page.getByRole('button', { name: '完成課程' }).click();
  await expect(page.getByRole('main')).toContainText('本次聽力獨立答對：1 題');
});

test('聽力與靜音練習在手機畫面沒有水平捲動', async ({ page }) => {
  await mockAudio(page);
  await page.setViewportSize({ width: 320, height: 568 });

  async function check() {
    await expectNoHorizontalOverflow(page);
    for (const button of await page.locator('button:visible').all()) {
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(320);
    }
  }

  await page.goto('./');
  await check();
  await openBasicScenario(page);
  await page.getByRole('region', { name: '聽力練習', exact: true }).getByRole('button', { name: '開始聽力練習' }).click();
  await page.getByRole('button', { name: '播放聽力' }).click();
  await check();
  await page.getByRole('button', { name: '靜音模式' }).click();
  await expect.poll(async () => (await audio(page)).playing).toBe(false);
  await check();
  await page.getByRole('button', { name: '您好。很高興見到您。', exact: true }).click();
  await check();
  await page.getByRole('button', { name: '下一題' }).click();
  await expect(page.getByText('靜音模式 · 詞語排序', { exact: true })).toBeVisible();
  await check();
  await page.getByRole('button', { name: '返回首頁' }).click();
  await check();
});
