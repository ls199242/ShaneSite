---
title: Agent 的三层记忆架构：短期滑窗、Redis 工作记忆与长期向量归档
date: 2026-09-25
tags: [Memory, AI Agent]
summary: 记忆不是把所有聊天记录丢进向量数据库。拆解对话窗口、任务状态机与跨会话用户记忆的分层存储方案。
---

## 为什么「聊天记录全进向量库」不好用？

刚接触 Agent Memory 时，最容易犯的错误是建一张向量表，每聊完一句就把原话 Embedding 插进去，下次对话再搜 Top-5 出来。

跑一周你就会发现召回回来的全是碎片垃圾：
- `“好的，帮我查一下”`
- `“不对，我说的是昨天那个订单”`
- 甚至上周已经废弃的临时排查假设，下周又被搜出来当成既定事实。

真正好用的记忆系统，和计算机体系结构一样需要**分层（Tiered Memory）**。

## 三层记忆的分工与存储选型

```
┌────────────────────────────────────────────────────────┐
│ L1 短期记忆（Short-term）                              │
│ 存什么：当前会话最近 N 轮消息 + 折叠摘要               │
│ 存在哪：内存 / 会话表（随对话结束截断）                │
├────────────────────────────────────────────────────────┤
│ L2 工作记忆（Working Memory / Scratchpad）             │
│ 存什么：当前多步任务的中间变量、已确认参数、执行状态   │
│ 存在哪：Redis Hash（带 TTL，例如 2 小时）              │
├────────────────────────────────────────────────────────┤
│ L3 长期记忆（Long-term Semantic & Episodic Memory）    │
│ 存什么：跨会话复用的用户偏好、技术栈约束、重要结论     │
│ 存在哪：PostgreSQL + pgvector（结构化事实 + 向量索引） │
└────────────────────────────────────────────────────────┘
```

### L1：短期记忆负责「话风连贯」

保留最近 6～10 轮原始消息，更早的对话浓缩成一段 `conversation_summary`。它只服务于当前这一次聊天的语境衔接。

### L2：工作记忆负责「任务不丢状态」

这是很多教程漏掉、但工程上最关键的一层。当 Agent 在帮用户执行一个多步任务（例如「部署预发环境 → 跑回归测试 → 发结果到群里」）时，中间产出的 `branch_name`、`build_id`、`confirmed_env` 不该只靠聊天记录里一段散落的文字去猜，而应该结构化写入 **Redis 工作记忆**：

```java
public record TaskScratchpad(String taskId, String targetEnv, String artifactId, List<String> completedSteps) {}

public class WorkingMemoryStore {
    private final StringRedisTemplate redis;
    private static final Duration TTL = Duration.ofHours(2);

    public void save(String sessionId, TaskScratchpad pad) {
        String key = "agent:wm:" + sessionId;
        redis.opsForValue().set(key, JsonUtils.toJson(pad), TTL);
    }

    public Optional<TaskScratchpad> load(String sessionId) {
        String raw = redis.opsForValue().get("agent:wm:" + sessionId);
        return Optional.ofNullable(raw).map(s -> JsonUtils.fromJson(s, TaskScratchpad.class));
    }
}
```

每次推理前把精简后的 `TaskScratchpad` 注入 System 上下文，就算对话聊了 40 轮、中间穿插了闲聊，Agent 也不会忘记当前做到哪一步、关键参数是什么。

### L3：长期记忆只存「提炼后的事实」

长期记忆存的不是对话原文，而是提炼过的原子事实（Atomic Facts），例如：
- `用户偏好：代码示例优先使用 Java 21 和 Python 3.12`
- `项目约束：hi-back 部署在 Cloudflare Workers，数据库是 D1`

```python
from pydantic import BaseModel

class MemoryFact(BaseModel):
    category: str      # preference / project_context / decision
    fact: str          # 独立、无代词的完整陈述句
    confidence: float

async def extract_long_term_facts(turns: list[dict], llm) -> list[MemoryFact]:
    prompt = (
        "从以下对话中提取值得跨会话长期记住的稳定事实（如个人偏好、项目架构约定、已确认结论）。"
        "忽略一次性寒暄、临时报错和过时猜测；每条必须脱离上下文也能看懂。"
    )
    return await llm.extract_list(prompt, turns, item_schema=MemoryFact)
```

## 写入时机：异步旁路提取

千万别让用户每发一句话就同步等一次长期记忆提炼——那样平白多出 800ms 延迟。放在会话空闲 2 分钟后或任务完成时，扔进异步队列旁路处理即可。
