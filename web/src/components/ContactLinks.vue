<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import wechatQr from '../assets/contact/wechat-qr.png'

// 首页「联系方式」：一排相连的格子，有 href 的是链接，没有的（微信）点击在格子上方弹出二维码。
const WECHAT_ID = 'moondo_'
const contacts = [
  { name: '邮箱', handle: 'huanglianjing@gmail.com', href: 'mailto:huanglianjing@gmail.com' },
  { name: '微信', handle: WECHAT_ID },
  { name: 'GitHub', handle: 'huanglianjing', href: 'https://github.com/huanglianjing' },
  {
    name: '小红书',
    handle: 'moondo',
    href: 'https://www.xiaohongshu.com/user/profile/5c3a30180000000007036f85',
  },
  { name: 'MakerWorld', handle: 'moondo', href: 'https://makerworld.com.cn/zh/@moondo' },
]

const listRef = ref(null)
const qrOpen = ref(false)

// 浮框不是模态的：点微信格子和浮框以外的地方、按 Esc、再点一次格子都会关闭。
function onPointerDown(e) {
  if (!e.target.closest?.('.has-qr')) qrOpen.value = false
}

function onKeydown(e) {
  if (e.key === 'Escape') qrOpen.value = false
}

function unlisten() {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKeydown)
}

watch(qrOpen, async (open) => {
  if (!open) {
    unlisten()
    return
  }
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKeydown)
  // 格子靠近视口顶部时上方放不下，滚动到浮框完整露出（顶栏高度由 scroll-margin 避开）
  await nextTick()
  listRef.value?.querySelector('.qr-pop')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
})

onBeforeUnmount(unlisten)

/** 各格子依次由小到大浮现，与整块的上移同时进行。 */
function play() {
  ;[...listRef.value.children].forEach((el, i) => {
    el.animate(
      [
        { opacity: 0, transform: 'scale(0.86)' },
        { opacity: 1, transform: 'none' },
      ],
      {
        duration: 600,
        delay: 120 + i * 80,
        easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
        fill: 'backwards',
      },
    )
  })
}

defineExpose({ play })

/** 外链新开标签页，mailto 交给系统处理。 */
function linkAttrs(href) {
  return href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {}
}
</script>

<template>
  <ul ref="listRef" class="contacts">
    <li v-for="(c, i) in contacts" :key="c.name" class="contact-item" :class="{ 'has-qr': !c.href }">
      <component
        :is="c.href ? 'a' : 'button'"
        class="contact"
        v-bind="
          c.href
            ? { href: c.href, ...linkAttrs(c.href) }
            : { type: 'button', 'aria-expanded': qrOpen, 'aria-controls': 'wechat-qr' }
        "
        @click="c.href || (qrOpen = !qrOpen)"
      >
        <span class="number" aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</span>
        <strong class="name">{{ c.name }}</strong>
        <span class="handle">{{ c.handle }}</span>
        <span class="arrow" aria-hidden="true">↗</span>
      </component>
      <Transition v-if="!c.href" name="qr">
        <div v-if="qrOpen" id="wechat-qr" class="qr-pop">
          <img class="qr-img" :src="wechatQr" alt="微信二维码" width="200" height="200" />
          <p class="qr-hint">扫二维码，添加我为朋友</p>
        </div>
      </Transition>
    </li>
  </ul>
</template>

<style scoped>
/* 每格用阴影各画一圈 1px 的线，相邻两格的线在 1px 缝隙里重合，形成分隔线；
 * 不要改成由容器底色透出，否则格子缩放时会露出大片底色。
 * 宽屏一行五格；中等宽度上三下二；手机上邮箱独占一行，其余两两一行，都不留空格子。 */
.contacts {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 1px;
  margin: 0;
  padding: 1px;
  list-style: none;
}

.contact-item {
  position: relative; /* 二维码浮框的定位基准 */
  display: flex;
  min-width: 0;
  box-shadow: 0 0 0 1px var(--border-card);
}

.contact {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 8.5rem;
  padding: 1.15rem 1.1rem;
  font: inherit;
  text-align: left;
  color: var(--text);
  text-decoration: none;
  background: var(--bg);
  border: 0;
  cursor: pointer;
  transition: color 0.2s ease, background 0.2s ease;
}

/* 点击区向四周各扩 1px，盖住格子间的分隔线和外框，鼠标移到线上时归相邻的某一格 */
.contact::after {
  content: '';
  position: absolute;
  inset: -1px;
}

/* 相邻格子会盖住外描边，焦点框画在格子内侧 */
.contact:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

.number {
  margin-bottom: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: var(--fs-xs);
  letter-spacing: 0.08em;
  color: var(--text-muted);
}

/* 名称与账号都写死行高：默认行高中英文不同，会让各格文字上下错开 */
.name {
  font-family: var(--font-serif);
  font-size: var(--fs-lg);
  line-height: 1.5;
  font-weight: 600;
}

.handle {
  margin-top: 0.35rem;
  overflow: hidden;
  font-size: var(--fs-sm);
  line-height: 1.5;
  color: var(--text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.arrow {
  position: absolute;
  top: 1.05rem;
  right: 1.1rem;
  font-size: var(--fs-md);
  line-height: 1.2;
  color: var(--text-disabled);
  transition: color 0.2s ease, transform 0.2s ease;
}

@media (hover: hover) {
  .contact:hover {
    color: var(--accent);
    background: var(--bg-card);
  }

  .contact:hover .arrow {
    color: var(--accent);
    transform: translate(2px, -2px);
  }
}

/* 再窄一些五格就放不下完整邮箱了 */
@media (max-width: 1060px) {
  .contacts {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  .contact-item {
    grid-column: span 2;
  }

  .contact-item:nth-child(n + 4) {
    grid-column: span 3;
  }
}

@media (max-width: 640px) {
  .contacts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .contact-item,
  .contact-item:nth-child(n + 4) {
    grid-column: auto;
  }

  .contact-item:first-child {
    grid-column: 1 / -1;
  }

  .contact {
    min-height: 7rem;
  }
}

/* 二维码浮框：贴着微信格子上边缘向上弹出，水平居中，底部小三角指向格子。层级低于顶栏（10）。 */
.qr-pop {
  position: absolute;
  bottom: calc(100% + 12px);
  left: 50%;
  z-index: 5;
  width: 232px;
  margin-left: -116px;
  padding: 1rem 15px 0.9rem;
  scroll-margin-top: calc(56px + 1rem); /* 顶栏高度 + 间距 */
  text-align: center;
  background: var(--bg-card);
  border: 1px solid var(--border-card);
  border-radius: 10px;
  box-shadow: 0 6px 18px var(--shadow);
  transform-origin: 50% 100%;
}

.qr-pop::after {
  content: '';
  position: absolute;
  bottom: -7px;
  left: 50%;
  width: 12px;
  height: 12px;
  margin-left: -6px;
  background: inherit;
  border: solid var(--border-card);
  border-width: 0 1px 1px 0;
  transform: rotate(45deg);
}

/* 图片本身就是深棕码（#4a4038）+ 暖米底（#f4f1ea，同浅色的 --bg-card），浅色下与浮框融为一体；
 * 深色下仍保持浅底深码，不要反色，否则部分扫码软件识别不了。 */
.qr-img {
  display: block;
  width: 200px;
  height: 200px;
  border-radius: 6px;
}

.qr-hint {
  margin-top: 0.6rem;
  font-size: var(--fs-sm);
  color: var(--text-secondary);
}

.qr-enter-active,
.qr-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.qr-enter-from,
.qr-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.97);
}

/* 手机上微信在左半边，居中会超出屏幕左侧，改为与格子左对齐，小三角仍指向格子 */
@media (max-width: 640px) {
  .qr-pop {
    left: 0;
    margin-left: 0;
    transform-origin: 4rem 100%;
  }

  .qr-pop::after {
    left: 4rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .contact,
  .arrow,
  .qr-enter-active,
  .qr-leave-active {
    transition: none;
  }
}
</style>
