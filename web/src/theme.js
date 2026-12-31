import { ref } from 'vue'

const STORAGE_KEY = 'theme'
// 一圈波纹从圆心扩散到扫完整页的时长；降级路径的整体渐变时长与 style.css 的 .theme-switching 保持一致。
const EXPAND_MS = 1100
const FADE_MS = 250
// 波纹的渐变带宽，以圆心到最远角的距离为 1：越大越像整页一起渐变，越小越像细圆环扫过。
const BAND = 1
// 遮罩沿半径方向的采样段数，足够密才看不出折线。
const SEGMENTS = 32

// 当前主题。扩散途中连续点击时，它是最后一次点击要到达的主题，可能与 <html data-theme> 暂时不同。
// 初值取 <html data-theme>（index.html 内联脚本已写好），不重复读 localStorage。
const theme = ref(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

let fadeTimer = 0
// 正在播放的扩散动画，没有时为 null，结构见 startExpand。
let expanding = null

const opposite = (name) => (name === 'dark' ? 'light' : 'dark')
const smoothstep = (t) => t * t * (3 - 2 * t)
const clamp01 = (t) => Math.min(1, Math.max(0, t))

// 隐私模式下 localStorage 可能抛异常，失败不影响当次切换。
function saveTheme(next) {
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // 存储不可用时仅当次生效，刷新后回落到默认的 light。
  }
}

function applyTheme(next) {
  theme.value = next
  document.documentElement.dataset.theme = next
}

// 降级路径：切换瞬间挂上整页渐变 class，结束后移除（常驻会给所有 hover 加上过渡）。
function toggleWithFade(next) {
  const root = document.documentElement
  root.classList.add('theme-switching')
  applyTheme(next)

  window.clearTimeout(fadeTimer)
  fadeTimer = window.setTimeout(() => {
    root.classList.remove('theme-switching')
  }, FADE_MS)
}

// 把各圈波纹按点击先后依次叠加，得到新主题快照沿半径方向的不透明度，拼成径向渐变遮罩。
function rippleMask(state, now) {
  const reveals = state.ripples.map((r) => smoothstep(clamp01((now - r.start) / EXPAND_MS)) * (1 + BAND))
  const stops = Array.from({ length: SEGMENTS + 1 }, (_, i) => {
    const distance = i / SEGMENTS
    let shown = state.base
    state.ripples.forEach((r, n) => {
      const alpha = smoothstep(clamp01((reveals[n] - distance) / BAND))
      shown += (r.to - shown) * alpha
    })
    return `rgba(0, 0, 0, ${shown.toFixed(4)}) ${distance * 100}%`
  })
  return `radial-gradient(circle farthest-corner at ${state.center}, ${stops.join(', ')})`
}

// 逐帧更新遮罩，所有波纹都扫完后收尾。
function playRipples(state) {
  // 暂停的动画只用来承载遮罩：能直接作用于伪元素、不触发整页样式重算，也让浏览器不提前结束 transition。
  const holder = document.documentElement.animate(null, {
    duration: 1,
    pseudoElement: '::view-transition-new(root)',
  })
  holder.pause()
  state.holder = holder

  const draw = (now) => {
    if (expanding !== state) return
    for (const r of state.ripples) r.start ??= now
    // 已扫完的波纹成为新的底色，它之前的波纹也都被盖住了。
    while (state.ripples.length && now - state.ripples[0].start >= EXPAND_MS) {
      state.base = state.ripples.shift().to
    }
    if (!state.ripples.length) {
      finishExpand(state)
      return
    }
    const mask = rippleMask(state, now)
    holder.effect.setKeyframes({ maskImage: [mask, mask] })
    state.frame = requestAnimationFrame(draw)
  }
  draw(performance.now())
}

// 收尾：点了偶数次时最终显示的是旧主题快照，需把页面本身也换回去，并在同一帧撤掉快照。
function finishExpand(state) {
  if (expanding !== state) return
  expanding = null
  cancelAnimationFrame(state.frame)
  applyTheme(state.target)
  state.transition.skipTransition()
  state.holder?.cancel()
  document.removeEventListener('mousedown', state.onPointer)
  document.removeEventListener('click', state.onPointer)
  // 等新配色生效后再恢复元素自身的颜色过渡，否则换回旧主题时会再渐变一次。
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (!expanding) document.documentElement.classList.remove('theme-expanding')
    })
  })
}

function startExpand(button) {
  const root = document.documentElement
  // 扩散期间禁掉元素自身的颜色过渡，否则新主题快照会继续渐变，像慢了一拍。
  window.clearTimeout(fadeTimer)
  root.classList.remove('theme-switching')
  root.classList.add('theme-expanding')

  // 以按钮几何中心（而非鼠标落点）作扩散圆心，键盘触发时也能从同一处扩散。
  const rect = button.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2

  const next = opposite(theme.value)
  const state = {
    // 新快照对应的主题；整个动画只有新旧两张快照，每圈波纹交替露出其中一张。
    shown: next,
    target: next,
    captured: false,
    // 快照盒子未必等于视口，故圆心用百分比表达。
    center: `${(x / innerWidth) * 100}% ${(y / innerHeight) * 100}%`,
    // 底色与各圈波纹的去向：0 为旧主题快照，1 为新主题快照。start 在首次绘制时填入。
    base: 0,
    ripples: [{ to: 1, start: null }],
    frame: 0,
    transition: null,
    holder: null,
    // 过渡期间浏览器不把鼠标点击派发给页面元素，只会落到 <html> 上，故按坐标判断是否点在按钮上。
    onPointer: (e) => {
      if (e.target !== root) return
      const r = button.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return
      // 按下时阻止默认行为，否则连点会被当成双击选词，选中按钮旁边的文字。
      if (e.type === 'mousedown') e.preventDefault()
      else toggleTheme(button)
    },
  }
  document.addEventListener('mousedown', state.onPointer)
  document.addEventListener('click', state.onPointer)
  expanding = state
  state.transition = document.startViewTransition(() => {
    state.captured = true
    root.dataset.theme = state.shown
    theme.value = state.target
  })
  state.transition.ready.then(() => playRipples(state)).catch(() => {
    // 浏览器跳过动画（如页面被隐藏）时忽略，由下面的 finished 收尾。
  })
  state.transition.finished.catch(() => {}).then(() => finishExpand(state))
}

/**
 * 切换 light ⇄ dark：以 button 为圆心、由近及远渐变；动画途中再次调用会叠加一圈新的波纹。
 * 不支持 View Transition 或要求减弱动效时整页渐变。
 */
export function toggleTheme(button) {
  if (expanding) {
    const state = expanding
    state.target = opposite(state.target)
    state.ripples.push({ to: state.target === state.shown ? 1 : 0, start: null })
    // 旧快照还没截取时先不动，免得图标提前变化被截进去。
    if (state.captured) theme.value = state.target
    saveTheme(state.target)
    return
  }

  const next = opposite(theme.value)
  saveTheme(next)
  // 浏览器不会为 prefers-reduced-motion 自动跳过 view transition，需自己判断。
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!document.startViewTransition || reduceMotion) toggleWithFade(next)
  else startExpand(button)
}

export { theme }
