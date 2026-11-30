---
title: 我是如何搭建个人 Agent 的
date: 2026-11-20
tags: [AI Agent, RAG, MCP]
summary: 从工具调用到记忆系统的一次完整复盘。
---

## 为什么要做自己的 Agent？

用了一圈市面上的 AI 工具之后，我越来越觉得缺少一个能真正"记住我"的 Agent——它了解我的工作习惯、常用工具，能在我思考时提供有价值的上下文，而不是每次都从头开始聊。

于是决定动手搭一个。

## 整体架构

```
用户输入
  ↓
Planner（大模型）
  ↓
Tool Router
  ├── Web Search
  ├── Code Executor
  └── Memory (向量库)
  ↓
结果聚合 → 输出
```

核心思路是**工具调用（Tool Use）**加上**长期记忆（Long-term Memory）**。

## 工具调用

我用 MCP（Model Context Protocol）来规范化工具接口。每个工具都是一个标准 MCP Server，模型通过统一的协议调用，不需要为每个工具单独写 prompt engineering。

```python
@mcp.tool()
async def search_web(query: str) -> str:
    """搜索网页并返回摘要"""
    results = await searxng_search(query)
    return summarize(results)
```

这样做的好处是工具可以随时插拔，模型只需要知道"有哪些工具"和"工具的 schema"。

## 记忆系统

记忆分三层：

| 层级 | 实现 | 存什么 |
|------|------|--------|
| 短期记忆 | 对话上下文 | 本轮对话历史 |
| 工作记忆 | Redis | 跨任务的临时状态 |
| 长期记忆 | 向量数据库 | 重要结论、个人偏好 |

每次对话结束，Planner 会自动提炼关键信息写入长期记忆，下次召回时用 RAG 注入上下文。

## 踩过的坑

**1. 工具调用的幂等性**

模型有时会重复调用同一个工具，需要在 Router 层做去重和缓存。

**2. 记忆的召回质量**

纯语义检索效果一般，混合 BM25 + 向量检索之后好很多。

**3. Prompt 膨胀**

工具 schema 加上记忆上下文，prompt 很快就超长了。解决方案是按需召回，以及对记忆做压缩摘要。

## 下一步

- 接入日历和邮件，让 Agent 能主动提醒
- 探索 multi-agent 协作
- 把这套东西做成可复用的框架

> 整个过程让我对"AI 能做什么"有了更具体的认知——它不是万能的，但在合适的框架下，确实能成为很好用的助手。
