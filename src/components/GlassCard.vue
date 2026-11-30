<script setup lang="ts">
import { ref } from 'vue'

const el = ref<HTMLElement | null>(null)
// 鼠标位置写入 CSS 变量，驱动聚光与流光边框
const onMove = (e: PointerEvent) => {
  const node = el.value
  if (!node) return
  const r = node.getBoundingClientRect()
  node.style.setProperty('--mx', e.clientX - r.left + 'px')
  node.style.setProperty('--my', e.clientY - r.top + 'px')
}
</script>

<template>
  <component :is="($attrs.href ? 'a' : 'div')" ref="el" class="card" @pointermove="onMove">
    <slot />
  </component>
</template>

<style scoped>
.card {
  position: relative; display: block; padding: 24px; border-radius: 20px; overflow: hidden;
  color: inherit; text-decoration: none;
  border: 1px solid var(--line); background: var(--glass);
  backdrop-filter: blur(20px) saturate(150%); -webkit-backdrop-filter: blur(20px) saturate(150%);
  transition: transform 0.35s, border-color 0.35s;
}
.card::before, .card::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; opacity: 0; transition: opacity 0.35s; }
.card::before { background: radial-gradient(360px circle at var(--mx, 50%) var(--my, 50%), rgba(124, 92, 255, 0.22), transparent 60%); }
.card::after {
  padding: 1px;
  background: radial-gradient(240px circle at var(--mx, 50%) var(--my, 50%), rgba(103, 232, 249, 0.9), transparent 70%);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
  mask-composite: exclude;
}
.card:hover { transform: translateY(-4px); }
.card:hover::before, .card:hover::after { opacity: 1; }
</style>
