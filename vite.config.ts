import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // The React runtime changes far less often than the app, so it is its own
        // cacheable chunk. Markdown and manifest verification are loaded on demand
        // (see src/ui/LazyMarkdown.tsx and src/data/index.ts).
        manualChunks(id) {
          return /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id) ? 'react' : undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'test/**/*.test.ts', 'test/**/*.test.tsx'],
    restoreMocks: true,
    clearMocks: true,
  },
});
