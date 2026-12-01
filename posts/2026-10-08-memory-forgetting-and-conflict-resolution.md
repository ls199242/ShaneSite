---
title: 长期记忆的遗忘与更新：异步提炼、事实冲突合并与时间衰减
date: 2026-10-08
tags: [Memory, RAG]
summary: 只增不删的记忆库半年后就会互相打架。聊聊如何让 Agent 像人一样更新旧认知、淡化陈旧信息。
---

## 当记忆库里同时存在两条矛盾的事实

三层记忆上线跑了两个月，很快会遇到一个诡异 Bug：

- 3 月记了一条：`用户后端项目主力框架是 Spring Boot 2.7`
- 9 月用户聊到：`我们已经全量升级到 Spring Boot 3.3 了`

如果长期记忆只做 `INSERT` 不做更新和覆盖，到了 10 月用户问架构问题时，向量库会把 3 月和 9 月两条记忆一起召回出来，模型当场陷入精神分裂。

**记忆系统必须是一个支持 CRUD 和遗忘的动态库，而不是只进不出的日志表。**

## 写入前查重：ADD / UPDATE / DELETE / NOOP

参考 Mem0 等记忆框架的核心思路，每次异步提炼出一条新事实 `new_fact` 时，先拿它去向量库搜出最相似的 Top-3 已有记忆，然后让一个小模型做**记忆合并决策**：

```
新提炼事实："项目已升级到 Spring Boot 3.3"
   ↓ 检索 Top-3 相似旧记忆
旧记忆 #104："用户后端项目主力框架是 Spring Boot 2.7"
   ↓ 冲突仲裁（LLM 判断）
动作：UPDATE #104 → "用户后端项目主力框架是 Spring Boot 3.3（9月从 2.7 升级）"
```

```python
from typing import Literal
from pydantic import BaseModel

class MemoryAction(BaseModel):
    op: Literal["ADD", "UPDATE", "DELETE", "NOOP"]
    target_id: str | None = None
    merged_text: str | None = None

async def reconcile_memory(user_id: str, new_fact: str, store, llm):
    candidates = await store.search_similar(user_id=user_id, query=new_fact, top_k=3)
    if not candidates:
        await store.insert(user_id, new_fact)
        return

    decision: MemoryAction = await llm.decide_memory_op(
        new_fact=new_fact,
        existing=[{"id": c.id, "text": c.text} for c in candidates],
    )
    if decision.op == "ADD":
        await store.insert(user_id, new_fact)
    elif decision.op == "UPDATE" and decision.target_id and decision.merged_text:
        await store.update(decision.target_id, decision.merged_text)
    elif decision.op == "DELETE" and decision.target_id:
        await store.soft_delete(decision.target_id)
```

## 召回阶段的时间衰减（Time Decay）

有些记忆谈不上「明确推翻」，但随着时间推移自然变旧——比如三个月前用户在集中排查一个临时迁移问题，现在日常聊的已经是另一个新项目了。

我们在召回排序时引入**语义相似度 + 时间衰减 + 访问频次（或重要度）**的综合得分：

```
final_score = 0.65 * semantic_similarity
            + 0.25 * exp(-lambda * age_days)
            + 0.10 * importance_score
```

在 Java 内存精排阶段可以这样写：

```java
public double scoreMemory(double semanticSim, Instant lastAccessedAt, double importance, double lambda) {
    long ageDays = Math.max(0, Duration.between(lastAccessedAt, Instant.now()).toDays());
    double recencyScore = Math.exp(-lambda * ageDays); // 例如 lambda=0.02，半衰期约 35 天
    return 0.65 * semanticSim + 0.25 * recencyScore + 0.10 * importance;
}
```

每次一条记忆在对话中真正被召回并采纳，顺手刷新它的 `last_accessed_at`（类似 LRU 缓存续期）——常用的核心偏好会常驻高权重，一次性临时信息则会随着时间自然沉底。

## 补一个「记忆透明面板」

做个人 Agent 时我还加了一个小功能：允许用户查看并手动删除 Agent 记住的条目。当用户说「别再记住我喜欢用某某库了」，或者在设置页直接删掉一条错误归档，信任感会比黑盒自动记忆高得多。
