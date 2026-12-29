import { defineConfig } from 'vite'

export default defineConfig({
  // Electron 从本地文件加载页面，资源路径需相对于 dist/index.html 解析。
  base: './',
  build: {
    target: 'es2023',
    license: { fileName: 'THIRD-PARTY.md' },
    chunkSizeWarningLimit: 1200
  }
})
