---
title: 两阶段检索架构：Bi-Encoder 粗排与 Cross-Encoder Rerank 的延迟权衡
date: 2026-04-28
tags: [RAG, 检索与重排]
summary: 为什么先召回 Top-50 再精排 Top-5 是生产标配？聊聊双塔与交叉编码器的精度、阈值和延迟控制。
---

## 为什么 Embedding 排出来的 Top-5 还是不够准？

向量检索底层使用的是 **Bi-Encoder（双塔模型）**：Query 和文档各自独立编码成向量，检索时只算一次点积或余弦距离。

它快得惊人（百万级文档毫秒级返回），但有一个天然局限——**Query 和文档在编码阶段彼此看不见对方**。很多细微的逻辑否定、因果关系或条件限制（「支持 A 但**不支持** B」「仅限 2.x 版本」），在压缩成单一向量后很难被精准区分。

而 **Cross-Encoder（Reranker）** 会把 `[Query, Document]` 拼成同一段序列送进 Transformer，让每个词之间做完整的自注意力交互，再直接打出一个相关性分值。

```
海量大库 (10w+ chunks)
   ↓  Bi-Encoder + BM25（毫秒级，粗排召回 Top-50）
候选集 (50 条)
   ↓  Cross-Encoder Rerank（百毫秒级，精细交互打分）
精排结果 + 阈值过滤 (Top-5)
   ↓
送入 LLM 上下文
```

## 召回深度 K 与精排延迟的实测权衡

Rerank 精度高，但计算量随候选数线性增长。线上最常见的错误是把 `recall_k` 设到 200，结果精排耗时直接飙到 1.5 秒以上。

我自己在 512 token 块长下的经验基准：

| 粗排候选数 `recall_k` | BGE-Reranker-v2-m3 (L4 GPU) | 云端 Rerank API P95 | 推荐场景 |
|-----------------------|-----------------------------|---------------------|----------|
| 20 | ~45 ms | ~140 ms | 对延迟极敏感的实时对话 |
| 50 | ~110 ms | ~220 ms | 通用知识库问答（默认甜点） |
| 100 | ~230 ms | ~380 ms | 复杂研报分析、离线批处理 |

另外注意：**Rerank 之前一定要先用轻量方法去重**（比如同一个 `parent_id` 只保留一条、内容高度相似的折叠），把宝贵的精排名额留给真正不同的候选文档。

## 分数校准与「宁缺毋滥」阈值过滤

Cross-Encoder 输出的通常是经过 Sigmoid 映射后的 `[0, 1]` 相关性概率。它的另一个巨大价值是**帮你做拒答过滤**。

很多 RAG 幻觉源于：知识库里根本没有答案，但向量库硬凑了 Top-5 塞给大模型，模型硬着头皮瞎编。加上 Rerank 阈值拦截后，情况会干净很多：

```python
from dataclasses import dataclass

@dataclass
class RerankItem:
    chunk_id: str
    text: str
    rerank_score: float

def select_confident_contexts(
    items: list[RerankItem],
    min_score: float = 0.35,
    top_n: int = 5,
    drop_gap: float = 0.45,
) -> list[RerankItem]:
    if not items:
        return []
    ranked = sorted(items, key=lambda x: x.rerank_score, reverse=True)
    best = ranked[0].rerank_score
    if best < min_score:
        # 最高分都低于门槛，直接触发「知识库未命中」兜底
        return []

    selected = []
    for item in ranked[:top_n]:
        # 分数相对第一名断崖下跌时提前截断，减少噪音
        if item.rerank_score >= min_score and (best - item.rerank_score) <= drop_gap:
            selected.append(item)
    return selected
```

## Java 网关里的超时熔断与降级

Rerank 服务一旦遇到流量高峰或 GPU 抖动，不能拖垮整条问答链路。在 Java 编排层，我会给 Rerank 调用挂一个 350ms 的硬超时：超时就优雅降级，直接取混合检索 RRF 排名前 5 条继续往后走：

```java
public List<ChunkCandidate> rerankWithFallback(String query, List<ChunkCandidate> candidates) {
    try {
        return rerankClient.rerank(query, candidates)
                .orTimeout(350, TimeUnit.MILLISECONDS)
                .join();
    } catch (Exception ex) {
        log.warn("Rerank timeout or error, fallback to RRF order: {}", ex.getMessage());
        return candidates.stream().limit(5).toList();
    }
}
```

> 粗排决定「能不能找得到」，精排决定「敢不敢放心用」。把 Rerank 当成带降级开关的标准中间层，整个检索链路才算真正稳下来。
