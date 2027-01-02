export interface AudioEntry {
  text: string;
  voice: string;
  normal: string;
  slow: string;
}

export type AudioManifest = Record<string, AudioEntry>;

export const AUDIO_DIR = 'audio/';
