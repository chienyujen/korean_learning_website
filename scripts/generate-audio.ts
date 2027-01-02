import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUDIO_DIR, type AudioManifest } from '../src/audio-manifest.ts';
import { course } from '../src/content.ts';
import { chirpVoice, connectTts, SLOW_RATE } from './google-tts.ts';

const voices = { learner: chirpVoice('Sulafat'), partner: chirpVoice('Aoede') };
const outputDir = fileURLToPath(new URL(`../public/${AUDIO_DIR}`, import.meta.url));
const manifestPath = fileURLToPath(new URL('../src/audio-manifest.json', import.meta.url));

function fileName(id: string, text: string, voice: string, speed: string, rate: number): string {
  const hash = createHash('sha256').update(JSON.stringify([text, voice, rate])).digest('hex').slice(0, 8);
  return `${id}-${speed}-${hash}.mp3`;
}

async function main() {
  const previous: AudioManifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
  const manifest: AudioManifest = {};
  const jobs: { file: string; text: string; voice: string; rate: number }[] = [];

  for (const sentence of course.sentences) {
    const text = sentence.korean;
    const voice = sentence.speaker === 'learner' ? voices.learner : voices.partner;
    const normal = fileName(sentence.id, text, voice, 'normal', 1);
    const slow = fileName(sentence.id, text, voice, 'slow', SLOW_RATE);
    manifest[sentence.id] = { text, voice, normal, slow };
    jobs.push({ file: normal, text, voice, rate: 1 }, { file: slow, text, voice, rate: SLOW_RATE });
  }

  mkdirSync(outputDir, { recursive: true });
  const pending = jobs.filter((job) => !existsSync(join(outputDir, job.file)));
  console.log(`需要產生 ${pending.length} 個音檔，共 ${pending.reduce((sum, job) => sum + job.text.length, 0)} 字元。`);

  if (pending.length > 0) {
    const tts = await connectTts();
    let next = 0;
    let done = 0;
    const worker = async () => {
      while (next < pending.length) {
        const job = pending[next++];
        try {
          writeFileSync(join(outputDir, job.file), await tts.synthesize(job.text, job.voice, job.rate));
        } catch (error) {
          next = pending.length;
          throw error;
        }
        if (++done % 50 === 0) console.log(`已產生 ${done} / ${pending.length}`);
      }
    };
    const results = await Promise.allSettled(Array.from({ length: 4 }, worker));
    const failure = results.find((result) => result.status === 'rejected');
    if (failure) throw failure.reason;
  }

  const keep = new Set(jobs.map((job) => job.file));
  for (const file of readdirSync(outputDir)) {
    if (file.endsWith('.mp3') && !keep.has(file)) rmSync(join(outputDir, file));
  }
  if (JSON.stringify(previous) !== JSON.stringify(manifest)) {
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  }
  console.log(`音檔已就緒：${Object.keys(manifest).length} 個項目。`);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
