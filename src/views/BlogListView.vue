<script setup lang="ts">
import { ref, computed } from 'vue'
import { RouterLink } from 'vue-router'
import AuroraBackground from '../components/AuroraBackground.vue'
import { postMetas } from '../composables/usePosts'

// 收集所有标签
const allTags = computed(() => {
  const set = new Set<string>()
  postMetas.forEach(p => p.tags.forEach(t => set.add(t)))
  return Array.from(set)
})

const activeTag = ref<string | null>(null)

const filtered = computed(() =>
  activeTag.value
    ? postMetas.filter(p => p.tags.includes(activeTag.value!))
    : postMetas
)

// 第一篇做 hero 大卡
const heroPost = computed(() => filtered.value[0] ?? null)
const restPosts = computed(() => filtered.value.slice(1))

function toggleTag(tag: string) {
  activeTag.value = activeTag.value === tag ? null : tag
}

// 估算阅读时间（约 300 字/分钟）
function readingTime(summary: string) {
  const words = summary.length
  return Math.max(1, Math.ceil(words / 150)) + ' 分钟'
}
</script>

<template>
  <AuroraBackground />

  <div class="blog-page">
    <!-- 顶部导航栏 -->
    <nav class="top-nav">
      <RouterLink to="/" class="back-link">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 12H5M12 19l-7-7 7-7"/>
        </svg>
        首页
      </RouterLink>
      <span class="nav-title">Blog</span>
      <span class="post-count">{{ postMetas.length }} 篇文章</span>
    </nav>

    <main class="blog-main">
      <!-- 页头：靠左对齐，与首页 Hero 保持一致 -->
      <header class="page-header">
        <h1><span class="grad">Shane's Writing</span></h1>
        <p class="subtitle">记录探索过的技术，思考过的想法</p>
      </header>

      <!-- 主体双栏：左侧分类筛选栏 + 右侧文章列表 -->
      <div class="blog-layout">
        <aside class="sidebar" aria-label="文章分类筛选">
          <div class="sidebar-panel">
            <p class="sidebar-title">分类筛选</p>
            <div class="tag-filter" role="group" aria-label="按标签筛选">
              <button
                class="tag-btn"
                :class="{ active: activeTag === null }"
                @click="activeTag = null"
              >
                <span class="tag-name">全部文章</span>
                <span class="cnt">{{ postMetas.length }}</span>
              </button>
              <button
                v-for="tag in allTags"
                :key="tag"
                class="tag-btn"
                :class="{ active: activeTag === tag }"
                @click="toggleTag(tag)"
              >
                <span class="tag-name">{{ tag }}</span>
                <span class="cnt">{{ postMetas.filter(p => p.tags.includes(tag)).length }}</span>
              </button>
            </div>
          </div>
        </aside>

        <section class="content" aria-label="文章列表">
          <!-- Hero 大卡（第一篇） -->
          <RouterLink
            v-if="heroPost"
            :to="`/blog/${heroPost.slug}`"
            class="hero-link"
          >
            <article class="hero-card">
              <div class="hero-badge">最新</div>
              <div class="hero-tags">
                <span v-for="tag in heroPost.tags" :key="tag" class="chip">{{ tag }}</span>
              </div>
              <h2 class="hero-title">{{ heroPost.title }}</h2>
              <p class="hero-summary">{{ heroPost.summary }}</p>
              <div class="hero-footer">
                <time>{{ heroPost.date }}</time>
                <span class="dot-sep">·</span>
                <span>预计阅读 {{ readingTime(heroPost.summary) }}</span>
                <span class="read-more">
                  阅读全文
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </span>
              </div>
            </article>
          </RouterLink>

          <!-- 其余文章 2 列网格 -->
          <div v-if="restPosts.length" class="post-grid">
            <RouterLink
              v-for="p in restPosts"
              :key="p.slug"
              :to="`/blog/${p.slug}`"
              class="post-link"
            >
              <article class="post-card">
                <div class="card-tags">
                  <span v-for="tag in p.tags" :key="tag" class="chip">{{ tag }}</span>
                </div>
                <h3>{{ p.title }}</h3>
                <p class="card-summary">{{ p.summary }}</p>
                <div class="card-footer">
                  <time>{{ p.date }}</time>
                  <span class="dot-sep">·</span>
                  <span>{{ readingTime(p.summary) }}</span>
                </div>
              </article>
            </RouterLink>
          </div>

          <!-- 空状态 -->
          <div v-if="filtered.length === 0" class="empty">
            <span>暂无「{{ activeTag }}」相关文章</span>
          </div>
        </section>
      </div>
    </main>
  </div>
</template>

<style scoped>
.blog-page {
  min-height: 100vh;
  padding-bottom: 80px;
}

/* ── 顶部导航 ── */
.top-nav {
  position: sticky;
  top: env(safe-area-inset-top, 0px);
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 12px;
  width: calc(100% - 32px);
  max-width: 1080px;
  margin: 14px auto 0;
  padding: 10px 20px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(12, 14, 28, 0.55);
  backdrop-filter: blur(18px) saturate(160%);
  -webkit-backdrop-filter: blur(18px) saturate(160%);
}

.back-link {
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
.back-link:hover { color: var(--text); background: var(--glass); }

.nav-title {
  flex: 1;
  text-align: center;
  font-family: var(--mono);
  font-size: 14px;
  font-weight: 500;
  color: var(--text);
}

.post-count {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
}

/* ── 主体 ── */
.blog-main {
  max-width: 1080px;
  margin: 0 auto;
  padding: 0 20px;
}

/* ── 页头：与首页 Hero 一致，靠左对齐 ── */
.page-header {
  padding: 56px 0 40px;
  text-align: left;
}

h1 {
  font-size: clamp(36px, 6vw, 60px);
  line-height: 1.1;
  letter-spacing: -0.03em;
  font-weight: 700;
}

.subtitle {
  margin-top: 14px;
  max-width: 600px;
  color: var(--muted);
  font-size: clamp(16px, 2vw, 19px);
}

/* ── 双栏布局：左侧分类栏 + 右侧列表 ── */
.blog-layout {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  gap: 36px;
  align-items: start;
}

/* ── 左侧分类筛选栏 ── */
.sidebar {
  position: sticky;
  top: calc(env(safe-area-inset-top, 0px) + 76px);
}

.sidebar-panel {
  padding: 18px 12px;
  border-radius: 20px;
  border: 1px solid var(--line);
  background: var(--glass);
  backdrop-filter: blur(20px) saturate(150%);
  -webkit-backdrop-filter: blur(20px) saturate(150%);
}

.sidebar-title {
  font-family: var(--mono);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--muted);
  padding: 0 10px 12px;
  margin-bottom: 10px;
  border-bottom: 1px solid var(--line);
}

.tag-filter {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tag-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  font-size: 13.5px;
  cursor: pointer;
  transition: color 0.2s, border-color 0.2s, background 0.2s;
  font-family: inherit;
  text-align: left;
}
.tag-btn:hover {
  color: var(--text);
  background: rgba(255, 255, 255, 0.04);
}
.tag-btn.active {
  color: var(--b);
  border-color: rgba(34, 211, 238, 0.35);
  background: rgba(34, 211, 238, 0.08);
}
.tag-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cnt {
  font-family: var(--mono);
  font-size: 11.5px;
  opacity: 0.7;
  flex-shrink: 0;
}

/* ── 右侧内容区 ── */
.content {
  min-width: 0;
}

/* ── Hero 大卡 ── */
.hero-link { text-decoration: none; color: inherit; display: block; margin-bottom: 20px; }

.hero-card {
  position: relative;
  padding: 36px 40px;
  border-radius: 24px;
  border: 1px solid var(--line);
  background: var(--glass);
  backdrop-filter: blur(20px) saturate(150%);
  -webkit-backdrop-filter: blur(20px) saturate(150%);
  transition: transform 0.35s, border-color 0.35s;
  overflow: hidden;
}
.hero-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(124, 92, 255, 0.08) 0%, rgba(34, 211, 238, 0.06) 100%);
  pointer-events: none;
}
.hero-link:hover .hero-card {
  transform: translateY(-4px);
  border-color: rgba(34, 211, 238, 0.3);
}

.hero-badge {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--a), var(--b));
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  color: #fff;
  margin-bottom: 16px;
}

.hero-tags { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 16px; }

.hero-title {
  font-size: clamp(22px, 3.5vw, 30px);
  letter-spacing: -0.02em;
  margin-bottom: 12px;
  line-height: 1.3;
}

.hero-summary {
  color: var(--muted);
  font-size: 15px;
  line-height: 1.7;
  margin-bottom: 24px;
}

.hero-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: var(--mono);
  font-size: 12.5px;
  color: var(--muted);
}

.read-more {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--b);
  font-family: var(--sans);
  font-size: 13px;
  transition: gap 0.2s;
}
.hero-link:hover .read-more { gap: 8px; }

/* ── 文章网格 ── */
.post-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.post-link { text-decoration: none; color: inherit; display: block; }

.post-card {
  padding: 28px;
  border-radius: 20px;
  border: 1px solid var(--line);
  background: var(--glass);
  backdrop-filter: blur(20px) saturate(150%);
  -webkit-backdrop-filter: blur(20px) saturate(150%);
  transition: transform 0.35s, border-color 0.35s;
  height: 100%;
  display: flex;
  flex-direction: column;
}
.post-link:hover .post-card {
  transform: translateY(-4px);
  border-color: rgba(34, 211, 238, 0.25);
}

.card-tags { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 14px; }
h3 { font-size: 18px; letter-spacing: -0.01em; margin-bottom: 10px; line-height: 1.4; }
.card-summary { color: var(--muted); font-size: 14px; line-height: 1.65; flex: 1; margin-bottom: 20px; }
.card-footer { margin-top: auto; display: flex; align-items: center; gap: 6px; font-family: var(--mono); font-size: 12px; color: var(--muted); }

.dot-sep { opacity: 0.4; }

/* ── 空状态 ── */
.empty {
  text-align: center;
  padding: 80px 0;
  color: var(--muted);
  font-family: var(--mono);
  font-size: 14px;
}

@media (max-width: 820px) {
  .blog-layout {
    grid-template-columns: 1fr;
    gap: 24px;
  }
  .sidebar {
    position: static;
  }
  .sidebar-panel {
    padding: 0;
    border: none;
    background: transparent;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
  .sidebar-title {
    display: none;
  }
  .tag-filter {
    flex-direction: row;
    overflow-x: auto;
    padding-bottom: 4px;
    gap: 8px;
    scrollbar-width: none;
  }
  .tag-filter::-webkit-scrollbar {
    display: none;
  }
  .tag-btn {
    width: auto;
    flex-shrink: 0;
    border-radius: 999px;
    border-color: var(--line);
    background: var(--glass);
    padding: 6px 14px;
  }
}

@media (max-width: 760px) {
  .page-header { padding: 40px 0 28px; }
  .hero-card { padding: 24px; }
  .hero-title { font-size: 22px; }
  .post-grid { grid-template-columns: 1fr; }
  .post-count { display: none; }
}
</style>
