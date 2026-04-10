# AgentEye

这款工具是一个专为"Vibecoding"场景设计的 Windows 端灵动岛式悬浮指示器，它通过本地通信（WebSocket `localhost:14141`）实时接收后台 CLI 或 AI Agent 的运行状态，以"永远置顶、支持鼠标穿透且丝滑形变"的微件形式，优雅地向开发者展示待机、代码生成中、构建执行、报错提示或等待人工确认等关键环节。

## 快速开始

```bash
pnpm install          # 安装依赖
pnpm tauri dev        # 启动开发模式
pnpm tauri build      # 构建发布版本
```

## 测试

```bash
node scripts/simulate.mjs   # 运行模拟脚本，测试所有状态流转
```

## 技术栈

- **Tauri v2 (Rust)** — 窗口管理 + WebSocket Server
- **React + TypeScript** — 前端 UI
- **Framer Motion** — 弹性动画引擎
