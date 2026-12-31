<script setup>
import { defineAsyncComponent } from 'vue'
import TopBar from './components/TopBar.vue'
import { stage } from './mundo/state'

// 彩蛋组件连同 three 单独分包，触发时才加载
const MundoPet = defineAsyncComponent(() => import('./components/MundoPet.vue'))
</script>

<template>
  <div class="app">
    <TopBar />
    <RouterView />
    <footer class="beian">
      <span>
        Powered by
        <a
          class="repo-link"
          href="https://github.com/huanglianjing/blog"
          target="_blank"
          rel="noopener noreferrer"
          >huanglianjing/blog</a
        >
      </span>
      <a
        class="beian-link"
        href="https://beian.miit.gov.cn/"
        target="_blank"
        rel="noopener noreferrer"
        >粤ICP备2021020498号</a
      >
      <a
        class="beian-link beian-police"
        href="https://beian.mps.gov.cn/#/query/webSearch?code=44030402004549"
        target="_blank"
        rel="noopener noreferrer"
        >粤公网安备 44030402004549号</a
      >
    </footer>
    <MundoPet v-if="stage === 'out'" />
  </div>
</template>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.beian {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.25rem 1.25rem;
  /* 与顶栏内容区同宽（--page-width 减去左右内边距） */
  width: calc(100% - 3rem);
  max-width: calc(var(--page-width) - 3rem);
  margin: 0 auto;
  padding: 0.75rem 0;
  background: var(--bg);
  border-top: 1px solid var(--border-subtle);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.beian-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  color: var(--text-muted);
  text-decoration: none;
  transition: color 0.2s ease;
}

.beian-link:hover {
  color: var(--text-secondary);
}

/* 仓库链接：与正文链接同色并带下划线，和旁边的灰色文字区分开 */
.repo-link {
  color: var(--link);
  text-decoration: underline;
  text-underline-offset: 0.2em;
  transition: color 0.2s ease;
}

.repo-link:hover {
  color: var(--link-hover);
}

/* 与顶栏在窄屏下收紧的内边距保持一致 */
@media (max-width: 480px) {
  .beian {
    width: calc(100% - 1.5rem);
  }
}
</style>
