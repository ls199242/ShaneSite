---
title: 多模态 RAG 落地：把架构图、流程图与表格一起装进知识库
date: 2026-04-06
tags: [RAG, 检索与重排]
summary: 技术文档里最值钱的信息往往画在图里。对比「图转文本描述」与「多模态直搜」两条路线的工程取舍。
---

## 文字之外的知识盲区

在研发团队的知识库里，纯文字往往只讲了「是什么」，真正把系统边界、调用时序和状态流转讲透的，是**架构图、泳道图和监控截图**。

如果文档解析阶段直接把 `<img>` 标签丢掉，用户问「订单退款要经过哪几个异步队列？」时，RAG 就会因为正文里只有一句「详见下图」而回答不出来。

## 两条技术路线的对比

目前做多模态 RAG 主要有两条路：

| 维度 | 路线 A：VLM 转文本描述入库 | 路线 B：多模态 Embedding / ColPali 直搜 |
|------|---------------------------|---------------------------------------|
| 检索链路 | 图片 → 文本摘要 → 复用现有混合检索 | 图片/页面切图直接编码进多模态向量空间 |
| 基础设施改动 | 极小，现有向量库和 BM25 零改动 | 需要支持多向量（MaxSim）或专门的图文模型 |
| 对文字细节敏感度 | 取决于 VLM 提取提示词，容易漏字 | 对视觉版面保留好，但英文/数字细粒度召回需实测 |
| 回答阶段 | 原图路径放 Metadata，必要时把原图传给多模态 LLM | 直接把命中的页面截图传给 VLM 生成答案 |

对大多数工程团队，我更推荐 **「路线 A 为主 + 原图回传」** 的务实组合：入库时用 VLM 把图片转成结构化语义描述参与检索；一旦命中，就把原图和文字描述一起送给支持视觉的大模型做最终作答。

## 写好图片描述的 Prompt 约束

让 VLM 描述图片最怕得到一句废话：「这是一张展示系统架构的流程图，包含多个方框和箭头」。这种描述没有任何检索价值。

必须强迫 VLM 按固定结构输出：

```python
IMAGE_CAPTION_PROMPT = """
请提取这张技术图片中的全部可检索信息，严格按以下格式输出（不要客套话）：
1. 图片类型：（架构图 / 时序图 / 截图 / 数据图表 / 其他）
2. 核心实体与文本：完整列出图中出现的所有服务名、接口名、字段名、状态码、报错信息。
3. 关系与流程：按方向用「A -> B (条件/协议)」描述节点之间的流转关系。
4. 一句话总结：这张图主要回答什么工程问题。
"""
```

把生成出来的文本作为独立 Child Chunk 入库，并在 Metadata 中记录 `image_url` 和 `caption_context`（图片前后各 150 字的原文）。

## 原图回传与降级策略

```python
from dataclasses import dataclass

@dataclass
class RetrievedContext:
    text: str
    image_path: str | None = None

def assemble_multimodal_messages(query: str, contexts: list[RetrievedContext]) -> list[dict]:
    content_parts: list[dict] = [{"type": "text", "text": f"用户问题：{query}\n\n参考资料："}]
    attached_images = 0

    for idx, ctx in enumerate(contexts, 1):
        content_parts.append({"type": "text", "text": f"\n[{idx}] {ctx.text}"})
        # 控制传入原图数量，避免 Token 和延迟失控
        if ctx.image_path and attached_images < 2:
            content_parts.append({"type": "image_url", "image_url": {"url": ctx.image_path}})
            attached_images += 1

    return [{"role": "user", "content": content_parts}]
```

## 成本与过滤细节

不是文档里每张图都值得调一次 VLM：

- **过滤装饰图和 Icon**：宽高小于 `120x120` 或长宽比极端（如分割线）的图片直接跳过。
- **图片内容哈希去重**：同一张公司 Logo 或标准图例在 500 篇文档里出现 500 次，按图片二进制 MD5 缓存结果，只调一次模型。
- **保留 Mermaid / PlantUML 源码**：如果原始文档是 Markdown 里的 Mermaid 代码块，**千万别先渲染成图再 OCR**——Mermaid 源码本身就是最精准的结构化文本。
