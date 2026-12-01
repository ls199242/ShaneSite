---
title: 结构化输出的稳定性工程：JSON Schema、约束解码与校验自愈
date: 2026-07-05
tags: [AI Agent, 工程架构]
summary: Agent 串联下游代码最怕模型「嘴瓢」吐出半截 JSON。整理一套从 Schema 约束到业务校验重试的防线。
---

## 当下游代码遇上「概率吐字」

只要 Agent 需要调用本地 API、写数据库或驱动状态机，你就一定需要模型输出**严格可解析的结构化数据（JSON）**。

早期靠 Prompt 苦苦哀求「请务必只输出合法 JSON，不要加 Markdown 代码块和解释」是非常脆弱的——跑 100 次总有 2 次给你包一层 ```` ```json ... ``` ````，或者少个右括号，或者把 `amount` 从数字吐成了 `"100元"`。

## 三层防御体系

要把结构化输出的可用率从 97% 提到 99.99%，需要三层配合：

```
L1: 推理层约束解码（Structured Outputs / JSON Schema Grammar）
      ↓ 保证语法 100% 是合法 JSON 且符合字段类型
L2: 业务语义校验（Pydantic / Java Bean Validation）
      ↓ 校验枚举值合法性、时间先后、跨字段逻辑约束
L3: 异常回喂自愈（Validation Error Feedback Loop）
      ↓ 把具体字段报错发回模型，原地修正（最多 2 次）
```

### L1：优先用原生 Structured Outputs，而不是仅开 `json_object`

注意区分两种模式：
- `response_format: json_object`：只保证是合法 JSON，**不保证字段名、必填项和类型对不对**。
- `response_format: json_schema (strict: true)`：推理引擎在采样阶段通过有限状态机掩码（Grammar / Constrained Decoding）屏蔽非法 Token，从根源上保证字段结构严格匹配。

### L2 + L3：Python 用 Pydantic 做业务校验 + 报错自愈

语法合法不代表业务合法——比如模型吐出了 `"start_date": "2026-08-10", "end_date": "2026-08-01"`，JSON 完全合法，但业务逻辑错得离谱。

```python
from pydantic import BaseModel, Field, model_validator, ValidationError

class QueryFilter(BaseModel):
    start_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    end_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    limit: int = Field(ge=1, le=100)

    @model_validator(mode="after")
    def check_date_order(self):
        if self.start_date > self.end_date:
            raise ValueError("start_date 不能晚于 end_date")
        return self

async def parse_with_self_heal(messages: list[dict], llm, max_retries: int = 2) -> QueryFilter:
    conv = list(messages)
    for attempt in range(max_retries + 1):
        raw_json = await llm.complete_json(conv, schema=QueryFilter.model_json_schema())
        try:
            return QueryFilter.model_validate_json(raw_json)
        except ValidationError as err:
            if attempt == max_retries:
                raise
            # 把精准的校验报错喂回对话，模型通常一次就能改对
            conv.append({"role": "assistant", "content": raw_json})
            conv.append({
                "role": "user",
                "content": f"JSON 校验失败，请严格修复以下错误后重新输出：\n{err}"
            })
```

### Java 侧的容错反序列化

在 Java 服务端接收外部模型或旧版小模型输出时，如果暂时无法开启 strict schema，可以用 Jackson 做一层带清洗的反序列化封装：先剥离首尾 Markdown 围栏，再配合 Bean Validation（`@NotBlank`, `@Min`, `@Max`）拦截脏数据：

```java
public <T> T parseModelJson(String rawText, Class<T> targetType) {
    String cleaned = rawText.trim()
            .replaceAll("^```(?:json)?\\s*", "")
            .replaceAll("\\s*```$", "");
    try {
        T obj = objectMapper.readValue(cleaned, targetType);
        Set<ConstraintViolation<T>> violations = validator.validate(obj);
        if (!violations.isEmpty()) {
            String msg = violations.stream()
                    .map(v -> v.getPropertyPath() + ": " + v.getMessage())
                    .collect(Collectors.joining("; "));
            throw new ModelOutputValidationException(msg);
        }
        return obj;
    } catch (JsonProcessingException e) {
        throw new ModelOutputValidationException("Invalid JSON syntax: " + e.getOriginalMessage(), e);
    }
}
```

## 一个容易忽略的坑：别让 Schema 嵌套过深

哪怕用了约束解码，如果 JSON Schema 嵌套超过 4 层、或者包含大量 `anyOf` / 递归引用，小模型不仅推理变慢，还容易在深层字段里填进垃圾值。保持 Schema 扁平、枚举数量控制在 15 个以内、关键字段加简短 `description`，准确率最高。
