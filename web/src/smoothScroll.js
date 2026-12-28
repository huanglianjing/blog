// 页面平滑滚动。原生 behavior: 'smooth' 的曲线和时长不可调，收尾减速拖得较长，故自行实现。

// 加速段、减速段占总时长的比例，中间为匀速；想让刹车更干脆就调小 DECEL。
const ACCEL = 0.25
const DECEL = 0.45
// 时长随距离增长，封顶 MAX_MS，避免长文章里滚动过久。
const MIN_MS = 300
const MAX_MS = 700

// 用户主动操作时立即让出控制权，不与其抢滚动条。
export const INTERRUPT_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown']

let frame = 0

// 梯形速度曲线：匀加速 → 匀速 → 匀减速，p 与返回值均为 0~1。
function ease(p) {
  const speed = 1 / (1 - (ACCEL + DECEL) / 2)
  if (p < ACCEL) return (speed * p * p) / (2 * ACCEL)
  if (p < 1 - DECEL) return speed * (p - ACCEL / 2)
  return 1 - (speed * (1 - p) ** 2) / (2 * DECEL)
}

export function isScrolling() {
  return frame !== 0
}

export function stopScroll() {
  if (!frame) return
  cancelAnimationFrame(frame)
  frame = 0
  INTERRUPT_EVENTS.forEach((e) => window.removeEventListener(e, stopScroll))
}

// 平滑滚动到 getTop() 返回的页面纵向位置；系统设置了减弱动态效果时直接跳转。
// 传函数而非数值：途中懒加载的图片会把下方内容推走，终点须每帧重新计算。
export function smoothScrollTo(getTop) {
  stopScroll()
  const from = window.scrollY
  const getDistance = () => {
    const maxTop = document.documentElement.scrollHeight - window.innerHeight
    return Math.max(0, Math.min(getTop(), maxTop)) - from
  }
  const distance = getDistance()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo(0, from + distance)
    return
  }
  if (Math.abs(distance) < 1) return

  const duration = Math.min(MAX_MS, MIN_MS + Math.sqrt(Math.abs(distance)) * 7)
  const start = performance.now()
  const step = (now) => {
    // 首帧时间戳可能略早于 start，需截到 0。
    const p = Math.min(1, Math.max(0, (now - start) / duration))
    window.scrollTo(0, from + getDistance() * ease(p))
    if (p < 1) frame = requestAnimationFrame(step)
    else stopScroll()
  }
  INTERRUPT_EVENTS.forEach((e) => window.addEventListener(e, stopScroll, { passive: true }))
  frame = requestAnimationFrame(step)
}
