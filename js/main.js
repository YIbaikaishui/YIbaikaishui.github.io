/* ============================================================
 * YIbaikaishui · 作品与工具导航 + 静态 Markdown 博客
 * 纯前端渲染，无框架、无构建：
 *   - 项目清单：data/projects.json（fetch，单一数据源）
 *   - 文章索引：posts/posts.json，正文 posts/*.md
 *   - Markdown：marked + DOMPurify + highlight.js（全部本地 vendor）
 * ============================================================ */

"use strict";

const PROJECTS_DATA = "data/projects.json";
const POSTS_INDEX = "posts/posts.json";
const POSTS_DIR = "posts/";

const SITE_NAME = "YIbaikaishui";
const HOME_TITLE = `${SITE_NAME} · 作品与工具导航`;
const SEARCH_DEBOUNCE = 200; // 搜索防抖（毫秒）
const COPY_FEEDBACK_MS = 1800; // 「已复制」提示停留时长
const CATEGORY_TONES = ["coral", "blue", "gold", "green", "plum"];

/* ---------- 主题 ---------- */
function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function applyTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", next);

  // highlight.js 主题跟随 data-theme，而不是 prefers-color-scheme
  const lightCss = document.getElementById("hljs-theme-light");
  const darkCss = document.getElementById("hljs-theme-dark");
  if (lightCss) lightCss.media = next === "light" ? "all" : "not all";
  if (darkCss) darkCss.media = next === "dark" ? "all" : "not all";

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", next === "dark" ? "#11140f" : "#f4efe6");

  const btn = document.getElementById("themeToggle");
  if (btn) {
    const label = next === "dark" ? "切换到亮色模式" : "切换到深色模式";
    btn.setAttribute("title", label);
    btn.setAttribute("aria-label", label);
    btn.setAttribute("aria-pressed", next === "dark" ? "true" : "false");
  }
}

function initTheme() {
  // 默认暖纸亮色；只有用户手动切过并保存了 dark 才用深色
  let saved = null;
  try {
    saved = localStorage.getItem("theme");
  } catch (e) {
    /* 隐私模式等场景下 localStorage 不可用，忽略 */
  }
  applyTheme(saved === "dark" ? "dark" : "light");
}

function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  applyTheme(next);
  try {
    localStorage.setItem("theme", next);
  } catch (e) {
    /* ignore */
  }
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
function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      default: return "&#39;";
    }
  });
}

function safeUrl(value) {
  const url = typeof value === "string" ? value.trim() : "";
  return /^https?:\/\//i.test(url) ? url : "";
}

function safeAssetPath(value) {
  // 站内静态资源：只接受 assets/ 下的相对路径，拒绝协议、绝对路径与 ..
  const path = typeof value === "string" ? value.trim() : "";
  if (!/^assets\/[A-Za-z0-9._/-]+$/.test(path)) return "";
  if (path.includes("..") || path.includes("//")) return "";
  return path;
}

function encodePath(name) {
  return String(name).split("/").map(encodeURIComponent).join("/");
}

function stripFrontmatter(md) {
  return md.replace(/^---\s*\n[\s\S]*?\n---\s*\n?/, "");
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(dateStr));
  if (m) return `${m[1]}年${m[2].padStart(2, "0")}月${m[3].padStart(2, "0")}日`;
  const d = new Date(dateStr);
  if (isNaN(d)) return String(dateStr);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}年${mo}月${day}日`;
}

/* ---------- 剪贴板（带降级） ---------- */
async function copyToClipboard(text) {
  const value = String(text == null ? "" : text);
  if (!value) return false;
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch (e) {
      /* 权限被拒时走降级方案 */
    }
  }
  // 降级：非安全上下文（如局域网 http）下用临时 textarea + execCommand
  const ta = document.createElement("textarea");
  ta.value = value;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "-9999px";
  ta.style.left = "-9999px";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, value.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch (e) {
    ok = false;
  }
  ta.remove();
  return ok;
}

/* ---------- 状态 ---------- */
let posts = [];          // 全部文章元数据（按日期倒序）
let projects = [];       // 全部开源项目
let categories = [];     // 分类顺序（来自 data/projects.json 的 categories，缺省按出现顺序）
let projectsError = "";  // 项目清单加载失败原因

let filters = { query: "", category: "" };
let searchTimer = null;
const copyTimers = new WeakMap();

/* ---------- 数据加载 ---------- */
async function loadPosts() {
  try {
    const res = await fetch(POSTS_INDEX, { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    posts = Array.isArray(data) ? data.filter((p) => p && p.name) : [];
  } catch (e) {
    posts = [];
  }
  posts.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
}

async function loadProjects() {
  try {
    const res = await fetch(PROJECTS_DATA, { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const list = Array.isArray(data) ? data : data && Array.isArray(data.projects) ? data.projects : null;
    if (!list) throw new Error("数据格式不正确");
    projects = list.filter((p) => p && p.id && p.name && p.category);

    // 分类顺序：优先用 JSON 里声明的 categories，其次按项目出现顺序补齐
    const declared = !Array.isArray(data) && Array.isArray(data.categories) ? data.categories : [];
    const seen = [];
    declared.forEach((c) => {
      if (projects.some((p) => p.category === c) && !seen.includes(c)) seen.push(c);
    });
    projects.forEach((p) => {
      if (!seen.includes(p.category)) seen.push(p.category);
    });
    categories = seen;
    projectsError = "";
  } catch (e) {
    projects = [];
    categories = [];
    projectsError = e && e.message ? e.message : "加载失败";
  }
}

function toneOf(category) {
  const i = categories.indexOf(category);
  return CATEGORY_TONES[(i < 0 ? 0 : i) % CATEGORY_TONES.length];
}

/* ---------- 路由 ---------- */
function parseHash() {
  const h = location.hash.replace(/^#\/?/, "");
  const parts = h.split("/").filter(Boolean);
  if (parts.length === 0) return { page: "home" };
  if (parts[0] === "post") {
    const raw = parts.slice(1).join("/");
    let name = raw;
    try {
      name = decodeURIComponent(raw);
    } catch (e) {
      /* 非法百分号编码：保留原文，走「文章不存在」提示 */
    }
    return { page: "post", name };
  }
  if (parts[0] === "archive") return { page: "archive" };
  if (parts[0] === "about") return { page: "about" };
  return { page: "home" };
}

async function router() {
  const route = parseHash();
  const app = document.getElementById("app");
  if (!app) return;

  // 高亮导航
  document.querySelectorAll(".nav-link").forEach((el) => {
    const active = el.dataset.route === route.page;
    el.classList.toggle("active", active);
    if (active) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });

  try {
    if (route.page === "home") await renderHome(app);
    else if (route.page === "post") await renderPost(app, route.name);
    else if (route.page === "archive") await renderArchive(app);
    else if (route.page === "about") await renderAbout(app);
  } catch (e) {
    app.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">😵</div>
        <h3>页面加载失败</h3>
        <p>${escapeHtml(e && e.message ? e.message : String(e))}</p>
        <p><a href="#/">← 返回首页</a></p>
      </div>`;
  }
  try {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  } catch (e) {
    window.scrollTo(0, 0);
  }
}

/* ---------- 首页：项目卡片 ---------- */
// 卡片左上角：优先渲染 SVG Logo，缺省或加载失败时回退为双字母方块
function projectLogo(p) {
  const mark = String(p.mark || p.name.slice(0, 2)).toUpperCase();
  const logo = safeAssetPath(p.logo);
  if (!logo) return `<div class="logo-wrap" aria-hidden="true">${escapeHtml(mark)}</div>`;
  return `<div class="logo-wrap has-logo" aria-hidden="true" data-mark="${escapeHtml(mark)}"><img class="logo-img" src="${escapeHtml(logo)}" alt="" width="48" height="48" decoding="async"><span class="logo-fallback">${escapeHtml(mark)}</span></div>`;
}

function aboutProjectLogo(p) {
  const mark = String(p.mark || p.name.slice(0, 2)).toUpperCase();
  const logo = safeAssetPath(p.logo);
  if (!logo) return `<span class="about-project-mark" aria-hidden="true">${escapeHtml(mark)}</span>`;
  return `<span class="about-project-mark about-project-mark--logo" aria-hidden="true" data-mark="${escapeHtml(mark)}"><img class="logo-img" src="${escapeHtml(logo)}" alt="" width="34" height="34" decoding="async"><span class="logo-fallback">${escapeHtml(mark)}</span></span>`;
}

// img 的 error 事件不冒泡，用捕获阶段统一兜底：加载失败就显示字母块
function handleLogoError(e) {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.classList.contains("logo-img")) return;
  const wrap = img.closest(".has-logo, .about-project-mark--logo");
  if (wrap) wrap.classList.add("is-broken");
}

function projectCard(p, index) {
  const tone = toneOf(p.category);
  const repo = safeUrl(p.repo);
  const demo = safeUrl(p.demo);
  const install = typeof p.install === "string" ? p.install.trim() : "";
  const notice = typeof p.notice === "string" ? p.notice.trim() : "";
  const why = typeof p.why === "string" ? p.why.trim() : "";
  const highlights = (Array.isArray(p.highlights) ? p.highlights : []).slice(0, 3);

  const metaParts = [p.stack, p.version, p.license].filter(Boolean).map(escapeHtml);
  const metaHtml = metaParts.join(' <span class="meta-sep" aria-hidden="true">·</span> ');

  const searchText = [
    p.name,
    p.category,
    p.stack,
    p.version,
    p.license,
    p.tagline,
    p.summary,
    p.why,
    p.bestFor,
    install,
    ...(Array.isArray(p.highlights) ? p.highlights : []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const demoBtn = demo
    ? `<a class="btn btn-ghost" href="${escapeHtml(demo)}" target="_blank" rel="noopener noreferrer" aria-label="在线试玩 ${escapeHtml(p.name)}">在线试玩 <span class="arr" aria-hidden="true">↗</span></a>`
    : "";

  const copyBtn = install
    ? `<button class="btn btn-ghost btn-copy" type="button" data-copy="${escapeHtml(install)}" aria-label="复制 ${escapeHtml(p.name)} 的安装命令">
          <svg class="copy-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          <svg class="check-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg>
          <span class="copy-label" aria-live="polite">复制安装命令</span>
        </button>`
    : "";

  const installRow = install
    ? `<div class="install-cmd" title="${escapeHtml(install)}"><span class="prompt" aria-hidden="true">$</span><code>${escapeHtml(install)}</code></div>`
    : "";

  const noticeRow = notice
    ? `<p class="card-notice"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 10v4"/><path d="M12 17.2v.1"/></svg><span>${escapeHtml(notice)}</span></p>`
    : "";

  const whyRow = why
    ? `<p class="card-why"><span class="why-label">为什么需要</span><span>${escapeHtml(why)}</span></p>`
    : "";

  const hit = repo
    ? `<a class="card-hit" href="${escapeHtml(repo)}" target="_blank" rel="noopener noreferrer" aria-label="在 GitHub 打开 ${escapeHtml(p.name)}"></a>`
    : "";

  const primary = repo
    ? `<a class="btn btn-primary" href="${escapeHtml(repo)}" target="_blank" rel="noopener noreferrer" aria-label="在 GitHub 查看 ${escapeHtml(p.name)}">GitHub <span class="arr" aria-hidden="true">↗</span></a>`
    : "";

  return `
    <article class="project-card tone-${tone}" data-id="${escapeHtml(p.id)}" data-category="${escapeHtml(p.category)}" data-search="${escapeHtml(searchText)}" style="--delay:${Math.min(index, 5) * 45}ms">
      ${hit}
      <div class="card-top">
        ${projectLogo(p)}
        <div class="card-meta">
          <h3 class="card-name">${escapeHtml(p.name)}</h3>
          <p class="card-sub"><span class="cat-tag">${escapeHtml(p.category)}</span><span class="meta-sep" aria-hidden="true">·</span><span class="card-stack">${metaHtml}</span></p>
        </div>
      </div>
      <p class="tagline">${escapeHtml(p.tagline || "")}</p>
      <p class="summary">${escapeHtml(p.summary || "")}</p>
      ${whyRow}
      ${noticeRow}
      <div class="fit-line"><span class="fit-label">适合</span><strong>${escapeHtml(p.bestFor || "")}</strong></div>
      <div class="chips" aria-label="亮点">${highlights.map((h) => `<span>${escapeHtml(h)}</span>`).join("")}</div>
      <div class="card-bottom">
        <div class="card-actions">${primary}${demoBtn}${copyBtn}</div>
        ${installRow}
      </div>
    </article>`;
}

function renderCategoryChips(container) {
  const all = `<button class="chip" type="button" data-category="" aria-pressed="${filters.category === "" ? "true" : "false"}">全部<span class="chip-n">${projects.length}</span></button>`;
  const rest = categories
    .map((c) => {
      const n = projects.filter((p) => p.category === c).length;
      const pressed = filters.category === c ? "true" : "false";
      return `<button class="chip" type="button" data-category="${escapeHtml(c)}" aria-pressed="${pressed}">${escapeHtml(c)}<span class="chip-n">${n}</span></button>`;
    })
    .join("");
  container.innerHTML = all + rest;
}

function applyFilters() {
  const grid = document.getElementById("projectGrid");
  if (!grid) return;
  let visible = 0;
  grid.querySelectorAll(".project-card").forEach((card) => {
    const matchCategory = !filters.category || card.dataset.category === filters.category;
    const matchQuery = !filters.query || (card.dataset.search || "").includes(filters.query);
    const show = matchCategory && matchQuery;
    card.hidden = !show;
    if (show) visible++;
  });

  const countEl = document.getElementById("matchCount");
  if (countEl) countEl.textContent = `${visible} / ${projects.length} 个项目`;

  const emptyEl = document.getElementById("projectEmpty");
  if (emptyEl) emptyEl.hidden = visible !== 0;
}

function flashCopyFeedback(btn, ok) {
  const label = btn.querySelector(".copy-label");
  const prev = copyTimers.get(btn);
  if (prev) clearTimeout(prev);

  btn.classList.toggle("is-copied", ok);
  btn.classList.toggle("is-failed", !ok);
  if (label) label.textContent = ok ? "已复制" : "复制失败";

  copyTimers.set(
    btn,
    setTimeout(() => {
      btn.classList.remove("is-copied", "is-failed");
      if (label) label.textContent = "复制安装命令";
    }, COPY_FEEDBACK_MS)
  );
}

/* ---------- 首页：最新文章（沿用 Markdown 管线） ---------- */
function renderPostCards(container, list) {
  if (!container) return;
  if (!list.length) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">🗒️</div>
        <h3>还没有文章</h3>
        <p>新的笔记正在路上。</p>
      </div>`;
    return;
  }
  container.innerHTML = list
    .map(
      (p, i) => `
    <a class="post-card fade-in" href="#/post/${encodePath(p.name)}" style="animation-delay:${Math.min(i * 50, 300)}ms">
      <div class="post-meta">
        <span class="post-date">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
          ${escapeHtml(formatDate(p.date))}
        </span>
        ${p.readingTime ? `<span class="post-dot" aria-hidden="true">·</span><span>阅读 ${escapeHtml(p.readingTime)} 分钟</span>` : ""}
      </div>
      <h3>${escapeHtml(p.title || p.name)}</h3>
      ${p.excerpt ? `<p class="post-excerpt">${escapeHtml(p.excerpt)}</p>` : ""}
      <div class="post-footer-row">
        ${(p.tags || []).length ? `<div class="post-tags">${p.tags.map((t) => `<span class="post-tag">${escapeHtml(t)}</span>`).join("")}</div>` : ""}
        <span class="post-read">阅读全文 <span class="arr" aria-hidden="true">→</span></span>
      </div>
    </a>`
    )
    .join("");
}

/* ---------- 首页 ---------- */
async function renderHome(app) {
  // 上次加载失败则重试一次
  if (projectsError) await loadProjects();

  filters = { query: "", category: "" };
  if (searchTimer) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
  document.title = HOME_TITLE;

  const projectCount = projects.length;
  const postCount = posts.length;

  app.innerHTML = `
    <section class="hero fade-in" aria-labelledby="heroTitle">
      <p class="hero-kicker">YIBAIKAISHUI · 作品与工具导航</p>
      <h1 id="heroTitle">把复杂工程、安全评估与项目脚手架，<br class="hero-br">做成<span class="hero-em">开箱即用</span>的工具。</h1>
      <p class="hero-lead">这里收录我开源的工具：从多模态 AI 生成编排、资产侦察与代理池控制面，到 AI 友好的 CLI 脚手架与浏览器扩展，一页看清每个工具适合什么。</p>
      <div class="hero-stats" aria-label="站点数据">
        <div class="stat"><strong class="stat-num" id="statProjects">${projectCount}</strong><span class="stat-label">开源项目</span></div>
        <span class="stat-divider" aria-hidden="true"></span>
        <div class="stat"><strong class="stat-num" id="statPosts">${postCount}</strong><span class="stat-label">技术文章</span></div>
      </div>
      <form class="search-wrap" role="search" id="projectSearchForm" autocomplete="off">
        <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
        <input type="search" class="search-input" id="projectSearch" placeholder="搜索项目名、语言或关键词，例如 Go、代理池、Obsidian…" aria-label="搜索开源项目" aria-controls="projectGrid" autocomplete="off" spellcheck="false">
        <button type="button" class="search-clear" id="searchClear" aria-label="清空搜索" title="清空搜索" hidden>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </form>
    </section>

    <section class="products-section" aria-labelledby="projectsTitle">
      <div class="section-head">
        <div class="section-head-main">
          <p class="section-kicker">PROJECTS · 开源作品</p>
          <h2 class="section-title" id="projectsTitle">挑一个顺手的工具</h2>
        </div>
        <span class="section-count" id="matchCount" aria-live="polite">${projectCount} / ${projectCount} 个项目</span>
      </div>
      <div class="filter-bar">
        <div class="chip-row" id="categoryChips" role="group" aria-label="按分类筛选项目"></div>
      </div>
      <div class="project-grid" id="projectGrid"></div>
      <div class="empty-state" id="projectEmpty" hidden>
        <div class="empty-icon" aria-hidden="true">🔍</div>
        <h3>没有匹配的项目</h3>
        <p>换个关键词，或者清除筛选再看看。</p>
        <button class="btn btn-ghost" type="button" id="resetFilters">清除筛选</button>
      </div>
    </section>

    <section class="posts-section" aria-labelledby="postsTitle">
      <div class="section-head">
        <div class="section-head-main">
          <p class="section-kicker">BLOG · 技术笔记</p>
          <h2 class="section-title" id="postsTitle">最新文章</h2>
        </div>
        <div class="section-head-aside">
          <span class="section-count">${postCount} 篇</span>
          <a class="section-link" href="#/archive">查看归档 →</a>
        </div>
      </div>
      <div class="posts-list" id="postsList"></div>
    </section>`;

  const grid = document.getElementById("projectGrid");
  const chipsEl = document.getElementById("categoryChips");
  const countEl = document.getElementById("matchCount");
  const postsList = document.getElementById("postsList");

  if (projectsError && projects.length === 0) {
    // 数据加载失败：给出可操作的提示，而不是空白
    chipsEl.hidden = true;
    countEl.textContent = "加载失败";
    grid.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">📡</div>
        <h3>项目清单加载失败</h3>
        <p>请通过本地 HTTP 服务打开页面（例如 <code>python scripts/build_index.py --serve</code>），再重新加载。</p>
        <button class="btn btn-ghost" type="button" id="retryProjects">重新加载</button>
      </div>`;
    document.getElementById("retryProjects").addEventListener("click", async () => {
      await loadProjects();
      router();
    });
  } else {
    renderCategoryChips(chipsEl);
    grid.innerHTML = projects.map(projectCard).join("");

    // 分类 chips：切换筛选
    chipsEl.addEventListener("click", (e) => {
      const chip = e.target.closest(".chip");
      if (!chip) return;
      filters.category = chip.dataset.category || "";
      chipsEl.querySelectorAll(".chip").forEach((c) => {
        c.setAttribute("aria-pressed", c === chip ? "true" : "false");
      });
      applyFilters();
    });

    // 复制安装命令
    grid.addEventListener("click", async (e) => {
      const btn = e.target.closest(".btn-copy");
      if (!btn) return;
      const ok = await copyToClipboard(btn.dataset.copy || "");
      flashCopyFeedback(btn, ok);
    });

    applyFilters();

    // 搜索：200ms 防抖 + 清空按钮
    const form = document.getElementById("projectSearchForm");
    const searchInput = document.getElementById("projectSearch");
    const clearBtn = document.getElementById("searchClear");

    const runSearch = () => {
      filters.query = searchInput.value.trim().toLowerCase();
      applyFilters();
    };

    const clearSearch = (focusInput) => {
      if (searchTimer) {
        clearTimeout(searchTimer);
        searchTimer = null;
      }
      searchInput.value = "";
      clearBtn.hidden = true;
      filters.query = "";
      applyFilters();
      if (focusInput) searchInput.focus();
    };

    searchInput.addEventListener("input", () => {
      clearBtn.hidden = searchInput.value.length === 0;
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        searchTimer = null;
        runSearch();
      }, SEARCH_DEBOUNCE);
    });

    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && searchInput.value) {
        e.preventDefault();
        clearSearch(true);
      }
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (searchTimer) {
        clearTimeout(searchTimer);
        searchTimer = null;
      }
      runSearch();
    });

    clearBtn.addEventListener("click", () => clearSearch(true));

    document.getElementById("resetFilters").addEventListener("click", () => {
      filters.category = "";
      chipsEl.querySelectorAll(".chip").forEach((c) => {
        c.setAttribute("aria-pressed", c.dataset.category === "" ? "true" : "false");
      });
      clearSearch(true);
    });
  }

  renderPostCards(postsList, posts);
}

/* ---------- 文章页 ---------- */
async function renderPost(app, name) {
  app.innerHTML = `<div class="loading"><div class="spinner"></div><p>正在渲染文章…</p></div>`;

  let md;
  try {
    const res = await fetch(POSTS_DIR + encodePath(name), { cache: "no-cache" });
    if (!res.ok) throw new Error(`文章不存在（HTTP ${res.status}）`);
    md = await res.text();
  } catch (e) {
    document.title = `文章不存在 · ${SITE_NAME}`;
    app.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">📭</div>
        <h3>文章不存在</h3>
        <p>${escapeHtml(e && e.message ? e.message : String(e))}</p>
        <p><a href="#/">← 返回首页</a></p>
      </div>`;
    return;
  }

  const meta = posts.find((p) => p.name === name) || {};
  const title = meta.title || name.replace(/\.md$/, "");
  const html = marked.parse(stripFrontmatter(md));
  const clean = DOMPurify.sanitize(html, {
    ADD_ATTR: ["target", "rel"],
  });

  app.innerHTML = `
    <article class="post-page fade-in">
      <a class="back-link" href="#/">← 返回首页</a>
      <header class="post-page-header">
        <h1 class="post-title">${escapeHtml(title)}</h1>
        <div class="post-header-meta">
          ${meta.date ? `<span>📅 ${escapeHtml(formatDate(meta.date))}</span>` : ""}
          ${meta.readingTime ? `<span>⏱ ${escapeHtml(meta.readingTime)} 分钟</span>` : ""}
          ${(meta.tags || []).length ? `<span>🏷 ${meta.tags.map((t) => escapeHtml(t)).join(" / ")}</span>` : ""}
        </div>
      </header>
      <div class="post-content" id="postContent">${clean}</div>
      <footer class="post-footer">
        <span>💬 有什么想法欢迎在 GitHub 交流</span>
        <button class="share-btn" id="copyLink" type="button">🔗 复制链接</button>
      </footer>
    </article>`;

  // 代码高亮
  document.querySelectorAll("#postContent pre code").forEach((block) => {
    if (window.hljs && !block.dataset.highlighted) hljs.highlightElement(block);
  });

  // 复制链接
  const copyLinkBtn = document.getElementById("copyLink");
  copyLinkBtn.addEventListener("click", async () => {
    const ok = await copyToClipboard(location.href);
    copyLinkBtn.classList.toggle("is-copied", ok);
    copyLinkBtn.textContent = ok ? "✓ 已复制" : "复制失败";
    setTimeout(() => {
      copyLinkBtn.classList.remove("is-copied");
      copyLinkBtn.textContent = "🔗 复制链接";
    }, COPY_FEEDBACK_MS);
  });

  document.title = `${title} · ${SITE_NAME}`;
}

/* ---------- 归档页 ---------- */
async function renderArchive(app) {
  document.title = `归档 · ${SITE_NAME}`;
  const byYear = {};
  posts.forEach((p) => {
    const y = String(p.date || "").slice(0, 4) || "未归档";
    (byYear[y] = byYear[y] || []).push(p);
  });
  const years = Object.keys(byYear).sort((a, b) => b.localeCompare(a));

  app.innerHTML = `
    <div class="archive-page fade-in">
      <header class="page-head">
        <p class="section-kicker">ARCHIVE · 归档</p>
        <h1>全部文章 <span class="page-count">${posts.length} 篇</span></h1>
      </header>
      ${
        years.length
          ? years
              .map(
                (y) => `
        <div class="archive-year">${escapeHtml(y)}</div>
        ${byYear[y]
          .map(
            (p) => `
          <div class="archive-item">
            <time>${escapeHtml(String(p.date || "").slice(5))}</time>
            <a href="#/post/${encodePath(p.name)}">${escapeHtml(p.title || p.name)}</a>
          </div>`
          )
          .join("")}`
              )
              .join("")
          : `<div class="empty-state"><div class="empty-icon" aria-hidden="true">🗒️</div><h3>还没有文章</h3><p>新的笔记正在路上。</p></div>`
      }
    </div>`;
}

/* ---------- 关于页 ---------- */
async function renderAbout(app) {
  document.title = `关于 · ${SITE_NAME}`;
  if (projectsError) await loadProjects();

  const projectLinks = projects.length
    ? projects
        .map(
          (p) => `
        <a class="about-project tone-${toneOf(p.category)}" href="${escapeHtml(safeUrl(p.repo))}" target="_blank" rel="noopener noreferrer">
          ${aboutProjectLogo(p)}
          <span class="about-project-body">
            <strong>${escapeHtml(p.name)}</strong>
            <small>${escapeHtml(p.category)} · ${escapeHtml([p.stack, p.version].filter(Boolean).join(" · "))}</small>
          </span>
          <span class="about-project-arrow" aria-hidden="true">↗</span>
        </a>`
        )
        .join("")
    : `<p class="about-fallback">项目清单暂时没加载出来，可以直接到 <a href="https://github.com/YIbaikaishui" target="_blank" rel="noopener noreferrer">GitHub</a> 查看全部仓库。</p>`;

  app.innerHTML = `
    <div class="about-page fade-in">
      <header class="about-hero">
        <div class="about-avatar" aria-hidden="true">Y</div>
        <div class="about-hero-text">
          <p class="section-kicker">ABOUT · 关于</p>
          <h1>YIbaikaishui</h1>
          <p class="role">AI-Native Developer Tools · Security Engines · Full-Stack Kits</p>
        </div>
      </header>

      <div class="about-card">
        <p>专注于 <strong>AI 生成编排</strong>、<strong>Agent 系统工具</strong>、<strong>网络安全引擎</strong> 与 <strong>全栈开发脚手架</strong>。</p>
        <blockquote class="about-quote">好的工具应该有清晰的输入输出契约——人可以直接上手，AI Agent 也能拿到结构化结果直接决策下一步。</blockquote>

        <h2>技术栈</h2>
        <div class="stack-grid">
          <div class="stack-item"><span class="stack-lang">Go</span><p>安全引擎与代理池控制面：exposur、PoolX</p></div>
          <div class="stack-item"><span class="stack-lang">Python</span><p>公开信息尽调采集与 Agent Skill：basic-info-collector</p></div>
          <div class="stack-item"><span class="stack-lang">Rust</span><p>单文件高性能 CLI：fastgen-cli</p></div>
          <div class="stack-item"><span class="stack-lang">TypeScript</span><p>多模态生成编排 SDK、AI 视频编排 Harness、Spring Boot 脚手架、Chrome MV3 扩展与 Obsidian 插件</p></div>
        </div>

        <h2>代表开源项目 <span class="h2-count">${projects.length} 个</span></h2>
        <div class="about-projects">${projectLinks}</div>

        <h2>关于本站</h2>
        <p>纯静态、无框架、无构建：项目清单来自 <code>data/projects.json</code>，文章以 Markdown 存放在 <code>posts/</code>，由 marked + DOMPurify + highlight.js 在浏览器端渲染。</p>

        <div class="about-links">
          <a class="primary" href="https://github.com/YIbaikaishui" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
          <a href="#/">浏览全部项目 →</a>
          <a href="#/archive">文章归档</a>
        </div>
      </div>
    </div>`;
}

/* ---------- 初始化 ---------- */
document.addEventListener("DOMContentLoaded", async () => {
  initTheme();
  configureMarked();
  document.addEventListener("error", handleLogoError, true);

  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const themeToggle = document.getElementById("themeToggle");
  if (themeToggle) themeToggle.addEventListener("click", toggleTheme);

  await Promise.all([loadPosts(), loadProjects()]);

  window.addEventListener("hashchange", router);
  if (!location.hash) {
    try {
      history.replaceState(null, "", "#/");
    } catch (e) {
      location.hash = "#/";
    }
  }
  await router();
});
