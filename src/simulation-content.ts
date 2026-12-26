import { course, getSentence, listeningLessons, type Exercise, type Lesson } from './content.ts';
import { additionalVariations } from './travel-content.ts';
import { isSimulationId, simulationDialogueFromLesson, simulationLessonId, simulationTurnId } from './practice-ids.ts';

export interface SimulationTurn {
  id: string;
  partnerIds: string[];
  learnerId?: string;
  prompt: string;
}

export interface SimulationScript {
  id: string;
  dialogueId: string;
  variation: boolean;
  turns: SimulationTurn[];
}

export { SIMULATION_PREFIX, simulationLessonId } from './practice-ids.ts';

export function buildTurns(
  scriptId: string,
  sentenceIds: string[],
  prompts: Record<string, string> = {},
  variation = false,
): SimulationTurn[] {
  const turns: SimulationTurn[] = [];
  let partnerIds: string[] = [];
  for (const id of sentenceIds) {
    const sentence = getSentence(id);
    if (sentence.speaker === 'partner') {
      partnerIds.push(id);
      continue;
    }
    const meaning = sentence.chinese.replace(/。$/, '');
    const fallback = partnerIds.length > 0
      ? `請聆聽對方的韓語，用韓語表達「${meaning}」。`
      : `請用韓語表達「${meaning}」。`;
    turns.push({
      id: simulationTurnId(scriptId, turns.length),
      partnerIds,
      learnerId: id,
      prompt: (!variation || partnerIds.length === 0 ? prompts[id] : undefined) ?? fallback,
    });
    partnerIds = [];
  }
  if (partnerIds.length > 0) {
    turns.push({
      id: simulationTurnId(scriptId, turns.length),
      partnerIds,
      prompt: '請聆聽對方最後的回應。',
    });
  }
  return turns;
}

const prompts: Record<string, string> = {
  hello: '在首爾認識一位當地人。請先用韓語禮貌地向對方打招呼。',
  'say-again': '您沒聽清楚對方的話。請用韓語回應。',
  'say-slowly': '對方說得太快，您跟不上。請用韓語回應。',
};

export function originalScript(dialogueId: string): SimulationScript | undefined {
  const dialogue = course.dialogues.find((item) => item.id === dialogueId);
  if (!dialogue) return undefined;
  const id = `${simulationLessonId(dialogueId)}-original`;
  return {
    id,
    dialogueId,
    variation: false,
    turns: buildTurns(id, dialogue.sentenceIds, prompts),
  };
}

const variations: Record<string, string[][]> = {
  ...additionalVariations,
  'greetings-dialogue-1': [
    ['hello', 'partner-too-fast', 'say-slowly', 'partner-offer-repeat', 'say-again', 'partner-understood'],
    ['hello', 'partner-heard-me', 'say-again', 'partner-speaking-fast', 'say-slowly', 'partner-okay'],
  ],
};

export function simulationScripts(dialogueId: string): SimulationScript[] {
  const original = originalScript(dialogueId);
  if (!original) return [];
  return [
    original,
    ...(variations[dialogueId] ?? []).map((sentenceIds, index): SimulationScript => {
      const id = `${simulationLessonId(dialogueId)}-variation-${index + 1}`;
      return {
        id,
        dialogueId,
        variation: true,
        turns: buildTurns(id, sentenceIds, prompts, true),
      };
    }),
  ];
}

export function findSimulationScript(turnId: string | undefined): SimulationScript | undefined {
  if (!turnId) return undefined;
  for (const dialogue of course.dialogues) {
    for (const script of simulationScripts(dialogue.id)) {
      if (script.turns.some((item) => item.id === turnId)) return script;
    }
  }
  return undefined;
}

export function getSimulationTurn(turnId: string | undefined): SimulationTurn | undefined {
  return findSimulationScript(turnId)?.turns.find((item) => item.id === turnId);
}

export function getSimulationLesson(id: string): Lesson | undefined {
  if (!isSimulationId(id)) return undefined;
  const dialogueId = simulationDialogueFromLesson(id);
  const dialogue = course.dialogues.find((item) => item.id === dialogueId);
  const lesson = course.lessons.find((item) => item.dialogueIds.includes(dialogueId));
  if (!dialogue || !lesson) return undefined;
  const exercises: Exercise[] = simulationScripts(dialogueId).flatMap((script) =>
    script.turns.map((turn) => ({
      id: turn.id,
      sentenceId: turn.learnerId ?? turn.partnerIds[0],
      type: turn.learnerId ? 'speaking' : 'listening',
      goal: turn.learnerId ? '輪到您回應' : '對方的最後回應',
      prompt: turn.prompt,
    })),
  );
  return {
    id,
    scenarioId: lesson.scenarioId,
    title: `對話模擬 · ${dialogue.title}`,
    description: dialogue.context,
    dialogueIds: [dialogueId],
    exercises,
  };
}

// Some dialogue variations use partner lines that have no standalone course listening exercise.
export const supplementalListening: Exercise[] = (() => {
  const existing = new Set(listeningLessons.flatMap((lesson) => lesson.exercises.map((item) => item.sentenceId)));
  const result: Exercise[] = [];
  for (const dialogue of course.dialogues) {
    for (const script of simulationScripts(dialogue.id)) {
      for (const turn of script.turns) {
        for (const partnerId of turn.partnerIds) {
          if (existing.has(partnerId)) continue;
          existing.add(partnerId);
          const partner = getSentence(partnerId);
          const distractors = course.sentences.filter((item, index, all) =>
            item.speaker === 'partner' && item.chinese !== partner.chinese &&
            all.findIndex((other) => other.speaker === 'partner' && other.chinese === item.chinese) === index,
          ).slice(0, 2);
          result.push({
            id: `deferred-${partnerId}-listening`,
            sentenceId: partnerId,
            type: 'listening',
            listeningKind: 'meaning',
            goal: '聽懂對方的意思',
            prompt: `聆聽${partner.speakerRole}的回應，選出這句話的意思。`,
            optionIds: [distractors[0].id, partnerId, distractors[1].id],
            correctOptionId: partnerId,
          });
        }
      }
    }
  }
  return result;
})();

export function partnerListeningExercise(dialogueId: string, partnerId: string): Exercise | undefined {
  const own = listeningLessons
    .filter((lesson) => lesson.dialogueIds.includes(dialogueId))
    .flatMap((lesson) => lesson.exercises)
    .find((exercise) => exercise.sentenceId === partnerId);
  return own ??
    listeningLessons.flatMap((lesson) => lesson.exercises).find((exercise) => exercise.sentenceId === partnerId) ??
    supplementalListening.find((exercise) => exercise.sentenceId === partnerId);
}

export function validateSimulations(): void {
  for (const dialogueId of Object.keys(variations)) {
    if (!course.dialogues.some((dialogue) => dialogue.id === dialogueId)) {
      throw new Error(`對話模擬參照不存在的對話：${dialogueId}`);
    }
  }
  const ids = new Set<string>();
  const sentences = new Set(course.sentences.map((sentence) => sentence.id));
  for (const [dialogueId, scripts] of Object.entries(variations)) {
    for (const script of scripts) {
      if (script.length === 0) throw new Error(`對話模擬沒有句子：${dialogueId}`);
      for (const id of script) {
        if (!sentences.has(id)) throw new Error(`對話模擬 ${dialogueId} 參照不存在的句子：${id}`);
      }
    }
  }
  for (const scenario of course.scenarios) {
    const dialogueIds = course.lessons.filter((lesson) => lesson.scenarioId === scenario.id)
      .flatMap((lesson) => lesson.dialogueIds);
    if (!dialogueIds.some((id) => (variations[id]?.length ?? 0) > 0)) {
      throw new Error(`旅遊情境缺少對話模擬變化：${scenario.id}`);
    }
  }
  for (const dialogue of course.dialogues) {
    for (const script of simulationScripts(dialogue.id)) {
      for (const turn of script.turns) {
        if (ids.has(turn.id)) throw new Error(`對話模擬回合識別碼重複：${turn.id}`);
        ids.add(turn.id);
        if (!turn.prompt.trim()) throw new Error(`對話模擬回合缺少提示：${turn.id}`);
      }
    }
  }
}
