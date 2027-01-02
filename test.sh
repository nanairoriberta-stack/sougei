#!/usr/bin/env bash
# 全テスト。ブラウザのテスト(pw/)は「bash test.sh ui」
set -uo pipefail
cd "$(dirname "$0")"
FAIL=""
# 失敗したテストを最後にまとめて出し、終わりの値も1にする（2026-11-30：以前は失敗しても気づけなかった）
run() { echo "== $1"; local out code; out=$(node "$1" 2>&1); code=$?; printf '%s\n' "$out" | grep -v "Warning\|Reparsing\|To eliminate\|trace-warnings" | tail -${2:-2}
  if [ $code -ne 0 ] || printf '%s\n' "$out" | grep -q "✘"; then FAIL="$FAIL $1"; echo "-- $1 の失敗のようす --"; printf '%s\n' "$out" | grep -v "propList_\|coreBundle\|node:internal\|^    at Proxy\|^    at async" | grep -v "^\s*$" | tail -15; fi; }
run test-kv.js; run test-cal.js; run test-excel.js; run test-agent.js; run test-shift.js; run test-import.js; run test-faq.js; run gas/test-gas.js; run gas/test-blog.js; run gas/test-ai.js; run mcp/test-mcp.js; run mcp/test-entry.mjs; run errorcheck/test.js
if [ "${1:-}" = ui ]; then cd pw; for f in gas_ui.js agent_ui.js restore_ui.js master_add_ui.js entry_ui.js shfix_ui.js fast_ui.js parking_ui.js blog_ui.js copy_ui.js; do run "$f" 4; done; cd ..; run errorcheck/ui.js; fi
if [ -n "$FAIL" ]; then echo "!! 失敗したテスト:$FAIL"; exit 1; fi
echo "すべてのテストが通りました"
