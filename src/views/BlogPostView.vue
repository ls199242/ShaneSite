<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import AuroraBackground from '../components/AuroraBackground.vue'
import { fetchPost, postMetas } from '../composables/usePosts'
import type { Post } from '../composables/usePosts'

const route = useRoute()
const router = useRouter()

const post = ref<Post | null>(null)
const loading = ref(true)
const notFound = ref(false)
const loadError = ref(false)

// 上一篇 / 下一篇
const currentIndex = computed(() =>
  postMetas.findIndex(p => p.slug === route.params.slug)
)
const prevPost = computed(() =>
  currentIndex.value < postMetas.length - 1 ? postMetas[currentIndex.value + 1] : null
)
const nextPost = computed(() =>
  currentIndex.value > 0 ? postMetas[currentIndex.value - 1] : null
)

// 目录：从渲染后的 HTML 中提取 h2 / h3
const toc = ref<{ id: string; text: string; level: number }[]>([])
const activeTocId = ref('')

function buildToc() {
  const article = document.querySelector('.prose')
  if (!article) return
  const headings = Array.from(article.querySelectorAll('h2, h3')) as HTMLElement[]
  toc.value = headings.map((el, i) => {
    if (!el.id) el.id = `heading-${i}`
    return { id: el.id, text: el.textContent || '', level: parseInt(el.tagName[1]) }
  })
}

// 滚动时高亮目录
let observer: IntersectionObserver | null = null
function setupObserver() {
  if (observer) observer.disconnect()
  const headings = Array.from(document.querySelectorAll('.prose h2, .prose h3')) as Element[]
  observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) activeTocId.value = e.target.id
      }
    },
    { rootMargin: '-20% 0px -70% 0px' }
  )
  headings.forEach(h => observer!.observe(h))
}

// 阅读进度条
const progress = ref(0)
function onScroll() {
  const doc = document.documentElement
  const scrolled = doc.scrollTop
  const total = doc.scrollHeight - doc.clientHeight
  progress.value = total > 0 ? Math.min(100, (scrolled / total) * 100) : 0
}

async function loadPost(slug: string) {
  loading.value = true
  notFound.value = false
  loadError.value = false
  post.value = null
  toc.value = []
  try {
    const data = await fetchPost(slug)
    if (!data) {
      notFound.value = true
      return
    }
    post.value = data
    loading.value = false
    await nextTick()
    buildToc()
    setupObserver()
  } catch (err) {
    console.error('Failed to render post:', err)
    loadError.value = true
  } finally {
    loading.value = false
  }
}

watch(() => route.params.slug, (slug) => {
  if (slug) loadPost(slug as string)
}, { immediate: true })

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
})
onUnmounted(() => {
  window.removeEventListener('scroll', onScroll)
  observer?.disconnect()
})
</script>

<template>
  <AuroraBackground />

  <!-- 阅读进度条 -->
  <div class="progress-bar" :style="{ width: progress + '%' }" aria-hidden="true" />

  <div class="post-page">
    <!-- 顶部导航 -->
    <nav class="top-nav">
      <RouterLink to="/blog" class="back-link">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 12H5M12 19l-7-7 7-7"/>
        </svg>
        博客列表
      </RouterLink>
      <RouterLink to="/" class="home-link">首页</RouterLink>
    </nav>

    <!-- 加载中 -->
    <div v-if="loading" class="state-box">
      <div class="spinner" aria-label="加载中" />
    </div>

    <!-- 404 -->
    <div v-else-if="notFound" class="state-box">
      <p class="mono">404 · 文章不存在</p>
      <RouterLink to="/blog" class="btn-back">← 返回列表</RouterLink>
    </div>

    <!-- 渲染出错 -->
    <div v-else-if="loadError" class="state-box">
      <p class="mono">文章加载失败，请刷新重试</p>
      <RouterLink to="/blog" class="btn-back">← 返回列表</RouterLink>
    </div>

    <!-- 文章主体 -->
    <div v-else-if="post" class="layout">
      <!-- 正文区域 -->
      <article class="article">
        <!-- 文章头部 -->
        <header class="article-header">
          <div class="article-tags">
            <span v-for="tag in post.tags" :key="tag" class="chip">{{ tag }}</span>
          </div>
          <h1 class="article-title">{{ post.title }}</h1>
          <p class="article-summary">{{ post.summary }}</p>
          <div class="article-meta">
            <time>{{ post.date }}</time>
          </div>
          <div class="divider" />
        </header>

        <!-- Markdown 渲染内容 -->
        <div class="prose" v-html="post.content" />

        <!-- 上下篇导航 -->
        <div class="post-nav">
          <RouterLink
            v-if="prevPost"
            :to="`/blog/${prevPost.slug}`"
            class="post-nav-item prev"
          >
            <span class="nav-label">← 上一篇</span>
            <span class="nav-title">{{ prevPost.title }}</span>
          </RouterLink>
          <div v-else class="post-nav-item" />

          <RouterLink
            v-if="nextPost"
            :to="`/blog/${nextPost.slug}`"
            class="post-nav-item next"
          >
            <span class="nav-label">下一篇 →</span>
            <span class="nav-title">{{ nextPost.title }}</span>
          </RouterLink>
          <div v-else class="post-nav-item" />
        </div>
      </article>

      <!-- 右侧浮动目录（desktop only）-->
      <aside v-if="toc.length" class="toc" aria-label="文章目录">
        <p class="toc-title">目录</p>
        <ul>
          <li v-for="item in toc" :key="item.id">
            <a
              :href="`#${item.id}`"
              :class="{ active: activeTocId === item.id, 'toc-h3': item.level === 3 }"
              @click.prevent="scrollToId(item.id)"
            >{{ item.text }}</a>
          </li>
        </ul>
      </aside>
    </div>
  </div>
</template>

<style scoped>
/* ── 进度条 ── */
.progress-bar {
  position: fixed;
  top: 0;
  left: 0;
  height: 2px;
  background: linear-gradient(90deg, var(--a), var(--b), var(--c));
  z-index: 100;
  transition: width 0.1s linear;
}

.post-page { min-height: 100vh; padding-bottom: 100px; }

/* ── 导航 ── */
.top-nav {
  position: sticky;
  top: env(safe-area-inset-top, 0px);
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  max-width: 1080px;
  margin: 14px auto 0;
  padding: 10px 20px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(12, 14, 28, 0.55);
  backdrop-filter: blur(18px) saturate(160%);
  -webkit-backdrop-filter: blur(18px) saturate(160%);
}

.back-link, .home-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  color: var(--muted);
  text-decoration: none;
  padding: 4px 10px;
  border-radius: 999px;
  transition: color 0.2s, background 0.2s;
}
.back-link:hover, .home-link:hover { color: var(--text); background: var(--glass); }

/* ── 状态页 ── */
.state-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  padding: 120px 0;
}
.spinner {
  width: 32px; height: 32px;
  border: 2px solid var(--line);
  border-top-color: var(--b);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
.mono { font-family: var(--mono); color: var(--muted); font-size: 14px; }
.btn-back { color: var(--b); text-decoration: none; font-size: 14px; }

/* ── 布局 ── */
.layout {
  display: grid;
  grid-template-columns: 1fr 220px;
  gap: 48px;
  max-width: 1080px;
  margin: 48px auto 0;
  padding: 0 20px;
  align-items: start;
}

/* ── 文章 ── */
.article { min-width: 0; }

.article-header { margin-bottom: 40px; }
.article-tags { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 20px; }
.article-title {
  font-size: clamp(28px, 4vw, 42px);
  letter-spacing: -0.025em;
  line-height: 1.25;
  margin-bottom: 16px;
  background: linear-gradient(100deg, #fff 0%, #b9a8ff 40%, #67e8f9 80%);
  background-size: 200% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: shine 8s linear infinite;
}
@keyframes shine { to { background-position: -200% 0; } }

.article-summary {
  font-size: 17px;
  color: var(--muted);
  line-height: 1.65;
  margin-bottom: 16px;
}
.article-meta {
  display: flex;
  gap: 16px;
  font-family: var(--mono);
  font-size: 12.5px;
  color: var(--muted);
}
.divider { height: 1px; background: var(--line); margin-top: 28px; }

/* ── Prose (Markdown 渲染) ── */
.prose { max-width: 720px; line-height: 1.8; }

:deep(.prose) h2 {
  font-size: 24px;
  letter-spacing: -0.015em;
  margin: 48px 0 16px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line);
  color: var(--text);
}
:deep(.prose) h3 {
  font-size: 19px;
  margin: 32px 0 12px;
  color: var(--text);
}
:deep(.prose) p { margin: 0 0 16px; color: var(--text); }
:deep(.prose) a { color: var(--b); text-underline-offset: 3px; }
:deep(.prose) strong { color: var(--text); font-weight: 600; }
:deep(.prose) blockquote {
  margin: 24px 0;
  padding: 16px 20px;
  border-left: 3px solid var(--b);
  background: rgba(34, 211, 238, 0.06);
  border-radius: 0 10px 10px 0;
  color: var(--muted);
  font-style: italic;
}
:deep(.prose) code:not(pre code) {
  font-family: var(--mono);
  font-size: 0.875em;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid var(--line);
  border-radius: 5px;
  padding: 2px 6px;
  color: var(--c);
}
.article :deep(.prose) pre {
  margin: 20px 0;
  padding: 20px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: rgba(0, 0, 0, 0.35);
  overflow-x: auto;
  font-size: 14px;
  line-height: 1.65;
}
.article :deep(.prose) pre code {
  font-family: var(--mono);
  background: transparent;
  border: none;
  padding: 0;
  color: inherit;
}
:deep(.prose) table {
  width: 100%;
  border-collapse: collapse;
  margin: 20px 0;
  font-size: 14px;
}
:deep(.prose) th, :deep(.prose) td {
  padding: 10px 14px;
  border: 1px solid var(--line);
  text-align: left;
}
:deep(.prose) th { background: rgba(255,255,255,0.04); font-weight: 600; }
:deep(.prose) tr:hover { background: rgba(255,255,255,0.02); }
:deep(.prose) ul, :deep(.prose) ol {
  margin: 0 0 16px 20px;
}
:deep(.prose) li { margin-bottom: 6px; }
:deep(.prose) img {
  max-width: 100%;
  border-radius: 12px;
  margin: 20px 0;
  border: 1px solid var(--line);
}
:deep(.prose) hr {
  border: none;
  border-top: 1px solid var(--line);
  margin: 40px 0;
}

/* ── 上下篇导航 ── */
.post-nav {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-top: 64px;
  padding-top: 32px;
  border-top: 1px solid var(--line);
}
.post-nav-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 20px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: var(--glass);
  text-decoration: none;
  color: inherit;
  transition: border-color 0.25s, transform 0.25s;
}
a.post-nav-item:hover { border-color: rgba(34,211,238,0.3); transform: translateY(-2px); }
.nav-label { font-size: 12px; color: var(--muted); font-family: var(--mono); }
.nav-title { font-size: 14px; font-weight: 500; }
.next { text-align: right; }

/* ── 目录 ── */
.toc {
  position: sticky;
  top: calc(env(safe-area-inset-top, 0px) + 72px);
  max-height: calc(100vh - 100px);
  overflow-y: auto;
  padding: 20px;
  border-radius: 16px;
  border: 1px solid var(--line);
  background: var(--glass);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.toc::-webkit-scrollbar { display: none; }
.toc-title { font-size: 12px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); margin-bottom: 14px; font-family: var(--mono); }
.toc ul { list-style: none; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.toc a {
  display: block;
  font-size: 13px;
  color: var(--muted);
  text-decoration: none;
  padding: 5px 8px;
  border-radius: 7px;
  line-height: 1.4;
  transition: color 0.2s, background 0.2s;
  border-left: 2px solid transparent;
}
.toc a.toc-h3 { padding-left: 18px; font-size: 12px; }
.toc a:hover { color: var(--text); background: rgba(255,255,255,0.04); }
.toc a.active {
  color: var(--b);
  border-left-color: var(--b);
  background: rgba(34, 211, 238, 0.07);
}

/* ── 响应式 ── */
@media (max-width: 860px) {
  .layout { grid-template-columns: 1fr; }
  .toc { display: none; }
  .top-nav { width: calc(100% - 32px); }
}
@media (max-width: 540px) {
  .post-nav { grid-template-columns: 1fr; }
}
</style>
