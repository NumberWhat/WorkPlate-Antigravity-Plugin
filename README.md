# WorkPlate — Antigravity Plugin

<p>
  <strong>English</strong> | <a href="./README.zh-CN.md">简体中文</a>
</p>

**WorkPlate** is a document-first, real-time collaborative workspace plugin for **Antigravity** (built with MCP Server + MCP App UI + Rules + Skills).

Instead of juggling long, linear AI chat threads, WorkPlate turns your local file into the primary canvas and lets you pin **color-coded parallel AI sticky notes** directly onto text selections, blank spaces, or image regions—complete with color-matched inline diffs, one-click Accept/Revert, freehand annotations, a document minimap, and an integrated EN/中文 interface.

---

## Key Features

- **Document-First Canvas**: Edit local `.md`, `.docx`, `.doc`, code files (CodeMirror 6 syntax highlighting), and images (SVG / PNG / JPG) live without polluting your original file format.
- **Parallel Color-Coded Sticky Notes**: Select any passage, right-click anywhere, or drag a region on an image to pin an independent sticky note thread and run multiple AI conversations in parallel.
- **Three-Way Color Binding**: Each thread's inline anchor highlight, sticky-note card, and AI-proposed inline diff share the exact same Material 3 accent color, with one-click **Accept** or **Revert**.
- **Focus Mode, Minimap & Drawing Layer**: Collapse/archive notes to restore a clean reading view, hover the line-number gutter for a paged/line minimap, draw linked freehand/highlighter/box/arrow annotations, or ask questions across the entire document via the bottom Global AI Chat.
- **Bilingual UI (EN / 中文)**: Instant in-app language toggle in the top toolbar with automatic locale detection and persistence.
- **Zero External API Keys**: Runs completely inside Antigravity's native plugin ecosystem; metadata and archives are stored cleanly in `${PLUGIN_DATA}`.

---

## Project Structure

```text
WorkPlate/
├── plugin/                  # Antigravity plugin manifest, icon, Rules & Skills
│   ├── plugin.json
│   ├── mcp_config.json
│   ├── assets/logo.svg
│   ├── rules/AGENTS.md
│   └── skills/workplate/SKILL.md
├── src/
│   ├── server/              # Node.js / TypeScript MCP Server (adapters, engine, store)
│   ├── ui/                  # React + Vite + CodeMirror 6 single-file MCP App UI (with i18n)
│   └── shared/              # Shared types & Material 3 color palette
├── scripts/
│   └── install-plugin.mjs   # One-command installer to local Antigravity plugins directory
└── DESIGN.md                # Architecture & interaction design specification (Chinese)
```

---

## Quick Start

### Prerequisites

- Node.js >= 20
- npm
- Antigravity

### Build & Install

```bash
# 1. Install dependencies
npm install

# 2. Build the single-file UI and MCP Server bundle
npm run build

# 3. Install to your local Antigravity plugin directory (~/.gemini/config/plugins/workplate)
npm run install-plugin
```

After installation, enable the **WorkPlate** plugin in Antigravity and start collaborating on any document.

### Type Check

```bash
npm run typecheck
```

---

## Documentation

- Architecture & protocol specification: [DESIGN.md](./DESIGN.md)
- Chinese README: [README.zh-CN.md](./README.zh-CN.md)

## License

[MIT](./LICENSE)
