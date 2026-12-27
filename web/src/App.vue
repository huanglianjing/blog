<script setup>
import TopBar from './components/TopBar.vue'
</script>

<template>
  <div class="app">
    <TopBar />
    <RouterView />
    <footer class="beian">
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
  /* 与顶栏内容区同宽（960px 减去左右内边距） */
  width: calc(100% - 2rem);
  max-width: calc(960px - 2rem);
  margin: 0 auto;
  padding: 0.75rem 0;
  background: var(--bg);
  border-top: 1px solid var(--border-subtle);
  font-size: 0.75rem;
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

/* 与顶栏在窄屏下收紧的内边距保持一致 */
@media (max-width: 480px) {
  .beian {
    width: calc(100% - 1.5rem);
  }
}
</style>
