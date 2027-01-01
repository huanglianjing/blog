<script setup>
import { ref, onMounted } from 'vue'
import ContactLinks from '../components/ContactLinks.vue'
import WritingTrail from '../components/WritingTrail.vue'
import { formatDate } from '../date'
import { vReveal } from '../reveal'

const articles = ref([])
const total = ref(0)
const months = ref([])
const trailRef = ref(null)
const contactsRef = ref(null)
const loading = ref(true)
const error = ref('')

async function fetchRecent() {
  try {
    const resp = await fetch('/api/article/recent')
    const data = await resp.json()
    if (data.code !== 0) {
      throw new Error(data.msg || '请求失败')
    }
    articles.value = data.data.list
    total.value = data.data.total
  } catch (e) {
    error.value = e.message || '加载失败'
    articles.value = []
  }
}

// 写作足迹只是点缀，取不到时整块不显示，不影响其他内容。
async function fetchMonthly() {
  try {
    const resp = await fetch('/api/article/monthly')
    const data = await resp.json()
    if (data.code === 0) months.value = data.data.list
  } catch {
    months.value = []
  }
}

onMounted(async () => {
  await Promise.all([fetchRecent(), fetchMonthly()])
  loading.value = false
})
</script>

<template>
  <main class="page">
    <div class="content">
      <p v-if="loading" class="hint loading">加载中…</p>

      <!-- 数据到了再渲染各块：否则列表还没撑开高度，下方的块会误判为已滑到。新增的块同样加 v-reveal。
           足迹的柱子、联系方式的格子在所在块出现时各播自己的动画。 -->
      <template v-else>
        <section v-if="months.length" v-reveal="() => trailRef?.play()" class="block">
          <WritingTrail ref="trailRef" :months="months" />
        </section>

        <!-- 这一块不整体出现，标题和每篇文章各自依次升起 -->
        <section class="block">
          <div v-reveal.stagger class="block-head">
            <h2 class="block-title">最近的文章</h2>
            <RouterLink class="more" to="/article">
              {{ total ? `全部 ${total} 篇` : '全部文章' }} →
            </RouterLink>
          </div>

          <p v-if="error" v-reveal.stagger class="hint error">{{ error }}</p>
          <p v-else-if="articles.length === 0" v-reveal.stagger class="hint">暂无文章</p>

          <!-- 整行可点的时间线式列表：日期、标题与摘要、箭头三列，窄屏改为单列。 -->
          <ol v-else class="log">
            <li v-for="article in articles" :key="article.id" v-reveal.stagger class="log-item">
              <RouterLink
                class="log-link"
                :to="`/article/${encodeURIComponent(article.title)}`"
              >
                <time class="log-date" :datetime="article.date">{{ formatDate(article.date) }}</time>
                <div class="log-body">
                  <h3 class="log-title">{{ article.title }}</h3>
                  <p v-if="article.summary" class="log-summary">{{ article.summary }}</p>
                </div>
                <span class="log-go" aria-hidden="true">→</span>
              </RouterLink>
            </li>
          </ol>
        </section>

        <section v-reveal="() => contactsRef?.play()" class="block">
          <div class="block-head">
            <h2 class="block-title">联系方式</h2>
          </div>
          <ContactLinks ref="contactsRef" />
        </section>
      </template>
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

.block + .block {
  margin-top: 4rem;
}

/* 标题与「全部 N 篇」同一行，两端对齐，窄屏放不下时换行 */
.block-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem 1.5rem;
  margin-bottom: 1.75rem;
}

.block-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: clamp(1.75rem, 4.6vw, 2.25rem);
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.01em;
  color: var(--text-title);
}

.more {
  flex: none;
  padding-bottom: 2px;
  font-family: var(--font-serif);
  font-size: var(--fs-sm);
  color: var(--text-secondary);
  text-decoration: none;
  border-bottom: 1px solid var(--border-strong);
  transition: color 0.2s ease, border-color 0.2s ease;
}

.more:hover {
  color: var(--accent);
  border-color: var(--accent);
}

.hint {
  color: var(--text-hint);
  text-align: center;
  padding: 2rem 0;
}

/* 稍等再出现，加载很快时不闪一下 */
.hint.loading {
  animation: hint-in 0.2s ease 0.3s both;
}

@keyframes hint-in {
  from {
    opacity: 0;
  }
}

.hint.error {
  color: var(--error);
}

.log {
  list-style: none;
  margin: 0;
  padding: 0;
}

.log-item {
  border-bottom: 1px solid var(--border-card);
}

/* 顶部的线跟着第一篇一起出现，不要画在 .log 上 */
.log-item:first-child {
  border-top: 1px solid var(--border-card);
}

.log-link {
  position: relative;
  display: grid;
  grid-template-columns: 6rem minmax(0, 1fr) 1.5rem;
  gap: 1.25rem;
  align-items: baseline;
  padding: 1.35rem 0.5rem;
  color: inherit;
  text-decoration: none;
  transition: background 0.3s ease;
}

/* 点击区上下各扩 1px，盖住行间的分隔线，鼠标移到线上时归相邻的某一篇 */
.log-link::after {
  content: '';
  position: absolute;
  inset: -1px 0;
}

.log-date,
.log-body {
  transition: transform 0.3s ease;
}

.log-date {
  font-family: var(--font-serif);
  font-size: var(--fs-sm);
  line-height: 1.6;
  color: var(--text-hint);
}

/* 标题与摘要的字体、字号、颜色同 ArticleList.vue，调整时两处同步改 */
.log-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 1.35rem;
  font-weight: 600;
  line-height: 1.45;
  color: var(--text);
  overflow-wrap: anywhere;
  transition: color 0.2s ease;
}

.log-summary {
  margin: 0.35rem 0 0;
  font-family: var(--font-serif);
  font-size: var(--fs-md);
  line-height: 1.8;
  color: var(--text-summary);
  overflow-wrap: anywhere;
  /* 最多展示两行，超出省略 */
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.log-go {
  font-size: var(--fs-lg);
  line-height: 1;
  text-align: right;
  color: var(--text-disabled);
  transition: transform 0.3s ease, color 0.3s ease;
}

/* 悬停：整行浮出底色，文字右移一点，箭头前探。
 * 右移只用 transform，不要改 padding：那会让正文变窄、摘要重新折行。 */
@media (hover: hover) {
  .log-link:hover {
    background: var(--bg-card);
  }

  .log-link:hover .log-date,
  .log-link:hover .log-body {
    transform: translateX(0.25rem);
  }

  .log-link:hover .log-title {
    color: var(--accent);
  }

  .log-link:hover .log-go {
    color: var(--accent);
    transform: translateX(2px);
  }
}

@media (max-width: 640px) {
  .log-link {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
    padding: 1.15rem 0;
  }

  /* 单列时文字占满整行，右移会超出右边缘 */
  .log-link:hover .log-date,
  .log-link:hover .log-body {
    transform: none;
  }

  .log-go {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .log-link,
  .log-date,
  .log-body,
  .log-go {
    transition: none;
  }
}
</style>
