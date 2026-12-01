---
title: Agent 全链路可观测性：Trace 树追踪、工具耗时归因与轨迹回放
date: 2026-11-04
tags: [Eval, AI Agent]
summary: Agent 线上答偏了最怕「复现不了」。把每次推理和工具调用串成 OpenTelemetry Trace 树，实现离线一键 Replay。
---

## 为什么传统应用日志在 Agent 面前不够用？

普通接口出错，看一行 StackTrace 就知道哪行代码炸了。但 Agent 往往「全程 HTTP 200 没报任何异常」，只是最终给用户一个离谱的结论。

排查这种问题时，如果日志里只有零散的 `INFO`，你根本不知道：
- 第 2 轮工具到底返回了什么脏数据把模型带偏了？
- 这次请求花了 14 秒，是卡在 Rerank、卡在第三方 API，还是模型自己思考吐字太慢？
- 10 万个 Token 到底烧在哪一步？

## 用 Span 树还原一次完整的 Agent Run

把分布式链路追踪（OpenTelemetry）的 `Trace -> Span` 模型直接搬过来，一次用户提问对应一条 `trace_id`：

```
Trace: agent.run (total: 6.4s | 18,420 tokens)
 ├── Span: context.assemble (12ms)
 ├── Span: llm.step_1 (1.1s | in: 3,200 | out: 140 | cached: 2,400)
 ├── Span: tool.hybrid_search (280ms | hits: 5)
 ├── Span: llm.step_2 (1.6s | in: 5,800 | out: 210)
 ├── Span: tool.get_order_status (1,950ms | status: OK)  ← 一眼定位慢瓶颈
 └── Span: llm.final_answer (1.4s | in: 6,500 | out: 480)
```

## Java 运行时埋点切面（Span Context）

在 Java 编排层，每个步骤进入前开一个子 Span，记录输入摘要、Token 分布、工具状态与错误码（同时注意对手机号、密钥等字段先脱敏再落盘）：

```java
public record StepTraceEvent(
        String traceId,
        String spanId,
        String parentSpanId,
        String spanType,   // LLM_CALL | TOOL_CALL | RETRIEVAL
        String name,
        long durationMs,
        int inputTokens,
        int cachedTokens,
        int outputTokens,
        String inputSnapshot,
        String outputSnapshot,
        String errorCode
) {}
```

把每条 `StepTraceEvent` 异步刷到 ClickHouse 或 PostgreSQL JSONB 表，就能直接跑聚合看板：
- 各个 Tool 的 P95 耗时和失败率；
- 平均每次任务的步数分布与 Cache 命中率；
- 按业务场景拆分单次会话的平均推理成本。

## 离线 Replay（轨迹回放调试）

可观测性最爽的用法是 **Replay**：线上出现一个 Bad Case 时，直接按 `trace_id` 拉出完整的轨迹快照。

我们把回放分成两种模式：

```python
async def replay_agent_run(trace_id: str, trace_store, llm, mock_tools: bool = True):
    trace = await trace_store.load(trace_id)
    # 模式 A：mock_tools=True 时，直接回放当年工具返回的真实 Snapshot（消除外部数据变化干扰）
    # 专门用来验证：我改了 System Prompt 或换了新模型后，面对当时一模一样的观测结果，还会不会犯错？
    tool_executor = SnapshotMockExecutor(trace.tool_snapshots) if mock_tools else LiveToolExecutor()

    return await run_agent(
        user_query=trace.user_query,
        history=trace.initial_history,
        tool_executor=tool_executor,
        llm=llm,
    )
```

有了「固定工具快照的确定性 Replay」，你就能把线上每一个惨痛教训都固化成回归测试用例——改一版 Prompt 后批量回放过去 30 个历史 Bad Case，立刻知道新方案到底治好了多少、有没有引发新问题。
