export interface HangulOption {
  label: string;
  explanation: string;
  korean: boolean;
}

export interface HangulItem {
  id: string;
  korean: string;
  speech: string;
  romanization: string;
  meaning: string;
  explanation: string;
  goal: string;
  prompt: string;
  question?: string;
  answer: string;
  options: HangulOption[];
  hint: string;
}

export interface HangulLesson {
  id: string;
  title: string;
  description: string;
  itemIds: string[];
}

interface Letter {
  id: string;
  letter: string;
  speech: string;
  romanization: string;
  explanation: string;
}

function rotate<T>(items: T[], offset: number): T[] {
  const index = offset % items.length;
  return [...items.slice(index), ...items.slice(0, index)];
}

export function vowelAssessmentOptions(id: string): string[] {
  const index = vowelLetters.findIndex((vowel) => vowel.id === id);
  const vowel = vowelLetters[index];
  const distractors = [1, 4].map((step) => vowelLetters[(index + step) % vowelLetters.length].romanization);
  return rotate([vowel.romanization, ...distractors], index % 3);
}

const vowelData: [string, string, string, string][] = [
  ['ㅏ', '아', 'a', '嘴巴自然張開，近似「啊」。'],
  ['ㅑ', '야', 'ya', 'ㅏ 多加一短橫，先發 i 再滑向 a，近似「呀」。'],
  ['ㅓ', '어', 'eo', '短橫在長豎線左側。嘴巴張開，雙唇放鬆，不要收圓。'],
  ['ㅕ', '여', 'yeo', '先發 i 再滑向 ㅓ，左側有兩短橫。'],
  ['ㅗ', '오', 'o', '短豎線在長橫線上方。雙唇收圓並向前突出，近似「喔」。'],
  ['ㅛ', '요', 'yo', '先發 i 再滑向 ㅗ，橫線上方有兩短豎線。'],
  ['ㅜ', '우', 'u', '短豎線在長橫線下方。雙唇收圓，近似「烏」。'],
  ['ㅠ', '유', 'yu', '先發 i 再滑向 ㅜ，橫線下方有兩短豎線。'],
  ['ㅡ', '으', 'eu', '只有一橫。雙唇向兩側平展，舌頭往後縮。'],
  ['ㅣ', '이', 'i', '只有一豎。雙唇向兩側展開，近似「衣」。'],
  ['ㅐ', '애', 'ae', '由 ㅏ 和 ㅣ 組成。現代韓語中常與 ㅔ 讀音相同，需記住字形。'],
  ['ㅒ', '얘', 'yae', '由 ㅑ 和 ㅣ 組成。先發 i 再滑向 ㅐ。'],
  ['ㅔ', '에', 'e', '由 ㅓ 和 ㅣ 組成。現代韓語中常與 ㅐ 讀音相同，需記住字形。'],
  ['ㅖ', '예', 'ye', '由 ㅕ 和 ㅣ 組成，近似「耶」。'],
  ['ㅘ', '와', 'wa', '由 ㅗ 和 ㅏ 組成，快速連讀成 wa。'],
  ['ㅙ', '왜', 'wae', '由 ㅗ 和 ㅐ 組成，右側是 ㅐ。'],
  ['ㅚ', '외', 'oe', '由 ㅗ 和 ㅣ 組成，現代韓語常讀作類似 we 的音。'],
  ['ㅝ', '워', 'wo', '由 ㅜ 和 ㅓ 組成，右側是 ㅓ。'],
  ['ㅞ', '웨', 'we', '由 ㅜ 和 ㅔ 組成，右側是 ㅔ。'],
  ['ㅟ', '위', 'wi', '由 ㅜ 和 ㅣ 組成，快速連讀成 wi。'],
  ['ㅢ', '의', 'ui', '由 ㅡ 和 ㅣ 組成，從 ㅡ 快速滑向 ㅣ。'],
];

export const vowelLetters: Letter[] = vowelData.map(([letter, speech, romanization, explanation]) => ({
  id: `hangul-vowel-${romanization}`,
  letter,
  speech,
  romanization,
  explanation,
}));

function letterItems(letters: Letter[], category: string): HangulItem[] {
  return letters.map((letter, index) => {
    const others = [1, 2].map((step) => letters[(index + step) % letters.length]);
    const choices = rotate([letter, ...others], index % 3);
    const recognition = index % 2 === 1;
    return {
      id: letter.id,
      korean: letter.letter,
      speech: letter.speech,
      romanization: letter.romanization,
      meaning: category,
      explanation: letter.explanation,
      goal: recognition ? `辨認${category}` : `拼讀${category}`,
      prompt: recognition
        ? `哪個${category}的羅馬拼音是「${letter.romanization}」？`
        : '這個字母怎麼讀？',
      question: recognition ? undefined : letter.letter,
      answer: recognition ? letter.letter : letter.romanization,
      options: choices.map((choice) => ({
        label: recognition ? choice.letter : choice.romanization,
        explanation: `「${choice.letter}」讀作「${choice.romanization}」。`,
        korean: recognition,
      })),
      hint: `「${letter.letter}」讀作「${letter.romanization}」。${letter.explanation}`,
    };
  });
}

function consonantItems(data: [string, string, string, string][], category: string): HangulItem[] {
  return data.map(([letter, speech, romanization, explanation], index) => {
    const others = [1, 2].map((step) => data[(index + step) % data.length]);
    const choices = rotate([data[index], ...others], index % 3);
    const recognition = index % 2 === 1;
    return {
      id: `hangul-consonant-${letter}`,
      korean: letter,
      speech,
      romanization: `${speech} · ${romanization}`,
      meaning: `${category}，搭配母音 ㅏ 拼讀`,
      explanation,
      goal: recognition ? `辨認${category}` : `拼讀${category}`,
      prompt: recognition
        ? `哪個音節使用了子音「${letter}」，並搭配母音「ㅏ」？`
        : '這個音節怎麼讀？',
      question: recognition ? undefined : speech,
      answer: recognition ? speech : romanization,
      options: choices.map((choice) => ({
        label: recognition ? choice[1] : choice[2],
        explanation: `「${choice[1]}」由「${choice[0]}」和「ㅏ」組成，讀作「${choice[2]}」。`,
        korean: recognition,
      })),
      hint: `「${speech}」讀作「${romanization}」。${explanation}`,
    };
  });
}

const basicConsonants = consonantItems([
  ['ㄱ', '가', 'ga', 'ㄱ 是不送氣的子音，位於字首時介於 g 和 k 之間，在兩個母音之間常讀作 g。'],
  ['ㄴ', '나', 'na', 'ㄴ 是鼻音，舌尖抵住上齒後方，讀作 n。'],
  ['ㄷ', '다', 'da', 'ㄷ 是不送氣的子音，舌尖抵住上齒後方，位於字首時介於 d 和 t 之間。'],
  ['ㄹ', '라', 'ra', 'ㄹ 放在音節開頭時，舌尖輕彈一下，讀作 r。'],
  ['ㅁ', '마', 'ma', 'ㅁ 是鼻音，雙唇閉合，讀作 m。'],
  ['ㅂ', '바', 'ba', 'ㅂ 是不送氣的子音，雙唇閉合後打開，位於字首時介於 b 和 p 之間。'],
  ['ㅅ', '사', 'sa', 'ㅅ 讓氣流從牙齒間通過，讀作 s。'],
  ['ㅇ', '아', 'a', 'ㅇ 放在音節開頭時不發音，只表示這個音節以母音開始。'],
  ['ㅈ', '자', 'ja', 'ㅈ 是不送氣的子音，讀作 j，發音時不要送出大量氣流。'],
  ['ㅎ', '하', 'ha', 'ㅎ 從喉嚨送出輕柔的氣流，讀作 h。'],
], '基本子音');

const aspiratedConsonants = consonantItems([
  ['ㅋ', '카', 'ka', 'ㅋ 對應 ㄱ，發音時要從嘴裡送出較強的氣流。'],
  ['ㅌ', '타', 'ta', 'ㅌ 對應 ㄷ，舌尖位置相同，但要送出較強的氣流。'],
  ['ㅍ', '파', 'pa', 'ㅍ 對應 ㅂ，雙唇打開時要送出較強的氣流。'],
  ['ㅊ', '차', 'cha', 'ㅊ 對應 ㅈ，發音時要送出較強的氣流，讀作 ch。'],
], '送氣音');

const tenseConsonants = consonantItems([
  ['ㄲ', '까', 'kka', 'ㄲ 由兩個 ㄱ 組成。喉嚨收緊，發音短促，幾乎不送氣。'],
  ['ㄸ', '따', 'tta', 'ㄸ 由兩個 ㄷ 組成。喉嚨收緊，舌尖抵住上齒後方後短促發音。'],
  ['ㅃ', '빠', 'ppa', 'ㅃ 由兩個 ㅂ 組成。喉嚨收緊，雙唇閉合後短促打開，幾乎不送氣。'],
  ['ㅆ', '싸', 'ssa', 'ㅆ 由兩個 ㅅ 組成。比 ㅅ 更用力、更緊，讀作 ss。'],
  ['ㅉ', '짜', 'jja', 'ㅉ 由兩個 ㅈ 組成。喉嚨收緊，比 ㅈ 更用力，幾乎不送氣。'],
], '緊音');

const syllableData: [string, string, string, string, string, string][] = [
  ['go', '고', 'ㄱ', 'ㅗ', 'go', '橫向母音 ㅗ 放在子音下方。'],
  ['ne', '네', 'ㄴ', 'ㅔ', 'ne', '直向母音 ㅔ 放在子音右側。「네」的意思是「是」。'],
  ['si', '시', 'ㅅ', 'ㅣ', 'si', 'ㅅ 遇到 ㅣ 時讀作近似 sh 的音，羅馬拼音仍寫作 si。'],
  ['mu', '무', 'ㅁ', 'ㅜ', 'mu', '橫向母音 ㅜ 放在子音下方。'],
  ['ju', '주', 'ㅈ', 'ㅜ', 'ju', '「주세요」的第一個音節是 주，由 ㅈ 和 ㅜ 組成。'],
  ['hae', '해', 'ㅎ', 'ㅐ', 'hae', '複合母音 ㅐ 放在子音 ㅎ 的右側。'],
];

const syllableItems: HangulItem[] = syllableData.map(([id, syllable, initial, vowel, romanization, note], index) => {
  const others = [1, 2].map((step) => syllableData[(index + step) % syllableData.length]);
  const choices = rotate([syllableData[index], ...others], index % 3);
  const compose = index % 2 === 0;
  const explanation = `「${syllable}」由子音「${initial}」和母音「${vowel}」組成，讀作「${romanization}」。${note}`;
  return {
    id: `hangul-syllable-${id}`,
    korean: syllable,
    speech: syllable,
    romanization,
    meaning: `${initial} + ${vowel} = ${syllable}`,
    explanation,
    goal: compose ? '組合子音與母音' : '拼讀音節',
    prompt: compose ? `「${initial}」和「${vowel}」會組成哪個音節？` : '把這個音節拆開來看，它怎麼讀？',
    question: compose ? undefined : syllable,
    answer: compose ? syllable : romanization,
    options: choices.map((choice) => ({
      label: compose ? choice[1] : choice[4],
      explanation: `「${choice[1]}」由「${choice[2]}」和「${choice[3]}」組成，讀作「${choice[4]}」。`,
      korean: compose,
    })),
    hint: explanation,
  };
});

const finalData: [string, string, string, string, string][] = [
  ['an', '안', 'ㄴ', 'an', '「안」由 ㅇ、ㅏ 和底部的收音 ㄴ 組成，結尾讀 n。「안녕하세요」的第一個音節就是 안。'],
  ['mal', '말', 'ㄹ', 'mal', '收音 ㄹ 讓舌尖抵住上齒後方，讀 l。「말」的意思是「話」。'],
  ['bang', '방', 'ㅇ', 'bang', 'ㅇ 放在音節底部時讀 ng，和放在開頭時不發音不同。「방」的意思是「房間」。'],
  ['gam', '감', 'ㅁ', 'gam', '收音 ㅁ 要閉合雙唇，讀 m。「감」的意思是「柿子」。'],
  ['guk', '국', 'ㄱ', 'guk', '收音 ㄱ 用舌根抵住軟顎後停止，不要再送出氣流。「국」的意思是「湯」。'],
  ['bap', '밥', 'ㅂ', 'bap', '收音 ㅂ 要閉合雙唇並停止，不要再打開送氣。「밥」的意思是「飯」。'],
  ['ot', '옷', 'ㅅ', 'ot', '收音 ㅅ 在字尾讀作 t，舌尖抵住上齒後方後停止。「옷」的意思是「衣服」。'],
];

const finalItems: HangulItem[] = finalData.map(([id, syllable, final, romanization, explanation], index) => {
  const others = [1, 2].map((step) => finalData[(index + step) % finalData.length]);
  const choices = rotate([finalData[index], ...others], index % 3);
  const recognition = index % 2 === 1;
  return {
    id: `hangul-final-${id}`,
    korean: syllable,
    speech: syllable,
    romanization,
    meaning: `收音 ${final}`,
    explanation,
    goal: recognition ? '辨認收音' : '拼讀有收音的音節',
    prompt: recognition ? '這個音節底部的收音是哪一個？' : '這個有收音的音節怎麼讀？',
    question: syllable,
    answer: recognition ? final : romanization,
    options: choices.map((choice) => ({
      label: recognition ? choice[2] : choice[3],
      explanation: `「${choice[1]}」的收音是「${choice[2]}」，讀作「${choice[3]}」。`,
      korean: recognition,
    })),
    hint: explanation,
  };
});

const liaisonData = [
  {
    id: 'water',
    korean: '물을 주세요.',
    spoken: '무를 주세요.',
    romanization: 'mureul juseyo.',
    meaning: '請給我水。',
    explanation: '「물」底部的收音 ㄹ 會移到下一個音節「을」，因為「을」以不發音的 ㅇ 開頭，所以讀作 [무를 주세요]。書寫時仍保留原本的寫法。',
    wrong: [
      ['무 을 주세요.', '收音 ㄹ 會移到下一個音節，不會消失。'],
      ['무늘 주세요.', '「물」的收音是 ㄹ，移到下一個音節後應讀作 를。'],
    ],
  },
  {
    id: 'korean',
    korean: '한국어를 배워요.',
    spoken: '한구거를 배워요.',
    romanization: 'hangugeoreul baewoyo.',
    meaning: '我在學韓語。',
    explanation: '「국」的收音 ㄱ 移到下一個音節「어」，「한국어」讀作 [한구거]。「한」後面的「국」以 ㄱ 開頭，所以「한」的收音 ㄴ 不移動。',
    wrong: [
      ['하구거를 배워요.', '「한」後面接著子音 ㄱ，收音 ㄴ 不會消失。'],
      ['한구너을 배워요.', '「국」的收音是 ㄱ，移到「어」後應讀作 거。'],
    ],
  },
  {
    id: 'meal',
    korean: '밥을 주세요.',
    spoken: '바블 주세요.',
    romanization: 'babeul juseyo.',
    meaning: '請給我飯。',
    explanation: '「밥」的收音 ㅂ 移到下一個音節「을」，所以讀作 [바블 주세요]。',
    wrong: [
      ['바믈 주세요.', '「밥」的收音是 ㅂ，移到下一個音節後應讀作 블。'],
      ['바 을 주세요.', '收音 ㅂ 會移到下一個音節，不會消失。'],
    ],
  },
  {
    id: 'here',
    korean: '여기 있어요.',
    spoken: '여기 이써요.',
    romanization: 'yeogi isseoyo.',
    meaning: '在這裡。',
    explanation: '「있」的收音 ㅆ 移到下一個音節「어」，所以「있어요」讀作 [이써요]。',
    wrong: [
      ['여기 이서요.', '「있」的收音是緊音 ㅆ，移到下一個音節後應讀作 써。'],
      ['여기 이터요.', '「있」後面遇到以母音開頭的詞尾時，保留原本的 ㅆ 音並連讀。'],
    ],
  },
];

const liaisonItems: HangulItem[] = liaisonData.map((entry, index) => {
  const options: HangulOption[] = rotate([
    { label: entry.spoken, explanation: entry.explanation, korean: true },
    ...entry.wrong.map(([label, explanation]) => ({ label, explanation, korean: true })),
  ], index % 3);
  return {
    id: `hangul-liaison-${entry.id}`,
    korean: entry.korean,
    speech: entry.korean,
    romanization: entry.romanization,
    meaning: entry.meaning,
    explanation: entry.explanation,
    goal: '拼讀常見連音',
    prompt: '這句話實際讀起來是哪一個？',
    question: entry.korean,
    answer: entry.spoken,
    options,
    hint: entry.explanation,
  };
});

export const vowelItems = letterItems(vowelLetters, '母音');
export const hangulItems: HangulItem[] = [
  ...vowelItems, ...basicConsonants, ...aspiratedConsonants, ...tenseConsonants, ...syllableItems, ...finalItems,
  ...liaisonItems,
];

export const hangulLessons: HangulLesson[] = [
  {
    id: 'vowels',
    title: '21 個母音',
    description: '辨認並拼讀 10 個基本母音與 11 個複合母音。',
    itemIds: vowelItems.map((item) => item.id),
  },
  {
    id: 'basic-consonants',
    title: '基本子音',
    description: '學習 10 個基本子音，並與母音 ㅏ 一起拼讀。',
    itemIds: basicConsonants.map((item) => item.id),
  },
  {
    id: 'aspirated-consonants',
    title: '送氣音',
    description: '練習 ㅋ、ㅌ、ㅍ、ㅊ，感受較強的送氣。',
    itemIds: aspiratedConsonants.map((item) => item.id),
  },
  {
    id: 'tense-consonants',
    title: '緊音',
    description: '練習 ㄲ、ㄸ、ㅃ、ㅆ、ㅉ，收緊喉嚨並短促發音。',
    itemIds: tenseConsonants.map((item) => item.id),
  },
  {
    id: 'syllables',
    title: '音節組合',
    description: '把子音和母音組合成韓文音節，再練習拼讀。',
    itemIds: syllableItems.map((item) => item.id),
  },
  {
    id: 'final-consonants',
    title: '收音',
    description: '辨認寫在音節底部的子音，練習常見的結尾發音。',
    itemIds: finalItems.map((item) => item.id),
  },
  {
    id: 'liaison',
    title: '常見連音',
    description: '練習旅遊句子中，收音連到下一個母音的讀法。',
    itemIds: liaisonItems.map((item) => item.id),
  },
];

export function validateHangulContent(): void {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const item of hangulItems) {
    if (!item.id || ids.has(item.id)) errors.push(`韓文項目識別碼缺少或重複：${item.id}`);
    ids.add(item.id);
    for (const field of ['korean', 'speech', 'romanization', 'meaning', 'explanation', 'goal', 'prompt', 'answer', 'hint'] as const) {
      if (!item[field].trim()) errors.push(`缺少韓文課程內容：${item.id}.${field}`);
    }
    const labels = item.options.map((option) => option.label);
    if (labels.length < 2 || new Set(labels).size !== labels.length || !labels.includes(item.answer)) {
      errors.push(`韓文項目選項無效：${item.id}`);
    }
    for (const option of item.options) {
      if (!option.label.trim() || !option.explanation.trim()) errors.push(`缺少韓文選項內容：${item.id}`);
    }
  }
  const lessonIds = new Set<string>(['priority', 'quick-vowels', 'review']);
  for (const lesson of hangulLessons) {
    if (!lesson.id || lessonIds.has(lesson.id)) errors.push(`韓文課程識別碼缺少或重複：${lesson.id}`);
    lessonIds.add(lesson.id);
    if (!lesson.title.trim() || !lesson.description.trim() || lesson.itemIds.length === 0) {
      errors.push(`韓文課程內容不完整：${lesson.id}`);
    }
    for (const id of lesson.itemIds) {
      if (!ids.has(id)) errors.push(`${lesson.id} 參照不存在的韓文項目：${id}`);
    }
  }
  if (vowelLetters.length !== 21 || new Set(vowelLetters.map((vowel) => vowel.letter)).size !== 21) {
    errors.push('韓文課程必須涵蓋 21 個母音');
  }
  if (errors.length > 0) throw new Error(errors.join('\n'));
}

export function getHangulItem(id: string): HangulItem {
  const item = hangulItems.find((entry) => entry.id === id);
  if (!item) throw new Error(`找不到韓文項目：${id}`);
  return item;
}
