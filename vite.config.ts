import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { course, listeningLessons } from './src/content.ts';
import { validateCompleteCourse, validateContent } from './src/validate-content.ts';
import { validateHangulContent } from './src/hangul-content.ts';
import { validateSimulations } from './src/simulation-content.ts';
import { validateAudio } from './scripts/audio-catalog.ts';

export default defineConfig({
  base: '/korean_learning_website/',
  plugins: [
    react(),
    {
      name: 'validate-course-content',
      buildStart() {
        validateContent({ ...course, lessons: [...course.lessons, ...listeningLessons] });
        validateCompleteCourse(course, listeningLessons);
        validateHangulContent();
        validateSimulations();
      },
    },
    {
      name: 'validate-audio',
      apply: 'build',
      buildStart() {
        validateAudio();
      },
    },
  ],
});
