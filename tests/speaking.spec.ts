import { bridgeClipsToSpeech } from './audio-helper';
import { expectNoHorizontalOverflow } from './helpers';
import { expect, test, type Page } from '@playwright/test';
import { answerChoices, openBasicScenario } from './helpers';

async function reachSpeaking(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await answerChoices(page);
  for (const words of [['다시', '한번', '말해', '주세요'], ['천천히', '말해', '주세요']]) {
    const bank = page.getByRole('group', { name: '可選詞語' });
    for (const word of words) {
      await bank.getByRole('button', { name: word, exact: true }).click();
    }
    await page.getByRole('button', { name: '確認答案' }).click();
    await page.getByRole('button', { name: '下一題' }).click();
  }
  await expect(page.getByText('口說回想', { exact: true })).toBeVisible();
}

async function mockSpeech(page: Page) {
  await bridgeClipsToSpeech(page);
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.defineProperty(window, '__spoken', { value: spoken });
    const korean = { name: 'Yuna', lang: 'ko-KR', default: true, localService: true, voiceURI: 'ko' };
    const synth = new EventTarget() as EventTarget & Record<string, unknown>;
    synth.getVoices = () => [korean];
    synth.cancel = () => {};
    synth.speak = (utterance: SpeechSynthesisUtterance) => {
      spoken.push(utterance.text);
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 0);
    };
    synth.speaking = false;
    synth.pending = false;
    class Utterance {
      text: string;
      lang = '';
      rate = 1;
      voice = null;
      onend: ((event: Event) => void) | null = null;
      onerror = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true });
  });
}

async function spoken(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);
}

test('選擇題與詞語排序後進行口說回想，顯示答案時播放朗讀並可自評', async ({ page }) => {
  await mockSpeech(page);
  await reachSpeaking(page);

  await expect(page.getByRole('main')).toContainText('在首爾的飯店大廳，您第一次見到工作人員');
  await expect(page.getByRole('main')).not.toContainText('안녕하세요');
  await expect(page.getByRole('main')).not.toContainText('annyeonghaseyo');
  await expect(page.getByRole('button', { name: '順利說出' })).toHaveCount(0);

  const before = (await spoken(page)).length;
  await page.getByRole('button', { name: '顯示答案' }).click();
  await expect(page.getByText('안녕하세요.', { exact: true })).toBeVisible();
  await expect.poll(async () => (await spoken(page)).slice(before)).toEqual(['안녕하세요.']);

  await page.getByRole('button', { name: '順利說出' }).click();
  const feedback = page.getByRole('region', { name: '作答回饋' });
  await expect(feedback).toContainText('順利說出');
  await page.getByRole('button', { name: '下一題' }).click();

  await expect(page.getByRole('main')).toContainText('您沒聽清楚工作人員的回答');
  await expect(page.getByRole('main')).not.toContainText('다시 한번 말해 주세요');
  await page.getByRole('button', { name: '顯示答案' }).click();
  await expect.poll(async () => (await spoken(page)).at(-1)).toBe('다시 한번 말해 주세요.');
  await page.getByRole('button', { name: '猶豫後說出' }).click();
  await expect(feedback).toContainText('猶豫後說出');
  await expect(feedback).toContainText('需要再練習');
  await page.getByRole('button', { name: '下一題' }).click();

  await expect(page.getByRole('main')).toContainText('工作人員說得太快');
  await page.getByRole('button', { name: '顯示答案' }).click();
  await page.getByRole('button', { name: '說不出來', exact: true }).click();
  await expect(feedback).toContainText('說不出來');
  await expect(feedback).toContainText('需要再練習');
});

async function rate(page: Page, rating: '順利說出' | '猶豫後說出' | '說不出來') {
  await page.getByRole('button', { name: '顯示答案' }).click();
  await page.getByRole('button', { name: rating, exact: true }).click();
}

for (const hint of [
  { button: '查看羅馬拼音', text: 'annyeonghaseyo.' },
  { button: '查看開頭提示', text: '안녕하세요' },
]) {
  test(`口說回想${hint.button}後，即使順利說出也需要再練習`, async ({ page }) => {
    await reachSpeaking(page);
    await page.getByRole('button', { name: hint.button }).click();
    await expect(page.getByRole('main').getByText(hint.text, { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('main').getByText(hint.text, { exact: true })).toBeVisible();
    await rate(page, '順利說出');
    await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('這次作答使用了提示，這句話需要再練習。');
    await page.getByRole('button', { name: '下一題' }).click();

    await expect(page.getByRole('button', { name: '查看羅馬拼音' })).toBeVisible();
    await rate(page, '順利說出');
    await page.getByRole('button', { name: '下一題' }).click();
    await rate(page, '順利說出');
    await page.getByRole('button', { name: '完成課程' }).click();
    await expect(page.getByText('建議再練習：您好', { exact: true })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('本次口說獨立順利說出：2 句');
  });
}

test('說不出來的句子稍後重練，重練成功不計入獨立成功', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T10:00:00+08:00') });
  await reachSpeaking(page);
  await rate(page, '說不出來');
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('這句話會在本次練習稍後再次出現。');
  await page.getByRole('button', { name: '下一題' }).click();

  await expect(page.getByRole('heading', { name: '說出「請再說一次」' })).toBeVisible();
  await rate(page, '順利說出');
  await page.getByRole('button', { name: '下一題' }).click();
  await expect(page.getByRole('heading', { name: '說出「請說慢一點」' })).toBeVisible();
  await rate(page, '說不出來');
  await page.getByRole('button', { name: '下一題' }).click();

  await expect(page.getByText('口說回想 · 再練一次', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '說出「您好」' })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('안녕하세요');

  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.getByRole('button', { name: '繼續練習' }).click();
  await expect(page.getByRole('heading', { name: '說出「您好」' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('口說回想 · 再練一次', { exact: true })).toBeVisible();

  await rate(page, '順利說出');
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('這次重練用於加強記憶。');
  await page.getByRole('button', { name: '下一題' }).click();

  await expect(page.getByRole('heading', { name: '說出「請說慢一點」' })).toBeVisible();
  await page.clock.setSystemTime(new Date('2026-12-28T10:00:00+08:00'));
  await page.reload();
  await expect(page.getByText('口說回想 · 再練一次', { exact: true })).toBeVisible();
  await rate(page, '說不出來');
  await page.getByRole('button', { name: '完成課程' }).click();
  await expect(page.getByRole('heading', { name: '課程完成' })).toBeVisible();
  await expect(page.getByText('建議再練習：您好、請說慢一點', { exact: true })).toBeVisible();
});

test('口說回饋後立即重練，不會增加獨立成功次數', async ({ page }) => {
  await reachSpeaking(page);
  await rate(page, '順利說出');
  await page.getByRole('button', { name: '再練一次', exact: true }).click();
  await expect(page.getByRole('main')).not.toContainText('안녕하세요');
  await rate(page, '順利說出');
  await page.getByRole('button', { name: '下一題' }).click();
  await rate(page, '猶豫後說出');
  await page.getByRole('button', { name: '再練一次', exact: true }).click();
  await rate(page, '順利說出');
  await page.getByRole('button', { name: '下一題' }).click();
  await rate(page, '說不出來');
  await page.getByRole('button', { name: '下一題' }).click();
  await rate(page, '順利說出');
  await page.getByRole('button', { name: '完成課程' }).click();
  await expect(page.getByRole('main')).toContainText('本次口說獨立順利說出：1 句');
  await expect(page.getByText('建議再練習：請再說一次、請說慢一點', { exact: true })).toBeVisible();
});

type MicMode = 'granted' | 'denied' | 'unsupported' | 'delayed';

interface MicState {
  requests: number;
  activeTracks: number;
  played: number;
  paused: number;
  grant: () => void;
}

async function mockMicrophone(page: Page, mode: MicMode) {
  await page.addInitScript((micMode) => {
    const state: MicState = { requests: 0, activeTracks: 0, played: 0, paused: 0, grant: () => {} };
    Object.defineProperty(window, '__mic', { value: state });

    // A short silent PCM WAV file that browsers can play.
    const samples = 8000;
    const wav = new ArrayBuffer(44 + samples);
    const view = new DataView(wav);
    const write = (offset: number, text: string) => {
      for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
    };
    write(0, 'RIFF');
    view.setUint32(4, 36 + samples, true);
    write(8, 'WAVE');
    write(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, 8000, true);
    view.setUint32(28, 8000, true);
    view.setUint16(32, 1, true);
    view.setUint16(34, 8, true);
    write(36, 'data');
    view.setUint32(40, samples, true);
    new Uint8Array(wav, 44).fill(128);

    if (micMode === 'unsupported') {
      Object.defineProperty(window, 'MediaRecorder', { value: undefined, configurable: true });
      return;
    }

    function createStream() {
      let active = true;
      state.activeTracks++;
      const track = {
        kind: 'audio',
        stop() {
          if (active) {
            active = false;
            state.activeTracks--;
          }
        },
      };
      return { getTracks: () => [track], getAudioTracks: () => [track] };
    }

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          state.requests++;
          if (micMode === 'denied') throw new DOMException('Permission denied', 'NotAllowedError');
          if (micMode === 'delayed') {
            await new Promise<void>((resolve) => { state.grant = resolve; });
          }
          return createStream();
        },
      },
    });

    class Recorder {
      state: 'inactive' | 'recording' = 'inactive';
      mimeType = 'audio/wav';
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: ((event: Event) => void) | null = null;
      onerror: ((event: Event) => void) | null = null;
      static isTypeSupported() { return true; }
      start() { this.state = 'recording'; }
      stop() {
        if (this.state === 'inactive') throw new DOMException('Inactive', 'InvalidStateError');
        this.state = 'inactive';
        setTimeout(() => {
          this.ondataavailable?.({ data: new Blob([wav], { type: 'audio/wav' }) });
          this.onstop?.(new Event('stop'));
        }, 0);
      }
    }
    Object.defineProperty(window, 'MediaRecorder', { value: Recorder, configurable: true });

    const originalPlay = HTMLMediaElement.prototype.play;
    const originalPause = HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.play = function () {
      if (!this.src.includes('/audio/')) state.played++;
      return originalPlay.call(this);
    };
    HTMLMediaElement.prototype.pause = function () {
      if (!this.src.includes('/audio/')) state.paused++;
      return originalPause.call(this);
    };
  }, mode);
}

async function mic(page: Page) {
  return page.evaluate(() => {
    const { requests, activeTracks, played, paused } = (window as unknown as { __mic: MicState }).__mic;
    return { requests, activeTracks, played, paused };
  });
}

test('學習者可錄音並回放，離開題目時清除錄音並釋放麥克風', async ({ page }) => {
  await mockMicrophone(page, 'granted');
  await reachSpeaking(page);
  expect((await mic(page)).requests).toBe(0);

  await page.getByRole('button', { name: '開始錄音' }).click();
  await expect(page.getByRole('button', { name: '停止錄音' })).toBeVisible();
  expect((await mic(page)).activeTracks).toBe(1);
  await page.getByRole('button', { name: '停止錄音' }).click();
  await expect(page.getByRole('button', { name: '播放我的錄音' })).toBeVisible();
  expect((await mic(page)).activeTracks).toBe(0);

  await page.getByRole('button', { name: '顯示答案' }).click();
  await page.getByRole('button', { name: '播放我的錄音' }).click();
  await expect.poll(async () => (await mic(page)).played).toBe(1);
  await page.getByRole('button', { name: '順利說出' }).click();
  await expect(page.getByRole('button', { name: '播放我的錄音' })).toBeVisible();

  await page.getByRole('button', { name: '重新錄音' }).click();
  await expect(page.getByRole('button', { name: '停止錄音' })).toBeVisible();
  await page.getByRole('button', { name: '下一題' }).click();
  await expect.poll(async () => (await mic(page)).activeTracks).toBe(0);
  await expect(page.getByRole('button', { name: '播放我的錄音' })).toHaveCount(0);

  await page.getByRole('button', { name: '開始錄音' }).click();
  await page.getByRole('button', { name: '顯示答案' }).click();
  await expect(page.getByRole('button', { name: '播放我的錄音' })).toBeVisible();
  expect((await mic(page)).activeTracks).toBe(0);

  await page.getByRole('button', { name: '重新錄音' }).click();
  await expect(page.getByRole('button', { name: '停止錄音' })).toBeVisible();
  await page.getByRole('button', { name: '返回首頁' }).click();
  await expect.poll(async () => (await mic(page)).activeTracks).toBe(0);
  await page.getByRole('button', { name: '繼續練習' }).click();
  await expect(page.getByRole('button', { name: '播放我的錄音' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '順利說出' })).toBeVisible();
});

for (const mode of ['denied', 'unsupported'] as const) {
  test(`無法錄音時仍可完成口說自評（${mode}）`, async ({ page }) => {
    await mockMicrophone(page, mode);
    await reachSpeaking(page);
    if (mode === 'denied') {
      await page.getByRole('button', { name: '開始錄音' }).click();
      await expect(page.getByRole('status').filter({ hasText: '麥克風權限未開啟' })).toBeVisible();
    } else {
      await expect(page.getByText(/目前的瀏覽器不支援錄音/)).toBeVisible();
    }
    await rate(page, '順利說出');
    await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('順利說出');
    await page.getByRole('button', { name: '下一題' }).click();
    await expect(page.getByRole('heading', { name: '說出「請再說一次」' })).toBeVisible();
  });
}

test('等待麥克風權限時離開題目，之後取得的麥克風會立即釋放', async ({ page }) => {
  await mockMicrophone(page, 'delayed');
  await reachSpeaking(page);
  await page.getByRole('button', { name: '開始錄音' }).click();
  await expect(page.getByText('等待麥克風權限…')).toBeVisible();
  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.evaluate(() => (window as unknown as { __mic: MicState }).__mic.grant());
  await expect.poll(async () => (await mic(page)).activeTracks).toBe(0);
  await page.getByRole('button', { name: '繼續練習' }).click();
  await expect(page.getByRole('button', { name: '開始錄音' })).toBeVisible();
  await expect(page.getByRole('button', { name: '播放我的錄音' })).toHaveCount(0);
});

test('保留舊版學習進度，未完成的課程可繼續進行口說回想', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T10:00:00+08:00') });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('legacy-seeded')) return;
    sessionStorage.setItem('legacy-seeded', '1');
    const queue = [
      'first-greetings-hello-choice',
      'first-greetings-say-again-choice',
      'first-greetings-say-slowly-choice',
      'first-greetings-say-again-ordering',
      'first-greetings-say-slowly-ordering',
    ];
    localStorage.setItem('korean-learning-progress', JSON.stringify({
      version: 1,
      assessment: null,
      itemProgress: {
        hello: { attempts: 1, needsPractice: true, lastPracticedAt: '2026-12-27T01:00:00.000Z' },
      },
      attempts: [{
        id: 'legacy-attempt',
        sessionId: 'legacy-session',
        lessonId: 'first-greetings',
        exerciseId: 'first-greetings-hello-choice',
        itemId: 'hello',
        type: 'choice',
        answer: '안녕하세요.',
        correct: true,
        usedHint: true,
        retry: false,
        needsPractice: true,
        answeredAt: '2026-12-27T01:00:00.000Z',
        date: '2026-12-27',
      }],
      favorites: ['hello'],
      settings: { speechSpeed: 'slow' },
      studyDates: ['2026-12-27'],
      introducedSentenceIds: ['hello', 'say-again', 'say-slowly'],
      completedLessonIds: [],
      activeSessions: {
        'first-greetings': {
          id: 'legacy-session',
          lessonId: 'first-greetings',
          date: '2026-12-27',
          queue,
          position: 4,
          stage: 'feedback',
          usedHint: false,
          retry: false,
          lastAttemptId: 'legacy-attempt',
          carriedOver: false,
        },
      },
    }));
  });

  await page.goto('./');
  await openBasicScenario(page);
  await expect(page.getByText('累積作答紀錄：1 次')).toBeVisible();
  await expect(page.getByText('本次已完成 5 / 8 題')).toBeVisible();
  await page.getByRole('button', { name: '繼續練習' }).click();
  await expect(page.getByText('第 6 / 8 題')).toBeVisible();
  await expect(page.getByText('口說回想', { exact: true })).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await rate(page, '猶豫後說出');
    await page.getByRole('button', { name: i === 2 ? '完成課程' : '下一題' }).click();
  }
  await expect(page.getByText('累積作答紀錄：4 次')).toBeVisible();
  await expect(page.getByText('建議再練習：您好、請再說一次、請說慢一點')).toBeVisible();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('korean-learning-progress')!));
  expect(saved.favorites).toEqual(['hello']);
  expect(saved.settings.speechSpeed).toBe('slow');
  expect(saved.attempts[0].id).toBe('legacy-attempt');

  await page.reload();
  await expect(page.getByRole('heading', { name: '課程完成' })).toBeVisible();
  await expect(page.getByRole('region', { name: '初次見面' })).toBeVisible();
});

test('手機尺寸的口說回想與錄音畫面沒有水平捲動', async ({ page }) => {
  await mockMicrophone(page, 'granted');
  await page.setViewportSize({ width: 320, height: 568 });
  await reachSpeaking(page);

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

  await check();
  await page.getByRole('button', { name: '查看羅馬拼音' }).click();
  await page.getByRole('button', { name: '查看開頭提示' }).click();
  await page.getByRole('button', { name: '開始錄音' }).click();
  await expect(page.getByRole('button', { name: '停止錄音' })).toBeVisible();
  await check();
  await page.getByRole('button', { name: '顯示答案' }).click();
  await expect(page.getByRole('button', { name: '播放我的錄音' })).toBeVisible();
  await check();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('button', { name: '猶豫後說出' }).click();
  await check();
});
