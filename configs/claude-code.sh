#!/usr/bin/env bash
set -euo pipefail

# Register the remote secu.tools Streamable-HTTP MCP server in Claude Code
claude mcp add --transport http secu-tools https://secu.tools/mcp

echo ""
echo "Registered secu.tools MCP server (https://secu.tools/mcp)."
echo "Optional: install the portable audit playbook across coding agents:"
echo "  npx skills add singer0503/secu-tools-skill"
