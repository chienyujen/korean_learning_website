import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { audioDir, readManifest, validateAudio } from '../scripts/audio-catalog';

test('過短的朗讀音檔無法通過建置檢查', () => {
  const dir = mkdtempSync(join(tmpdir(), 'audio-check-'));
  try {
    cpSync(audioDir, dir, { recursive: true });
    expect(() => validateAudio(dir)).not.toThrow();

    const file = readManifest().hello.slow;
    writeFileSync(join(dir, file), Buffer.alloc(100));
    expect(() => validateAudio(dir)).toThrow(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
