import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { course, getSentence } from '../src/content.ts';
import { chirpVoice, connectTts, SLOW_RATE } from './google-tts.ts';

const candidates = ['Aoede', 'Kore', 'Leda', 'Sulafat'];
const speeds = [
  { id: 'normal', label: '正常', rate: 1 },
  { id: 'slow', label: '慢速', rate: SLOW_RATE },
];

const outputDir = fileURLToPath(new URL('../voice-samples/', import.meta.url));
const dialogue = course.dialogues.find((item) => item.id === 'cafe-order-dialogue')!;
const lines = dialogue.sentenceIds.map((id) => getSentence(id));
const text = lines.map((line) => line.korean).join('\n');

const escape = (value: string) => value.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
// The hash keeps a cached sample from being reused after the text or rate changes.
function fileName(name: string, speed: { id: string; rate: number }): string {
  const hash = createHash('sha256').update(`${speed.rate}\n${text}`).digest('hex').slice(0, 8);
  return `${name}-${speed.id}-${hash}.mp3`;
}

function femaleVoicesSection(): string {
  const cards = candidates.map((name) => `
    <section><h3>${name}</h3>
      ${speeds.map((speed) => `<label>${speed.label}<audio controls preload="none" src="${fileName(name, speed)}"></audio></label>`).join('')}
    </section>`).join('');
  return `<h2>女聲</h2><div class="grid">${cards}</div>`;
}

function page(): string {
  return `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>韓語聲音試聽</title>
<style>
body{font-family:system-ui,sans-serif;background:#FAF8F0;color:#333B3B;max-width:900px;margin:auto;padding:20px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px}
section{border:3px solid #333B3B;border-radius:16px;padding:12px 16px;background:#fff;box-shadow:0 4px 0 #333B3B}
h3{margin:0 0 8px}label{display:flex;align-items:center;gap:12px;margin:8px 0}audio{flex:1;min-width:0}
li{margin:6px 0}small{display:block}
</style></head><body>
<h1>韓語聲音試聽</h1>
<p>每個聲音都朗讀同一段對話「${escape(dialogue.title)}」。</p>
<ol>${lines.map((line) => `<li><span lang="ko">${escape(line.korean)}</span><small>${escape(line.chinese)}</small></li>`).join('')}</ol>
${femaleVoicesSection()}
<script>
document.addEventListener('play', (event) => {
  for (const audio of document.querySelectorAll('audio')) if (audio !== event.target) audio.pause();
}, true);
</script>
</body></html>
`;
}

async function main() {
  const tts = await connectTts();
  const voices = await tts.listVoices();
  for (const name of candidates) {
    if (!voices.some((voice) => voice.name === chirpVoice(name) && voice.ssmlGender === 'FEMALE')) {
      throw new Error(`找不到可用的聲音：${chirpVoice(name)}`);
    }
  }
  mkdirSync(outputDir, { recursive: true });
  for (const name of candidates) {
    for (const speed of speeds) {
      const file = join(outputDir, fileName(name, speed));
      if (existsSync(file)) continue;
      writeFileSync(file, await tts.synthesize(text, chirpVoice(name), speed.rate));
      console.log(`已產生 ${fileName(name, speed)}`);
    }
  }
  const index = join(outputDir, 'index.html');
  writeFileSync(index, page());
  console.log(`試聽頁面：${index}`);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
