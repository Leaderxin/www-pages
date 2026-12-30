'use strict';
/* 静态页站点 · 前端逻辑（无依赖） */
const state = { items: [], kind: 'all', query: '', sort: 'created_desc', selected: null, pendingDelete: null };

const ICONS = {
  html: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></svg>',
  image: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 16l-5-5-9 9"/></svg>',
  data: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/></svg>',
  text: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/></svg>',
  doc: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
  file: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
  open: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/></svg>',
  trash: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6 7l1 13h10l1-13"/></svg>',
};

const $ = (id) => document.getElementById(id);

// ── 仓库信息（改仓库名/分支时只改这里）────────────────────────
const REPO = { owner: 'Leaderxin', name: 'www-pages', branch: 'main' };
const GH = {
  base: `https://github.com/${REPO.owner}/${REPO.name}`,
  delete: (p) => `https://github.com/${REPO.owner}/${REPO.name}/delete/${REPO.branch}/${p}`,
  edit: (p) => `https://github.com/${REPO.owner}/${REPO.name}/edit/${REPO.branch}/${p}`,
  blob: (p) => `https://github.com/${REPO.owner}/${REPO.name}/blob/${REPO.branch}/${p}`,
};
const ITEMS_URL = 'items.json';   // 由 scripts/build_items.py 在构建时生成
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ── 数据 ─────────────────────────────────────────────── */
async function load(showSpinner = true) {
  if (showSpinner) {
    $('state-loading').hidden = false;
    $('state-empty').hidden = true;
    $('state-nomatch').hidden = true;
  }
  try {
    const res = await fetch(ITEMS_URL, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    state.items = data.items || [];
    $('kpi-count').textContent = String(data.count ?? state.items.length);
    $('kpi-size').textContent = data.total_size_human || '—';
    $('kpi-newest').textContent = data.newest || '—';
  } catch (err) {
    state.items = [];
    toast('读取目录失败：' + err.message, 'error');
  } finally {
    $('state-loading').hidden = true;
  }
  render();
}

function visibleItems() {
  const q = state.query.trim().toLowerCase();
  let out = state.items.filter((it) => {
    if (state.kind !== 'all' && it.kind !== state.kind) return false;
    if (!q) return true;
    return (it.title + ' ' + it.name + ' ' + it.description).toLowerCase().includes(q);
  });
  const by = {
    created_desc: (a, b) => b.created_ts - a.created_ts || a.name.localeCompare(b.name),
    created_asc: (a, b) => a.created_ts - b.created_ts || a.name.localeCompare(b.name),
    name_asc: (a, b) => a.title.localeCompare(b.title, 'zh-Hans-CN'),
    size_desc: (a, b) => b.size - a.size,
  }[state.sort];
  return out.sort(by);
}

/* ── 渲染 ─────────────────────────────────────────────── */
function render() {
  renderFilters();
  const list = visibleItems();
  const tbody = $('rows');
  tbody.innerHTML = list.map(rowHtml).join('');

  const nothingAtAll = state.items.length === 0;
  const noMatch = !nothingAtAll && list.length === 0;
  $('state-empty').hidden = !nothingAtAll;
  $('state-nomatch').hidden = !noMatch;
  $('items').hidden = nothingAtAll || noMatch;

  $('page-title').textContent = state.kind === 'all' ? '全部静态页'
    : (list[0]?.kind_label || '筛选结果');
  $('page-sub').textContent = nothingAtAll ? '目录里还没有文件'
    : `显示 ${list.length} / ${state.items.length} 个文件` + (state.query ? ` · 关键词「${state.query}」` : '');

  tbody.querySelectorAll('tr').forEach((tr) => {
    if (state.selected === tr.dataset.name) tr.setAttribute('aria-selected', 'true');
  });
  renderDetail();
}

// 静态版：每个页面的顶部返回条已直接写进 HTML，这里不再追加参数
function navUrl(u) { return u; }

function rowHtml(it) {
  const icon = ICONS[it.kind] || ICONS.file;
  return `<tr data-name="${esc(it.name)}" tabindex="0" role="row" aria-selected="false">
    <td class="col-name">
      <div class="name-cell">
        <span class="kind-icon kind-${esc(it.kind)}" aria-hidden="true">${icon}</span>
        <div>
          <div class="name-title" title="${esc(it.title)}">${esc(it.title)}</div>
          <div class="name-file">${esc(it.name)}</div>
        </div>
      </div>
    </td>
    <td class="col-desc"><div class="desc" title="${esc(it.description)}">${esc(it.description)}${it.has_meta ? ' <span class="badge">手写</span>' : ''}</div></td>
    <td class="col-kind meta"><span class="badge">${esc(it.kind_label)}</span></td>
    <td class="col-created meta"><span class="num">${esc(it.created)}</span></td>
    <td class="col-size meta"><span class="num">${esc(it.size_human)}</span></td>
    <td class="col-act">
      <div class="row-actions">
        <a class="icon-btn" href="${esc(navUrl(it.url))}" target="_blank" rel="noopener"
           aria-label="打开 ${esc(it.name)}" title="打开">${ICONS.open}</a>
        <button class="icon-btn danger" type="button" data-act="delete" data-name="${esc(it.name)}"
                aria-label="删除 ${esc(it.name)}" title="删除">${ICONS.trash}</button>
      </div>
    </td>
  </tr>`;
}

function renderFilters() {
  const counts = { all: state.items.length };
  state.items.forEach((it) => { counts[it.kind] = (counts[it.kind] || 0) + 1; });
  const labels = { all: '全部', html: 'HTML 页面', image: '图片', data: '数据文件', text: '文本', doc: '文档', file: '其他' };
  const order = ['all', 'html', 'image', 'data', 'text', 'doc', 'file'];
  $('filter-list').innerHTML = order.filter((k) => counts[k]).map((k) => `
    <li><button class="filter" type="button" data-kind="${k}" aria-current="${state.kind === k}">
      <span>${labels[k] || k}</span><span class="count">${counts[k]}</span>
    </button></li>`).join('');
}

function renderDetail() {
  const it = state.items.find((x) => x.name === state.selected);
  $('detail-empty').hidden = !!it;
  $('detail-body').hidden = !it;
  if (!it) return;
  $('d-icon').className = 'kind-icon kind-' + it.kind;
  $('d-icon').innerHTML = ICONS[it.kind] || ICONS.file;
  $('d-title').textContent = it.title;
  $('d-name').textContent = it.name;
  $('d-created').textContent = it.created;
  $('d-modified').textContent = it.modified;
  $('d-size').textContent = it.size_human;
  $('d-kind').textContent = it.kind_label;
  $('d-desc').value = it.description;
  $('d-open').href = navUrl(it.url);
  $('d-desc-hint').textContent = it.has_meta
    ? '当前显示的是 meta.json 里的手写简述。'
    : '当前是自动提取的简述。';
}

/* ── 操作 ─────────────────────────────────────────────── */
function select(name) {
  state.selected = name;
  document.querySelectorAll('#rows tr').forEach((tr) => {
    tr.setAttribute('aria-selected', tr.dataset.name === name ? 'true' : 'false');
  });
  renderDetail();
}

function askDelete(name) {
  const it = state.items.find((x) => x.name === name);
  if (!it) return;
  state.pendingDelete = name;
  $('dlg-title').textContent = `删除「${it.title}」？`;
  $('dlg-desc').innerHTML = `<strong>${esc(it.name)}</strong>　${esc(it.kind_label)} · ${esc(it.size_human)} · 创建于 ${esc(it.created)}`;
  $('overlay').hidden = false;
  $('dlg-cancel').focus();
}

function closeDialog() {
  $('overlay').hidden = true;
  state.pendingDelete = null;
}

// 静态托管没有后端可写：删除 = 打开 GitHub 的删除确认页，点 Commit 即生效
function confirmDelete() {
  const name = state.pendingDelete;
  if (!name) return;
  const url = GH.delete('pages/' + encodeURIComponent(name));
  closeDialog();
  window.open(url, '_blank', 'noopener');
  toast('已在新标签打开 GitHub：确认 Commit 后约 1 分钟本站生效（历史里可恢复）');
}

// 简述：复制一段可直接粘进 meta.json 的片段，并给出文件入口
async function copyMetaSnippet() {
  const it = state.items.find((x) => x.name === state.selected);
  if (!it) return;
  const text = $('d-desc').value.trim();
  const snippet = JSON.stringify({ [it.name]: { title: it.title, description: text } }, null, 1);
  try {
    await navigator.clipboard.writeText(snippet);
    toast('已复制 meta 片段：粘进 meta.json 对应条目并 Commit 即可');
  } catch (err) {
    window.prompt('复制下面这段，粘进 meta.json：', snippet);
  }
}

function toast(msg, kind) {
  const el = document.createElement('div');
  el.className = 'toast' + (kind === 'error' ? ' error' : '');
  el.textContent = msg;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), kind === 'error' ? 6000 : 3200);
}

/* ── 事件绑定 ─────────────────────────────────────────── */
$('rows').addEventListener('click', (e) => {
  const del = e.target.closest('[data-act="delete"]');
  if (del) { e.stopPropagation(); select(del.dataset.name); askDelete(del.dataset.name); return; }
  if (e.target.closest('a')) return;
  const tr = e.target.closest('tr');
  if (tr) select(tr.dataset.name);
});
$('rows').addEventListener('keydown', (e) => {
  const tr = e.target.closest('tr');
  if (!tr) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(tr.dataset.name); }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); askDelete(tr.dataset.name); }
});
$('filter-list').addEventListener('click', (e) => {
  const btn = e.target.closest('.filter');
  if (!btn) return;
  state.kind = btn.dataset.kind;
  render();
});
$('search').addEventListener('input', (e) => { state.query = e.target.value; render(); });
$('sort').addEventListener('change', (e) => { state.sort = e.target.value; render(); });
$('refresh').addEventListener('click', () => load());
$('clear-filter').addEventListener('click', () => { state.query = ''; state.kind = 'all'; $('search').value = ''; render(); });
$('d-save').addEventListener('click', copyMetaSnippet);
$('d-reset').addEventListener('click', () => { $('d-desc').value = ''; });
$('d-delete').addEventListener('click', () => state.selected && askDelete(state.selected));
$('dlg-cancel').addEventListener('click', closeDialog);
$('dlg-confirm').addEventListener('click', confirmDelete);
$('overlay').addEventListener('click', (e) => { if (e.target === $('overlay')) closeDialog(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!$('overlay').hidden) closeDialog();
    else if (document.activeElement === $('search') && state.query) { state.query = ''; $('search').value = ''; render(); }
  }
  if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
    e.preventDefault(); $('search').focus();
  }
});

load();
