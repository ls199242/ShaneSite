---
title: 深入 MCP（Model Context Protocol）：Tool、Resource 与 Prompt 原语拆解
date: 2026-08-11
tags: [MCP, AI Agent]
summary: MCP 不只是「换个格式的 Function Calling」。厘清 Tool、Resource、Prompt 三大原语边界，以及企业服务的封装实践。
---

## 为什么需要 MCP？

在 MCP 普及之前，每接一个新模型框架或桌面客户端（IDE、CLI、Chat UI），都要把同一套内部能力（查数据库、查 GitLab、搜知识库）用不同的 SDK 胶水代码重写一遍，形成了典型的 `M × N` 适配灾难。

**MCP（Model Context Protocol）** 做了一件很像当年 LSP（Language Server Protocol）的事情：把「宿主应用（Host/Client）」和「能力提供方（MCP Server）」之间的通信协议标准化。

```
Host (IDE / Web Agent / CLI)
   └── MCP Client
          ├──[stdio]──────────→ 本地 MCP Server（文件系统 / Git / 本地 SQLite）
          └──[Streamable HTTP]→ 远程 MCP Server（公司内部知识库 / 工单 / CI/CD）
```

## 别把所有能力都写成 Tool：三大原语的分工

很多刚接触 MCP 的开发者会把一切全塞进 `@mcp.tool()`，其实协议特意拆了三个控制权完全不同的原语：

| 原语 | 控制方是谁 | 典型用途 | 对应类比 |
|------|------------|----------|----------|
| **Tools** | 模型主导（Model-controlled） | 执行检索、发请求、改状态、跑脚本 | REST POST / RPC 方法 |
| **Resources** | 应用/用户主导（Application-controlled） | 暴露只读上下文（日志、配置、文档 URI） | REST GET / 只读文件句柄 |
| **Prompts** | 用户显式触发（User-controlled） | 预设工作流模板（如 `/review-pr`） | 快捷斜杠命令模板 |

分清控制权很有用：
- 比如「读取某个配置文件」或「把当前报错日志挂载给对话」，用 **Resource** 让客户端按需订阅/附加，比让模型先调工具再猜路径更干净；
- 而「根据关键词动态搜索工单」需要模型自己决定查询参数，这才是 **Tool** 的本职工作。

## Python 编写标准 MCP Server（FastMCP）

在 Python 里用 `FastMCP` 封装一个支持 Tool + Resource 的内部服务非常清爽：

```python
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("ops-knowledge-server")

@mcp.tool()
async def search_runbooks(service_name: str, keyword: str) -> str:
    """按服务名和故障关键词检索运维应急预案（Runbook）。"""
    hits = await runbook_repo.hybrid_search(service=service_name, query=keyword, top_k=5)
    if not hits:
        return f"未找到服务 {service_name} 关于 '{keyword}' 的应急预案。"
    return "\n\n".join(f"## {h.title}\n{h.summary}" for h in hits)

@mcp.resource("runbook://{service_name}/latest")
async def get_latest_runbook(service_name: str) -> str:
    """提供指定服务的最新完整应急手册只读视图。"""
    return await runbook_repo.get_full_markdown(service_name)
```

## Java 既有服务的低成本 MCP 化

很多公司核心业务都在 Spring Boot 里，没必要为了 MCP 用 Python 重写一遍 DAO 和鉴权逻辑。现在官方和社区的 Java MCP SDK（含 Spring AI MCP Server）已经很成熟，可以直接在现有的 Java 服务上暴露一层薄薄的 `ToolCallback`：

```java
@Service
public class OrderMcpTools {
    private final OrderQueryService orderService;

    public OrderMcpTools(OrderQueryService orderService) {
        this.orderService = orderService;
    }

    @Tool(description = "根据订单号查询订单当前物流与退款状态，仅限只读查询")
    public OrderStatusView getOrderStatus(
            @ToolParam(description = "订单编号，例如 ORD20260811001") String orderNo) {
        return orderService.findStatusView(orderNo);
    }
}
```

## 远程 MCP 的安全提醒

本地跑 `stdio` 进程时权限就是当前用户；一旦部署成远程 **Streamable HTTP** 给团队共用，一定要在网关层补上 **OAuth2 / Bearer Token 透传与租户隔离**——不能让一个全局共享的 MCP Server 拿着超级管理员密钥替所有员工查数据。
