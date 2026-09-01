# 📝 YIbaikaishui.blog

一个纯静态的个人博客，托管在 GitHub Pages（`https://YIbaikaishui.github.io`）。
文章用 **Markdown** 编写，浏览器端渲染，**无需任何构建步骤**。

## ✍️ 如何写文章

1. 在 `posts/` 目录新建 `.md` 文件（**文件名建议用英文 slug**，如 `my-first-post.md`，中文标题写在 frontmatter 的 `title` 里 —— GitHub Pages 对中文文件名兼容性差）
2. 推荐在文件开头写 frontmatter（可选，不写也能用）：

```markdown
---
title: 文章标题
date: 2026-09-01
tags: [AI, Agent, 笔记]
description: 一句话摘要（不写则自动截取正文）
order: 1   # 可选：置顶排序，数字越小越靠前
---

这里是正文，支持标准 Markdown：**加粗**、`代码`、```代码块```、表格、引用、图片等。
```

3. 更新索引并推送：

```bash
# Windows
python scripts/build_index.py

# 或直接生成索引 + 本地预览
python scripts/build_index.py --serve
# 浏览器打开 http://127.0.0.1:8000

git add .
git commit -m "add: 新文章"
git push
```

推送后约 1 分钟，GitHub Pages 自动更新。

## 🖥️ 本地预览

```bash
python scripts/build_index.py --serve
# 打开 http://127.0.0.1:8000
```

## 🧱 技术栈

- 纯 HTML / CSS / JS，无框架、无构建
- [marked.js](https://marked.js.org/) 渲染 Markdown
- [DOMPurify](https://github.com/cure53/DOMPurify) 安全过滤
- [highlight.js](https://highlightjs.org/) 代码高亮
- 库文件已下载到 `vendor/`，不依赖外网 CDN

## 📂 目录结构

```
├── index.html          # 博客入口（单页，hash 路由）
├── css/style.css       # 样式（暗色/亮色双主题）
├── js/main.js          # 路由 + 渲染逻辑
├── posts/              # ★ 你的文章放这里（.md）
│   └── posts.json      # 文章索引（脚本自动生成，勿手改）
├── scripts/
│   └── build_index.py  # 扫描文章生成索引 + 本地预览
└── vendor/             # 第三方库（本地托管）
```

## 🎨 功能

- 首页文章卡片、搜索、标签筛选
- 暗色/亮色主题切换（记忆选择）
- 文章页：代码高亮、外链新窗口、一键复制链接
- 归档页按年份分组、关于页
- 响应式，手机也能看
