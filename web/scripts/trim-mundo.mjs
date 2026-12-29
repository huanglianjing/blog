// 从原始 glb 生成彩蛋用的精简模型。只在换模型 / 增减动画时手动运行，依赖不进 package.json：
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
//   node scripts/trim-mundo.mjs <原始.glb> src/assets/mundo/mundo.glb
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { prune, dedup, resample, textureCompress, meshopt } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'

const [src, out] = process.argv.slice(2)

// 与 MundoPet.vue 里会播放的动画保持一致。
const KEEP = new Set([
  'idleFix', 'IdleVariant2', 'Run_0', 'Run_Homeguard', 'Attack1', 'Attack2', 'Crit',
  'Laugh', 'Taunt', 'Joke', 'Dance_In', 'Dance_Loop', 'KnockUp', 'Stunned',
])
// 大招形态、写字板、脚牌不显示。
const HIDDEN = /Ult$|^Clipboard$|^ToeTag$/
// 误差上限（模型单位 / 四元数分量）。沿骨骼链会累积，此值下顶点最大偏差约 0.44px；放宽到 1e-3 会到 2px 以上。
const EPS = 2e-4

await MeshoptEncoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(src)
const root = doc.getRoot()

function dropChannel(anim, channel) {
  const sampler = channel.getSampler()
  channel.dispose()
  if (!anim.listChannels().some((c) => c.getSampler() === sampler)) sampler.dispose()
}

for (const anim of root.listAnimations()) {
  if (KEEP.has(anim.getName())) continue
  for (const c of anim.listChannels()) dropChannel(anim, c)
  anim.dispose()
}

const influential = new Set() // 真正带动顶点的骨骼及其祖先
const [skin] = root.listSkins()
const joints = skin.listJoints()
for (const mesh of root.listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    if (HIDDEN.test(prim.getMaterial().getName())) {
      mesh.removePrimitive(prim)
      prim.dispose()
      continue
    }
    prim.setAttribute('NORMAL', null) // 无光照材质用不到法线
    const j = prim.getAttribute('JOINTS_0')
    const w = prim.getAttribute('WEIGHTS_0')
    const je = []
    const we = []
    for (let i = 0; i < j.getCount(); i++) {
      j.getElement(i, je)
      w.getElement(i, we)
      we.forEach((v, k) => {
        if (v > 0) for (let n = joints[je[k]]; n && !influential.has(n); n = n.getParentNode()) influential.add(n)
      })
    }
  }
}

// 全程不变的轨道：若某个骨骼属性在每段动画里都有值，就把最常见的常量写成静止姿态，
// 与静止姿态相同的轨道即可删除（播放器对缺失的轨道会回落到静止姿态）。
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= EPS)
const same = (path, a, b) => near(a, b) || (path === 'rotation' && near(a, b.map((v) => -v)))
const GET = { translation: 'getTranslation', rotation: 'getRotation', scale: 'getScale' }
const SET = { translation: 'setTranslation', rotation: 'setRotation', scale: 'setScale' }
const groups = new Map()
for (const anim of root.listAnimations()) {
  for (const channel of anim.listChannels()) {
    const node = channel.getTargetNode()
    const path = channel.getTargetPath()
    if (!influential.has(node)) {
      dropChannel(anim, channel)
      continue
    }
    const output = channel.getSampler().getOutput()
    const first = output.getElement(0, [])
    let constant = first
    for (let i = 1; i < output.getCount() && constant; i++) {
      if (!same(path, output.getElement(i, []), first)) constant = null
    }
    const byPath = groups.get(node) ?? groups.set(node, {}).get(node)
    ;(byPath[path] ??= []).push({ anim, channel, constant })
  }
}
let kept = 0
let dropped = 0
for (const [node, byPath] of groups) {
  for (const [path, entries] of Object.entries(byPath)) {
    let rest = node[GET[path]]()
    if (entries.length === KEEP.size) {
      const constants = entries.map((e) => e.constant).filter(Boolean)
      const votes = (c) => constants.filter((o) => same(path, o, c)).length
      constants.sort((a, b) => votes(b) - votes(a))
      if (constants.length) {
        rest = constants[0]
        node[SET[path]](rest)
      }
    }
    for (const { anim, channel, constant } of entries) {
      if (constant && same(path, constant, rest)) {
        dropChannel(anim, channel)
        dropped++
      } else kept++
    }
  }
}

await doc.transform(
  resample({ tolerance: EPS }),
  prune({ keepLeaves: true }),
  dedup({ keepUniqueNames: true }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 85 }),
  meshopt({ encoder: MeshoptEncoder, level: 'high' }),
)
await io.write(out, doc)
console.log(`动画 ${root.listAnimations().length} 段，轨道保留 ${kept}、删除 ${dropped}`)
