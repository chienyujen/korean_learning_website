import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUDIO_DIR, type AudioEntry, type AudioManifest } from '../src/audio-manifest.ts';
import { course } from '../src/content.ts';
import { hangulItems } from '../src/hangul-content.ts';
import { chirpVoice, SLOW_RATE } from './google-tts.ts';
import { pronunciationOverrides } from './pronunciation-overrides.ts';

export const audioDir = fileURLToPath(new URL(`../public/${AUDIO_DIR}`, import.meta.url));
export const manifestPath = fileURLToPath(new URL('../src/audio-manifest.json', import.meta.url));

const voices = { learner: chirpVoice('Sulafat'), partner: chirpVoice('Aoede') };

export interface AudioItem {
  id: string;
  entry: AudioEntry;
  /** Text sent to the synthesizer. */
  spoken: string;
}

function fileName(id: string, text: string, voice: string, speed: string, rate: number): string {
  // Keep file names ASCII so hosting and URL encoding cannot alter them.
  const safeId = id.replace(/[^A-Za-z0-9_-]/gu, (char) => `u${char.codePointAt(0)!.toString(16)}`);
  const hash = createHash('sha256').update(JSON.stringify([text, voice, rate])).digest('hex').slice(0, 8);
  return `${safeId}-${speed}-${hash}.mp3`;
}

export function readManifest(): AudioManifest {
  return existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
}

// Chirp sometimes returns a near-silent fragment for a lone syllable. At 32 kbps this is about half a second.
export const MIN_CLIP_BYTES = 2000;

export function hasAudioFile(file: string, dir = audioDir): boolean {
  const path = join(dir, file);
  return existsSync(path) && statSync(path).size >= MIN_CLIP_BYTES;
}

export function audioCatalog(): AudioItem[] {
  const sources = [
    ...course.sentences.map((sentence) => ({
      id: sentence.id,
      text: sentence.korean,
      voice: sentence.speaker === 'learner' ? voices.learner : voices.partner,
    })),
    ...hangulItems.map((item) => ({ id: item.id, text: item.speech, voice: voices.learner })),
  ];
  const ids = new Set<string>();
  const items = sources.map(({ id, text, voice }) => {
    if (ids.has(id)) throw new Error(`朗讀音檔項目識別碼重複：${id}`);
    ids.add(id);
    const spoken = pronunciationOverrides[id] ?? text;
    if (!spoken.trim()) throw new Error(`替代讀音不可空白：${id}`);
    return {
      id,
      spoken,
      entry: {
        text,
        voice,
        normal: fileName(id, spoken, voice, 'normal', 1),
        slow: fileName(id, spoken, voice, 'slow', SLOW_RATE),
      },
    };
  });
  for (const id of Object.keys(pronunciationOverrides)) {
    if (!ids.has(id)) throw new Error(`替代讀音參照不存在的項目：${id}`);
  }
  return items;
}

export function validateAudio(dir = audioDir): void {
  const manifest = readManifest();
  const errors: string[] = [];
  for (const { id, entry } of audioCatalog()) {
    const saved = manifest[id];
    if (!saved) {
      errors.push(`缺少朗讀音檔：${id}`);
      continue;
    }
    if (saved.text !== entry.text || saved.voice !== entry.voice) {
      errors.push(`朗讀音檔與目前內容不符：${id}`);
      continue;
    }
    for (const speed of ['normal', 'slow'] as const) {
      if (!saved[speed]) errors.push(`缺少朗讀音檔：${id}（${speed}）`);
      else if (saved[speed] !== entry[speed]) errors.push(`朗讀音檔與目前內容不符：${id}（${speed}）`);
      else if (!hasAudioFile(saved[speed], dir)) errors.push(`找不到朗讀音檔或檔案過短：${saved[speed]}`);
    }
  }
  if (errors.length > 0) throw new Error(`${errors.join('\n')}\n請執行 npm run generate-audio 更新朗讀音檔。`);
}
