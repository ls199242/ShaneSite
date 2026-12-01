---
title: 纯向量检索为什么总在专有名词上翻车？BM25 + Dense + RRF 混合检索
date: 2026-04-15
tags: [RAG, 检索与重排]
summary: 语义向量擅长理解同义表达，却常常搜不到精准的报错码、函数名和内部代号。混合检索怎么配才稳。
---

## 语义相似不等于精确匹配

用纯向量检索（Dense Retrieval）跑技术支持知识库时，很快就会遇到一个经典现象：

- 用户搜：「错误码 `ERR_CONN_POOL_EXHAUSTED` 怎么处理」
- 向量库排第一的却是：「数据库连接池配置最佳实践」（里面压根没提这个错误码）
- 真正写着 `ERR_CONN_POOL_EXHAUSTED` 排查步骤的故障单，排在第 14 名，直接被 `top_k=5` 截断了。

原因并不复杂：Embedding 模型把整句话压缩成一个固定维度的稠密向量（例如 1024 维），它擅长捕捉**语义相近**（「连接池满了」≈「连接池耗尽」），却天然会平滑掉罕见词、内部项目代号、精确型号和报错码的字面权重。

## 混合检索（Hybrid Search）的基本结构

解决思路是两条腿走路：**稀疏检索（BM25，负责字面精确命中） + 稠密检索（Dense Vector，负责语义泛化）**，再把两路结果融合。

```
用户 Query
   ├──→ 分词（含自定义词典） ──→ BM25 检索 ──→ 排名列表 R1
   └──→ Embedding 模型      ──→ 向量检索  ──→ 排名列表 R2
                                                │
                                                ▼
                                     RRF 融合（不依赖分数量纲）
                                                │
                                                ▼
                                        Top-K 候选集合
```

## 为什么融合优先选 RRF 而不是直接加权

BM25 返回的是无界正实数（比如 `14.8`、`23.2`），而余弦相似度在 `[-1, 1]`（常见 `[0.4, 0.85]`）。如果直接做 `0.5 * bm25 + 0.5 * dense`，分数量纲完全不同，很容易被其中一路碾压；就算做 Min-Max 归一化，在只有单路有极端高分时也不稳定。

**RRF（Reciprocal Rank Fusion，倒数排名融合）** 只看名次、不看原始分值，公式非常简单：

```
score(d) = Σ  w_r / (k + rank_r(d))
```

其中平滑常数 `k` 通常取 `60`，排名越靠前贡献越大，同时多路共同命中的文档会自然叠加排到前面。

### Java 实现 RRF 融合

```java
public record SearchHit(String chunkId, double score) {}

public class HybridFusion {
    private static final int RRF_K = 60;

    public static List<SearchHit> rrfFuse(
            List<String> bm25RankedIds,
            List<String> denseRankedIds,
            double bm25Weight,
            double denseWeight,
            int topK) {

        Map<String, Double> fusedScores = new HashMap<>();
        accumulate(fusedScores, bm25RankedIds, bm25Weight);
        accumulate(fusedScores, denseRankedIds, denseWeight);

        return fusedScores.entrySet().stream()
                .sorted(Map.Entry.<String, Double>comparingByValue().reversed())
                .limit(topK)
                .map(e -> new SearchHit(e.getKey(), e.getValue()))
                .toList();
    }

    private static void accumulate(Map<String, Double> scores, List<String> rankedIds, double weight) {
        for (int i = 0; i < rankedIds.size(); i++) {
            int rank = i + 1;
            double contribution = weight / (RRF_K + rank);
            scores.merge(rankedIds.get(i), contribution, Double::sum);
        }
    }
}
```

## 中文和代码场景下的 BM25 调优细节

BM25 效果好不好，八成看**分词器（Tokenizer）**：

1. **导入业务专有词典**：把产品模块名、服务名、常见缩写加进自定义词典，防止被切碎成单字。
2. **代码与报错码保留下划线/驼峰拆分**：例如 `ERR_CONN_POOL_EXHAUSTED` 或 `getUserProfile`，最好同时索引**原词**和**拆开后的子词**，这样搜全称或搜部分关键词都能命中。
3. **停用词慎用**：技术问答里「不」「没」「null」「0」往往决定语义反转，别一股脑全过滤掉。

## 小结

在几乎所有真实知识库评测里，**BM25 + Dense + RRF** 都是性价比最高的基线方案——开发成本极低，却能立刻堵住纯向量检索在专有名词上的最大漏洞。
