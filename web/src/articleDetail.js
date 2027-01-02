// 文章详情页静态引入了 highlight.js（gzip 后约 70KB），首屏用不到，故单独成 chunk。
let loading = null

/** 下载详情页组件，重复调用共用同一次下载；失败后再次调用会重试。 */
export function loadArticleDetail() {
  loading ??= import('./views/ArticleDetailView.vue')
    .then((m) => m.default)
    .catch((e) => {
      loading = null
      throw e
    })
  return loading
}

/** 首屏资源加载完后提前下载，点进文章时就不用再等。 */
export function preloadArticleDetail() {
  const start = () => loadArticleDetail().catch(() => {}) // 失败不影响当前页面，进入文章时会重试
  if (document.readyState === 'complete') start()
  else window.addEventListener('load', start, { once: true })
}
