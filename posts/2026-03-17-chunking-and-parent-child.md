---
title: 切片决定召回上限：固定切分、语义切分与 Parent-Child 索引对比
date: 2026-03-17
tags: [RAG, 检索与重排]
summary: 切太碎丢上下文，切太大埋没关键词。拆解三种主流 Chunking 策略与父子文档索引落地细节。
---

## 一个经典的矛盾：检索粒度 vs 生成粒度

做 RAG 切分（Chunking）时，很快就会遇到一对天然矛盾：

- **检索希望 Chunk 越细越好**：一个 200 字的段落只讲一件事，向量语义聚焦，不容易被其他无关句子稀释。
- **生成希望 Chunk 越完整越好**：大模型回答问题需要前因后果、前提条件甚至代码示例，200 字往往缺头少尾。

只靠调节 `chunk_size = 500` 和 `overlap = 50` 很难同时满足这两件事。

## 三种切分策略的真实表现

| 策略 | 核心做法 | 优点 | 典型短板 |
|------|----------|------|----------|
| 固定长度切分 | 按 Token/字符数硬切 + 重叠 | 速度快、零额外成本 | 容易把完整代码或条件从句腰斩 |
| 语义切分 | 相邻句向量相似度低于阈值处断开 | 主题边界更自然 | 多一次 Embedding 推理，短文档碎块多 |
| 结构感知切分 | 按 Markdown/HTML 标题、代码块、表格边界切 | 尊重作者逻辑结构 | 依赖前期文档解析质量 |

我的默认顺序是：**结构感知切分优先**，长段落内部再按句子边界做最大 Token 兜底，尽量不用纯字符硬切。

## Parent-Child（父子文档）索引

真正帮我解决「既要搜得准、又要上下文够全」的，是 **Parent-Child 索引**（也有人叫 Small-to-Big）：

```
父文档（Parent Chunk，~1500 tokens，保留完整章节/前后文）
   ├── 子块 A（Child Chunk，~200 tokens）──→ 向量化写入 Vector DB
   ├── 子块 B（Child Chunk，~200 tokens）──→ 向量化写入 Vector DB
   └── 子块 C（Child Chunk，~200 tokens）──→ 向量化写入 Vector DB
```

检索时只搜 **Child Chunk**，拿到命中的 `parent_id` 后去 KV/文档库取回完整的 **Parent Chunk**，再做去重喂给大模型。

### Python 切分与映射示例

```python
import hashlib
from dataclasses import dataclass

@dataclass
class ChildChunk:
    chunk_id: str
    parent_id: str
    doc_id: str
    section_path: str
    text: str

def build_parent_child(doc_id: str, sections: list[tuple[str, str]], child_size: int = 250):
    parents: dict[str, str] = {}
    children: list[ChildChunk] = []

    for idx, (section_path, body) in enumerate(sections):
        parent_id = f"{doc_id}:p{idx}"
        # 父块保留章节路径，增强大模型阅读时的语境
        parents[parent_id] = f"[{section_path}]\n{body}"

        sentences = [s.strip() for s in body.split("。") if s.strip()]
        buf = ""
        for sent in sentences:
            candidate = f"{buf}{sent}。"
            if len(candidate) > child_size and buf:
                cid = hashlib.md5(f"{parent_id}:{buf}".encode()).hexdigest()[:12]
                children.append(ChildChunk(cid, parent_id, doc_id, section_path, f"{section_path}: {buf}"))
                buf = f"{sent}。"
            else:
                buf = candidate
        if buf:
            cid = hashlib.md5(f"{parent_id}:{buf}".encode()).hexdigest()[:12]
            children.append(ChildChunk(cid, parent_id, doc_id, section_path, f"{section_path}: {buf}"))

    return parents, children
```

注意代码里的小技巧：**子块文本前面拼接了 `section_path`**。比如原文是「默认超时时间为 30 秒」，孤立看不知道是谁的超时；拼上 `配置说明 > 数据库连接池` 后，子块的向量召回率会明显提升。

## 去重与上下文窗口保护

当同一个 Parent 下有 3 个 Child 同时命中 Top-10 时，如果直接全部映射回 Parent，就会把同一大段话重复塞进 Prompt 三次。因此在展开 Parent 后，Java 聚合层必须按 `parent_id` 合并并保留最高得分：

```java
public List<ParentDoc> expandAndDeduplicate(List<ChildHit> hits, int maxParents) {
    Map<String, Double> bestScoreByParent = new LinkedHashMap<>();
    for (ChildHit hit : hits) {
        bestScoreByParent.merge(hit.parentId(), hit.score(), Math::max);
    }
    return bestScoreByParent.entrySet().stream()
            .sorted(Map.Entry.<String, Double>comparingByValue().reversed())
            .limit(maxParents)
            .map(e -> parentStore.get(e.getKey()))
            .filter(Objects::nonNull)
            .toList();
}
```

## 取舍

Parent-Child 会让存储多出一份父文档 KV（通常放 PostgreSQL 或 Redis/S3 即可，成本很低），换来的是检索精度和回答完整度同时提升。对技术文档、规章制度、API 手册这类结构化文本，基本属于必选项。
