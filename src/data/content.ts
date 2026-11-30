// 所有展示内容集中在这里，改文字不用动组件
export const profile = {
  name: 'Shane',
  handle: '~/Shane',
  status: '正在构建 · Building in public',
  intro: '后端开发 / AI 探索者。喜欢把想法变成好用的东西。',
  typing: ['> 正在编写下一个小工具…', '> 训练一个会用工具的 Agent…', '> 把博客写成长期资产…'],
  about: '12 年后端开发 & AI 探索者，用工程思维把想法落地；生活里是爱出发的旅行探险家，也是球场上的羽毛球爱好者。',
  skills: ['Java', '分布式架构', 'AI Agent', 'RAG', 'MCP'],
  stats: [
    { value: '12+', label: '年经验' },
    { value: 'AI', label: '探索者' },
    { value: '∞', label: '好奇心' }
  ]
}

export const tools = [
  {
    icon: '🗜️',
    title: 'Compryss',
    desc: '纯浏览器端批量图片压缩与格式转换工具，支持 JPG / PNG / WebP，可精确压缩到指定体积（如 100KB），全程本地处理不上传。',
    tags: ['图片压缩', '本地隐私', '免费'],
    href: 'https://compryss.idle-lab.workers.dev/'
  }
]

export const agent = {
  title: 'Research Agent',
  desc: '自动检索、阅读并整理资料，输出带出处的摘要。之后可以在这里接入真实的对话组件，连接你的 Python 后端。',
  tags: ['Tool Use', 'RAG', 'MCP'],
  demo: [
    { role: 'user', text: '帮我找一下最近关于 MCP 的文章' },
    { role: 'agent', text: '检索中… 找到 8 篇，已按相关度排序' },
    { role: 'agent', text: '摘要：MCP 正在成为工具接入的通用协议。' },
    { role: 'user', text: '整理成博客草稿' }
  ]
}

export const posts = [
  {
    title: '我是如何搭建个人 Agent 的',
    desc: '从工具调用到记忆系统的一次完整复盘。',
    date: '2026.11.20',
    href: '#blog'
  },
  {
    title: '玻璃拟态与极光背景的实现细节',
    desc: 'backdrop-filter、模糊光斑与性能取舍。',
    date: '2026.11.02',
    href: '#blog'
  },
  { title: '做小工具的三条原则', desc: '小而快、可分享、零注册。', date: '2026.10.15', href: '#blog' }
]
