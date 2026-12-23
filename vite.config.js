import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: 'es2023',
    license: { fileName: 'THIRD-PARTY.md' },
    chunkSizeWarningLimit: 1200
  }
})
