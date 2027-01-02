import type { Page } from '@playwright/test';
import manifest from '../src/audio-manifest.json' with { type: 'json' };

interface ClipState {
  played: string[];
  playing: string | null;
  autoEnd: boolean;
  failing: string[];
  finish: () => void;
}

interface ClipOptions {
  autoEnd?: boolean;
  /** Sentence ids whose clips fail to load. */
  failing?: string[];
}

export async function mockClips(page: Page, options: ClipOptions = {}) {
  await page.addInitScript((config) => {
    let current: HTMLMediaElement | null = null;
    const isClip = (element: HTMLMediaElement) => element.src.includes('/audio/');
    const state: ClipState = {
      played: [],
      playing: null,
      autoEnd: config.autoEnd ?? true,
      failing: config.failing ?? [],
      finish: () => {
        const element = current;
        if (!element) return;
        current = null;
        state.playing = null;
        element.dispatchEvent(new Event('ended'));
      },
    };
    Object.defineProperty(window, '__clips', { value: state });
    const proto = HTMLMediaElement.prototype;
    const { play, pause } = proto;
    proto.canPlayType = () => 'maybe';
    proto.play = function () {
      if (!isClip(this)) return play.call(this);
      const path = new URL(this.src).pathname;
      const file = path.split('/').pop()!;
      if (state.failing.some((id) => file.startsWith(`${id}-normal-`) || file.startsWith(`${id}-slow-`))) {
        setTimeout(() => this.dispatchEvent(new Event('error')), 0);
        return Promise.reject(new DOMException('failed', 'NotSupportedError'));
      }
      current = this;
      state.playing = path;
      state.played.push(path);
      if (state.autoEnd) setTimeout(() => { if (current === this && state.playing === path) state.finish(); }, 0);
      return Promise.resolve();
    };
    proto.pause = function () {
      if (!isClip(this)) return pause.call(this);
      if (current === this) {
        current = null;
        state.playing = null;
      }
    };
  }, options);
}

const clipName = (path: string) => path.replace(/^\/korean_learning_website\/audio\//, '').replace(/-[0-9a-f]{8}\.mp3$/, '');

export async function clips(page: Page) {
  const state = await page.evaluate(() => {
    const { played, playing } = (window as unknown as { __clips: ClipState }).__clips;
    return { played, playing };
  });
  return { played: state.played.map(clipName), playing: state.playing && clipName(state.playing) };
}

export const finishClip = (page: Page) =>
  page.evaluate(() => (window as unknown as { __clips: ClipState }).__clips.finish());

export const repairClips = (page: Page) =>
  page.evaluate(() => { (window as unknown as { __clips: ClipState }).__clips.failing = []; });

export const breakClips = (page: Page, ids: string[]) =>
  page.evaluate((failing) => { (window as unknown as { __clips: ClipState }).__clips.failing = failing; }, ids);

export async function withoutClips(page: Page) {
  await page.addInitScript(() => { HTMLMediaElement.prototype.canPlayType = () => ''; });
}

/** Routes clip playback through an already installed speech mock so older tests observe it. */
export async function bridgeClipsToSpeech(page: Page) {
  const table: Record<string, { text: string; rate: number }> = {};
  for (const entry of Object.values(manifest)) {
    table[entry.normal] = { text: entry.text, rate: 1 };
    table[entry.slow] = { text: entry.text, rate: 0.65 };
  }
  await page.addInitScript((known) => {
    const proto = HTMLMediaElement.prototype;
    const { play, pause } = proto;
    const clipOf = (element: HTMLMediaElement) => known[element.src.split('/').pop()!];
    let active: HTMLMediaElement | null = null;
    proto.canPlayType = () => 'maybe';
    proto.play = function () {
      const clip = clipOf(this);
      if (!clip) return play.call(this);
      const utterance = new SpeechSynthesisUtterance(clip.text);
      utterance.lang = 'ko-KR';
      utterance.rate = clip.rate;
      utterance.voice = window.speechSynthesis.getVoices().find((voice) => voice.lang === 'ko-KR') ?? null;
      utterance.onend = () => {
        if (active !== this) return;
        active = null;
        this.dispatchEvent(new Event('ended'));
      };
      active = this;
      window.speechSynthesis.speak(utterance);
      return Promise.resolve();
    };
    proto.pause = function () {
      if (!clipOf(this)) return pause.call(this);
      if (active !== this) return;
      active = null;
      window.speechSynthesis.cancel();
    };
  }, table);
}

export function observeClipsThroughSpeech(page: Page, available = true) {
  return available ? bridgeClipsToSpeech(page) : withoutClips(page);
}
