<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const spot = ref<HTMLElement | null>(null)
const move = (e: PointerEvent) => {
  if (!spot.value) return
  spot.value.style.left = e.clientX + 'px'
  spot.value.style.top = e.clientY + 'px'
}
onMounted(() => addEventListener('pointermove', move))
onBeforeUnmount(() => removeEventListener('pointermove', move))
</script>

<template>
  <div class="aurora" aria-hidden="true">
    <i class="blob b1" /><i class="blob b2" /><i class="blob b3" /><i class="blob b4" />
  </div>
  <div class="grid" aria-hidden="true" />
  <div ref="spot" class="spot" aria-hidden="true" />
</template>

<style scoped>
.aurora { position: fixed; inset: 0; z-index: -2; overflow: hidden; }
.blob { position: absolute; border-radius: 50%; filter: blur(90px); opacity: 0.5; mix-blend-mode: screen; will-change: transform; }
.b1 { width: 52vw; height: 52vw; left: -10vw; top: -12vw; background: var(--a); animation: f1 22s ease-in-out infinite alternate; }
.b2 { width: 46vw; height: 46vw; right: -12vw; top: 8vw; background: var(--b); opacity: 0.38; animation: f2 26s ease-in-out infinite alternate; }
.b3 { width: 40vw; height: 40vw; left: 25vw; top: 48vh; background: var(--d); opacity: 0.22; animation: f3 30s ease-in-out infinite alternate; }
.b4 { width: 34vw; height: 34vw; right: 5vw; bottom: -10vw; background: var(--c); opacity: 0.22; animation: f1 34s ease-in-out infinite alternate-reverse; }
@keyframes f1 { to { transform: translate(14vw, 10vh) scale(1.2); } }
@keyframes f2 { to { transform: translate(-16vw, 14vh) scale(0.85); } }
@keyframes f3 { to { transform: translate(-10vw, -14vh) scale(1.3); } }

.grid {
  position: fixed; inset: 0; z-index: -1; pointer-events: none; opacity: 0.35;
  background-image: linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px);
  background-size: 64px 64px;
  -webkit-mask-image: radial-gradient(ellipse at 50% 20%, #000, transparent 70%);
  mask-image: radial-gradient(ellipse at 50% 20%, #000, transparent 70%);
}
.spot {
  position: fixed; left: 50%; top: 30%; width: 520px; height: 520px; border-radius: 50%; pointer-events: none; z-index: -1;
  background: radial-gradient(circle, rgba(124, 92, 255, 0.18), transparent 65%); transform: translate(-50%, -50%);
}
</style>
