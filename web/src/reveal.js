// 视口底边向上收这么多才算「滑到」。最后一块下方只有主体内边距和页脚（合计约 80px），
// 调大到超过「这段高度 + 块自身高度」时，滚到底也触发不了，该块会一直看不见。
const BOTTOM_INSET = 80

// 带 .stagger 的元素同时滑到时，相邻两个开始播放的间隔（毫秒）
const STAGGER_MS = 90

// 等待滑到的元素 → { onReveal, stagger }
const pending = new WeakMap()
let observer = null
let nextStart = 0

/** 排队取得延迟：同时滑到的依次错开，单独滑到的立即播放。 */
function staggerDelay() {
  const now = performance.now()
  const start = Math.max(now, nextStart)
  nextStart = start + STAGGER_MS
  return start - now
}

function play(el, delay) {
  el.style.opacity = ''
  // 用 WAAPI 而非常驻的 class：播完不留 transform，不影响块内浮层的层级与定位
  el.animate(
    [
      { opacity: 0, transform: 'translateY(28px)' },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 700, delay, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)', fill: 'backwards' },
  )
}

// 所有元素共用一个 observer，同时滑到的才会在一次回调里给出，得以按页面位置排序：
// 指令的挂载顺序与页面顺序不一致（v-for 的各行先于它上方的标题）。
function onIntersect(entries) {
  const visible = entries
    .filter((e) => e.isIntersecting)
    .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
  for (const { target, boundingClientRect } of visible) {
    const { onReveal, stagger } = pending.get(target)
    observer.unobserve(target)
    pending.delete(target)
    // 已被跳过、在视口上方的不占用排队时间，否则眼前的几行要等它们播完
    const passed = boundingClientRect.bottom < 0
    play(target, stagger && !passed ? staggerDelay() : 0)
    onReveal?.()
  }
}

/**
 * v-reveal：元素首次滑入视口时渐显并轻微上移，只播一次，之后不再变化。
 * 上方边距放得极大，使一次跳过的块（如按 End 键）也一并显示，往回滑时不会再播。
 * 加 .stagger 修饰符时，同时滑到的几个元素从上到下依次播放，用于列表的各行。
 * 值可传一个函数，在开始播放时调用，用来触发块内部自己的动画。
 * 用户要求减弱动效时不做任何处理，内容直接可见，传入的函数也不会调用。
 */
export const vReveal = {
  beforeMount(el) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.style.opacity = '0'
  },
  mounted(el, { value, modifiers }) {
    if (el.style.opacity !== '0') return
    observer ??= new IntersectionObserver(onIntersect, {
      rootMargin: `1000000px 0px -${BOTTOM_INSET}px 0px`,
    })
    pending.set(el, { onReveal: value, stagger: modifiers.stagger })
    observer.observe(el)
  },
  unmounted(el) {
    observer?.unobserve(el)
    pending.delete(el)
  },
}
