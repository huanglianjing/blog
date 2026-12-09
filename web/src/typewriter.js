/** 面包屑打字机效果的纯逻辑（与 Vue 无关）：把层级摊平成字符序列，并计算公共前缀。 */

// 删除与打字各自的总时长预算（ms），按字符分摊而非固定每字延时，避免长文章名打太久。
const ERASE_BUDGET = 200
const TYPE_BUDGET = 600
// 每字延时上下限；短面包屑的速度由 MAX_STEP 决定，调整整体速度时要一起改。
const MIN_STEP = 18
const MAX_STEP = 80

/** 把 `[{ text, to? }]` 摊平成字符数组，每个字符记住所属级（group）与 to；分隔符 `/` 也占一个字符，回退时先删它。 */
export function flattenCrumbs(crumbs) {
  const chars = []
  crumbs.forEach((crumb, i) => {
    // 分隔符自成一组，避免它跟着上一级的链接样式走。
    chars.push({ char: '/', group: `sep-${i}`, sep: true, to: null })
    for (const char of String(crumb.text)) {
      chars.push({ char, group: `crumb-${i}`, sep: false, to: crumb.to ?? null })
    }
  })
  return chars
}

/** 两序列的公共前缀长度，只比字符不比 `to`，避免某级变为可点上级时把相同文字删掉重打。 */
export function commonPrefixLength(a, b) {
  const max = Math.min(a.length, b.length)
  let i = 0
  while (i < max && a[i].char === b[i].char) i++
  return i
}

// 把总预算分摊到 count 个字符上，夹在上下限之间。count 为 0 时不会被用到。
export function stepDelay(count, erasing) {
  if (count <= 0) return erasing ? MIN_STEP / 1.5 : MIN_STEP
  const budget = erasing ? ERASE_BUDGET : TYPE_BUDGET
  const delay = Math.min(MAX_STEP, Math.max(MIN_STEP, Math.round(budget / count)))
  // 删除阶段提速到原来的 1.5 倍；输入阶段沿用原来的延时。
  return erasing ? delay / 1.5 : delay
}

/** 面包屑的无障碍文本，供读屏软件读取（动画中间态不适合朗读）。 */
export function crumbsToText(crumbs) {
  return crumbs.map((c) => c.text).join(' / ')
}
