<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { profile } from '../data/content'

const links = [
  { href: '#home',       label: 'Home',    isAnchor: true  },
  { href: '#about',      label: '关于',    isAnchor: true  },
  { href: '#tools',      label: '工具',    isAnchor: true  },
  { href: '#agent',      label: 'Agent',   isAnchor: true  },
  { href: '/blog',       label: '博客',    isAnchor: false },
  { href: '#guestbook',  label: '留言',    isAnchor: true  },
]
</script>

<template>
  <nav>
    <div class="logo"><i class="dot" /><span>{{ profile.handle }}</span></div>
    <ul>
      <li v-for="l in links" :key="l.href">
        <!-- 博客用路由跳转，其余用锚点 -->
        <RouterLink v-if="!l.isAnchor" :to="l.href">{{ l.label }}</RouterLink>
        <a v-else :href="l.href">{{ l.label }}</a>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
nav {
  position: sticky; top: env(safe-area-inset-top, 0px); z-index: 20;
  display: flex; justify-content: space-between; align-items: center;
  width: calc(100% - 32px); max-width: 1080px; margin: 14px auto 0; padding: 10px 20px;
  border: 1px solid var(--line); border-radius: 999px;
  background: rgba(12, 14, 28, 0.55); backdrop-filter: blur(18px) saturate(160%); -webkit-backdrop-filter: blur(18px) saturate(160%);
}
.logo { font-family: var(--mono); font-weight: 500; font-size: 14px; display: flex; align-items: center; gap: 8px; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--c); box-shadow: 0 0 10px var(--c); animation: pulse 2s infinite; }
@keyframes pulse { 50% { opacity: 0.35; } }
ul { display: flex; gap: 4px; list-style: none; padding: 0; }
a, :deep(a) { color: var(--muted); text-decoration: none; font-size: 14px; padding: 6px 14px; border-radius: 999px; transition: 0.25s; white-space: nowrap; display: block; }
a:hover, :deep(a:hover), :deep(a.router-link-active) { color: var(--text); background: var(--glass); }
:deep(a.router-link-active) { color: var(--b); }
@media (max-width: 760px) { .logo span { display: none; } a, :deep(a) { padding: 6px 8px; font-size: 13px; } }
</style>
