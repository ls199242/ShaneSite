// 所有展示内容集中在这里，改文字不用动组件
export const profile = {
  name: 'Shane',
  handle: '~/Shane',
  status: '正在构建 · Building in public',
  intro: '后端开发 / AI 探索者。喜欢把想法变成好用的东西。',
  typing: ['> 正在编写下一个小工具…', '> 训练一个会用工具的 Agent…', '> 把博客写成长期资产…'],
  about: '后端开发 & AI 探索者。\n旅行探险家。\n羽球爱好者。',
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
    title: 'Single Agent 还是 Multi-Agent？Supervisor、Handoff 与协同边界',
    desc: '多 Agent 架构在演示里很酷，上线后延迟和调试复杂度却容易翻倍。复盘什么时候该拆、什么时候老实用单 Agent。',
    date: '2026.11.26',
    href: '#blog'
  },
  {
    title: 'Agent 生产级安全护栏：Prompt 注入防御、沙箱隔离与 HITL 人工确认',
    desc: 'Agent 能查库、发消息、跑脚本之后，安全边界就从「防嘴脏」变成了「防越权」。聊聊落地的三道硬防线。',
    date: '2026.11.15',
    href: '#blog'
  },
  {
    title: 'Agent 全链路可观测性：Trace 树追踪、工具耗时归因与轨迹回放',
    desc: 'Agent 线上答偏了最怕「复现不了」。把每次推理和工具调用串成 OpenTelemetry Trace 树，实现离线一键 Replay。',
    date: '2026.11.04',
    href: '#blog'
  }
]
