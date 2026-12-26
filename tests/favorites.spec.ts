import { openBasicScenario } from './helpers';
import { expect, test } from '@playwright/test';

test('沒有收藏句時顯示空狀態，且無法開始收藏句練習', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: '查看收藏句' }).click();
  await expect(page.getByRole('heading', { name: '收藏句', exact: true })).toBeVisible();
  await expect(page.getByText('目前沒有收藏句。', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: /^(開始|繼續)收藏句練習$/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: '收藏句', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回首頁' }).click();
  await expect(page.getByRole('heading', { name: '旅遊韓語練習' })).toBeVisible();
});

test('課程示範與收藏列表可加入及取消收藏句，重新載入後仍保留', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await page.getByRole('button', { name: '加入收藏：您好', exact: true }).click();
  await expect(page.getByRole('button', { name: '取消收藏：您好', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: '取消收藏：您好', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.getByRole('link', { name: '查看收藏句' }).click();
  const list = page.getByRole('list', { name: '收藏句列表' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('안녕하세요.');
  await list.getByRole('button', { name: '取消收藏：您好', exact: true }).click();
  await page.reload();
  await expect(page.getByText('目前沒有收藏句。', { exact: false })).toBeVisible();

  await page.getByText('從課程句子中選擇', { exact: true }).click();
  const choices = page.getByRole('list', { name: '可收藏的課程句子' });
  await choices.getByRole('button', { name: '加入收藏：您好', exact: true }).click();
  await choices.getByRole('button', { name: '加入收藏：請說慢一點', exact: true }).click();
  await page.reload();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.getByRole('button', { name: '繼續練習' }).click();
  await page.getByRole('button', { name: '取消收藏：您好', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '加入收藏：您好', exact: true })).toBeVisible();
});

test('練習回饋可加入及取消收藏句，保留既有課程進度', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('button', { name: '안녕하세요.', exact: true }).click();
  const feedback = page.getByRole('region', { name: '作答回饋' });
  await feedback.getByRole('button', { name: '加入收藏：您好', exact: true }).click();
  await feedback.getByRole('button', { name: '取消收藏：您好', exact: true }).click();
  await feedback.getByRole('button', { name: '加入收藏：您好', exact: true }).click();
  await page.reload();
  await expect(page.getByText('第 2 / 8 題')).toBeVisible();
  await page.getByRole('button', { name: '返回首頁' }).click();
  await openBasicScenario(page);
  await expect(page.getByText('累積作答紀錄：1 次')).toBeVisible();
  await page.getByRole('link', { name: '返回所有旅遊情境' }).click();
  await page.getByRole('link', { name: '查看收藏句' }).click();
  const list = page.getByRole('list', { name: '收藏句列表' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('안녕하세요.');

  await page.getByRole('button', { name: '返回首頁' }).click();
  await openBasicScenario(page);
  await page.getByRole('region', { name: '聽力練習', exact: true }).getByRole('button', { name: '開始聽力練習' }).click();
  await page.getByRole('button', { name: '靜音模式' }).click();
  await page.getByRole('button', { name: '您好。很高興見到您。', exact: true }).click();
  await feedback.getByRole('button', { name: '加入收藏：您好。很高興見到您', exact: true }).click();
  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.getByRole('link', { name: '查看收藏句' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list).toContainText('안녕하세요. 만나서 반가워요.');
});

test('完整課程對話可加入及取消收藏句', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    localStorage.setItem('korean-learning-progress', JSON.stringify({
      version: 1,
      assessment: { status: 'skipped', completedAt: '2026-12-27T01:00:00.000Z' },
      itemProgress: {},
      attempts: [],
      favorites: ['hello'],
      settings: { speechSpeed: 'normal', silentMode: true },
      studyDates: [],
      introducedSentenceIds: ['hello'],
      completedLessonIds: ['first-greetings'],
      activeSessions: {
        'first-greetings': {
          id: 'completed-session',
          lessonId: 'first-greetings',
          date: '2026-12-27',
          queue: ['first-greetings-hello-choice'],
          position: 1,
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
  await openBasicScenario(page);
  await page.getByRole('link', { name: '查看課程對話' }).click();
  const dialogue = page.getByRole('region', { name: '初次見面' });
  await dialogue.getByRole('button', { name: '取消收藏：您好', exact: true }).click();
  await dialogue.getByRole('button', { name: '加入收藏：請再說一次', exact: true }).click();
  await dialogue.getByRole('button', { name: '加入收藏：好的，我會慢慢說', exact: true }).click();
  await page.reload();
  await expect(dialogue.getByRole('button', { name: '加入收藏：您好', exact: true })).toBeVisible();
  await expect(dialogue.getByRole('button', { name: '取消收藏：請再說一次', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.getByRole('link', { name: '查看收藏句' }).click();
  const items = page.getByRole('list', { name: '收藏句列表' }).getByRole('listitem');
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText('다시 한번 말해 주세요.');
  await expect(items.nth(1)).toContainText('네, 천천히 말할게요.');
});

test('只練習收藏句，結果更新共用進度與複習安排', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T10:00:00+08:00') });
  await page.goto('./');
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('button', { name: '안녕하세요.', exact: true }).click();
  await page.getByRole('button', { name: '返回首頁' }).click();

  await page.getByRole('link', { name: '查看收藏句' }).click();
  await page.getByText('從課程句子中選擇', { exact: true }).click();
  await page.getByRole('button', { name: '加入收藏：請再說一次', exact: true }).click();
  await page.getByRole('button', { name: '開始收藏句練習' }).click();

  await expect(page.getByText('第 1 / 1 題')).toBeVisible();
  await expect(page.getByText('先看示範')).toBeVisible();
  await expect(page.getByText('다시 한번 말해 주세요.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '開始作答' }).click();
  await expect(page.getByRole('heading', { name: '說出「請再說一次」' })).toBeVisible();
  await expect(page.getByText('다시 한번 말해 주세요.', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('timer')).toHaveCount(0);
  await page.getByRole('button', { name: '查看開頭提示' }).click();
  await page.getByRole('button', { name: '顯示答案' }).click();
  await page.getByRole('button', { name: '順利說出' }).click();
  const feedback = page.getByRole('region', { name: '作答回饋' });
  await expect(feedback).toContainText('使用了提示');
  await expect(feedback).toContainText('下一次複習：2026-12-28');
  await page.getByRole('button', { name: '完成收藏句練習' }).click();
  await expect(page.getByRole('heading', { name: '收藏句練習完成' })).toBeVisible();
  await page.getByRole('link', { name: '返回收藏句' }).click();
  await expect(page.getByRole('list', { name: '收藏句列表' })).toContainText('複習日期：2026-12-28');

  await page.getByRole('button', { name: '返回首頁' }).click();
  await openBasicScenario(page);
  await expect(page.getByText('本次已完成 1 / 8 題')).toBeVisible();
  await page.getByRole('link', { name: '返回所有旅遊情境' }).click();
  const review = page.getByRole('region', { name: '間隔複習', exact: true });
  const card = review.getByRole('listitem').filter({ has: page.getByText('請再說一次', { exact: true }) });
  await expect(card).toContainText('需要再練習');
  await expect(card).toContainText('成功口說 0 天');

  await page.clock.setSystemTime(new Date('2026-12-28T10:00:00+08:00'));
  await page.reload();
  await expect(review).toContainText('今天有 2 項到期複習。');
  await page.getByRole('link', { name: '查看收藏句' }).click();
  await page.getByRole('button', { name: '開始收藏句練習' }).click();
  await expect(page.getByRole('heading', { name: '說出「請再說一次」' })).toBeVisible();
  await page.getByRole('button', { name: '顯示答案' }).click();
  await page.getByRole('button', { name: '順利說出' }).click();
  await expect(feedback).toContainText('下一次複習：2026-12-29');
  await page.getByRole('button', { name: '完成收藏句練習' }).click();
  await page.getByRole('button', { name: '回到首頁' }).click();
  await page.reload();
  await expect(card).toContainText('成功口說 1 天');
  await expect(card).toContainText('複習日期：2026-12-29');
  await expect(review).toContainText('今天有 1 項到期複習。');
});

test('收藏句練習支援靜音模式，接續時只練習目前的收藏句', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.defineProperty(window, '__spoken', { value: spoken });
    const synth = Object.assign(new EventTarget(), {
      speaking: false,
      pending: false,
      getVoices: () => [{ name: 'Yuna', lang: 'ko-KR' }],
      cancel: () => {},
      speak: (utterance: SpeechSynthesisUtterance) => {
        spoken.push(utterance.text);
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
  const spoken = () => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);
  const checkLayout = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  };

  await page.goto('./');
  await page.getByRole('button', { name: '靜音模式' }).click();
  await checkLayout();
  await page.getByRole('link', { name: '查看收藏句' }).click();
  await checkLayout();
  await page.getByText('從課程句子中選擇', { exact: true }).click();
  await checkLayout();
  for (const name of ['請再說一次', '請說慢一點', '您好。很高興見到您']) {
    await page.getByRole('button', { name: `加入收藏：${name}`, exact: true }).click();
  }
  await checkLayout();
  await page.getByRole('button', { name: '開始收藏句練習' }).click();
  await expect(page.getByText('第 1 / 3 題')).toBeVisible();
  await checkLayout();
  await page.getByRole('button', { name: '開始作答' }).click();
  await expect(page.getByText('靜音模式 · 詞語排序')).toBeVisible();
  for (const word of ['다시', '한번', '말해', '주세요']) {
    await page.getByRole('group', { name: '可選詞語' }).getByRole('button', { name: word, exact: true }).click();
  }
  await page.getByRole('button', { name: '確認答案' }).click();
  const feedback = page.getByRole('region', { name: '作答回饋' });
  await expect(feedback).toContainText('不計入口說或聽力成功紀錄');
  await checkLayout();

  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.getByRole('link', { name: '查看收藏句' }).click();
  const list = page.getByRole('list', { name: '收藏句列表' });
  await list.getByRole('button', { name: '取消收藏：請說慢一點', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: '繼續收藏句練習' }).click();
  await expect(page.getByText('第 2 / 2 題')).toBeVisible();
  await expect(page.getByText('靜音模式 · 閱讀選擇')).toBeVisible();
  await expect(page.getByText('안녕하세요. 만나서 반가워요.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '您好。很高興見到您。', exact: true }).click();
  expect(await spoken()).toEqual([]);
  await page.getByRole('button', { name: '完成收藏句練習' }).click();
  await expect(page.getByRole('heading', { name: '收藏句練習完成' })).toBeVisible();
  await expect(page.getByRole('region', { name: '延後的練習' })).toContainText('有 2 題延後的口說與聽力練習');
  await checkLayout();

  await page.getByRole('button', { name: '靜音模式' }).click();
  await page.getByRole('link', { name: '返回收藏句' }).click();
  await list.getByRole('button', { name: '取消收藏：請再說一次', exact: true }).click();
  await page.getByRole('button', { name: '開始收藏句練習' }).click();
  await expect(page.getByText('第 1 / 1 題')).toBeVisible();
  await page.getByRole('button', { name: '播放聽力' }).click();
  await page.getByRole('button', { name: '您好。很高興見到您。', exact: true }).click();
  await expect(feedback).toContainText('答對了');
  await feedback.getByRole('button', { name: '取消收藏：您好。很高興見到您', exact: true }).click();
  await page.getByRole('button', { name: '完成收藏句練習' }).click();
  await page.getByRole('link', { name: '返回收藏句' }).click();
  await expect(page.getByText('目前沒有收藏句。', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: /^(開始|繼續)收藏句練習$/ })).toHaveCount(0);
  await page.emulateMedia({ colorScheme: 'dark' });
  await checkLayout();

  await page.getByRole('button', { name: '返回首頁' }).click();
  await expect(page.getByRole('region', { name: '延後的練習' })).toContainText('有 1 題延後的口說與聽力練習');
});

test('收藏句練習在兩次回想後計時，超時安排隔天複習', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T10:00:00+08:00') });
  await page.goto('./#/favorites');
  await page.getByText('從課程句子中選擇', { exact: true }).click();
  await page.getByRole('button', { name: '加入收藏：您好', exact: true }).click();

  for (let index = 0; index < 2; index++) {
    await page.getByRole('button', { name: '開始收藏句練習' }).click();
    if (index === 0) await page.getByRole('button', { name: '開始作答' }).click();
    await expect(page.getByRole('timer')).toHaveCount(0);
    await page.getByRole('button', { name: '顯示答案' }).click();
    await page.getByRole('button', { name: '順利說出' }).click();
    await page.getByRole('button', { name: '完成收藏句練習' }).click();
    await page.getByRole('link', { name: '返回收藏句' }).click();
  }

  await page.getByRole('button', { name: '開始收藏句練習' }).click();
  await expect(page.getByRole('timer')).toContainText('15');
  await page.clock.runFor(16000);
  await expect(page.getByText(/已達 15 秒/)).toBeVisible();
  await page.getByRole('button', { name: '顯示答案' }).click();
  await page.getByRole('button', { name: '順利說出' }).click();
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('超過 15 秒');
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('下一次複習：2026-12-28');
});

test('示範時取消收藏會略過該句，失敗的收藏句會在同次練習重現', async ({ page }) => {
  await page.goto('./#/favorites');
  await page.getByText('從課程句子中選擇', { exact: true }).click();
  await page.getByRole('button', { name: '加入收藏：您好', exact: true }).click();
  await page.getByRole('button', { name: '加入收藏：請說慢一點', exact: true }).click();
  await page.getByRole('button', { name: '開始收藏句練習' }).click();
  await page.getByRole('button', { name: '取消收藏：您好', exact: true }).click();
  await expect(page.getByText('第 1 / 1 題')).toBeVisible();
  await expect(page.getByText('천천히 말해 주세요.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('button', { name: '顯示答案' }).click();
  await page.getByRole('button', { name: '說不出來' }).click();
  await page.getByRole('button', { name: '下一題' }).click();
  await expect(page.getByText('口說回想 · 再練一次', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '說出「請說慢一點」' })).toBeVisible();
  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.getByRole('link', { name: '查看收藏句' }).click();
  await page.getByRole('list', { name: '收藏句列表' }).getByRole('button', { name: '取消收藏：請說慢一點', exact: true }).click();
  await expect(page.getByText('目前沒有收藏句。', { exact: false })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: '旅遊韓語練習' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: '收藏句練習完成' })).toBeVisible();
});
