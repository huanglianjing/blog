<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import hljs from 'highlight.js/lib/common'
import dockerfile from 'highlight.js/lib/languages/dockerfile'
import pgsql from 'highlight.js/lib/languages/pgsql'
import properties from 'highlight.js/lib/languages/properties'
import protobuf from 'highlight.js/lib/languages/protobuf'
// 浅色为基线主题，深色主题的选择器带 html[data-theme='dark'] 前缀覆盖其上。
import 'highlight.js/styles/vs.css'
import '../assets/hljs-dark.css'
import { formatDate } from '../date'
import { renderMermaid } from '../mermaid'
import { INTERRUPT_EVENTS, isScrolling, smoothScrollTo, stopScroll } from '../smoothScroll'
import { theme } from '../theme'

// common 只含常用语言，文章里用到的其余语言在此补充（pgsql 自带别名 postgresql）。
// highlight.js 没有 redis、cypher 的语法，这两种按纯文本显示。
hljs.registerLanguage('dockerfile', dockerfile)
hljs.registerLanguage('pgsql', pgsql)
hljs.registerLanguage('properties', properties)
hljs.registerLanguage('protobuf', protobuf)
// MySQL、SQLite 没有单独的语法，按通用 SQL 高亮。
hljs.registerAliases(['mysql', 'sqlite'], { languageName: 'sql' })

const route = useRoute()

const detail = ref(null)
const loading = ref(false)
const error = ref('')
const bodyRef = ref(null)
const toc = ref([])
const activeHeadingId = ref('')
const showBackTop = ref(false)
// 窄屏下目录收进右侧抽屉，由 tocOpen 控制展开；宽屏目录常驻，不受它影响。
const tocOpen = ref(false)
const tocRef = ref(null)
const tocButtonRef = ref(null)
const tocListRef = ref(null)
// 当前章节左侧竖线的位置与高度（px），见 updateTocIndicator；为 null 时不渲染。
const tocIndicator = ref(null)
// 目录按钮距视口顶部的距离，见 updateTocButtonTop。
const tocButtonTop = ref(0)

let headingElements = []
let scrollFrame = 0
// 跳转的目标标题，用户自行操作前一直保持对齐，见 keepTargetAligned。
let targetHeading = null

// 超过这个行数的代码块只展示这么多行的高度，其余在代码块内部滚动查看。
const VISIBLE_MAX_LINES = 30

// 代码是否自动换行，全站共用并记在 localStorage，默认不换行。
const WRAP_KEY = 'code-wrap'
let codeWrap = readCodeWrap()

function readCodeWrap() {
  try {
    return localStorage.getItem(WRAP_KEY) === '1'
  } catch {
    return false
  }
}

function saveCodeWrap() {
  try {
    localStorage.setItem(WRAP_KEY, codeWrap ? '1' : '0')
  } catch {
    // 存储不可用时仅在当前页面生效。
  }
}

// 代码块右上角显示的语言名，键为 markdown 里标注的语言；未登记的按原文显示。
const LANG_NAMES = {
  assembly: 'Assembly',
  bash: 'Bash',
  c: 'C',
  cpp: 'C++',
  css: 'CSS',
  cypher: 'Cypher',
  dockerfile: 'Dockerfile',
  go: 'Go',
  html: 'HTML',
  ini: 'INI',
  java: 'Java',
  javascript: 'JavaScript',
  json: 'JSON',
  lua: 'Lua',
  makefile: 'Makefile',
  markdown: 'Markdown',
  mysql: 'MySQL',
  postgresql: 'PostgreSQL',
  properties: 'Properties',
  protobuf: 'Protobuf',
  python: 'Python',
  redis: 'Redis',
  shell: 'Shell',
  sql: 'SQL',
  sqlite: 'SQLite',
  toml: 'TOML',
  typescript: 'TypeScript',
  xml: 'XML',
  yaml: 'YAML',
}

// 复制按钮的两个图标：默认双层方框，复制成功后切换为对勾（由 .copied 控制显隐）。
const COPY_ICON_SVG = `
<svg class="code-btn-icon icon-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect x="8" y="8" width="14" height="14" rx="2" />
  <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
</svg>`
const CHECK_ICON_SVG = `
<svg class="code-btn-icon icon-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M20 6 9 17l-5-5" />
</svg>`

// 换行按钮的两个图标，表示当前状态：不换行为箭头穿过边界线，自动换行为到边界折返（由 .wrap 控制显隐）。
const NOWRAP_ICON_SVG = `
<svg class="code-btn-icon icon-nowrap" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M2 12h20M18 8l4 4-4 4M12 3v4M12 17v4" />
</svg>`
const WRAP_ICON_SVG = `
<svg class="code-btn-icon icon-wrap" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M21 3v18M3 8h8a4 4 0 0 1 0 8H3M6 13l-3 3 3 3" />
</svg>`

async function fetchDetail(title) {
  stopScroll()
  clearTargetHeading()
  loading.value = true
  error.value = ''
  detail.value = null
  toc.value = []
  tocOpen.value = false
  activeHeadingId.value = ''
  headingElements = []
  codeResizeObserver.disconnect()
  try {
    const resp = await fetch(`/api/article/detail?title=${encodeURIComponent(title)}`)
    const data = await resp.json()
    if (data.code !== 0) {
      throw new Error(data.msg || '请求失败')
    }
    detail.value = data.data
    // 先结束 loading，让正文（v-else-if）渲染进 DOM，再提取标题生成目录。
    loading.value = false
    await nextTick()
    buildToc()
    enhanceCodeBlocks()
    // mermaid 块不走代码块增强，单独渲染成图（异步加载，失败时保留代码块）
    renderMermaid(bodyRef.value)
  } catch (e) {
    error.value = e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

// 从渲染后的正文中提取各级标题，生成目录。
function buildToc() {
  if (!bodyRef.value) return
  const headings = bodyRef.value.querySelectorAll('h1, h2, h3, h4, h5, h6')
  const items = []
  headings.forEach((el, i) => {
    // 标题若无 id，补一个以便锚点跳转。
    if (!el.id) el.id = `heading-${i}`
    items.push({
      id: el.id,
      text: el.textContent.trim(),
      level: Number(el.tagName.slice(1)),
    })
  })
  toc.value = items
  headingElements = Array.from(headings)
  updateTocButtonTop()
  updateActiveHeading()

  // 支持直接访问带有 #heading 的文章链接。
  if (route.hash) {
    let id = route.hash.slice(1)
    try {
      id = decodeURIComponent(id)
    } catch {
      // hash 不是合法的 URI 编码时，直接使用原值查找。
    }
    nextTick(() => scrollTo(id, false))
  }
}

// 为正文中的每个代码块添加语法高亮、行号、语言标签、换行和复制按钮。
function enhanceCodeBlocks() {
  if (!bodyRef.value) return
  const blocks = bodyRef.value.querySelectorAll('pre')
  blocks.forEach((pre) => {
    // 避免重复包裹（例如同一文章多次调用）。
    if (pre.parentElement?.classList.contains('code-block')) return
    // mermaid 块由 renderMermaid 替换成 svg，不需要高亮 / 行号 / 复制按钮。
    if (pre.querySelector('code.language-mermaid')) return

    const code = pre.querySelector('code')
    // 从 code 的 class="language-xxx" 中解析语言名。
    let lang = ''
    if (code) {
      const cls = [...code.classList].find((c) => c.startsWith('language-'))
      if (cls) lang = cls.slice('language-'.length)
    }

    const original = (code ?? pre).textContent

    // 语法高亮：只按 markdown 中明确标注的语言高亮。
    if (code) {
      if (lang && hljs.getLanguage(lang)) {
        try {
          code.innerHTML = hljs.highlight(original, { language: lang }).value
          code.classList.add('hljs')
        } catch {
          // 高亮失败时保留原始文本，不影响展示。
        }
      } else {
        code.classList.add('hljs')
      }

      // 行号列：独立于代码，内容由 layoutCodeBlocks 按当前是否换行填入。
      const gutter = document.createElement('span')
      gutter.className = 'code-gutter'
      gutter.setAttribute('aria-hidden', 'true')
      pre.insertBefore(gutter, code)
    }

    // 用一个容器包裹 pre，语言标签和按钮浮在容器右上角，不随代码滚动。
    const wrapper = document.createElement('div')
    wrapper.className = 'code-block'
    wrapper.style.setProperty('--visible-lines', VISIBLE_MAX_LINES)

    const bar = document.createElement('div')
    bar.className = 'code-bar'

    if (lang) {
      const label = document.createElement('span')
      label.className = 'code-lang'
      label.textContent = LANG_NAMES[lang.toLowerCase()] ?? lang
      bar.appendChild(label)
    }

    if (code) {
      const wrapBtn = document.createElement('button')
      wrapBtn.type = 'button'
      wrapBtn.className = 'code-btn code-wrap'
      wrapBtn.setAttribute('aria-label', '自动换行')
      wrapBtn.innerHTML = NOWRAP_ICON_SVG + WRAP_ICON_SVG
      bar.appendChild(wrapBtn)
    }

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'code-btn code-copy'
    btn.title = '复制'
    btn.setAttribute('aria-label', '复制代码')
    btn.innerHTML = COPY_ICON_SVG + CHECK_ICON_SVG

    bar.appendChild(btn)

    pre.parentNode.insertBefore(wrapper, pre)
    wrapper.append(bar, pre)
  })

  const wrappers = [...bodyRef.value.querySelectorAll('.code-block')]
  layoutCodeBlocks(wrappers)
  wrappers.forEach((wrapper) => codeResizeObserver.observe(wrapper.querySelector('pre')))
}

// 测出自动换行后每个逻辑行各占几行，写入各项的 rows：在代码内临时放一份同宽的纯文本副本，
// 每个逻辑行一个块，量完即删。写 DOM 与读布局分批进行，免得每个代码块都触发一次整页重排。
function measureLineRows(items) {
  const widths = items.map(({ code }) => code.getBoundingClientRect().width)
  const mirrors = items.map(({ code, lines }, i) => {
    const mirror = document.createElement('div')
    mirror.style.cssText = 'position: absolute; visibility: hidden'
    mirror.style.width = `${widths[i]}px`
    lines.forEach((line) => {
      const el = document.createElement('div')
      el.textContent = line
      mirror.appendChild(el)
    })
    code.appendChild(mirror)
    return mirror
  })
  items.forEach((item, i) => {
    const lineHeight = parseFloat(getComputedStyle(item.code).lineHeight)
    item.rows = Array.from(mirrors[i].children, (el) =>
      Math.max(1, Math.round(el.getBoundingClientRect().height / lineHeight)),
    )
  })
  mirrors.forEach((mirror) => mirror.remove())
}

// 填写行号：一个逻辑行占几行就跟几个换行符，折出来的行留空。
// 末尾的换行符自身不成行，所以最后一个逻辑行也要写满，行号列和竖线才能延伸到底。
function fillGutter({ gutter, rows }) {
  const text = rows.map((n, i) => i + 1 + '\n'.repeat(n)).join('')
  if (gutter.textContent !== text) gutter.textContent = text
}

// 按代码实际显示的行数决定是否限高。
function updateTall({ block, pre, rows }) {
  const tall = rows.reduce((a, b) => a + b, 0) > VISIBLE_MAX_LINES
  block.classList.toggle('tall', tall)
  if (tall) {
    // 可聚焦后才能用键盘滚动。
    pre.tabIndex = 0
  } else {
    pre.removeAttribute('tabindex')
  }
}

// 各代码块上次排版后的宽度，宽度不变就不必重排。除外宽外还计入滚动条和内边距，
// 例如只改变窗口高度时，外宽不变，但竖向滚动条的出现或消失会改变折行位置。
const layoutWidths = new WeakMap()

function widthKey(pre) {
  return [pre.getBoundingClientRect().width, pre.clientWidth, getComputedStyle(pre).paddingRight].join()
}

// 按全站的换行设置排版代码块：填写行号、决定是否限高。不换行也放得下的代码块没有换行按钮，也不受设置影响。
function layoutCodeBlocks(blocks) {
  const items = blocks.flatMap((block) => {
    const pre = block.querySelector('pre')
    const code = pre.querySelector('code')
    if (!code) return []
    return {
      block,
      pre,
      code,
      gutter: pre.querySelector('.code-gutter'),
      wrapBtn: block.querySelector('.code-wrap'),
      lines: code.textContent.replace(/\n$/, '').split('\n'),
      // 测量途中会取消限高、使滚动位置归零，先记下再恢复。
      scrollTop: pre.scrollTop,
    }
  })

  // 先一律按不换行排版，看是否需要横向滚动。
  items.forEach((item) => {
    item.block.classList.remove('wrap')
    item.wrapBtn.hidden = true
    item.rows = item.lines.map(() => 1)
    fillGutter(item)
    updateTall(item)
  })
  items.forEach((item) => {
    item.overflow = item.pre.scrollWidth > item.pre.clientWidth
  })
  items.forEach(({ wrapBtn, overflow }) => {
    wrapBtn.hidden = !overflow
    wrapBtn.title = codeWrap ? '关闭自动换行' : '开启自动换行'
    wrapBtn.setAttribute('aria-pressed', String(codeWrap))
  })
  if (codeWrap) wrapLines(items.filter((item) => item.overflow))
  items.forEach(({ pre }) => layoutWidths.set(pre, widthKey(pre)))
}

// 把代码块改为自动换行，并按折行后的行数对齐行号、决定是否限高。
function wrapLines(wrapped) {
  // 先按不限高测量：限高后的竖向滚动条会占去宽度，行数恰在临界处时会误判。
  wrapped.forEach(({ block }) => {
    block.classList.add('wrap')
    block.classList.remove('tall')
  })
  measureLineRows(wrapped)
  wrapped.forEach((item) => {
    updateTall(item)
    fillGutter(item)
  })
  // 限高或行数变多都可能带出滚动条、使代码变窄，故在最终高度下再量一次。
  measureLineRows(wrapped)
  wrapped.forEach(fillGutter)
  wrapped.forEach(({ pre, scrollTop }) => {
    pre.scrollTop = scrollTop
  })
}

// 代码可用宽度变化（缩放窗口、转屏）时，是否需要换行按钮、在何处折行都会改变，需重新排版。
const codeResizeObserver = new ResizeObserver((entries) => {
  // 只看宽度，忽略排版自身引起的高度变化。
  const changed = entries
    .map(({ target }) => target)
    .filter((pre) => layoutWidths.get(pre) !== widthKey(pre))
  if (changed.length) layoutCodeBlocks(changed.map((pre) => pre.parentElement))
})

// 切换全站的自动换行设置，对所有代码块生效。
function toggleWrap(btn) {
  codeWrap = !codeWrap
  saveCodeWrap()
  const top = btn.getBoundingClientRect().top
  layoutCodeBlocks([...bodyRef.value.querySelectorAll('.code-block')])
  // 上方的代码块也会变高或变矮，补上差值，让点击的按钮留在原处。
  window.scrollBy(0, btn.getBoundingClientRect().top - top)
}

// 代码块按钮的点击处理（事件委托）：切换换行，或把代码写入剪贴板。
async function handleCodeClick(e) {
  const wrapBtn = e.target.closest('.code-wrap')
  if (wrapBtn) {
    toggleWrap(wrapBtn)
    return
  }

  const btn = e.target.closest('.code-copy')
  if (!btn) return
  const pre = btn.closest('.code-block')?.querySelector('pre')
  if (!pre) return

  // 只取 code 的文本，排除行号列（.code-gutter）。
  const text = (pre.querySelector('code') ?? pre).textContent
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // 剪贴板 API 不可用时降级到 execCommand。
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    try {
      document.execCommand('copy')
    } catch {
      // 忽略失败。
    }
    document.body.removeChild(ta)
  }

  btn.title = '已复制'
  btn.setAttribute('aria-label', '已复制')
  btn.classList.add('copied')
  window.setTimeout(() => {
    btn.title = '复制'
    btn.setAttribute('aria-label', '复制代码')
    btn.classList.remove('copied')
  }, 1500)
}

// 标题滚动到位时的页面纵向位置，与 scrollIntoView 一致，扣除为吸顶栏预留的 scroll-margin-top。
function headingScrollTop(el) {
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0
  return el.getBoundingClientRect().top + window.scrollY - margin
}

function clearTargetHeading() {
  targetHeading = null
}

// 到达目标标题后，上方的图片、mermaid 图可能才加载完并把标题推走，正文高度变化时重新对齐。
// 滚动途中不处理，smoothScrollTo 自己会逐帧更新终点。
function keepTargetAligned() {
  if (!targetHeading || isScrolling()) return
  window.scrollTo(0, headingScrollTop(targetHeading))
}

const bodyResizeObserver = new ResizeObserver(() => {
  keepTargetAligned()
  // 宋体加载完替换回退字体后，标题折行可能变化，正文起点随之移动。
  updateTocButtonTop()
})
watch(bodyRef, (el) => {
  bodyResizeObserver.disconnect()
  if (el) bodyResizeObserver.observe(el)
})

// 点击目录项，平滑滚动到对应标题。
function scrollTo(id, smooth = true) {
  const el = document.getElementById(id)
  if (!el) return

  targetHeading = el
  if (smooth) {
    // 不在此处预先高亮目标：滚动途中 updateActiveHeading 会按实际位置改回去，目录项会闪一下加粗。
    smoothScrollTo(() => headingScrollTop(el))
  } else {
    activeHeadingId.value = id
    el.scrollIntoView({ block: 'start' })
  }
  window.history.replaceState(null, '', `#${encodeURIComponent(id)}`)
}

// 目录按钮固定在「页面处于最顶时正文起点」稍下方；标题、标签折几行因文章和屏宽而异，故实测。
function updateTocButtonTop() {
  if (!bodyRef.value) return
  tocButtonTop.value = bodyRef.value.getBoundingClientRect().top + window.scrollY
}

// 展开目录抽屉，并把当前章节滚到抽屉中部，长目录不必从头找。
async function openToc() {
  tocOpen.value = true
  await nextTick()
  const el = tocRef.value
  if (!el) return
  el.focus({ preventScroll: true })
  const active = el.querySelector('a.active')
  if (active) el.scrollTop = active.offsetTop - el.clientHeight / 2
}

// 收起目录抽屉，焦点还给目录按钮；宽屏下抽屉未展开，什么也不做。
function closeToc() {
  if (!tocOpen.value) return
  tocOpen.value = false
  tocButtonRef.value?.focus({ preventScroll: true })
}

function onTocItemClick(id) {
  closeToc()
  scrollTo(id)
}

// 根据滚动位置高亮当前章节。用 requestAnimationFrame 限制滚动事件的计算频率。
function updateActiveHeading() {
  if (!headingElements.length) return

  const headerOffset = 96
  let current = headingElements[0]
  for (const heading of headingElements) {
    if (heading.getBoundingClientRect().top > headerOffset) break
    current = heading
  }
  activeHeadingId.value = current.id
}

// 让竖线对齐当前目录项，位移动画由 CSS transition 完成。
function updateTocIndicator() {
  const active = tocListRef.value?.querySelector('a.active')
  tocIndicator.value = active ? { top: active.offsetTop, height: active.offsetHeight } : null
}

// 屏宽变化、长标题折行都会改变目录项的位置，需重新对齐。
const tocResizeObserver = new ResizeObserver(updateTocIndicator)
watch(tocListRef, (el) => {
  tocResizeObserver.disconnect()
  if (el) tocResizeObserver.observe(el)
})
// 等 active 类名更新到 DOM 后再测量。
watch([activeHeadingId, toc], updateTocIndicator, { flush: 'post' })

function handleScroll() {
  if (scrollFrame) return
  scrollFrame = window.requestAnimationFrame(() => {
    updateActiveHeading()
    // 向下滚动超过一屏时展示回到顶部按钮。
    showBackTop.value = window.scrollY > window.innerHeight
    scrollFrame = 0
  })
}

// 平滑滚动回页面顶部。
function scrollToTop() {
  clearTargetHeading()
  smoothScrollTo(() => 0)
}

window.addEventListener('scroll', handleScroll, { passive: true })
window.addEventListener('resize', updateTocButtonTop)
// 用户一有操作就不再校正位置，避免与其抢滚动条。
INTERRUPT_EVENTS.forEach((e) => window.addEventListener(e, clearTargetHeading, { passive: true }))

onBeforeUnmount(() => {
  codeResizeObserver.disconnect()
  stopScroll()
  tocResizeObserver.disconnect()
  bodyResizeObserver.disconnect()
  INTERRUPT_EVENTS.forEach((e) => window.removeEventListener(e, clearTargetHeading))
  window.removeEventListener('scroll', handleScroll)
  window.removeEventListener('resize', updateTocButtonTop)
  if (scrollFrame) window.cancelAnimationFrame(scrollFrame)
})

// 路由参数变化时（含首次进入）重新加载。
watch(
  () => route.params.title,
  (title) => {
    if (title) fetchDetail(title)
  },
  { immediate: true },
)

// mermaid 的配色是渲染时烧进 svg 的，主题切换后必须用原始源码重画一遍。
watch(theme, () => renderMermaid(bodyRef.value))
</script>

<template>
  <main class="page">
    <div class="layout">
      <div class="content">
        <p v-if="loading" class="hint">加载中…</p>
        <p v-else-if="error" class="hint error">{{ error }}</p>

        <article v-else-if="detail">
          <h1 class="title">{{ detail.title }}</h1>
          <div class="meta">
            <span class="date">{{ formatDate(detail.date) }}</span>
            <RouterLink
              v-if="detail.category_name"
              class="category"
              :to="`/category/${encodeURIComponent(detail.category_name)}`"
            >{{ detail.category_name }}</RouterLink>
            <RouterLink
              v-for="tag in detail.tags"
              :key="tag"
              class="tag"
              :to="`/tag/${encodeURIComponent(tag)}`"
            >{{ tag }}</RouterLink>
          </div>
          <div ref="bodyRef" class="body" v-html="detail.content" @click="handleCodeClick"></div>
        </article>
      </div>

      <!-- 窄屏抽屉的遮罩：盖住左侧露出的正文，点击即收起，并拦住滚动以免正文跟着动 -->
      <Transition name="fade">
        <div
          v-if="tocOpen"
          class="toc-mask"
          aria-hidden="true"
          @click="closeToc"
          @touchmove.prevent
          @wheel.prevent
        ></div>
      </Transition>

      <aside
        v-if="toc.length"
        id="article-toc"
        ref="tocRef"
        class="toc"
        :class="{ open: tocOpen }"
        tabindex="-1"
        @keydown.esc="closeToc"
      >
        <nav class="toc-inner" aria-label="文章目录">
          <p class="toc-title">目录</p>
          <ul ref="tocListRef" class="toc-list">
            <li
              v-if="tocIndicator"
              class="toc-indicator"
              aria-hidden="true"
              :style="{
                height: `${tocIndicator.height}px`,
                transform: `translateY(${tocIndicator.top}px)`,
              }"
            ></li>
            <li
              v-for="item in toc"
              :key="item.id"
              :class="`toc-item toc-level-${item.level}`"
            >
              <a
                :href="`#${encodeURIComponent(item.id)}`"
                :class="{ active: activeHeadingId === item.id }"
                :aria-current="activeHeadingId === item.id ? 'location' : undefined"
                :title="item.text"
                @click.prevent="onTocItemClick(item.id)"
              >{{ item.text }}</a>
            </li>
          </ul>
        </nav>
      </aside>
    </div>

    <!-- 目录按钮：仅窄屏显示，贴在屏幕右边缘 -->
    <button
      v-if="toc.length"
      ref="tocButtonRef"
      class="toc-btn"
      :style="{ '--toc-btn-top': `${tocButtonTop}px` }"
      type="button"
      aria-label="打开目录"
      aria-controls="article-toc"
      :aria-expanded="tocOpen"
      @click="openToc"
    >
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M4 6h.01M4 12h.01M4 18h.01M9 6h11M9 12h11M9 18h11" />
      </svg>
    </button>

    <Transition name="fade">
      <button
        v-if="showBackTop"
        class="back-top"
        type="button"
        aria-label="回到顶部"
        @click="scrollToTop"
      >
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 4h14M12 20V8m-5.5 5.5L12 8l5.5 5.5" />
        </svg>
      </button>
    </Transition>
  </main>
</template>

<style scoped>
.page {
  flex: 1;
  width: 100%;
  background: var(--bg);
}

/* 回到顶部按钮：固定在右下角 */
.back-top {
  position: fixed;
  right: 2rem;
  bottom: 2rem;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  padding: 0;
  color: var(--text-secondary);
  background: var(--bg-elevated);
  border: 1px solid var(--back-top-border);
  border-radius: 11px;
  box-shadow: 0 2px 6px var(--back-top-shadow);
  cursor: pointer;
  transition: color 0.18s ease, border-color 0.18s ease, background-color 0.18s ease;
}

/* 保持方钮的视觉尺寸，将点击区域扩至 44px。 */
.back-top::after {
  content: '';
  position: absolute;
  inset: -2px;
}

.back-top:hover,
.back-top:focus-visible {
  color: var(--accent);
  border-color: var(--accent);
  background: var(--bg);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@media (max-width: 900px) {
  .back-top {
    right: 1rem;
    bottom: 1rem;
  }
}

.layout {
  display: flex;
  gap: 2rem;
  max-width: var(--page-width);
  margin: 0 auto;
  padding: 2rem 1.5rem;
  align-items: flex-start;
}

.content {
  flex: 1;
  min-width: 0;
}

/* 右侧目录：随页面滚动固定 */
.toc {
  flex: 0 0 220px;
  position: sticky;
  top: 76px;
  max-height: calc(100vh - 96px);
  font-family: var(--font-serif);
  overflow-y: auto;
  outline: none; /* 只在展开抽屉时由脚本聚焦，不需要焦点框 */
}

/* 目录按钮与遮罩只用于窄屏 */
.toc-btn,
.toc-mask {
  display: none;
}

.toc-title {
  font-size: var(--fs-md);
  font-weight: 600;
  color: var(--text);
  margin: 0 0 0.75rem;
}

.toc-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border-left: 1px solid var(--border);
}

.toc-item a {
  display: block;
  padding: 0.25rem 0 0.25rem 0.75rem;
  font-size: var(--fs-sm);
  line-height: 1.4;
  color: var(--text-secondary);
  text-decoration: none;
  border-left: 2px solid transparent;
  margin-left: -1px;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color 0.2s ease;
}

/* 当前章节左侧的竖线：整个目录共用一条，切换章节时平移过去。
   纵向以 .toc 为定位基准（与 offsetTop 一致），横向不设 left，留在列表左边框处。
   .toc-list 不要设 position，否则两者的基准都会变。 */
.toc-indicator {
  position: absolute;
  top: 0;
  width: 2px;
  margin-left: -1px;
  background: var(--accent);
  pointer-events: none;
  transition: transform 0.3s ease-out, height 0.3s ease-out;
}

.toc-item a:hover {
  color: var(--accent);
}

/* 按下时加粗作为点击反馈，松开即恢复 */
.toc-item a:active {
  color: var(--accent);
  font-weight: 600;
}

/* 当前章节：文字常亮主题色，左侧竖线见 .toc-indicator */
.toc-item a.active {
  color: var(--accent);
  font-weight: 600;
}

/* 按标题级别缩进 */
.toc-level-1 a { padding-left: 0.75rem; }
.toc-level-2 a { padding-left: 1.5rem; }
.toc-level-3 a { padding-left: 2.25rem; }
.toc-level-4 a { padding-left: 3rem; }
.toc-level-5 a { padding-left: 3.75rem; }
.toc-level-6 a { padding-left: 4.5rem; }

/* 窄屏：目录变为右侧抽屉，占三分之一到二分之一宽，左侧仍能看到正文 */
@media (max-width: 900px) {
  .toc {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 40;
    /* 默认三分之一宽，有标题放不下时按最长标题拉宽，到二分之一为止，再长就换行 */
    width: max-content;
    min-width: calc(100% / 3);
    max-width: 50%;
    max-height: none;
    padding: 1.25rem 0.5rem calc(1.25rem + env(safe-area-inset-bottom)) 0.75rem;
    background: var(--bg);
    box-shadow: 0 0 16px var(--shadow);
    overscroll-behavior: contain;
    /* 收起时用 visibility 移出 Tab 顺序与无障碍树，等滑出动画结束再隐藏 */
    visibility: hidden;
    transform: translateX(calc(100% + 16px));
    transition: transform 0.25s ease, visibility 0s 0.25s;
  }

  .toc.open {
    visibility: visible;
    transform: none;
    transition: transform 0.25s ease, visibility 0s;
  }

  /* 触屏没有悬停提示可看全文，长标题改为换行；行距加大便于点按 */
  .toc-item a {
    padding-top: 0.5rem;
    padding-bottom: 0.5rem;
    font-size: var(--fs-sm);
    white-space: normal;
    overflow-wrap: anywhere;
  }

  /* 抽屉较窄，缩进收紧，把宽度留给文字 */
  .toc-level-1 a { padding-left: 0.5rem; }
  .toc-level-2 a { padding-left: 0.875rem; }
  .toc-level-3 a { padding-left: 1.25rem; }
  .toc-level-4 a { padding-left: 1.5rem; }
  .toc-level-5 a { padding-left: 1.75rem; }
  .toc-level-6 a { padding-left: 2rem; }

  .toc-mask {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 30;
    background: rgba(0, 0, 0, 0.25);
  }

  /* 贴边的窄条，尽量少遮正文 */
  .toc-btn {
    position: fixed;
    /* 标题极长或横屏时封顶在半屏，免得按钮掉出视口 */
    top: min(var(--toc-btn-top), 50vh);
    right: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 44px;
    padding: 0;
    color: var(--text-secondary);
    background: var(--bg-elevated);
    border: 1px solid var(--back-top-border);
    border-right: none;
    border-radius: 11px 0 0 11px;
    box-shadow: 0 2px 6px var(--back-top-shadow);
    cursor: pointer;
    transition: color 0.18s ease, border-color 0.18s ease;
  }

  /* 点击区向左扩出一截，窄条也好按 */
  .toc-btn::after {
    content: '';
    position: absolute;
    inset: -2px 0 -2px -10px;
  }

  .toc-btn:hover,
  .toc-btn:focus-visible {
    color: var(--accent);
    border-color: var(--accent);
  }
}

@media (prefers-reduced-motion: reduce) {
  .toc-indicator {
    transition: none;
  }
}

@media (max-width: 900px) and (prefers-reduced-motion: reduce) {
  .toc,
  .toc.open {
    transition: none;
  }
}

.hint {
  color: var(--text-hint);
  text-align: center;
  padding: 2rem 0;
}

.hint.error {
  color: var(--error);
}

/* 限制行宽：正文 18px 时一行约 44 个汉字。有目录时正文本就这么宽，主要约束没有目录的文章。 */
article {
  max-width: 50rem;
}

.title {
  font-family: var(--font-serif);
  font-size: clamp(1.75rem, 4vw, 2.5rem);
  font-weight: 600;
  line-height: 1.24;
  letter-spacing: -0.01em;
  -webkit-font-smoothing: antialiased;
  overflow-wrap: anywhere;
  color: var(--text-title);
  margin: 0 0 1.25rem;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding-bottom: 1rem;
  margin-bottom: 1.5rem;
  border-bottom: 1px solid var(--border);
  font-size: var(--fs-sm);
}

.date {
  font-family: var(--font-serif);
  color: var(--text-hint);
}

.category,
.tag {
  font-family: var(--font-serif);
  font-size: var(--fs-md);
  font-weight: 500;
}

.category {
  color: var(--category-text);
  background: var(--category-bg);
  padding: 0.1rem 0.5rem;
  border-radius: 3px;
  text-decoration: none;
  transition: background 0.2s ease;
}

.category:hover {
  background: var(--category-bg-hover);
}

.tag {
  color: var(--text-chip);
  background: var(--bg-chip);
  padding: 0.1rem 0.5rem;
  border-radius: 3px;
  text-decoration: none;
  transition: color 0.2s ease, background 0.2s ease;
}

.tag:hover {
  color: var(--accent);
  background: var(--accent-soft);
}

/* 正文样式：v-html 内容不受 scoped 约束，用 :deep() 命中 */
.body {
  color: var(--text);
  font-family: var(--font-serif);
  font-size: 1.125rem;
  line-height: 1.95;
  /* 仅 macOS 有效，会让笔画变细：只用于大字号的文章标题与正文，列表等小字用了会看不清 */
  -webkit-font-smoothing: antialiased;
  /* 长链接 / 长单词允许断行，避免撑破视口 */
  overflow-wrap: break-word;
  word-break: break-word;
}

.body :deep(h1),
.body :deep(h2),
.body :deep(h3),
.body :deep(h4),
.body :deep(h5),
.body :deep(h6) {
  margin: 2em 0 0.5em;
  line-height: 1.35;
  scroll-margin-top: 76px;
}

/* 正文的章节从 h1 开始，h1 始终小于文章标题。字号与字重一起逐级递减，相邻两级至少有一项不同；
   h1～h4 在视口 1000px 及以上取最大值，往下随宽度收窄到最小值 */
.body :deep(h1) {
  font-size: clamp(1.625rem, 3.2vw, 2rem);
  font-weight: 800;
}

.body :deep(h2) {
  font-size: clamp(1.4375rem, 2.7vw, 1.6875rem);
  font-weight: 700;
}

.body :deep(h3) {
  font-size: clamp(1.25rem, 2.3vw, 1.4375rem);
  font-weight: 600;
}

.body :deep(h4) {
  font-size: clamp(1.125rem, 2vw, 1.25rem);
  font-weight: 600;
}

.body :deep(h5) {
  font-size: 1.125rem;
  font-weight: 500;
}

.body :deep(h6) {
  font-size: 1rem;
  font-weight: 500;
}

/* 正文开头的元素不再叠加上外边距，与 .meta 的间距由后者决定 */
.body :deep(> :first-child) {
  margin-top: 0;
}

.body :deep(p) {
  margin: 1.2em 0;
}

/* 标题上松下紧，靠间距看出归属：紧随其后的元素不带上外边距，否则会把标题的下间距撑开。
   代码块等的选择器优先级更高，故用 !important。 */
.body :deep(:is(h1, h2, h3, h4, h5, h6) + :not(h1, h2, h3, h4, h5, h6)) {
  margin-top: 0 !important;
}

/* 标题紧跟标题（如章标题后直接是节标题）时收紧，免得像两个不相干的章节 */
.body :deep(:is(h1, h2, h3, h4, h5, h6) + :is(h1, h2, h3, h4, h5, h6)) {
  margin-top: 0.75em;
}

.body :deep(blockquote) {
  margin: 1.2em 0;
  padding-left: 1em;
  color: var(--text-secondary);
  border-left: 3px solid var(--border-strong);
}

/* 引用块首尾不留段落外边距，竖线与文字等高 */
.body :deep(blockquote > :first-child) {
  margin-top: 0;
}

.body :deep(blockquote > :last-child) {
  margin-bottom: 0;
}

/* 正文链接平时只靠颜色区分、hover 才加下划线，免得裸链接多时满屏下划线；断行由 .body 负责。 */
.body :deep(a) {
  color: var(--link);
  text-decoration: none;
}

.body :deep(a:hover) {
  color: var(--link-hover);
  text-decoration: underline;
}

/* 图片链接（[![](图)](地址)）不需要文字色与下划线 */
.body :deep(a:has(> img)) {
  text-decoration: none;
}

/* 全局 reset 清掉了 ul / ol 的 padding-left，补回来嵌套列表才有缩进（用 padding 让项目符号一起缩进）。 */
.body :deep(ul),
.body :deep(ol) {
  margin: 0.75rem 0;
  padding-left: 1.75rem;
}

/* 嵌套列表紧贴父项，不再重复上下外边距 */
.body :deep(li > ul),
.body :deep(li > ol) {
  margin: 0.25rem 0;
}

.body :deep(li) {
  margin: 0.25rem 0;
}

/* 列表项内的段落（松散列表）不额外拉开行距 */
.body :deep(li > p) {
  margin: 0.25rem 0;
}

.body :deep(pre) {
  background: var(--bg-code);
  /* 底色与页面背景接近，用与表格相同的框线颜色勾出边界 */
  border: 1px solid var(--border-strong);
  padding: 1rem;
  border-radius: 6px;
  overflow-x: auto;
  tab-size: 4;
  /* 代码不随正文放大 */
  font-size: 1rem;
  line-height: 1.6;
}

.body :deep(code) {
  /* 代码按原样显示，不在中英文之间补空隙，以免等宽对齐错位 */
  text-autospace: no-autospace;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.9em;
}

/* 行内代码：灰底描边圆角，与代码块区分（pre 内的 code 由 pre 提供背景） */
.body :deep(:not(pre) > code) {
  /* 等宽字体的小写字母比宋体高，缩小一档才与正文视觉等大 */
  font-size: 0.85em;
  background: var(--bg-inline-code);
  border: 1px solid var(--border-inline-code);
  padding: 0.15em 0.4em;
  border-radius: 4px;
  overflow-wrap: anywhere;
}

/* hljs 高亮后的代码块：去掉 hljs 主题自带的内边距/背景，沿用本站样式 */
.body :deep(pre code.hljs) {
  display: block;
  padding: 0;
  background: transparent;
  overflow: visible;
}

/* 代码块内部用 flex 布局：左侧行号列 + 右侧代码 */
.body :deep(.code-block pre) {
  display: flex;
  /* 限高时行号列仍按全部行数撑开，不被压到可见高度，否则底色只盖住前面的行 */
  align-items: flex-start;
}

/* 左侧内边距交给行号列，横向滚动时代码才不会从行号左边露出来 */
.body :deep(.code-block pre:has(> .code-gutter)) {
  padding-left: 0;
}

/* 行号列：不换行、不可选中，随代码等高对齐；横向滚动时固定在左侧，用底色盖住经过的代码 */
.body :deep(.code-gutter) {
  position: sticky;
  left: 0;
  flex: 0 0 auto;
  padding-left: 1rem;
  background: var(--bg-code);
  /* 向左多盖 1px，页面缩放时左边缘才不会透出代码的残影 */
  box-shadow: -1px 0 var(--bg-code);
  padding-right: 1rem;
  margin-right: 1rem;
  border-right: 1px solid var(--gutter-border);
  color: var(--gutter-text);
  text-align: right;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.9em;
  white-space: pre;
  user-select: none;
  -webkit-user-select: none;
}

.body :deep(.code-block pre code) {
  flex: 1 1 auto;
}

/* 自动换行：优先在空白处折行，放不下的长串在任意处断开；缩进保留 */
.body :deep(.code-block.wrap pre code) {
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

/* 代码块容器：pre + 浮在右上角的语言和按钮，边框和圆角由容器统一提供 */
.body :deep(.code-block) {
  position: relative;
  margin: 0.75rem 0;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  overflow: hidden;
}

.body :deep(.code-block) pre {
  margin: 0;
  padding-top: 0.625rem;
  padding-bottom: 0.625rem;
  border: none;
  border-radius: 0;
}

/* 限高：行数 × 代码字号（pre 的 0.9 倍）× 行高。上下内边距不计入，
   底部会露出下一行的上半截，提示还能往下滚。 */
.body :deep(.code-block.tall pre) {
  box-sizing: content-box;
  max-height: calc(var(--visible-lines) * 0.9em * 1.6);
  overflow-y: auto;
}

/* 手机（含横屏）上 30 行会占满整屏，手指总落在代码里、难以翻页，
   故限制在屏幕高度的 70%，不足 30 行的也适用。 */
@media (max-width: 767px), (max-height: 500px) {
  .body :deep(.code-block pre),
  .body :deep(.code-block.tall pre) {
    /* 计入上下内边距共 1.25rem */
    box-sizing: border-box;
    max-height: min(calc(var(--visible-lines, 30) * 0.9em * 1.6 + 1.25rem), 70svh);
    overflow-y: auto;
  }
}

/* 容器裁掉了溢出部分，焦点框画在内侧才看得见 */
.body :deep(.code-block.tall pre:focus-visible) {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

/* 语言、换行和复制按钮：浮在右上角，悬停时才出现（见下方 @media）。
   首行过长时会从下方经过，用底色一直垫到右边缘，免得右边漏出半个字符。 */
.body :deep(.code-bar) {
  position: absolute;
  /* 与下方 padding 的右值相同，使复制按钮距上、右边缘等距 */
  top: 0.375rem;
  right: 0;
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0 0.375rem 0 0.625rem;
  background: var(--bg-code);
  font-size: var(--fs-xs);
  /* 除按钮外不拦截鼠标，不妨碍选中代码 */
  pointer-events: none;
}

/* 让开竖向滚动条（宽度见 style.css 的 ::-webkit-scrollbar） */
.body :deep(.tall .code-bar) {
  right: 10px;
}

/* 能悬停的设备：鼠标不在代码块内时隐藏；键盘聚焦到按钮、刚复制完时仍显示 */
@media (hover: hover) {
  .body :deep(.code-block:not(:hover) .code-bar:not(:has(:focus-visible, .copied))) {
    opacity: 0;
  }
}

/* 触屏没有悬停，语言和按钮常驻；右侧留白，横向滑到底时首行末尾不会被挡住。
   自动换行时右侧留白会白白占去每一行的宽度，改为在顶部让出按钮的高度。 */
@media not (hover: hover) {
  .body :deep(.code-block pre) {
    padding-right: 7rem;
  }

  /* 多出换行按钮的宽度 */
  .body :deep(.code-block:has(.code-wrap:not([hidden])) pre) {
    padding-right: 9rem;
  }

  .body :deep(.code-block.wrap:has(.code-wrap) pre) {
    padding-top: 2.125rem;
    padding-right: 1rem;
  }
}

.body :deep(.code-lang) {
  color: var(--text-secondary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.body :deep(.code-btn) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  pointer-events: auto;
  padding: 0;
  color: var(--text-secondary);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 4px;
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease, background 0.2s ease;
}

.body :deep(.code-btn[hidden]) {
  display: none;
}

.body :deep(.code-btn-icon) {
  width: 0.875rem;
  height: 0.875rem;
  display: block;
}

.body :deep(.code-copy .icon-check),
.body :deep(.code-wrap .icon-wrap),
.body :deep(.wrap .icon-nowrap) {
  display: none;
}

.body :deep(.wrap .code-wrap .icon-wrap) {
  display: block;
}

.body :deep(.code-copy.copied .icon-copy) {
  display: none;
}

.body :deep(.code-copy.copied .icon-check) {
  display: block;
}

.body :deep(.code-btn:hover) {
  color: var(--text-strong);
  border-color: var(--code-copy-hover-border);
  background: var(--code-copy-hover-bg);
}

.body :deep(.code-copy.copied) {
  color: var(--copied);
  border-color: transparent;
  background: transparent;
}

.body :deep(img) {
  max-width: 100%;
}

/* mermaid 图表：居中展示，窄屏时可横向滚动（svg 有固定的最小宽度） */
.body :deep(.mermaid-block) {
  margin: 1.25rem 0;
  /* 图内文字继承此处字体（见 mermaid.js），须与渲染时测量文字宽度所用的字体一致，否则会溢出图框 */
  font-family: var(--font-sans);
  overflow-x: auto;
  text-align: center;
}

.body :deep(.mermaid-block svg) {
  max-width: 100%;
  height: auto;
}

/* 表格外层可横向滚动，避免宽表格撑破页面 */
.body :deep(table) {
  display: block;
  max-width: 100%;
  overflow-x: auto;
  border-collapse: collapse;
  /* 字体随正文，字号小一档；小字不用正文的 antialiased，否则笔画太细 */
  -webkit-font-smoothing: auto;
  font-size: var(--fs-md);
  line-height: 1.7;
}

.body :deep(th),
.body :deep(td) {
  border: 1px solid var(--border-strong);
  padding: 0.4rem 0.6rem;
  white-space: nowrap;
}

/* Markdown 表格首行为表头，用比页面背景深一档（深色下亮一档）的底色区分。 */
.body :deep(thead th) {
  background: var(--bg-table-header);
}
</style>
