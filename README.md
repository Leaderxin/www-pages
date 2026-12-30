# 静态页站点（GitHub Pages 版）

一个纯静态的「静态页清单」：列出 `pages/` 下每个 HTML 页面的标题、简述、提交时间与大小，点进去直接看。
托管在 GitHub Pages，**没有任何后端**——所以「删除」和「改简述」都不是在页面上直接落盘，而是跳去 GitHub 提交。

线上地址：https://leaderxin.github.io/www-pages/

## 目录结构

```
index.html            管理界面（列表 + 详情面板）
style.css / app.js    界面样式与逻辑（无依赖、无框架）
items.json            清单数据，由 Actions 自动生成，请勿手改
meta.json             简述的手写覆盖项（可选）
pages/                真正的静态页都放这里
scripts/build_items.py  扫描 pages/ + meta.json → 生成 items.json
.github/workflows/build-items.yml  推送后自动重算 items.json
```

## 加一个页面

1. 把文件提交到 `pages/`（`git add` 或网页上传都行）。
2. 推送后 Actions 自动重跑 `items.json`，1 分钟左右列表里就出现。
3. 简述默认自动提取（HTML `<title>` / `<meta name="description">`）；想手写就改 `meta.json`：

```json
{
  "course-01-geometric-mean.html": {
    "title": "复习 01 · 几何平均：平均增长率为什么要开方",
    "description": "高中数学「平均增长率」复习：乘法的世界要用几何平均。"
  }
}
```

## 删一个页面（权限就是仓库写权限）

页面上点垃圾桶 → 确认后跳到 GitHub 的删除确认页：

```
https://github.com/<owner>/<repo>/delete/<branch>/pages/<file>
```

在那里点 **Commit changes** 才真正删除，本站约 1 分钟后同步。
Git 历史里随时可以恢复（`git revert` 或在 GitHub 上还原该文件）。仓库只给你一个人写权限，就等于只有你能删。

## 改简述

页面上写好文字 → 点「复制 meta 片段」→ 粘进 `meta.json` 对应条目 → Commit。
（详情面板里的「编辑 meta.json」按钮就是那个文件的编辑页。）

## 本地预览

```bash
python3 scripts/build_items.py          # 重算 items.json
python3 -m http.server 8080             # 然后打开 http://127.0.0.1:8080/
```

## 与容器内那版（8130）的关系

容器里那版（`/opt/data/www-site/server.py`）有 Basic 认证 + 真正的删除/写入接口，适合内网自用；
这一版是**只读 + 跳 GitHub 提交**的纯静态镜像，适合挂公网、手机随手翻。两份内容可以互相同步。
