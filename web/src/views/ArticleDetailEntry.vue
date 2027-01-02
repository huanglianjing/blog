<script setup>
import { ref, shallowRef } from 'vue'
import { loadArticleDetail } from '../articleDetail'

// 文章详情页的外壳：点击后立即切到本页显示「加载中」，再等详情页的 chunk 下载。
// 不要在路由里直接懒加载详情页：vue-router 会等 chunk 下完才切换，网络慢时点了像没反应。
const view = shallowRef(null)
const error = ref('')

loadArticleDetail().then(
  (component) => {
    view.value = component
  },
  () => {
    error.value = '加载失败，请刷新重试'
  },
)
</script>

<template>
  <component :is="view" v-if="view" />
  <main v-else class="page">
    <p class="hint" :class="{ error }">{{ error || '加载中…' }}</p>
  </main>
</template>

<!-- 提示的位置与 ArticleDetailView.vue 的「加载中」一致，接替时不跳动 -->
<style scoped>
.page {
  flex: 1;
  width: 100%;
  background: var(--bg);
}

.hint {
  padding: 4rem 1.5rem;
  color: var(--text-hint);
  text-align: center;
}

.hint.error {
  color: var(--error);
}
</style>
