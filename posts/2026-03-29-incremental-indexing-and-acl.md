---
title: 企业知识库的增量同步与权限过滤：元数据前置过滤实践
date: 2026-03-29
tags: [RAG, 工程架构]
summary: 文档更新如何避免全量重建索引？多租户和角色权限怎么保证不被向量召回越权击穿？
---

## Demo 到生产的距离

本地跑通一个 RAG Demo 只需要半小时，但要把企业内部 Wiki、工单、飞书文档接进去上线，马上会撞上两个纯工程问题：

1. **文档天天在改**：不可能每次改一段话就全量重新 Embedding。
2. **权限不能越权**：实习生搜不到薪酬制度，A 部门看不到 B 部门的合同，而且不能等大模型生成完了再过滤——那样召回 Top-K 名额已经被无权文档占满了。

## 增量同步：文档级与块级 Diff

直接按 `doc_id` 删掉旧 Chunk 再整篇重插虽然简单，但如果一篇 5 万字的手册只改了两句话，全部重新调 Embedding API 既慢又费钱。

更好的做法是给每个 Chunk 计算内容哈希（`chunk_hash`）：

```
新解析出的 Chunks (含 chunk_hash)
   │
   ├── 与库里已有 hash 交集 → 跳过，只更新版本号/时间戳
   ├── 新增的 hash         → 批量调用 Embedding 写入
   └── 库里有但新版没有的  → 标记过期或物理删除
```

同时引入一个单调递增的 `sync_version`（或 `batch_id`）。先写新块、再切版本、最后删旧块，避免更新过程中出现「刚删完旧块、新块还没写完」的检索真空期。

## 权限过滤：Pre-filtering 而不是 Post-filtering

向量数据库的过滤有两种时机：

- **Post-filtering（后置过滤）**：先查 Top-10 向量相似结果，再把用户没权限的剔除。后果是如果前 10 条里有 9 条无权限，最终只剩 1 条可用上下文，召回严重缩水。
- **Pre-filtering（前置过滤）**：在向量近似最近邻（ANN）检索之前或遍历图索引时，直接带入 Metadata 条件过滤。

在多租户/部门隔离场景下，**必须使用支持 Pre-filtering 的引擎**（如 Qdrant、Milvus、pgvector + HNSW iterative scan）。

### Metadata 建模建议

不要把复杂的 RBAC 树塞进向量库，只同步扁平化的**可读主体集合（ACL Principals）**，比如 `["dept:backend", "role:admin", "user:u_1024"]`：

```json
{
  "doc_id": "wiki_8841",
  "tenant_id": "t_acme",
  "acl_principals": ["dept:platform", "role:tech_lead"],
  "updated_at": 1774742400,
  "status": "active"
}
```

### Java 检索网关组装权限上下文

用户发起提问时，鉴权网关从当前会话（Session / JWT）解析出他所属的租户和全部主体标签，强制注入到检索 Filter 中——绝对不能由前端或大模型传参决定权限条件：

```java
public SearchFilter buildSecurityFilter(UserPrincipal user) {
    List<String> principals = new ArrayList<>();
    principals.add("user:" + user.userId());
    principals.add("public:all");
    user.deptIds().forEach(d -> principals.add("dept:" + d));
    user.roles().forEach(r -> principals.add("role:" + r));

    return SearchFilter.builder()
            .eq("tenant_id", user.tenantId())
            .eq("status", "active")
            .anyMatch("acl_principals", principals)
            .build();
}
```

## 权限变更与索引延迟

如果某人刚被移出某个项目组，而文档 ACL 是每晚同步的，中间就会有时间差。

经验做法是：**高敏感文档只存最小权限集，并在召回后、拼进 Prompt 前，用实时权限服务做一次轻量二次复核**（过滤掉极少数刚刚被收回权限的 `doc_id`）。Pre-filtering 保证召回名额不被浪费，实时二次复核兜底最后几分钟的同步延迟。
