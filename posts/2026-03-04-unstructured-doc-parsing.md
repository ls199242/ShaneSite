---
title: 非结构化文档解析的暗礁：PDF 表格、双栏排版与图片 OCR 实践
date: 2026-03-04
tags: [RAG, 工程架构]
summary: 为什么 RAG 效果差往往不是模型不行，而是文档解析在入库前就已经把结构弄碎了。
---

## 垃圾进，垃圾出

做 RAG 系统前半年，我踩过最深的一个坑就是把精力全花在调 Prompt 和换 Embedding 模型上，直到把召回出来的 Chunk 打印出来看，才发现问题根本不在检索阶段——**原始文档在解析那一刻就已经面目全非了**。

典型症状有三个：

1. **双栏 PDF 被横向打通**：左边第一行和右边第一行拼成一句话，语义完全错乱。
2. **表格丢失行列关系**：原本清晰的报价单或配置表，提取成纯文本后变成一串孤立的数字和表头。
3. **页眉页脚与水印污染**：每一页都混进 `内部资料 严禁外传 第 12 页`，切分后直接拉偏向量分布。

```
原始 PDF / DOCX / Wiki
   ↓
版面分析（Layout Detection：标题 / 正文 / 表格 / 图片 / 页眉页脚）
   ↓
分类路由解析
   ├── 文本块 → 保留标题层级路径（Breadcrumbs）
   ├── 表格块 → 转 Markdown / HTML 表格并保留表头
   └── 图片块 → OCR 或 VLM 生成语义描述
   ↓
标准化 Markdown + Metadata
```

## 版面还原与分类路由

与其用单一的 `pypdf` 暴力抽文本，不如把解析拆成**版面识别 + 按区块类型路由**。对于扫描件或复杂排版 PDF，我会先过一遍版面检测（如 Docling / MinerU / PP-Structure），再按区块分别处理：

```python
from dataclasses import dataclass
from typing import Literal

BlockType = Literal["heading", "paragraph", "table", "image", "header_footer"]

@dataclass
class ParsedBlock:
    block_type: BlockType
    content: str
    page: int
    section_path: str  # 例如: "3. 部署指南 > 3.2 JVM 参数"

def to_normalized_markdown(blocks: list[ParsedBlock]) -> list[ParsedBlock]:
    cleaned: list[ParsedBlock] = []
    for blk in blocks:
        # 1. 直接丢弃页眉、页脚、页码噪音
        if blk.block_type == "header_footer":
            continue
        # 2. 表格保留 Markdown 格式，避免行列塌陷
        if blk.block_type == "table":
            cleaned.append(blk)
            continue
        # 3. 过滤掉过短的无意义碎片
        if len(blk.content.strip()) < 8:
            continue
        cleaned.append(blk)
    return cleaned
```

## 表格和跨页断行的处理技巧

表格是企业文档里信息密度最高、也最容易翻车的部分。我的经验是：

- **别转纯文本，转 Markdown 或带表头的 JSON**：大模型对 Markdown 表格的理解远好于空格分隔的对齐文本。
- **跨页表格做表头继承**：如果第 4 页末尾的表格延续到第 5 页开头，第 5 页往往没有表头。切分前要在解析阶段把上一页的表头补回续表第一行。
- **超大表格按行切片并重复表头**：一个 200 行的参数表如果硬塞进一个 Chunk 会超长；按每 15 行拆一块，每块都带上 `| 参数名 | 默认值 | 说明 |` 表头，召回率会稳很多。

## Java 工程侧的幂等与异步流水线

在团队的 Java 后端里，文档解析通常不能阻塞上传接口。我们用「对象存储 + 消息队列 + Python 解析 Worker」做解耦，并在入库前通过文件内容 SHA-256 做幂等校验：

```java
public record DocumentIngestTask(String docId, String ossKey, String sha256, int parserVersion) {}

public class IngestDispatcher {
    private final DocumentMetaRepo metaRepo;
    private final TaskQueue queue;

    public void submitIfChanged(String docId, String ossKey, String sha256) {
        var existing = metaRepo.findByDocId(docId);
        // 内容与解析器版本均未变化时跳过重算，节省 OCR/VLM 成本
        if (existing.isPresent()
                && existing.get().sha256().equals(sha256)
                && existing.get().parserVersion() == CURRENT_PARSER_VERSION) {
            return;
        }
        queue.publish(new DocumentIngestTask(docId, ossKey, sha256, CURRENT_PARSER_VERSION));
    }
}
```

> 给每个解析器加上 `parserVersion` 是很实用的细节：一旦后面升级了表格提取逻辑，就能精准筛选出旧版本解析的文档做灰度重跑。

## 小结

解析层做得好不好，决定了 RAG 系统的下限。先把版面清洗干净、把表格和标题层级保住，再谈后面的向量化与重排，往往能事半功倍。
