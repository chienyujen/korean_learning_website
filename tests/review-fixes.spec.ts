import { expect, test, type Page } from '@playwright/test';
import { course, getSentence, listeningLessons, type Exercise } from '../src/content';
import { hangulItems } from '../src/hangul-content';
import type { Attempt, Progress, Session } from '../src/progress';
import { getSimulationTurn, simulationScripts } from '../src/simulation-content';

const allExercises = [...course.lessons, ...listeningLessons].flatMap((lesson) => lesson.exercises);
const feedback = (page: Page) => page.getByRole('region', { name: '作答回饋' });

function blank(): Progress {
  return {
    version: 1,
    assessment: { status: 'skipped', completedAt: '2026-12-20T01:00:00.000Z' },
    itemProgress: {},
    attempts: [],
    favorites: [],
    settings: { speechSpeed: 'normal' },
    studyDates: [],
    introducedSentenceIds: [],
    completedLessonIds: [],
    activeSessions: {},
  };
}

function skipHangul(progress: Progress) {
  progress.hangul = {
    items: Object.fromEntries(hangulItems.map((item) => [item.id, {
      attempts: 1,
      needsPractice: false,
      introduced: true,
      lastPracticedAt: '2026-12-27T01:00:00.000Z',
      reviewDate: '2027-01-10',
      successes: 1,
    }])),
    sessions: {},
    completedLessonIds: [],
    attempts: [],
  };
}

function addAttempt(
  progress: Progress,
  exercise: Exercise,
  options: { date?: string; correct?: boolean; lessonId?: string; retry?: boolean } = {},
): Attempt {
  const date = options.date ?? '2026-12-27';
  const correct = options.correct ?? true;
  const answeredAt = new Date(`${date}T09:00:00+08:00`).toISOString();
  const attempt: Attempt = {
    id: `saved-${progress.attempts.length}`,
    sessionId: 'saved-session',
    lessonId: options.lessonId ?? [...course.lessons, ...listeningLessons]
      .find((lesson) => lesson.exercises.some((item) => item.id === exercise.id))?.id ?? 'first-greetings',
    exerciseId: exercise.id,
    itemId: exercise.sentenceId,
    type: exercise.type,
    answer: '',
    correct,
    usedHint: false,
    retry: options.retry ?? false,
    needsPractice: !correct,
    answeredAt,
    date,
    independentSuccess: correct,
    ...(exercise.type === 'speaking' ? { speakingRating: correct ? 'fluent' as const : 'unable' as const } : {}),
    ...(exercise.type === 'listening' ? { relatedSentenceId: exercise.relatedSentenceId } : {}),
  };
  progress.attempts.push(attempt);
  progress.itemProgress[exercise.sentenceId] = {
    attempts: (progress.itemProgress[exercise.sentenceId]?.attempts ?? 0) + 1,
    needsPractice: !correct,
    lastPracticedAt: answeredAt,
  };
  if (!progress.introducedSentenceIds.includes(exercise.sentenceId)) {
    progress.introducedSentenceIds.push(exercise.sentenceId);
  }
  if (!progress.studyDates.includes(date)) progress.studyDates.push(date);
  return attempt;
}

function exerciseFor(sentenceId: string, type: Exercise['type']): Exercise {
  const exercise = allExercises.find((item) => item.sentenceId === sentenceId && item.type === type);
  if (!exercise) throw new Error(`Missing ${type} exercise for ${sentenceId}`);
  return exercise;
}

function session(lessonId: string, queue: string[], date = '2026-12-27', extra: Partial<Session> = {}): Session {
  return {
    id: `session-${lessonId}`,
    lessonId,
    date,
    queue,
    position: 0,
    stage: 'question',
    usedHint: false,
    retry: false,
    lastAttemptId: null,
    carriedOver: false,
    includesSpeaking: true,
    ...extra,
  };
}

function dailySession(
  items: { id: string; kind: 'review' | 'new' | 'simulation' }[],
  date = '2026-12-27',
  lessonId = 'daily-practice',
): Session {
  const first = items[0];
  const script = first?.kind === 'simulation'
    ? course.dialogues.flatMap((dialogue) => simulationScripts(dialogue.id))
      .find((item) => item.turns.some((turn) => turn.id === first.id))
    : undefined;
  return session(lessonId, items.map((item) => item.id), date, {
    daily: {
      items: Object.fromEntries(items.map((item) => [item.id, { kind: item.kind, seconds: 60 }])),
      elapsedMs: 0,
      newSentenceIds: [],
    },
    ...(script ? { simulation: { scriptId: script.id, attemptIds: [] } } : {}),
  });
}

async function setup(page: Page, progress: Progress = blank(), date = '2026-12-27', hash = '#/') {
  await page.clock.install({ time: new Date(`${date}T10:00:00+08:00`) });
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
  await page.goto('./');
  await page.evaluate((value) => localStorage.setItem('korean-learning-progress', JSON.stringify(value)), progress);
  await page.goto(`./${hash}`);
  await page.reload();
}

const saved = (page: Page): Promise<Progress> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('korean-learning-progress')!));

async function currentId(page: Page): Promise<string> {
  const progress = await saved(page);
  const id = new URL(page.url()).hash.replace('#/lesson/', '');
  const active = progress.activeSessions[id];
  return active.queue[active.position];
}

async function go(page: Page, hash: string) {
  await page.evaluate((value) => { window.location.hash = value; }, hash);
  await expect.poll(() => new URL(page.url()).hash).toBe(hash);
  await page.reload();
}

async function home(page: Page) {
  await page.getByRole('link', { name: /旅遊韓語/ }).click();
  await expect(page.getByRole('heading', { name: '旅遊韓語練習' })).toBeVisible();
}

async function setDay(page: Page, date: string) {
  await page.clock.setSystemTime(new Date(`${date}T10:00:00+08:00`));
  await go(page, '#/');
  await page.reload();
}

async function advance(page: Page) {
  const id = new URL(page.url()).hash.replace('#/lesson/', '');
  const before = (await saved(page)).activeSessions[id]?.position;
  await page.getByRole('button', {
    name: /^(下一題|下一回合|繼續重練|完成課程|完成複習|完成每日練習|完成加練|完成收藏句練習|完成對話模擬|繼續每日練習|繼續加練)$/,
  }).click();
  await expect.poll(async () => (await saved(page)).activeSessions[id]?.position).not.toBe(before);
  await expect(page.locator('main h1')).toBeVisible();
}

async function answer(
  page: Page,
  options: { wrong?: boolean; rating?: string; advance?: boolean; dismissSummary?: boolean } = {},
): Promise<string> {
  await expect(page.locator('main h1')).toBeVisible();
  const id = await currentId(page);
  const turn = getSimulationTurn(id);
  if (await page.getByRole('button', { name: '開始作答' }).isVisible()) {
    await page.getByRole('button', { name: '開始作答' }).click();
  }
  const heading = (await page.locator('main h1').innerText()).trim();

  if (turn) {
    const play = page.getByRole('button', { name: '播放對方的韓語' });
    if (await play.isVisible()) await play.click();
    if (!turn.learnerId) {
      await advance(page);
      if (options.dismissSummary !== false) await dismissSummary(page);
      return id;
    }
  }

  if (id.startsWith('review-hangul:')) {
    const item = hangulItems.find((entry) => `review-hangul:${entry.id}` === id)!;
    const selected = options.wrong ? item.options.find((option) => option.label !== item.answer)!.label : item.answer;
    await page.getByRole('group', { name: '答案選項' }).getByRole('button', { name: selected, exact: true }).click();
  } else {
    const exercise = allExercises.find((item) => item.id === id);
    const sentence = getSentence(turn?.learnerId ?? exercise!.sentenceId);
    if (await page.getByRole('button', { name: '顯示答案' }).isVisible()) {
      await page.getByRole('button', { name: '顯示答案' }).click();
      await page.getByRole('button', {
        name: options.rating ?? (options.wrong ? '說不出來' : '順利說出'), exact: true,
      }).click();
    } else if (await page.getByRole('button', { name: '播放聽力' }).isVisible()) {
      await page.getByRole('button', { name: '播放聽力' }).click();
      const correct = getSentence(exercise!.correctOptionId ?? exercise!.sentenceId);
      const buttons = page.locator('.choices button');
      const texts = await buttons.allInnerTexts();
      const index = texts.findIndex((text) =>
        exercise!.listeningKind === 'response' ? text.includes(correct.korean) : text.trim() === correct.chinese);
      await buttons.nth(options.wrong ? (index + 1) % texts.length : index).click();
    } else if (await page.getByRole('button', { name: '確認答案' }).isVisible()) {
      const words = options.wrong ? [...sentence.words].reverse() : sentence.words;
      for (const word of words) {
        await page.getByRole('group', { name: '可選詞語' })
          .getByRole('button', { name: word.korean, exact: true }).first().click();
      }
      await page.getByRole('button', { name: '確認答案' }).click();
    } else if (heading === '閱讀韓語並選出意思') {
      const buttons = page.locator('.choices button');
      if (options.wrong) await buttons.filter({ hasNotText: sentence.chinese }).first().click();
      else await buttons.filter({ hasText: sentence.chinese }).first().click();
    } else {
      const selected = options.wrong
        ? getSentence(exercise!.optionIds!.find((option) => option !== sentence.id)!)
        : sentence;
      await page.locator('.choices').getByRole('button').filter({ hasText: selected.korean }).first().click();
    }
  }
  await expect(feedback(page)).toBeVisible();
  if (options.advance !== false) {
    await advance(page);
    if (options.dismissSummary !== false) await dismissSummary(page);
  }
  return id;
}

async function dismissSummary(page: Page) {
  const id = new URL(page.url()).hash.replace('#/lesson/', '');
  if ((await saved(page)).activeSessions[id]?.simulationSummary) {
    await page.getByRole('button', { name: /^繼續(每日練習|加練)$/ }).click();
    await expect.poll(async () => Boolean((await saved(page)).activeSessions[id]?.simulationSummary)).toBe(false);
  }
}

async function finish(page: Page): Promise<string[]> {
  const seen: string[] = [];
  for (let i = 0; i < 100; i++) {
    await expect(page.locator('main h1')).toBeVisible();
    const heading = (await page.locator('main h1').innerText()).trim();
    if (['每日練習完成', '加練完成', '課程完成', '複習完成', '收藏句練習完成', '對話模擬完成'].includes(heading)) {
      return seen;
    }
    seen.push(await answer(page));
  }
  throw new Error('Practice did not finish');
}

test('A1 第一天的每日練習在學會第一段對話後安排聽力', async ({ page }) => {
  test.setTimeout(90000);
  await setup(page);
  await page.getByRole('button', { name: '開始今日練習' }).click();
  const seen = await finish(page);
  const travel = seen.filter((id) => !id.startsWith('review-hangul:'))
    .map((id) => allExercises.find((exercise) => exercise.id === id)!);
  const firstListening = travel.findIndex((exercise) => exercise.type === 'listening');
  expect(firstListening).toBeGreaterThan(0);
  const listening = travel[firstListening];
  const speaking = travel.findIndex((exercise) =>
    exercise.type === 'speaking' && exercise.sentenceId === listening.relatedSentenceId);
  expect(speaking).toBeGreaterThanOrEqual(0);
  expect(speaking).toBeLessThan(firstListening);
  expect(travel.slice(0, firstListening).every((exercise) =>
    ['hello', 'say-again', 'say-slowly'].includes(exercise.sentenceId))).toBe(true);
});

function unlockedGreetings(completed = 0): Progress {
  const progress = blank();
  progress.completedLessonIds = ['first-greetings'];
  progress.introducedSentenceIds = ['hello', 'say-again', 'say-slowly'];
  progress.completedSimulations = { 'greetings-dialogue-1': completed };
  return progress;
}

function simulationItems(dialogueId: string, index = 0) {
  return simulationScripts(dialogueId)[index].turns.map((turn) => ({ id: turn.id, kind: 'simulation' as const }));
}

async function startStandalone(page: Page, scenario = 'basic-greetings', title = '初次見面') {
  await go(page, `#/scenario/${scenario}`);
  await page.getByRole('button', { name: new RegExp(`^(開始|繼續|再做一次)對話模擬：${title}$`) }).click();
}

async function restoreBackup(page: Page, progress: Progress) {
  await go(page, '#/backup');
  await page.getByLabel('選擇備份檔案').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      format: 'korean-learning-backup',
      version: 1,
      exportedAt: '2026-12-27T01:00:00.000Z',
      progress,
    })),
  });
  await page.getByRole('button', { name: '確認還原' }).click();
  await expect(page.getByText('已還原學習進度。')).toBeVisible();
}

test('A2 每日練習中的每段對話模擬結束後顯示回合結果', async ({ page }) => {
  test.setTimeout(60000);
  const progress = unlockedGreetings();
  progress.completedLessonIds.push('cafe-order-dialogue-lesson');
  progress.activeSessions['daily-practice'] = dailySession([
    ...simulationItems('greetings-dialogue-1'),
    ...simulationItems('cafe-order-dialogue'),
  ], '2027-03-30');
  await setup(page, progress, '2027-03-30', '#/lesson/daily-practice');

  await answer(page);
  await answer(page, { rating: '猶豫後說出' });
  await answer(page);
  await answer(page, { dismissSummary: false });

  await expect(page.getByRole('heading', { name: '對話模擬完成' })).toBeVisible();
  await expect(page.getByRole('region', { name: '順利的回合' })).toContainText('안녕하세요.');
  await expect(page.getByRole('region', { name: '順利的回合' })).toContainText('천천히 말해 주세요.');
  await expect(page.getByRole('region', { name: '需要再練習的回合' })).toContainText('다시 한번 말해 주세요.');
  await page.reload();
  await expect(page.getByRole('heading', { name: '對話模擬完成' })).toBeVisible();

  await page.getByRole('button', { name: '繼續每日練習' }).click();
  await expect(page.locator('main .progress-row')).toContainText('咖啡店內用或外帶');
  await answer(page);
  await answer(page);
  await answer(page);
  await answer(page, { dismissSummary: false });
  await expect(page.getByRole('heading', { name: '對話模擬完成' })).toBeVisible();
  await expect(page.getByRole('region', { name: '順利的回合' })).toContainText('아니요, 아이스로 주세요.');
  await page.getByRole('button', { name: '繼續每日練習' }).click();
  await expect(page.getByRole('heading', { name: '每日練習完成' })).toBeVisible();
  expect((await saved(page)).completedSimulations).toEqual({
    'greetings-dialogue-1': 1,
    'cafe-order-dialogue': 1,
  });
});

test('A3 對話模擬回饋後可立即重練，重練不增加成功天數', async ({ page }) => {
  await setup(page, unlockedGreetings());
  await startStandalone(page);
  await answer(page, { rating: '猶豫後說出', advance: false });
  await page.getByRole('button', { name: '再練一次', exact: true }).click();
  await expect(page.getByRole('heading', { name: '輪到您回應' })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('안녕하세요.');
  await answer(page, { advance: false });
  await expect(feedback(page)).toContainText('這次重練用於加強記憶。');
  const attempts = (await saved(page)).attempts;
  expect(attempts.map((item) => [item.itemId, item.retry, item.independentSuccess])).toEqual([
    ['hello', false, false],
    ['hello', true, false],
  ]);
  await advance(page);
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  await finish(page);
  await expect(page.getByRole('region', { name: '需要再練習的回合' })).toContainText('안녕하세요.');
  expect((await saved(page)).completedSimulations?.['greetings-dialogue-1']).toBe(1);
});

for (const completed of [0, 1]) {
  test(`A4 靜音對話模擬會延後對方所有句子的聽力（第 ${completed + 1} 種對話）`, async ({ page }) => {
    test.setTimeout(90000);
    const progress = unlockedGreetings(completed);
    progress.settings.silentMode = true;
    await setup(page, progress);
    await startStandalone(page);
    await finish(page);
    await home(page);

    const script = simulationScripts('greetings-dialogue-1')[completed];
    const partners = script.turns.flatMap((turn) => turn.partnerIds);
    const deferred = (await saved(page)).deferredExercises ?? [];
    expect(deferred.length).toBe(3 + partners.length);

    await page.getByRole('button', { name: '靜音模式' }).click();
    await page.getByRole('button', { name: '補做延後練習' }).click();
    const heard: string[] = [];
    for (let i = 0; i < 20; i++) {
      await expect(page.locator('main h1')).toBeVisible();
      if ((await page.locator('main h1').innerText()) === '課程完成') break;
      const id = await currentId(page);
      if (await page.getByRole('button', { name: '播放聽力' }).isVisible()) {
        await page.getByRole('button', { name: '播放聽力' }).click();
        const text = await page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken.at(-1)!);
        heard.push(text);
        const sentence = course.sentences.find((item) => item.korean === text)!;
        const exercise = allExercises.find((item) => item.id === id);
        const correct = getSentence(exercise?.correctOptionId ?? sentence.id);
        await page.locator('.choices button').filter({
          hasText: exercise?.listeningKind === 'response' ? correct.korean : correct.chinese,
        }).first().click();
        await advance(page);
      } else {
        await answer(page);
      }
    }
    expect(heard.sort()).toEqual(partners.map((id) => getSentence(id).korean).sort());
    expect((await saved(page)).deferredExercises ?? []).toEqual([]);
  });
}

test('A5 顯示答案後及回饋時都能查看羅馬拼音', async ({ page }) => {
  const progress = unlockedGreetings();
  progress.activeSessions['first-greetings'] = session('first-greetings', ['first-greetings-hello-speaking']);
  progress.activeSessions['daily-practice'] = dailySession([
    { id: 'review-hangul:hangul-vowel-a', kind: 'review' },
  ]);
  await setup(page, progress, '2026-12-27', '#/lesson/first-greetings');

  await page.getByRole('button', { name: '顯示答案' }).click();
  await expect(page.locator('.romanization')).toHaveCount(0);
  await page.getByRole('button', { name: '查看羅馬拼音' }).click();
  await expect(page.locator('.romanization')).toHaveText('annyeonghaseyo.');
  await page.getByRole('button', { name: '順利說出', exact: true }).click();
  expect((await saved(page)).attempts.at(-1)?.usedHint).toBe(false);

  await startStandalone(page);
  await page.getByRole('button', { name: '顯示答案' }).click();
  await expect(page.locator('.romanization')).toHaveCount(0);
  await page.getByRole('button', { name: '查看羅馬拼音' }).click();
  await expect(page.locator('.romanization')).toHaveText('annyeonghaseyo.');
  await page.getByRole('button', { name: '順利說出', exact: true }).click();
  expect((await saved(page)).attempts.at(-1)?.usedHint).toBe(false);
  await feedback(page).getByRole('button', { name: '查看羅馬拼音' }).click();
  await expect(feedback(page).locator('.romanization')).toHaveText('annyeonghaseyo.');

  await go(page, '#/lesson/daily-practice');
  await answer(page, { wrong: true, advance: false });
  await feedback(page).getByRole('button', { name: '查看羅馬拼音' }).click();
  await expect(feedback(page).locator('.romanization')).toHaveText('a');
});

test('C1 每日練習包含同一回應對應不同句子的聽力', async ({ page }) => {
  test.setTimeout(90000);
  const progress = blank();
  skipHangul(progress);
  progress.completedLessonIds = ['first-greetings', 'first-greetings-listening', 'thanks-dialogue-lesson'];
  for (const id of ['thanks-help', 'from-taiwan', 'first-time']) {
    addAttempt(progress, exerciseFor(id, 'speaking'));
  }
  for (const exercise of listeningLessons.find((lesson) => lesson.id === 'thanks-dialogue-lesson-listening')!.exercises) {
    if (exercise.relatedSentenceId !== 'from-taiwan') addAttempt(progress, exercise);
  }
  await setup(page, progress);
  await page.getByRole('button', { name: '開始今日練習' }).click();
  expect(await currentId(page)).toBe('thanks-dialogue-lesson-first-korea-6-listening');
  await answer(page);
  const last = (await saved(page)).attempts.at(-1)!;
  expect(last.relatedSentenceId).toBe('from-taiwan');
  await home(page);
  const row = page.getByRole('region', { name: '間隔複習', exact: true }).getByRole('listitem')
    .filter({ has: page.getByText('我來自台灣', { exact: true }) });
  await expect(row).toContainText('已聽懂對應回應');
});

test('C1 複習會安排尚未聽懂的對應聽力', async ({ page }) => {
  const progress = blank();
  skipHangul(progress);
  progress.completedLessonIds = ['thanks-dialogue-lesson'];
  for (const date of ['2026-12-24', '2026-12-25', '2026-12-26']) {
    addAttempt(progress, exerciseFor('from-taiwan', 'speaking'), { date });
  }
  addAttempt(progress, listeningLessons.flatMap((lesson) => lesson.exercises)
    .find((item) => item.id === 'thanks-dialogue-lesson-first-korea-2-listening')!, { date: '2026-12-26' });
  await setup(page, progress, '2026-12-27');
  await page.getByRole('button', { name: '開始到期複習' }).click();
  const seen = await finish(page);
  expect(seen).toContain('thanks-dialogue-lesson-first-korea-6-listening');
  await home(page);
  const row = page.getByRole('region', { name: '間隔複習', exact: true }).getByRole('listitem')
    .filter({ has: page.getByText('我來自台灣', { exact: true }) });
  await expect(row).toContainText('已掌握');
});

test('C2 每日練習以其他課程學過的句子完成對話並解鎖模擬', async ({ page }) => {
  test.setTimeout(90000);
  const progress = blank();
  skipHangul(progress);
  const paymentIndex = course.lessons.findIndex((lesson) => lesson.id === 'payment-dialogue-lesson');
  progress.completedLessonIds = [
    ...course.lessons.slice(0, paymentIndex).map((lesson) => lesson.id),
    ...listeningLessons.slice(0, paymentIndex).map((lesson) => lesson.id),
  ];
  addAttempt(progress, exerciseFor('pay-cash', 'speaking'));
  await setup(page, progress);
  await page.getByRole('button', { name: '開始今日練習' }).click();
  for (let i = 0; i < 6; i++) {
    expect(await currentId(page)).toMatch(/^payment-dialogue-lesson-/);
    await answer(page);
  }
  await home(page);
  await go(page, '#/scenario/shopping-payment');
  await expect(page.getByRole('button', { name: '開始對話模擬：結帳與付款方式' })).toBeEnabled();
});

for (const source of ['local', 'backup'] as const) {
  test(`C2 ${source === 'local' ? '載入舊進度' : '還原舊備份'}後解鎖已學會的對話`, async ({ page }) => {
    const progress = blank();
    for (const id of ['hello', 'say-again', 'say-slowly']) {
      addAttempt(progress, exerciseFor(id, 'speaking'), { lessonId: 'favorite-practice' });
    }
    addAttempt(progress, exerciseFor('thanks-help', 'speaking'), { lessonId: 'favorite-practice' });
    progress.favorites = ['hello'];
    await setup(page, source === 'local' ? progress : blank());
    if (source === 'backup') await restoreBackup(page, progress);
    await go(page, '#/scenario/basic-greetings');
    await expect(page.getByRole('button', { name: '開始對話模擬：初次見面' })).toBeEnabled();
    const thanks = course.dialogues.find((dialogue) => dialogue.id === 'thanks-dialogue')!;
    await expect(page.getByRole('button', { name: `開始對話模擬：${thanks.title}` })).toBeDisabled();
    const after = await saved(page);
    expect(after.attempts).toEqual(progress.attempts);
    expect(after.favorites).toEqual(['hello']);
  });
}

test('C3 同一天重複韓文課程不會延長複習間隔', async ({ page }) => {
  test.setTimeout(90000);
  const progress = blank();
  await setup(page, progress);

  async function practice(wrong = false) {
    await go(page, '#/hangul');
    await page.getByRole('region', { name: '送氣音', exact: true }).getByRole('button').click();
    for (let i = 0; i < 4; i++) {
      await expect(page.locator('main h1')).toBeVisible();
      if (await page.getByRole('button', { name: '開始作答' }).isVisible()) {
        await page.getByRole('button', { name: '開始作答' }).click();
      }
      const prompt = (await page.locator('main .lead').innerText()).trim();
      const label = page.getByLabel('題目韓文');
      const question = (await label.count()) ? (await label.innerText()).trim() : undefined;
      const item = hangulItems.find((entry) => entry.prompt === prompt && entry.question === question)!;
      const fail = wrong && item.id === 'hangul-consonant-ㅋ';
      const selected = fail ? item.options.find((option) => option.label !== item.answer)!.label : item.answer;
      await page.getByRole('group', { name: '答案選項' }).getByRole('button', { name: selected, exact: true }).click();
      await page.getByRole('button', { name: /^(下一題|完成課程)$/ }).click();
    }
  }

  await practice();
  expect((await saved(page)).hangul!.items['hangul-consonant-ㅋ'].reviewDate).toBe('2026-12-28');
  await practice();
  await practice();
  await practice();
  expect((await saved(page)).hangul!.items['hangul-consonant-ㅋ']).toMatchObject({
    reviewDate: '2026-12-28', successes: 1,
  });

  await setDay(page, '2026-12-28');
  await practice();
  expect((await saved(page)).hangul!.items['hangul-consonant-ㅋ']).toMatchObject({
    reviewDate: '2026-12-31', successes: 2,
  });

  await setDay(page, '2026-12-29');
  await practice(true);
  // The failed item is retried at the end; leave that retry and reopen the lesson.
  await practice();
  expect((await saved(page)).hangul!.items['hangul-consonant-ㅋ']).toMatchObject({
    reviewDate: '2026-12-30', successes: 0, needsPractice: true,
  });
});

test('C4 每日練習中恢復聲音後會加入延後的口說與聽力', async ({ page }) => {
  test.setTimeout(90000);
  const progress = blank();
  skipHangul(progress);
  progress.settings.silentMode = true;
  progress.deferredExercises = [
    { lessonId: 'first-greetings', exerciseId: 'first-greetings-hello-speaking' },
    { lessonId: 'first-greetings-listening', exerciseId: 'first-greetings-partner-hello-listening' },
  ];
  addAttempt(progress, exerciseFor('hello', 'speaking'));
  await setup(page, progress);
  await page.getByRole('button', { name: '開始今日練習' }).click();
  const first = await answer(page, { advance: false });

  await page.getByRole('button', { name: '靜音模式' }).click();
  await expect(feedback(page)).toBeVisible();
  await page.getByRole('button', { name: '靜音模式' }).click();
  await page.getByRole('button', { name: '靜音模式' }).click();
  await advance(page);

  const nextTwo = [await answer(page), await answer(page)];
  expect(nextTwo).toEqual([
    'first-greetings-hello-speaking',
    'first-greetings-partner-hello-listening',
  ]);
  expect(first).not.toBe(nextTwo[0]);
  const queue = (await saved(page)).activeSessions['daily-practice'].queue;
  expect(queue.filter((id) => id === 'first-greetings-hello-speaking')).toHaveLength(1);
  expect(queue.filter((id) => id === 'first-greetings-partner-hello-listening')).toHaveLength(1);
});

test('C4 恢復聲音不會中斷正在進行的對話模擬', async ({ page }) => {
  const progress = unlockedGreetings();
  progress.settings.silentMode = true;
  progress.deferredExercises = [
    { lessonId: 'first-greetings-listening', exerciseId: 'first-greetings-partner-okay-listening' },
  ];
  progress.activeSessions['daily-practice'] = dailySession(
    simulationItems('greetings-dialogue-1'), '2027-03-30');
  await setup(page, progress, '2027-03-30', '#/lesson/daily-practice');
  await answer(page);
  await page.getByRole('button', { name: '靜音模式' }).click();
  await expect(page.getByText('第 2 / 3 回合')).toBeVisible();
  await answer(page);
  await answer(page);
  await answer(page);
  expect(await currentId(page)).toBe('first-greetings-partner-okay-listening');
  await expect(page.getByRole('button', { name: '播放聽力' })).toBeVisible();
});

test('C5 對話模擬以中文說明這次要表達的意思', async ({ page }) => {
  const progress = blank();
  progress.completedLessonIds = ['cafe-order-dialogue-lesson', 'payment-dialogue-lesson'];
  progress.completedSimulations = { 'payment-dialogue': 1 };
  await setup(page, progress);
  await startStandalone(page, 'restaurant-cafe', '咖啡店內用或外帶');
  await answer(page);
  await expect(page.locator('main .lead')).toContainText('不用，請給我冰的');
  await expect(page.getByRole('main')).not.toContainText('아니요, 아이스로 주세요.');

  await startStandalone(page, 'shopping-payment', '結帳與付款方式');
  await expect(page.getByRole('main')).toContainText('變化對話');
  await expect(page.locator('main .lead')).toContainText('我要用現金付款');
  await expect(page.getByRole('main')).not.toContainText('현금으로 할게요.');
});

test('C6 每日對話模擬後的重練不會重複計算完成次數', async ({ page }) => {
  const progress = unlockedGreetings();
  progress.activeSessions['daily-practice'] = dailySession(
    simulationItems('greetings-dialogue-1'), '2027-03-30');
  await setup(page, progress, '2027-03-30', '#/lesson/daily-practice');
  await answer(page, { wrong: true });
  await answer(page, { wrong: true });
  await answer(page);
  await answer(page);
  expect((await saved(page)).completedSimulations?.['greetings-dialogue-1']).toBe(1);
  await finish(page);
  expect((await saved(page)).completedSimulations?.['greetings-dialogue-1']).toBe(1);

  await home(page);
  await startStandalone(page);
  await expect(page.getByRole('main')).toContainText('變化對話');
  await answer(page);
  await expect(page.getByRole('main')).toContainText('輪到您回應');
  expect(await currentId(page)).toBe('simulation-greetings-dialogue-1-variation-1-turn-2');
});

for (const kind of ['speaking', 'listening'] as const) {
  test(`C7 靜音模式中${kind === 'speaking' ? '句子' : '對方回應'}複習失敗會取消掌握`, async ({ page }) => {
    const progress = blank();
    for (const date of ['2026-12-24', '2026-12-25', '2026-12-26']) {
      addAttempt(progress, exerciseFor('say-again', 'speaking'), { date });
    }
    addAttempt(progress, exerciseFor('partner-nice-to-meet-you', 'listening'), { date: '2026-12-26' });
    progress.settings.silentMode = true;
    const id = kind === 'speaking'
      ? 'first-greetings-say-again-speaking'
      : 'first-greetings-partner-nice-to-meet-you-listening';
    progress.activeSessions['due-review'] = session('due-review', [id]);
    await setup(page, progress);
    const row = () => page.getByRole('region', { name: '間隔複習', exact: true }).getByRole('listitem')
      .filter({ has: page.getByText('請再說一次', { exact: true }) });
    await expect(row()).toContainText('已掌握');
    await go(page, '#/lesson/due-review');
    await answer(page, { wrong: true });
    await home(page);
    await expect(row()).toContainText('需要再練習');
    await expect(row()).not.toContainText('已掌握');
    await expect(page.getByRole('region', { name: '待加強句子' })).toContainText('다시 한번 말해 주세요.');
    expect((await saved(page)).attempts.length).toBe(5);
  });
}
