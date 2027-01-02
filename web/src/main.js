import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import router from './router'
import { preloadArticleDetail } from './articleDetail'

// 思源宋体（自托管，按字符分片，浏览器只下载用到的分片）。样式表约 150KB，故动态引入，不阻塞首屏。
import('@fontsource-variable/noto-serif-sc/index.css').catch(() => {
  // 加载失败时用 --font-serif 里的系统宋体，不影响使用。
})

createApp(App).use(router).mount('#app')

preloadArticleDetail()
