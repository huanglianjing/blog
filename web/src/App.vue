<script setup>
import { defineAsyncComponent } from 'vue'
import TopBar from './components/TopBar.vue'
import { stage } from './mundo/state'

const currentYear = new Date().getFullYear()

// 彩蛋组件连同 three 单独分包，触发时才加载
const MundoPet = defineAsyncComponent(() => import('./components/MundoPet.vue'))
</script>

<template>
  <div class="app">
    <TopBar />
    <RouterView />
    <footer class="site-footer">
      <div class="credits">
        <span>
          Powered by
          <a
            class="repo-link"
            href="https://github.com/huanglianjing/blog"
            target="_blank"
            rel="noopener noreferrer"
          >
            huanglianjing/blog<span aria-hidden="true">↗</span>
          </a>
        </span>
        <span>© 2021 – {{ currentYear }} MOONDO</span>
      </div>
      <div class="beian">
        <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">
          粤ICP备2021020498号
        </a>
        <span class="separator" aria-hidden="true"></span>
        <a
          href="https://beian.mps.gov.cn/#/query/webSearch?code=44030402004549"
          target="_blank"
          rel="noopener noreferrer"
        >
          粤公网安备 44030402004549号
        </a>
      </div>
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

.site-footer {
  /* 与顶栏内容区同宽（--page-width 减去左右内边距） */
  width: calc(100% - 3rem);
  max-width: calc(var(--page-width) - 3rem);
  margin: 0 auto;
  padding: 1.25rem 0 1.5rem;
  border-top: 1px solid var(--border-card);
  font-size: var(--fs-xs);
  line-height: 1.5;
  color: var(--text-secondary);
  text-align: center;
}

.site-footer a {
  color: inherit;
  text-decoration: none;
  transition: color 0.2s ease;
}

.credits {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-family: var(--font-serif);
  font-size: var(--fs-md);
}

.site-footer .repo-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-weight: 600;
  color: var(--link);
}

.repo-link span {
  font: var(--fs-sm) var(--font-sans);
}

.site-footer a:hover {
  color: var(--link-hover);
}

.beian {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.25rem 0.8rem;
  margin-top: 0.75rem;
}

.separator {
  width: 3px;
  height: 3px;
  background: var(--accent);
  transform: rotate(45deg);
}

/* 与顶栏在窄屏下收紧的内边距保持一致 */
@media (max-width: 480px) {
  .site-footer {
    width: calc(100% - 1.5rem);
  }
}

@media (max-width: 430px) {
  .beian {
    flex-direction: column;
  }

  .separator {
    display: none;
  }
}
</style>
