<script setup>
import HighlightText from './HighlightText.vue'

// 分类与标签命中结果结构相同（name + count），共用一套 chip，只有跳转路径前缀和配色不同。
defineProps({
  items: { type: Array, required: true },
  keyword: { type: String, default: '' },
  type: { type: String, required: true }, // category 或 tag
})
</script>

<template>
  <div class="name-list">
    <RouterLink
      v-for="item in items"
      :key="item.name"
      class="name-link"
      :class="{ category: type === 'category' }"
      :to="`/${type}/${encodeURIComponent(item.name)}`"
    >
      <HighlightText :text="item.name" :keyword="keyword" /><span class="count">({{ item.count }})</span>
    </RouterLink>
  </div>
</template>

<style scoped>
.name-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.name-link {
  display: inline-flex;
  align-items: baseline;
  padding: 0.35rem 0.75rem;
  font-family: var(--font-serif);
  font-size: var(--fs-md);
  font-weight: 500;
  color: var(--text);
  background: var(--bg-chip);
  border-radius: 4px;
  text-decoration: none;
  transition: color 0.2s ease, background 0.2s ease;
}

.name-link:hover {
  color: var(--accent);
  background: var(--accent-soft);
}

.count {
  font-variant-numeric: tabular-nums;
  margin-left: 0.3rem;
  font-family: var(--font-sans);
  font-weight: 400;
  color: var(--text-muted);
  font-size: var(--fs-sm);
}

/* 分类用主题色实底，与文章列表里的分类一致 */
.name-link.category {
  color: var(--category-text);
  background: var(--category-bg);
}

.name-link.category:hover {
  background: var(--category-bg-hover);
}

.name-link.category .count {
  color: inherit;
}

/* 高亮底色与分类文字色对比不足，命中的字改用正文色 */
.name-link.category :deep(mark) {
  color: var(--text);
}
</style>
