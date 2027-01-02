import { useEffect, useRef, useState } from 'react';

function readRoute(): string | null {
  const match = window.location.hash.match(/^#\/lesson\/([^/]+)$/);
  return match ? match[1] : null;
}

function readHangulRoute(): string | null {
  const hash = window.location.hash;
  if (hash === '#/assessment') return 'assessment';
  if (hash === '#/hangul') return 'hangul';
  const match = hash.match(/^#\/hangul\/([^/]+)$/);
  return match ? `hangul/${match[1]}` : null;
}

const dialogueRoute = /^#\/dialogue\/([^/]+)$/;

/** The travel lesson whose dialogue is being read. */
function readDialogueRoute(): string | null {
  const match = window.location.hash.match(dialogueRoute);
  return match ? match[1] : null;
}

export function openDialogue(lessonId: string) {
  window.location.hash = `#/dialogue/${lessonId}`;
}

export function navigate(lessonId?: string) {
  window.location.hash = lessonId ? `#/lesson/${lessonId}` : '#/';
}

let speechKeptFor: string | undefined;

/** Opens a lesson without stopping playback that was just started for it. */
export function navigateKeepingSpeech(lessonId: string) {
  speechKeptFor = lessonId;
  navigate(lessonId);
}

function readRoutes() {
  return {
    lesson: readRoute(),
    hangul: readHangulRoute(),
    dialogue: readDialogueRoute(),
    favorites: window.location.hash === '#/favorites',
    tab: readTabRoute(),
  };
}

export type Tab = 'learn' | 'review' | 'hangul' | 'me';

export const tabRoutes: Record<Tab, string> = {
  learn: '#/',
  review: '#/review',
  hangul: '#/hangul',
  me: '#/me',
};

function readTabRoute(): Tab {
  const hash = window.location.hash;
  if (hash === tabRoutes.review || hash === '#/favorites') return 'review';
  if (hash === tabRoutes.me || hash === '#/backup') return 'me';
  if (readHangulRoute()) return 'hangul';
  return 'learn';
}

export interface RouteChanges {
  previousLesson?: string;
  previousHangul?: string;
  previousDialogue?: string;
  keepSpeech: boolean;
}

export function useRoutes(onLeave: (changes: RouteChanges) => void) {
  const [routes, setRoutes] = useState(readRoutes);
  const leave = useRef(onLeave);
  leave.current = onLeave;

  useEffect(() => {
    const onHash = (event: HashChangeEvent) => {
      const next = readRoutes();
      const previousHash = new URL(event.oldURL).hash;
      const previousLesson = previousHash.match(/^#\/lesson\/([^/]+)$/)?.[1];
      const previousHangul = previousHash.match(/^#\/hangul\/([^/]+)$/)?.[1];
      const keepSpeech = speechKeptFor !== undefined && speechKeptFor === next.lesson;
      speechKeptFor = undefined;
      leave.current({
        keepSpeech,
        previousDialogue: previousHash.match(dialogueRoute)?.[1],
        previousLesson: previousLesson && previousLesson !== next.lesson ? previousLesson : undefined,
        previousHangul: previousHangul && next.hangul !== `hangul/${previousHangul}` ? previousHangul : undefined,
      });
      setRoutes(next);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return routes;
}
