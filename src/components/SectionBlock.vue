<script setup lang="ts">
defineProps<{ id: string; title: string }>()
</script>

<template>
  <section :id="id" v-reveal>
    <h2>{{ title }}</h2>
    <slot />
  </section>
</template>

<style scoped>
section { padding: 72px 0 24px; }
h2 { font-size: clamp(26px, 4vw, 36px); letter-spacing: -0.02em; margin-bottom: 28px; }
</style>
