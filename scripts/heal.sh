#!/usr/bin/env bash
# Runs the restricted healer on results/heal-queue.json. CI needs ANTHROPIC_API_KEY.
# On your own machine it falls back to your Claude Code login.
set -euo pipefail
if [ -n "${CI:-}" ]; then : "${ANTHROPIC_API_KEY:?Set ANTHROPIC_API_KEY}"; fi
bare="${ANTHROPIC_API_KEY:+--bare}" # bare mode only works with an API key
pw=mcp__playwright-test__
claude $bare -p "Repair the failing tests listed in results/heal-queue.json. Use project 'ui'." \
  --append-system-prompt-file .claude/agents/locator-healer.md \
  --mcp-config .mcp.json --strict-mcp-config \
  --permission-mode dontAsk \
  --tools "Read,Edit,Grep,Glob" \
  --allowedTools "Read,Grep,Glob,Edit(tests/pages/**),${pw}test_run,${pw}test_debug,${pw}test_list,${pw}browser_snapshot,${pw}browser_generate_locator,${pw}browser_console_messages" \
  --model "${HEAL_MODEL:-sonnet}" \
  --max-budget-usd "${HEAL_BUDGET_USD:-3}" < /dev/null | tee heal-notes.md