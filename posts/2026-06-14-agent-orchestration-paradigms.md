---
title: ReAct 之外的编排范式：Plan-and-Execute、Reflexion 与状态机
date: 2026-06-14
tags: [AI Agent, 工程架构]
summary: ReAct 适合轻量探索，但复杂长流程很容易中途跑偏。对比几种主流 Agent 编排范式的可控性边界。
---

## ReAct 为什么在复杂业务流里经常失控？

提到 Agent，大家最先想到的就是 **ReAct（Reasoning + Acting）** 循环：`思考 -> 调工具 -> 看结果 -> 再思考`。

它在 2～4 步的小任务里非常灵活，但一旦流程拉长到 8～15 步，纯自由 ReAct 会暴露出三个工程痛点：

1. **走一步看一步，缺乏全局视角**：做到第 6 步忘了第 1 步的核心目标。
2. **上下文滚雪球**：每轮把思考过程、工具原始返回全堆进消息列表，后半程注意力严重分散。
3. **关键步骤不能保证执行顺序**：哪怕 Prompt 里写了「先校验库存再扣款」，模型偶尔还是会跳过校验。

## 三种更可控的编排范式

### 1. Plan-and-Execute（规划与执行分离）

先由强模型一次性拆出结构化步骤清单（Plan），再由轻量模型或固定 Executor 逐条执行，必要时触发 Re-plan：

```
Planner（大模型生成有序步骤列表）
   ↓
Executor（逐条执行步骤 1..N，只看当前子任务所需上下文）
   ↓
Check & Replan（某步失败或发现新情况时调整剩余计划）
```

好处是**全局路线清晰**，而且 Executor 可以用更便宜、更快的模型跑子步骤。

### 2. Reflexion（带自我反思的迭代）

适合代码生成、复杂 SQL、文案改写这类**有明确校验器**的任务：执行完后不直接返回，而是过一遍 Evaluator（单测、Lint、或评审模型），把具体失败原因放进短期反思记忆里重跑一轮。

### 3. 有限状态机（FSM / Workflow Graph）

做了十几年后端，我最顺手的还是**把确定性的骨架写成状态机，只在需要判断和生成的节点挂载 LLM**。

| 编排方式 | 自由度 | 确定性/可审计性 | 适用场景 |
|----------|--------|----------------|----------|
| ReAct | 极高 | 较弱 | 开放式研究、临时排查问题 |
| Plan-and-Execute | 中高 | 较好 | 调研报告生成、跨系统多步操作 |
| Reflexion | 中 | 高（依赖校验器） | 写代码、写 SQL、结构化抽取 |
| 显式状态机 + LLM 节点 | 可控 | 极高 | 客服工单、审批流、生产业务 Agent |

## Java 显式状态机 + Python/LLM 节点示例

在生产业务里，很多「风控校验」「人工审批」「最终通知」是绝对不允许模型跳步的。用状态机把主干锁死，每步只让 LLM 做局部决策：

```java
public enum AgentState {
    INTENT_ROUTING, FETCHING_CONTEXT, DRAFTING, POLICY_CHECK, NEED_HUMAN_APPROVAL, COMPLETED, FAILED
}

public class WorkflowRunner {
    public AgentContext run(AgentContext ctx) {
        while (ctx.state() != AgentState.COMPLETED && ctx.state() != AgentState.FAILED) {
            ctx.incrementStep();
            if (ctx.steps() > 12) {
                return ctx.fail("Exceeded max workflow transitions");
            }
            ctx = switch (ctx.state()) {
                case INTENT_ROUTING -> routerNode.handle(ctx);
                case FETCHING_CONTEXT -> retrievalNode.handle(ctx);
                case DRAFTING -> llmDraftNode.handle(ctx);
                case POLICY_CHECK -> policyGuardNode.handle(ctx); // 确定性规则 + 模型复核
                case NEED_HUMAN_APPROVAL -> suspendForApproval(ctx);
                default -> ctx.fail("Unexpected state: " + ctx.state());
            };
        }
        return ctx;
    }
}
```

> 好的 Agent 架构不是把一切交给大模型「自由发挥」，而是**确定性逻辑交给代码，不确定性推理才交给模型**。
