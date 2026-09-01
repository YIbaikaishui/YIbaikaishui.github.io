/* ============================================================
 * YIbaikaishui.blog - 静态 Markdown 博客
 * 纯前端渲染：marked + DOMPurify + highlight.js
 * 文章存放于 posts/*.md，清单由 scripts/build_index.py 生成
 * ============================================================ */

"use strict";

const POSTS_INDEX = "posts/posts.json";
const POSTS_DIR = "posts/";

/* ---------- 主题 ---------- */
function initTheme() {
  const saved = localStorage.getItem("theme");
  const theme = saved || (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  document.documentElement.setAttribute("data-theme", theme);
}
function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme");
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("theme", next);
}

/* ---------- Markdown 配置 ---------- */
function configureMarked() {
  // 自定义链接渲染：外链新窗口
  const renderer = new marked.Renderer();
  renderer.link = function ({ href, title, tokens }) {
    const text = this.parser.parseInline(tokens);
    const isExternal = /^https?:\/\//.test(href);
    const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
    return `<a href="${href}"${attrs}${title ? ` title="${title}"` : ""}>${text}</a>`;
  };
  marked.setOptions({
    renderer,
    gfm: true,
    breaks: false,
    pedantic: false,
  });
}

/* ---------- 工具函数 ---------- */
function encodePath(name) {
  return name.split("/").map(encodeURIComponent).join("/");
}
function stripFrontmatter(md) {
  return md.replace(/^---\s*\n[\s\S]*?\n---\s*\n?/, "");
}
function escapeHtml(s) {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}
function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d)) return dateStr;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}年${m}月${day}日`;
}
function excerptOf(md, len = 120) {
  // 去除 frontmatter、标题、代码块、图片、链接语法后取纯文本摘要
  const body = md
    .replace(/^---[\s\S]*?---\s*/, "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*`~|-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return body.length > len ? body.slice(0, len) + "…" : body;
}

/* ---------- 状态 ---------- */
let posts = [];       // 全部文章元数据
let filtered = [];    // 筛选后
let activeTag = "";   // 当前激活标签
let searchQuery = ""; // 当前搜索词

/* ---------- 数据加载 ---------- */
async function loadPosts() {
  try {
    const res = await fetch(POSTS_INDEX, { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    posts = await res.json();
  } catch (e) {
    posts = [];
  }
  // 按日期倒序
  posts.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

/* ---------- 路由 ---------- */
function parseHash() {
  const h = location.hash.replace(/^#\/?/, "");
  const parts = h.split("/").filter(Boolean);
  if (parts.length === 0) return { page: "home" };
  if (parts[0] === "post") return { page: "post", name: decodeURIComponent(parts.slice(1).join("/")) };
  if (parts[0] === "archive") return { page: "archive" };
  if (parts[0] === "about") return { page: "about" };
  return { page: "home" };
}

async function router() {
  const route = parseHash();
  const app = document.getElementById("app");
  // 高亮导航
  document.querySelectorAll(".nav-link").forEach((el) => {
    el.classList.toggle("active", el.dataset.route === route.page);
  });
  app.scrollIntoView({ block: "start" });
  try {
    if (route.page === "home") await renderHome(app);
    else if (route.page === "post") await renderPost(app, route.name);
    else if (route.page === "archive") await renderArchive(app);
    else if (route.page === "about") await renderAbout(app);
  } catch (e) {
    app.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">😵</div>
        <h2>页面加载失败</h2>
        <p>${escapeHtml(e.message)}</p>
      </div>`;
  }
}

/* ---------- 首页 ---------- */
async function renderHome(app) {
  app.innerHTML = `
    <section class="hero fade-in">
      <span class="hero-badge">✨ 欢迎来到我的小站</span>
      <h1>你好，我是 <span class="gradient-text">YIbaikaishui</span></h1>
      <p>记录 AI Agent、全栈开发与技术的思考与实践。<br>用 Markdown 书写，随时更新。</p>
      <div class="search-wrap">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
        <input type="text" class="search-input" id="searchInput" placeholder="搜索文章标题或内容…" autocomplete="off">
      </div>
      <div class="tag-filter" id="tagFilter"></div>
    </section>
    <section class="posts-list" id="postsList"></section>`;

  const searchInput = document.getElementById("searchInput");
  const tagFilter = document.getElementById("tagFilter");
  const postsList = document.getElementById("postsList");

  searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    renderPosts(postsList);
  });

  // 生成标签筛选
  const tagCounts = new Map();
  posts.forEach((p) => (p.tags || []).forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1)));
  const tags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]);
  tagFilter.innerHTML = `
    <button class="tag-chip ${activeTag ? "" : "active"}" data-tag="">全部</button>
    ${tags.map(([t, c]) => `<button class="tag-chip ${activeTag === t ? "active" : ""}" data-tag="${escapeHtml(t)}">${escapeHtml(t)} ${c}</button>`).join("")}`;
  tagFilter.querySelectorAll(".tag-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      activeTag = chip.dataset.tag;
      document.querySelectorAll(".tag-chip").forEach((c) => c.classList.toggle("active", c === chip));
      renderPosts(postsList);
    });
  });

  renderPosts(postsList);
}

function renderPosts(container) {
  filtered = posts.filter((p) => {
    const matchTag = !activeTag || (p.tags || []).includes(activeTag);
    const haystack = `${p.title} ${p.excerpt || ""} ${(p.tags || []).join(" ")}`.toLowerCase();
    const matchSearch = !searchQuery || haystack.includes(searchQuery);
    return matchTag && matchSearch;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🗒️</div>
        <h2>没有找到文章</h2>
        <p>换个关键词或标签试试吧</p>
      </div>`;
    return;
  }

  container.innerHTML = filtered
    .map(
      (p, i) => `
    <a class="post-card fade-in" href="#/post/${encodePath(p.name)}" style="animation-delay:${Math.min(i * 0.04, 0.4)}s">
      <div class="post-meta">
        <span class="post-date">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
          ${formatDate(p.date)}
        </span>
        ${p.readingTime ? `<span>· 阅读 ${p.readingTime} 分钟</span>` : ""}
      </div>
      <h2>${escapeHtml(p.title)}</h2>
      ${p.excerpt ? `<p class="post-excerpt">${escapeHtml(p.excerpt)}</p>` : ""}
      ${(p.tags || []).length ? `<div class="post-tags">${p.tags.map((t) => `<span class="post-tag">${escapeHtml(t)}</span>`).join("")}</div>` : ""}
    </a>`
    )
    .join("");
}

/* ---------- 文章页 ---------- */
async function renderPost(app, name) {
  app.innerHTML = `<div class="loading"><div class="spinner"></div><p>正在渲染文章…</p></div>`;

  let md;
  try {
    const res = await fetch(POSTS_DIR + encodePath(name), { cache: "no-cache" });
    if (!res.ok) throw new Error(`文章不存在（${res.status}）`);
    md = await res.text();
  } catch (e) {
    app.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📭</div>
        <h2>文章不存在</h2>
        <p>${escapeHtml(e.message)}</p>
        <p><a href="#/">← 返回首页</a></p>
      </div>`;
    return;
  }

  const meta = posts.find((p) => p.name === name) || {};
  const html = marked.parse(stripFrontmatter(md));
  const clean = DOMPurify.sanitize(html, {
    ADD_ATTR: ["target", "rel"],
  });

  app.innerHTML = `
    <article class="post-page fade-in">
      <a class="back-link" href="#/">← 返回列表</a>
      <header class="post-page-header">
        <h1 class="post-title">${escapeHtml(meta.title || name.replace(/\.md$/, ""))}</h1>
        <div class="post-header-meta">
          <span>📅 ${formatDate(meta.date)}</span>
          ${meta.readingTime ? `<span>⏱ ${meta.readingTime} 分钟</span>` : ""}
          ${(meta.tags || []).length ? `<span>🏷 ${meta.tags.map((t) => escapeHtml(t)).join(" / ")}</span>` : ""}
        </div>
      </header>
      <div class="post-content" id="postContent">${clean}</div>
      <footer class="post-footer">
        <span>💬 有什么想法欢迎在 GitHub 交流</span>
        <button class="share-btn" id="copyLink">🔗 复制链接</button>
      </footer>
    </article>`;

  // 代码高亮
  document.querySelectorAll("#postContent pre code").forEach((block) => {
    hljs.highlightElement(block);
  });

  // 复制链接
  document.getElementById("copyLink")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      const btn = document.getElementById("copyLink");
      btn.textContent = "✅ 已复制";
      setTimeout(() => (btn.textContent = "🔗 复制链接"), 1500);
    } catch (e) {
      /* ignore */
    }
  });

  document.title = `${meta.title || name} · YIbaikaishui 的博客`;
  window.scrollTo({ top: 0 });
}

/* ---------- 归档页 ---------- */
async function renderArchive(app) {
  const byYear = {};
  posts.forEach((p) => {
    const y = (p.date || "").slice(0, 4) || "未归档";
    (byYear[y] = byYear[y] || []).push(p);
  });
  const years = Object.keys(byYear).sort((a, b) => b.localeCompare(a));

  app.innerHTML = `
    <div class="archive-page fade-in">
      <h1>📚 全部文章 <span style="color:var(--text-muted);font-size:16px;font-weight:400">（${posts.length} 篇）</span></h1>
      ${years
        .map(
          (y) => `
        <div class="archive-year">${y}</div>
        ${byYear[y]
          .map(
            (p) => `
          <div class="archive-item">
            <time>${(p.date || "").slice(5)}</time>
            <a href="#/post/${encodePath(p.name)}">${escapeHtml(p.title)}</a>
          </div>`
          )
          .join("")}`
        )
        .join("")}
    </div>`;
}

/* ---------- 关于页 ---------- */
async function renderAbout(app) {
  app.innerHTML = `
    <div class="about-page fade-in">
      <div class="about-card">
        <div class="about-avatar">🧑‍💻</div>
        <h1>YIbaikaishui</h1>
        <div class="role">全栈开发者 · AI Agent 探索者</div>
        <p>你好！我是 YIbaikaishui，一名热爱技术的开发者。</p>
        <p>这个博客使用纯 HTML + Markdown 构建，文章以 <code>posts/*.md</code> 的形式存放，由 <b>marked.js</b> 在浏览器端渲染，代码高亮使用 <b>highlight.js</b>。轻量、快速、无构建步骤。</p>
        <p>主要关注方向：</p>
        <ul>
          <li>🤖 AI Agent 与多智能体架构</li>
          <li>🖥️ 全栈开发（Vue / NestJS / Tauri）</li>
          <li>🛡️ 网络安全与工具开发</li>
          <li>📊 数据平台与自动化</li>
        </ul>
        <div class="about-links">
          <a href="https://github.com/YIbaikaishui" target="_blank" rel="noopener">GitHub ↗</a>
          <a href="#/">回到首页</a>
        </div>
      </div>
    </div>`;
}

/* ---------- 初始化 ---------- */
document.addEventListener("DOMContentLoaded", async () => {
  initTheme();
  configureMarked();
  document.getElementById("year").textContent = new Date().getFullYear();
  document.getElementById("themeToggle").addEventListener("click", toggleTheme);

  // 显示加载动画
  await loadPosts();

  window.addEventListener("hashchange", router);
  if (!location.hash) location.hash = "#/";
  else router();
});
