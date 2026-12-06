#!/usr/bin/env python3
"""Asaka 静态验收（不依赖 Node/浏览器）。

为什么需要它：本会话的 bash guest QGA 通道失步，node --test 跑不了。
这个脚本只做“结构/真相源”检查，不替代单元测试，但能抓住：
  · staging key 与剧本章节是否一一对应；
  · staging 是否都有 location/player/shots；
  · 音游是否真的去掉了可调速度、保留自适应/FEVER/长按三层。

用法：
  python3 tools/verify_static.py
"""

import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(os.environ.get("ASAKA_ROOT", "/storage/Users/currentUser/dsh/Asaka"))


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def story_chapters():
    src = read("src/story/asaka.prologue.js")
    return sorted(set(re.findall(r"'((?:asaka)\.[a-z_]+)':\s*\{", src)))


def staging_keys():
    src = read("src/story/staging.js")
    # 只取 STAGING 对象里的顶层 key（4 空格缩进）。
    return sorted(set(re.findall(r"^  '((?:asaka)\.[a-z_]+)':\s*\{", src, re.M)))


def staging_has_field(key):
    src = read("src/story/staging.js")
    # 粗略取该 key 到下一个顶层 key 之间的片段。
    m = re.search(r"^  '" + re.escape(key) + r"':\s*\{(.*?)(?=^  '|\Z)", src, re.M | re.S)
    if not m:
        return False, ["missing block"]
    block = m.group(1)
    issues = []
    if "player:" not in block:
        issues.append("no player")
    if "location:" not in block and "space:" not in block:
        issues.append("no location/space")
    if "shots:" not in block:
        issues.append("no shots")
    return not issues, issues


def rhythm_facts():
    src = read("src/story/rhythm.js")
    chart = read("src/story/rhythm-chart.js")
    return {
        "no_note_speed_setting": "noteSpeed" not in src,
        "fixed_approach": "const APPROACH" in src,
        "adaptive": "skillTier" in src and "_updateAdaptive" in src,
        "fever": "fever" in src and "FEVER" in src,
        "hold_perspective": "_laneAt" in src and "bodyTail" in src,
        "six_lanes": "LANE_COUNT = 6" in chart,
        "three_tiers": "tier" in chart and "tier 0" in chart,
        "mascot_talk": "bubble" in src and "_nextTalk" in src,
    }


def main():
    chapters = story_chapters()
    staged = staging_keys()
    out = {
        "chapters": len(chapters),
        "staging": len(staged),
        "missing_staging": sorted(set(chapters) - set(staged)),
        "extra_staging": sorted(set(staged) - set(chapters)),
        "staging_blocks": {},
        "rhythm": rhythm_facts(),
    }
    for k in staged:
        ok, issues = staging_has_field(k)
        out["staging_blocks"][k] = {"ok": ok, "issues": issues}
    bad = (
        out["missing_staging"]
        or out["extra_staging"]
        or any(not v["ok"] for v in out["staging_blocks"].values())
        or not all(out["rhythm"].values())
    )
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
