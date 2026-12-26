import type { Course } from './content';

export function validateContent(course: Course): void {
  const errors: string[] = [];

  function unique(kind: string, items: { id: string }[]) {
    const ids = new Set<string>();
    for (const item of items) {
      if (!item.id || ids.has(item.id)) errors.push(`${kind} 識別碼缺少或重複：${item.id}`);
      ids.add(item.id);
    }
    return ids;
  }

  function requireText(label: string, value: string) {
    if (typeof value !== 'string' || !value.trim()) errors.push(`缺少內容：${label}`);
  }

  const scenarios = unique('旅遊情境', course.scenarios);
  unique('課程', course.lessons);
  const dialogues = unique('旅遊對話', course.dialogues);
  const sentences = unique('句子', course.sentences);
  unique('練習', course.lessons.flatMap((lesson) => lesson.exercises));

  for (const sentence of course.sentences) {
    for (const field of ['korean', 'romanization', 'chinese', 'feedback'] as const) {
      requireText(`${sentence.id}.${field}`, sentence[field]);
    }
    if (!['learner', 'partner'].includes(sentence.speaker)) errors.push(`說話角色無效：${sentence.id}`);
    if (sentence.words.length === 0) errors.push(`缺少詞語：${sentence.id}`);
    for (const word of sentence.words) {
      requireText(`${sentence.id}.word.korean`, word.korean);
      requireText(`${sentence.id}.word.romanization`, word.romanization);
      requireText(`${sentence.id}.word.meaning`, word.meaning);
    }
  }

  for (const dialogue of course.dialogues) {
    for (const id of dialogue.sentenceIds) {
      if (!sentences.has(id)) errors.push(`${dialogue.id} 參照不存在的句子：${id}`);
    }
  }

  for (const lesson of course.lessons) {
    if (!scenarios.has(lesson.scenarioId)) errors.push(`${lesson.id} 參照不存在的旅遊情境`);
    for (const id of lesson.dialogueIds) {
      if (!dialogues.has(id)) errors.push(`${lesson.id} 參照不存在的旅遊對話：${id}`);
    }
    if (lesson.exercises.length === 0) errors.push(`${lesson.id} 沒有練習`);
    for (const exercise of lesson.exercises) {
      if (!sentences.has(exercise.sentenceId)) errors.push(`${exercise.id} 參照不存在的句子`);
      requireText(`${exercise.id}.goal`, exercise.goal);
      requireText(`${exercise.id}.prompt`, exercise.prompt);
      if (exercise.type === 'choice') {
        const options = exercise.optionIds ?? [];
        if (!options.includes(exercise.sentenceId) || new Set(options).size !== options.length) {
          errors.push(`${exercise.id} 的選項無效`);
        }
        for (const id of options) {
          if (!sentences.has(id)) errors.push(`${exercise.id} 參照不存在的選項：${id}`);
        }
      }
      if (exercise.type === 'listening') {
        const options = exercise.optionIds ?? [];
        const correct = exercise.correctOptionId ?? exercise.sentenceId;
        if (!options.includes(correct) || new Set(options).size !== options.length ||
            course.sentences.find((item) => item.id === exercise.sentenceId)?.speaker !== 'partner') {
          errors.push(`${exercise.id} 的聽力選項無效`);
        }
        for (const id of options) {
          if (!sentences.has(id)) errors.push(`${exercise.id} 參照不存在的選項：${id}`);
        }
        if (exercise.relatedSentenceId && !sentences.has(exercise.relatedSentenceId)) {
          errors.push(`${exercise.id} 參照不存在的對應句子：${exercise.relatedSentenceId}`);
        }
      }
    }
  }

  if (errors.length > 0) throw new Error(errors.join('\n'));
}
