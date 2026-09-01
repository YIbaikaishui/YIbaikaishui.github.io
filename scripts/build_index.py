#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
build_index.py — 扫描 posts/*.md，解析 frontmatter，生成 posts/posts.json
用法：
    python scripts/build_index.py            # 生成索引
    python scripts/build_index.py --serve    # 生成索引后启动本地预览服务

frontmatter 格式（文件开头）：
---
title: 文章标题
date: 2026-09-01
tags: [AI, Agent]
description: 可选摘要（不写则自动截取正文）
---

如果没有 frontmatter，则用文件名作为标题、文件修改时间作为日期。
"""

import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POSTS_DIR = ROOT / "posts"
INDEX_FILE = POSTS_DIR / "posts.json"

FM_RE = re.compile(r"^---\s*\n(.*?)\n---\s*\n?", re.DOTALL)
WORD_PER_MIN = 300  # 中文阅读速度约 300 字/分钟


def parse_frontmatter(text: str):
    """解析 YAML frontmatter，返回 (meta_dict, body)。极简解析，够用即可。"""
    m = FM_RE.match(text)
    if not m:
        return {}, text
    meta = {}
    for line in m.group(1).splitlines():
        line = line.strip()
        if not line or line.startswith("#") or ":" not in line:
            continue
        key, _, value = line.partition(":")
        key = key.strip().lower()
        value = value.strip()
        if key in ("tags", "tag", "categories"):
            # 支持 [a, b] 或 "a, b" 或 "a"
            value = re.sub(r"[\[\]\"']", "", value)
            items = [v.strip() for v in value.split(",") if v.strip()]
            meta["tags"] = items
        elif key in ("date", "created", "create"):
            # 支持 2026-09-01、2026-09-01 12:00、2026年9月1日
            m2 = re.search(r"(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})", value)
            if m2:
                meta["date"] = f"{m2.group(1)}-{int(m2.group(2)):02d}-{int(m2.group(3)):02d}"
            else:
                meta["date"] = value
        elif key in ("title", "description", "summary", "excerpt"):
            meta[key if key != "summary" and key != "excerpt" else "description"] = value.strip('"\' ')
        elif key == "order":
            try:
                meta["order"] = int(value)
            except ValueError:
                pass
    return meta, text[m.end():]


def make_excerpt(body: str, length: int = 120) -> str:
    """从正文生成纯文本摘要。"""
    text = body
    text = re.sub(r"```[\s\S]*?```", " ", text)          # 代码块
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", text)    # 图片
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text) # 链接
    text = re.sub(r"<[^>]+>", " ", text)                 # HTML
    text = re.sub(r"[#>*`~\-|]", " ", text)              # 标记符号
    text = re.sub(r"\s+", " ", text).strip()
    return text[:length] + ("…" if len(text) > length else "")


def reading_minutes(body: str) -> int:
    chars = len(re.sub(r"\s", "", body))
    return max(1, round(chars / WORD_PER_MIN))


def slugify(name: str) -> str:
    """中文转拼音 slug 的兜底提示（不引入依赖，仅示意）"""
    return re.sub(r"[^\w\-.]+", "-", name).strip("-")


def main():
    if not POSTS_DIR.exists():
        print(f"[!] 目录不存在: {POSTS_DIR}")
        sys.exit(1)

    posts = []
    for f in sorted(POSTS_DIR.glob("*.md")):
        if f.name == "README.md" and f.stat().st_size < 100:
            continue
        if re.search(r"[\u4e00-\u9fff]", f.stem):
            print(f"[!] 建议改用英文文件名（GitHub Pages 对中文文件名兼容性差）: {f.name}")
            print(f"    例: '{f.stem}' -> '{slugify(f.stem)}'，中文标题写进 frontmatter 的 title 即可")
        text = f.read_text(encoding="utf-8")
        meta, body = parse_frontmatter(text)

        name = f.name
        title = meta.get("title") or f.stem
        date = meta.get("date") or f.stat().st_mtime and _mtime(f)
        tags = meta.get("tags", [])
        desc = meta.get("description") or make_excerpt(body)

        posts.append({
            "name": name,
            "title": title,
            "date": date,
            "tags": tags,
            "excerpt": desc,
            "readingTime": reading_minutes(body),
        })

    # 排序：声明了 order 的按 order 升序置顶，其余按日期倒序
    with_order = sorted([p for p in posts if p.get("order") is not None], key=lambda p: p["order"])
    without_order = sorted([p for p in posts if p.get("order") is None],
                           key=lambda p: p.get("date", ""), reverse=True)
    posts = with_order + without_order

    INDEX_FILE.write_text(json.dumps(posts, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[✓] 已生成 {INDEX_FILE}，共 {len(posts)} 篇文章")
    for p in posts:
        print(f"    - {p['date']}  {p['title']}")

    if "--serve" in sys.argv:
        serve()


def _mtime(f: Path) -> str:
    import datetime
    return datetime.datetime.fromtimestamp(f.stat().st_mtime).strftime("%Y-%m-%d")


def serve(port: int = 8000):
    import http.server
    import functools

    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    print(f"[✓] 本地预览: http://127.0.0.1:{port}")
    print("    按 Ctrl+C 停止")
    httpd.serve_forever()


if __name__ == "__main__":
    main()
