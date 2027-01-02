import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AudioManifest } from '../src/audio-manifest.ts';
import { audioCatalog, audioDir as outputDir, hasAudioFile, manifestPath, MIN_CLIP_BYTES, readManifest } from './audio-catalog.ts';
import { connectTts, SLOW_RATE } from './google-tts.ts';

const MAX_ATTEMPTS = 15;
const TEMP_SUFFIX = '.mp3.tmp';

/** An interrupted write must not leave a partial clip under its final name. */
function writeClip(file: string, audio: Uint8Array) {
  const path = join(outputDir, file);
  const temp = `${path}.tmp`;
  writeFileSync(temp, audio);
  renameSync(temp, path);
}

async function synthesizeAudible(tts: Awaited<ReturnType<typeof connectTts>>, job: { text: string; voice: string; rate: number }) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const audio = await tts.synthesize(job.text, job.voice, job.rate);
    if (audio.length >= MIN_CLIP_BYTES) return audio;
  }
  throw new Error(`多次產生的音檔都過短，請指定替代讀音：${job.text}`);
}

async function main() {
  const previous = readManifest();
  const manifest: AudioManifest = {};
  const jobs: { file: string; text: string; voice: string; rate: number }[] = [];

  for (const { id, entry, spoken: text } of audioCatalog()) {
    const { voice, normal, slow } = entry;
    manifest[id] = entry;
    jobs.push({ file: normal, text, voice, rate: 1 }, { file: slow, text, voice, rate: SLOW_RATE });
  }

  mkdirSync(outputDir, { recursive: true });
  const pending = jobs.filter((job) => !hasAudioFile(job.file));
  console.log(`需要產生 ${pending.length} 個音檔，共 ${pending.reduce((sum, job) => sum + job.text.length, 0)} 字元。`);

  if (pending.length > 0) {
    const tts = await connectTts();
    let next = 0;
    let done = 0;
    const worker = async () => {
      while (next < pending.length) {
        const job = pending[next++];
        try {
          writeClip(job.file, await synthesizeAudible(tts, job));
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
    if (file.endsWith(TEMP_SUFFIX) || (file.endsWith('.mp3') && !keep.has(file))) rmSync(join(outputDir, file));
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
