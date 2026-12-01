---
title: Function Calling 的隐形坑：Tool Schema 命名、参数约束与错误提示
date: 2026-07-29
tags: [AI Agent, MCP]
summary: 模型调错工具、填错参数，很多时候问题不在模型智力，而在工具接口本身对 LLM 太不友好。
---

## 别把内部微服务 DTO 直接扔给大模型

以前写 Java 接口习惯把 DTO 设计得高度抽象：`query(BizQueryReq req)`，里面嵌套五层条件对象和各种内部 ID。如果原封不动把这种接口生成 Function Calling Schema 喂给模型，调用准确率往往惨不忍睹。

**人机交互有 UI/UX，Agent 也有「模型交互界面（AX / Agent Experience）」。**

## 提高工具命中率的五个具体原则

### 1. 工具名自带意图与动作边界

- 差：`handle_order`、`data_query`
- 好：`get_order_by_id`、`search_refund_orders_by_date`

如果两个工具功能高度重叠（比如 `search_docs` 和 `find_knowledge`），模型就会在它们之间反复横跳。**工具集要做到语义正交，宁可合并也不要同义重复。**

### 2. 参数用语义值，少用内部自增 ID

用户只会说「查一下上个月北京仓的订单」，不会知道北京仓的 `warehouse_id = 4082`。如果强迫工具只收 `warehouse_id`，模型要么瞎猜 `1`，要么多花一轮去查映射。

解法有两种：
- 枚举数量少（< 20 个）：直接在 Schema 里给 `enum` 并写明中文含义；
- 枚举数量多：接口直接接收 `warehouse_name`，由服务端内部查表映射成 ID（查不到时返回相近候选名字让模型重选）。

### 3. 给大模型看「可操作的报错信息」

传统后端喜欢返回 `{"code": 40001, "msg": "Invalid param"}`。这种报错对程序有用，对 Agent 毫无帮助——模型不知道哪个字段错了，只能盲猜重调。

```python
from pydantic import BaseModel, Field
from typing import Literal

class SearchTicketsInput(BaseModel):
    status: Literal["open", "in_progress", "closed"] = Field(
        description="工单状态，必须是 open / in_progress / closed 之一"
    )
    days_ago: int = Field(
        default=7, ge=1, le=90,
        description="查询最近 N 天内的工单，范围 1~90；不要传日期字符串"
    )

def format_tool_error_for_llm(tool_name: str, err: Exception) -> str:
    # 返回可读的修正建议，而不是堆栈跟踪
    return (
        f"[TOOL_ERROR] 调用 `{tool_name}` 参数不合法：{err}。"
        f"请检查参数类型与取值范围后重试；若缺少必要信息，请先向用户确认。"
    )
```

## 控制工具返回体的信噪比

工具执行完返回给模型的字符串，直接占用宝贵的上下文窗口。千万别把后端接口那 80 个字段的大 JSON 原样 `json.dumps` 丢回去（里面 60 个字段都是 `createUserId`、`isDeleted`、`extAttr`）。

在 Java / Python 的 Tool Adapter 层做一次**投影裁剪（Projection）**，只留模型推理需要的核心字段，并把总条数与截断提示写清楚：

```java
public record TicketSummary(String ticketNo, String title, String status, String owner, String updatedAt) {}

public ToolResult wrapListResult(List<TicketSummary> items, int totalCount) {
    if (items.size() < totalCount) {
        return ToolResult.ok(Map.of(
                "items", items,
                "showing", items.size(),
                "total", totalCount,
                "hint", "结果已截断，如需更精确请缩小时间范围或补充关键词"
        ));
    }
    return ToolResult.ok(Map.of("items", items, "total", totalCount));
}
```

## 小结

把每一个 Tool 当成「写给一个聪明但刚入职的新同事看的命令行工具」：命名直白、参数扁平、报错给提示、返回精简，工具调用的稳定性会立刻上一个台阶。
