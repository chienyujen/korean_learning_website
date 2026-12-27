import { expect, type Page } from '@playwright/test';
import { course, listeningLessons } from '../src/content';
import { hangulItems } from '../src/hangul-content';

export interface StepOptions {
  wrong?: boolean;
  advance?: boolean;
}

interface FlowOptions {
  // Final-week practice identifies spoken and heard sentences from the screen.
  finalWeek?: boolean;
  spoken?: (page: Page) => Promise<string[]>;
}

async function currentExerciseId(page: Page): Promise<string> {
  return page.evaluate(() => {
    const progress = JSON.parse(localStorage.getItem('korean-learning-progress')!);
    const id = location.hash.replace('#/lesson/', '');
    const session = progress.activeSessions[id];
    return session.queue[session.position];
  });
}

// Answer the visible question as a learner would.
export async function answerVisibleQuestion(
  page: Page,
  options: StepOptions = {},
  flow: FlowOptions = {},
) {
  await expect(page.locator('main h1')).toBeVisible();
  const category = (await page.locator('.daily-category').count())
    ? (await page.locator('.daily-category').innerText()).trim()
    : '';
  const heading = (await page.locator('main h1').innerText()).trim();
  let label = heading;
  let dialogue: string | undefined;

  if (flow.finalWeek && category.includes('對話模擬')) {
    const progressText = await page.locator('main .progress-row').innerText();
    dialogue = progressText.split('\n')[0].replace('對話模擬 · ', '').trim();
    const play = page.getByRole('button', { name: '播放對方的韓語' });
    if (await play.isVisible()) await play.click();
    if (heading === '對方的最後回應') {
      await page.getByRole('button', { name: /^(完成對話模擬|繼續重練|繼續每日練習|繼續加練)$/ }).click();
      return { category, label: heading, heading, dialogue };
    }
  }

  if (await page.getByRole('button', { name: '開始作答' }).isVisible()) {
    if (!flow.finalWeek) label = (await page.locator('.demonstration .korean').innerText()).trim();
    await page.getByRole('button', { name: '開始作答' }).click();
  }
  const question = flow.finalWeek ? (await page.locator('main h1').innerText()).trim() : heading;
  const hangulOptions = page.getByRole('group', { name: '答案選項' });

  if (await hangulOptions.isVisible()) {
    const prompt = (await page.locator('main .lead').innerText()).trim();
    const hangulQuestion = page.getByLabel('題目韓文');
    const korean = (await hangulQuestion.count()) ? (await hangulQuestion.innerText()).trim() : undefined;
    const item = hangulItems.find((entry) => entry.prompt === prompt && entry.question === korean &&
      entry.goal === question);
    if (!item) throw new Error(`Unknown Hangul question: ${question} / ${prompt} / ${korean}`);
    label = item.korean;
    const selected = options.wrong ? item.options.find((option) => option.label !== item.answer)!.label : item.answer;
    await hangulOptions.getByRole('button', { name: selected, exact: true }).click();
  } else if (await page.getByRole('button', { name: '顯示答案' }).isVisible()) {
    if (flow.finalWeek) {
      await page.getByRole('button', { name: '顯示答案' }).click();
      label = (await page.locator('.demonstration .korean').innerText()).trim();
    } else {
      const exercise = course.lessons.flatMap((lesson) => lesson.exercises)
        .find((entry) => entry.type === 'speaking' && entry.goal === question)!;
      label = course.sentences.find((sentence) => sentence.id === exercise.sentenceId)!.korean;
      await page.getByRole('button', { name: '顯示答案' }).click();
    }
    await page.getByRole('button', { name: options.wrong ? '說不出來' : '順利說出', exact: true }).click();
  } else if (await page.getByRole('button', { name: '播放聽力' }).isVisible()) {
    const listening = listeningLessons.flatMap((lesson) => lesson.exercises);
    let exercise;
    if (flow.finalWeek) {
      await page.getByRole('button', { name: '播放聽力' }).click();
      const heard = (await flow.spoken!(page)).at(-1);
      const sentence = course.sentences.find((entry) => entry.korean === heard)!;
      label = sentence.korean;
      exercise = listening.find((entry) => entry.sentenceId === sentence.id)!;
    } else {
      // The current listening question is identified through the saved session only to choose the answer.
      const exerciseId = await currentExerciseId(page);
      exercise = listening.find((entry) => entry.id === exerciseId)!;
      label = course.sentences.find((sentence) => sentence.id === exercise!.sentenceId)!.korean;
      await page.getByRole('button', { name: '播放聽力' }).click();
    }
    const correct = course.sentences.find((sentence) => sentence.id === (exercise.correctOptionId ?? exercise.sentenceId))!;
    const buttons = page.locator('.choices button');
    const texts = await buttons.allInnerTexts();
    const index = texts.findIndex((text) =>
      exercise.listeningKind === 'response' ? text.includes(correct.korean) : text.trim() === correct.chinese,
    );
    await buttons.nth(options.wrong ? (index + 1) % texts.length : index).click();
  } else if (await page.getByRole('button', { name: '確認答案' }).isVisible()) {
    const sentence = course.sentences.find((entry) =>
      question === `排列「${entry.chinese.replace('。', '')}」`)!;
    label = sentence.korean;
    const words = options.wrong ? [...sentence.words].reverse() : sentence.words;
    for (const word of words) {
      await page.getByRole('group', { name: '可選詞語' })
        .getByRole('button', { name: word.korean, exact: true }).first().click();
    }
    await page.getByRole('button', { name: '確認答案' }).click();
  } else if (question === '閱讀韓語並選出意思') {
    label = (await page.locator('.demonstration .korean').innerText()).trim();
    const sentence = course.sentences.find((entry) => entry.korean === label)!;
    const buttons = page.locator('.choices button');
    if (options.wrong) await buttons.filter({ hasNotText: sentence.chinese }).first().click();
    else await page.getByRole('button', { name: sentence.chinese, exact: true }).click();
  } else {
    const exercise = course.lessons.flatMap((lesson) => lesson.exercises)
      .find((entry) => entry.type === 'choice' && entry.goal === question);
    if (!exercise) throw new Error(`Unknown question: ${question}`);
    const sentence = course.sentences.find((entry) => entry.id === exercise.sentenceId)!;
    label = sentence.korean;
    const selected = options.wrong && !flow.finalWeek
      ? course.sentences.find((entry) => entry.id === exercise.optionIds!.find((id) => id !== sentence.id))!
      : sentence;
    await page.locator('.choices').getByRole('button').filter({ hasText: selected.korean }).first().click();
  }

  await expect(page.getByRole('region', { name: '作答回饋' })).toBeVisible();
  if (options.advance !== false) {
    const next = flow.finalWeek
      ? /^(下一題|下一回合|完成課程|完成複習|完成每日練習|完成加練|完成對話模擬)$/
      : /^(下一題|完成課程|完成複習|完成每日練習|完成加練)$/;
    await page.getByRole('button', { name: next }).click();
  }
  return { category, label, heading, dialogue };
}
