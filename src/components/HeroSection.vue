<script setup lang="ts">
import { profile } from '../data/content'
import { useTypewriter } from '../composables/useTypewriter'
const typed = useTypewriter(profile.typing)
</script>

<template>
  <section id="home" class="hero">
    <div class="tag"><i class="dot" />{{ profile.status }}</div>
    <h1>Hi，我是 <span class="grad">{{ profile.name }}</span><span class="sub">AI时代，探索新的创造与生活方式..</span></h1>
    <p class="lead">
      {{ profile.intro }}<br />
      <span class="type">{{ typed }}</span><i class="caret" />
    </p>
    <div class="cta">
      <a class="btn primary" href="#tools">看看我的作品</a>
      <a class="btn" href="#blog">读博客</a>
    </div>
  </section>
</template>

<style scoped>
.hero { min-height: 82vh; display: flex; flex-direction: column; justify-content: center; padding-top: 60px; scroll-margin-top: 120px; }
.tag {
  display: inline-flex; align-items: center; gap: 8px; align-self: flex-start; margin-bottom: 28px;
  font-family: var(--mono); font-size: 12.5px; color: var(--b); padding: 6px 14px; border-radius: 999px;
  border: 1px solid rgba(34, 211, 238, 0.28); background: rgba(34, 211, 238, 0.07);
}
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--c); box-shadow: 0 0 10px var(--c); }
h1 { font-size: clamp(40px, 8vw, 88px); line-height: 1.05; letter-spacing: -0.03em; font-weight: 700; }
.sub { display: block; margin-top: 14px; font-size: clamp(24px, 4.2vw, 48px); line-height: 1.25; font-weight: 600; letter-spacing: -0.02em; }
.lead { margin-top: 24px; max-width: 600px; color: var(--muted); font-size: clamp(16px, 2vw, 19px); }
.type { color: var(--text); font-family: var(--mono); font-size: 0.92em; }
.caret { display: inline-block; width: 9px; height: 1.1em; background: var(--b); vertical-align: -3px; margin-left: 2px; animation: blink 1s steps(1) infinite; }
@keyframes blink { 50% { opacity: 0; } }
.cta { margin-top: 36px; display: flex; gap: 12px; flex-wrap: wrap; }
</style>
