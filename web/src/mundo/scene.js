import {
  AnimationMixer,
  Group,
  LoopOnce,
  LoopRepeat,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createPixelPass } from './pixel.js'

// 画布取景范围（模型单位，蒙多身高约 2.3）：四周留足挥刀的余量，否则刀会被画布边缘裁掉。
export const VIEW = { half: 3.1, top: 4.7, bottom: -1.5 }
// 相机俯角：略微俯视，使上下跑动看起来是在地面上走远走近。
const PITCH = 0.45
// 被拎起时摇晃的支点高度，约在胸口。
export const PIVOT = 1.6
// 像素风按逐帧动画的节奏播放，朝向也只取 8 个，更像手绘精灵图。
const PIXEL_FPS = 12
const PIXEL_TURN = Math.PI / 4

let model = null

/** 解析下载好的 glb，须在 createScene 之前完成。 */
export async function parseModel(data) {
  model = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, '')
}

/** 创建蒙多的渲染场景；脚底原点固定在画布内 VIEW 决定的位置，位移由外部移动画布完成。 */
export function createScene(canvas) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  const scene = new Scene()
  const root = model.scene
  // 蒙皮后的实际范围与静态包围盒不符，关掉剔除以免动作幅度大时整块消失。
  root.traverse((o) => {
    o.frustumCulled = false
  })
  // 像素风的摇晃在场景内旋转：若用 CSS 旋转画布，像素格子会跟着歪掉。
  const swing = new Group()
  swing.position.y = PIVOT
  root.position.y = -PIVOT
  swing.add(root)
  scene.add(swing)

  const camera = new OrthographicCamera(-VIEW.half, VIEW.half, VIEW.top, VIEW.bottom, 0.1, 100)
  camera.position.set(0, Math.sin(PITCH) * 20, Math.cos(PITCH) * 20)
  camera.lookAt(0, 0, 0)

  const mixer = new AnimationMixer(root)
  let current = null
  let pixel = null // 像素风后处理，写实风时为 null
  let pending = 0

  return {
    /** 一串 [动画名, 循环次数] 依次播完所需秒数。 */
    duration(steps) {
      return steps.reduce(
        (sum, [name, loops]) => sum + model.animations.find((a) => a.name === name).duration * loops,
        0,
      )
    },
    /** 切到某段动画，返回播完所需秒数；loops 为 Infinity 时一直循环。 */
    play(name, { loops = 1, speed = 1, fade = 0.2 } = {}) {
      const clip = model.animations.find((a) => a.name === name)
      const next = mixer.clipAction(clip)
      const prev = current
      next.reset()
      next.setLoop(loops === 1 ? LoopOnce : LoopRepeat, loops)
      next.clampWhenFinished = true
      next.setEffectiveTimeScale(speed).setEffectiveWeight(1).play()
      if (prev && prev !== next) prev.crossFadeTo(next, fade, false)
      current = next
      return (clip.duration * loops) / speed
    },
    /**
     * heading 为朝向（0 正对屏幕）；squash 为 1 时不变形，小于 1 压扁；
     * tilt 为摇晃角度（度），只有像素风在这里处理，写实风由外部旋转画布。
     */
    render(dt, heading, squash, tilt) {
      if (pixel) {
        pending += dt
        if (pending < 1 / PIXEL_FPS) return
        dt = pending
        pending = 0
        heading = Math.round(heading / PIXEL_TURN) * PIXEL_TURN
      }
      mixer.update(dt)
      swing.rotation.z = pixel ? (-tilt * Math.PI) / 180 : 0
      root.rotation.y = heading
      root.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash))
      if (pixel) pixel.render(scene, camera)
      else renderer.render(scene, camera)
    },
    /** size 为画布边长（CSS 像素）；cells 大于 0 时用像素风，表示每边的大像素个数。 */
    resize(size, cells = 0) {
      if (cells) {
        pixel ??= createPixelPass(renderer)
        pixel.resize(cells)
        renderer.setPixelRatio(1)
        renderer.setSize(cells, cells, false)
        pending = 1 // 改尺寸会清空画布，下一帧立即重画
      } else {
        pixel?.dispose()
        pixel = null
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
        renderer.setSize(size, size, false)
      }
    },
    dispose() {
      mixer.stopAllAction()
      mixer.uncacheRoot(root)
      swing.remove(root)
      pixel?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
