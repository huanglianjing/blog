<script setup>
import { computed, ref } from 'vue'

// 首页「写作足迹」：从第一篇文章的月份到当前月，每月一根柱子，越高当月写得越多。
const props = defineProps({
  // 接口返回的 [{ month: '2026-12', count: 2 }]，月份升序，不含没有文章的月份
  months: { type: Array, required: true },
})

const pad = (n) => String(n).padStart(2, '0')

// 补上没有文章的月份，得到连续的月份序列。
const bars = computed(() => {
  const counts = new Map(props.months.map((m) => [m.month, m.count]))
  const now = new Date()
  const current = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`
  const latest = props.months.at(-1).month
  const last = latest > current ? latest : current

  const result = []
  let [year, month] = props.months[0].month.split('-').map(Number)
  for (;;) {
    const key = `${year}-${pad(month)}`
    if (key > last) break
    result.push({ key, year, month, count: counts.get(key) ?? 0 })
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }
  return result
})

const max = computed(() => Math.max(...bars.value.map((b) => b.count)))

// 年份刻度：宽度与当年的月数成正比，不足六个月的在手机上放不下文字，留空。
const years = computed(() => {
  const spans = new Map()
  for (const b of bars.value) spans.set(b.year, (spans.get(b.year) ?? 0) + 1)
  return [...spans].map(([year, span]) => ({ year, span, label: span < 6 ? '' : year }))
})

const since = computed(() => `始于 ${bars.value[0].year} 年 ${bars.value[0].month} 月`)
const total = computed(() => bars.value.reduce((sum, b) => sum + b.count, 0))

const active = ref(-1)
const note = computed(() => {
  const b = bars.value[active.value]
  return b ? `${b.year} 年 ${b.month} 月 · ${b.count} 篇` : since.value
})

// 按横坐标算出是哪个月，不要求落在柱子上：手机上每根只有几像素宽，单独点很难点中。
function pick(e) {
  const rect = e.currentTarget.getBoundingClientRect()
  const index = Math.floor(((e.clientX - rect.left) / rect.width) * bars.value.length)
  active.value = Math.min(Math.max(index, 0), bars.value.length - 1)
}

// 触屏抬手也会触发 leave，此时保留选中的月份，否则刚点出来就消失
function leave(e) {
  if (e.pointerType === 'mouse') active.value = -1
}

// 整块开始出现后稍等一下，再从左到右依次触发各柱子升起。柱子会逐月增多，
// 故限制从第一根到最后一根的总跨度，间隔随数量缩小。
const GROW_DELAY = 350
const GROW_SPAN = 1000
const GROW_STEP_MAX = 40
const GROW_MS = 650

const barsRef = ref(null)

function play() {
  const els = [...barsRef.value.children]
  const step = Math.min(GROW_STEP_MAX, GROW_SPAN / els.length)
  els.forEach((el, i) => {
    el.animate([{ transform: 'scaleY(0)' }, { transform: 'none' }], {
      pseudoElement: '::before',
      duration: GROW_MS,
      delay: GROW_DELAY + i * step,
      easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
      fill: 'backwards',
    })
  })
}

defineExpose({ play })
</script>

<template>
  <div class="head">
    <h2 class="title">写作足迹</h2>
    <span class="note" :class="{ active: active >= 0 }">{{ note }}</span>
  </div>
  <div
    ref="barsRef"
    class="bars"
    role="img"
    :aria-label="`每月文章数柱状图，${since}，共 ${total} 篇，单月最多 ${max} 篇`"
    @pointerdown="pick"
    @pointermove="pick"
    @pointerleave="leave"
  >
    <span
      v-for="(b, i) in bars"
      :key="b.key"
      class="bar"
      :class="{ zero: !b.count, active: i === active }"
      :style="{ '--ratio': b.count / max }"
    ></span>
  </div>
  <div class="years" aria-hidden="true">
    <span v-for="y in years" :key="y.year" :style="{ flexGrow: y.span }">{{ y.label }}</span>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.75rem;
}

/* 与 HomeView.vue 的 .block-title 一致，调整时两处同步改 */
.title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: clamp(1.75rem, 4.6vw, 2.25rem);
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.01em;
  color: var(--text-title);
}

.note {
  flex: none;
  padding-bottom: 3px;
  font-family: var(--font-serif);
  font-size: var(--fs-sm);
  color: var(--text-secondary);
}

.note.active {
  color: var(--accent);
}

.bars {
  display: flex;
  align-items: flex-end;
  height: 7rem;
  border-bottom: 1px solid var(--border-strong);
  /* 竖向滑动仍滚动页面，横向滑动用来逐月查看 */
  touch-action: pan-y;
}

/* 每月等分宽度，柱子画在伪元素上，两侧留出间隙 */
.bar {
  display: flex;
  flex: 1 1 0;
  align-items: flex-end;
  justify-content: center;
  min-width: 0;
  height: 100%;
}

.bar::before {
  content: '';
  width: 62%;
  max-width: 11px;
  /* 与篇数严格成正比；最矮 6px，单月最多的篇数很大时，只有一篇的月份也看得清 */
  height: max(6px, 100% * var(--ratio));
  background: var(--accent);
  border-radius: 2px 2px 0 0;
  transform-origin: 50% 100%; /* 升起动画从底边开始 */
  opacity: calc(0.45 + 0.55 * var(--ratio));
  transition: opacity 0.15s ease;
}

.bar.zero::before {
  height: 1px;
  background: var(--art-sand);
  opacity: 1;
}

.bar.active::before {
  background: var(--accent-hover);
  opacity: 1;
}

.years {
  display: flex;
  padding-top: 0.4rem;
  font-family: var(--font-serif);
  font-size: var(--fs-xs);
  color: var(--text-hint);
}

.years span {
  flex: 0 1 0;
  min-width: 0;
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .bar::before {
    transition: none;
  }
}
</style>
