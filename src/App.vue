<script setup lang="ts">
import { onMounted } from 'vue'
import AuroraBackground from './components/AuroraBackground.vue'
import NavBar from './components/NavBar.vue'
import HeroSection from './components/HeroSection.vue'
import SectionBlock from './components/SectionBlock.vue'
import GlassCard from './components/GlassCard.vue'
import AgentTerminal from './components/AgentTerminal.vue'
import GuestbookSection from './components/GuestbookSection.vue'
import BackToTop from './components/BackToTop.vue'
import { useSiteStats } from './composables/useSiteStats'
import { profile, tools, agent, posts } from './data/content'

const { stats, loadStats, incrementMessages } = useSiteStats()

onMounted(() => {
  void loadStats()
})
</script>

<template>
  <AuroraBackground />
  <NavBar />
  <main tabindex="-1">
    <div class="scroll-sentinel" aria-hidden="true" />
    <HeroSection />

    <SectionBlock id="about" title="关于我">
      <div class="about">
        <GlassCard>
          <p class="big">{{ profile.about }}</p>
          <div class="meta"><span v-for="s in profile.skills" :key="s" class="chip">{{ s }}</span></div>
        </GlassCard>
        <GlassCard class="stats">
          <div class="stats-grid">
            <div v-for="s in profile.stats" :key="s.label" class="stat">
              <b>{{ s.value }}</b><span>{{ s.label }}</span>
            </div>
          </div>
          <div class="stats-divider" aria-hidden="true" />
          <div class="stats-grid live" aria-label="站点实时统计">
            <div class="stat">
              <b>{{ stats ? stats.total : '--' }}</b><span>总访问</span>
            </div>
            <div class="stat">
              <b>{{ stats ? stats.today : '--' }}</b><span>今日访问</span>
            </div>
            <div class="stat">
              <b>{{ stats ? stats.messages : '--' }}</b><span>留言数</span>
            </div>
          </div>
        </GlassCard>
      </div>
    </SectionBlock>

    <SectionBlock id="tools" title="小工具">
      <div class="cards">
        <GlassCard
          v-for="t in tools"
          :key="t.title"
          :href="t.href"
          :target="t.href ? '_blank' : undefined"
          :rel="t.href ? 'noopener noreferrer' : undefined"
        >
          <div class="ico">{{ t.icon }}</div>
          <h3>{{ t.title }}</h3>
          <p class="desc">{{ t.desc }}</p>
          <div class="meta"><span v-for="g in t.tags" :key="g" class="chip">{{ g }}</span></div>
        </GlassCard>
      </div>
    </SectionBlock>

    <SectionBlock id="agent" title="Agent">
      <div class="cards wide">
        <GlassCard><AgentTerminal /></GlassCard>
        <GlassCard>
          <div class="ico">🤖</div>
          <h3>{{ agent.title }}</h3>
          <p class="desc">{{ agent.desc }}</p>
          <div class="meta"><span v-for="g in agent.tags" :key="g" class="chip">{{ g }}</span></div>
        </GlassCard>
      </div>
    </SectionBlock>

    <SectionBlock id="blog" title="博客">
      <div class="posts">
        <GlassCard v-for="p in posts" :key="p.title" :href="p.href" class="post">
          <div><h3>{{ p.title }}</h3><p class="desc">{{ p.desc }}</p></div>
          <time>{{ p.date }}</time>
        </GlassCard>
      </div>
    </SectionBlock>

    <SectionBlock id="guestbook" title="留言板">
      <GuestbookSection @posted="incrementMessages" />
    </SectionBlock>

    <footer>© 2026 {{ profile.name }}</footer>
  </main>
  <BackToTop />
</template>

<style scoped>
.cards { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); }
.cards.wide { grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
.about { display: grid; gap: 16px; grid-template-columns: 1.4fr 1fr; }
.big { font-size: 16px; white-space: pre-line; }
.stats { display: flex; flex-direction: column; justify-content: center; gap: 16px; }
.stats-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.stats-divider { height: 1px; background: var(--line); }
.stats-grid.live .stat b { font-size: 24px; font-family: var(--mono); }
.stat b { display: block; font-size: 30px; letter-spacing: -0.02em; background: linear-gradient(90deg, var(--b), var(--c)); -webkit-background-clip: text; background-clip: text; color: transparent; }
.stat span { font-size: 13px; color: var(--muted); }
.ico { width: 42px; height: 42px; border-radius: 12px; display: grid; place-items: center; font-size: 20px; border: 1px solid var(--line); background: rgba(255, 255, 255, 0.05); }
h3 { font-size: 18px; margin: 14px 0 6px; }
.desc { color: var(--muted); font-size: 14.5px; }
.posts { display: grid; gap: 12px; }
.post { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 18px 22px; }
.post h3 { font-size: 17px; margin: 0; }
time { font-family: var(--mono); font-size: 12.5px; color: var(--muted); white-space: nowrap; }
footer { text-align: center; color: var(--muted); font-size: 13px; padding: 80px 0 48px; font-family: var(--mono); }
@media (max-width: 760px) { .about { grid-template-columns: 1fr; } time { display: none; } }
</style>
