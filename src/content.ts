export interface Word {
  korean: string;
  romanization: string;
  meaning: string;
}

export interface Sentence {
  id: string;
  korean: string;
  romanization: string;
  chinese: string;
  speaker: 'learner' | 'partner';
  core: boolean;
  words: Word[];
  feedback: string;
}

export interface Dialogue {
  id: string;
  title: string;
  context: string;
  sentenceIds: string[];
}

export interface Exercise {
  id: string;
  sentenceId: string;
  type: 'choice' | 'ordering' | 'speaking' | 'listening';
  goal: string;
  prompt: string;
  optionIds?: string[];
  listeningKind?: 'meaning' | 'response';
  correctOptionId?: string;
  relatedSentenceId?: string;
}

export interface Lesson {
  id: string;
  scenarioId: string;
  title: string;
  description: string;
  dialogueIds: string[];
  exercises: Exercise[];
}

export interface Scenario {
  id: string;
  title: string;
  description: string;
}

export interface Course {
  scenarios: Scenario[];
  lessons: Lesson[];
  dialogues: Dialogue[];
  sentences: Sentence[];
}

function sentence(
  id: string,
  speaker: Sentence['speaker'],
  korean: string,
  romanization: string,
  chinese: string,
  words: [string, string, string][],
  feedback: string,
): Sentence {
  return {
    id,
    speaker,
    korean,
    romanization,
    chinese,
    core: speaker === 'learner',
    words: words.map(([ko, ro, meaning]) => ({ korean: ko, romanization: ro, meaning })),
    feedback,
  };
}

const sentences: Sentence[] = [
  sentence('hello', 'learner', '안녕하세요.', 'annyeonghaseyo.', '您好。',
    [['안녕하세요', 'annyeonghaseyo', '您好']],
    '「안녕하세요」是一天中任何時段都能使用的禮貌問候語，適合用來向陌生人打招呼。'),
  sentence('partner-hello', 'partner', '안녕하세요. 만나서 반가워요.', 'annyeonghaseyo. mannaseo bangawoyo.', '您好。很高興見到您。',
    [['안녕하세요.', 'annyeonghaseyo.', '您好'], ['만나서', 'mannaseo', '見到'], ['반가워요', 'bangawoyo', '很高興']],
    '「만나서 반가워요」用於初次見面，表示很高興認識對方。'),
  sentence('say-again', 'learner', '다시 한번 말해 주세요.', 'dasi hanbeon malhae juseyo.', '請再說一次。',
    [['다시', 'dasi', '再'], ['한번', 'hanbeon', '一次'], ['말해', 'malhae', '說'], ['주세요', 'juseyo', '請為我做']],
    '「다시 한번」表示「再一次」，適合在沒聽清楚時使用。「주세요」放在句尾，讓請求更有禮貌。'),
  sentence('partner-nice-to-meet-you', 'partner', '만나서 반가워요.', 'mannaseo bangawoyo.', '很高興見到您。',
    [['만나서', 'mannaseo', '見到'], ['반가워요', 'bangawoyo', '很高興']],
    '「만나서 반가워요」用於初次見面，表示很高興認識對方。'),
  sentence('say-slowly', 'learner', '천천히 말해 주세요.', 'cheoncheonhi malhae juseyo.', '請說慢一點。',
    [['천천히', 'cheoncheonhi', '慢慢地'], ['말해', 'malhae', '說'], ['주세요', 'juseyo', '請為我做']],
    '「천천히」表示「慢慢地」，適合在對方說得太快時使用。把速度放在「말해 주세요」前面。'),
  sentence('partner-okay', 'partner', '네, 천천히 말할게요.', 'ne, cheoncheonhi malhalgeyo.', '好的，我會慢慢說。',
    [['네,', 'ne,', '好的'], ['천천히', 'cheoncheonhi', '慢慢地'], ['말할게요', 'malhalgeyo', '我會說']],
    '「말할게요」表示對方接下來會說話，這裡是答應慢慢說。'),
  sentence('partner-offer-repeat', 'partner', '다시 말씀드릴까요?', 'dasi malsseumdeurilkkayo?', '需要我再說一次嗎？',
    [['다시', 'dasi', '再一次'], ['말씀드릴까요?', 'malsseumdeurilkkayo?', '要我告訴您嗎？']],
    '「다시」表示再一次，「말씀드릴까요?」是對方禮貌地詢問是否要為您說一遍。'),
  sentence('partner-too-fast', 'partner', '제가 너무 빨리 말하나요?', 'jega neomu ppalli malhanayo?', '我說得太快了嗎？',
    [['제가', 'jega', '我'], ['너무', 'neomu', '太'], ['빨리', 'ppalli', '快'], ['말하나요?', 'malhanayo?', '說話嗎？']],
    '「빨리」表示很快，對方是在詢問自己是否說得太快。'),
  sentence('partner-heard-me', 'partner', '제 말을 잘 들으셨어요?', 'je mareul jal deureusyeosseoyo?', '您有聽清楚我說的話嗎？',
    [['제', 'je', '我的'], ['말을', 'mareul', '話'], ['잘', 'jal', '清楚地'], ['들으셨어요?', 'deureusyeosseoyo?', '聽見了嗎？']],
    '「들으셨어요?」是禮貌地詢問您有沒有聽見。'),
  sentence('partner-speaking-fast', 'partner', '제가 말이 빠른가요?', 'jega mari ppareungayo?', '我的語速快嗎？',
    [['제가', 'jega', '我'], ['말이', 'mari', '說話'], ['빠른가요?', 'ppareungayo?', '快嗎？']],
    '「빠른가요?」是在詢問速度是否很快。'),
  sentence('partner-understood', 'partner', '네, 알겠어요.', 'ne, algesseoyo.', '好的，我知道了。',
    [['네,', 'ne,', '好的'], ['알겠어요.', 'algesseoyo.', '知道了']],
    '「알겠어요」表示對方明白了您的意思。'),
];

const coreIds = ['hello', 'say-again', 'say-slowly'];

const speakingPrompts: Record<string, string> = {
  hello: '在首爾的飯店大廳，您第一次見到工作人員。請用韓語禮貌地向對方打招呼。',
  'say-again': '您沒聽清楚工作人員的回答。請用韓語禮貌地請對方再說一次。',
  'say-slowly': '工作人員說得太快，您跟不上。請用韓語禮貌地請對方說慢一點。',
};

export const course: Course = {
  scenarios: [
    {
      id: 'basic-greetings',
      title: '基本問候與求助',
      description: '禮貌地打招呼，聽不懂時也能繼續對話。',
    },
  ],
  sentences,
  dialogues: [
    {
      id: 'greetings-dialogue-1',
      title: '初次見面',
      context: '在首爾認識一位當地人。沒聽清楚時，可以請對方再重複或放慢速度。',
      sentenceIds: ['hello', 'partner-hello', 'say-again', 'partner-nice-to-meet-you', 'say-slowly', 'partner-okay'],
    },
  ],
  lessons: [
    {
      id: 'first-greetings',
      scenarioId: 'basic-greetings',
      title: '基本問候與溝通求助',
      description: '學會打招呼，並在聽不懂時請對方再說一次或說慢一點。',
      dialogueIds: ['greetings-dialogue-1'],
      exercises: [
        {
          id: 'first-greetings-hello-choice',
          sentenceId: 'hello',
          type: 'choice',
          goal: '選出正確的問候語',
          prompt: '第一次見到當地人，您想說「您好」，應該選哪一句？',
          optionIds: ['say-slowly', 'hello', 'say-again'],
        },
        {
          id: 'first-greetings-say-again-choice',
          sentenceId: 'say-again',
          type: 'choice',
          goal: '請對方重複剛才的話',
          prompt: '您沒聽清楚對方說的話，想說「請再說一次」，應該選哪一句？',
          optionIds: ['say-again', 'say-slowly', 'hello'],
        },
        {
          id: 'first-greetings-say-slowly-choice',
          sentenceId: 'say-slowly',
          type: 'choice',
          goal: '請對方放慢說話速度',
          prompt: '對方說得太快，您想說「請說慢一點」，應該選哪一句？',
          optionIds: ['hello', 'say-again', 'say-slowly'],
        },
        ...coreIds
          .filter((id) => (sentences.find((item) => item.id === id)?.words.length ?? 0) > 1)
          .map((id): Exercise => {
            const item = sentences.find((entry) => entry.id === id)!;
            return {
              id: `first-greetings-${id}-ordering`,
              sentenceId: id,
              type: 'ordering',
              goal: `排列「${item.chinese.replace('。', '')}」`,
              prompt: `點選詞語，組成「${item.chinese.replace('。', '')}」。`,
            };
          }),
        ...coreIds.map((id): Exercise => {
          const item = sentences.find((entry) => entry.id === id)!;
          return {
            id: `first-greetings-${id}-speaking`,
            sentenceId: id,
            type: 'speaking',
            goal: `說出「${item.chinese.replace('。', '')}」`,
            prompt: speakingPrompts[id],
          };
        }),
      ],
    },
  ],
};

export const listeningLessons: Lesson[] = [
  {
    id: 'first-greetings-listening',
    scenarioId: 'basic-greetings',
    title: '聽力練習',
    description: '聆聽當地人的回應，判斷意思或選擇合適的回答。',
    dialogueIds: ['greetings-dialogue-1'],
    exercises: [
      {
        id: 'first-greetings-partner-hello-listening',
        sentenceId: 'partner-hello',
        relatedSentenceId: 'hello',
        type: 'listening',
        listeningKind: 'meaning',
        goal: '聽懂對方的意思',
        prompt: '聆聽當地人的回應，選出這句話的意思。',
        optionIds: ['partner-okay', 'partner-hello', 'partner-nice-to-meet-you'],
        correctOptionId: 'partner-hello',
      },
      {
        id: 'first-greetings-partner-nice-to-meet-you-listening',
        sentenceId: 'partner-nice-to-meet-you',
        relatedSentenceId: 'say-again',
        type: 'listening',
        listeningKind: 'meaning',
        goal: '聽懂對方的意思',
        prompt: '聆聽當地人的回應，選出這句話的意思。',
        optionIds: ['partner-nice-to-meet-you', 'partner-hello', 'partner-okay'],
        correctOptionId: 'partner-nice-to-meet-you',
      },
      {
        id: 'first-greetings-partner-okay-listening',
        sentenceId: 'partner-okay',
        relatedSentenceId: 'say-slowly',
        type: 'listening',
        listeningKind: 'meaning',
        goal: '聽懂對方的意思',
        prompt: '聆聽當地人的回應，選出這句話的意思。',
        optionIds: ['partner-nice-to-meet-you', 'partner-okay', 'partner-hello'],
        correctOptionId: 'partner-okay',
      },
      {
        id: 'first-greetings-partner-offer-repeat-listening',
        sentenceId: 'partner-offer-repeat',
        relatedSentenceId: 'say-again',
        type: 'listening',
        listeningKind: 'response',
        goal: '聽懂後選擇合適的回應',
        prompt: '聆聽當地人的提問，選出接受對方提議的合適回應。',
        optionIds: ['say-slowly', 'hello', 'say-again'],
        correctOptionId: 'say-again',
      },
    ],
  },
];

export function getSentence(id: string): Sentence {
  const found = course.sentences.find((item) => item.id === id);
  if (!found) throw new Error(`找不到句子：${id}`);
  return found;
}
