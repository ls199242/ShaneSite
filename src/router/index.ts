import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'

// 博客详情页懒加载，减小首屏体积
const BlogListView = () => import('../views/BlogListView.vue')
const BlogPostView = () => import('../views/BlogPostView.vue')

const router = createRouter({
  // History 模式：与 Cloudflare SPA (not_found_handling: single-page-application) 配合，同时避免 #锚点 被当成路由
  history: createWebHistory(),
  routes: [
    { path: '/', component: HomeView },
    { path: '/blog', component: BlogListView },
    { path: '/blog/:slug', component: BlogPostView },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, behavior: 'smooth' }
    return { top: 0, behavior: 'smooth' }
  },
})

export default router
