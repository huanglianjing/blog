import { ref } from 'vue'

const STORAGE_KEY = 'theme'
// 圆形扩散动画时长；降级路径的整体渐变时长与 style.css 的 .theme-switching 保持一致。
const EXPAND_MS = 500
const FADE_MS = 250

// 初值取 <html data-theme>（index.html 内联脚本已写好），不重复读 localStorage。
const theme = ref(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

let fadeTimer = 0

// 写入 DOM 与 localStorage。隐私模式下 localStorage 可能抛异常，失败不影响当次切换。
function applyTheme(next) {
  theme.value = next
  document.documentElement.dataset.theme = next
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // 存储不可用时仅当次生效，刷新后回落到默认的 light。
  }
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

/** 切换 light ⇄ dark：以 origin（视口坐标 {x, y}）为圆心扩散，不支持 View Transition 或要求减弱动效时整页渐变。 */
export function toggleTheme(origin) {
  const next = theme.value === 'dark' ? 'light' : 'dark'
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // 浏览器不会为 prefers-reduced-motion 自动跳过 view transition，需自己判断。
  if (!document.startViewTransition || reduceMotion || !origin) {
    toggleWithFade(next)
    return
  }

  // 扩散期间禁掉降级 transition，否则新主题快照会在圆内继续渐变，像慢了一拍。
  const root = document.documentElement
  window.clearTimeout(fadeTimer)
  root.classList.remove('theme-switching')
  root.classList.add('theme-expanding')

  const transition = document.startViewTransition(() => applyTheme(next))

  transition.ready
    .then(() => {
      // clip-path 以快照盒子为基准（未必等于视口），故圆心与半径都用百分比表达。
      const w = innerWidth
      const h = innerHeight
      const fx = (origin.x / w) * 100
      const fy = (origin.y / h) * 100

      // 半径取到最远角的距离；circle() 的百分比半径基准是 sqrt(w²+h²)/sqrt(2)。
      const px = Math.hypot(Math.max(origin.x, w - origin.x), Math.max(origin.y, h - origin.y))
      const radius = (px / (Math.hypot(w, h) / Math.SQRT2)) * 100

      const at = `at ${fx}% ${fy}%`
      root.animate(
        { clipPath: [`circle(0% ${at})`, `circle(${radius}% ${at})`] },
        {
          duration: EXPAND_MS,
          easing: 'ease-in-out',
          // 只动新主题快照：它盖在旧主题之上，圆内露出新色、圆外仍是旧色。
          pseudoElement: '::view-transition-new(root)',
        },
      )
    })
    .catch(() => {
      // transition 被打断（如连续快速点击）时忽略，finished 仍会兜底清理。
    })

  transition.finished.finally(() => root.classList.remove('theme-expanding'))
}

export { theme }
