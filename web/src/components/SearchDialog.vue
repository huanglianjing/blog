<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import HighlightText from './HighlightText.vue'
import SearchNameList from './SearchNameList.vue'
import { formatDate } from '../date'

// 停止输入多久后才发起搜索。
const DEBOUNCE_MS = 500
// 每类最多展示的条数，与后端 service.OverviewSize 一致；超出时显示「更多」。
const OVERVIEW_SIZE = 5

// 退场动画结束后才清空内容，略大于样式里的退场时长。
const LEAVE_MS = 150

const router = useRouter()
const route = useRoute()

const dialogRef = ref(null)
const inputRef = ref(null)
const keyword = ref('')

// 最近一次成功搜索的结果，自带对应的关键词：继续输入期间旧结果保留在原处，高亮仍按旧关键词。
const result = ref(null)
const loading = ref(false)
const error = ref('')

// 正文只给出命中数与「更多」入口（countOnly），不列文章；无命中的大类不展示。
const groups = computed(() => {
  if (!result.value) return []
  return [
    { type: 'category', label: '分类', data: result.value.categories },
    { type: 'tag', label: '标签', data: result.value.tags },
    { type: 'title', label: '标题', data: result.value.titles },
    { type: 'content', label: '正文', data: result.value.contents, countOnly: true },
  ].filter((g) => g.data.total > 0)
})
const panelVisible = computed(() => loading.value || !!error.value || !!result.value)

let timer = 0
let controller = null

// 取消等待中的防抖与进行中的请求，避免旧关键词的响应覆盖新结果。
function cancelSearch() {
  window.clearTimeout(timer)
  timer = 0
  controller?.abort()
  controller = null
  loading.value = false
}

async function search(q) {
  const current = new AbortController()
  controller = current
  loading.value = true
  error.value = ''
  try {
    const resp = await fetch(`/api/search/overview?keyword=${encodeURIComponent(q)}`, {
      signal: current.signal,
    })
    const data = await resp.json()
    if (controller !== current) return
    if (data.code !== 0) throw new Error(data.msg || '请求失败')
    result.value = { ...data.data, keyword: q }
  } catch (e) {
    if (controller !== current) return
    result.value = null
    error.value = e.message || '加载失败'
  } finally {
    if (controller === current) {
      controller = null
      loading.value = false
    }
  }
}

watch(keyword, (value) => {
  cancelSearch()
  const q = value.trim()
  if (!q) {
    result.value = null
    error.value = ''
    return
  }
  timer = window.setTimeout(() => search(q), DEBOUNCE_MS)
})

function isOpen() {
  return !!dialogRef.value?.open
}

// 用原生模态 dialog：置顶显示、背景不可交互、关闭后归还焦点都由浏览器处理。
function show() {
  if (!isOpen()) {
    // 退场途中重新打开时，立即清掉上一次的内容。
    if (resetTimer) reset()
    dialogRef.value.showModal()
  }
  inputRef.value.focus()
}

function close() {
  dialogRef.value?.close()
}

// 跳转前关闭。dialog 关闭时会把焦点还给打开前的元素，通常是顶栏的搜索按钮；
// 此时回车键往往还没松开，按键的后续事件会落到按钮上把浮层重新打开，故把焦点移走。
function closeForNavigation() {
  close()
  document.activeElement?.blur()
}

let resetTimer = 0

// 清空输入，下次打开不残留上一次的关键词。
function reset() {
  window.clearTimeout(resetTimer)
  resetTimer = 0
  cancelSearch()
  keyword.value = ''
  result.value = null
  error.value = ''
}

// 各种方式关闭（含 Esc）都会走到这里。等退场动画结束再清空，否则结果区会在淡出途中先塌掉。
// close 事件是异步派发的，若此时已重新打开则不处理。
function onClose() {
  if (isOpen()) return
  cancelSearch()
  window.clearTimeout(resetTimer)
  resetTimer = window.setTimeout(reset, LEAVE_MS)
}

// 进入搜索页，回车与确定按钮共用。
function submit() {
  const q = keyword.value.trim()
  if (!q) return
  closeForNavigation()
  router.push({ name: 'search', query: { q } })
}

// 输入法选词时的回车不算（Safari 选词回车的 isComposing 为 false，靠 229 识别）。
function onEnter(e) {
  if (e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  submit()
}

// Esc 分两步：有文字时先清空并留在浮层，没有文字时关闭。
// 两步都自己处理，不依赖 dialog 自带的 Esc 关闭：它并非在所有环境下都会触发，
// 对应的 cancel 事件在 Chrome 中也并非每次都允许阻止。
// 监听挂在 document 上：点过浮层空白处后焦点会落到 body，事件不经过 dialog。
function onEsc(e) {
  if (e.key !== 'Escape' || !isOpen()) return
  // 输入法组字时的 Esc 是取消候选词。
  if (e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  // 长按不连续触发，避免清空后紧接着就关闭。
  if (e.repeat) return
  if (!keyword.value) {
    close()
    return
  }
  keyword.value = ''
  // 焦点可能在结果链接上，清空后链接随之消失，需收回到输入框。
  inputRef.value.focus()
}

// 点击卡片以外关闭。dialog 铺满视口，点到的是它本身而非 ::backdrop 伪元素，
// 后者的触摸点击在部分手机浏览器上不可靠。
// 只排除从卡片内按下的情况，免得在输入框里拖选文字、到外面才松手时误关；
// 不反过来要求「按下也在外面」，这样按下事件缺失时仍能关闭。
let pressedInBox = false

function onPointerDown(e) {
  pressedInBox = e.target !== dialogRef.value
}

function onDialogClick(e) {
  const fromBox = pressedInBox
  pressedInBox = false
  if (!fromBox && e.target === dialogRef.value) close()
}

// 点击结果后关闭；带修饰键是在新标签页打开，浮层保留。
function onPanelClick(e) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  if (e.target.closest('a')) closeForNavigation()
}

// 浏览器前进 / 后退切换页面时也关闭。
watch(() => route.fullPath, close)

onMounted(() => document.addEventListener('keydown', onEsc))

onUnmounted(() => {
  document.removeEventListener('keydown', onEsc)
  window.clearTimeout(resetTimer)
  cancelSearch()
})

defineExpose({ show, close, isOpen })
</script>

<template>
  <dialog
    ref="dialogRef"
    class="search-dialog"
    aria-label="搜索"
    @close="onClose"
    @pointerdown="onPointerDown"
    @click="onDialogClick"
  >
    <div class="box">
      <div class="input-row">
        <!-- maxlength 与后端关键词上限一致 -->
        <input
          ref="inputRef"
          v-model="keyword"
          class="input"
          type="text"
          enterkeyhint="search"
          autocomplete="off"
          maxlength="100"
          placeholder="搜索"
          aria-label="搜索关键词"
          @keydown.enter="onEnter"
        />
        <!-- 没有文字时保留按钮但禁用，避免输入时布局变化 -->
        <button
          class="submit"
          type="button"
          aria-label="搜索"
          :disabled="!keyword.trim()"
          @click="submit"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2" />
            <line
              x1="16.2" y1="16.2" x2="21" y2="21"
              stroke="currentColor" stroke-width="2" stroke-linecap="round"
            />
          </svg>
        </button>
      </div>

      <div v-if="panelVisible" class="panel" @click="onPanelClick">
        <div class="results" aria-live="polite">
          <p v-if="error" class="hint error">{{ error }}</p>
          <p v-else-if="!result" class="hint">搜索中…</p>
          <p v-else-if="groups.length === 0" class="hint">没有匹配的结果</p>
          <template v-else>
            <section v-for="g in groups" :key="g.type" class="group">
              <div class="group-head">
                <h2 class="group-title">{{ g.label }}（{{ g.data.total }}）</h2>
                <RouterLink
                  v-if="g.countOnly || g.data.total > OVERVIEW_SIZE"
                  class="more"
                  :to="{ name: 'search-type', params: { type: g.type }, query: { q: result.keyword } }"
                >更多</RouterLink>
              </div>
              <ul v-if="g.type === 'title'" class="titles">
                <li v-for="a in g.data.list" :key="a.id">
                  <RouterLink class="title-link" :to="`/article/${encodeURIComponent(a.title)}`">
                    <HighlightText class="title-text" :text="a.title" :keyword="result.keyword" />
                    <span class="date">{{ formatDate(a.date) }}</span>
                  </RouterLink>
                </li>
              </ul>
              <SearchNameList v-else-if="!g.countOnly" :items="g.data.list" :keyword="result.keyword" :type="g.type" />
            </section>
          </template>
        </div>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
/* 铺满视口以接住卡片外的点击，卡片位置由内边距决定 */
.search-dialog {
  --top: calc(56px + 2rem); /* 顶栏高度 + 间距 */

  position: fixed;
  inset: 0;
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  margin: 0;
  padding: var(--top) 1rem 0;
  color: var(--text);
  background: none;
  border: none;
  overflow: visible;
  /* 点空白处时不要整屏闪一下点按高亮 */
  -webkit-tap-highlight-color: transparent;
}

.search-dialog::backdrop {
  background: rgba(0, 0, 0, 0.35);
}

/*
 * 进出场：淡入淡出，卡片同时从上方轻微滑入；进场 0.16s，退场 0.12s。
 * 默认规则是关闭态兼退场参数，[open] 是打开态兼进场参数，@starting-style 是进场起点。
 * display / overlay 需 allow-discrete 才会等退场播完再隐藏；不支持的浏览器直接显隐，不影响使用。
 */
.search-dialog,
.search-dialog::backdrop {
  opacity: 0;
  transition: opacity 0.12s ease-in, display 0.12s, overlay 0.12s;
  transition-behavior: allow-discrete;
}

.search-dialog[open],
.search-dialog[open]::backdrop {
  opacity: 1;
  transition-duration: 0.16s;
  transition-timing-function: ease-out;
}

.search-dialog .box {
  transform: translateY(-10px) scale(0.98);
  transition: transform 0.12s ease-in;
}

.search-dialog[open] .box {
  transform: none;
  transition: transform 0.16s ease-out;
}

@starting-style {
  .search-dialog[open],
  .search-dialog[open]::backdrop {
    opacity: 0;
  }

  .search-dialog[open] .box {
    transform: translateY(-10px) scale(0.98);
  }
}

/* 退场期间浮层仍铺满视口，不要挡住页面点击 */
.search-dialog:not([open]) {
  pointer-events: none;
}

/*
 * 浮层打开时锁住页面滚动；html 有 scrollbar-gutter: stable，不会引起左右跳动。
 * 但预留的滚动条槽位不在遮罩范围内、只露出 html 的底色，故把它调成与遮罩后一致的暗色，
 * 再由 body 补回原底色，避免页面区域被压暗两次。
 */
:global(html:has(dialog.search-dialog[open])) {
  overflow: hidden;
  background: color-mix(in srgb, var(--bg), #000 35%);
}

:global(html:has(dialog.search-dialog[open]) body) {
  background: var(--bg);
}

/* 输入框与结果区同属一张卡片，结果过多时只在结果区内滚动 */
.box {
  display: flex;
  flex-direction: column;
  max-width: 640px;
  margin: 0 auto;
  max-height: calc(100vh - var(--top) - 1rem);
  max-height: calc(100dvh - var(--top) - 1rem);
  background: var(--bg-search);
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  box-shadow: 0 8px 32px var(--shadow);
  overflow: hidden;
}

.input-row {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0.75rem;
  padding: 0 1rem;
}

/* 字号不小于 16px，否则 iOS 聚焦时会放大页面 */
.input {
  flex: 1;
  min-width: 0;
  padding: 0.9rem 0;
  font-family: var(--font-serif);
  font-size: var(--fs-lg);
  color: var(--text);
  background: none;
  border: none;
  outline: none;
}

.input::placeholder {
  color: var(--text-muted);
}

.submit {
  display: flex;
  flex: none;
  align-items: center;
  padding: 0.4rem 0.7rem;
  color: var(--btn-active-text);
  background: var(--btn-active-bg);
  border: none;
  border-radius: 4px;
  cursor: pointer;
  transition: color 0.2s ease, background 0.2s ease;
}

.submit:hover {
  background: var(--accent-hover);
}

.submit:disabled {
  color: var(--text-disabled);
  background: var(--bg-chip);
  cursor: default;
}

.panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-top: 1px solid var(--border);
}

.results {
  min-height: 0;
  padding: 1rem;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.group + .group {
  margin-top: 1.25rem;
}

.group-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
}

/* 正文一类只有标题行，下方没有列表，不留间距 */
.group-head:not(:last-child) {
  margin-bottom: 0.5rem;
}

.group-title {
  font-family: var(--font-serif);
  font-size: var(--fs-md);
  font-weight: 600;
  color: var(--text-muted);
}

.more {
  font-family: var(--font-serif);
  flex: none;
  font-size: var(--fs-sm);
  color: var(--text-secondary);
  text-decoration: none;
  transition: color 0.2s ease;
}

.more:hover {
  color: var(--accent);
}

.titles {
  list-style: none;
}

/* 左右伸出一段，悬停底色比文字宽，而文字仍与小标题左对齐 */
.title-link {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  margin: 0 -0.5rem;
  padding: 0.45rem 0.5rem;
  color: var(--text);
  border-radius: 4px;
  text-decoration: none;
  transition: color 0.2s ease, background 0.2s ease;
}

.title-link:hover {
  color: var(--accent);
  background: var(--accent-soft);
}

.title-text {
  font-family: var(--font-serif);
  font-weight: 500;
  min-width: 0;
  overflow-wrap: anywhere;
}

.date {
  font-family: var(--font-serif);
  flex: none;
  font-size: var(--fs-sm);
  color: var(--text-hint);
}

.hint {
  padding: 1rem 0;
  color: var(--text-hint);
  text-align: center;
}

.hint.error {
  color: var(--error);
}

/* 内层滚动区会裁掉外扩的焦点框，故向内画 */
.title-link:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

@media (max-width: 480px) {
  .search-dialog {
    --top: calc(56px + 0.75rem);

    padding-inline: 0.75rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .search-dialog,
  .search-dialog::backdrop,
  .search-dialog .box,
  .search-dialog[open] .box {
    transition: none;
  }
}
</style>
