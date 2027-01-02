import { expect, test, type Page } from '@playwright/test';
import { course } from '../src/content';
import type { Attempt } from '../src/progress';
import { breakClips, clips, finishClip, mockClips, repairClips } from './audio-helper';
import { mockSpeech, button, goHome, openWithProgress } from './helpers';

const builtIn = (page: Page) => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);
function recall(id: string): Attempt {
  return {
    id, sessionId: 'old-session', lessonId: 'airport-baggage-dialogue-lesson',
    exerciseId: 'simulation-airport-baggage-dialogue-original-turn-2', itemId: 'airport-personal',
    type: 'speaking', answer: '順利說出', correct: true, usedHint: false, retry: false, needsPractice: false,
    answeredAt: '2026-12-26T01:30:00.000Z', date: '2026-12-26', speakingRating: 'fluent', independentSuccess: true,
  };
}

/** Opens the two-sentence partner turn of the baggage dialogue variation. */
function openSimulation(page: Page, attempts: Attempt[] = []) {
  const lessonId = 'simulation-airport-baggage-dialogue';
  const scriptId = `${lessonId}-variation-1`;
  return openWithProgress(page, `lesson/${lessonId}`, {
    attempts,
    completedLessonIds: ['airport-baggage-dialogue-lesson'],
    completedSimulations: { 'airport-baggage-dialogue': 1 },
    activeSessions: {
      [lessonId]: {
        id: 'sim', lessonId, date: '2026-12-27',
        queue: [1, 2, 3].map((turn) => `${scriptId}-turn-${turn}`), position: 1, stage: 'question',
        usedHint: false, retry: false, lastAttemptId: null, carriedOver: false, includesSpeaking: true,
        simulation: { scriptId, attemptIds: [] },
      },
    },
  });
}

test('對話模擬依序播放多句變化句，全部播完才開始計時', async ({ page }) => {
  await mockSpeech(page, { separateClips: true, recordAs: '__spoken' });
  await mockClips(page, { autoEnd: false });
  await openSimulation(page, [recall('a'), recall('b')]);
  const timer = page.getByRole('timer');

  await button(page, '播放對方的韓語').click();
  expect((await clips(page)).played).toEqual(['airport-baggage-alt-slow']);
  await finishClip(page);
  expect((await clips(page)).playing).toBe('airport-customs-ask-slow');
  await expect(timer).toContainText('語音播放結束後開始計時');
  await finishClip(page);
  await expect(timer).toContainText('剩餘 15 秒');

  await button(page, '正常朗讀').click();
  expect((await clips(page)).playing).toBe('airport-baggage-alt-normal');

  await button(page, '顯示答案').click();
  expect((await clips(page)).playing).toBe('airport-personal-normal');
  await button(page, '順利說出').click();
  await page.getByRole('region', { name: '作答回饋' }).getByRole('button', { name: '慢速朗讀' }).click();
  expect((await clips(page)).playing).toBe('airport-personal-slow');
  await button(page, '下一回合').click();
  expect((await clips(page)).playing).toBe('airport-customs-alt-slow');
  expect(await builtIn(page)).toEqual([]);
});

test('從課程完成畫面進入對話模擬時，對方的第一句會繼續播放', async ({ page }) => {
  await mockSpeech(page, { separateClips: true, recordAs: '__spoken' });
  await mockClips(page, { autoEnd: false });
  const lesson = course.lessons.find((item) => item.dialogueIds.includes('immigration-dialogue'))!;
  const queue = [lesson.exercises[0].id];
  await openWithProgress(page, `lesson/${lesson.id}`, {
    completedLessonIds: [lesson.id],
    activeSessions: {
      [lesson.id]: {
        id: 'done', lessonId: lesson.id, date: '2026-12-27', queue, position: queue.length, stage: 'question',
        usedHint: false, retry: false, lastAttemptId: null, carriedOver: false, includesSpeaking: true,
      },
    },
  });
  await expect(page.getByRole('heading', { name: '課程完成' })).toBeVisible();

  await button(page, '開始對話模擬：入境審查').click();
  await expect(page.getByRole('heading', { name: '輪到您回應' })).toBeVisible();
  expect((await clips(page)).playing).toBe('immigration-passport-slow');

  await goHome(page);
  expect((await clips(page)).playing).toBeNull();
});

test('沒有內建語音時，對話模擬仍可播放朗讀音檔', async ({ page }) => {
  await mockSpeech(page, { separateClips: true, available: false });
  await mockClips(page);
  await openSimulation(page);
  await button(page, '播放對方的韓語').click();
  await expect.poll(async () => (await clips(page)).played).toEqual(['airport-baggage-alt-slow', 'airport-customs-ask-slow']);
  await expect(button(page, '正常朗讀')).toBeEnabled();
  await expect(page.getByText(/目前無法使用韓語語音/)).toHaveCount(0);
});

test('對話模擬的朗讀音檔和內建語音都無法使用時可改做替代練習', async ({ page }) => {
  await mockSpeech(page, { separateClips: true, available: false });
  await mockClips(page, { failing: ['airport-customs-ask'] });
  await openSimulation(page);
  await button(page, '播放對方的韓語').click();
  await expect(page.getByText(/目前無法使用韓語語音/)).toBeVisible();
  await expect(button(page, '顯示答案')).toBeDisabled();
  await button(page, '改做不需語音的練習').click();
  await expect(page.getByRole('region', { name: '對方的回應' }).locator('.korean')).toHaveCount(2);
});

test('對話模擬播放失敗後不計時，重試成功才從頭計時', async ({ page }) => {
  await mockSpeech(page, { separateClips: true, available: false });
  await mockClips(page, { failing: ['airport-customs-ask'] });
  await openSimulation(page, [recall('a'), recall('b')]);
  const timer = page.getByRole('timer');

  await button(page, '播放對方的韓語').click();
  await expect(page.getByText(/目前無法使用韓語語音/)).toBeVisible();
  await expect(button(page, '顯示答案')).toBeDisabled();
  await expect(timer).toContainText('語音播放結束後開始計時');

  await repairClips(page);
  await page.clock.fastForward(61_000);
  await expect(timer).toContainText('語音播放結束後開始計時');
  await button(page, '播放對方的韓語').click();
  await expect(timer).toContainText('剩餘 15 秒');
  await button(page, '顯示答案').click();
  await expect(timer).toContainText('回應時間：0 秒');
});

test('對話模擬重播失敗後重新整理，計時等到再次播完才接著計算', async ({ page }) => {
  await mockSpeech(page, { separateClips: true, available: false });
  await mockClips(page);
  await openSimulation(page, [recall('a'), recall('b')]);
  const timer = page.getByRole('timer');

  await button(page, '播放對方的韓語').click();
  await expect(timer).toContainText('剩餘 15 秒');
  await page.clock.fastForward(5_000);
  await breakClips(page, ['airport-baggage-alt']);
  await button(page, '正常朗讀').click();
  await expect(button(page, '顯示答案')).toBeDisabled();

  await page.reload();
  await expect(button(page, '顯示答案')).toBeDisabled();
  await expect(timer).toContainText('語音播放結束後開始計時');
  await page.clock.fastForward(20_000);

  await button(page, '播放對方的韓語').click();
  await expect(timer).toContainText('剩餘 10 秒');
  await button(page, '顯示答案').click();
  await expect(timer).toContainText('回應時間：5 秒');
});

test('韓文課程播放對應項目與語速的朗讀音檔', async ({ page }) => {
  await mockSpeech(page, { separateClips: true, recordAs: '__spoken' });
  await mockClips(page);
  await openWithProgress(page, 'hangul', { assessment: { status: 'skipped', completedAt: '2026-12-27T01:00:00.000Z' } });
  await button(page, '開始簡短母音複習').click();
  await button(page, '慢速朗讀').click();
  await button(page, '開始作答').click();
  await button(page, 'a').click();
  await button(page, '正常朗讀').click();
  await button(page, '下一題').click();
  expect((await clips(page)).played).toEqual([
    'hangul-vowel-a-normal', 'hangul-vowel-a-slow', 'hangul-vowel-a-slow', 'hangul-vowel-a-normal', 'hangul-vowel-eo-normal',
  ]);
  const path = await page.evaluate(() => (window as unknown as { __clips: { played: string[] } }).__clips.played[0]);
  expect((await page.request.get(path)).headers()['content-type']).toContain('audio');
  expect(await builtIn(page)).toEqual([]);
});

test('韓文複習播放朗讀音檔', async ({ page }) => {
  await mockClips(page);
  await openWithProgress(page, 'hangul', {
    hangul: {
      items: {
        'hangul-vowel-a': {
          attempts: 1, needsPractice: false, introduced: true, lastPracticedAt: '2026-12-26T01:00:00.000Z',
          reviewDate: '2026-12-27', successes: 1,
        },
      },
      sessions: {}, completedLessonIds: [], attempts: [],
    },
  });
  await button(page, '開始韓文複習').click();
  await button(page, 'a').click();
  expect((await clips(page)).played).toEqual(['hangul-vowel-a-normal']);
});

test('韓文項目的朗讀音檔載入失敗時，內建語音讀出實際讀音', async ({ page }) => {
  await mockSpeech(page, { separateClips: true, recordAs: '__spoken' });
  await mockClips(page, { failing: ['hangul-vowel-a'] });
  await openWithProgress(page, 'hangul');
  await button(page, '開始 21 個母音').click();
  await expect.poll(() => builtIn(page)).toEqual(['아']);
});
