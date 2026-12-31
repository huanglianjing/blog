<script setup>
import { ref, onMounted } from 'vue'
import CategoryCover from '../components/CategoryCover.vue'
import { formatDate } from '../date'

const categories = ref([])
const loading = ref(false)
const error = ref('')

async function fetchCategories() {
  loading.value = true
  error.value = ''
  try {
    const resp = await fetch('/api/category/overview')
    const data = await resp.json()
    if (data.code !== 0) {
      throw new Error(data.msg || '请求失败')
    }
    categories.value = data.data.list
  } catch (e) {
    error.value = e.message || '加载失败'
    categories.value = []
  } finally {
    loading.value = false
  }
}

function categoryPath(name) {
  return `/category/${encodeURIComponent(name)}`
}

onMounted(fetchCategories)
</script>

<template>
  <main class="page">
    <div class="content">
      <p v-if="loading" class="hint">加载中…</p>
      <p v-else-if="error" class="hint error">{{ error }}</p>
      <p v-else-if="categories.length === 0" class="hint">暂无分类</p>

      <ul v-else class="category-grid">
        <li v-for="c in categories" :key="c.name" class="category-card">
          <CategoryCover class="card-cover" :name="c.name" />
          <div class="card-head">
            <!-- 分类名链接用 ::after 铺满整张卡片，使点击卡片任意空白处都进入该分类；文章链接层级更高，点它进入文章。 -->
            <RouterLink class="card-name" :to="categoryPath(c.name)">{{ c.name }}</RouterLink>
            <span class="card-count">{{ c.count }} 篇</span>
          </div>
          <p v-if="c.latest_date" class="card-meta">最近更新 {{ formatDate(c.latest_date) }}</p>

          <ul class="recent-list">
            <li v-for="a in c.recent" :key="a.title">
              <RouterLink
                class="recent-link"
                :to="`/article/${encodeURIComponent(a.title)}`"
                :title="a.title"
              >{{ a.title }}</RouterLink>
            </li>
          </ul>
        </li>
      </ul>
    </div>
  </main>
</template>

<style scoped>
.page {
  flex: 1;
  width: 100%;
  background: var(--bg);
}

.content {
  max-width: var(--page-width);
  margin: 0 auto;
  padding: 2rem 1.5rem;
}

.hint {
  color: var(--text-hint);
  text-align: center;
  padding: 2rem 0;
}

.hint.error {
  color: var(--error);
}

.category-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  /* 宽屏三列，中等宽度两列，窄屏（与标签页同一断点）退为单列。 */
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1rem;
}

@media (max-width: 960px) {
  .category-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .category-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.category-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 1rem 1.1rem;
  background: var(--bg-card);
  border: 1px solid var(--border-card);
  border-radius: 6px;
  transition:
    transform 0.25s ease,
    box-shadow 0.25s ease,
    border-color 0.25s ease;
}

.category-card:hover {
  transform: scale(1.03);
  border-color: var(--accent);
  box-shadow: 0 6px 18px var(--shadow);
}

@media (prefers-reduced-motion: reduce) {
  .category-card {
    transition: border-color 0.25s ease;
  }

  .category-card:hover {
    transform: none;
  }
}

.card-cover {
  /* 抵消卡片内边距，贴齐卡片上沿与两侧；圆角比卡片小 1px，正好贴合边框内侧。 */
  margin: -1rem -1.1rem 0.9rem;
  border-bottom: 1px solid var(--border-card);
  border-radius: 5px 5px 0 0;
}

.card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  /* 固定行高，避免中英文分类名字体度量不同导致同一行卡片的分隔线高低不齐。 */
  line-height: 1.4;
}

.card-name {
  min-width: 0;
  font-family: var(--font-serif);
  font-size: 1.2rem;
  font-weight: 600;
  color: var(--text-title);
  text-decoration: none;
  overflow-wrap: anywhere;
  transition: color 0.2s ease;
}

.card-name::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
}

/* 悬停在卡片内的文章标题上时，点击进入的是文章，分类名就不跟着变色，免得两处同时高亮。 */
.category-card:hover:not(:has(.recent-link:hover)) .card-name {
  color: var(--accent);
}

.card-count {
  font-family: var(--font-serif);
  flex-shrink: 0;
  font-size: var(--fs-sm);
  color: var(--text-hint);
}

.card-meta {
  font-family: var(--font-serif);
  margin: 0.25rem 0 0;
  font-size: var(--fs-sm);
  color: var(--text-hint);
}

.recent-list {
  list-style: none;
  margin: 0.75rem 0 0;
  padding: 0.6rem 0 0;
  border-top: 1px solid var(--border-card);
  font-family: var(--font-serif);
  font-size: var(--fs-md);
  line-height: 1.8;
  /* 始终预留 CategoryRecentSize（3）行的高度，文章不足 3 篇的分类卡片也与其他卡片等高。 */
  box-sizing: content-box;
  min-height: calc(1.8em * 3);
}

.recent-link {
  /* 叠在分类名的铺满链接之上，点击标题进入文章而不是分类；块级撑满行高，使相邻文章的点击区域之间没有空隙。 */
  position: relative;
  z-index: 1;
  display: block;
  /* 宽度只到文字右侧再多一点，行尾空白仍属于分类。 */
  box-sizing: border-box;
  width: fit-content;
  max-width: 100%;
  padding-right: 0.4rem;
  /* 标题过长时单行省略，完整标题见 title 提示。 */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--text-secondary);
  text-decoration: none;
  transition: color 0.2s ease;
}

.recent-link:hover {
  color: var(--accent);
}
</style>
