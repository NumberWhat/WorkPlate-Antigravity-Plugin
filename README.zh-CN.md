# WorkPlate — Antigravity 插件

<p>
  <a href="./README.md">English</a> | <strong>简体中文</strong>
</p>

**WorkPlate** 是一个面向 **Antigravity** 的文档优先实时协同工作台插件（MCP Server + MCP App UI + Rules + Skills）。

它将传统的线性 AI 对话流转化为**以文件为主界面、以彩色便利贴为并行交互载体**的协同画布：你可以直接编辑本地文档（`.md`、`.docx`/`.doc`、代码文件及图片画布），同时划词贴出多张不同颜色的便利贴与 AI 并行讨论、审阅并接受/撤销同色内联 Diff，并内置 **中文 / English** 一键语言切换。

---

## 核心特性

- **文件即主界面**：直接打开并编辑本地 `.md`、`.docx`、`.doc`、常见代码文件（CodeMirror 6 语法高亮）与图片（SVG / PNG / JPG），不污染原文件格式。
- **彩色便利贴并行协作**：划选任意段落、右键空白处或框选图片区域即可创建独立颜色的便利贴，支持多条线程并行向 AI 提问或下达修改指令。
- **三处同色视觉绑定**：原文划词锚点、便利贴卡片、AI 生成的内联修改痕迹（Diff）保持同色对应，一键接受（Accept）/ 回滚（Revert）。
- **聚焦模式、缩略图与画笔标注**：支持便利贴折叠、归档抽屉、全局文档 AI 对话、文档缩略导航（Minimap）以及可关联便利贴的手绘标注层。
- **中英双语界面**：顶部工具栏内置一键中英文切换，自动记忆语言偏好。
- **零外部 API Key**：完全运行在 Antigravity 插件生态内，元数据与归档保存在 `${PLUGIN_DATA}` 中。

---

## 目录结构

```text
WorkPlate/
├── plugin/                  # Antigravity 插件清单、图标、Rules 与 Skills
│   ├── plugin.json
│   ├── mcp_config.json
│   ├── assets/logo.svg
│   ├── rules/AGENTS.md
│   └── skills/workplate/SKILL.md
├── src/
│   ├── server/              # Node.js / TypeScript MCP Server（适配器、并发引擎、持久化）
│   ├── ui/                  # React + Vite + CodeMirror 6 单文件前端（含中英 i18n）
│   └── shared/              # 共享类型与 Material 3 配色定义
├── scripts/
│   └── install-plugin.mjs   # 一键打包安装到本地 Antigravity 插件目录
└── DESIGN.md                # 详细架构与交互设计文档
```

---

## 快速开始

### 环境要求

- Node.js >= 20
- npm
- Antigravity

### 安装与构建

```bash
# 1. 安装依赖
npm install

# 2. 构建前端单文件 UI 与后端 MCP Server
npm run build

# 3. 安装到本地 Antigravity 插件目录 (~/.gemini/config/plugins/workplate)
npm run install-plugin
```

安装完成后，在 Antigravity 中启用 **WorkPlate** 插件即可使用。

### 开发检查

```bash
# TypeScript 类型检查
npm run typecheck
```

---

## 文档

- 详细架构与协议设计：[DESIGN.md](./DESIGN.md)
- English README：[README.md](./README.md)

## License

[MIT](./LICENSE)
