<script setup>
import { ref, onMounted, onUnmounted, nextTick } from 'vue'
import { createScene, VIEW, PIVOT } from '../mundo/scene'
import { letterRects, measureLetters, brandEl, dragging, overBrand, reset } from '../mundo/state'

const TOPBAR = 56
const ROAM = 5 // 活动半径（模型单位），桌面上约 200px
const CORNER = 4 // 左侧没有空白时，左上角活动区的边长（模型单位）
// 每到一处停留的秒数范围，期间原地做动作
const STAY_MIN = 10
const STAY_MAX = 30
const DRAG_THRESHOLD = 5
const DOUBLE_TAP_MS = 350
const PIXEL = 2 // 像素风里一个大像素的边长（CSS 像素）
const STYLE_KEY = 'mundo-style'
const RUN_SPEED = 2.7 // 模型单位 / 秒，与 Run_0 的步幅大致吻合，过大过小都会显得滑步

// 站着时随机表演的动作，每项是依次播放的 [动画名, 循环次数]。
const SHOWS = [
  [['Laugh', 1]],
  [['Taunt', 1]],
  [['Joke', 1]],
  [['Attack1', 1]],
  [['Attack2', 1], ['Crit', 1]],
  [['Dance_In', 1], ['Dance_Loop', 3]],
  [['IdleVariant2', 1]],
]
// 被点一下时的反应，挑短促的。
const REACTIONS = [[['Laugh', 1]], [['Crit', 1]], [['Attack2', 1]]]

const canvasRef = ref(null)
const bodyRef = ref(null)
const shadowRef = ref(null)
const hitRef = ref(null)
const puffRef = ref(null)
const lettersRef = ref(null)
const letters = ref([])
const interactive = ref(false)

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

// 两种画风：'pixel' 像素风（约为写实版的 2/3 大小）、'real' 写实风。
// 目前固定只用像素风，写实风的实现保留；把 SWITCHABLE 改为 true 即恢复两种画风：
// 每次召唤换成与上次不同的一种，双击蒙多可随时切换。
const SWITCHABLE = false
const look = ref(SWITCHABLE && readStyle() === 'pixel' ? 'real' : 'pixel')
if (SWITCHABLE) saveStyle()

function readStyle() {
  try {
    return localStorage.getItem(STYLE_KEY)
  } catch {
    return null
  }
}

function saveStyle() {
  try {
    localStorage.setItem(STYLE_KEY, look.value)
  } catch {
    // 存储被禁用时只是记不住上次的画风
  }
}

let scene = null
let unit = 62 // 每模型单位对应的像素
let raf = 0
let last = 0
let alive = true

// 脚底在视口中的位置；lift 为离地高度，被拎起或下落时大于 0。
const pos = { x: 0, y: 0 }
let lift = 0
let fallSpeed = 0
let heading = 0
let wantHeading = 0
let squash = 1
let tilt = 0
let tiltSpeed = 0

// 行为：'busy' 变身中，'show' 播放队列，'run' 跑向 goal，'held' 被拎着，'fall' 松手下落，'leap' 出场跳落。
let mode = 'busy'
let queue = []
let remaining = 0
let stay = 0 // 在当前位置还要停留的秒数
let lastShow = null
let runScale = 1
const goal = { x: 0, y: 0 }
// 活动中心：被拖走后为放下的位置，只在它附近走动；没被拖过时为 null，活动区由 homeArea 决定。
let base = null
// 出场时从站点名跳到活动区的过程
const leap = { x: 0, y: 0, toX: 0, toY: 0, t: 0 }
let grab = null
let lastTap = 0

const pick = (list) => list[Math.floor(Math.random() * list.length)]
const clamp = (v, min, max) => Math.min(Math.max(v, min), Math.max(min, max))

function bounds() {
  return {
    left: unit * 1.2,
    right: document.documentElement.clientWidth - unit * 1.2,
    top: TOPBAR + unit * 2.3,
    bottom: window.innerHeight - unit * 0.4,
  }
}

function clampPos(p) {
  const b = bounds()
  p.x = clamp(p.x, b.left, b.right)
  p.y = clamp(p.y, b.top, b.bottom)
}

/**
 * 出场后的初始活动区（脚底坐标范围），始终在顶栏以下：
 * 主体左侧有空白就待在空白里，不踩到主体；放不下（手机、窄窗口）则待在左上角一小块。
 * 每次起跑时现量，切换页面、缩放窗口后自然跟着变。
 */
function homeArea() {
  const b = bounds()
  // 上方多留些，免得挥起的刀伸到顶栏上
  const top = Math.min(b.bottom, TOPBAR + unit * 3.4)
  const content = document.querySelector('main > *')?.getBoundingClientRect().left ?? 0
  if (content >= unit * 2.6) {
    // 右侧同样留出挥刀的余量；空白太宽时只用靠近主体的一段
    const right = Math.max(b.left, content - unit * 2.1)
    return {
      left: Math.max(b.left, right - unit * ROAM * 2),
      right,
      top,
      bottom: Math.min(b.bottom, top + unit * ROAM * 2),
    }
  }
  return {
    left: b.left,
    right: clamp(b.left + unit * CORNER, b.left, b.right),
    top,
    bottom: Math.min(b.bottom, top + unit * CORNER),
  }
}

/** 当前活动区；r 为圆形半径，初始活动区是矩形、没有 r。 */
function roamArea() {
  if (!base) return homeArea()
  const b = bounds()
  const r = unit * ROAM
  return {
    left: Math.max(b.left, base.x - r),
    right: Math.min(b.right, base.x + r),
    top: Math.max(b.top, base.y - r),
    bottom: Math.min(b.bottom, base.y + r),
    r,
  }
}

function onResize() {
  unit = window.innerWidth <= 480 ? 46 : 62
  let size = unit * VIEW.half * 2
  if (look.value === 'pixel') {
    // 画布取大像素的整数倍，放大后每个格子才一样大
    const cells = Math.round((size * 2) / 3 / PIXEL)
    size = cells * PIXEL
    unit = size / (VIEW.half * 2)
    scene.resize(size, cells)
  } else {
    scene.resize(size)
  }
  canvasRef.value.style.width = canvasRef.value.style.height = `${size}px`
  if (mode !== 'held' && mode !== 'leap') clampPos(pos)
  clampPos(goal)
  if (base) clampPos(base)
}

function show(steps) {
  mode = 'show'
  queue = [...steps]
  wantHeading = (Math.random() - 0.5) * 0.9
  nextStep()
}

function nextStep() {
  const [name, loops] = queue.shift()
  remaining = scene.play(name, { loops })
}

function run() {
  const { left, right, top, bottom, r } = roamArea()
  const size = r ? r * 2 : Math.hypot(right - left, bottom - top)
  // 在活动区内挑落点，多试几次尽量选远一点的，免得原地小碎步；实在没有合适的就回到中心。
  goal.x = base ? base.x : (left + right) / 2
  goal.y = base ? base.y : (top + bottom) / 2
  for (let i = 0; i < 12; i++) {
    const x = left + Math.random() * Math.max(0, right - left)
    const y = top + Math.random() * Math.max(0, bottom - top)
    if (r && Math.hypot(x - base.x, y - base.y) > r) continue
    goal.x = x
    goal.y = y
    if (Math.hypot(x - pos.x, y - pos.y) > size * 0.3) break
  }
  // 路程太短时冲刺刚起步就停，看着别扭
  const sprint = Math.hypot(goal.x - pos.x, goal.y - pos.y) > unit * 4 && Math.random() < 0.3
  mode = 'run'
  runScale = sprint ? 1.7 : 1
  scene.play(sprint ? 'Run_Homeguard' : 'Run_0', { loops: Infinity, speed: sprint ? 1.3 : 1 })
}

/** 重新计时：在当前位置再停留一段时间。 */
function linger() {
  stay = STAY_MIN + Math.random() * (STAY_MAX - STAY_MIN)
}

/** 停留时间没用完就接着表演，用完了才走向下一个地方。 */
function decide() {
  if (stay <= 0.05) {
    run()
    return
  }
  // 只挑剩余时间内演得完的动作，且不与上一个重复；偶尔或演不完时就站着歇会儿
  const fits = SHOWS.filter((steps) => steps !== lastShow && scene.duration(steps) <= stay + 0.2)
  if (fits.length && Math.random() < 0.85) {
    lastShow = pick(fits)
    show(lastShow)
  } else {
    show([['idleFix', Infinity]])
    remaining = fits.length ? Math.min(stay, 1.5) : stay
  }
}

function update(dt) {
  if (mode === 'show') {
    remaining -= dt
    stay -= dt
    if (remaining <= 0) {
      if (queue.length) nextStep()
      else decide()
    }
  } else if (mode === 'run') {
    const dx = goal.x - pos.x
    const dy = goal.y - pos.y
    const dist = Math.hypot(dx, dy)
    const step = RUN_SPEED * runScale * unit * dt
    if (dist <= step + 1) {
      linger()
      decide()
    } else {
      wantHeading = Math.atan2(dx, dy)
      // 还没转过身时先慢下来，避免侧着或倒着滑行。
      const facing = Math.max(0, Math.cos(wantHeading - heading))
      pos.x += (dx / dist) * step * facing
      pos.y += (dy / dist) * step * facing
    }
  } else if (mode === 'leap') {
    leap.t += dt
    // 先在站点名处停一下，让爆开的动画看得清，再跳出去
    const t = clamp((leap.t - 0.4) / 0.6, 0, 1)
    pos.x = leap.x + (leap.toX - leap.x) * t
    pos.y = leap.y + (leap.toY - leap.y) * t
    lift = unit * 4 * t * (1 - t)
    if (t === 1) {
      squash = 0.72
      linger()
      show([['Laugh', 1]])
    }
  } else if (mode === 'held') {
    lift += (unit * 0.45 - lift) * Math.min(1, dt * 12)
  } else if (mode === 'fall') {
    fallSpeed += unit * 40 * dt
    lift -= fallSpeed * dt
    if (lift <= 0) {
      lift = 0
      squash = 0.72
      linger()
      show([['Stunned', 1], ...pick(REACTIONS)])
    }
  }

  // 朝向沿较短的一侧转过去
  const diff = Math.atan2(Math.sin(wantHeading - heading), Math.cos(wantHeading - heading))
  heading += diff * Math.min(1, dt * 9)
  squash += (1 - squash) * Math.min(1, dt * 9)
  // 被拎着时像钟摆一样晃，松手后回正
  tiltSpeed += (-tilt * 90 - tiltSpeed * 7) * dt
  tilt += tiltSpeed * dt
}

function paint() {
  const pixel = look.value === 'pixel'
  // 像素风的位移也对齐到格子
  const snap = (v) => (pixel ? Math.round(v / PIXEL) * PIXEL : v)
  const left = snap(pos.x - unit * VIEW.half)
  const top = snap(pos.y - lift - unit * VIEW.top)
  bodyRef.value.style.transform = `translate(${left}px, ${top}px) rotate(${pixel ? 0 : tilt}deg)`
  const s = 1 - Math.min(0.45, lift / (unit * 2))
  shadowRef.value.style.transform = `translate(${snap(pos.x)}px, ${snap(pos.y)}px) scale(${s})`
}

function frame(now) {
  raf = requestAnimationFrame(frame)
  // 切走标签页再回来时间隔会很大，截断以免一步瞬移
  const dt = Math.min((now - last) / 1000, 0.05)
  last = now
  update(dt)
  paint()
  scene.render(dt, heading, squash, tilt)
}

function onDown(e) {
  if (!interactive.value || !e.isPrimary || e.button !== 0) return
  hitRef.value.setPointerCapture(e.pointerId)
  grab = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    lastX: e.clientX,
    // 抓取点到脚底的偏移必须在按下时就记住：鼠标甩得快时，第一次 move 就已离开很远，
    // 那时再算会把这段距离也算进偏移，拖动全程都与鼠标隔着一大截。
    dx: pos.x - e.clientX,
    dy: pos.y - e.clientY,
    moved: false,
  }
}

function onMove(e) {
  if (!grab || e.pointerId !== grab.id) return
  // 按键其实已经松开（如在窗口外松手而没收到 pointerup）：就地放下
  if (!e.buttons) {
    onUp(e)
    return
  }
  if (!grab.moved) {
    if (Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < DRAG_THRESHOLD) return
    grab.moved = true
    mode = 'held'
    dragging.value = true
    wantHeading = 0
    scene.play('KnockUp', { loops: Infinity, speed: 1.6 })
  }
  tiltSpeed += clamp((e.clientX - grab.lastX) * 6, -160, 160)
  grab.lastX = e.clientX
  // 拖动中不做边界限制，才能一路拖到顶栏的站点名上；松手时再拉回可活动范围。
  pos.x = e.clientX + grab.dx
  pos.y = e.clientY + grab.dy
  overBrand.value = isOverBrand(e)
}

function isOverBrand(e) {
  const r = brandEl.value?.getBoundingClientRect()
  return !!r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
}

function onUp(e) {
  if (!grab || e.pointerId !== grab.id) return
  const { moved } = grab
  grab = null
  if (!moved) {
    if (e.type !== 'pointerup' || mode === 'leap') return
    if (SWITCHABLE && e.timeStamp - lastTap < DOUBLE_TAP_MS) {
      lastTap = 0
      switchLook()
    } else {
      lastTap = e.timeStamp
      linger()
      show(pick(REACTIONS))
    }
    return
  }
  const back = e.type === 'pointerup' && isOverBrand(e)
  dragging.value = false
  overBrand.value = false
  if (back) {
    goHome()
    return
  }
  const { x, y } = pos
  clampPos(pos)
  base = { ...pos }
  // 被拉回范围内时把位移折算成离地高度，看起来是掉下来而不是瞬移。
  if (x === pos.x) lift = Math.max(0, lift + pos.y - y)
  fallSpeed = 0
  mode = 'fall'
}

/** 在一阵烟雾里换成另一种画风，位置和正在做的动作都不变。 */
function switchLook() {
  look.value = look.value === 'pixel' ? 'real' : 'pixel'
  saveStyle()
  onResize()
  puff(pos.x, pos.y - unit * 1.2)
  popIn()
}

const finished = (animation) => animation.finished.catch(() => {})

/** 站点名的中心点。 */
function brandCenter() {
  const list = letterRects.value
  if (!list.length) return { x: 0, y: TOPBAR / 2 }
  return { x: (list[0].x + list[list.length - 1].x) / 2, y: list[0].y }
}

/** 变身瞬间的紫色烟雾。 */
function puff(x, y) {
  for (const [i, el] of [...puffRef.value.children].entries()) {
    const angle = (i / puffRef.value.children.length) * Math.PI * 2
    const r = unit * (1.3 + (i % 3) * 0.4)
    el.animate(
      [
        { transform: `translate(${x}px, ${y}px) scale(0.3)`, opacity: 0.9 },
        {
          transform: `translate(${x + Math.cos(angle) * r}px, ${y + Math.sin(angle) * r}px) scale(1.5)`,
          opacity: 0,
        },
      ],
      {
        duration: 650 + (i % 3) * 120,
        easing: look.value === 'pixel' ? 'steps(7)' : 'cubic-bezier(0.15, 0.7, 0.3, 1)',
      },
    )
  }
}

const at = (x, y, scale, rotate = 0) =>
  `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${rotate}deg) scale(${scale})`

/** 从站点名跳到活动区里最近的一处，稍微往里一点，不紧贴顶栏。 */
function startLeap() {
  const area = homeArea()
  leap.x = pos.x
  leap.y = pos.y
  leap.toX = clamp(pos.x, area.left, area.right)
  leap.toY = area.top + (area.bottom - area.top) * 0.25
  leap.t = 0
  mode = 'leap'
  scene.play('KnockUp', { loops: Infinity, speed: 1.6 })
}

/** 出场：站点名原地炸开，字母碎片四散落下，蒙多同时从中蹦出来，再跳进活动区。 */
async function transformIn() {
  const { x, y } = brandCenter()
  puff(x, y)
  startLeap()
  wantHeading = 0
  shadowRef.value.style.opacity = 1
  canvasRef.value.style.opacity = 1
  interactive.value = true
  popIn()
  if (reduceMotion) return
  letters.value = letterRects.value
  await nextTick()
  await Promise.all(
    [...lettersRef.value.children].map((el, i) => {
      const from = letters.value[i]
      const side = i - (letters.value.length - 1) / 2
      // 站点名贴着视口顶部，碎片主要向两侧和下方飞才看得见
      const dx = side * 34 + (Math.random() - 0.5) * 30
      const dy = 20 + Math.random() * 50
      const spin = (side < 0 ? -1 : 1) * (240 + Math.random() * 240)
      return finished(
        el.animate(
          [
            { transform: at(from.x, from.y, 1), opacity: 1, easing: 'cubic-bezier(0.1, 0.8, 0.4, 1)' },
            {
              transform: at(from.x + dx, from.y + dy, 1.7, spin * 0.6),
              opacity: 1,
              offset: 0.4,
              easing: 'ease-in',
            },
            { transform: at(from.x + dx * 1.5, from.y + dy + 130, 0.8, spin), opacity: 0 },
          ],
          { duration: 900, fill: 'both' },
        ),
      )
    }),
  )
  if (alive && mode !== 'busy') letters.value = []
}

function popIn() {
  canvasRef.value.animate(
    [
      { transform: 'scale(0.2)', filter: 'brightness(3)' },
      { transform: 'scale(1.18)', filter: 'brightness(1.8)', offset: 0.6 },
      { transform: 'scale(1)', filter: 'brightness(1)' },
    ],
    { duration: 480, easing: 'ease-out' },
  )
}

/** 退场：炸回字母，飞回顶栏站点名的位置。 */
async function goHome() {
  mode = 'busy'
  interactive.value = false
  shadowRef.value.style.opacity = 0
  const target = measureLetters()
  const cy = pos.y - lift - unit * 1.2
  await finished(
    canvasRef.value.animate(
      [
        { transform: 'scale(1)', filter: 'brightness(1)' },
        { transform: 'scale(0.1)', filter: 'brightness(3)' },
      ],
      { duration: 260, easing: 'ease-in', fill: 'forwards' },
    ),
  )
  if (!alive) return
  puff(pos.x, cy)
  if (!reduceMotion) {
    letters.value = target
    await nextTick()
    await Promise.all(
      [...lettersRef.value.children].map((el, i) =>
        finished(
          el.animate(
            [
              { transform: at(pos.x, cy, 0.3, i % 2 ? 360 : -360) },
              { transform: at(pos.x + (i - 2.5) * unit * 0.6, cy + unit, 1.6), offset: 0.45 },
              { transform: at(target[i].x, target[i].y, 1) },
            ],
            { duration: 700, delay: i * 40, easing: 'ease-in-out', fill: 'both' },
          ),
        ),
      ),
    )
  }
  if (alive) reset()
}

onMounted(() => {
  try {
    scene = createScene(canvasRef.value)
  } catch (err) {
    // 浏览器不支持或禁用了 WebGL：悄悄变回文字
    console.warn('蒙多出场失败', err)
    reset()
    return
  }
  onResize()
  // 就在站点名的位置现身：头顶略低于视口上缘，身体盖住站点名，随后跳进活动区
  pos.x = Math.max(brandCenter().x, unit * 1.2)
  pos.y = unit * 2.65
  scene.play('idleFix', { loops: Infinity })
  window.addEventListener('resize', onResize)
  last = performance.now()
  raf = requestAnimationFrame(frame)
  transformIn()
})

onUnmounted(() => {
  alive = false
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', onResize)
  scene?.dispose()
})
</script>

<template>
  <!-- 纯装饰彩蛋，对读屏软件隐藏；除蒙多身体外不拦截任何鼠标事件 -->
  <div class="mundo" :class="look" aria-hidden="true">
    <div ref="shadowRef" class="shadow" />
    <div
      ref="bodyRef"
      class="body"
      :style="{ transformOrigin: `50% ${((VIEW.top - PIVOT) / (VIEW.half * 2)) * 100}%` }"
    >
      <canvas ref="canvasRef" class="canvas" />
      <div
        ref="hitRef"
        class="hit"
        :class="{ interactive, dragging }"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
        @lostpointercapture="onUp"
      />
    </div>
    <div ref="puffRef"><i v-for="n in 12" :key="n" class="puff" /></div>
    <div ref="lettersRef">
      <span v-for="(l, i) in letters" :key="i" class="fly" :style="{ fontSize: l.fontSize }">{{ l.char }}</span>
    </div>
  </div>
</template>

<style scoped>
/* 高于顶栏（z-index: 10），这样才能把他拖到站点名上；搜索浮层在 top layer，仍盖住他 */
.mundo {
  position: fixed;
  inset: 0;
  z-index: 20;
  overflow: hidden;
  pointer-events: none;
}

.body,
.shadow,
.puff,
.fly {
  position: absolute;
  top: 0;
  left: 0;
}

.body {
  will-change: transform;
}

.canvas {
  display: block;
  opacity: 0;
  transform-origin: 50% 60%;
}

.shadow {
  width: 104px;
  height: 36px;
  margin: -18px 0 0 -52px;
  background: radial-gradient(closest-side, rgba(0, 0, 0, 0.35), transparent);
  opacity: 0;
}

/* 只有身体这一块可抓，画布四周的留白照常点到下面的内容 */
.hit {
  position: absolute;
  left: 34%;
  right: 34%;
  top: 39%;
  bottom: 23%;
}

.hit.interactive {
  cursor: grab;
  pointer-events: auto;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.hit.interactive.dragging {
  cursor: grabbing;
}

.puff {
  width: 56px;
  height: 56px;
  margin: -28px 0 0 -28px;
  background: radial-gradient(closest-side, var(--mundo), transparent);
  border-radius: 50%;
  opacity: 0;
}

.fly {
  font-family: var(--font-serif);
  font-weight: 700;
  line-height: 1;
  color: var(--mundo);
}

/* 像素风：画布按最近邻放大，影子和烟雾也改成硬边方块 */
.pixel .canvas {
  image-rendering: pixelated;
}

.pixel .shadow {
  width: 64px;
  height: 16px;
  margin: -8px 0 0 -32px;
  background: rgba(0, 0, 0, 0.25);
  clip-path: polygon(
    20px 0, 44px 0, 44px 2px, 54px 2px, 54px 4px, 60px 4px, 60px 6px, 64px 6px,
    64px 10px, 60px 10px, 60px 12px, 54px 12px, 54px 14px, 44px 14px, 44px 16px, 20px 16px,
    20px 14px, 10px 14px, 10px 12px, 4px 12px, 4px 10px, 0 10px,
    0 6px, 4px 6px, 4px 4px, 10px 4px, 10px 2px, 20px 2px
  );
}

.pixel .puff {
  width: 16px;
  height: 16px;
  margin: -8px 0 0 -8px;
  background: var(--mundo);
  border-radius: 0;
}

@media (max-width: 480px) {
  .real .shadow {
    width: 78px;
    height: 28px;
    margin: -14px 0 0 -39px;
  }
}
</style>
