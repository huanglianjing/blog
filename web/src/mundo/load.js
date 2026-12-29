// 单独成文件而不放进 state.js：MundoPet.vue 引用 state.js，放一起会形成循环引用，热更新时状态会裂成两份。
import modelUrl from '../assets/mundo/mundo.glb?url'

let loading = null

async function fetchModel() {
  const res = await fetch(modelUrl)
  if (!res.ok) throw new Error(`模型下载失败：${res.status}`)
  return res.arrayBuffer()
}

/** 加载 three、模型与组件；都不进首屏，长按（或鼠标停在站点名上）时才下载；
 * 模型与 three 同时下，不等 three 到了再开始。失败后清掉缓存，下次长按可重试。 */
export function loadMundo() {
  loading ??= Promise.all([
    Promise.all([import('./scene.js'), fetchModel()]).then(([m, data]) => m.parseModel(data)),
    import('../components/MundoPet.vue'),
  ]).catch((err) => {
    loading = null
    throw err
  })
  return loading
}
