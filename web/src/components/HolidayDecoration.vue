<script setup>
import { defineAsyncComponent, onMounted, onUnmounted, shallowRef } from 'vue'
import { holidayOn, PREVIEW_DATE } from '../holiday/calendar'

defineProps({ width: { type: Number, required: true } })

// 平日不下载像素画。
const PixelHoliday = defineAsyncComponent(() => import('./PixelHoliday.vue'))
const holiday = shallowRef(null)
let timer

function refresh() {
  clearTimeout(timer)
  // 附上本地时间，避免 YYYY-MM-DD 被解析为 UTC 零点。
  const today = PREVIEW_DATE ? new Date(`${PREVIEW_DATE}T12:00:00`) : new Date()
  holiday.value = holidayOn(today)
  if (!PREVIEW_DATE) {
    const midnight = new Date(today)
    midnight.setHours(24, 0, 0, 0)
    timer = setTimeout(refresh, midnight - today)
  }
}

onMounted(() => {
  refresh()
  document.addEventListener('visibilitychange', refresh)
})

onUnmounted(() => {
  clearTimeout(timer)
  document.removeEventListener('visibilitychange', refresh)
})
</script>

<template>
  <PixelHoliday v-if="holiday" :holiday="holiday" :width="width" />
</template>
