<script setup>
import { computed } from 'vue'

const props = defineProps({
  text: { type: String, default: '' },
  keyword: { type: String, default: '' },
})

// 按关键词把文本切段（命中段标 hit），用 indexOf 免去正则转义，大小写不敏感以与 SQLite LIKE 一致。
const segments = computed(() => {
  const text = props.text || ''
  const keyword = props.keyword || ''
  if (!keyword) return [{ text, hit: false }]

  const haystack = text.toLowerCase()
  const needle = keyword.toLowerCase()
  const result = []
  let from = 0
  let at = haystack.indexOf(needle)
  while (at !== -1) {
    if (at > from) result.push({ text: text.slice(from, at), hit: false })
    result.push({ text: text.slice(at, at + needle.length), hit: true })
    from = at + needle.length
    at = haystack.indexOf(needle, from)
  }
  if (from < text.length) result.push({ text: text.slice(from), hit: false })
  return result
})
</script>

<template>
  <span>
    <template v-for="(seg, i) in segments" :key="i">
      <mark v-if="seg.hit">{{ seg.text }}</mark>
      <template v-else>{{ seg.text }}</template>
    </template>
  </span>
</template>
