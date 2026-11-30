import { createRouter, createWebHashHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'

// 博客详情页懒加载，减小首屏体积
const BlogListView = () => import('../views/BlogListView.vue')
const BlogPostView = () => import('../views/BlogPostView.vue')

const router = createRouter({
  // Hash 模式：与 Cloudflare SPA 兼容，刷新不 404
  history: createWebHashHistory(),
  routes: [
    { path: '/',           component: HomeView },
    { path: '/blog',       component: BlogListView },
    { path: '/blog/:slug', component: BlogPostView },
  ],
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, behavior: 'smooth' }
    return { top: 0, behavior: 'smooth' }
  },
})

export default router
