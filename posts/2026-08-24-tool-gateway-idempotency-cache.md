---
title: 像设计微服务网关一样做 Tool Gateway：幂等性、缓存与并发控制
date: 2026-08-24
tags: [MCP, 工程架构]
summary: 大模型并发调用、重复重试甚至幻觉重放，都会直接打到你的工具接口。把网关那套高可用机制搬过来。
---

## 当调用方变成一个「不确定性推理引擎」

普通前端页面调后端，用户点一次按钮通常只发一次请求；但当调用方变成 Agent，流量特征完全变了：

1. **同一轮并行吐出 6 个工具调用**（Parallel Tool Calling），瞬间打向内部服务；
2. **网络重试或模型反思重试**，可能用完全相同的参数把「创建工单 / 发送通知」再调一遍；
3. **跨轮重复查同一份静态资料**，浪费几十秒延迟和大量下游配额。

所以在我的架构里，大模型和真实业务 API / MCP Server 之间，一定会横着一层 **Tool Gateway**。

```
LLM (输出 tool_calls)
   ↓
Tool Gateway（Java / Python 统一执行层）
   ├── 1. 参数 Schema 校验 & 权限检查
   ├── 2. 只读工具 → 短时结果缓存（Cache Hit 直接返回）
   ├── 3. 写入工具 → 幂等键去重（防同任务重复提交）
   ├── 4. 并发编排 → 信号量限流 + 单工具超时控制
   └── 5. 审计日志 → 记录入参、出参、耗时
```

## 读写分离：缓存 vs 幂等

我在工具元数据里强制要求声明一个属性：`side_effect = READ_ONLY | IDEMPOTENT_WRITE | NON_IDEMPOTENT`。

### 1. 只读工具做请求级 / 短时缓存

在同一条 Agent 任务（`run_id`）里，模型经常在第 2 步查过 `get_user_profile("u123")`，第 6 步上下文被折叠后又查一遍。对 `READ_ONLY` 工具按 `(run_id, tool_name, canonical_args)` 做内存或 Redis 短时缓存，零风险且省延迟。

### 2. 写入工具做幂等键防护

对于发邮件、建工单、改配置这类有副作用的工具，网关层自动生成或校验幂等键，防止同一个 `run_id` 下的重试造成重复写入：

```java
public ToolResponse executeWriteTool(String runId, String toolName, String canonicalArgs, Supplier<ToolResponse> action) {
    String idemKey = "tool:idem:" + runId + ":" + DigestUtils.sha256Hex(toolName + ":" + canonicalArgs);
    // Redis SETNX 占位 + 结果回写，TTL 覆盖单次任务生命周期（如 30 分钟）
    String cached = redis.get(idemKey);
    if (cached != null) {
        return ToolResponse.fromCacheJson(cached, "已检测到重复写操作，直接返回上次执行结果以保证幂等");
    }
    ToolResponse resp = action.get();
    if (resp.isSuccess()) {
        redis.setex(idemKey, 1800, resp.toJson());
    }
    return resp;
}
```

## 并发扇出与限流（Parallel Tool Calling）

现代大模型支持在单次响应里同时返回多个 `tool_calls`（例如同时查 5 个城市的天气或 8 个服务的日志）。串行跑 8 个 500ms 的接口要 4 秒，并发跑只要 600ms。

但并发不能放任无上限，Python 侧可以用 `asyncio.Semaphore` + `return_exceptions=True` 控制并发度并保证**单个工具报错不影响其他并发工具返回**：

```python
import asyncio

async def execute_tool_batch(calls: list[ToolCall], executor, max_concurrency: int = 5):
    sem = asyncio.Semaphore(max_concurrency)

    async def run_one(call: ToolCall):
        async with sem:
            try:
                result = await asyncio.wait_for(executor.invoke(call), timeout=8.0)
                return {"tool_call_id": call.id, "ok": True, "output": result}
            except asyncio.TimeoutError:
                return {"tool_call_id": call.id, "ok": False, "output": f"工具 {call.name} 执行超时（>8s）"}
            except Exception as exc:
                return {"tool_call_id": call.id, "ok": False, "output": f"工具执行异常: {exc}"}

    return await asyncio.gather(*(run_one(c) for c in calls))
```

## 小结

大模型本身不负责分布式系统的稳定性。把**缓存、幂等、并发限流、超时隔离**沉到 Tool Gateway 这一层，上层 Agent 才能安心追求推理能力。
