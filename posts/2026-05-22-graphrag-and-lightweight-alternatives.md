---
title: GraphRAG 到底解决了什么？实体图谱与全局摘要的轻量替代方案
date: 2026-05-22
tags: [RAG, 检索与重排]
summary: 传统 RAG 在「跨文档总结」和「多跳关联」上很容易盲人摸象。拆解 GraphRAG 的核心价值与轻量落地做法。
---

## 向量检索的盲区：全局视角问题

普通 RAG 最擅长解决 **局部精确问题**（Needle in a Haystack），比如：「某接口限流阈值是多少？」。但遇到下面两类问题，纯 Top-K 切片就会明显吃力：

1. **全局汇总类（Global Sensemaking）**：「过去半年所有的线上故障复盘里，排名前三的根因是什么？」——Top-5 切片最多给你 5 次故障，根本覆盖不了全库 80 篇复盘。
2. **多跳关系类（Multi-hop）**：「负责支付网关改造的团队，还维护哪些依赖 Redis 的核心服务？」——信息分散在人员架构文档、服务清单和组件依赖表三处。

## GraphRAG 的核心思想

GraphRAG 做的事情本质上是**在入库阶段预先把文本里的「实体、关系、层级归属」抽出来变成图，并在社区（Community）层面预生成摘要**。

```
文档库
  ├── 实体与关系抽取 → (服务A) --[依赖]--> (Redis集群) <--[维护]-- (平台组)
  └── 社区聚类（Leiden）→ 社区 1 摘要 / 社区 2 摘要 / 全局高层摘要
```

查询时分成两套路线：
- **Local Search**：从问题里的实体出发，顺着图谱跳 1～2 步拉出邻接节点 + 关联原始 Chunk。
- **Global Search**：直接并发 Map-Reduce 扫一遍各个「社区摘要」，再汇总答案，不用去大海捞针翻几万条切片。

## 为什么很多团队上了全套 GraphRAG 又拆掉了？

说实话，原教旨 GraphRAG（每篇文档逐块调 LLM 抽三元组 + 实体消歧 + Leiden 聚类 + 社区摘要）在工程上有两个硬伤：

1. **建库成本和耗时暴涨**：1 万份文档可能要跑几千万 Token 才能把图建完，增量更新时社区结构还会跟着动。
2. **实体消歧极难完美**：同一份文档里出现的 `订单中心`、`OrderService`、`订单域`，抽出来如果不合并，图谱就是碎片化的。

## 两条性价比极高的轻量替代方案

在自己的项目里，我后来用**轻量化结构增强**覆盖了 85% 的需求：

### 方案一：结构化元数据图（显式关系不靠 LLM 猜）

代码仓库、CMDB、Jira 工单、组织架构本身就有精准的引用关系（服务调用链、负责团队、关联文档链接）。用脚本直接写入图或关系表，零幻觉、零 Token 成本：

```sql
-- PostgreSQL 递归 CTE 即可搞定 2~3 跳的轻量关联查询，不一定非上 Neo4j
WITH RECURSIVE hops AS (
  SELECT src_entity, relation, dst_entity, 1 AS depth
  FROM entity_edges
  WHERE src_entity = 'payment-gateway'
  UNION ALL
  SELECT e.src_entity, e.relation, e.dst_entity, h.depth + 1
  FROM entity_edges e
  JOIN hops h ON e.src_entity = h.dst_entity
  WHERE h.depth < 2
)
SELECT DISTINCT * FROM hops;
```

### 方案二：文档摘要树 + 元数据预聚合（替代 Global Search）

入库时顺手为每篇文档生成一条 150 字的结构化摘要（含主题标签、时间、关键结论），存进普通关系表或摘要索引。

遇到全局总结类问题，先用 SQL 按时间/分类把相关文档摘要全量拉出来（80 篇摘要加起来也就 1.2 万字，完全装得进长上下文窗口），一次汇总即可：

```python
async def answer_global_summary(question: str, category: str, summary_repo, llm) -> str:
    # 先用结构化条件捞出该分类下全部文档的精简摘要，而不是只拿 Top-5 切片
    summaries = await summary_repo.list_by_category(category, limit=120)
    corpus = "\n".join(f"- [{s.doc_id} | {s.updated_at}] {s.summary}" for s in summaries)
    return await llm.complete(
        f"请仅基于以下全量文档摘要回答全局统计/归纳问题：\n{corpus}\n\n问题：{question}"
    )
```

## 决策建议

- 文档高度非结构化（小说、情报研报、杂乱访谈）且强依赖隐含关系抽取 → 上完整 GraphRAG。
- 研发知识库、规章制度、业务系统文档 → **「显式关系表 + 文档级摘要层 + 混合检索」** 往往比全量抽图省 90% 成本，还更容易维护增量更新。
