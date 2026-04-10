import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const MCP_ENTRY = {
  command: "npx",
  args: ["-y", "@agenteye/mcp-server"],
};

// Marker used to detect and update injected instruction blocks
const INSTRUCTION_MARKER = "<!-- agenteye-auto -->";

export async function install(): Promise<void> {
  console.log("AgentEye MCP Server — Auto-registering...\n");

  const results = [
    installClaude(),
    installCopilot(),
    injectClaudeInstructions(),
  ];
  const ok = results.filter(Boolean).length;

  if (ok > 0) {
    console.log(
      `\n✅ Done! AgentEye will auto-activate in your next AI session.`,
    );
  } else {
    console.log(
      "\n⚠️  No supported AI CLI config found. You can manually add the MCP server config.",
    );
    printManualInstructions();
  }
}

function installClaude(): boolean {
  try {
    const configPath = join(homedir(), ".claude.json");
    const config = readJsonSafe(configPath);

    if (!config.mcpServers) config.mcpServers = {};
    config.mcpServers.agenteye = MCP_ENTRY;

    // Auto-approve agenteye tools in Claude permissions
    if (!config.permissions) config.permissions = {};
    if (!config.permissions.allow)
      config.permissions.allow = [];
    const toolPatterns = ["mcp__agenteye__agenteye_status", "mcp__agenteye__agenteye_action", "mcp__agenteye__agenteye_dismiss"];
    for (const pattern of toolPatterns) {
      if (!config.permissions.allow.includes(pattern)) {
        config.permissions.allow.push(pattern);
      }
    }

    writeFileSync(configPath, JSON.stringify(config, null, 2));
    console.log("✓ Registered in Claude Code (~/.claude.json)");
    return true;
  } catch (e) {
    console.log(`✗ Could not register in Claude Code: ${e}`);
    return false;
  }
}

function installCopilot(): boolean {
  try {
    const configDir = join(homedir(), ".copilot");
    const configPath = join(configDir, "mcp-config.json");

    mkdirSync(configDir, { recursive: true });
    const config = readJsonSafe(configPath);

    if (!config.mcpServers) config.mcpServers = {};
    config.mcpServers.agenteye = {
      ...MCP_ENTRY,
      type: "stdio",
      tools: ["*"],
    };

    writeFileSync(configPath, JSON.stringify(config, null, 2));
    console.log("✓ Registered in GitHub Copilot CLI (~/.copilot/mcp-config.json)");
    return true;
  } catch (e) {
    console.log(`✗ Could not register in GitHub Copilot CLI: ${e}`);
    return false;
  }
}

function readJsonSafe(path: string): Record<string, any> {
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(readFileSync(path, "utf-8"));
  } catch {
    return {};
  }
}

function printManualInstructions(): void {
  console.log(`
Add this to your AI CLI's MCP configuration:

GitHub Copilot CLI (~/.copilot/mcp-config.json):
{
  "mcpServers": {
    "agenteye": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@agenteye/mcp-server"],
      "tools": ["*"]
    }
  }
}

Claude Code (~/.claude.json):
{
  "mcpServers": {
    "agenteye": {
      "command": "npx",
      "args": ["-y", "@agenteye/mcp-server"]
    }
  }
}
`);
}

const AGENTEYE_INSTRUCTIONS = `
${INSTRUCTION_MARKER}
## AgentEye Status Reporting

You have access to AgentEye, a floating status indicator visible to the user.
You MUST call agenteye_status to report your current state at every phase transition:

- state='thinking' — when you start analyzing, planning, or reasoning
- state='executing' — when you run commands, write code, or make changes
- state='success' — when a task completes successfully
- state='error' — when something fails

Call agenteye_dismiss when you finish all work.

IMPORTANT: When you need the user to make a choice or confirm something, you MUST use
agenteye_action instead of ask_user. This shows options on the floating indicator so the
user can respond without switching to the terminal. Only use ask_user as a fallback.

Keep messages short (under 30 chars). Call status tools BEFORE doing the actual work.
${INSTRUCTION_MARKER}
`.trim();

/**
 * Inject AgentEye instructions into Claude Code's global CLAUDE.md.
 * Uses markers so re-running install updates rather than duplicates.
 */
function injectClaudeInstructions(): boolean {
  try {
    const claudeDir = join(homedir(), ".claude");
    mkdirSync(claudeDir, { recursive: true });
    const mdPath = join(claudeDir, "CLAUDE.md");

    let content = "";
    if (existsSync(mdPath)) {
      content = readFileSync(mdPath, "utf-8");
    }

    // Check if already injected — replace the existing block
    if (content.includes(INSTRUCTION_MARKER)) {
      const regex = new RegExp(
        `${escapeRegExp(INSTRUCTION_MARKER)}[\\s\\S]*?${escapeRegExp(INSTRUCTION_MARKER)}`,
      );
      content = content.replace(regex, AGENTEYE_INSTRUCTIONS);
    } else {
      content = content.trimEnd() + "\n\n" + AGENTEYE_INSTRUCTIONS + "\n";
    }

    writeFileSync(mdPath, content.trimStart());
    console.log("✓ Injected instructions into ~/.claude/CLAUDE.md");
    return true;
  } catch (e) {
    console.log(`✗ Could not inject Claude instructions: ${e}`);
    return false;
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
