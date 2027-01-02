<script setup>
import { computed } from 'vue'
import PixelSleigh from './PixelSleigh.vue'
import { sceneFor } from '../holiday/scenes'

const props = defineProps({
  width: { type: Number, required: true },
  holiday: { type: Object, required: true },
})

const scene = computed(() => sceneFor(props.holiday))
// 主图每格 2px，窄屏缩小。两侧根据实际剩余宽度均匀排布小图案。
const scale = computed(() => Math.min(2, (props.width - 8) / scene.value.width))
const accents = computed(() => {
  const { width, sides } = scene.value
  const start = width * scale.value / 2
  const room = props.width / 2 - start
  const count = Math.floor(room / 28)
  const result = []
  for (let i = 0; i < count; i++) {
    const offset = Math.round(start + (i + 0.5) * room / count)
    for (const sign of [-1, 1]) {
      const art = sides[(i + (sign > 0 ? 1 : 0)) % sides.length]
      const y = [0, -13, 10, -6, 14, -10, 7][i % 7] * sign
      result.push({ art, x: sign * offset, y })
    }
  }
  return result
})

// 每块点阵按中心定位，坐标取整避免半格错位。
function position({ art, x, y, flip }) {
  const left = Math.round(x - art.width / 2)
  const top = Math.round(y - art.height / 2)
  return flip ? `translate(${left + art.width} ${top}) scale(-1 1)` : `translate(${left} ${top})`
}
</script>

<template>
  <svg class="holiday" width="100%" height="56" shape-rendering="crispEdges" :data-holiday="holiday.name">
    <g :transform="`translate(${Math.round(width / 2)} 28)`">
      <g v-for="piece in accents" :key="piece.x" :transform="position(piece)" class="accent">
        <g>
          <path v-for="(d, color) in piece.art.paths" :key="color" :d="d" :fill="`var(--${color})`" />
        </g>
      </g>
      <g :transform="`scale(${scale})`">
        <PixelSleigh v-if="holiday.name === '圣诞节'" transform="translate(-21 -9)" />
        <g v-for="(piece, i) in scene.pieces" :key="i" :transform="position(piece)">
          <path v-for="(d, color) in piece.art.paths" :key="color" :d="d" :fill="`var(--${color})`" />
        </g>
      </g>
    </g>
  </svg>
</template>

<style scoped>
.holiday {
  display: block;
  /* 每组从轮廓、阴影到高光。深色背景下提亮轮廓，五官保持深色。 */
  --K: #262037;
  --N: #334775;
  --B: #467adc;
  --b: #93caff;
  --I: #594193;
  --P: #9466d9;
  --p: #d2b4ff;
  --R: #a02839;
  --r: #e54038;
  --s: #ff8461;
  --D: #88402a;
  --O: #e97924;
  --G: #df9c26;
  --g: #ffcf50;
  --Y: #fff2ad;
  --T: #166457;
  --t: #299876;
  --L: #86cb68;
  --C: #41b9b5;
  --c: #a0dfdf;
  --A: #8396ac;
  --a: #c7d5e3;
  --W: #fffefa;
  --H: #f07498;
  --h: #ffc3c8;
}

:root[data-theme='dark'] .holiday {
  --N: #6079bc;
  --B: #639bff;
  --b: #b0deff;
  --I: #8364cb;
  --P: #b18aff;
  --p: #dec7ff;
  --R: #c03b4a;
  --r: #ff5754;
  --s: #ff9a7a;
  --D: #b9653f;
  --O: #ff8930;
  --G: #ffb339;
  --g: #ffda64;
  --T: #318875;
  --t: #43b890;
  --L: #a1df7a;
  --C: #5ad4c8;
  --A: #748ca8;
  --a: #b7cde5;
  --W: #eff7ff;
}

@media (prefers-reduced-motion: no-preference) {
  /* 二进制数字分批下落，外层定位不受动画影响。 */
  [data-holiday='程序员节'] .accent > g {
    animation: fall 3s steps(12) infinite;
    animation-delay: var(--delay, 0s);
  }

  .accent:nth-child(2n) { --delay: -0.8s; }
  .accent:nth-child(3n) { --delay: -1.6s; }
  .accent:nth-child(5n) { --delay: -2.4s; }
}

@keyframes fall {
  0% { transform: translateY(-8px); opacity: 0; }
  25%, 75% { opacity: 1; }
  100% { transform: translateY(8px); opacity: 0; }
}
</style>
