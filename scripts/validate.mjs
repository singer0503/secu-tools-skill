#!/usr/bin/env node
/**
 * Zero-dependency validator for secu-tools-skill:
 * - Verifies valid YAML frontmatter in root SKILL.md and skills/secu-tools-audit/SKILL.md + exact parity
 * - Verifies valid JSON across every .json file in the repository (and server.json description <= 100 chars)
 * - Verifies consistent MCP endpoint (https://secu.tools/mcp) and all 5 canonical tool names
 * - Verifies SKILL.md has zero raw "curl " commands and zero broken "url:" MCP tool argument examples
 * - Verifies zero unresolved placeholders across tracked text files
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

const EXPECTED_ENDPOINT = 'https://secu.tools/mcp';
const EXPECTED_SKILL_NAME = 'secu-tools-audit';
const REQUIRED_TOOLS = [
  'check_security_headers',
  'check_first_14kb',
  'check_mail_auth',
  'check_ai_visibility',
  'check_vibe_security',
];

const PLACEHOLDER_PATTERNS = [
  /\bTODO\b/,
  /\bFIXME\b/,
  /\bTBD\b/,
  /\bREPLACE_ME\b/,
  /\bYOUR_API_KEY\b/,
  /<placeholder>/i,
  /example\.invalid/i,
  /your-server-url/i,
];

const IGNORE_DIRS = new Set(['.git', 'node_modules', '.agents', '.claude']);
const IGNORE_FILES = new Set(['skills-lock.json']);

const errors = [];
const checks = [];

function pass(msg) {
  checks.push(`PASS  ${msg}`);
}

function fail(msg) {
  errors.push(`FAIL  ${msg}`);
}

function walkFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (entry.isFile() && !IGNORE_FILES.has(entry.name)) {
      out.push(full);
    }
  }
  return out.sort();
}

function parseYamlFrontmatter(content, label) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(content);
  if (!match) {
    fail(`${label}: missing or malformed YAML frontmatter block`);
    return null;
  }
  const fields = {};
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) {
      fail(`${label}: invalid YAML frontmatter line: "${rawLine}"`);
      return null;
    }
    const key = line.slice(0, colonIdx).trim();
    const value = line.slice(colonIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!key || !value) {
      fail(`${label}: empty frontmatter key or value on line "${rawLine}"`);
      return null;
    }
    fields[key] = value;
  }
  return fields;
}

// 1. Verify required files exist
const requiredFiles = [
  'SKILL.md',
  'skills/secu-tools-audit/SKILL.md',
  '.claude-plugin/plugin.json',
  '.claude-plugin/marketplace.json',
  'configs/claude-code.sh',
  'configs/cursor-mcp.json',
  'configs/codex-config.toml',
  'configs/generic-mcp.json',
  'server.json',
  'README.md',
  'LICENSE',
];

for (const rel of requiredFiles) {
  const abs = join(ROOT, rel);
  if (!existsSync(abs)) {
    fail(`Missing required file: ${rel}`);
  }
}
if (errors.length === 0) {
  pass(`All ${requiredFiles.length} required repository files exist`);
}

// 2. Validate YAML frontmatter & exact mirror parity for SKILL.md
const rootSkillPath = join(ROOT, 'SKILL.md');
const mirrorSkillPath = join(ROOT, 'skills/secu-tools-audit/SKILL.md');
const rootSkill = readFileSync(rootSkillPath, 'utf8');
const mirrorSkill = readFileSync(mirrorSkillPath, 'utf8');

for (const [label, text] of [
  ['SKILL.md', rootSkill],
  ['skills/secu-tools-audit/SKILL.md', mirrorSkill],
]) {
  const fm = parseYamlFrontmatter(text, label);
  if (fm) {
    if (fm.name !== EXPECTED_SKILL_NAME) {
      fail(`${label}: frontmatter name must be "${EXPECTED_SKILL_NAME}", got "${fm.name}"`);
    } else if (!fm.description || fm.description.length < 20) {
      fail(`${label}: frontmatter description is missing or too short`);
    } else {
      pass(`${label}: valid YAML frontmatter (name=${fm.name})`);
    }
  }
}

if (rootSkill !== mirrorSkill) {
  fail('SKILL.md and skills/secu-tools-audit/SKILL.md are out of sync');
} else {
  pass('SKILL.md and skills/secu-tools-audit/SKILL.md are byte-for-byte identical');
}

// 3. Validate all .json files & check MCP endpoint references
const allFiles = walkFiles(ROOT);
const jsonFiles = allFiles.filter((f) => f.endsWith('.json'));

if (jsonFiles.length === 0) {
  fail('No .json files found');
}

for (const abs of jsonFiles) {
  const rel = relative(ROOT, abs);
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(abs, 'utf8'));
  } catch (err) {
    fail(`${rel}: invalid JSON (${err.message})`);
    continue;
  }

  if (rel === '.claude-plugin/plugin.json') {
    const url = parsed?.mcpServers?.['secu-tools']?.url;
    const skills = parsed?.skills;
    if (url !== EXPECTED_ENDPOINT) {
      fail(`${rel}: expected mcpServers["secu-tools"].url === "${EXPECTED_ENDPOINT}", got "${url}"`);
    } else if (!Array.isArray(skills) || !skills.includes('./skills/secu-tools-audit')) {
      fail(`${rel}: skills array must include "./skills/secu-tools-audit"`);
    } else {
      pass(`${rel}: valid Claude plugin manifest`);
    }
  } else if (rel === '.claude-plugin/marketplace.json') {
    const plugin = parsed?.plugins?.[0];
    const url = plugin?.mcpServers?.['secu-tools']?.url;
    if (!parsed?.name || !plugin?.name || url !== EXPECTED_ENDPOINT) {
      fail(`${rel}: invalid Claude marketplace manifest or MCP endpoint`);
    } else {
      pass(`${rel}: valid Claude marketplace manifest`);
    }
  } else if (rel === 'configs/cursor-mcp.json' || rel === 'configs/generic-mcp.json') {
    const url = parsed?.mcpServers?.['secu-tools']?.url;
    if (url !== EXPECTED_ENDPOINT) {
      fail(`${rel}: expected mcpServers["secu-tools"].url === "${EXPECTED_ENDPOINT}", got "${url}"`);
    } else {
      pass(`${rel}: valid MCP client JSON`);
    }
  } else if (rel === 'server.json') {
    const remote = parsed?.remotes?.[0];
    const desc = parsed?.description;
    if (remote?.type !== 'streamable-http' || remote?.url !== EXPECTED_ENDPOINT) {
      fail(`${rel}: expected streamable-http remote "${EXPECTED_ENDPOINT}"`);
    } else if (typeof desc !== 'string' || desc.trim().length === 0) {
      fail(`${rel}: missing description`);
    } else if (desc.length > 100) {
      fail(`${rel}: description length ${desc.length} exceeds 100 chars`);
    } else {
      pass(`${rel}: valid Official MCP Registry server.json (description=${desc.length}<=100 chars)`);
    }
  } else {
    pass(`${rel}: valid JSON`);
  }
}

// 4. Validate Codex TOML & Claude shell script
const codexToml = readFileSync(join(ROOT, 'configs/codex-config.toml'), 'utf8');
if (!/\[mcp_servers\.secu_tools\]/.test(codexToml) || !codexToml.includes(`url = "${EXPECTED_ENDPOINT}"`)) {
  fail('configs/codex-config.toml: missing [mcp_servers.secu_tools] or expected endpoint URL');
} else {
  pass('configs/codex-config.toml: valid Codex MCP table');
}

const claudeShPath = join(ROOT, 'configs/claude-code.sh');
const claudeSh = readFileSync(claudeShPath, 'utf8');
const claudeMode = statSync(claudeShPath).mode;
if (!claudeSh.includes(`claude mcp add --transport http secu-tools ${EXPECTED_ENDPOINT}`)) {
  fail('configs/claude-code.sh: missing expected claude mcp add command');
} else if ((claudeMode & 0o111) === 0) {
  fail('configs/claude-code.sh: script is not marked executable (+x)');
} else {
  pass('configs/claude-code.sh: valid executable setup script');
}

// 5. Verify all 5 canonical tool names appear consistently across SKILL.md, mirror, and README.md
for (const rel of ['SKILL.md', 'skills/secu-tools-audit/SKILL.md', 'README.md']) {
  const content = readFileSync(join(ROOT, rel), 'utf8');
  const missing = REQUIRED_TOOLS.filter((tool) => !content.includes(tool));
  if (missing.length > 0) {
    fail(`${rel}: missing tool names: ${missing.join(', ')}`);
  } else {
    pass(`${rel}: all ${REQUIRED_TOOLS.length} tool names present`);
  }
}

// 5b. Guard SKILL.md & mirror against Snyk Fail regressions (raw curl commands) and broken "url:" MCP tool argument examples
for (const [label, text] of [
  ['SKILL.md', rootSkill],
  ['skills/secu-tools-audit/SKILL.md', mirrorSkill],
]) {
  if (/\bcurl\s+/i.test(text)) {
    fail(`${label}: contains raw "curl " command (triggers Snyk security scan failures)`);
  } else {
    pass(`${label}: zero raw "curl " commands`);
  }

  if (/(?:^|[\s`{,])["']?url["']?\s*:/im.test(text)) {
    fail(`${label}: contains broken "url:" MCP tool argument example (must use "domain")`);
  } else {
    pass(`${label}: zero broken "url:" MCP tool argument examples`);
  }
}

// 6. Check for broken/unresolved placeholders across all repo files (excluding this validator itself)
let placeholderHits = 0;
for (const abs of allFiles) {
  const rel = relative(ROOT, abs);
  if (rel === 'scripts/validate.mjs') continue;
  const content = readFileSync(abs, 'utf8');
  for (const pattern of PLACEHOLDER_PATTERNS) {
    const match = pattern.exec(content);
    if (match) {
      fail(`${rel}: found unresolved placeholder "${match[0]}"`);
      placeholderHits += 1;
    }
  }
}
if (placeholderHits === 0) {
  pass(`Zero broken placeholders across ${allFiles.length - 1} checked files`);
}

for (const line of checks) console.log(line);
if (errors.length > 0) {
  for (const line of errors) console.error(line);
  process.exit(1);
}

console.log(`\nOK: ${checks.length} checks passed, 0 failures.`);
