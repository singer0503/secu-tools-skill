# secu-tools-skill

[![Security Headers](https://secu.tools/badge/headers/secu.tools.svg)](https://secu.tools/tools/security-headers-checker)
[![First 14 KiB](https://secu.tools/badge/first-14kb/secu.tools.svg)](https://secu.tools/tools/first-14kb)
[![AI Visibility](https://secu.tools/badge/ai-visibility/secu.tools.svg)](https://secu.tools/ai-visibility)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Add to Claude](https://img.shields.io/badge/Add_to-Claude-D97757?logo=claude&logoColor=white)](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=secu.tools&connectorUrl=https%3A%2F%2Fsecu.tools%2Fmcp)

Portable cross-agent **Skill** (`SKILL.md`) and zero-install **Remote MCP** config pack for running live defensive web audits against any authorized public domain via [`https://secu.tools/mcp`](https://secu.tools/mcp).

Works out of the box with **Claude Code**, **Cursor**, **Codex CLI**, **Windsurf**, **Cline**, and **Antigravity** — with built-in zero-dependency `curl` fallbacks to `https://secu.tools/api/*` when MCP is not attached yet.

## 10-Second Setup

### 1. Install the portable skill (all coding agents)

```sh
npx skills add singer0503/secu-tools-skill
```

### 2. Connect the remote Streamable-HTTP MCP server (`https://secu.tools/mcp`)

**Claude Code** (or run [`configs/claude-code.sh`](./configs/claude-code.sh)):

```sh
claude mcp add --transport http secu-tools https://secu.tools/mcp
```

**Cursor** — merge [`configs/cursor-mcp.json`](./configs/cursor-mcp.json) into `.cursor/mcp.json` (or `~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "secu-tools": {
      "url": "https://secu.tools/mcp"
    }
  }
}
```

**Codex CLI** — append [`configs/codex-config.toml`](./configs/codex-config.toml) to `~/.codex/config.toml`:

```toml
[mcp_servers.secu_tools]
url = "https://secu.tools/mcp"
```

**Windsurf / Cline / Antigravity / Generic MCP Clients** — use [`configs/generic-mcp.json`](./configs/generic-mcp.json):

```json
{
  "mcpServers": {
    "secu-tools": {
      "type": "http",
      "url": "https://secu.tools/mcp"
    }
  }
}
```

## Tools Included

| MCP Tool | Scope | Zero-Dep `curl` Fallback |
| --- | --- | --- |
| `check_security_headers` | HSTS, CSP, COOP/COEP/CORP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, redirect chain | `GET https://secu.tools/api/headers?url=https://<domain>` |
| `check_first_14kb` | Initial TCP slow-start (`IW10`, 14,336 B) window check for `<title>`, canonical, `<h1>`, first body copy, and `</head>` | `GET https://secu.tools/api/first-14kb?domain=<domain>` |
| `check_mail_auth` | SPF (RFC 7208 10-lookup guard), DKIM selector check, DMARC policy/alignment/`rua`, MX, DNSSEC, Microsoft 550 / Gmail readiness | `POST https://secu.tools/api/mail/dns-check` |
| `check_ai_visibility` | `robots.txt` + live edge status for `GPTBot`, `OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`, Cloudflare 403/1010 blocks, `llms.txt` | `GET https://secu.tools/api/ai-visibility/scan?url=https://<domain>` |
| `check_vibe_security` | Exposed frontend secrets/API keys, public `.js.map` source maps, third-party script supply-chain & CSP hygiene | `POST https://secu.tools/api/vibe/scan` |

## Example Prompts

- `Audit example.com before launch using secu-tools-audit and give me a prioritized fix list.`
- `Why are emails from example.com getting rejected by Outlook? Check SPF/DKIM/DMARC.`
- `Check whether Cloudflare is blocking PerplexityBot or OAI-SearchBot on example.com.`
- `Scan https://example.com for exposed client-side secrets and missing CSP headers.`

## Repository Layout

```text
.
├── SKILL.md                           # Root portable skill (YAML frontmatter + triage playbook)
├── skills/secu-tools-audit/SKILL.md   # Standard skills/<name>/SKILL.md discovery mirror
├── .claude-plugin/
│   ├── plugin.json                    # Claude Code plugin manifest
│   └── marketplace.json               # Claude Code marketplace manifest
├── configs/
│   ├── claude-code.sh                 # 1-command Claude Code MCP registration
│   ├── cursor-mcp.json                # Cursor MCP config
│   ├── codex-config.toml              # Codex CLI TOML config
│   └── generic-mcp.json               # Generic Streamable-HTTP MCP config
├── server.json                        # Official MCP Registry remote metadata manifest
├── scripts/validate.mjs               # Zero-dependency repo integrity validator
└── LICENSE                            # MIT
```

## Validate Locally

```sh
node scripts/validate.mjs
```

## Defensive Use Only

All tools perform strictly passive, read-only diagnostics against public DNS/HTTP endpoints. Only scan domains you own or have explicit authorization to audit.

## Links

- **Remote MCP Endpoint & Docs:** [secu.tools/mcp](https://secu.tools/mcp)
- **Scheduled Monitoring, DMARC RUA & Deploy Guards:** [secu.tools/pro](https://secu.tools/pro)
