import { appendFile, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

// 网站直接托管 docs/。只替换演示脚本，保留目录中的截图、图标与第三方许可。
const license = await readFile(new URL('../node_modules/three/LICENSE', import.meta.url), 'utf8')
await build({
  root: fileURLToPath(new URL('../', import.meta.url)),
  configFile: false,
  publicDir: false,
  build: {
    outDir: 'docs/assets',
    emptyOutDir: false,
    lib: {
      entry: 'scripts/site-demo.ts',
      name: 'CaseDemo',
      formats: ['iife'],
      fileName: () => 'case-demo.js'
    }
  }
})
await appendFile(new URL('../docs/assets/case-demo.js', import.meta.url), '\n/*! three.js\n' + license + '*/\n')
