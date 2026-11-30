---
title: 玻璃拟态与极光背景的实现细节
date: 2026-11-02
tags: [CSS, 设计, 前端]
summary: backdrop-filter、模糊光斑与性能取舍。
---

## 灵感来源

最近重做个人站的时候，想尝试一种"暗黑极光"的氛围——深色背景配上流动的光斑，卡片用玻璃拟态处理。效果挺满意的，记录一下实现过程。

## 极光背景

背景由几个模糊的彩色光斑构成，用 CSS `filter: blur()` + `animation` 实现。

```css
.orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.35;
  animation: drift 20s ease-in-out infinite;
}

@keyframes drift {
  0%, 100% { transform: translate(0, 0) scale(1); }
  33%       { transform: translate(60px, -40px) scale(1.1); }
  66%       { transform: translate(-30px, 50px) scale(0.9); }
}
```

每个光斑用不同的颜色、大小和动画延迟，叠加出来就有了"极光"的感觉。

## 玻璃拟态

```css
.card {
  background: rgba(255, 255, 255, 0.045);
  backdrop-filter: blur(20px) saturate(150%);
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 20px;
}
```

关键是 `backdrop-filter`，它让卡片后面的内容产生模糊效果，配合半透明背景就有了"磨砂玻璃"感。

## 聚光效果

鼠标悬停时，卡片内部有一个跟随鼠标移动的光斑：

```javascript
const onMove = (e) => {
  const r = el.getBoundingClientRect()
  el.style.setProperty('--mx', e.clientX - r.left + 'px')
  el.style.setProperty('--my', e.clientY - r.top + 'px')
}
```

```css
.card::before {
  background: radial-gradient(
    360px circle at var(--mx, 50%) var(--my, 50%),
    rgba(124, 92, 255, 0.22),
    transparent 60%
  );
}
```

## 流光边框

悬停时边框也会有渐变流光，原理是用 `::after` 画一个渐变遮罩：

```css
.card::after {
  padding: 1px;
  background: radial-gradient(240px circle at var(--mx) var(--my), rgba(103, 232, 249, 0.9), transparent 70%);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}
```

这个技巧用 mask 把渐变限制在边框区域，形成"发光边框"效果。

## 性能考虑

`backdrop-filter` 是 GPU 密集型操作，层叠太多会掉帧。几个优化点：

1. 光斑数量控制在 4-5 个
2. 卡片数量多时，考虑关闭 backdrop-filter，改用纯色半透明背景
3. 尊重 `prefers-reduced-motion`，动画全部可以通过媒体查询关闭

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
  }
}
```

整体效果在现代设备上很流畅，老设备上会自动降级。
