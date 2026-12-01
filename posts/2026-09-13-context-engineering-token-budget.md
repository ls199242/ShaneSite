---
title: Context Engineering：从调教单条 Prompt 到系统化上下文预算管理
date: 2026-09-13
tags: [Context, AI Agent]
summary: 大模型上下文窗越做越大，但「能塞得下」不等于「模型看得进去」。聊聊上下文工程里的 Token 预算与优先级排布。
---

## 1M 上下文窗口，不代表你可以乱塞

这两年模型的上下文窗口一路涨到 128K、200K 甚至 1M，很多同学的直觉反应是：「那还折腾什么裁剪，直接把历史记录、文档、工具全塞进去不就行了？」

实战很快会打脸，原因有三个：

1. **中间迷失（Lost in the Middle）依然存在**：上下文越长、无关噪音越多，模型漏掉关键约束的概率越高。
2. **首字延迟（TTFT）和费用线性暴涨**：100K 输入和 8K 输入的响应速度、账单完全不是一个量级。
3. **上下文污染（Context Rot）**：前几轮工具吐出的过时报错、推翻过的旧方案留在上下文里，会持续干扰当前判断。

于是「Prompt Engineering」正在演变成 **Context Engineering（上下文工程）**：在有限的 Token 预算内，**动态决定此刻把什么信息、以什么结构放进模型视野**。

## 一张上下文预算分配表

把每次发给 LLM 的请求当成一个内存页来管理，给不同区块划定明确上限（以 `32K` 目标预算为例）：

| 区块 | 优先级 | 典型预算 | 溢出处理策略 |
|------|--------|----------|--------------|
| System Prompt + 核心人设 | P0（必保） | ~1,500 tokens | 精简固化，长期稳定 |
| Tool Definitions | P0（必保） | ~3,000 tokens | 超限切入 Tool RAG |
| 长期记忆摘要（User Facts） | P1 | ~1,000 tokens | 按相关度 Top-K 截断 |
| RAG 检索证据（Chunks） | P1 | ~6,000 tokens | 按 Rerank 分数从高到低装填 |
| 最近对话历史 + 工具观察 | P2 | ~12,000 tokens | 触发折叠或历史工具输出裁剪 |
| 输出预留空间（Max Output） | P0（必留） | ~4,000 tokens | 从总窗口提前扣除 |

## Java 上下文装配器（Context Assembler）

不要在业务代码里到处用 `+` 拼接字符串。建一个显式的 `ContextAssembler`，按优先级逐层装填并实时扣减剩余 Token 额度：

```java
public class ContextAssembler {
    private final TokenCounter counter;

    public List<ChatMessage> assemble(int totalBudget,
                                      String systemPrompt,
                                      List<String> memoryFacts,
                                      List<String> ragChunks,
                                      List<ChatMessage> history) {
        int remaining = totalBudget - 4000; // 预留输出空间
        List<ChatMessage> result = new ArrayList<>();

        // 1. P0 系统指令
        remaining -= counter.count(systemPrompt);
        result.add(ChatMessage.system(systemPrompt));

        // 2. P1 记忆与 RAG 证据（按得分排序后贪心装入）
        StringBuilder evidenceBlock = new StringBuilder();
        for (String chunk : ragChunks) {
            int cost = counter.count(chunk);
            if (remaining - cost < 4000) break; // 至少给近期对话留 4000 tokens
            evidenceBlock.append(chunk).append("\n---\n");
            remaining -= cost;
        }
        if (!evidenceBlock.isEmpty()) {
            result.add(ChatMessage.system("参考资料：\n" + evidenceBlock));
        }

        // 3. P2 从最新一轮倒序装填对话历史，保证「刚发生的事」一定在
        List<ChatMessage> keptHistory = new ArrayList<>();
        for (int i = history.size() - 1; i >= 0; i--) {
            ChatMessage msg = history.get(i);
            int cost = counter.count(msg.content());
            if (remaining - cost < 0) break;
            keptHistory.add(msg);
            remaining -= cost;
        }
        Collections.reverse(keptHistory);
        result.addAll(keptHistory);
        return result;
    }
}
```

## 位置编排的小细节

注意上面代码里的顺序：**固定的 System + 工具放最前面（利于 Prefix Cache），动态召回的资料放中间，用户最新一轮提问和近期操作放在最末尾**。大模型对开头和结尾的注意力权重天然更高，把刚发生的事情放末尾，能显著减少「答非所问」。
