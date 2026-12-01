---
title: Query 理解与改写：多轮指代消解、Multi-Query 与 HyDE 适用场景
date: 2026-05-07
tags: [RAG, 检索与重排]
summary: 用户问「它怎么收费？」「那超限了呢？」直接拿去搜向量库肯定翻车。聊聊上线必备的查询改写模式。
---

## 用户从不按文档标题的方式提问

把 RAG 放进多轮对话窗口后，真实用户的输入往往非常碎片化：

- 第一轮：「Redis 集群模式支持多数据库吗？」
- 第二轮：「**那它**怎么做水平扩容？」
- 第三轮：「和哨兵模式比**哪个更省内存**？」

如果直接拿「那它怎么做水平扩容？」去检索，向量库根本不知道「它」是指 Redis 集群，召回结果几乎注定偏题。

所以检索之前必须经过一层 **Query 理解与改写（Query Transformation）**。

## 三种高频改写模式

### 1. 多轮指代消解（Contextualize Query）

把最近 3～5 轮历史压缩进来，让一个轻量小模型（Flash 级别，200ms 内完成）把当前问题补全成一个**脱离上下文也能独立看懂的检索句**：

- 原句：「那它怎么做水平扩容？」
- 改写后：「Redis 集群模式（Cluster）如何进行水平扩容操作？」

> 关键约束：Prompt 里必须强调「只补全指代和省略的主语，**不要自己回答问题**，也不要凭空脑补用户没提到的技术细节」。

### 2. Multi-Query（多角度拆解扩展）

用户的一个复合问题往往覆盖多个知识点，单条 Query 容易顾此失彼。比如：

> 「从 Spring Boot 2.7 升级到 3.2，JDK 和 Jakarta 包迁移需要注意什么？」

让模型拆成 2～3 条并行检索的子查询：
1. `Spring Boot 2.7 升级 3.2 JDK 版本要求`
2. `Spring Boot 3 javax 迁移 jakarta 包名变更`
3. `Spring Boot 3.2 破坏性变更与配置废弃项`

在 Java 侧用 `CompletableFuture` 并发去搜，最后用 RRF 合并去重，召回覆盖率立竿见影。

```java
public List<String> rewriteAndSearch(String latestQuery, List<Turn> history) {
    List<String> subQueries = queryRewriter.expand(latestQuery, history); // 最多 3 条
    List<CompletableFuture<List<String>>> futures = subQueries.stream()
            .map(q -> CompletableFuture.supplyAsync(() -> hybridSearch.searchIds(q, 20), searchExecutor))
            .toList();

    List<List<String>> rankedLists = futures.stream()
            .map(CompletableFuture::join)
            .toList();
    return HybridFusion.rrfFuseMulti(rankedLists, 30);
}
```

### 3. HyDE（假设性文档生成）：什么时候别用

**HyDE（Hypothetical Document Embeddings）** 的思路很巧妙：用户问题通常很短、像口语；知识库文档很长、像说明书。于是先让 LLM 脑补一段「假设的答案文档」，再用这段假文档的向量去搜真实文档（文档搜文档，向量分布更接近）。

```python
async def hyde_expand(query: str, llm_client) -> str:
    prompt = (
        "请针对下面这个问题，写一段简短、专业的技术文档风格解答（约 120 字），"
        "用于语义检索召回。如果不确定具体数值，用常规技术表述即可：\n"
        f"问题：{query}"
    )
    return await llm_client.complete(prompt, max_tokens=200, temperature=0.2)
```

但我在生产里**只对模糊的抽象问题开 HyDE**，原因很现实：

1. **增加一次完整 LLM 延迟**：对明确带报错码、API 名称的 Query，HyDE 不仅多余，还可能引入模型幻觉词把检索带偏。
2. **必须保留原 Query 一起搜**：就算开了 HyDE，也要让「原 Query 的 BM25 + 向量」和「HyDE 向量」做混合融合，千万别丢掉原始字面词。

## 选型速查表

| 场景 | 推荐策略 | 额外延迟 |
|------|----------|----------|
| 多轮追问、含代词/省略语 | 指代消解改写 | +150～250ms（小模型） |
| 对比类、复合条件类长问句 | Multi-Query 并行检索 | +200ms 左右 |
| 概念模糊、用户表达不专业 | 原 Query + HyDE 混合 | +300～500ms |
| 精确错误码、配置项名查询 | 跳过改写，直走 BM25 + 向量 | 0ms |
