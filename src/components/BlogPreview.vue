<script setup lang="ts">
import { RouterLink } from 'vue-router'
import GlassCard from './GlassCard.vue'
import { postMetas } from '../composables/usePosts'

// 首页只展示最近 3 条
const preview = postMetas.slice(0, 3)
</script>

<template>
  <section id="blog" v-reveal>
    <!-- 标题行：左侧标题 + 右侧更多按钮 -->
    <div class="blog-header">
      <h2>博客</h2>
      <RouterLink to="/blog" class="more-btn" aria-label="查看全部文章">
        更多文章
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M5 12h14M12 5l7 7-7 7"/>
        </svg>
      </RouterLink>
    </div>

    <!-- 文章列表 -->
    <div class="posts">
      <RouterLink
        v-for="p in preview"
        :key="p.slug"
        :to="`/blog/${p.slug}`"
        class="post-link"
      >
        <GlassCard class="post">
          <div class="post-body">
            <h3>{{ p.title }}</h3>
            <p class="desc">{{ p.summary }}</p>
            <div class="post-meta">
              <span v-for="tag in p.tags" :key="tag" class="chip">{{ tag }}</span>
            </div>
          </div>
          <time class="post-date">{{ p.date }}</time>
        </GlassCard>
      </RouterLink>
    </div>
  </section>
</template>

<style scoped>
section { padding: 72px 0 24px; }

.blog-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 28px;
}

h2 { font-size: clamp(26px, 4vw, 36px); letter-spacing: -0.02em; }

.more-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  color: var(--muted);
  text-decoration: none;
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--glass);
  transition: color 0.25s, border-color 0.25s, background 0.25s;
}
.more-btn:hover {
  color: var(--b);
  border-color: rgba(34, 211, 238, 0.4);
  background: rgba(34, 211, 238, 0.06);
}
.more-btn svg { transition: transform 0.25s; }
.more-btn:hover svg { transform: translateX(3px); }

.posts { display: grid; gap: 12px; }

.post-link { text-decoration: none; color: inherit; display: block; }

.post {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  padding: 20px 24px;
}

.post-body { flex: 1; min-width: 0; }
h3 { font-size: 17px; margin: 0 0 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.desc { color: var(--muted); font-size: 14px; margin: 0; }
.post-meta { margin-top: 10px; display: flex; gap: 6px; flex-wrap: wrap; }

.post-date {
  font-family: var(--mono);
  font-size: 12.5px;
  color: var(--muted);
  white-space: nowrap;
  flex-shrink: 0;
}

@media (max-width: 760px) {
  .post-date { display: none; }
  h3 { white-space: normal; }
}
</style>
