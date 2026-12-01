---
title: 防止 Agent 跑飞：死循环检测、步数预算与 Token 熔断机制
date: 2026-07-19
tags: [AI Agent, 工程架构]
summary: Agent 最可怕的不是报错，而是悄无声息地用完全相同的参数连调 30 次工具并烧光当天额度。
---

## 为什么「循环」是 Agent 的头号线上事故

传统后端接口是单向请求-响应，最多遇到超时或 NPE。而 Agent 本质上是一个 `while` 循环——由大模型自己决定什么时候停下来。

一旦碰到工具返回了一个模型没看懂的错误（比如 `403 Forbidden` 或空列表），模型很容易陷入一种「固执重试」的鬼打墙：
- 第 1 步：`search_docs("报销流程")` → 返回空
- 第 2 步：`search_docs("报销流程")` → 返回空
- 第 3 步：`search_docs("报销 流程")` → 返回空
- ……一直循环到把上下文窗口塞满或者把钱包烧穿。

做后台系统出身，写任何 `while` 循环之前，条件反射就应该先写**终止条件和资源熔断器**。

## 四维预算控制（Execution Budget）

在我的 Agent 运行时里，每次任务启动都会绑定一个不可变的预算对象 `RunBudget`：

| 维度 | 典型阈值 | 触发后的动作 |
|------|----------|--------------|
| 最大推理步数 (`max_steps`) | 8～12 步 | 强制终止循环，携带已有信息生成阶段性总结 |
| 累计 Token 上限 (`max_tokens`) | 60k～120k | 拦截下一次 LLM 请求，防止失控账单 |
| 端到端墙钟超时 (`wall_timeout`) | 45～90 秒 | 取消未完成的异步工具任务并收尾 |
| 相同工具重复阈值 (`max_same_call`) | 连续 2 次 / 累计 3 次 | 拦截调用，直接向模型注入「禁止重复该调用」提示 |

## Java 线程安全的运行时看门狗

在 Java 编排引擎中，我们用 `AgentRunGuard` 统一包住每轮推理和每次工具执行：

```java
public class AgentRunGuard {
    private final int maxSteps;
    private final long maxTotalTokens;
    private final Instant deadline;
    private final Map<String, Integer> callFingerprintCounts = new HashMap<>();
    private int currentStep = 0;
    private long usedTokens = 0;

    public AgentRunGuard(int maxSteps, long maxTotalTokens, Duration timeout) {
        this.maxSteps = maxSteps;
        this.maxTotalTokens = maxTotalTokens;
        this.deadline = Instant.now().plus(timeout);
    }

    public void beforeLlmTurn() {
        if (++currentStep > maxSteps) {
            throw new BudgetExceededException("MAX_STEPS_REACHED");
        }
        if (usedTokens >= maxTotalTokens) {
            throw new BudgetExceededException("MAX_TOKENS_REACHED");
        }
        if (Instant.now().isAfter(deadline)) {
            throw new BudgetExceededException("WALL_TIMEOUT_REACHED");
        }
    }

    public void recordTokens(long tokens) {
        this.usedTokens += tokens;
    }

    public boolean checkDuplicateToolCall(String toolName, String canonicalArgsJson) {
        String fingerprint = toolName + "::" + canonicalArgsJson;
        int count = callFingerprintCounts.merge(fingerprint, 1, Integer::sum);
        return count <= 2; // 最多允许同一工具+参数出现 2 次
    }
}
```

注意 `canonicalArgsJson` 要先做 **JSON Key 排序归一化**，防止模型把 `{"a":1,"b":2}` 换成 `{"b":2,"a":1}` 绕过重复检测。

## 触发预算上限后，千万别直接抛 500

用户等了 30 秒，如果因为达到 `max_steps` 直接弹一个 `500 Internal Error`，体验是灾难性的。

优雅的做法是**强制降级收尾（Graceful Wrap-up）**：当预算耗尽时，移除所有工具定义（`tools=[]`），给模型发最后一条系统指令：

```python
WRAP_UP_PROMPT = (
    "任务执行步数或时间预算已达上限，请停止调用任何工具。"
    "仅根据目前已经收集到的观察结果，清晰地告诉用户：1) 已经查明/完成的部分；"
    "2) 尚未完成的部分及原因；3) 建议用户下一步如何补充信息。"
)
```

把「失控死循环」变成「有交代的阶段性交付」，这才是生产级 Agent 该有的边界感。
