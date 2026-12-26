import { expect, type Page } from '@playwright/test';

export async function answerChoices(page: Page) {
  const choices = [
    { goal: '選出正確的問候語', answer: '안녕하세요.' },
    { goal: '請對方重複剛才的話', answer: '다시 한번 말해 주세요.' },
    { goal: '請對方放慢說話速度', answer: '천천히 말해 주세요.' },
  ];
  for (const choice of choices) {
    await expect(page.getByRole('button', { name: '開始作答' })).toBeVisible();
    await page.getByRole('button', { name: '開始作答' }).click();
    await expect(page.getByRole('heading', { name: choice.goal })).toBeVisible();
    await page.getByRole('button', { name: choice.answer, exact: true }).click();
    await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('答對了');
    await page.getByRole('button', { name: '下一題' }).click();
  }
}

export async function openBasicScenario(page: Page) {
  await page.getByRole('region', { name: '旅遊情境', exact: true })
    .getByRole('link', { name: /基本問候與求助/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: '基本問候與求助' })).toBeVisible();
}
