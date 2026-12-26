import { openBasicScenario } from './helpers';
import { expect, test, type Page } from '@playwright/test';

const vowels: [string, string][] = [
  ['ㅏ', 'a'], ['ㅑ', 'ya'], ['ㅓ', 'eo'], ['ㅕ', 'yeo'], ['ㅗ', 'o'], ['ㅛ', 'yo'], ['ㅜ', 'u'],
  ['ㅠ', 'yu'], ['ㅡ', 'eu'], ['ㅣ', 'i'], ['ㅐ', 'ae'], ['ㅒ', 'yae'], ['ㅔ', 'e'], ['ㅖ', 'ye'],
  ['ㅘ', 'wa'], ['ㅙ', 'wae'], ['ㅚ', 'oe'], ['ㅝ', 'wo'], ['ㅞ', 'we'], ['ㅟ', 'wi'], ['ㅢ', 'ui'],
];

async function completeAssessment(page: Page) {
  await page.getByRole('button', { name: '開始母音測驗' }).click();
  for (const [index, [vowel, romanization]] of vowels.entries()) {
    await expect(page.getByText(`第 ${index + 1} / 21 題`)).toBeVisible();
    await expect(page.getByLabel('測驗母音')).toHaveText(vowel);
    if (vowel === 'ㅓ') {
      await page.getByRole('group', { name: '答案選項' }).getByRole('button').filter({ hasNotText: /^eo$/ }).first().click();
    } else if (vowel === 'ㅢ') {
      await page.getByRole('button', { name: '不確定' }).click();
    } else {
      await page.getByRole('button', { name: romanization, exact: true }).click();
    }
  }
  await expect(page.getByRole('heading', { name: '母音測驗結果' })).toBeVisible();
}

test('首次使用完成 21 個母音測驗後，保存結果並優先教學不熟悉的母音', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T10:00:00+08:00') });
  await page.goto('./');
  await expect(page.getByRole('heading', { name: '先了解您記得哪些母音' })).toBeVisible();
  await completeAssessment(page);

  const result = page.getByRole('region', { name: '母音測驗結果' });
  await expect(result).toContainText('答對 19 個');
  await expect(result).toContainText('優先學習：ㅓ、ㅢ');
  await expect(result).toContainText('2026-12-28');

  await page.reload();
  await expect(result).toContainText('優先學習：ㅓ、ㅢ');
  await page.getByRole('button', { name: '開始韓文課程' }).click();
  await page.getByRole('button', { name: '開始優先學習的母音' }).click();
  await expect(page.getByText('第 1 / 2 題')).toBeVisible();
  await expect(page.getByRole('region', { name: '韓文示範' })).toContainText('ㅓ');
});
test('跳過母音測驗後可立即開始旅遊句子，韓文課程從簡短母音複習開始', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '跳過測驗' }).click();
  await expect(page.getByRole('heading', { name: '已跳過母音測驗' })).toBeVisible();
  await page.getByRole('button', { name: '開始旅遊句子' }).click();
  await expect(page.getByText('annyeonghaseyo.', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '開始母音測驗' })).toHaveCount(0);
  await page.getByRole('link', { name: '開啟韓文課程' }).click();
  await page.getByRole('button', { name: '開始簡短母音複習' }).click();
  await expect(page.getByText('第 1 / 4 題')).toBeVisible();
  await expect(page.getByRole('region', { name: '韓文示範' })).toContainText('ㅏ');
});

test('完成母音測驗後可立即開始旅遊句子，隔天可複習答對的母音', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T10:00:00+08:00') });
  await page.goto('./');
  await page.getByRole('button', { name: '開始母音測驗' }).click();
  await page.getByRole('button', { name: 'a', exact: true }).click();
  await page.reload();
  await expect(page.getByText('第 2 / 21 題')).toBeVisible();

  for (const [, romanization] of vowels.slice(1)) {
    await page.getByRole('button', { name: romanization, exact: true }).click();
  }
  await expect(page.getByRole('region', { name: '母音測驗結果' })).toContainText('答對 21 個');
  await page.getByRole('button', { name: '開始旅遊句子' }).click();
  await expect(page.getByText('annyeonghaseyo.', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.getByRole('link', { name: '開啟韓文課程' }).click();
  await expect(page.getByText('下一次複習：2026-12-28')).toBeVisible();
  await expect(page.getByRole('button', { name: '開始韓文複習' })).toHaveCount(0);

  await page.clock.setSystemTime(new Date('2026-12-28T10:00:00+08:00'));
  await page.reload();
  await page.getByRole('button', { name: '開始韓文複習' }).click();
  await expect(page.getByText('第 1 / 21 題')).toBeVisible();
  await expect(page.getByLabel('題目韓文')).toHaveText('ㅏ');
});

async function openHangul(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: '跳過測驗' }).click();
  await page.getByRole('button', { name: '開始韓文課程' }).click();
  await expect(page.getByRole('heading', { name: '韓文課程', exact: true })).toBeVisible();
}

async function checkHangulLayout(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

async function completeHangulLesson(page: Page, title: string, expected: [string, string][]) {
  const startName = title === '21 個母音' ? '開始 21 個母音' : `開始${title}`;
  await page.getByRole('button', { name: startName, exact: true }).click();
  const seen: string[] = [];
  for (let index = 0; index < expected.length; index++) {
    await expect(page.getByText(`第 ${index + 1} / ${expected.length} 題`)).toBeVisible();
    const demo = page.getByRole('region', { name: '韓文示範' });
    await expect(demo).toBeVisible();
    const display = (await demo.locator('[lang="ko"]').innerText()).trim();
    const entry = expected.find(([korean]) => korean === display);
    expect(entry, `未預期的示範內容：${display}`).toBeDefined();
    seen.push(display);

    await page.getByRole('button', { name: '開始作答' }).click();
    const options = page.getByRole('group', { name: '答案選項' });
    await expect(options.getByRole('button')).toHaveCount(3);

    if (index === 0) {
      await checkHangulLayout(page);
      const wrong = options.getByRole('button').filter({ hasNotText: new RegExp(`^${entry![1]}$`) }).first();
      const wrongText = (await wrong.innerText()).trim();
      await wrong.click();
      const feedback = page.getByRole('region', { name: '作答回饋' });
      await expect(feedback).toContainText('再看一次正確答案');
      await expect(feedback).toContainText(`您選擇了「${wrongText}」`);
      await expect(feedback).toContainText(`正確答案是「${entry![1]}」`);
      await checkHangulLayout(page);
      await page.getByRole('button', { name: '再練一次' }).click();
    }

    await options.getByRole('button', { name: entry![1], exact: true }).click();
    await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('答對了');
    await page.getByRole('button', { name: index === expected.length - 1 ? '完成課程' : '下一題' }).click();
  }
  expect([...seen].sort()).toEqual(expected.map(([korean]) => korean).sort());
  await expect(page.getByRole('heading', { name: '韓文課程完成' })).toBeVisible();
  await page.getByRole('button', { name: '返回韓文課程' }).click();
  await page.reload();
  await expect(page.getByRole('region', { name: title, exact: true })).toContainText('已完成');
  await expect(page.getByRole('region', { name: title, exact: true })).toContainText(`已練習 ${expected.length} / ${expected.length} 項`);
}

test('基本子音課程提供辨認、拼讀、錯誤回饋與重練', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openHangul(page);
  await completeHangulLesson(page, '基本子音', [
    ['ㄱ', 'ga'], ['ㄴ', '나'], ['ㄷ', 'da'], ['ㄹ', '라'], ['ㅁ', 'ma'],
    ['ㅂ', '바'], ['ㅅ', 'sa'], ['ㅇ', '아'], ['ㅈ', 'ja'], ['ㅎ', '하'],
  ]);
});

test('送氣音課程練習送出氣流的子音', async ({ page }) => {
  await openHangul(page);
  await completeHangulLesson(page, '送氣音', [
    ['ㅋ', 'ka'], ['ㅌ', '타'], ['ㅍ', 'pa'], ['ㅊ', '차'],
  ]);
});

test('緊音課程練習喉嚨用力的子音', async ({ page }) => {
  await openHangul(page);
  await completeHangulLesson(page, '緊音', [
    ['ㄲ', 'kka'], ['ㄸ', '따'], ['ㅃ', 'ppa'], ['ㅆ', '싸'], ['ㅉ', 'jja'],
  ]);
});

test('音節組合課程練習組合子音與母音', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openHangul(page);
  await completeHangulLesson(page, '音節組合', [
    ['고', '고'], ['네', 'ne'], ['시', '시'], ['무', 'mu'], ['주', '주'], ['해', 'hae'],
  ]);
});

test('收音課程練習音節底部的子音', async ({ page }) => {
  await openHangul(page);
  await completeHangulLesson(page, '收音', [
    ['안', 'an'], ['말', 'ㄹ'], ['방', 'bang'], ['감', 'ㅁ'],
    ['국', 'guk'], ['밥', 'ㅂ'], ['옷', 'ot'],
  ]);
});

test('連音課程練習旅遊句子中的連音', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openHangul(page);
  await completeHangulLesson(page, '常見連音', [
    ['물을 주세요.', '무를 주세요.'],
    ['한국어를 배워요.', '한구거를 배워요.'],
    ['밥을 주세요.', '바블 주세요.'],
    ['여기 있어요.', '여기 이써요.'],
  ]);
});

async function mockHangulSpeech(page: Page, available = true) {
  await page.addInitScript((hasKorean) => {
    const spoken: string[] = [];
    Object.defineProperty(window, '__hangulSpoken', { value: spoken });
    const synth = Object.assign(new EventTarget(), {
      speaking: false,
      pending: false,
      getVoices: () => hasKorean ? [{ name: 'Yuna', lang: 'ko-KR' }] : [],
      cancel: () => {},
      speak: (utterance: SpeechSynthesisUtterance) => { spoken.push(utterance.text); },
    });
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        text: string;
        constructor(text: string) { this.text = text; }
      },
      configurable: true,
    });
  }, available);
}

async function hangulSpoken(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __hangulSpoken: string[] }).__hangulSpoken);
}

test('靜音模式下可完成韓文練習，並保留靜音設定', async ({ page }) => {
  await mockHangulSpeech(page);
  await openHangul(page);
  await page.getByRole('button', { name: '開始送氣音', exact: true }).click();
  await expect.poll(() => hangulSpoken(page)).toEqual(['카']);
  const silent = page.getByRole('button', { name: '靜音模式', exact: true });
  await silent.click();
  await expect(silent).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '正常朗讀' })).toHaveCount(0);

  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('button', { name: 'ka', exact: true }).click();
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('答對了');
  await page.reload();
  await expect(page.getByText('第 2 / 4 題')).toBeVisible();
  await expect(silent).toHaveAttribute('aria-pressed', 'true');

  for (const answer of ['타', 'pa', '차']) {
    await page.getByRole('button', { name: '開始作答' }).click();
    await page.getByRole('button', { name: answer, exact: true }).click();
    await page.getByRole('button', { name: answer === '차' ? '完成課程' : '下一題' }).click();
  }
  await expect(page.getByRole('heading', { name: '韓文課程完成' })).toBeVisible();
  expect(await hangulSpoken(page)).toEqual([]);

  await silent.click();
  await expect(silent).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: '返回韓文課程' }).click();
  await page.getByRole('button', { name: '開始緊音', exact: true }).click();
  await expect.poll(() => hangulSpoken(page)).toEqual(['까']);
});

test('無法播放韓語語音時仍可完成韓文練習', async ({ page }) => {
  await mockHangulSpeech(page, false);
  await openHangul(page);
  await page.getByRole('button', { name: '開始緊音', exact: true }).click();
  await expect(page.getByText(/目前無法使用韓語語音/)).toBeVisible();
  const answers = ['kka', '따', 'ppa', '싸', 'jja'];
  for (const [index, answer] of answers.entries()) {
    await page.getByRole('button', { name: '開始作答' }).click();
    await page.getByRole('button', { name: answer, exact: true }).click();
    await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('答對了');
    await page.getByRole('button', { name: index === answers.length - 1 ? '完成課程' : '下一題' }).click();
  }
  await expect(page.getByRole('heading', { name: '韓文課程完成' })).toBeVisible();
  expect(await hangulSpoken(page)).toEqual([]);
});

test('母音課程涵蓋全部 21 個母音', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openHangul(page);
  await checkHangulLayout(page);
  await completeHangulLesson(page, '21 個母音', vowels.map(([vowel, romanization], index) => [
    vowel, index % 2 === 1 ? vowel : romanization,
  ]));
});

test('韓文練習保存提示與中斷進度，並保留既有旅遊課程進度', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T10:00:00+08:00') });
  await page.goto('./');
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('button', { name: '안녕하세요.', exact: true }).click();
  await page.getByRole('button', { name: '下一題' }).click();
  await page.getByRole('button', { name: '返回首頁' }).click();

  await page.getByRole('link', { name: '開啟韓文課程' }).click();
  await page.getByRole('button', { name: '開始送氣音', exact: true }).click();
  await page.getByRole('button', { name: '開始作答' }).click();
  await expect(page.getByText('ka', { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: '查看提示' }).click();
  await page.reload();
  await expect(page.getByText(/提示：/)).toBeVisible();
  await page.getByRole('button', { name: 'ka', exact: true }).click();
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('使用了提示');

  await page.getByRole('button', { name: '返回首頁' }).click();
  await openBasicScenario(page);
  await expect(page.getByText('累積作答紀錄：1 次')).toBeVisible();
  await page.getByRole('button', { name: '繼續練習' }).click();
  await expect(page.getByText('第 2 / 8 題')).toBeVisible();

  await page.clock.setSystemTime(new Date('2026-12-28T10:00:00+08:00'));
  await page.goto('./#/hangul');
  await page.reload();
  await page.getByRole('button', { name: '繼續送氣音' }).click();
  await expect(page.getByText('第 1 / 3 題')).toBeVisible();
  await expect(page.getByText('先前完成的作答已保留，今天從剩下的題目繼續。')).toBeVisible();
  await expect(page.getByRole('region', { name: '韓文示範' })).toContainText('ㅌ');
});
