import type { Directive } from 'vue'

// 用法：<section v-reveal> —— 进入视口时淡入上移
const io = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        e.target.classList.add('in')
        io.unobserve(e.target)
      }
    }
  },
  { threshold: 0.12 },
)

export const vReveal: Directive<HTMLElement> = {
  mounted(el) {
    el.classList.add('reveal')
    io.observe(el)
  },
  unmounted(el) {
    io.unobserve(el)
  },
}
