<# AgentEye One-Click Installer for Windows
.SYNOPSIS
    Downloads and installs AgentEye (Tauri app + MCP Server) and registers it
    with supported AI CLI tools (GitHub Copilot CLI, Claude Code).
.DESCRIPTION
    This script:
    1. Downloads the latest AgentEye release from GitHub
    2. Installs the executable to %LOCALAPPDATA%\AgentEye
    3. Registers the MCP Server in Copilot CLI and Claude Code configs
    4. Optionally adds AgentEye to Windows startup
.EXAMPLE
    irm https://raw.githubusercontent.com/NoyesYan/AgentEye/main/scripts/install.ps1 | iex
#>

$ErrorActionPreference = "Stop"

$REPO = "NoyesYan/AgentEye"
$INSTALL_DIR = Join-Path $env:LOCALAPPDATA "AgentEye"
$EXE_NAME = "agent-eye.exe"

function Write-Step($msg) { Write-Host "`n✦ $msg" -ForegroundColor Cyan }
function Write-Ok($msg)   { Write-Host "  ✓ $msg" -ForegroundColor Green }
function Write-Warn($msg) { Write-Host "  ⚠ $msg" -ForegroundColor Yellow }
function Write-Err($msg)  { Write-Host "  ✗ $msg" -ForegroundColor Red }

# ── Step 1: Check Node.js ──
Write-Step "Checking prerequisites..."
$nodeVersion = $null
try { $nodeVersion = (node --version 2>$null) } catch {}
if (-not $nodeVersion) {
    Write-Err "Node.js is required but not found. Please install it from https://nodejs.org/"
    exit 1
}
Write-Ok "Node.js $nodeVersion"

# ── Step 2: Download latest release ──
Write-Step "Downloading AgentEye..."

if (-not (Test-Path $INSTALL_DIR)) {
    New-Item -ItemType Directory -Path $INSTALL_DIR -Force | Out-Null
}

try {
    $release = Invoke-RestMethod "https://api.github.com/repos/$REPO/releases/latest" -Headers @{ "User-Agent" = "AgentEye-Installer" }
    $asset = $release.assets | Where-Object { $_.name -match "agent-eye.*\.exe$" } | Select-Object -First 1

    if (-not $asset) {
        Write-Warn "No .exe found in latest release. Trying direct build download..."
        throw "fallback"
    }

    $exePath = Join-Path $INSTALL_DIR $EXE_NAME
    Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $exePath -UseBasicParsing
    Write-Ok "Downloaded to $exePath"
} catch {
    Write-Warn "Could not download from GitHub Release."
    Write-Warn "Please build manually: cd AgentEye && pnpm tauri build"
    Write-Warn "Then copy agent-eye.exe to $INSTALL_DIR"

    $exePath = Join-Path $INSTALL_DIR $EXE_NAME
    if (-not (Test-Path $exePath)) {
        Write-Err "No executable found at $exePath. Skipping app install."
        $exePath = $null
    }
}

# ── Step 3: Register MCP Server ──
Write-Step "Registering MCP Server..."

$mcpEntry = @{
    command = "npx"
    args    = @("-y", "@agenteye/mcp-server")
}

# Copilot CLI
try {
    $copilotDir = Join-Path $HOME ".copilot"
    if (-not (Test-Path $copilotDir)) { New-Item -ItemType Directory -Path $copilotDir -Force | Out-Null }
    $copilotConfig = Join-Path $copilotDir "mcp-config.json"

    $config = @{}
    if (Test-Path $copilotConfig) {
        $config = Get-Content $copilotConfig -Raw | ConvertFrom-Json -AsHashtable
    }
    if (-not $config.mcpServers) { $config.mcpServers = @{} }
    $config.mcpServers.agenteye = @{
        type    = "stdio"
        command = "npx"
        args    = @("-y", "@agenteye/mcp-server")
        tools   = @("*")
    }

    $config | ConvertTo-Json -Depth 5 | Set-Content $copilotConfig -Encoding UTF8
    Write-Ok "Copilot CLI → $copilotConfig"
} catch {
    Write-Warn "Could not register in Copilot CLI: $_"
}

# Claude Code
try {
    $claudeConfig = Join-Path $HOME ".claude.json"
    $config = @{}
    if (Test-Path $claudeConfig) {
        $config = Get-Content $claudeConfig -Raw | ConvertFrom-Json -AsHashtable
    }
    if (-not $config.mcpServers) { $config.mcpServers = @{} }
    $config.mcpServers.agenteye = $mcpEntry

    $config | ConvertTo-Json -Depth 5 | Set-Content $claudeConfig -Encoding UTF8
    Write-Ok "Claude Code → $claudeConfig"
} catch {
    Write-Warn "Could not register in Claude Code: $_"
}

# ── Step 4: Optional startup ──
Write-Step "Startup configuration..."
if ($exePath -and (Test-Path $exePath)) {
    $startupDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Startup"
    $shortcutPath = Join-Path $startupDir "AgentEye.lnk"

    $createShortcut = Read-Host "  Add AgentEye to Windows startup? (y/N)"
    if ($createShortcut -eq "y" -or $createShortcut -eq "Y") {
        $shell = New-Object -ComObject WScript.Shell
        $shortcut = $shell.CreateShortcut($shortcutPath)
        $shortcut.TargetPath = $exePath
        $shortcut.WorkingDirectory = $INSTALL_DIR
        $shortcut.Description = "AgentEye - Dynamic Island for AI Agents"
        $shortcut.Save()
        Write-Ok "Added to startup"
    } else {
        Write-Ok "Skipped startup"
    }
}

# ── Done ──
Write-Host "`n" -NoNewline
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray
Write-Host "  ✅ AgentEye installed successfully!" -ForegroundColor Green
Write-Host ""
if ($exePath -and (Test-Path $exePath)) {
    Write-Host "  Launch:     $exePath" -ForegroundColor White
}
Write-Host "  Shortcut:   Ctrl+Shift+E (toggle visibility)" -ForegroundColor White
Write-Host "  WebSocket:  ws://127.0.0.1:14141" -ForegroundColor White
Write-Host ""
Write-Host "  Restart your AI CLI to activate AgentEye." -ForegroundColor Yellow
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor DarkGray
