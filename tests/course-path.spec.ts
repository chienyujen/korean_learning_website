import { course } from '../src/content';
import { hangulLessons, vowelItems } from '../src/hangul-content';
import { answerVisibleQuestion } from './practice-helper';
import { expect, test } from '@playwright/test';
import { button, coursePath, goHome, mockSpeech, openNodeMenu, openWithProgress, startPathLesson, pathNode, pathSection } from './helpers';

const sections = [
  ['基本問候與求助', '21 個母音', '基本問候與溝通求助'],
  ['餐廳與咖啡店', '基本子音', '餐廳入座與點餐'],
  ['交通與問路', '送氣音', '購買與加值交通卡'],
  ['購物與付款', '緊音', '詢問商品價格'],
  ['飯店入住', '音節組合', '辦理飯店入住'],
  ['機場與入境', '收音', '入境審查'],
  ['緊急情況', '常見連音', '身體不適'],
];

test('課程路徑依旅遊情境分段，每段以一堂韓文拼讀課開頭', async ({ page }) => {
  await page.goto('./');
  const path = coursePath(page);
  await expect(path.getByRole('heading', { level: 3 })).toHaveText(sections.map(([scenario]) => scenario));
  await expect(path.getByRole('button')).toHaveCount(31);
  for (const [scenario, hangul, travel] of sections) {
    const nodes = pathSection(page, scenario).getByRole('button');
    await expect(nodes.nth(0)).toContainText(hangul);
    await expect(nodes.nth(1)).toContainText(travel);
  }
  await expect(pathSection(page, '基本問候與求助')).toContainText('已掌握 0 / 9 句');
});

test('已完成節點以淡黃和勾號標示，第一個未完成節點以淺藍標示', async ({ page }) => {
  await openWithProgress(page, '', {
    completedLessonIds: ['thanks-dialogue-lesson'],
    hangul: { items: {}, sessions: {}, completedLessonIds: ['vowels'], attempts: [] },
  });
  for (const title of ['21 個母音', '道謝與自我介紹']) {
    const node = pathNode(page, title);
    await expect(node).toHaveAccessibleName(/已完成/);
    await expect(node).toContainText('✓');
    await expect(node.getByText('✓')).toHaveCSS('background-color', 'rgb(243, 237, 181)');
  }
  const current = pathNode(page, '基本問候與溝通求助');
  await expect(current).toHaveAttribute('aria-current', 'step');
  await expect(current).toContainText('下一堂');
  await expect(current.locator('.path-dot')).toHaveCSS('background-color', 'rgb(137, 181, 208)');
  await expect(coursePath(page).locator('[aria-current="step"]')).toHaveCount(1);
  await expect(pathNode(page, '語言不通時尋求協助')).toHaveAccessibleName(/尚未完成/);
});

test('可以從任何節點的小選單開始、繼續或重練課程', async ({ page }) => {
  await mockSpeech(page);
  await openWithProgress(page, '', { completedLessonIds: ['first-greetings'] });

  const menu = await openNodeMenu(page, '咖啡店內用或外帶');
  await expect(menu.getByRole('heading', { name: '咖啡店內用或外帶' })).toBeVisible();
  await expect(menu).toContainText('在咖啡店點一杯冰美式咖啡，並選擇外帶。');
  await expect(page).toHaveURL(/#\/$/);
  await menu.getByRole('button', { name: '課程', exact: true }).click();
  await expect(page).toHaveURL(/#\/lesson\/cafe-order-dialogue-lesson$/);
  await goHome(page);
  await startPathLesson(page, '咖啡店內用或外帶', '課程 · 繼續');
  await goHome(page);

  await startPathLesson(page, '基本問候與溝通求助', '課程 · 再練一次');
  await expect(button(page, '開始作答')).toBeVisible();
  await goHome(page);
  await startPathLesson(page, '基本問候與溝通求助', '課程 · 繼續');
  await goHome(page);

  const hangul = await openNodeMenu(page, '常見連音');
  await expect(hangul).toContainText('練習旅遊句子中，收音連到下一個母音的讀法。');
  await hangul.getByRole('button', { name: '課程', exact: true }).click();
  await expect(page).toHaveURL(/#\/hangul\/liaison$/);
  await expect(page.getByRole('progressbar')).toBeVisible();
  await goHome(page);
  await startPathLesson(page, '常見連音', '課程 · 繼續');
});

test('小選單可用關閉按鈕、點選外部或 Escape 關閉，焦點回到節點', async ({ page }) => {
  await page.goto('./');
  const node = pathNode(page, '基本子音');
  let menu = await openNodeMenu(page, '基本子音');
  await menu.getByText('學習 10 個基本子音').click();
  await expect(menu).toBeVisible();
  await menu.getByRole('button', { name: '關閉選單' }).click();
  await expect(menu).toHaveCount(0);
  await expect(node).toBeFocused();

  menu = await openNodeMenu(page, '基本子音');
  await page.mouse.click(8, 8);
  await expect(menu).toHaveCount(0);
  await expect(node).toBeFocused();

  menu = await openNodeMenu(page, '基本子音');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(node).toBeFocused();
});

test('首頁頂端依序顯示倒數、連續學習、母音測驗邀請和今日練習', async ({ page }) => {
  await openWithProgress(page, '', { studyDates: ['2026-12-26'] });
  const today = page.getByRole('region', { name: '今日任務', exact: true });
  const start = today.getByRole('button', { name: '開始今日練習' });
  const order = [
    page.getByText('距離 2027/4/2 出發還有 96 天'),
    page.getByText('先了解您記得哪些母音'),
    start,
    coursePath(page),
  ];
  let previous = -1;
  for (const item of order) {
    const { y } = (await item.boundingBox())!;
    expect(y).toBeGreaterThan(previous);
    previous = y;
  }
  await expect(page.getByText('連續學習 1 天')).toBeInViewport();
  await expect(start).toBeInViewport({ ratio: 1 });
  const tabs = (await page.getByRole('navigation', { name: '主要分頁' }).boundingBox())!;
  const box = (await start.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(tabs.y);
  await expect(today).toContainText('預計 15 分鐘');

  await expect(page.getByText('為韓國旅程做準備')).toHaveCount(0);
  await expect(page.getByRole('region', { name: '旅遊情境掌握程度' })).toHaveCount(0);
  await expect(button(page, '開始第一堂課')).toHaveCount(0);

  await button(page, '跳過測驗').click();
  await goHome(page);
  await expect(page.getByText('先了解您記得哪些母音')).toHaveCount(0);
});

test('在每日練習中完成的旅遊課程和韓文拼讀課顯示為已完成', async ({ page }) => {
  test.setTimeout(60000);
  await mockSpeech(page);
  const lesson = course.lessons.find((item) => item.id === 'restaurant-finish-dialogue-lesson')!;
  const consonants = hangulLessons.find((item) => item.id === 'aspirated-consonants')!;
  const queue = [`review-hangul:${consonants.itemIds[0]}`, ...lesson.exercises.map((exercise) => exercise.id)];
  await openWithProgress(page, '', {
    hangul: {
      items: Object.fromEntries(consonants.itemIds.slice(1).map((id) => [id, {
        attempts: 1, needsPractice: false, introduced: true,
        lastPracticedAt: '2026-12-27T01:00:00.000Z', reviewDate: '2027-01-10', successes: 1,
      }])),
      sessions: {}, completedLessonIds: [], attempts: [],
    },
    activeSessions: {
      'daily-practice': {
        id: 'daily', lessonId: 'daily-practice', date: '2026-12-27', queue, position: 0, stage: 'question',
        usedHint: false, retry: false, lastAttemptId: null, carriedOver: false, includesSpeaking: true,
        daily: {
          items: Object.fromEntries(queue.map((id) => [id, { kind: 'new' as const, seconds: 60 }])),
          elapsedMs: 0, newSentenceIds: [],
        },
      },
    },
  });
  await expect(pathNode(page, '用餐結束與打包')).toHaveAccessibleName(/尚未完成/);
  await button(page, '繼續今日練習').click();
  await expect(coursePath(page)).toHaveCount(0);
  for (let index = 0; index < queue.length; index++) await answerVisibleQuestion(page);
  await expect(page.getByRole('heading', { name: '每日練習完成' })).toBeVisible();
  await goHome(page);
  await expect(pathNode(page, '用餐結束與打包')).toHaveAccessibleName(/已完成/);
  await expect(pathNode(page, '送氣音')).toHaveAccessibleName(/已完成/);
  const menu = await openNodeMenu(page, '送氣音');
  await expect(menu.getByRole('button', { name: '課程 · 再練一次' })).toBeVisible();
  await menu.getByRole('button', { name: '關閉選單' }).click();
  const travel = await openNodeMenu(page, '用餐結束與打包');
  await travel.getByRole('button', { name: '查看對話', exact: true }).click();
  const dialogue = course.dialogues.find((item) => item.id === lesson.dialogueIds[0])!;
  await expect(page.getByRole('region', { name: dialogue.title }).locator('article')).toHaveCount(dialogue.sentenceIds.length);
});

test('跳過母音測驗後，母音節點沿用簡短母音複習，完成後仍是目前節點', async ({ page }) => {
  await mockSpeech(page);
  await page.goto('./');
  await button(page, '跳過測驗').click();
  await button(page, '回到首頁').click();

  const menu = await openNodeMenu(page, '21 個母音');
  await expect(menu).toContainText('先用 4 個母音做簡短複習');
  await menu.getByRole('button', { name: '課程', exact: true }).click();
  await expect(page.getByText('簡短母音複習', { exact: true })).toBeVisible();
  await expect(page.getByText('第 1 / 4 題')).toBeVisible();
  await goHome(page);
  await startPathLesson(page, '21 個母音', '課程 · 繼續');

  for (const [index, answer] of ['a', 'eo', 'o', 'eu'].entries()) {
    await button(page, '開始作答').click();
    await button(page, answer).click();
    await button(page, index === 3 ? '完成課程' : '下一題').click();
  }
  await button(page, '回到首頁').click();
  await expect(pathNode(page, '21 個母音')).toHaveAttribute('aria-current', 'step');
  await startPathLesson(page, '21 個母音', '課程');
  await expect(page.getByText('第 1 / 21 題')).toBeVisible();
});

const assessedVowels = (count: number) => vowelItems.slice(0, count).map((item) => ({
  itemId: item.id, answer: item.romanization, result: 'correct' as const,
}));

test('母音測驗有不確定的母音時，母音節點先開始優先學習的母音', async ({ page }) => {
  await mockSpeech(page);
  await openWithProgress(page, 'assessment', { assessment: { status: 'in-progress', answers: assessedVowels(20) } });
  await button(page, '不確定').click();
  await button(page, '回到首頁').click();

  const menu = await openNodeMenu(page, '21 個母音');
  await expect(menu).toContainText('優先學習：ㅢ');
  await menu.getByRole('button', { name: '課程', exact: true }).click();
  await expect(page.getByText('優先學習的母音', { exact: true })).toBeVisible();
  await expect(page.getByText('第 1 / 1 題')).toBeVisible();
  await button(page, '開始作答').click();
  await button(page, 'ui').click();
  await button(page, '完成課程').click();
  await button(page, '回到首頁').click();
  await expect(pathNode(page, '21 個母音')).toHaveAttribute('aria-current', 'step');
});

test('母音測驗全對時，母音節點維持目前節點並開始完整課程', async ({ page }) => {
  await mockSpeech(page);
  await openWithProgress(page, 'assessment', { assessment: { status: 'in-progress', answers: assessedVowels(20) } });
  await button(page, 'ui').click();
  await button(page, '回到首頁').click();
  await expect(pathNode(page, '21 個母音')).toHaveAttribute('aria-current', 'step');
  await startPathLesson(page, '21 個母音', '課程');
  await expect(page.getByText('第 1 / 21 題')).toBeVisible();
});

test('已開始完整母音課程時，跳過測驗後母音節點繼續該課程', async ({ page }) => {
  await mockSpeech(page);
  await page.goto('./');
  await startPathLesson(page, '21 個母音', '課程');
  await goHome(page);
  await button(page, '跳過測驗').click();
  await button(page, '回到首頁').click();
  await startPathLesson(page, '21 個母音', '課程 · 繼續');
  await expect(page.getByText('第 1 / 21 題')).toBeVisible();
});

test('已完成完整母音課程時，跳過測驗後母音節點重練該課程', async ({ page }) => {
  await mockSpeech(page);
  await openWithProgress(page, '', {
    assessment: { status: 'skipped', completedAt: '2026-12-27T01:00:00.000Z' },
    hangul: { items: {}, sessions: {}, completedLessonIds: ['vowels'], attempts: [] },
  });
  await startPathLesson(page, '21 個母音', '課程 · 再練一次');
  await expect(page.getByText('第 1 / 21 題')).toBeVisible();
});
