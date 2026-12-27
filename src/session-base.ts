export interface SessionBase {
  id: string;
  lessonId: string;
  date: string;
  queue: string[];
  position: number;
  stage: 'demo' | 'question' | 'feedback';
  usedHint: boolean;
  retry: boolean;
  carriedOver: boolean;
}

export interface Timing {
  elapsedMs: number;
  stopped: boolean;
  audioCompleted?: boolean;
}

export interface DailyItemDetails {
  kind: 'review' | 'new' | 'simulation';
  seconds: number;
}
