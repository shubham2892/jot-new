import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./src/__tests__/setup.ts'],
    include: ['src/__tests__/**/*.test.ts', 'src/__tests__/**/*.test.tsx'],
    environmentMatchGlobs: [
      ['src/__tests__/**/*.test.tsx', 'jsdom'],
    ],
  },
})
