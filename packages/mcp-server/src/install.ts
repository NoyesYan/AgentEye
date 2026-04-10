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

export async function install(): Promise<void> {
  console.log("AgentEye MCP Server — Auto-registering...\n");

  const results = [installClaude(), installCopilot()];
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
    const configDir = join(homedir(), ".github", "copilot");
    const configPath = join(configDir, "mcp.json");

    mkdirSync(configDir, { recursive: true });
    const config = readJsonSafe(configPath);

    if (!config.servers) config.servers = {};
    config.servers.agenteye = MCP_ENTRY;

    writeFileSync(configPath, JSON.stringify(config, null, 2));
    console.log("✓ Registered in GitHub Copilot (~/.github/copilot/mcp.json)");
    return true;
  } catch (e) {
    console.log(`✗ Could not register in GitHub Copilot: ${e}`);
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

{
  "agenteye": {
    "command": "npx",
    "args": ["-y", "@agenteye/mcp-server"]
  }
}

Common config locations:
  Claude Code:    ~/.claude.json  (under "mcpServers")
  GitHub Copilot: ~/.github/copilot/mcp.json  (under "servers")
`);
}
