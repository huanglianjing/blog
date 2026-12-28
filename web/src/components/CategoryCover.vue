<script>
// 分类名 -> 配图 svg 源码的 Promise，页面间切换、重复展示同一分类时不再请求。
const cache = new Map()

function loadCover(name) {
  if (!cache.has(name)) {
    const promise = fetch(`/api/category/cover?name=${encodeURIComponent(name)}`).then((resp) => {
      // 失败时后端返回的是统一响应结构的 JSON，以类型区分。
      if (!resp.ok || !resp.headers.get('content-type')?.startsWith('image/svg+xml')) {
        throw new Error('分类配图加载失败')
      }
      return resp.text()
    })
    // 失败的不留在缓存里，下次展示时重试。
    promise.catch(() => cache.delete(name))
    cache.set(name, promise)
  }
  return cache.get(name)
}
</script>

<script setup>
import { ref, watch } from 'vue'

// 分类配图：svg 以源码内联，才能用 style.css 里的 --art-* 变量跟随深浅色。
const props = defineProps({
  name: { type: String, required: true },
})

const svg = ref('')
const failed = ref(false)

watch(
  () => props.name,
  async (name) => {
    svg.value = ''
    failed.value = false
    try {
      const content = await loadCover(name)
      // 等待期间可能已切到别的分类，过期的结果丢弃。
      if (name === props.name) svg.value = content
    } catch {
      if (name === props.name) failed.value = true
    }
  },
  { immediate: true },
)
</script>

<template>
  <!-- 纯装饰，分类名就在旁边，对读屏隐藏；加载失败时不占位。 -->
  <div v-if="!failed" class="category-cover" aria-hidden="true" v-html="svg"></div>
</template>

<style scoped>
.category-cover {
  /* 与配图的 viewBox（400×120）同比例，加载前先占位，避免页面跳动。 */
  aspect-ratio: 10 / 3;
  overflow: hidden;
  background: var(--art-bg);
}

.category-cover :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
