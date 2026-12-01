---
title: 动态工具检索（Tool RAG）：挂载上百个工具时如何控制 Prompt 膨胀
date: 2026-09-02
tags: [AI Agent, RAG, MCP]
summary: 当公司接入了 12 个 MCP Server、共 150 个工具时，全塞进请求不仅烧钱，还会让模型选错工具。用 RAG 来搜工具。
---

## 工具一多，Agent 反而变笨了

刚开始搭 Agent 时只有 5 个工具，全写进 `tools` 参数里丝滑无比。

但随着你把 Jira、GitLab、Confluence、监控告警、数据库、内部审批全通过 MCP 接进来，工具总数很快突破 100 个。这时候三个问题会同时爆发：

1. **首字延迟和固定成本飙升**：120 个工具的 JSON Schema 光定义就占掉 18,000+ Tokens，哪怕用户只问一句「你好」，每次请求都要先交这笔「过路费」。
2. **模型选错工具率上升**：相似名字的工具一多（`search_wiki`、`search_jira`、`search_code`、`search_logs`），模型注意力被分散，准确率明显下滑。
3. **触及部分模型的工具数量上限**。

## 解法：把「工具目录」也做成 RAG（Tool RAG）

既然知识库文档太多时我们会先检索再喂给模型，**工具定义本身也是一种结构化文档**。

```
全量工具注册中心（150+ Tools，含 MCP 动态发现）
   ↓ 入库离线向量化（工具名 + 描述 + 典型示例问法）
Tool Index
   ├── 核心常驻工具（Always-on Tools，如 3~5 个高频基础工具）
   └── 动态召回工具（按当前 User Query 混合检索 Top-8）
          ↓
合并去重（~12 个精选工具）──→ 注入本次 LLM 请求
```

## 怎么让工具更容易被搜准？

只靠工具原生的 `description` 往往不够——很多开发者写的描述是「查询订单信息」，而用户问的是「我的包裹怎么还没发货？」。

入库向量索引前，我会在注册阶段给每个工具补一组**合成示例问法（Synthetic Utterances）**和分类标签：

```python
from dataclasses import dataclass

@dataclass
class ToolMeta:
    name: str
    description: str
    tags: list[str]
    example_queries: list[str]
    schema: dict

def build_tool_index_text(tool: ToolMeta) -> str:
    examples = "；".join(tool.example_queries)
    return (
        f"工具名称: {tool.name}\n"
        f"分类标签: {', '.join(tool.tags)}\n"
        f"功能说明: {tool.description}\n"
        f"典型适用问题: {examples}"
    )
```

这样检索时，「包裹没发货」就能稳稳匹配到 `get_logistics_tracking`。

## 另一种互补模式：按需发现元工具（Meta-Tool）

除了前置检索，还可以给 Agent 配一个常驻的**元工具 `discover_tools(intent: str)`**。平时请求里只放 4 个常用工具 + `discover_tools`；遇到冷门任务时，模型自己调 `discover_tools("操作 Kubernetes Pod")`，运行时在下一轮对话把召回出来的 K8s 工具动态挂载进会话可用工具列表。

## Java 工具注册中心的动态过滤示例

```java
public List<ToolDefinition> selectToolsForTurn(String userQuery, Set<String> pinnedToolNames) {
    List<ToolDefinition> selected = new ArrayList<>();
    // 1. 保留常驻基础工具（如 ask_user, search_docs）
    pinnedToolNames.stream()
            .map(toolRegistry::get)
            .filter(Objects::nonNull)
            .forEach(selected::add);

    // 2. 语义 + BM25 召回最匹配的 Top-8 业务工具
    List<ToolDefinition> recalled = toolRetriever.hybridSearch(userQuery, 8);
    for (ToolDefinition tool : recalled) {
        if (!pinnedToolNames.contains(tool.name())) {
            selected.add(tool);
        }
    }
    return selected;
}
```

## 注意 Prompt Cache 的权衡

动态工具集虽然大幅降低了单次 Token 消耗，但也会让每轮请求的工具前缀发生变化，从而影响云端模型的 Prefix Cache 命中率。

实测下来，**工具总数 < 25 个时直接固定全量 + 吃 Prefix Cache 更划算**；超过 40 个工具后，Tool RAG 在准确率、延迟和成本上的收益就会全面反超。
