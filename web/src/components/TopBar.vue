<script setup>
import { defineAsyncComponent, ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { theme, toggleTheme } from '../theme'
import { stage, brandEl, dragging, overBrand, letterRects, measureLetters, reset } from '../mundo/state'
import { loadMundo } from '../mundo/load'
import ThemeIcon from './ThemeIcon.vue'
import SearchDialog from './SearchDialog.vue'
import {
  flattenCrumbs,
  commonPrefixLength,
  stepDelay,
  crumbsToText,
} from '../typewriter'

// 顶栏栏目，宽屏平铺与窄屏菜单共用。增加栏目后要确认刚过断点的宽度仍放得下，放不下就调大断点。
const NAV_ITEMS = [
  { text: '文章', to: '/article' },
  { text: '分类', to: '/category' },
  { text: '标签', to: '/tag' },
]

// 栏目收进菜单的断点，与下面样式里的 @media 保持一致。
const NARROW = '(max-width: 767.98px)'

const route = useRoute()

// 窄屏的栏目菜单，由顶栏最右侧的按钮开关。
const menuOpen = ref(false)
const menuBtnRef = ref(null)
const menuRef = ref(null)
const narrowQuery = window.matchMedia(NARROW)

function closeMenu() {
  menuOpen.value = false
}

// 点击或焦点落到菜单与按钮之外时收起
function onOutside(e) {
  if (menuRef.value?.contains(e.target) || menuBtnRef.value?.contains(e.target)) return
  closeMenu()
}

function onMenuKeydown(e) {
  if (e.key !== 'Escape' || e.isComposing) return
  closeMenu()
  menuBtnRef.value?.focus()
}

function unlistenMenu() {
  document.removeEventListener('pointerdown', onOutside)
  document.removeEventListener('focusin', onOutside)
  document.removeEventListener('keydown', onMenuKeydown)
  narrowQuery.removeEventListener('change', closeMenu)
}

// 只在展开期间监听；窗口拉宽越过断点时按钮会消失，菜单也要跟着收起。
watch(menuOpen, (open) => {
  if (!open) {
    unlistenMenu()
    return
  }
  document.addEventListener('pointerdown', onOutside)
  document.addEventListener('focusin', onOutside)
  document.addEventListener('keydown', onMenuKeydown)
  narrowQuery.addEventListener('change', closeMenu)
})

// 前进后退等不经过菜单的跳转也要收起
watch(() => route.fullPath, closeMenu)

// 面包屑层级由路由 meta.crumbs 给出（站点名不含在内，模板里单独渲染）。
const crumbs = computed(() => {
  const fn = route.meta.crumbs
  return typeof fn === 'function' ? fn(route) : []
})

// 终态的字符序列。
const target = computed(() => flattenCrumbs(crumbs.value))

// 屏幕字符所属序列及已显示数；回退阶段保持旧序列，删到公共前缀后才切新序列接着打。
const displayed = ref([])
const shown = ref(0)
// 打字动画进行中（用于显示光标）。
const typing = ref(false)

const visible = computed(() => displayed.value.slice(0, shown.value))

// 按 group 把字符合并成段渲染；逐字符包 span 会改变换行与 text-overflow 表现，节点也太多。
const segments = computed(() => {
  const result = []
  for (const item of visible.value) {
    const last = result[result.length - 1]
    if (last && last.group === item.group) {
      last.text += item.char
    } else {
      result.push({ group: item.group, text: item.char, sep: item.sep, to: item.to })
    }
  }
  return result
})

// 读屏软件读这段完整文本，动画中间态对 AT 隐藏。
const a11yText = computed(() => crumbsToText(crumbs.value))

let timer = 0

function stopTimer() {
  window.clearTimeout(timer)
  timer = 0
}

// 直接落到终态，不做动画：首屏、用户要求减弱动效时走这里。
function settle() {
  stopTimer()
  displayed.value = target.value
  shown.value = target.value.length
  typing.value = false
}

/** 逐字回退到公共前缀再逐字打出新内容，延时按字符数摊算，中途切路由时从当前屏幕状态接续。 */
function animate(to) {
  stopTimer()
  typing.value = true

  // 与屏幕上实际显示的内容比公共前缀，连续快速切换时才不会把已删的字当成还在。
  const keep = Math.min(commonPrefixLength(displayed.value, to), shown.value)
  const eraseStep = stepDelay(shown.value - keep, true)
  const typeStep = stepDelay(to.length - keep, false)

  // 必须显式记住阶段：只用 `shown > keep` 判断会在打过 keep 后又触发回退，删一个打一个死循环。
  let erasing = shown.value > keep

  function tick() {
    if (erasing) {
      // 回退：一次删一个字符（分隔符也算一个）。
      shown.value--
      if (shown.value <= keep) erasing = false
      timer = window.setTimeout(tick, eraseStep)
      return
    }
    // 已回退到公共前缀，换新序列继续打；前缀字符相同不会闪，样式变化在此一并生效。
    if (displayed.value !== to) displayed.value = to
    if (shown.value < to.length) {
      shown.value++
      timer = window.setTimeout(tick, typeStep)
      return
    }
    // 到达终态，停下。
    typing.value = false
    timer = 0
  }

  tick()
}

// 盯扁平后的文本而非 crumbs：computed 每次返回新数组，盯数组会在内容没变时白白删光重打。
const targetText = computed(() => target.value.map((c) => c.char).join(''))

watch(targetText, () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    settle()
    return
  }
  animate(target.value)
})

// 彩蛋：在首页按住站点名 2 秒，它会变成蒙多医生（见 components/MundoPet.vue）。
const BRAND = [...'MOONDO']
const HOLD_MS = 2000 // 改动时同步调整样式里 .brand.charging .letter 的变色节奏
// 鼠标在站点名上停留这么久就提前下载模型，只是路过则不下；按下时立即下载。
const PRELOAD_MS = 150
const isHome = computed(() => route.path === '/')

// 面包屑退完再加载节日装饰，导航间的实际空隙不足时留空。
const HolidayDecoration = defineAsyncComponent(() => import('./HolidayDecoration.vue'))
const holidaySpace = ref(null)
const spaceWidth = ref(0)
const showHoliday = computed(() => isHome.value && !typing.value && spaceWidth.value >= 65)
const spaceObserver = new ResizeObserver(([entry]) => {
  spaceWidth.value = Math.floor(entry.contentRect.width)
})

let holdTimer = 0
let preloadTimer = 0

function preload() {
  loadMundo().catch(() => {}) // 失败由 onHoldDone 处理，下次会重试
}

function onBrandEnter(e) {
  if (!isHome.value || stage.value !== 'text' || e.pointerType !== 'mouse') return
  window.clearTimeout(preloadTimer)
  preloadTimer = window.setTimeout(preload, PRELOAD_MS)
}

function onBrandLeave() {
  window.clearTimeout(preloadTimer)
  cancelHold()
}

function onBrandDown(e) {
  if (!isHome.value || stage.value !== 'text' || !e.isPrimary || e.button !== 0) return
  stage.value = 'charging'
  preload()
  holdTimer = window.setTimeout(onHoldDone, HOLD_MS)
}

// 没按满 2 秒就松手或移开：取消。按满之后 holdTimer 已清零，松手不再影响后续变身。
function cancelHold() {
  if (!holdTimer) return
  window.clearTimeout(holdTimer)
  holdTimer = 0
  stage.value = 'text'
}

async function onHoldDone() {
  holdTimer = 0
  try {
    // 网速慢时字母会继续抖着等模型下完
    await loadMundo()
    letterRects.value = measureLetters()
    stage.value = 'out'
  } catch (err) {
    console.warn('蒙多加载失败', err)
    reset()
  }
}

// 蓄力时屏蔽触屏长按弹出的链接菜单
function onBrandContextMenu(e) {
  if (stage.value === 'charging') e.preventDefault()
}

// 首页上按住后轻微移动会触发链接的原生拖拽，从而打断长按
function onBrandDragStart(e) {
  if (isHome.value) e.preventDefault()
}

watch(isHome, cancelHold)

// 搜索浮层，图标按钮与快捷键都通过它暴露的 show / close 控制。
const searchDialogRef = ref(null)

function openSearch() {
  closeMenu()
  searchDialogRef.value.show()
}

// Mac 用 ⌘K，其他系统用 Ctrl+K；Mac 的 Ctrl+K 是输入框里「删到行尾」，不能占用。
const isMac = /Mac|iPhone|iPad/.test(navigator.platform)

function isToggleShortcut(e) {
  const modifier = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
  return modifier && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k'
}

// ⌘K 切换开关，在输入框内同样生效；斜杠只负责打开，正在输入文字时保留原有按键行为。
function onSearchShortcut(e) {
  if (isToggleShortcut(e)) {
    if (e.defaultPrevented || e.isComposing) return
    // 长按重复触发时也要拦住浏览器默认行为，但不反复开关。
    e.preventDefault()
    if (e.repeat) return
    if (searchDialogRef.value.isOpen()) searchDialogRef.value.close()
    else openSearch()
    return
  }
  if (e.key !== '/' || e.defaultPrevented || e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  const target = e.target
  if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select'))) return
  e.preventDefault()
  openSearch()
}

function onThemeClick(e) {
  toggleTheme(e.currentTarget)
}

onMounted(() => {
  spaceObserver.observe(holidaySpace.value)
  document.addEventListener('keydown', onSearchShortcut)
  // 首屏不做动画：一进站就看着标题一个个打出来太吵，也会拖慢首屏观感。
  settle()
})

onUnmounted(() => {
  spaceObserver.disconnect()
  document.removeEventListener('keydown', onSearchShortcut)
  unlistenMenu()
  stopTimer()
  onBrandLeave()
})
</script>

<template>
  <header class="topbar" :class="{ 'menu-open': menuOpen }">
    <nav class="topbar-inner">
      <div class="brand-area">
        <RouterLink
          :ref="(c) => (brandEl = c?.$el ?? null)"
          class="brand"
          :class="[stage, { 'drop-hint': dragging, 'drop-over': overBrand }]"
          to="/"
          aria-label="MOONDO"
          @pointerdown="onBrandDown"
          @pointerup="cancelHold"
          @pointerenter="onBrandEnter"
          @pointerleave="onBrandLeave"
          @pointercancel="cancelHold"
          @contextmenu="onBrandContextMenu"
          @dragstart="onBrandDragStart"
          ><span v-for="(char, i) in BRAND" :key="i" class="letter" :style="{ '--i': i }">{{ char }}</span></RouterLink
        >
        <!--
          面包屑：站点名之后的各级，末级为当前页不带链接。
          逐字打出，中间态对读屏软件隐藏，另给一段完整文本（.sr-only）供其朗读。

          这里不加 v-if：元素在与不在会改变 .brand-area 的高度（见样式里的说明），
          切换路由时站点名就会跟着上下抖。空内容时它宽 0，常驻不占位。
        -->
        <span class="crumbs" :class="{ typing }" aria-hidden="true">
          <template v-for="seg in segments" :key="seg.group">
            <span v-if="seg.sep" class="sep">{{ seg.text }}</span>
            <RouterLink v-else-if="seg.to" class="crumb" :to="seg.to">{{ seg.text }}</RouterLink>
            <span v-else class="crumb current">{{ seg.text }}</span>
          </template>
        </span>
        <span v-if="a11yText" class="sr-only">面包屑：{{ a11yText }}</span>
      </div>
      <div v-show="isHome && !typing" ref="holidaySpace" class="holiday-space" aria-hidden="true">
        <HolidayDecoration v-if="showHoliday" :width="spaceWidth" />
      </div>
      <div class="nav-links">
        <RouterLink v-for="item in NAV_ITEMS" :key="item.to" class="nav-link" :to="item.to">{{ item.text }}</RouterLink>
        <!-- 主题切换：浅色下显示月亮（点击转深色），深色下显示太阳，切换时两者变形过渡 -->
        <button
          class="theme-btn"
          type="button"
          :aria-label="theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'"
          :title="theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'"
          @click="onThemeClick"
        >
          <ThemeIcon :moon="theme !== 'dark'" />
        </button>
        <div class="search">
          <button
            class="search-btn"
            type="button"
            aria-label="搜索"
            :aria-keyshortcuts="isMac ? '/ Meta+K' : '/ Control+K'"
            aria-describedby="search-shortcut-tip"
            @click="openSearch"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2" />
              <line
                x1="16.2" y1="16.2" x2="21" y2="21"
                stroke="currentColor" stroke-width="2" stroke-linecap="round"
              />
            </svg>
          </button>
          <span id="search-shortcut-tip" class="search-tip" role="tooltip">按 <kbd>/</kbd> 或 <kbd>{{ isMac ? '⌘K' : 'Ctrl K' }}</kbd> 搜索</span>
        </div>
        <!-- 窄屏的栏目菜单按钮，宽屏隐藏 -->
        <button
          ref="menuBtnRef"
          class="menu-btn"
          type="button"
          :aria-label="menuOpen ? '收起菜单' : '展开菜单'"
          :aria-expanded="menuOpen"
          aria-controls="topbar-menu"
          @click="menuOpen = !menuOpen"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <!-- 上下两条线各拆成左右两半，展开时在中点对折，拼成叉 -->
            <g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <path class="bar-mid" d="M3 12H21" />
              <path class="bar-half top left" d="M12 6H3" />
              <path class="bar-half top right" d="M12 6H21" />
              <path class="bar-half bottom left" d="M12 18H3" />
              <path class="bar-half bottom right" d="M12 18H21" />
            </g>
          </svg>
        </button>
      </div>
      <!-- 点当前栏目时路由不变，故点击也要主动收起 -->
      <Transition name="menu">
        <div v-show="menuOpen" id="topbar-menu" ref="menuRef" class="menu">
          <RouterLink v-for="item in NAV_ITEMS" :key="item.to" class="menu-link" :to="item.to" @click="closeMenu">{{
            item.text
          }}</RouterLink>
        </div>
      </Transition>
    </nav>
    <SearchDialog ref="searchDialogRef" />
  </header>
</template>

<style scoped>
.topbar {
  position: sticky;
  top: 0;
  z-index: 10;
  /* 略微透出下方滚过的内容，加模糊以免透出的文字干扰导航 */
  background: color-mix(in srgb, var(--bg) 90%, transparent);
  -webkit-backdrop-filter: blur(5px);
  backdrop-filter: blur(5px);
  border-bottom: 1px solid var(--border-subtle);
}

/* 菜单展开时要盖住文章页的目录按钮、回到顶部按钮（z-index: 20），但仍低于目录抽屉的遮罩（30） */
.topbar.menu-open {
  z-index: 25;
}

.topbar-inner {
  display: flex;
  gap: 1.25rem; /* 面包屑过长时与右侧导航保持间隔 */
  align-items: center;
  justify-content: space-between;
  /* 宽度与左右内边距同各页主体，两侧边缘对齐 */
  max-width: var(--page-width);
  margin: 0 auto;
  padding: 0 1.5rem;
  height: 56px;
  font-family: var(--font-serif);
}

.holiday-space {
  flex: 1 1 0;
  min-width: 0;
  pointer-events: none;
}

/* 站点名 + 面包屑：整体可压缩，过长时由面包屑末级省略，站点名不被挤掉 */
.brand-area {
  display: flex;
  align-self: stretch; /* 撑满顶栏高度，站点名的点击区才能顶到上下边 */
  align-items: baseline;
  gap: 0.5rem;
  min-width: 0;
  /* 向左伸出再补回：给站点名左侧的点击区留位，免得被 overflow 裁掉 */
  padding-left: 0.75rem;
  margin-left: -0.75rem;
  overflow: hidden;
}

/*
 * 行高取顶栏高度：点击区撑满且保留文字基线供面包屑对齐（不能改 flex 居中）；
 * 左右用 padding + 负 margin 扩大点击区而布局不变；悬停只变色。
 */
.brand {
  flex: none;
  padding: 0 0.75rem;
  margin: 0 -0.75rem;
  font-size: 1.35rem;
  font-weight: 700;
  line-height: 56px; /* 与 .topbar-inner 的 height 一致 */
  letter-spacing: 0.05em;
  color: var(--brand-text);
  text-decoration: none;
  transition: color 0.2s ease;
}

/* 已在首页时点它没有效果，不变色（悬停时的抖动是彩蛋提示，见 .letter） */
.brand:not(.router-link-exact-active):hover {
  color: var(--brand-text-hover);
}

/*
 * 已在首页时不呈现为可点：直接用悬停色常亮、指针保持箭头、文字不可选中。
 * 不用 pointer-events: none：那样鼠标事件会落到下层，反而能从这里拖选文字，
 * 长按彩蛋也收不到事件。点击本身无需拦截——导航到当前路由时 vue-router 什么也不做。
 * 关掉触屏的平移与长按菜单，否则手指稍有抖动就会打断长按。
 */
.brand.router-link-exact-active {
  color: var(--brand-text-hover);
  cursor: default;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  touch-action: none;
}

/* 彩蛋：首页上鼠标移到站点名，字母就开始抖；按住则抖得更凶，并在 2 秒内逐个染紫，兼作进度提示；松手很快褪回原色 */
.letter {
  transition: color 0.2s ease;
}

.brand.charging .letter {
  --shake: 1.7;
  display: inline-block; /* transform 对行内元素无效 */
  color: var(--mundo);
  transition: color 0.4s ease calc(var(--i) * 0.32s);
  animation: brand-shake 0.16s linear calc(var(--i) * -0.07s) infinite alternate;
}

/* 触屏没有悬停，点过之后会残留 :hover，故只对鼠标设备生效 */
@media (hover: hover) {
  .brand.text.router-link-exact-active:hover .letter {
    display: inline-block;
    animation: brand-shake 0.16s linear calc(var(--i) * -0.07s) infinite alternate;
  }
}

@keyframes brand-shake {
  from {
    transform: translate(calc(var(--shake, 1) * -0.5px), calc(var(--shake, 1) * 0.6px))
      rotate(calc(var(--shake, 1) * -4deg));
  }
  to {
    transform: translate(calc(var(--shake, 1) * 0.5px), calc(var(--shake, 1) * -0.6px))
      rotate(calc(var(--shake, 1) * 4deg));
  }
}

/* 蒙多在外面时原位只留淡淡的字影，仍可点击回首页；拖着他时提示可以放回这里 */
.brand.out .letter {
  opacity: 0.22;
  transition: opacity 0.2s ease, color 0.2s ease;
}

.brand.out.drop-hint .letter {
  opacity: 0.55;
  color: var(--mundo);
}

.brand.out.drop-over .letter {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .brand.charging .letter,
  .brand.text.router-link-exact-active:hover .letter {
    animation: none;
  }
}

/*
 * 面包屑的垂直几何必须与「显示了哪些字符」无关，否则打字动画每删 / 补一个字，
 * 站点名与面包屑就会上下抖一下（约 0.5～1.5px）。有两处会引起抖动：
 *
 * 1. 行高用 normal 时，行盒高度取决于实际用到的字体：只有 `/` 时走 system-ui，
 *    出现汉字时回退到 PingFang SC，行盒从 17px 变 20px。故此处写死行高。
 * 2. 各级 .crumb 为了省略号带 overflow: hidden，因而是滚动容器，
 *    基线由盒子下边缘合成而非文字基线（见 css-align）。若这里按 baseline 对齐，
 *    基线组会随「当前有没有 .crumb 字符」在文字基线与盒底之间来回跳。
 *    改为 center：各 item 行高一致、盒高一致，居中即等于对齐，与内容无关。
 */
.crumbs {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  font-size: 1rem;
  line-height: 56px; /* 与顶栏同高，让上级链接的点击区撑满上下 */
  white-space: nowrap;
}

/*
 * 零宽字符撑出一条恒定的文字基线：.crumbs 作为 .brand-area 的 flex item
 * 要参与基线对齐（与站点名对齐），而它的基线取自第一个子项——
 * 内容为空时那就是光标（居中、无基线），基线又变了。
 * 有了它，无论内容多少，基线都由这个子项决定。它自身宽 0，
 * 负 margin 抵掉它引入的那一个 gap，所以水平位置分毫不变。
 */
.crumbs::before {
  content: '\200b';
  flex: none;
  margin-right: -0.5rem;
}

.sep {
  flex: none;
  color: var(--text-muted);
  user-select: none;
  pointer-events: none; /* 让相邻链接伸到分隔符下的点击区生效 */
}

/* 各级都可压缩，超长（如很长的文章名）用省略号收尾 */
.crumb {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

/*
 * 上级浅色常规、当前页深色加粗；悬停只变色。
 * 点击区同导航链接向左右伸出；上方另伸 4px，补上基线对齐使面包屑略微下移留出的空隙。
 */
a.crumb {
  padding: 4px 0.75rem 0;
  margin: -4px -0.75rem 0;
  color: var(--text-secondary);
  font-weight: 400;
  text-decoration: none;
  transition: color 0.2s ease;
}

a.crumb:hover {
  color: var(--accent);
}

.crumb.current {
  color: var(--text-emphasis);
  font-weight: 600;
}

/* 打字光标：仅动画期间出现，用 ::after 省掉增删节点，作为 .crumbs 的 flex item 居中。 */
.crumbs.typing::after {
  content: '';
  flex: none;
  width: 1px;
  height: 1.05em;
  /* 光标也是 flex item，会吃到 gap；抵消掉 gap 只留 2px，贴住最后一个字符 */
  margin-left: calc(2px - 0.5rem);
  background: var(--text-emphasis);
  animation: crumb-caret 0.9s step-end infinite;
}

@keyframes crumb-caret {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0;
  }
}

/* 仅供读屏软件：视觉上不可见，但仍在无障碍树中 */
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.nav-links {
  display: flex;
  flex: none;
  align-self: stretch; /* 撑满顶栏高度，导航链接才能顶到上下边 */
  align-items: center;
  gap: 1.5rem;
}

/* 点击区撑满顶栏高度，左右用 padding + 负 margin 伸进 gap，相邻点击区相接而布局不变；悬停时整块点击区浮出底色。 */
.nav-link {
  display: flex;
  align-items: center;
  align-self: stretch;
  padding: 0 0.75rem;
  margin: 0 -0.75rem;
  font-size: var(--fs-lg);
  font-weight: 500;
  color: var(--text-secondary);
  text-decoration: none;
  transition: color 0.2s ease, background 0.2s ease;
}

/* 触屏没有悬停，点过之后会残留 :hover，故只对鼠标设备生效 */
@media (hover: hover) {
  .nav-link:hover {
    color: var(--accent);
    background: var(--accent-soft);
  }
}

.nav-link.router-link-active {
  color: var(--accent);
  font-weight: 700;
}

/* 主题切换按钮：与搜索图标同规格的纯图标按钮，点击区与导航链接一致 */
.theme-btn {
  display: flex;
  align-items: center;
  align-self: stretch;
  padding: 0 0.75rem;
  margin: 0 -0.75rem;
  border: none;
  background: none;
  color: var(--text-secondary);
  cursor: pointer;
  transition: color 0.2s ease;
}

.theme-btn:hover {
  color: var(--accent);
}

.search {
  position: relative; /* 快捷键提示的定位参照 */
  display: flex;
  align-self: stretch;
}

.search-btn {
  display: flex;
  align-items: center;
  padding: 0 0.75rem;
  margin: 0 -0.75rem;
  border: none;
  background: none;
  color: var(--text-secondary);
  cursor: pointer;
  transition: color 0.2s ease;
}

.search-btn:hover {
  color: var(--accent);
}

/* 悬停一秒后显示提示，移开鼠标立即隐藏；搜索浮层打开时按钮不可交互，悬停自然失效。 */
.search-tip {
  position: absolute;
  top: calc(50% + 9px + 0.75rem); /* 从图标（高 18px）下缘算起 */
  right: 0;
  z-index: 3;
  padding: 0.4rem 0.6rem;
  font-family: var(--font-sans);
  color: var(--text);
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  border-radius: 4px;
  box-shadow: 0 2px 8px var(--shadow);
  font-size: var(--fs-sm);
  white-space: nowrap;
  pointer-events: none;
  visibility: hidden;
}

.search:hover .search-tip {
  visibility: visible;
  transition: visibility 0s 1s;
}

.search-tip kbd {
  padding: 0 0.25rem;
  border: 1px solid var(--border-strong);
  border-radius: 3px;
  font-family: inherit;
}

/* 菜单按钮：与搜索、主题按钮同规格，只在窄屏出现 */
.menu-btn {
  display: none;
  align-items: center;
  align-self: stretch;
  padding: 0 0.75rem;
  margin: 0 -0.75rem;
  border: none;
  background: none;
  color: var(--text-secondary);
  cursor: pointer;
  transition: color 0.2s ease;
}

.menu-btn[aria-expanded='true'] {
  color: var(--accent);
}

/*
 * 三横与叉的切换：展开时中线先淡出，上下两线再从中点折向中心；收起时先展平，中线再淡入。
 * 每半条线绕中点旋转并移到图标中心，scaleX 把 9 的半线拉到叉臂的长度（7√2 ≈ 9.9）。
 * 不直接过渡 path 的 d：Safari 不支持。
 */
.bar-mid {
  transition: opacity 0.12s ease 0.2s;
}

.bar-half {
  transition: transform 0.24s ease-in-out;
}

.bar-half.top {
  --fold-y: 6px;
  transform-origin: 12px 6px;
}

.bar-half.bottom {
  --fold-y: -6px;
  transform-origin: 12px 18px;
}

.menu-btn[aria-expanded='true'] .bar-mid {
  opacity: 0;
  transition-delay: 0s;
}

.menu-btn[aria-expanded='true'] .bar-half {
  transform: translateY(var(--fold-y)) rotate(var(--fold-angle)) scaleX(1.1);
  transition-delay: 0.08s;
}

.bar-half.top.left,
.bar-half.bottom.right {
  --fold-angle: 45deg;
}

.bar-half.top.right,
.bar-half.bottom.left {
  --fold-angle: -45deg;
}

/* 菜单面板：以 .topbar 为定位基准，紧贴顶栏下缘与屏幕右侧，底色同页面；横屏等高度不足时内部滚动 */
.menu {
  position: absolute;
  top: calc(100% + 1px); /* 让出顶栏的下边线 */
  right: 0;
  min-width: 8rem;
  max-height: calc(100vh - 57px);
  max-height: calc(100dvh - 57px);
  padding: 0.5rem 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--bg);
  border: solid var(--border-strong);
  border-width: 0 0 1px 1px; /* 上、右两侧贴边，不需要边线 */
}

.menu-link {
  display: flex;
  align-items: center;
  min-height: 48px;
  padding: 0 1.5rem;
  font-size: 1rem;
  font-weight: 500;
  white-space: nowrap;
  color: var(--text);
  text-decoration: none;
  transition: color 0.15s ease, background 0.15s ease;
}

/* 键盘聚焦与按下时同样显示色块，触屏靠后者得到点击反馈 */
.menu-link:focus-visible,
.menu-link:active {
  color: var(--accent);
  background: var(--accent-soft);
}

.menu-link.router-link-active {
  color: var(--accent);
  font-weight: 700;
}

/* 触屏没有悬停，点过之后会残留 :hover，故只对鼠标设备生效 */
@media (hover: hover) {
  .menu-btn:hover {
    color: var(--accent);
  }

  .menu-link:hover {
    color: var(--accent);
    background: var(--accent-soft);
  }
}

/*
 * 整块面板淡入，同时略微下移到位，收起时反向。clip-path 与位移同步，
 * 裁掉高出顶栏下缘的部分，否则面板会盖住顶栏的底边。
 */
.menu-enter-active,
.menu-leave-active {
  --menu-shift: 10px;
  transition: opacity 0.3s ease-out, transform 0.3s ease-out, clip-path 0.3s ease-out;
}

.menu-leave-active {
  transition-duration: 0.2s;
}

.menu-enter-from,
.menu-leave-to {
  opacity: 0;
  transform: translateY(calc(-1 * var(--menu-shift)));
  clip-path: inset(var(--menu-shift) 0 0 0);
}

.menu-enter-to,
.menu-leave-from {
  clip-path: inset(0); /* none 无法参与过渡，须给出明确的起止值 */
}

@media (prefers-reduced-motion: reduce) {
  .bar-mid,
  .bar-half,
  .menu-link,
  .menu-enter-active,
  .menu-leave-active {
    transition: none;
  }
}

/* 放不下全部栏目时收进菜单，断点与脚本里的 NARROW 保持一致 */
@media (max-width: 767.98px) {
  .nav-link {
    display: none;
  }

  .menu-btn {
    display: flex;
  }
}

/* 手机上收紧边距、缩小站点名，给面包屑多留些空间 */
@media (max-width: 480px) {
  .topbar-inner {
    padding: 0 0.75rem;
  }

  .brand {
    font-size: 1.2rem;
    letter-spacing: 0.03em;
  }

  .crumbs {
    font-size: var(--fs-md);
  }
}

/* 超窄屏（如 320px）再缩小站点名，否则面包屑只剩省略号。 */
@media (max-width: 360px) {
  .brand {
    font-size: 1.05rem;
    letter-spacing: 0.02em;
  }
}
</style>
