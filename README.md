# Aurora Home

Vue 3 + TypeScript + Vite 的个人主页（Dark Glass / Aurora 风格）。

## 本地运行
```bash
npm install
npm run dev
```

## 改内容
所有文字、工具、文章都在 `src/data/content.ts`。

## 部署到 Cloudflare（二选一）

**A. 连接 Git 仓库（推荐，自动部署）**
1. 推送到 GitHub
2. Cloudflare 控制台 → Workers & Pages → 创建 → 连接 Git 仓库
3. 构建命令 `npm run build`，输出目录 `dist`

**B. 命令行直接部署**
```bash
npx wrangler login
npm run deploy
```

## 目录
```
src/
  App.vue                页面组装
  style.css              全局设计变量
  data/content.ts        内容数据
  directives/reveal.ts   滚动显现指令
  composables/           useTypewriter
  components/            Aurora 背景 / 导航 / Hero / 玻璃卡片 / Agent 终端
```
