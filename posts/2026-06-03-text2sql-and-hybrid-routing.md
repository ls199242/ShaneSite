---
title: 混合数据源检索：Text-to-SQL 与向量知识库的联合路由策略
date: 2026-06-03
tags: [RAG, 工程架构]
summary: 用户既要查文档规定又要统计业务数据时，如何做查询路由、Schema 裁剪与只读 SQL 安全隔离。
---

## 向量库回答不了「上个月退了多少钱」

RAG 做到一定阶段，业务方一定会提出这种混合需求：

- 「我们的退款规则是什么？」 → 查非结构化文档（向量 + BM25）
- 「上个月华东区退款金额排名前 5 的类目是什么？」 → 查关系型数据库（Text-to-SQL）
- 「按照最新的 VIP 退货政策，帮我查下订单 `ORD-9021` 符不符合免运费退货条件？」 → **先查文档规则 + 再查订单明细 + 最后推理判断**

把数据库表全导出成 Markdown 塞进向量库是死路一条——数值聚合、时间范围过滤、多表 Join 只能交给 SQL 引擎。

## 查询路由（Query Router）设计

入口处需要一个轻量分类器，把问题路由到合适的数据源组合：

```
用户问题
   ↓
Intent Router（小模型结构化输出）
   ├── doc_only       → 混合文档检索
   ├── sql_only       → Text-to-SQL 流水线
   ├── hybrid_both    → 并行触发 文档检索 + Text-to-SQL，合并上下文作答
   └── direct_reply   → 闲聊或常识问答
```

## Text-to-SQL 上线必须过的三道关

### 1. Schema 裁剪（别把 200 张表全塞进 Prompt）

业务库动辄上百张表，直接把整库 DDL 丢进 Prompt 不光浪费 Token，还会让模型选错字段。

做法是**把每张表的业务注释、核心字段和枚举值也做成检索索引**，生成 SQL 前先按用户问题召回最相关的 3～6 张表 DDL，再附带 2～3 条经验证的 **Few-Shot SQL 示例**（特别是口径定义，比如「有效订单 = `status IN (2, 3) AND deleted = 0`」）。

### 2. SQL 静态校验与只读隔离

绝对不能直接把模型吐出来的 SQL 丢给主库执行，哪怕 Prompt 里写了「只能写 SELECT」。必须在 Java 执行层做**AST 语法树拦截 + 只读账号 + 租户强制注入 + 超时限制**：

```java
public String validateAndRewriteSql(String rawSql, String tenantId) throws SecurityException {
    Statement stmt = CCJSqlParserUtil.parse(rawSql);
    if (!(stmt instanceof Select select)) {
        throw new SecurityException("Only SELECT statements are permitted");
    }
    // 1. 禁止访问系统元数据表（如 information_schema / pg_catalog）
    TablesNamesFinder finder = new TablesNamesFinder();
    for (String table : finder.getTableList(select)) {
        if (!ALLOWED_BUSINESS_TABLES.contains(table.toLowerCase())) {
            throw new SecurityException("Unauthorized table access: " + table);
        }
    }
    // 2. 自动补全 LIMIT 防止全表扫描撑爆内存
    // 3. 结合只读数据库连接池 + statement_timeout=3000ms + 强制 tenant_id 视图隔离
    return select.toString();
}
```

### 3. 报错自愈闭环（SQL Self-Correction）

模型写错列名、漏了 `GROUP BY` 很常见。如果 SQL 执行抛出语法或字段错误，不要直接把报错甩给用户，而是把 **原始 SQL + 数据库报错信息** 回喂给模型修一轮（最多重试 2 次）：

```python
async def execute_sql_with_repair(question: str, schema_ctx: str, db, llm, max_retries: int = 2):
    sql = await llm.generate_sql(question, schema_ctx)
    for attempt in range(max_retries + 1):
        try:
            safe_sql = validate_readonly_sql(sql)
            rows = await db.query_readonly(safe_sql, timeout_sec=3.0)
            return safe_sql, rows
        except Exception as err:
            if attempt == max_retries:
                raise
            sql = await llm.repair_sql(question, schema_ctx, bad_sql=sql, error_msg=str(err))
```

## 混合问题的协同编排

面对前面提到的「按最新退货政策判断某订单是否符合条件」，让路由返回 `hybrid_both`：
1. 文档链路召回「VIP 退货免运费条款」；
2. SQL 链路查出订单 `ORD-9021` 的下单时间、会员等级、商品类目与实付金额；
3. 两份证据一并送入主模型生成带引用的最终结论。

这样既保住了统计计算的绝对准确，又保留了制度规则的实时可解释性。
