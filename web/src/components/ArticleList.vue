<script setup>
import HighlightText from './HighlightText.vue'
import { formatDate } from '../date'

// 文章列表，各列表页共用（首页「最近的文章」另有样式）；keyword 仅搜索结果传入，用于高亮。
defineProps({
  articles: { type: Array, required: true },
  keyword: { type: String, default: '' },
})
</script>

<template>
  <ul class="article-list">
    <li v-for="article in articles" :key="article.id" class="article-item">
      <RouterLink
        class="article-link"
        :to="`/article/${encodeURIComponent(article.title)}`"
      >
        <span class="article-title">
          <HighlightText :text="article.title" :keyword="keyword" />
        </span>
      </RouterLink>
      <div class="article-meta">
        <span class="date">{{ formatDate(article.date) }}</span>
        <RouterLink
          v-if="article.category_name"
          class="category"
          :to="`/category/${encodeURIComponent(article.category_name)}`"
        >{{ article.category_name }}</RouterLink>
        <RouterLink
          v-for="tag in article.tags"
          :key="tag"
          class="tag"
          :to="`/tag/${encodeURIComponent(tag)}`"
        >{{ tag }}</RouterLink>
      </div>
      <!-- 正文命中时展示带高亮的片段，仅标题命中时回落到文章摘要。 -->
      <p v-if="article.snippet" class="article-summary">
        <HighlightText :text="article.snippet" :keyword="keyword" />
      </p>
      <p v-else-if="article.summary" class="article-summary">{{ article.summary }}</p>
    </li>
  </ul>
</template>

<style scoped>
.article-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.article-item {
  position: relative;
  padding: 1.2rem 0.5rem;
  border-bottom: 1px solid var(--border);
  transition: background 0.3s ease;
}

.article-link {
  display: inline-block;
  font-family: var(--font-serif);
  font-size: 1.35rem;
  font-weight: 600;
  line-height: 1.45;
  color: var(--text);
  text-decoration: none;
  transition: color 0.2s ease;
}

/* 点击区铺满整行，下沿多扩 1px 盖住分隔线。
 * 不要给 .article-link 加 transform 或定位，否则点击区会缩回标题大小，右移加在里面的 .article-title 上。 */
.article-link::after {
  content: '';
  position: absolute;
  inset: 0 0 -1px;
  z-index: 1;
}

.article-title {
  display: inline-block;
}

.article-title,
.article-meta,
.article-summary {
  transition: transform 0.3s ease;
}

/* 浮在整行点击区之上，但只有分类、标签自己响应鼠标，空白处仍点进文章 */
.article-meta {
  position: relative;
  z-index: 2;
  pointer-events: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.5rem;
  font-size: var(--fs-sm);
}

.article-meta .date {
  font-family: var(--font-serif);
  color: var(--text-hint);
}

.article-meta .category,
.article-meta .tag {
  pointer-events: auto;
  font-family: var(--font-serif);
  font-size: var(--fs-sm);
  font-weight: 500;
}

.article-meta .category {
  color: var(--category-text);
  background: var(--category-bg);
  padding: 0.1rem 0.5rem;
  border-radius: 3px;
  text-decoration: none;
  transition: background 0.2s ease;
}

.article-meta .category:hover {
  background: var(--category-bg-hover);
}

.article-meta .tag {
  color: var(--text-chip);
  background: var(--bg-chip);
  padding: 0.1rem 0.5rem;
  border-radius: 3px;
  text-decoration: none;
  transition: color 0.2s ease, background 0.2s ease;
}

.article-meta .tag:hover {
  color: var(--accent);
  background: var(--accent-soft);
}

.article-summary {
  margin: 0.6rem 0 0;
  color: var(--text-summary);
  font-family: var(--font-serif);
  font-size: var(--fs-md);
  line-height: 1.8;
  /* 最多展示四行，超出省略 */
  display: -webkit-box;
  -webkit-line-clamp: 4;
  line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 悬停：整行浮出底色，文字右移一点，幅度与首页「最近的文章」一致 */
@media (hover: hover) {
  .article-item:hover {
    background: var(--bg-card);
  }

  .article-item:hover .article-title,
  .article-item:hover .article-meta,
  .article-item:hover .article-summary {
    transform: translateX(0.25rem);
  }

  /* 指着分类、标签时点击不进文章，标题不变色 */
  .article-item:hover:not(:has(.category:hover, .tag:hover)) .article-link {
    color: var(--accent);
  }
}

@media (max-width: 640px) {
  .article-item {
    padding: 1.2rem 0.25rem;
  }

  /* 窄屏文字占满整行，不右移 */
  .article-item:hover .article-title,
  .article-item:hover .article-meta,
  .article-item:hover .article-summary {
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .article-item,
  .article-title,
  .article-meta,
  .article-summary {
    transition: none;
  }
}
</style>
