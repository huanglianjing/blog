// 全站日期的展示格式：后端返回 "2026-12-13" 或带时间的 "2026-12-13 22:19:19"，统一显示为 2026.12.13。
export function formatDate(date) {
  return date ? date.slice(0, 10).replaceAll('-', '.') : ''
}
