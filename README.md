# AgentEye 🔮

> Windows 端灵动岛式 AI Agent 状态悬浮指示器

专为 **Vibecoding** 场景设计，通过 WebSocket（`localhost:14141`）实时接收 AI Agent / CLI 工具的运行状态，以永远置顶、鼠标穿透、丝滑形变的悬浮微件展示 AI 当前工作阶段。

<p align="center">
  <strong>待机 → 思考中 → 执行中 → 成功 / 失败 / 等待决策</strong>
</p>

---

## ✨ 功能特性

| 特性 | 说明 |
|------|------|
| **灵动岛动画** | 参考 Apple Dynamic Island，纯黑药丸形态，弹性 spring 过渡 |
| **6 种状态** | `idling` / `thinking` / `executing` / `action` / `success` / `error` |
| **MCP 集成** | 内置 MCP Server，AI CLI 工具（Copilot CLI、Claude Code）自动接管状态 |
| **双向 WebSocket** | 不仅接收状态，Action 按钮点击也能回传给 CLI / Agent |
| **全局快捷键** | `Ctrl+Shift+E` 切换显示 / 隐藏 |
| **鼠标穿透** | 非交互状态自动穿透，不干扰正常操作 |

---

## 🚀 快速开始

### 前置要求

- [Node.js](https://nodejs.org/) >= 18
- [pnpm](https://pnpm.io/) >= 8
- [Rust](https://rustup.rs/) (Tauri v2 编译需要)
- Windows 10 / 11

### 从源码构建

```bash
# 1. 克隆仓库
git clone https://github.com/NoyesYan/AgentEye.git
cd AgentEye

# 2. 安装依赖
pnpm install

# 3. 开发模式（带热重载）
pnpm tauri dev

# 4. 构建发布版本（生成 .exe / .msi / .nsis 安装包）
pnpm tauri build
```

构建产物位于 `src-tauri/target/release/agent-eye.exe`。

---

## 🔌 MCP Server 集成（推荐方式）

AgentEye 内置了 MCP (Model Context Protocol) Server，可让 AI CLI 工具在对话过程中**自动控制**悬浮窗状态，无需手动发送 WebSocket 消息。

### 支持的 AI 工具

- **GitHub Copilot CLI**
- **Claude Code**

### 安装方式

#### 方式 A：npm 全局安装（推荐，发布后可用）

```bash
# 一键安装并注册 MCP Server
npx @agenteye/mcp-server --install
```

> **关于 npm 发包**：公开包完全免费，只需在 [npmjs.com](https://www.npmjs.com/signup) 注册免费账号（需开启 2FA），然后 `npm login && npm publish --access public`。

#### 方式 B：PowerShell 一键安装（Windows）

```powershell
irm https://raw.githubusercontent.com/NoyesYan/AgentEye/main/scripts/install.ps1 | iex
```

自动完成：下载 exe → 注册 MCP Server → 可选添加开机启动。

#### 方式 C：从源码构建

```bash
# 构建 MCP Server
cd packages/mcp-server
pnpm install && pnpm build

# 自动注册到所有支持的 AI CLI 工具
node dist/index.js --install
```

#### 方式 D：.msi / .exe 安装包

通过 `pnpm tauri build` 生成的安装包位于：
- MSI: `src-tauri/target/release/bundle/msi/AgentEye_x.x.x_x64_en-US.msi`
- NSIS: `src-tauri/target/release/bundle/nsis/AgentEye_x.x.x_x64-setup.exe`

> ⚠️ 安装包仅包含 Tauri 应用本体，MCP Server 注册仍需通过方式 A/B/C 完成。

### 安装方式对比

| 方式 | 优点 | 缺点 | 适合人群 |
|------|------|------|----------|
| **npm (A)** | 最简单，一行命令 | 需要 Node.js；需发布到 npm | 开发者 |
| **PowerShell (B)** | 无需 npm；自动下载 exe | 需信任远程脚本 | Windows 用户 |
| **源码 (C)** | 最灵活，可自定义 | 需要完整开发环境 | 贡献者 |
| **安装包 (D)** | 传统安装体验 | 不含 MCP 注册 | 非技术用户 |

### 手动配置

#### GitHub Copilot CLI

编辑 `~/.copilot/mcp-config.json`：

```json
{
  "mcpServers": {
    "agenteye": {
      "type": "stdio",
      "command": "node",
      "args": ["/你的路径/AgentEye/packages/mcp-server/dist/index.js"],
      "tools": ["*"]
    }
  }
}
```

> `"tools": ["*"]` 表示自动批准所有 AgentEye 工具调用，无需每次手动确认。

#### Claude Code

编辑 `~/.claude.json`：

```json
{
  "mcpServers": {
    "agenteye": {
      "command": "node",
      "args": ["/你的路径/AgentEye/packages/mcp-server/dist/index.js"]
    }
  }
}
```

### MCP 提供的工具

MCP Server 启动后，AI Agent 会自动获得以下工具：

| 工具 | 说明 |
|------|------|
| `agenteye_status` | 更新状态（`thinking` / `executing` / `success` / `error` / `idling`） |
| `agenteye_action` | 弹出选项按钮，等待用户选择后返回结果（替代 ask_user） |
| `agenteye_dismiss` | 关闭浮窗（回到待机状态） |

### 权限配置

默认情况下，AI CLI 每次调用 MCP 工具都需要用户确认。使用以下方式可免确认：

**Copilot CLI**：在 `mcp-config.json` 中添加 `"tools": ["*"]`（自动安装已包含）

**Claude Code**：自动安装会在 `~/.claude.json` 的 `permissions.allow` 中添加工具白名单

---

## 📡 WebSocket API（直接接入）

如果你不使用 MCP，也可以直接通过 WebSocket 接入 AgentEye。

### 连接地址

```
ws://127.0.0.1:14141
```

### 消息协议

发送 JSON 消息来控制悬浮窗状态：

```json
{
  "state": "thinking",
  "message": "Analyzing code...",
  "progress": null,
  "actionOptions": [],
  "log": ""
}
```

### 字段说明

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `state` | `string` | ✅ | 状态：`idling` \| `thinking` \| `executing` \| `action` \| `success` \| `error` |
| `message` | `string` | ✅ | 显示文本 |
| `progress` | `number` | ❌ | 进度 0-100，仅 `executing` 状态有效 |
| `actionOptions` | `string[]` | ❌ | 按钮选项，仅 `action` 状态有效 |
| `log` | `string` | ❌ | 详细日志，仅 `error` 状态使用 |

### 双向通信

当用户点击 Action 按钮后，AgentEye 会通过同一 WebSocket 连接回传用户选择：

```json
{
  "type": "action_response",
  "choice": "Keep mine"
}
```

### 状态流转示例

```javascript
import WebSocket from "ws";

const ws = new WebSocket("ws://127.0.0.1:14141");

ws.on("open", async () => {
  // 思考中
  ws.send(JSON.stringify({ state: "thinking", message: "Analyzing code..." }));

  // 执行中（带进度）
  ws.send(JSON.stringify({ state: "executing", message: "Building...", progress: 50 }));

  // 成功（3秒后自动回到 idling）
  ws.send(JSON.stringify({ state: "success", message: "Done!" }));

  // 需要用户决策
  ws.send(JSON.stringify({
    state: "action",
    message: "Which version?",
    actionOptions: ["Keep mine", "Keep theirs"]
  }));
});

// 接收用户选择
ws.on("message", (data) => {
  const msg = JSON.parse(data.toString());
  if (msg.type === "action_response") {
    console.log("User chose:", msg.choice);
  }
});
```

---

## 🎯 状态说明

| 状态 | 外观 | 鼠标穿透 | 说明 |
|------|------|----------|------|
| `idling` | 小药丸 + 呼吸灯 | ✅ 穿透 | 待机，无任务 |
| `thinking` | 紫色光晕 + 旋转指示器 | ✅ 穿透 | AI 正在分析 / 推理 |
| `executing` | 蓝色光晕 + 进度条 | ✅ 穿透 | 正在执行命令 / 写代码 |
| `success` | 绿色光晕 + ✓ 徽标 | ✅ 穿透 | 任务完成（3秒后自动回到 idling） |
| `error` | 红色光晕 + ✕ 徽标 + 抖动 | ❌ 可交互 | 出错了 |
| `action` | 展开面板 + 按钮 | ❌ 可交互 | 等待用户选择 |

---

## 🧪 测试

```bash
# 确保 AgentEye 已启动，然后运行模拟脚本
node scripts/simulate.mjs
```

模拟脚本会依次发送所有状态，方便测试完整的状态流转和动画效果。

---

## 📁 项目结构

```
AgentEye/
├── src/                          # React 前端
│   ├── App.tsx                   # 主组件：事件监听、状态管理、穿透同步
│   ├── components/
│   │   └── DynamicIsland.tsx     # 灵动岛 UI：动画、状态子组件
│   └── types.ts                  # TypeScript 类型定义
├── src-tauri/                    # Tauri Rust 后端
│   ├── src/lib.rs                # WebSocket Server、窗口控制、快捷键
│   └── tauri.conf.json           # Tauri 窗口配置（透明、置顶、无边框）
├── packages/
│   └── mcp-server/               # MCP Server 包
│       ├── src/
│       │   ├── index.ts          # 入口（启动 Server 或执行安装）
│       │   ├── server.ts         # MCP Server 定义（工具注册）
│       │   ├── bridge.ts         # WebSocket 桥接（MCP ↔ AgentEye）
│       │   ├── launcher.ts       # 自动启动 AgentEye 可执行文件
│       │   └── install.ts        # 自动注册到 AI CLI 配置
│       └── package.json
├── scripts/
│   └── simulate.mjs              # 状态模拟测试脚本
└── package.json
```

---

## ⚙️ 架构

```
AI CLI / Agent
     │
     ▼
MCP Server (stdio)  ──或──  直接 WebSocket 客户端
     │                           │
     ▼                           ▼
  AgentEyeBridge ──── WebSocket (ws://127.0.0.1:14141)
                           │
                           ▼
                    Tauri Rust Backend
                    (tokio-tungstenite)
                           │
                           ▼
                      Tauri Event
                    ("agent-state")
                           │
                           ▼
                    React App (App.tsx)
                           │
                           ▼
                    DynamicIsland 组件
                    (Framer Motion 动画)
```

---

## 🛠️ 技术栈

| 层 | 技术 |
|----|------|
| 桌面框架 | Tauri v2 (Rust) — 窗口管理、透明置顶、鼠标穿透、WebSocket Server |
| 前端 UI | React 19 + TypeScript |
| 动画引擎 | Framer Motion — spring 弹性动画（stiffness: 110, damping: 12） |
| 协议层 | MCP (Model Context Protocol) + WebSocket |
| 包管理 | pnpm (workspace) |

---

## ⌨️ 快捷键

| 快捷键 | 功能 |
|--------|------|
| `Ctrl+Shift+E` | 切换 AgentEye 显示 / 隐藏 |

---

## 📄 许可证

[MIT License](LICENSE) © 2026 NoyesYan
