import { answerChoices } from './helpers';
import { expect, test } from '@playwright/test';

test('學習者開始第一堂課，先看問候句示範再作答', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: '旅遊韓語練習' })).toBeVisible();
  await page.getByRole('button', { name: '開始第一堂課' }).click();

  await expect(page.getByText('안녕하세요.', { exact: true })).toBeVisible();
  await expect(page.getByText('annyeonghaseyo.', { exact: true })).toBeVisible();
  await expect(page.getByText('您好。', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: '開始作答' }).click();
  await expect(page.getByRole('heading', { name: '選出正確的問候語' })).toBeVisible();
  await expect(page.getByRole('button', { name: '查看羅馬拼音' })).toBeVisible();
  await expect(page.getByText('annyeonghaseyo.', { exact: true })).toHaveCount(0);
});

test('答錯後顯示具體回饋，重練時查看羅馬拼音會計為提示', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await page.getByRole('button', { name: '開始作答' }).click();

  await page.getByRole('button', { name: '천천히 말해 주세요.', exact: true }).click();
  const feedback = page.getByRole('region', { name: '作答回饋' });
  await expect(feedback).toContainText('您選擇的句子意思是「請說慢一點」。');
  await expect(feedback).toContainText('안녕하세요.');
  await expect(feedback).toContainText('一天中任何時段');

  await page.getByRole('button', { name: '再練一次' }).click();
  await expect(page.getByText('annyeonghaseyo.', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '查看羅馬拼音' }).click();
  await expect(page.getByText('annyeonghaseyo.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^안녕하세요\./ }).click();
  await expect(feedback).toContainText('答對了');
  await expect(feedback).toContainText('使用了提示');
});

test('學習者完成選擇題與詞語排序，並閱讀完整問候對話', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '開始第一堂課' }).click();
  await answerChoices(page);

  await expect(page.getByRole('heading', { name: '排列「請再說一次」' })).toBeVisible();
  await expect(page.getByText('다시 한번 말해 주세요.', { exact: true })).toHaveCount(0);
  await expect(page.getByText('dasi hanbeon malhae juseyo.', { exact: true })).toHaveCount(0);

  const bank = page.getByRole('group', { name: '可選詞語' });
  const selected = page.getByRole('group', { name: '已選詞語' });
  await bank.getByRole('button', { name: '주세요', exact: true }).click();
  await selected.getByRole('button', { name: '주세요', exact: true }).click();
  await expect(bank.getByRole('button', { name: '주세요', exact: true })).toBeEnabled();

  for (const word of ['주세요', '다시', '한번', '말해']) {
    await bank.getByRole('button', { name: word, exact: true }).click();
  }
  await page.getByRole('button', { name: '確認答案' }).click();
  const feedback = page.getByRole('region', { name: '作答回饋' });
  await expect(feedback).toContainText('第 1 個詞應該是「다시」');
  await page.getByRole('button', { name: '再練一次' }).click();
  for (const word of ['다시', '한번', '말해', '주세요']) {
    await bank.getByRole('button', { name: word, exact: true }).click();
  }
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(feedback).toContainText('答對了');
  await page.getByRole('button', { name: '下一題' }).click();

  await expect(page.getByRole('heading', { name: '排列「請說慢一點」' })).toBeVisible();
  await page.getByRole('button', { name: '查看羅馬拼音' }).click();
  await expect(bank).toContainText('cheoncheonhi');
  for (const word of ['천천히', '말해', '주세요']) {
    await bank.getByRole('button', { name: new RegExp('^' + word) }).click();
  }
  await page.getByRole('button', { name: '確認答案' }).click();
  await expect(feedback).toContainText('使用了提示');
  await page.getByRole('button', { name: '下一題' }).click();

  for (let index = 0; index < 3; index++) {
    if (index === 1) {
      await expect(page.getByRole('heading', { name: '排列「請再說一次」' })).toBeVisible();
      await expect(page.getByText('再練一次', { exact: true })).toBeVisible();
      for (const word of ['다시', '한번', '말해', '주세요']) {
        await bank.getByRole('button', { name: word, exact: true }).click();
      }
      await page.getByRole('button', { name: '確認答案' }).click();
      await page.getByRole('button', { name: '下一題' }).click();
    }
    await expect(page.getByText('口說回想', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '顯示答案' }).click();
    await page.getByRole('button', { name: '順利說出' }).click();
    await page.getByRole('button', { name: index === 2 ? '完成課程' : '下一題' }).click();
  }

  await expect(page.getByRole('heading', { name: '課程完成' })).toBeVisible();
  const dialogue = page.getByRole('region', { name: '初次見面' });
  await expect(dialogue).toContainText('안녕하세요.');
  await expect(dialogue).toContainText('다시 한번 말해 주세요.');
  await expect(dialogue).toContainText('천천히 말해 주세요.');
  await expect(dialogue).toContainText('네, 천천히 말할게요.');
});
