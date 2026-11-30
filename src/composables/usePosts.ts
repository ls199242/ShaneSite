export interface Post {
  slug: string
  title: string
  date: string
  tags: string[]
  summary: string
  content: string   // HTML string，已经过 markdown-it 渲染
}

// 解析 frontmatter（--- ... --- 之间的 YAML 键值对）
function parseFrontmatter(raw: string): { data: Record<string, unknown>; content: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
  if (!match) return { data: {}, content: raw }

  const yamlBlock = match[1]
  const content = match[2]

  const data: Record<string, unknown> = {}
  for (const line of yamlBlock.split('\n')) {
    const colonIdx = line.indexOf(':')
    if (colonIdx === -1) continue
    const key = line.slice(0, colonIdx).trim()
    let val: unknown = line.slice(colonIdx + 1).trim()

    // 处理数组格式: [a, b, c]
    if (typeof val === 'string' && val.startsWith('[') && val.endsWith(']')) {
      val = val
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    }
    data[key] = val
  }

  return { data, content }
}

const LANG_ALIASES: Record<string, string> = {
  py: 'python',
  js: 'javascript',
  ts: 'typescript',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  md: 'markdown',
  dockerfile: 'docker',
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// 懒加载 markdown-it + Prism（避免 markdown-it-prism 在浏览器里调用 Node 的 prismjs/components/ 报错）
let mdInstance: null | { render: (s: string) => string } = null
async function getMarkdownIt() {
  if (mdInstance) return mdInstance

  const [{ default: MarkdownIt }, { default: Prism }] = await Promise.all([
    import('markdown-it'),
    import('prismjs'),
    import('prismjs/themes/prism-tomorrow.css'),
  ])

  // Prism 语言包依赖全局 Prism 对象
  ;(globalThis as unknown as { Prism: typeof Prism }).Prism = Prism
  await Promise.all([
    // @ts-expect-error prismjs/components/* 无单独类型声明
    import('prismjs/components/prism-python'),
    // @ts-expect-error prismjs/components/* 无单独类型声明
    import('prismjs/components/prism-bash'),
    // @ts-expect-error prismjs/components/* 无单独类型声明
    import('prismjs/components/prism-json'),
    // @ts-expect-error prismjs/components/* 无单独类型声明
    import('prismjs/components/prism-typescript'),
    // @ts-expect-error prismjs/components/* 无单独类型声明
    import('prismjs/components/prism-java'),
    // @ts-expect-error prismjs/components/* 无单独类型声明
    import('prismjs/components/prism-yaml'),
    // @ts-expect-error prismjs/components/* 无单独类型声明
    import('prismjs/components/prism-sql'),
    // @ts-expect-error prismjs/components/* 无单独类型声明
    import('prismjs/components/prism-markdown'),
    // @ts-expect-error prismjs/components/* 无单独类型声明
    import('prismjs/components/prism-go'),
    // @ts-expect-error prismjs/components/* 无单独类型声明
    import('prismjs/components/prism-diff'),
    // @ts-expect-error prismjs/components/* 无单独类型声明
    import('prismjs/components/prism-docker'),
    // @ts-expect-error prismjs/components/* 无单独类型声明
    import('prismjs/components/prism-rust'),
  ])

  const md = new MarkdownIt({
    html: false,
    linkify: true,
    typographer: true,
    highlight(str: string, lang: string): string {
      const rawLang = (lang || '').trim().toLowerCase()
      const normalized = LANG_ALIASES[rawLang] || rawLang
      const grammar = normalized ? Prism.languages[normalized] : undefined
      if (grammar) {
        const highlighted = Prism.highlight(str, grammar, normalized)
        return `<pre class="language-${normalized}"><code class="language-${normalized}">${highlighted}</code></pre>`
      }
      const cls = rawLang ? ` class="language-${escapeHtml(rawLang)}"` : ''
      return `<pre${cls}><code${cls}>${escapeHtml(str)}</code></pre>`
    },
  })

  mdInstance = md
  return md
}

// 从文件名提取 slug（去掉路径和扩展名）
function fileToSlug(path: string): string {
  return path.replace(/^.*\//, '').replace(/\.md$/, '')
}

// 从 slug 推断日期（文件名格式 YYYY-MM-DD-slug）
function slugToDate(slug: string): string {
  const m = slug.match(/^(\d{4}-\d{2}-\d{2})-/)
  if (!m) return ''
  const [y, mo, d] = m[1].split('-')
  return `${y}.${mo}.${d}`
}

// Vite glob：所有 .md 文件的 raw 字符串（?raw 确保拿到文本）
const rawFiles = import.meta.glob('/posts/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

// 预解析 frontmatter（同步，不含 HTML 渲染）
export const postMetas: Omit<Post, 'content'>[] = Object.entries(rawFiles)
  .map(([path, raw]) => {
    const slug = fileToSlug(path)
    const { data } = parseFrontmatter(raw)
    return {
      slug,
      title: (data.title as string) || slug,
      date: (data.date as string)
        ? String(data.date).replace(/-/g, '.')
        : slugToDate(slug),
      tags: (data.tags as string[]) || [],
      summary: (data.summary as string) || '',
    }
  })
  .sort((a, b) => (a.date > b.date ? -1 : 1)) // 按日期降序

// 获取完整文章（含 HTML 渲染），适合详情页
export async function fetchPost(slug: string): Promise<Post | null> {
  const entry = Object.entries(rawFiles).find(([p]) => fileToSlug(p) === slug)
  if (!entry) return null

  const [, raw] = entry
  const { data, content } = parseFrontmatter(raw)
  const md = await getMarkdownIt()
  const html = md.render(content)

  return {
    slug,
    title: (data.title as string) || slug,
    date: (data.date as string)
      ? String(data.date).replace(/-/g, '.')
      : slugToDate(slug),
    tags: (data.tags as string[]) || [],
    summary: (data.summary as string) || '',
    content: html,
  }
}
