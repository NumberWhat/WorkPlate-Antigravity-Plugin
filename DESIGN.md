# WorkPlate — Antigravity 面向文件的实时协同工作台插件设计文档

> **版本**：v0.1（概念与架构设计）  
> **目标平台**：Antigravity Plugin + MCP App（SEP-1865）  
> **核心理念**：将传统线性的 AI 聊天窗口，转化为**以文件为主界面、以彩色便利贴为并行交互载体**的实时协同工作台。

---

## 1. 产品愿景与核心体验

### 1.1 解决什么问题
在传统的 AI 对话流中，长文档写作、方案评审与代码重构存在明显的交互割裂：
1. **上下文线性混杂**：多个修改诉求、追问与全文输出混在同一条聊天记录中，难以回溯“某次修改对应哪轮讨论”。
2. **手工搬运成本高**：用户需要反复复制段落、粘贴提问、再将 AI 修改后的结果贴回文件。
3. **无法并行推进**：当文档有 3 处不同段落需要讨论或改写时，用户被迫串行排队等待。

### 1.2 WorkPlate 的核心交互闭环
1. **文件即主界面**：AI 生成或打开一份文件（`.md`、`.docx`/`.doc`、代码文件）后，WorkPlate 自动在 Antigravity 工作区打开该文件，用户可直接自由编辑正文。
2. **划词贴出便利贴**：用户划选任意段落/代码行，一键创建**彩色便利贴（Sticky Note）**，在其中直接向 AI 提问或下达修改指令。
3. **三处同色视觉绑定**：每条便利贴自动分配独立主题色，**原文划词锚点、便利贴卡片、AI 产生的修改痕迹（Diff）**三者严格保持同色。
4. **多贴并行协作**：文档旁可同时贴着多张不同颜色的便利贴，用户可并行在多张便利贴里追问、让 AI 改写不同区域，同时自己继续直接编辑文档。
5. **折叠与归档**：不需要某张便利贴时，可**折叠**（保留高亮、收起卡片）或**归档**（移入归档抽屉、同时在文档上隐藏对应高亮与修改标记，还原干净阅读态）；需要时随时从归档对话重新打开。

---

## 2. Antigravity 插件架构设计

WorkPlate 完全运行在 **Antigravity 内部**（零外部 API Key），以标准 Antigravity 插件包（Plugin Bundle）的形式交付，核心由 **MCP Server + MCP App UI + Rules + Skills** 组成。

### 2.1 插件目录结构
```text
~/.gemini/config/plugins/workplate/
├── plugin.json                 # 插件元数据、名称与 suggestedPrompts
├── mcp_config.json             # 启动 WorkPlate MCP Server（使用 ${PLUGIN_ROOT} 与 ${PLUGIN_DATA}）
├── assets/
│   └── logo.svg                # 插件图标（128x128 透明底高对比度）
├── rules/
│   └── AGENTS.md               # 常驻规则：引导 Agent 生成/修改长文档时优先调用 WorkPlate
├── skills/
│   └── workplate/
│       └── SKILL.md            # 技能手册：规范 Agent 如何响应便利贴、提交带 threadId 的局部 Patch
└── server/                     # Node.js / TypeScript MCP Server
    ├── dist/
    │   ├── index.js            # MCP Server 入口
    │   └── app.html            # Vite + vite-plugin-singlefile 打包的单文件前端（ui://workplate/app.html）
    └── src/
        ├── mcp/                # MCP Tools & Resource 注册
        ├── adapters/           # .md / .docx / .doc / 代码文件适配器
        ├── engine/             # 锚点防漂移、并发 Revision 与 Patch 合并引擎
        └── store/              # 元数据与归档持久化（写入 ${PLUGIN_DATA}）
```

### 2.2 双视图入口（适配 Antigravity 宿主能力边界）

在 Antigravity 的 MCP App 机制中，`aux_pane` 与 `global` 两类入口的能力不同，WorkPlate 采用**职责分离的双入口设计**：

| 入口类型 | Antigravity 能力 | WorkPlate 职责定位 |
| :--- | :--- | :--- |
| **`aux_pane`（侧边工作区，主力）** | 1. AI 调用工具可自动打开并实时刷新视图<br>2. 支持 `app.sendMessage()`（含 `target: "new"` 启动后台并行会话）<br>3. 支持 `app.updateModelContext()` | **核心协同工作台**：打开文档、直接编辑、划词创建多张并行彩色便利贴、实时接收 AI 回复与同色 Diff、一键 Accept/Revert。用户可将侧边栏拉宽作为主界面使用。 |
| **`global`（左侧导航栏全屏）** | 全屏大画布，无绑定对话（不提供 `sendMessage` / `updateModelContext`） | **文档库与归档总览**：查看所有 WorkPlate 协作过的文件、跨文档检索归档便利贴与修改记录、离线批注管理，并可引导在对话侧边栏中打开以激活 AI 联动。 |

> **能力自探测**：前端通过 `app.getHostCapabilities()` 动态检测 `message` 能力；在 `global` 视图下自动隐藏“发送给 AI”按钮，仅展示阅读/本地编辑/归档检索功能，避免出现无效交互。

### 2.3 系统整体架构图

```mermaid
flowchart LR
    subgraph Host["Antigravity Host"]
        MainAgent["主对话 Agent"]
        BgAgent1["后台并行会话 #1 (便利贴 A)"]
        BgAgent2["后台并行会话 #2 (便利贴 B)"]
        UI["WorkPlate MCP App (iframe)<br/>ui://workplate/app.html"]
    end

    subgraph Server["WorkPlate MCP Server (本地进程)"]
        Tools["MCP Tools (Model / App-only)"]
        Engine["锚点与并发 Patch 引擎"]
        Adapters["多格式适配器 (.md / .docx / Code)"]
        Store["元数据持久化 (${PLUGIN_DATA})"]
    end

    FS[("本地工作区文件<br/>(.md / .docx / .ts / .py ...)")]

    UI <-->|"callServerTool (app-only)"| Tools
    UI -->|"sendMessage (target: new)"| BgAgent1
    UI -->|"sendMessage (target: new)"| BgAgent2
    MainAgent -->|"workplate_open_document"| Tools
    BgAgent1 -->|"workplate_reply_thread / propose_edit"| Tools
    BgAgent2 -->|"workplate_reply_thread / propose_edit"| Tools
    Tools <--> Engine
    Engine <--> Adapters
    Engine <--> Store
    Adapters <--> FS
```

---

## 3. 多格式文件支持架构

WorkPlate 不污染用户原始文件：文档正文始终以原生格式保存在工作区，所有便利贴、锚点与修改痕迹存储在 `${PLUGIN_DATA}`（或可选的工作区 `.workplate/` 目录）中。

通过统一的 `DocumentAdapter` 接口屏蔽格式差异：

### 3.1 Markdown（`.md`, `.mdx`, `.txt`）
* **编辑内核**：支持**富文本所见即所得模式（TipTap / ProseMirror）**与**源码模式（CodeMirror 6）**一键切换。
* **锚点与 Diff**：ProseMirror 自定义 `WorkPlateAnchorMark` 与 `WorkPlateEditMark`，在用户输入时由编辑器事务映射（`tr.mapping`）自动维持选区位置不漂移。
* **落盘方式**：实时序列化回标准 Markdown 写入原文件。

### 3.2 代码文件（`.ts`, `.tsx`, `.js`, `.py`, `.cs`, `.go`, `.java`, `.json`, `.yaml`, `.html`, `.css` 等）
* **编辑内核**：**CodeMirror 6**，提供语言语法高亮、行号、代码折叠、括号匹配。
* **锚点与 Diff**：
  * 锚点支持精确到**字符区间（`from..to`）与行列号（`L12:C4 - L28:C1`）**。
  * 通过 CodeMirror `StateField` + `Decoration.mark` / `Decoration.line` / `WidgetType` 渲染同色底纹与行内 Diff，编辑时由 `ChangeSet.mapPos` 自动跟随。
  * 在便利贴上下文中自动附带文件路径、语言类型与所在函数/类签名（可选），提升 AI 修改代码时的准确率。

### 3.3 Word 文档（`.docx` 与 `.doc`）
* **`.docx`（主力支持）**：
  * **解析**：服务端使用 `docx` / XML AST 解析（或 `mammoth` 辅助），将 `.docx` 映射为带有稳定 `paragraphId` 的富文本中间表示（IR），支持标题、加粗/斜体、列表、基础表格与代码块。
  * **无损回写策略**：保存时优先基于原始 `.docx` zip 包的 `word/document.xml`，按 `paragraphId` 增量更新被修改段落的文本节点，最大程度保留原文档的页眉页脚、样式表与版式；首次修改前自动在 `${PLUGIN_DATA}/backups/` 保留一份原始快照。
* **`.doc`（旧版二进制 Word）**：
  * 浏览器与纯 JS 无法可靠无损回写二进制 `.doc`。
  * **平滑降级方案**：服务端检测环境（Windows Word COM 或 LibreOffice）尝试转换为 `.docx` 工作副本（如 `report.workplate.docx`）进行完整协同编辑；若环境不支持转换，则提供文本提取只读预览，并引导用户一键另存为 `.md` 或 `.docx` 开启编辑。

---

## 4. 核心视觉与交互设计

### 4.1 界面布局
```text
┌────────────────────────────────────────────────────────────────────────────┐
│ [WorkPlate]  📄 specs/api-design.md  [Markdown ▾]  [源码/预览]   [归档 (3)] │
├──────────────────────────────────────────────┬─────────────────────────────┤
│                                              │  ┌─ 🟡 便利贴 #1 [已修改] ──┐ │
│  ## 2. 鉴权流程                               │  │ 锚点: "使用 Session..."  │ │
│                                              │  │ 我: 改成 JWT 刷新机制     │ │
│  系统目前 ▒▒使用 Session Cookie 鉴权▒▒，      │  │ AI: 已替换为 Access+...  │ │
│  [🟡 -使用 Session Cookie 鉴权-]              │  │ [✓ 接受] [↩ 回滚] [收起] │ │
│  [🟡 +采用 JWT Access/Refresh Token 双令牌+]  │  │ [继续追问...         ➤] │ │
│                                              │  └──────────────────────────┘ │
│  ## 3. 错误码规范                             │                             │
│                                              │  ┌─ 🔵 便利贴 #2 [思考中…] ─┐ │
│  接口统一返回 ▒▒HTTP 200 + code 字段▒▒...     │  │ 锚点: "HTTP 200 + code"  │ │
│                                              │  │ 我: 这符合 RESTful 吗？  │ │
│                                              │  │ AI: 正在分析...          │ │
│                                              │  └──────────────────────────┘ │
└──────────────────────────────────────────────┴─────────────────────────────┘
```

### 4.2 色彩绑定体系（Color-Coded Threading）
内置 8 组经过明暗双主题（Light / Dark）对比度校验的主题色板，创建新便利贴时按轮询策略自动分配（也可手动换色）：

| 色板名 | 强调色（边框/标签） | 划词底纹（Anchor） | 新增高亮（Diff Add） | 删除线底纹（Diff Del） |
| :--- | :--- | :--- | :--- | :--- |
| **Amber（琥珀）** | `#D97706` | `rgba(245, 158, 11, 0.16)` | `rgba(245, 158, 11, 0.28)` | `rgba(245, 158, 11, 0.10)` + 删除线 |
| **Sky（天蓝）** | `#0284C7` | `rgba(14, 165, 233, 0.16)` | `rgba(14, 165, 233, 0.28)` | `rgba(14, 165, 233, 0.10)` + 删除线 |
| **Mint（薄荷）** | `#059669` | `rgba(16, 185, 129, 0.16)` | `rgba(16, 185, 129, 0.28)` | `rgba(16, 185, 129, 0.10)` + 删除线 |
| **Coral（珊瑚）** | `#E11D48` | `rgba(244, 63, 94, 0.16)` | `rgba(244, 63, 94, 0.28)` | `rgba(244, 63, 94, 0.10)` + 删除线 |
| **Lavender（薰衣草）** | `#7C3AED` | `rgba(139, 92, 246, 0.16)` | `rgba(139, 92, 246, 0.28)` | `rgba(139, 92, 246, 0.10)` + 删除线 |
| **Teal / Indigo / Orange** | （其余 3 组同理） | — | — | — |

* **悬停联动**：鼠标悬停在某张便利贴上时，文档中对应的锚点与修改区域高亮加深，其余颜色的标记自动降低透明度（dim），复杂文档下也能一眼定位。
* **宿主主题同步**：监听 `app.onhostcontextchanged` 并调用 `applyHostStyleVariables()`，背景、文字、边框与字体自动跟随 Antigravity 的亮/暗主题。

### 4.3 便利贴状态流转：激活 / 折叠 / 归档

```mermaid
stateDiagram-v2
    [*] --> Active: 划词创建便利贴
    Active --> Thinking: 发送问答/修改指令
    Thinking --> Active: AI 仅回复问答
    Thinking --> Modified: AI 提交同色修改 (Diff)
    Modified --> Active: 用户 Accept 或 Revert 修改
    Active --> Minimized: 折叠（收起为右侧彩色角标，保留文档高亮）
    Minimized --> Active: 点击角标展开
    Active --> Archived: 归档（移入抽屉，文档隐藏所有同色高亮与标记）
    Modified --> Archived: 归档（默认提示先 Accept/Revert 或按当前状态归档）
    Archived --> Active: 从归档抽屉重新打开（恢复文档高亮）
```

* **折叠（Minimize）**：适用于“暂时挡视线但还在处理中”的便利贴，收起为右侧边缘的一枚彩色圆点/标题胶囊，文档高亮保留。
* **归档（Archive）**：适用于“该段落问题已解决”的便利贴。归档后：
  1. 便利贴从右侧轨道移除，进入顶部「归档抽屉（Archived Threads）」。
  2. **文档上对应的划词底纹与修改颜色标记立即取消展示**，恢复干净文档。
  3. 随时可在归档抽屉按关键词、颜色或时间找回并点击「重新打开」，若原文仍存在则立即恢复高亮；若原文已被大幅改写，则在便利贴顶部标注“原文已变更”并展示原始引用快照。

---

## 5. 数据模型与锚点防漂移机制

### 5.1 核心数据模型（TypeScript）

```ts
export type DocFormat = 'markdown' | 'code' | 'docx' | 'doc_readonly';
export type ThreadStatus = 'active' | 'thinking' | 'modified' | 'minimized' | 'archived';
export type EditStatus = 'pending' | 'accepted' | 'reverted' | 'conflict';

export interface WorkPlateDocument {
  docId: string;                  // 基于规范化路径生成的稳定 ID
  filePath: string;               // 工作区绝对路径
  format: DocFormat;
  language?: string;              // 代码文件语言标识 (ts, py, cs...)
  revision: number;               // 单调递增版本号，用于并发控制
  updatedAt: string;
  threads: StickyThread[];
}

export interface TextAnchor {
  startOffset: number;            // 字符起始偏移
  endOffset: number;              // 字符结束偏移
  startLine?: number;             // 代码/Markdown 行号（1-based）
  endLine?: number;
  paragraphId?: string;           // .docx 段落稳定 ID
  exactQuote: string;             // 划选原文快照
  prefix: string;                 // 前 32 字符上下文指纹
  suffix: string;                 // 后 32 字符上下文指纹
  orphaned?: boolean;             // 原文已被删除/彻底改写时置为 true
}

export interface StickyThread {
  threadId: string;
  color: string;                  // 色板 key，如 'amber' | 'sky' | 'mint' ...
  status: ThreadStatus;
  anchor: TextAnchor;
  conversationId?: string;        // 绑定的 Antigravity 后台并行会话 ID
  messages: ThreadMessage[];
  edits: EditPatch[];             // 该便利贴关联的 AI 修改记录
  createdAt: string;
  updatedAt: string;
}

export interface ThreadMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
}

export interface EditPatch {
  editId: string;
  threadId: string;
  baseRevision: number;           // AI 生成该修改时所基于的文档版本
  originalText: string;           // 被替换的原文
  newText: string;                // AI 建议的新文本
  range: { startOffset: number; endOffset: number };
  status: EditStatus;
  summary?: string;               // 修改说明
}
```

### 5.2 锚点防漂移策略
多便利贴并行协作时，文档内容会频繁变化（用户手动改 + AI 修改其他段落）。WorkPlate 采用**双层防漂移**：
1. **实时编辑态（内存中）**：由编辑器原生事务映射（ProseMirror `Mapping` / CodeMirror `ChangeSet.mapPos`）实时同步所有未归档便利贴的 `anchor` 和 `edits` 区间，零漂移。
2. **重载/外部修改态（落盘恢复时）**：当文件在外部编辑器被修改或页面重载时，服务端读取最新文件内容，按优先级重定位每个锚点：
   * 校验 `startOffset..endOffset` 处的文本是否仍等于 `exactQuote`；
   * 若不匹配，在邻近窗口内使用 `prefix + exactQuote + suffix` 进行精确/模糊匹配（容忍少量空白或标点变动）；
   * 若仍无法定位，将 `anchor.orphaned = true`，保留便利贴和历史对话，提示用户“原锚点内容已变更”。

---

## 6. 并行问答与并发修改调度

### 6.1 多便利贴并行执行流
WorkPlate 充分利用 Antigravity 的后台会话能力实现真正的**并行指令**：

1. 用户在便利贴 A 输入指令并发送；前端先调用 app-only tool `workplate_app_append_message` 落盘，将状态置为 `thinking`。
2. 前端调用：
   ```ts
   const res = await app.sendMessage(
     { role: 'user', content: [{ type: 'text', text: structuredPrompt }] },
     { _meta: { 'com.google.antigravity/message': { target: 'new' } } }
   );
   ```
   其中 `structuredPrompt` 包含明确的元信息（`docId`、`filePath`、`threadId`、`color`、`anchorQuote`、`anchorLines`、`userInstruction`），指示后台 Agent 加载 `workplate` Skill 并仅针对该便利贴执行。
3. 此时用户可以**立刻在便利贴 B 发起另一条并行指令**，或者继续手动修改文档正文，互不阻塞。
4. 后台 Agent 完成分析或修改后，调用 MCP Tool：
   * 纯问答：调用 `workplate_reply_thread(docId, threadId, reply)`；
   * 涉及文档修改：调用 `workplate_propose_edit(docId, threadId, baseRevision, targetQuote, newText, summary)` + `workplate_reply_thread`。
5. 前端通过轻量轮询（`workplate_app_poll_updates(docId, sinceRevision)`，严格控制并发请求数 ≤ 4）感知状态变化，立即更新对应便利贴的对话内容并在文档中渲染同色 Diff。

### 6.2 并发修改冲突处理
当多条便利贴同时修改文档，或 AI 修改期间用户手动编辑了正文时：
* **非重叠区域（95% 场景）**：服务端根据 `targetQuote` + 上下文指纹重新计算最新偏移量，自动应用补丁并递增 `revision`，原文档立即生效并展示同色 Edit Mark（支持一键 Revert）。
* **重叠区域冲突**：若 AI 目标区间在 `baseRevision` 之后已被用户手动改写或被另一张便利贴修改，服务端**绝不强行覆盖**，而是将 `EditPatch.status` 标记为 `conflict`，在对应便利贴卡片中弹出「检测到正文已变更」对比视图，由用户决定「强制应用」或「忽略」。

---

## 7. MCP Tool 协议与 Agent 规则清单

### 7.1 MCP Tools 设计

| Tool 名称 | 可见性 (`visibility`) | 说明 |
| :--- | :--- | :--- |
| `workplate_open_document` | `["model", "app"]`（绑定 `aux_pane` & `global` entrypoints） | 打开指定路径文档（空参 `{}` 时打开最近文档/文档列表）。AI 创建完文档后调用此工具即可自动弹出 WorkPlate。 |
| `workplate_get_document` | `["model", "app"]` | 读取文档当前正文、`revision` 及指定 `threadId` 的上下文与锚点内容。 |
| `workplate_reply_thread` | `["model"]` | Agent 向指定 `threadId` 便利贴写入一条回复，并将状态从 `thinking` 切回 `active`/`modified`。 |
| `workplate_propose_edit` | `["model"]` | Agent 针对指定 `threadId` 提交局部修改（带 `targetQuote`、`newText`、`summary`），自动生成同色 Diff。 |
| `workplate_app_load_state` | `["app"]` | 前端加载大文档正文与全部便利贴（绕过轨迹 1 MiB 限制）。 |
| `workplate_app_save_content` | `["app"]` | 用户手动编辑正文时实时防抖持久化（防无预警 teardown 丢数据）。 |
| `workplate_app_mutate_thread` | `["app"]` | 创建、折叠、归档、恢复、换色或删除便利贴。 |
| `workplate_app_resolve_edit` | `["app"]` | 用户点击 Accept 或 Revert 单条/整贴 AI 修改。 |
| `workplate_app_poll_updates` | `["app"]` | 按 `sinceRevision` 增量拉取后台并行会话写回的回复与 Diff。 |

### 7.2 插件内置 `rules/AGENTS.md`（核心约定）
* 当用户要求起草、撰写、重构较长文档（`.md`/`.docx`）或审阅代码文件，并希望在 WorkPlate 中协作时，生成文件后**主动调用 `workplate_open_document`** 打开工作台。
* 当收到带有 `[WorkPlate Thread]` 头的指令时，**不要在主聊天框输出整篇重写后的文件**；必须通过 `workplate_propose_edit` 定向提交局部修改，并通过 `workplate_reply_thread` 回复对应便利贴。

---

## 8. 技术栈与分阶段落地计划

### 8.1 推荐技术栈
* **统一语言**：全栈 TypeScript（前后端共享数据模型与锚点重定位算法）。
* **MCP Server**：`@modelcontextprotocol/sdk`（Node.js），文件处理用 `mammoth` / `jszip` + XML 增量更新（`.docx`）。
* **MCP App UI**：React 19 + TypeScript + `@modelcontextprotocol/ext-apps/react` + Vite + `vite-plugin-singlefile`（单文件 HTML，严格满足 CSP `default-src 'none'`）。
* **双编辑器引擎**：CodeMirror 6（代码 + Markdown 源码）+ TipTap / ProseMirror（Markdown 富文本 + `.docx` 视图）。

### 8.2 分阶段实施路线（Roadmap）

| 阶段 | 目标与交付物 | 验收标准 |
| :--- | :--- | :--- |
| **Phase 1：骨架与 Markdown 工作台** | 搭建插件目录、`mcp_config.json`、MCP Server、单文件 React UI；实现 `.md` 实时编辑、划词创建彩色便利贴、折叠/归档抽屉、本地元数据持久化。 | 在 Antigravity `aux_pane` 稳定渲染；编辑不丢数据；归档后正文高亮消失、恢复后重新高亮。 |
| **Phase 2：AI 实时联动与同色 Diff** | 实现 `workplate_open_document`、`workplate_reply_thread`、`workplate_propose_edit` 及 `rules/AGENTS.md` + `SKILL.md`；前端渲染同色 Inline Diff 与 Accept/Revert。 | 对话让 AI 写一篇文档 -> 自动打开 WorkPlate -> 划词要求修改 -> AI 实时写入同色 Diff 并回复便利贴。 |
| **Phase 3：多贴并行与代码文件支持** | 接入 `target: "new"` 并行后台会话、并发冲突检测、CodeMirror 6 代码编辑与行列级锚点。 | 在 `.ts`/`.py` 文件上同时贴 3 张便利贴并行问答/重构，互不阻塞，冲突时优雅提示。 |
| **Phase 4：`.docx`/`.doc` 与全局文档库** | 接入 `.docx` 结构化解析与增量回写、`.doc` 降级转换；完善 `global` 视图的跨文档归档检索中心。 | 可直接打开 `.docx` 进行划词批注与 AI 局部改写，并安全回写原文件。 |

---

## 9. 关键工程风险与应对

1. **iframe 无预警卸载（无 `ui/resource-teardown`）**：所有正文编辑（300ms 防抖）与便利贴操作均通过 app-only tool 立即落盘到服务端，绝不依赖 `localStorage` 或页面关闭钩子。
2. **单次 Tool Result 1 MiB 上限**：`workplate_open_document` 仅返回轻量元信息（`docId`、标题、摘要），大文件正文与历史便利贴由前端初始化后通过 `workplate_app_load_state` 按需拉取。
3. **4 并发 `callServerTool` 限制**：前端封装轻量请求队列（串行合并保存请求 + 单一轮询定时器），确保同一时刻在途请求不超过 2–3 个。
4. **单条便利贴连续追问的上下文延续**：记录该便利贴的 `messages` 历史；当用户在已激活便利贴中继续追问时，将精简后的单贴对话历史与最新锚点文本一并带入请求，保证上下文连贯且不污染其他便利贴。
