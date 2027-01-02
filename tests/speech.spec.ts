import { withoutClips } from './audio-helper';
import { expect, test, type Page } from '@playwright/test';

type Spoken = { text: string; lang: string; rate: number; voice: string | null };

async function mockSpeech(page: Page, mode: 'korean' | 'none' | 'unsupported' | 'delayed') {
  await withoutClips(page);
  await page.addInitScript((speechMode) => {
    const spoken: Spoken[] = [];
    Object.defineProperty(window, '__spoken', { value: spoken });
    if (speechMode === 'unsupported') {
      Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: undefined, configurable: true });
      return;
    }

    const english = { name: 'English', lang: 'en-US', default: true, localService: true, voiceURI: 'en' };
    const korean = { name: 'Yuna', lang: 'ko-KR', default: false, localService: true, voiceURI: 'ko' };
    let voices = speechMode === 'korean' ? [english, korean] : [english];
    const synth = new EventTarget() as EventTarget & Record<string, unknown>;
    synth.getVoices = () => voices;
    synth.cancel = () => {};
    synth.speak = (utterance: SpeechSynthesisUtterance) => {
      spoken.push({
        text: utterance.text,
        lang: utterance.lang,
        rate: utterance.rate,
        voice: utterance.voice?.lang ?? null,
      });
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 0);
    };
    synth.speaking = false;
    synth.pending = false;
    synth.paused = false;

    class Utterance extends EventTarget {
      text: string;
      lang = '';
      rate = 1;
      pitch = 1;
      volume = 1;
      voice: SpeechSynthesisVoice | null = null;
      onend: ((event: SpeechSynthesisEvent) => void) | null = null;
      onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null;
      onstart: ((event: SpeechSynthesisEvent) => void) | null = null;
      constructor(text: string) {
        super();
        this.text = text;
      }
    }

    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true });
    Object.defineProperty(window, '__loadKoreanVoice', {
      value: () => {
        voices = [english, korean];
        synth.dispatchEvent(new Event('voiceschanged'));
      },
    });
  }, mode);
}

async function spoken(page: Page): Promise<Spoken[]> {
  return page.evaluate(() => (window as unknown as { __spoken: Spoken[] }).__spoken);
}

test('學習者可以慢速、正常速度朗讀及重播韓語', async ({ page }) => {
  await mockSpeech(page, 'korean');
  await page.goto('./');
  expect(await spoken(page)).toEqual([]);
  await page.getByRole('button', { name: '開始第一堂課' }).click();

  await expect.poll(() => spoken(page)).toEqual([
    { text: '안녕하세요.', lang: 'ko-KR', rate: 1, voice: 'ko-KR' },
  ]);
  await page.getByRole('button', { name: '慢速朗讀' }).click();
  await expect.poll(async () => (await spoken(page)).at(-1)?.rate).toBeLessThan(1);
  await page.getByRole('button', { name: '重播' }).click();
  await expect.poll(async () => (await spoken(page)).length).toBe(3);
  expect((await spoken(page))[2].rate).toBeLessThan(1);

  await page.getByRole('button', { name: '正常朗讀' }).click();
  await expect.poll(async () => (await spoken(page)).at(-1)?.rate).toBe(1);

  await page.getByRole('button', { name: '開始作答' }).click();
  const before = (await spoken(page)).length;
  await page.getByRole('button', { name: '안녕하세요.', exact: true }).click();
  await expect.poll(async () => (await spoken(page)).length).toBe(before + 1);
  expect((await spoken(page)).at(-1)?.text).toBe('안녕하세요.');
});

for (const mode of ['none', 'unsupported'] as const) {
  test(`沒有韓語語音時仍可繼續練習（${mode}）`, async ({ page }) => {
    await mockSpeech(page, mode);
    await page.goto('./');
    await page.getByRole('button', { name: '開始第一堂課' }).click();
    await expect(page.getByText(/目前無法使用韓語語音/)).toBeVisible();
    await expect(page.getByRole('button', { name: '慢速朗讀' })).toBeDisabled();
    await page.getByRole('button', { name: '開始作答' }).click();
    await page.getByRole('button', { name: '안녕하세요.', exact: true }).click();
    await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('答對了');
    await page.getByRole('button', { name: '下一題' }).click();
    await expect(page.getByText('第 2 / 8 題')).toBeVisible();
    expect(await spoken(page)).toEqual([]);
  });
}

test('韓語語音稍後載入時可以開始朗讀', async ({ page }) => {
  await mockSpeech(page, 'delayed');
  await page.goto('./');
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await expect(page.getByText(/目前無法使用韓語語音/)).toBeVisible();
  await page.evaluate(() => (window as unknown as { __loadKoreanVoice: () => void }).__loadKoreanVoice());
  await expect(page.getByText(/目前無法使用韓語語音/)).toHaveCount(0);
  await page.getByRole('button', { name: '正常朗讀' }).click();
  await expect.poll(async () => (await spoken(page)).at(-1)?.voice).toBe('ko-KR');
});
