<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const visible = ref(false)
const btnRef = ref<HTMLButtonElement | null>(null)
let observer: IntersectionObserver | null = null

const scrollToTop = () => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
  // 按钮即将隐藏时避免焦点悬空，将焦点归还页面主区域
  const main = document.querySelector('main')
  if (main instanceof HTMLElement) {
    main.focus({ preventScroll: true })
  }
}

const onFocusOut = (e: FocusEvent) => {
  if (
    e.relatedTarget === null &&
    btnRef.value &&
    getComputedStyle(btnRef.value).visibility === 'hidden'
  ) {
    const main = document.querySelector('main')
    if (main instanceof HTMLElement) {
      main.focus({ preventScroll: true })
    }
  }
}

onMounted(() => {
  if (CSS.supports('container-type', 'scroll-state')) return

  const sentinel = document.querySelector('.scroll-sentinel')
  if (!sentinel) return

  observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[0]
      if (!entry) return
      visible.value = !entry.isIntersecting
    },
    { threshold: 0 }
  )
  observer.observe(sentinel)
})

onBeforeUnmount(() => {
  observer?.disconnect()
})
</script>

<template>
  <button
    ref="btnRef"
    type="button"
    class="back-to-top"
    :class="{ visible }"
    aria-label="回到顶部"
    title="回到顶部"
    @click="scrollToTop"
    @focusout="onFocusOut"
  >
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 19V5M5 12l7-7 7 7"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </button>
</template>

<style scoped>
.back-to-top {
  position: fixed;
  right: max(20px, env(safe-area-inset-right, 20px));
  bottom: max(24px, calc(env(safe-area-inset-bottom, 0px) + 20px));
  z-index: 25;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--text);
  border: 1px solid var(--line);
  background: rgba(12, 14, 28, 0.72);
  backdrop-filter: blur(18px) saturate(160%);
  -webkit-backdrop-filter: blur(18px) saturate(160%);
  box-shadow: 0 8px 28px -8px rgba(0, 0, 0, 0.55);
  cursor: pointer;
  visibility: hidden;
  opacity: 0;
  translate: 0 16px;
  transition:
    visibility 0.25s,
    opacity 0.25s ease,
    translate 0.25s ease,
    border-color 0.25s,
    box-shadow 0.25s,
    transform 0.25s;
}

.back-to-top.visible {
  visibility: visible;
  opacity: 1;
  translate: 0 0;
}

@supports (container-type: scroll-state) {
  .back-to-top {
    visibility: hidden;
    opacity: 0;
    translate: 0 16px;
  }

  @container scroll-state(scrollable: top) {
    .back-to-top {
      visibility: visible;
      opacity: 1;
      translate: 0 0;
    }
  }
}

.back-to-top:hover {
  transform: translateY(-2px);
  border-color: rgba(34, 211, 238, 0.55);
  box-shadow: 0 10px 28px -8px rgba(34, 211, 238, 0.35);
}
</style>
