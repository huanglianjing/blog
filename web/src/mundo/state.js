import { ref, shallowRef } from 'vue'

// 彩蛋共享状态：顶栏负责长按触发，components/MundoPet.vue 负责变身之后的一切。

// 'text' 站点名为普通文字；'charging' 长按蓄力中（含等待模型加载）；'out' 蒙多已经跑出来。
export const stage = ref('text')

// 变身瞬间各字母的位置与字号，变身动画从这里起飞。
export const letterRects = shallowRef([])

// 顶栏站点名元素：把蒙多拖回这里即变回文字。
export const brandEl = shallowRef(null)

// 正拖着蒙多，且指针悬在站点名上方。
export const dragging = ref(false)
export const overBrand = ref(false)

/** 记录站点名里每个字母当前的屏幕位置，供字母飞出 / 飞回动画使用。 */
export function measureLetters() {
  const el = brandEl.value
  if (!el) return []
  const { fontSize } = getComputedStyle(el)
  return [...el.querySelectorAll('.letter')].map((node) => {
    const r = node.getBoundingClientRect()
    return { char: node.textContent, x: r.left + r.width / 2, y: r.top + r.height / 2, fontSize }
  })
}

/** 彻底收场，恢复成普通文字。 */
export function reset() {
  stage.value = 'text'
  dragging.value = false
  overBrand.value = false
}
