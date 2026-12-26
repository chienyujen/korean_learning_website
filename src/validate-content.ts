import type { Course, Lesson } from './content';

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
    requireText(`${sentence.id}.speakerRole`, sentence.speakerRole);
    if (typeof sentence.core !== 'boolean') errors.push(`核心句子設定無效：${sentence.id}`);
    if (!Array.isArray(sentence.words) || sentence.words.length === 0) {
      errors.push(`缺少詞語：${sentence.id}`);
    } else {
      const normalize = (text: string) => text.replace(/[\s.,!?。，！？]/g, '');
      if (normalize(sentence.words.map((word) => word.korean).join('')) !== normalize(sentence.korean ?? '')) {
        errors.push(`排序詞語與句子不一致：${sentence.id}`);
      }
    }
    for (const word of sentence.words ?? []) {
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

export function validateCompleteCourse(course: Course, listeningLessons: Lesson[]): void {
  const errors: string[] = [];
  const requiredScenarios = [
    '基本問候與求助', '機場與入境', '交通與問路', '飯店入住',
    '餐廳與咖啡店', '購物與付款', '緊急情況',
  ];
  const titles = course.scenarios.map((scenario) => scenario.title);
  if (titles.length !== requiredScenarios.length || requiredScenarios.some((title) => !titles.includes(title))) {
    errors.push('課程必須包含七種指定的旅遊情境');
  }

  const core = course.sentences.filter((sentence) => sentence.core);
  if (core.length < 60 || core.length > 80) {
    errors.push(`核心句子數量必須為 60 到 80 句，目前為 ${core.length} 句`);
  }

  const allLessons = [...course.lessons, ...listeningLessons];
  const lessonIds = new Set<string>();
  const exerciseIds = new Set<string>();
  for (const lesson of allLessons) {
    if (lessonIds.has(lesson.id)) errors.push(`課程識別碼重複：${lesson.id}`);
    lessonIds.add(lesson.id);
    for (const field of ['title', 'description'] as const) {
      if (!lesson[field]?.trim()) errors.push(`缺少內容：${lesson.id}.${field}`);
    }
    for (const exercise of lesson.exercises) {
      if (exerciseIds.has(exercise.id)) errors.push(`練習識別碼重複：${exercise.id}`);
      exerciseIds.add(exercise.id);
    }
  }

  for (const scenario of course.scenarios) {
    if (!scenario.title?.trim()) errors.push(`缺少內容：${scenario.id}.title`);
    if (!scenario.description?.trim()) errors.push(`缺少內容：${scenario.id}.description`);
    const ids = new Set(course.lessons.filter((lesson) => lesson.scenarioId === scenario.id)
      .flatMap((lesson) => lesson.dialogueIds));
    if (ids.size < 3 || ids.size > 4) {
      errors.push(`${scenario.id} 必須包含 3 到 4 段旅遊對話`);
    }
  }

  const sentences = new Map(course.sentences.map((sentence) => [sentence.id, sentence]));
  for (const dialogue of course.dialogues) {
    if (!dialogue.title?.trim()) errors.push(`缺少內容：${dialogue.id}.title`);
    if (!dialogue.context?.trim()) errors.push(`缺少內容：${dialogue.id}.context`);
    if (dialogue.sentenceIds.length < 4 || dialogue.sentenceIds.length > 6) {
      errors.push(`${dialogue.id} 必須包含 4 到 6 句`);
    }
    const owners = course.lessons.filter((lesson) => lesson.dialogueIds.includes(dialogue.id));
    if (owners.length !== 1) errors.push(`${dialogue.id} 必須對應一堂課程`);
    if (new Set(dialogue.sentenceIds).size !== dialogue.sentenceIds.length) {
      errors.push(`${dialogue.id} 包含重複的句子`);
    }
  }

  const teaching = course.lessons.flatMap((lesson) => lesson.exercises);
  const listening = listeningLessons.flatMap((lesson) => lesson.exercises);
  for (const sentence of core) {
    if (sentence.speaker !== 'learner') errors.push(`核心句子必須由學習者說出：${sentence.id}`);
    if (!teaching.some((exercise) => exercise.type === 'speaking' && exercise.sentenceId === sentence.id)) {
      errors.push(`核心句子缺少口說練習：${sentence.id}`);
    }
    if (!listening.some((exercise) => exercise.type === 'listening' && exercise.relatedSentenceId === sentence.id)) {
      errors.push(`核心句子缺少對應聽力：${sentence.id}`);
    }
  }

  for (const lesson of allLessons) {
    for (const exercise of lesson.exercises) {
      if (!['choice', 'ordering', 'speaking', 'listening'].includes(exercise.type)) {
        errors.push(`練習類型無效：${exercise.id}`);
      }
      if ((exercise.type === 'choice' || exercise.type === 'listening') && (exercise.optionIds?.length ?? 0) < 2) {
        errors.push(`${exercise.id} 缺少選項`);
      }
      if (exercise.relatedSentenceId && !sentences.has(exercise.relatedSentenceId)) {
        errors.push(`${exercise.id} 參照不存在的對應句子：${exercise.relatedSentenceId}`);
      }
    }
  }

  if (errors.length) throw new Error(errors.join('\n'));
}
