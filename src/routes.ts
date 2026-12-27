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

function readScenarioRoute(): string | null {
  const match = window.location.hash.match(/^#\/scenario\/([^/]+)$/);
  return match ? match[1] : null;
}

export function navigate(lessonId?: string) {
  window.location.hash = lessonId ? `#/lesson/${lessonId}` : '#/';
}

function readRoutes() {
  return {
    lesson: readRoute(),
    hangul: readHangulRoute(),
    scenario: readScenarioRoute(),
    favorites: window.location.hash === '#/favorites',
    backup: window.location.hash === '#/backup',
  };
}

export interface RouteChanges {
  previousLesson?: string;
  previousHangul?: string;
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
      leave.current({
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
