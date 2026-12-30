// 视口底边向上收这么多才算「滑到」。最后一块下方只有主体内边距和页脚（合计约 80px），
// 调大到超过「这段高度 + 块自身高度」时，滚到底也触发不了，该块会一直看不见。
const BOTTOM_INSET = 80

const observers = new WeakMap()

/**
 * v-reveal：元素首次滑入视口时渐显并轻微上移，只播一次，之后不再变化。
 * 上方边距放得极大，使一次跳过的块（如按 End 键）也一并显示，往回滑时不会再播。
 * 用户要求减弱动效时不做任何处理，内容直接可见。
 */
export const vReveal = {
  beforeMount(el) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.style.opacity = '0'
  },
  mounted(el) {
    if (el.style.opacity !== '0') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        observer.disconnect()
        el.style.opacity = ''
        // 用 WAAPI 而非常驻的 class：播完不留 transform，不影响块内浮层的层级与定位
        el.animate(
          [
            { opacity: 0, transform: 'translateY(28px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 700, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' },
        )
      },
      { rootMargin: `1000000px 0px -${BOTTOM_INSET}px 0px` },
    )
    observer.observe(el)
    observers.set(el, observer)
  },
  unmounted(el) {
    observers.get(el)?.disconnect()
  },
}
