import { openBasicScenario } from './helpers';
import { expect, test } from '@playwright/test';

test('中斷後從下一題繼續，並保留已使用的提示', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T10:00:00+08:00') });
  await page.goto('./');
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('button', { name: '안녕하세요.', exact: true }).click();

  await page.reload();
  await expect(page.getByText('第 2 / 8 題')).toBeVisible();
  await expect(page.getByText('다시 한번 말해 주세요.', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('button', { name: '查看羅馬拼音' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: '請對方重複剛才的話' })).toBeVisible();
  await expect(page.getByText('已使用提示，這次作答會記錄為需要再練習。')).toBeVisible();
  await page.getByRole('button', { name: /^다시 한번 말해 주세요\./ }).click();
  await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('使用了提示');

  await page.getByRole('button', { name: '返回首頁' }).click();
  await openBasicScenario(page);
  await expect(page.getByText('本次已完成 2 / 8 題')).toBeVisible();
  await expect(page.getByText('累積作答紀錄：2 次')).toBeVisible();
  await page.getByRole('button', { name: '繼續練習' }).click();
  await expect(page.getByText('第 3 / 8 題')).toBeVisible();
});

test('隔天保留前一天的作答，繼續剩餘練習', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T23:50:00+08:00') });
  await page.goto('./');
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('button', { name: '안녕하세요.', exact: true }).click();
  await page.getByRole('button', { name: '下一題' }).click();
  await page.getByRole('button', { name: '開始作答' }).click();
  await page.getByRole('button', { name: '다시 한번 말해 주세요.', exact: true }).click();

  await page.clock.setSystemTime(new Date('2026-12-28T00:10:00+08:00'));
  await page.reload();

  await expect(page.getByText('先前完成的作答已保留，今天從剩下的題目繼續。')).toBeVisible();
  await expect(page.getByText('第 1 / 6 題')).toBeVisible();
  await expect(page.getByRole('heading', { name: '請對方放慢說話速度' })).toBeVisible();

  await page.getByRole('button', { name: '返回首頁' }).click();
  await openBasicScenario(page);
  await expect(page.getByText('累積作答紀錄：2 次')).toBeVisible();
  await page.getByRole('button', { name: '繼續練習' }).click();
  await expect(page.getByText('第 1 / 6 題')).toBeVisible();
});
