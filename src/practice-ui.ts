import type { Progress, Session, SpeakingRating } from './progress';

export type UpdateProgress = (change: (current: Progress) => Progress) => void;

export interface ProgressProps {
  progress: Progress;
  update: UpdateProgress;
}

export interface PracticeProps extends ProgressProps {
  session: Session;
}

export const ratingLabels: Record<SpeakingRating, string> = {
  fluent: '順利說出',
  hesitant: '猶豫後說出',
  unable: '說不出來',
};
