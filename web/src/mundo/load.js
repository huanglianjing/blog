// 单独成文件而不放进 state.js：MundoPet.vue 引用 state.js，放一起会形成循环引用，热更新时状态会裂成两份。
let loading = null

/** 加载 three、模型与组件；都不进首屏，长按时才下载。失败后清掉缓存，下次长按可重试。 */
export function loadMundo() {
  loading ??= Promise.all([
    import('./scene.js').then((m) => m.loadModel()),
    import('../components/MundoPet.vue'),
  ]).catch((err) => {
    loading = null
    throw err
  })
  return loading
}
