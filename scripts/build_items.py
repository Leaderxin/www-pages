#!/usr/bin/env python3
"""扫描 pages/ 生成 items.json —— GitHub Pages 版静态清单。

纯静态托管没有 /api/items，所以列表数据在构建时生成、跟着仓库一起发布。

- 标题/简述：优先 meta.json 里手写的覆盖项，否则自动提取（HTML title / meta description / 图片尺寸 / CSV 列行数…）
- 时间：用 git 提交时间（首次提交 = 创建，最近提交 = 最后修改）；不是 git 仓库时退回文件 mtime
- 输出：仓库根目录 items.json
"""
from __future__ import annotations

import datetime as _dt
import json
import re
import struct
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = ROOT / "pages"

KINDS = {
    ".html": ("html", "HTML 页面"), ".htm": ("html", "HTML 页面"),
    ".png": ("image", "PNG 图片"), ".jpg": ("image", "JPEG 图片"), ".jpeg": ("image", "JPEG 图片"),
    ".webp": ("image", "WebP 图片"), ".gif": ("image", "GIF 图片"), ".svg": ("image", "SVG 图片"),
    ".csv": ("data", "CSV 数据"), ".json": ("data", "JSON 数据"),
    ".md": ("text", "Markdown 文档"), ".txt": ("text", "文本"), ".pdf": ("doc", "PDF 文档"),
}


def human_size(n: int) -> str:
    for unit in ("B", "KB", "MB", "GB"):
        if n < 1024 or unit == "GB":
            return f"{n:.0f} {unit}" if unit == "B" else f"{n:.1f} {unit}"
        n /= 1024.0
    return f"{n} B"


def git_ts(rel: str, kind: str) -> float | None:
    """rel 相对仓库根；kind: 'first' 首次提交 / 'last' 最近提交。"""
    if kind == "first":
        cmd = ["git", "log", "--diff-filter=A", "--format=%ct", "--reverse", "--", rel]
    else:
        cmd = ["git", "log", "-1", "--format=%ct", "--", rel]
    try:
        out = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=30).stdout.split()
    except (OSError, subprocess.SubprocessError):
        return None
    return float(out[0]) if out else None


def fmt_ts(ts: float) -> str:
    return _dt.datetime.fromtimestamp(ts, _dt.timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M")


def png_size(path: Path) -> tuple[int, int] | None:
    try:
        with path.open("rb") as fh:
            head = fh.read(24)
        if head[:8] == b"\x89PNG\r\n\x1a\n":
            w, h = struct.unpack(">II", head[16:24])
            return int(w), int(h)
    except OSError:
        pass
    return None


def html_meta(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    try:
        text = path.read_text(encoding="utf-8", errors="replace")[:20000]
    except OSError:
        return out
    m = re.search(r"<title[^>]*>(.*?)</title>", text, re.S | re.I)
    if m:
        out["title"] = re.sub(r"\s+", " ", m.group(1)).strip()
    m = re.search(r'<meta[^>]+name=["\']description["\'][^>]+content=["\'](.*?)["\']', text, re.S | re.I) \
        or re.search(r'<meta[^>]+content=["\'](.*?)["\'][^>]+name=["\']description["\']', text, re.S | re.I)
    if m:
        out["description"] = re.sub(r"\s+", " ", m.group(1)).strip()
    if "title" not in out:
        m = re.search(r"<h1[^>]*>(.*?)</h1>", text, re.S | re.I)
        if m:
            out["title"] = re.sub(r"<[^>]+>|\s+", " ", m.group(1)).strip()
    return out


def auto_description(path: Path, kind: str) -> tuple[str, str]:
    title = ""
    desc = ""
    suf = path.suffix.lower()
    if kind == "html":
        meta = html_meta(path)
        title = meta.get("title", "")
        desc = meta.get("description", "")
        if not desc:
            desc = "HTML 静态页" + (f"，标题「{title}」" if title else "")
    elif kind == "image":
        if suf == ".png":
            dim = png_size(path)
            desc = "PNG 图片" + (f" {dim[0]}×{dim[1]} px" if dim else "")
        else:
            desc = KINDS.get(suf, ("image", "图片"))[1]
    elif suf == ".csv":
        try:
            with path.open(encoding="utf-8", errors="replace") as fh:
                header = fh.readline().strip()
                rows = sum(1 for _ in fh)
            desc = f"CSV 数据：{len(header.split(',')) if header else 0} 列 · {rows} 行"
        except OSError:
            desc = "CSV 数据"
    elif suf == ".json":
        try:
            data = json.loads(path.read_text(encoding="utf-8", errors="replace"))
            desc = f"JSON 数组 · {len(data)} 个元素" if isinstance(data, list) \
                else (f"JSON 对象 · {len(data)} 个键" if isinstance(data, dict) else "JSON 数据")
        except (OSError, ValueError):
            desc = "JSON 数据"
    elif kind == "text":
        try:
            with path.open(encoding="utf-8", errors="replace") as fh:
                for line in fh:
                    line = line.strip().lstrip("#").strip()
                    if line:
                        desc = line[:90]
                        break
        except OSError:
            pass
        desc = desc or "文本文件"
    else:
        desc = KINDS.get(suf, ("file", "文件"))[1]
    return title, desc


def load_meta() -> dict:
    try:
        return json.loads((ROOT / "meta.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def main() -> int:
    if not PAGES.is_dir():
        print(f"!! 找不到 {PAGES}", file=sys.stderr)
        return 2
    meta = load_meta()
    items = []
    for entry in sorted(PAGES.iterdir(), key=lambda p: p.name.lower()):
        if not entry.is_file() or entry.name.startswith("."):
            continue
        suf = entry.suffix.lower()
        kind, kind_label = KINDS.get(suf, ("file", "文件"))
        title, desc = auto_description(entry, kind)
        override = meta.get(entry.name, {})
        if isinstance(override, dict):
            title = override.get("title") or title
            desc = override.get("description") or desc
        size = entry.stat().st_size
        rel = f"pages/{entry.name}"
        first = git_ts(rel, "first")
        last = git_ts(rel, "last")
        st = entry.stat()
        created_ts = first if first else st.st_mtime
        modified_ts = last if last else st.st_mtime
        items.append({
            "name": entry.name,
            "title": title or entry.stem,
            "description": desc,
            "kind": kind,
            "kind_label": kind_label,
            "size": size,
            "size_human": human_size(size),
            "created_ts": created_ts,
            "created": fmt_ts(created_ts),
            "modified_ts": modified_ts,
            "modified": fmt_ts(modified_ts),
            "url": "pages/" + _quote(entry.name),
            "has_meta": bool(isinstance(override, dict) and override.get("description")),
        })
    total = sum(i["size"] for i in items)
    newest = max((i["modified_ts"] for i in items), default=None)
    payload = {
        "count": len(items),
        "total_size": total,
        "total_size_human": human_size(total),
        "newest": fmt_ts(newest) if newest else None,
        "generated_at": _dt.datetime.now().astimezone().strftime("%Y-%m-%d %H:%M"),
        "items": items,
    }
    out = ROOT / "items.json"
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"items.json 已写入：{len(items)} 个文件，{payload['total_size_human']}")
    return 0


def _quote(name: str) -> str:
    from urllib.parse import quote
    return quote(name)


if __name__ == "__main__":
    raise SystemExit(main())
