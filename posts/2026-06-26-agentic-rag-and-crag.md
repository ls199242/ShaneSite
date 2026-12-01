---
title: 从 Naive RAG 到 Agentic RAG：自主路由、多跳检索与 CRAG 纠错
date: 2026-06-26
tags: [RAG, AI Agent]
summary: 单次检索就像一锤子买卖。把检索包装成 Agent 的主动决策过程，让系统学会评估证据够不够、要不要重搜。
---

## Naive RAG 的天花板在哪里？

传统的 Naive RAG 是一条直线：`提问 -> 搜一次 Top-K -> 拼 Prompt -> 生成回答`。

这条直线在两个场景下必然失灵：

1. **单次搜偏了没法补救**：关键词选得不对，召回了一堆擦边文档，模型只能硬编。
2. **问题需要多跳拼图**：比如「A 项目的负责人最近一次上线变更影响了哪个中间件？」，第一次检索只能查出「A 项目负责人是张三」，必须拿着「张三」再去搜变更记录。

**Agentic RAG** 的本质，就是把「检索」从固定流水线里的一个被动步骤，升级成 Agent 手里可反复调用、可自检的工具。

## 闭环设计：CRAG 纠错 + 多跳拆解

参考 Corrective RAG（CRAG）的工程思路，我在检索链路里加入了一个轻量的**证据评估器（Evidence Grader）**：

```
用户问题
   ↓
[1] Query Planner：判断直答 / 拆解子查询 / 选哪个库
   ↓
[2] 执行混合检索 + Rerank
   ↓
[3] Evidence Grader（评估：充分 / 部分相关 / 无关）
       ├── 充分     → 进入生成（带引用标注）
       ├── 部分相关 → 提取缺口关键词，改写 Query 再搜一轮（最多 2 跳）
       └── 无关     → 切换备用工具（如 Web Search）或明确拒答
```

## Python 实现轻量 Agentic RAG 循环

关键在于**限制最大检索轮数**，避免模型为了找完美证据无限循环下去：

```python
from dataclasses import dataclass

@dataclass
class EvidenceState:
    question: str
    collected_docs: list[str]
    queries_tried: list[str]

async def agentic_rag(question: str, retriever, llm, max_hops: int = 3) -> str:
    state = EvidenceState(question=question, collected_docs=[], queries_tried=[])
    current_query = question

    for hop in range(max_hops):
        state.queries_tried.append(current_query)
        docs = await retriever.search(current_query, top_k=5)
        state.collected_docs.extend(d.text for d in docs)

        # 让轻量模型判断：现有证据是否足够回答原问题？不够的话下一步搜什么？
        verdict = await llm.judge_evidence(
            question=state.question,
            evidences=state.collected_docs,
            tried_queries=state.queries_tried,
        )
        if verdict.is_sufficient:
            break
        if not verdict.next_query or verdict.next_query in state.queries_tried:
            break
        current_query = verdict.next_query

    if not state.collected_docs:
        return "当前知识库中未检索到足够依据，建议补充关键词或联系对应模块负责人。"

    return await llm.synthesize_with_citations(state.question, state.collected_docs)
```

## 工程落地时的三个止损点

1. **延迟预算**：每次多跳至少多 1 次模型判断 + 1 次检索（约 500～900ms）。普通 FAQ 走快路径（Naive RAG + Rerank），只有路由识别为「复杂分析 / 多跳问题」才进 Agentic 循环。
2. **去重合并证据池**：第 2 跳可能搜出和第 1 跳一样的切片，必须按 `chunk_id` 去重后再交给 `judge_evidence`。
3. **流式进度反馈**：既然耗时可能达到 3～5 秒，前端一定要通过 SSE 告诉用户「正在检索变更记录…（第 2/3 轮）」，体感延迟会比干等白屏好很多。
