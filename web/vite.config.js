import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  build: {
    // mermaid 按需 chunk 最大约 700KB 但不进首屏，抬高阈值免得每次构建刷警告。
    chunkSizeWarningLimit: 700,
  },
  server: {
    proxy: {
      // 开发环境把接口转发到后端避免跨域，统一 /api 前缀以免与 SPA 路由冲突。
      '/api': 'http://localhost:6000',
    },
  },
})
