---
title: Single Agent 还是 Multi-Agent？Supervisor、Handoff 与协同边界
date: 2026-11-26
tags: [AI Agent, 工程架构]
summary: 多 Agent 架构在演示里很酷，上线后延迟和调试复杂度却容易翻倍。复盘什么时候该拆、什么时候老实用单 Agent。
---

## 别为了「看起来高级」而拆 Multi-Agent

写完个人 Agent 后，我曾一度很想把系统拆成「产品经理 Agent + 架构师 Agent + 写代码 Agent + 测试 Agent」，让它们在群里互相开会。

真跑起来两周就劝退了：
- 一个原本 4 秒能回答的问题，4 个 Agent 来回传话变成 28 秒、消耗 6 倍 Token；
- 信息在 Agent 之间每转述一次就失真一点（「电话传话效应」）；
- 出了错极难定位到底是哪个角色交接漏了上下文。

**经验法则：只要单个 Agent + 清晰的工具集（配合 Tool RAG）能稳定解决的问题，坚决不拆 Multi-Agent。**

## 真正值得拆 Multi-Agent 的三个信号

只有碰到下面三种工程瓶颈时，多 Agent 才真正体现价值：

1. **上下文严重冲突或过载**：比如「深度源码调研」需要读 30 个文件塞满 80K tokens，如果全留在主对话里，主控 Agent 连用户本来要干嘛都会忘——此时派一个**只负责调查并返回 500 字结论的 Subagent**，把脏上下文隔离在子会话里，主会话极其清爽。
2. **权限与安全域必须物理隔离**：面向客户的导购 Agent 和内部风控审核 Agent 持有完全不同的 Tool 与提示词边界，拆开更安全。
3. **存在天然可并行的独立子任务**：比如同时对 5 个不同服务做独立的日志归因分析，最后汇总成一份报告。

## 两种主流协同模式

| 模式 | 结构特点 | 优点 | 典型场景 |
|------|----------|------|----------|
| **Supervisor / Subagent（主从委派）** | 主 Agent 把子任务打包派给 Worker，Worker 做完只回传摘要 | 主视角统一、上下文隔离彻底、易于并发扇出 | 深度检索（Research）、代码库多模块并行排查 |
| **Handoff（接力移交）** | 当前 Agent 识别到专业领域后，把对话控制权直接交给下一个专家 Agent | 减少中间传话开销、专家直接面向用户多轮交互 | 售前咨询 → 售后退款 → 人工坐席 |

## Python 轻量 Subagent（上下文隔离）实现

不需要复杂的重型框架，一个「上下文隔离的子 Agent」本质上就是一次独立作用域的 `run_loop`：

```python
async def invoke_research_subagent(task_brief: str, allowed_tools: list[str], llm) -> str:
    # 独立的消息列表：不继承主会话冗长的闲聊历史，只接收清晰的任务 Brief
    sub_messages = [
        {"role": "system", "content": "你是只读调研子代理，请使用检索工具查证后输出带来源的精简结论（500字以内）。"},
        {"role": "user", "content": task_brief},
    ]
    scoped_tools = tool_registry.pick(allowed_tools)

    for _ in range(6):
        resp = await llm.chat(sub_messages, tools=scoped_tools)
        if not resp.tool_calls:
            # 只把浓缩后的最终结论返回给主 Agent，中间检索到的数万字文档随子协程销毁
            return resp.content
        tool_outputs = await execute_tool_batch(resp.tool_calls)
        sub_messages.append(resp.raw_message)
        sub_messages.extend(tool_outputs)

    return "子调研已达最大步数，已收集部分线索但尚未完全闭环。"
```

## Java 侧的并行子任务聚合

当需要同时调研多个相互独立的维度时，用 Java 并发发起多个受限 Subagent 再统一汇总，延迟从 `N × T` 压成 `max(T)`：

```java
public List<String> runParallelSubagents(List<String> subTasks) {
    List<CompletableFuture<String>> futures = subTasks.stream()
            .map(task -> CompletableFuture.supplyAsync(() -> subagentRunner.execute(task, 5), agentPool))
            .toList();
    return futures.stream()
            .map(f -> f.orTimeout(25, TimeUnit.SECONDS).exceptionally(ex -> "子任务超时: " + ex.getMessage()).join())
            .toList();
}
```

## 写在最后

从今年 3 月整理文档解析开始，到切分、混合检索、Rerank、Agentic RAG、MCP 工具网关、三层记忆、Context 预算、Eval 评测和今天的协同边界——做 AI 应用半年多，我最大的感受是：**模型能力决定上限，但真正让系统能长期稳定交付的，依然是那套熟悉的后端工程纪律。**
