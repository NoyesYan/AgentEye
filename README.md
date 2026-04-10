# AgentEye 🟣

> **Vibecoding 场景专属的 Windows 端灵动岛式悬浮指示器**

AgentEye 是一款永远置顶、支持鼠标穿透、带丝滑形变动效的微件，通过本地 WebSocket 实时接收后台 CLI / AI Agent 的运行状态，让开发者无需频繁切屏即可全局掌控 AI 工作进度，从而彻底解放屏幕空间、保持沉浸式编程心流。

---

## ✨ 功能特性

| 特性 | 说明 |
|---|---|
| 🏝 灵动岛形变 | 随状态在胶囊/扩展矩形间平滑过渡，弹性动画 |
| 🖱 鼠标穿透 | 默认不拦截点击，悬停时自动切换为可交互模式 |
| 📌 永远置顶 | `screen-saver` 级别置顶，不被任何应用遮挡 |
| 🔌 WebSocket 接收 | 监听 `ws://127.0.0.1:29999`，即接即用 |
| 🎨 五种状态 | 待机 / 代码生成中 / 构建执行 / 报错 / 等待确认 |
| 🐍 Python SDK | 内置 `AgentEyeClient`，一行代码集成到任意 AI Agent |

---

## 🚀 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 启动 AgentEye

```bash
npm start
```

窗口会出现在屏幕**顶部中央**，初始呈小胶囊形态（待机状态）。

### 3. 发送测试状态（新开终端）

```bash
npm test
# 等价于: node scripts/test-client.js
```

脚本会依次模拟：待机 → 代码生成 → 构建 → 报错 → 等待确认 → 待机，展示全部五种状态。

---

## 📡 WebSocket 协议

AgentEye 在 `ws://127.0.0.1:29999` 上监听（端口可通过环境变量 `WS_PORT` 修改）。

发送 **JSON 字符串**即可更新状态：

```json
{
  "state":    "generating",
  "message":  "正在生成组件代码…",
  "detail":   "",
  "progress": 65
}
```

### 字段说明

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `state` | `string` | ✅ | 见下表 |
| `message` | `string` | ❌ | 主标签文字（留空则使用默认值） |
| `detail` | `string` | ❌ | 副标签文字（error / waiting 状态推荐填写） |
| `progress` | `number` | ❌ | 进度 0–100（generating / building 状态显示进度条） |

### 状态值

| `state` | 含义 | 指示灯颜色 |
|---|---|---|
| `idle` | 待机 | 灰色，慢速呼吸 |
| `generating` | 代码生成中 | 紫色，脉冲 |
| `building` | 构建执行 | 黄色，旋转 |
| `error` | 报错 | 红色，抖动 |
| `waiting` | 等待人工确认 | 绿色，脉冲 |

---

## 🐍 Python SDK 集成

```python
from scripts.agenteye_client import AgentEyeClient

# pip install websocket-client
with AgentEyeClient() as eye:
    eye.generating("正在分析需求…")
    # … AI Agent 工作 …
    eye.building("执行 npm run build", progress=40)
    # … 构建 …
    eye.idle()
```

连接失败时不会抛出异常（AgentEye 是可选的），Agent 主逻辑照常运行。

---

## 🛠 开发模式

```bash
npm run dev   # 同时打开 DevTools 面板
```

在 DevTools Console 中可直接调用：

```js
_applyState({ state: 'error', message: '⚠ 编译失败', detail: 'SyntaxError: …' })
```

---

## 📁 项目结构

```
AgentEye/
├── main.js                  # Electron 主进程：窗口 + WebSocket 服务器
├── preload.js               # 安全桥接：主进程 ↔ 渲染进程
├── renderer/
│   ├── index.html           # UI 骨架
│   ├── style.css            # 灵动岛样式 & 动画
│   └── renderer.js          # 状态机逻辑
├── scripts/
│   ├── test-client.js       # Node.js 测试客户端
│   └── agenteye_client.py   # Python SDK
└── package.json
```

---

## ⚙️ 配置

| 环境变量 | 默认值 | 说明 |
|---|---|---|
| `WS_PORT` | `29999` | WebSocket 监听端口 |

示例：

```bash
WS_PORT=39999 npm start
```

---

## 📦 打包为可执行文件（Windows）

```bash
npm run build
```

生成文件位于 `dist/` 目录（需要 Windows 系统或 Wine 环境）。

---

## 许可证

MIT
