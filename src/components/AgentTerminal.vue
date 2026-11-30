<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { agent } from '../data/content'

interface Line { role: string; text: string }
const lines = ref<Line[]>([])
let timer = 0
let alive = true
const wait = (ms: number) => new Promise<void>((r) => (timer = window.setTimeout(r, ms)))

async function loop() {
  while (alive) {
    lines.value = []
    for (const msg of agent.demo) {
      lines.value.push({ role: msg.role, text: '' })
      const idx = lines.value.length - 1
      for (let i = 1; i <= msg.text.length && alive; i++) {
        lines.value[idx].text = msg.text.slice(0, i)
        await wait(28)
      }
      await wait(700)
    }
    await wait(3500)
  }
}
onMounted(loop)
onBeforeUnmount(() => { alive = false; clearTimeout(timer) })
</script>

<template>
  <div class="term" role="img" aria-label="Agent 对话演示">
    <div class="bar"><i /><i /><i /></div>
    <p v-for="(l, i) in lines" :key="i" :class="['ln', l.role]">{{ l.text }}</p>
  </div>
</template>

<style scoped>
.term { font-family: var(--mono); font-size: 13.5px; min-height: 210px; }
.bar { display: flex; gap: 6px; margin-bottom: 16px; }
.bar i { width: 10px; height: 10px; border-radius: 50%; background: rgba(255, 255, 255, 0.18); }
.ln { margin: 6px 0; color: var(--muted); }
.ln.user { color: var(--text); }
.ln.user::before { content: '❯ '; color: var(--c); }
.ln.agent::before { content: '◆ '; color: var(--a); }
</style>
