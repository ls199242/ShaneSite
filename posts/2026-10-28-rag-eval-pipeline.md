---
title: 告别玄学调参：RAG 检索与生成指标的自动化评测流水线
date: 2026-10-28
tags: [Eval, RAG]
summary: 改了切片大小或换了 Embedding 模型，到底变好了还是变差了？用 Golden Dataset 和两阶段指标替代肉眼抽查。
---

## 靠「肉眼试问 5 个问题」调 RAG 是在盲飞

做 RAG 最容易陷入一种错觉：今天针对 Bad Case A 改了 `chunk_size`，试问了一遍觉得「通顺多了」；结果上完线才发现原先好好的 Case B、C 全掉出 Top-5 了。

没有回归测试集和量化指标，每次调参数都是在碰运气。

## 必须把「检索」和「生成」拆开测

如果最终回答错了，不要笼统打个 0 分——你需要知道是**没搜到（Retriever 的锅）**，还是**搜到了但模型瞎编/漏看（Generator 的锅）**。

| 层级 | 核心指标 | 回答什么问题 | 是否需要 LLM 裁判 |
|------|----------|--------------|------------------|
| 检索层 | **Recall@K / Hit Rate@K** | 正确答案所在文档有没有进入前 K 条？ | 否（对比标注 `doc_id` 即可） |
| 检索层 | **MRR / NDCG@K** | 真正相关的切片排得够不够靠前？ | 否（纯数学计算） |
| 生成层 | **Faithfulness（忠实度）** | 回答里的每条断言是否都能在召回上下文中找到依据（防幻觉）？ | 是（LLM-as-a-Judge） |
| 生成层 | **Answer Relevance / Correctness** | 是否正面、完整地回答了用户问题，并与标准答案对齐？ | 是（LLM-as-a-Judge） |

## 评测集（Golden Dataset）怎么低成本攒出来？

不需要一上来憋 1000 条人工标注。我的起步流程是 **「线上真实日志 + 合成补全」**：

1. **冷启动 50 条**：从核心文档挑 25 个高频段落，先让大模型反向生成一批贴近口语的提问 + 参考答案，人工花 1 小时筛一遍，确保每条都绑定了 `expected_doc_ids`。
2. **线上 Bad Case 持续沉淀**：每次用户点踩或反馈答偏，直接把这条 `(query, expected_doc_id, expected_points)` 补充进评测集——**你的线上痛点就是最好的回归用例**。

## Python 评测流水线示例

检索层的 Recall@K 和 MRR 完全是确定性计算，跑一遍只需要几秒钟，非常适合直接卡在 CI 里：

```python
from dataclasses import dataclass

@dataclass
class EvalSample:
    query: str
    expected_doc_ids: set[str]
    reference_answer: str

def compute_retrieval_metrics(results_by_query: list[tuple[EvalSample, list[str]]], k: int = 5) -> dict:
    hits, rr_sum = 0, 0.0
    for sample, retrieved_doc_ids in results_by_query:
        top_k = retrieved_doc_ids[:k]
        # Hit Rate@K：是否至少命中一篇目标文档
        if any(doc_id in sample.expected_doc_ids for doc_id in top_k):
            hits += 1
        # MRR：第一个命中文档的排名倒数
        for rank, doc_id in enumerate(top_k, start=1):
            if doc_id in sample.expected_doc_ids:
                rr_sum += 1.0 / rank
                break

    total = len(results_by_query) or 1
    return {"hit_rate@k": round(hits / total, 4), "mrr": round(rr_sum / total, 4)}
```

对于生成层的 **Faithfulness**，裁判 Prompt 要让模型先把回答拆成逐条事实声明（Claims），再逐一对照召回上下文打 `[SUPPORTED / UNSUPPORTED]`，而不是直接打一个模糊的 1～5 分：

```python
FAITHFULNESS_PROMPT = """
请将「模型回答」拆解为独立的事实陈述列表，并逐条核对是否能被「参考上下文」直接支撑。
输出 JSON：{"claims": [{"statement": "...", "supported": true/false, "reason": "..."}]}
注意：即使陈述在现实中是真的，只要参考上下文没提到，也必须标为 false。
"""
```

## Java CI 门禁里的回归基线校验

每次修改切分规则、Rerank 阈值或检索权重后，自动跑完评测集并对比基线阈值，防止出现「修好一个点、弄坏一大片」：

```java
public void assertNoRegression(EvalReport current, EvalReport baseline) {
    if (current.hitRateAt5() < baseline.hitRateAt5() - 0.02) {
        throw new AssertionError(String.format(
                "HitRate@5 regression: current=%.4f, baseline=%.4f",
                current.hitRateAt5(), baseline.hitRateAt5()));
    }
    if (current.faithfulness() < baseline.faithfulness() - 0.02) {
        throw new AssertionError("Faithfulness dropped significantly, block deployment!");
    }
}
```

## 小结

先保证 **HitRate@5 > 0.90** 再去死磕生成 Prompt；评测跑通之后，每一次技术迭代才算心里有底。
