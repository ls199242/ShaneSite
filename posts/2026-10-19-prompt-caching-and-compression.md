---
title: 长上下文推理降本实战：Prompt Caching、KV 命中优化与历史摘要压缩
date: 2026-10-19
tags: [Context, 工程架构]
summary: Agent 跑一轮动辄 8～10 次 LLM 请求，大部分输入前缀其实是完全一样的。用对 Prefix Cache 和折叠策略能砍掉一半成本。
---

## Agent 的隐形成本放大器

很多人估算 Agent 成本时只算「用户问一次、模型答一次」，上线看账单才吓一跳：

如果一个任务跑了 8 步 ReAct 循环，每次请求都要带着 `System Prompt (2K) + Tools (4K) + 累计对话和工具结果`，第 1 步传 6K，第 8 步传 26K，**一轮任务下来累计 Input Token 高达 120K+**，而且首字延迟（TTFT）越来越慢。

好在主流大模型服务端都支持了 **Prompt Caching（Prefix Cache）**——只要请求开头一段完全一致，服务端直接复用上次算好的 KV Cache，缓存命中部分的输入单价通常只有原价的 10%～25%，TTFT 也会大幅缩短。

## 让 Prefix Cache 稳定命中的四条铁律

Prefix Cache 是严格**按前缀字节/Token 逐个精确匹配**的，前面改了一个空格，后面全失效。工程上必须按「变化频率从低到高」排列消息：

```
[最稳定] 1. System Prompt（绝不把当前时间精确到秒放这里！）
[较稳定] 2. Tool Definitions（尽量固定顺序和内容）
[次稳定] 3. 长期静态背景 / 知识库常驻说明
[追加态] 4. 历史对话消息（Append-only，尽量不在中间插改）
[每次变] 5. 本轮新召回的 RAG 切片 + 用户最新提问
```

一个非常经典的踩坑：**在 System Prompt 第一行写 `当前时间：2026-10-19 14:23:11`**。这等于每一秒都在主动击穿全部 Prefix Cache！如果模型只需要知道日期，写到 `YYYY-MM-DD` 或者把实时时间戳放到用户最后一条消息里。

## 历史工具输出的「按龄折叠」（Observation Masking）

在多步调试或检索型 Agent 里，最占 Token 的往往不是用户的提问，而是 **3 轮之前工具吐出来的一大段网页正文或日志文件**。其实模型在第 4 轮已经消化完那段日志的结论了，第 8 轮根本不需要再看一遍 3000 行的原始日志。

我用了一个成本极低的策略——**只保留最近 2 轮工具的完整返回，更早的工具返回原地替换为精简占位符或一行摘要**：

```python
def compact_old_tool_observations(messages: list[dict], keep_recent_tool_msgs: int = 4) -> list[dict]:
    tool_indices = [i for i, m in enumerate(messages) if m.get("role") == "tool"]
    to_mask = set(tool_indices[:-keep_recent_tool_msgs]) if len(tool_indices) > keep_recent_tool_msgs else set()

    compacted = []
    for idx, msg in enumerate(messages):
        if idx in to_mask and len(msg.get("content", "")) > 300:
            preview = msg["content"][:120].replace("\n", " ")
            compacted.append({
                **msg,
                "content": f"[历史工具结果已折叠，原长 {len(msg['content'])} 字符；首部预览: {preview}...]"
            })
        else:
            compacted.append(msg)
    return compacted
```

注意：**别动还没触发总结的近期消息**，并且最好在「真正超过水线（比如 20K tokens）」时才批量触发一次压缩，而不是每轮微调前几条消息——批量锚点式压缩（Compaction）才能保住前面整段的 Prefix Cache 命中率。

## 小结

降本优化不需要把模型换成极弱的小模型：先理顺 **前缀稳定性（吃满 Prompt Cache）**，再对过时的 **工具观察体做批量折叠**，通常在不损失主模型智商的前提下，就能把推理账单压掉 40%～60%。
