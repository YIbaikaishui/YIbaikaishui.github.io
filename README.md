# YIbaikaishui · 作品与工具导航

一个纯静态的「个人作品 + AI 工具导航 + 博客」站点，托管在 GitHub Pages（`https://YIbaikaishui.github.io`）。
开源项目清单、文章均以数据文件驱动，浏览器端渲染，**无需任何构建步骤**。

## 🧭 站点结构

- 首页：一句话定位 + 实时计数（开源项目 / 文章）+ 搜索框；分类筛选 chips；3 → 2 → 1 列响应式项目卡片；「最新文章」区块
- 项目卡片：名称、分类、语言 / 版本 / 协议、`tagline`、`summary`、`适合 bestFor`、3 个亮点、`GitHub ↗` 主 CTA，有 demo 时额外展示 `在线试玩 ↗`，有安装命令时支持一键「复制安装命令」
- `#/archive`：按年份归档的文章列表
- `#/about`：技术栈（Go · Python · Rust · TypeScript）与代表开源项目入口
- `#/post/<slug>`：Markdown 文章页（代码高亮、外链新窗口、一键复制链接）
- 默认暖纸色 + 深绿亮色主题，右上角可切换深色模式；highlight.js 代码主题跟随 `data-theme` 切换

## 🗂️ 单一数据源：`data/projects.json`

所有项目卡片都来自 `data/projects.json`，首页与关于页共用这一份数据。新增 / 修改项目只改这个文件即可，无需改动 JS。

```json
{
  "categories": ["安全与侦察", "代理与运行", "创意演示", "CLI 脚手架", "浏览器与笔记"],
  "projects": [
    {
      "id": "basic-info-collector",
      "name": "basic-info-collector",
      "mark": "BC",
      "logo": "assets/logos/basic-info-collector.svg",
      "category": "安全与侦察",
      "stack": "Python",
      "version": "v1.4.0",
      "license": "MIT",
      "tagline": "一句话定位",
      "summary": "一两句简短说明",
      "bestFor": "适合谁用",
      "highlights": ["亮点 1", "亮点 2", "亮点 3"],
      "repo": "https://github.com/YIbaikaishui/basic-info-collector",
      "demo": null,
      "install": "npx skills add YIbaikaishui/basic-info-collector",
      "notice": null
    }
  ]
}
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` / `name` | ✅ | 唯一标识与展示名称 |
| `mark` | 可选 | 卡片左上角字母块（无 `logo` 或 Logo 加载失败时的回退），缺省取名称前两个字母 |
| `logo` | 可选 | 卡片左上角 SVG Logo 路径，如 `assets/logos/<id>.svg`（`viewBox="0 0 64 64"`，自带圆角方形底，建议 48px 容器展示） |
| `category` | ✅ | 分类名，需出现在顶层 `categories` 中（未声明时按出现顺序自动补齐） |
| `stack` | 可选 | 语言 / 技术栈，如 `Go + React` |
| `version` / `license` | 可选 | 版本号与开源协议，没有就写 `null`（不显示） |
| `tagline` / `summary` / `bestFor` | ✅ | 一句话定位、简短说明、适合人群 |
| `highlights` | ✅ | 展示 3 个亮点 chips |
| `why` | 可选 | 「为什么需要」说明，有值时在摘要下方展示一条引用提示 |
| `repo` | ✅ | GitHub 仓库地址（主 CTA 与整卡点击都指向这里） |
| `demo` | 可选 | 在线试玩地址，有值时额外展示「在线试玩 ↗」按钮 |
| `install` | 可选 | 安装命令，有值时展示命令条与「复制安装命令」按钮（带已复制反馈） |
| `notice` | 可选 | 风险 / 边界提示，如「仅限授权测试」 |

> 卡片上的文案尽量只写从 GitHub 描述 / README 已核验的事实，不编造数字。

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

这里是正文，支持标准 Markdown：**加粗**、`代码`、代码块、表格、引用、图片等。
```

3. 重新生成文章索引 `posts/posts.json`：

```bash
python scripts/build_index.py
```

4. 本地预览确认后，再自行 `git add / commit / push`，推送后约 1 分钟 GitHub Pages 自动更新。

## 🖥️ 本地预览

项目通过 `fetch` 读取 `data/projects.json` 与 `posts/*.md`，**必须通过 HTTP 访问**，直接双击 `index.html`（`file://`）会被浏览器拦截。

```bash
# 方式一：生成文章索引并启动预览（推荐）
python scripts/build_index.py --serve
# 打开 http://127.0.0.1:8000

# 方式二：任意静态服务器
python -m http.server 8000
# 打开 http://127.0.0.1:8000
```

## 🧱 技术栈

- 纯 HTML / CSS / JS，无框架、无构建、无后端
- [marked.js](https://marked.js.org/) 渲染 Markdown
- [DOMPurify](https://github.com/cure53/DOMPurify) 安全过滤
- [highlight.js](https://highlightjs.org/) 代码高亮
- 库文件已下载到 `vendor/`，不依赖外网 CDN

## 📂 目录结构

```
├── index.html              # 单页入口（hash 路由：首页 / 归档 / 关于 / 文章）
├── css/style.css           # 样式（暖纸 + 深绿亮色主题 / 深色主题）
├── js/main.js              # 路由、项目导航、Markdown 渲染逻辑
├── data/
│   └── projects.json       # ★ 项目清单（单一数据源，首页与关于页共用）
├── posts/                  # ★ 文章放这里（.md）
│   └── posts.json          # 文章索引（脚本自动生成，勿手改）
├── scripts/
│   └── build_index.py      # 扫描文章生成索引 + 本地预览
└── vendor/                 # 第三方库（本地托管）
```
