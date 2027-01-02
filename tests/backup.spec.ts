import { startPathActivity, startPathLesson } from './helpers';
import { expectNoHorizontalOverflow, openTab } from './helpers';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function downloadBackup(page: Page) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載備份' }).click();
  const download = await pending;
  const path = await download.path();
  const content = await readFile(path);
  return { download, content, backup: JSON.parse(content.toString('utf8')) };
}

async function chooseFile(page: Page, content: Buffer | string) {
  await page.getByLabel('選擇備份檔案').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: typeof content === 'string' ? Buffer.from(content) : content,
  });
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T10:00:00+08:00') });
});

test('備份區塊的標題層級反映從屬關係', async ({ page }) => {
  await page.goto('./#/me');
  const heading = (name: string, level: number) => page.getByRole('heading', { name, level, exact: true });
  await expect(heading('備份與還原', 2)).toBeVisible();
  await expect(heading('匯出學習進度', 3)).toBeVisible();
  await expect(heading('匯入學習進度', 3)).toBeVisible();
  await chooseFile(page, (await downloadBackup(page)).content);
  await expect(heading('要還原這份備份嗎？', 4)).toBeVisible();
});

test('匯出完整進度，清除資料後在另一部裝置還原並繼續練習', async ({ page, browser }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '開始母音測驗' }).click();
  await page.getByRole('button', { name: '不確定' }).click();
  await page.getByRole('button', { name: '返回首頁' }).click();

  await openTab(page, '韓文');
  await page.getByRole('button', { name: '開始 21 個母音', exact: true }).click();
  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('group', { name: '答案選項' }).getByRole('button').first().click();
  await page.getByRole('button', { name: '下一題' }).click();
  await page.getByRole('button', { name: '返回首頁' }).click();

  await startPathLesson(page);
  await page.getByRole('button', { name: '加入收藏：您好' }).click();
  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('button', { name: '안녕하세요.', exact: true }).click();
  await page.getByRole('button', { name: '下一題' }).click();
  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('button', { name: '查看羅馬拼音' }).click();
  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.getByRole('button', { name: '開始今日練習' }).click();
  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.getByRole('banner').getByRole('button', { name: '靜音模式' }).click();

  await openTab(page, '我的');
  const { download, content, backup } = await downloadBackup(page);
  expect(download.suggestedFilename()).toBe('korean-learning-backup-2026-12-27.json');
  expect(backup.version).toBe(1);
  expect(backup.progress.version).toBe(1);
  expect(backup.progress.assessment).toMatchObject({
    status: 'in-progress',
    answers: [{ itemId: 'hangul-vowel-a', answer: null, result: 'uncertain' }],
  });
  expect(backup.progress.favorites).toEqual(['hello']);
  expect(backup.progress.settings.silentMode).toBe(true);
  expect(backup.progress.studyDates).toEqual(['2026-12-27']);
  expect(backup.progress.reviewSchedule.hello).toBe('2026-12-28');
  expect(backup.progress.itemProgress.hello.attempts).toBe(1);
  expect(backup.progress.hangul.attempts).toHaveLength(1);
  expect(Object.keys(backup.progress.hangul.sessions).length).toBeGreaterThan(0);
  expect(backup.progress.activeSessions['first-greetings']).toMatchObject({
    position: 1,
    stage: 'question',
    usedHint: true,
  });
  expect(backup.progress.activeSessions['daily-practice'].daily).toBeDefined();

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const empty = await downloadBackup(page);
  expect(empty.backup.progress.favorites).toEqual([]);

  await chooseFile(page, content);
  await page.getByRole('button', { name: '確認還原' }).click();
  await expect(page.getByText('已還原學習進度。')).toBeVisible();
  await page.reload();
  const restored = await downloadBackup(page);
  expect(restored.backup.progress).toEqual(backup.progress);

  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
    viewport: { width: 393, height: 852 },
  });
  try {
    const other = await context.newPage();
    await other.clock.install({ time: new Date('2026-12-27T10:00:00+08:00') });
    await other.goto('./#/backup');
    await chooseFile(other, content);
    await other.getByRole('button', { name: '確認還原' }).click();
    await expect(other.getByText('已還原學習進度。')).toBeVisible();
    await other.reload();
    await expect(other.getByRole('banner').getByRole('button', { name: '靜音模式' })).toHaveAttribute('aria-pressed', 'true');
    await other.getByRole('button', { name: '返回首頁' }).click();
    await expect(other.getByRole('button', { name: '繼續母音測驗' })).toBeVisible();
    await expect(other.getByRole('button', { name: '繼續今日練習' })).toBeVisible();
    await other.getByRole('link', { name: '複習', exact: true }).click();
    await expect(other.getByRole('list', { name: '收藏句列表' })).toContainText('안녕하세요.');
    await other.getByRole('button', { name: '返回首頁' }).click();
    await other.getByRole('link', { name: '韓文', exact: true }).click();
    await expect(other.getByRole('button', { name: /^繼續.*母音/ }).first()).toBeVisible();
    await other.getByRole('button', { name: '返回首頁' }).click();
    await startPathLesson(other, undefined, '課程 · 繼續');
    await expect(other.getByText('第 2 / 8 題')).toBeVisible();
    await expect(other.getByText('已使用提示，這次作答會記錄為需要再練習。')).toBeVisible();
  } finally {
    await context.close();
  }
});
test('支援檔案分享時可分享備份，取消分享後仍可下載', async ({ page }) => {
  await page.addInitScript(() => {
    const state = { shared: [] as { name: string; type: string; content: string }[], cancel: false };
    Object.defineProperty(window, '__sharing', { value: state });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: (data: ShareData) => Boolean(data.files?.length),
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        if (state.cancel) throw new DOMException('Share canceled', 'AbortError');
        const file = data.files![0];
        state.shared.push({ name: file.name, type: file.type, content: await file.text() });
      },
    });
  });
  await page.goto('./');
  await page.getByRole('banner').getByRole('button', { name: '靜音模式' }).click();
  await openTab(page, '我的');
  await page.getByRole('button', { name: '分享或儲存備份' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__sharing.shared.length)).toBe(1);
  const shared = await page.evaluate(() => (window as any).__sharing.shared[0]);
  expect(shared.name).toBe('korean-learning-backup-2026-12-27.json');
  expect(shared.type).toBe('application/json');
  expect(JSON.parse(shared.content).progress.settings.silentMode).toBe(true);

  await page.evaluate(() => { (window as any).__sharing.cancel = true; });
  await page.getByRole('button', { name: '分享或儲存備份' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  const { backup } = await downloadBackup(page);
  expect(backup.progress.settings.silentMode).toBe(true);
});

test('確認前及取消匯入時保留現有進度，確認後取代進度', async ({ page }) => {
  await page.goto('./#/backup');
  const original = await downloadBackup(page);
  await page.getByRole('banner').getByRole('button', { name: '靜音模式' }).click();
  const current = await downloadBackup(page);

  await chooseFile(page, original.content);
  await expect(page.getByRole('group', { name: '確認還原學習進度' })).toBeVisible();
  await expect(page.getByRole('banner').getByRole('button', { name: '靜音模式' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '取消匯入' }).click();
  await expect(page.getByText('已取消匯入，現有學習進度沒有變更。')).toBeVisible();
  await page.reload();
  expect((await downloadBackup(page)).backup.progress).toEqual(current.backup.progress);

  await chooseFile(page, original.content);
  await page.getByRole('button', { name: '確認還原' }).click();
  await expect(page.getByRole('banner').getByRole('button', { name: '靜音模式' })).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  expect((await downloadBackup(page)).backup.progress).toEqual(original.backup.progress);
});
test('無效檔案與不支援的版本會顯示錯誤並保留現有進度', async ({ page }) => {
  await page.goto('./');
  await startPathLesson(page);
  await page.getByRole('button', { name: '加入收藏：您好' }).click();
  await page.goto('./#/backup');
  const current = await downloadBackup(page);

  const changed = (change: (backup: any) => void) => {
    const copy = JSON.parse(current.content.toString('utf8'));
    change(copy);
    return JSON.stringify(copy);
  };
  const invalid = [
    '',
    '這不是 JSON',
    'null',
    '[]',
    '{}',
    changed((b) => { b.format = 'another-app'; }),
    changed((b) => { b.version = 2; }),
    changed((b) => { delete b.version; }),
    changed((b) => { b.progress.version = 2; }),
    changed((b) => { delete b.progress.settings; }),
    changed((b) => { b.progress.favorites = 'hello'; }),
    changed((b) => { b.progress.studyDates = ['2026-02-30']; }),
    changed((b) => { b.progress.hangul = { items: {} }; }),
    changed((b) => { b.progress.activeSessions['first-greetings'].position = -1; }),
    changed((b) => { b.progress.activeSessions['first-greetings'].queue[0] = 'unknown-exercise'; }),
    changed((b) => { b.progress.attempts = [{ id: 'broken' }]; }),
  ];

  for (const content of invalid) {
    await chooseFile(page, current.content);
    await expect(page.getByRole('button', { name: '確認還原' })).toBeVisible();
    await chooseFile(page, content);
    await expect(page.getByRole('alert')).toContainText('現有學習進度沒有變更');
    await expect(page.getByRole('button', { name: '確認還原' })).toHaveCount(0);
    expect((await downloadBackup(page)).backup.progress).toEqual(current.backup.progress);
  }

  await chooseFile(page, changed((b) => { b.version = 2; }));
  await expect(page.getByRole('alert')).toContainText('不支援這個備份版本');
  await page.reload();
  expect((await downloadBackup(page)).backup.progress).toEqual(current.backup.progress);
  await page.getByRole('button', { name: '返回首頁' }).click();
  await openTab(page, '複習');
  await expect(page.getByRole('list', { name: '收藏句列表' })).toContainText('안녕하세요.');
});
test('儲存空間已滿時可從練習畫面匯出目前進度', async ({ page }) => {
  await page.goto('./');
  await startPathLesson(page);
  await page.getByRole('button', { name: '開始作答' }).click();
  await page.evaluate(() => {
    Storage.prototype.setItem = function () {
      throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
    };
  });
  await page.getByRole('button', { name: '안녕하세요.', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('無法儲存學習進度');
  const warning = page.getByRole('region', { name: '儲存問題' });

  const pending = page.waitForEvent('download');
  await warning.getByRole('button', { name: '下載備份' }).click();
  const download = await pending;
  const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(backup.progress.attempts).toHaveLength(1);
  expect(backup.progress.attempts[0].answer).toBe('안녕하세요.');
});
test('瀏覽器無法使用儲存空間時通知學習者並提供匯出', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('Storage denied', 'SecurityError'); },
    });
  });
  await page.goto('./');
  await expect(page.getByRole('alert')).toContainText('無法讀取瀏覽器中的學習進度');
  await startPathLesson(page);
  await page.getByRole('button', { name: '加入收藏：您好' }).click();
  await expect(page.getByRole('alert')).toContainText('無法儲存學習進度');
  await page.getByRole('button', { name: '返回首頁' }).click();
  await openTab(page, '我的');

  const warning = page.getByRole('region', { name: '儲存問題' });
  const pending = page.waitForEvent('download');
  await warning.getByRole('button', { name: '下載備份' }).click();
  const download = await pending;
  const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(backup.progress.favorites).toEqual(['hello']);
  expect(backup.progress.activeSessions['first-greetings'].position).toBe(0);
});
test('匯入時無法儲存會保留目前進度', async ({ page }) => {
  await page.goto('./#/backup');
  const original = await downloadBackup(page);
  await page.getByRole('banner').getByRole('button', { name: '靜音模式' }).click();
  await page.evaluate(() => {
    Storage.prototype.setItem = function () {
      throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
    };
  });
  await chooseFile(page, original.content);
  await page.getByRole('button', { name: '確認還原' }).click();
  await expect(page.getByText('無法儲存匯入的備份。現有學習進度沒有變更。')).toBeVisible();
  await expect(page.getByRole('banner').getByRole('button', { name: '靜音模式' })).toHaveAttribute('aria-pressed', 'true');
  const current = await page.getByRole('region', { name: '匯出學習進度' });
  const pending = page.waitForEvent('download');
  await current.getByRole('button', { name: '下載備份' }).click();
  const download = await pending;
  expect(JSON.parse(await readFile(await download.path(), 'utf8')).progress.settings.silentMode).toBe(true);
});
test('還原舊版進度、對話模擬及出發前總複習', async ({ page }) => {
  await page.goto('./#/backup');
  const legacy = {
    version: 1,
    assessment: null,
    itemProgress: {},
    attempts: [],
    favorites: ['hello'],
    settings: { speechSpeed: 'slow' },
    studyDates: [],
    introducedSentenceIds: ['hello', 'say-again', 'say-slowly'],
    completedLessonIds: ['first-greetings'],
    activeSessions: {
      'first-greetings': {
        id: 'legacy-session',
        lessonId: 'first-greetings',
        date: '2026-12-27',
        queue: ['first-greetings-hello-choice'],
        position: 0,
        stage: 'question',
        usedHint: false,
        retry: false,
        lastAttemptId: null,
        carriedOver: false,
      },
    },
  };
  await chooseFile(page, JSON.stringify({ format: 'korean-learning-backup', version: 1, progress: legacy }));
  await page.getByRole('button', { name: '確認還原' }).click();
  await expect(page.getByText('已還原學習進度。')).toBeVisible();

  async function roundTrip() {
    await page.goto('./#/backup');
    const { content, backup } = await downloadBackup(page);
    await chooseFile(page, content);
    await expect(page.getByRole('button', { name: '確認還原' })).toBeVisible();
    await page.getByRole('button', { name: '確認還原' }).click();
    await expect(page.getByText('已還原學習進度。')).toBeVisible();
    return backup.progress;
  }

  await page.getByRole('button', { name: '返回首頁' }).click();
  await startPathActivity(page, '對話模擬', undefined, '對話模擬');
  await page.getByRole('button', { name: '顯示答案' }).click();
  await page.getByRole('button', { name: '順利說出' }).click();
  await page.getByRole('button', { name: '下一回合' }).click();
  const simulation = await roundTrip();
  expect(simulation.settings.speechSpeed).toBe('slow');
  expect(simulation.activeSessions['simulation-greetings-dialogue-1'].position).toBe(1);

  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.getByRole('banner').getByRole('button', { name: '靜音模式' }).click();
  await startPathActivity(page, '聽力練習', undefined, '聽力練習');
  const silentChoices = page.locator('.choices').getByRole('button');
  if (await silentChoices.count()) {
    await silentChoices.first().click();
  } else {
    const bank = page.getByRole('group', { name: '可選詞語' }).getByRole('button');
    while (await bank.count()) await bank.first().click();
    await page.getByRole('button', { name: '確認答案' }).click();
  }
  await page.getByRole('button', { name: '返回首頁' }).click();
  const silent = await roundTrip();
  expect(silent.deferredExercises).toHaveLength(1);

  await page.clock.setSystemTime(new Date('2027-03-26T10:00:00+08:00'));
  await page.reload();
  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.getByRole('button', { name: '開始今日練習' }).click();
  await page.getByRole('button', { name: '返回首頁' }).click();
  const finalWeek = await roundTrip();
  expect(finalWeek.activeSessions['daily-practice'].date).toBe('2027-03-26');
  expect(Object.values(finalWeek.activeSessions['daily-practice'].daily.items))
    .toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'simulation' })]));

  await page.getByRole('button', { name: '返回首頁' }).click();
  await page.getByRole('button', { name: '繼續今日練習' }).click();
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('heading', { name: '開始新一天的練習' })).toHaveCount(0);
});

test('小型手機畫面可操作備份與還原且沒有水平捲動', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./#/backup');
  const { content } = await downloadBackup(page);
  await page.getByLabel('選擇備份檔案').setInputFiles({
    name: `${'很長的備份檔案名稱'.repeat(12)}.json`,
    mimeType: 'application/json',
    buffer: content,
  });
  await expect(page.getByRole('button', { name: '確認還原' })).toBeVisible();

  async function check() {
    await expectNoHorizontalOverflow(page);
    for (const control of await page.locator('main button:visible, main .backup-file:visible, main a:visible').all()) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(320);
    }
  }
  await check();
  await chooseFile(page, 'invalid');
  await expect(page.getByRole('alert')).toBeVisible();
  await check();
});
