import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { detectFormat } from './adapters.js';
import { WorkPlateStore } from './store.js';

const APP_URI = 'ui://workplate/app.html';

function parseDataDir(): string {
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--data_dir=')) {
      return arg.slice('--data_dir='.length);
    }
  }
  if (process.env.WORKPLATE_DATA_DIR) {
    return process.env.WORKPLATE_DATA_DIR;
  }
  return path.join(os.homedir(), '.gemini', 'workplate-data');
}

function loadAppHtml(): string {
  const candidates = [
    process.env.WORKPLATE_APP_HTML,
    path.join(__dirname, 'app.html'),
    path.join(__dirname, '..', 'ui', 'index.html'),
    path.join(process.cwd(), 'dist', 'ui', 'index.html'),
  ].filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return fs.readFileSync(candidate, 'utf-8');
    }
  }
  return `<!DOCTYPE html><html><body><p style="font-family:sans-serif;padding:24px;">WorkPlate UI bundle (app.html) not found. Run <code>npm run build</code> first.</p></body></html>`;
}

const dataDir = parseDataDir();
const store = new WorkPlateStore(dataDir);

const server = new McpServer(
  {
    name: 'workplate',
    version: '0.1.0',
  },
  {
    capabilities: {
      resources: {},
      tools: {},
    },
  }
);

// 1. Register MCP App UI resource
server.resource(
  'workplate_app',
  APP_URI,
  {
    description: 'WorkPlate document-first collaborative workspace UI',
    mimeType: 'text/html;profile=mcp-app',
  },
  async () => ({
    contents: [
      {
        uri: APP_URI,
        mimeType: 'text/html;profile=mcp-app',
        text: loadAppHtml(),
        _meta: {
          ui: {
            prefersBorder: false,
          },
        },
      },
    ],
  })
);

const PANE_META = {
  ui: {
    resourceUri: APP_URI,
  },
  'com.google.antigravity/ui': {
    entrypoints: [
      { type: 'aux_pane', title: 'WorkPlate' },
      { type: 'global', title: 'WorkPlate' },
    ],
  },
};

const APP_ONLY_META = {
  ui: {
    visibility: ['app'],
  },
};

// 2. Model-visible + entrypoint tool: open or refresh a document in WorkPlate
server.registerTool(
  'workplate_open_document',
  {
    title: 'Open document in WorkPlate',
    description:
      'Open a local workspace file (.md, .docx, .doc, or code file) in the WorkPlate interactive side pane so the user can edit directly and attach color-coded AI sticky notes. When called with no arguments, opens the most recently used document or the document library.',
    inputSchema: {
      filePath: z
        .string()
        .optional()
        .describe('Absolute path to the file to open in WorkPlate.'),
      focusThreadId: z
        .string()
        .optional()
        .describe('Optional sticky note threadId to highlight and focus.'),
    },
    _meta: PANE_META,
  },
  async ({ filePath, focusThreadId }) => {
    const targetPath = filePath || store.getMostRecentFilePath();
    if (!targetPath) {
      const docs = await store.listDocuments();
      return {
        content: [
          {
            type: 'text',
            text: 'WorkPlate opened in document library mode (no active file yet).',
          },
        ],
        structuredContent: {
          mode: 'library',
          docs,
        },
      };
    }

    const state = await store.getDocumentState(targetPath);
    // Keep structuredContent compact (< 1 MiB trajectory cap); UI loads full content/image via app-only tool
    const canInline = state.format !== 'image' && state.content.length <= 200_000;
    return {
      content: [
        {
          type: 'text',
          text: `Opened ${state.fileName} (${state.format}, rev ${state.revision}) in WorkPlate with ${state.threads.filter((t) => t.status !== 'archived').length} active sticky note(s).`,
        },
      ],
      structuredContent: {
        mode: 'document',
        filePath: state.filePath,
        docId: state.docId,
        fileName: state.fileName,
        format: state.format,
        language: state.language,
        revision: state.revision,
        focusThreadId: focusThreadId ?? null,
        hasInlineContent: canInline,
        state: canInline ? state : undefined,
      },
    };
  }
);

// 3. Model-visible tool: read document + thread context
server.registerTool(
  'workplate_get_document',
  {
    title: 'Get WorkPlate document and thread context',
    description:
      'Read the current content, revision, and sticky note threads of a document in WorkPlate.',
    inputSchema: {
      filePath: z.string().describe('Absolute path to the document.'),
      threadId: z
        .string()
        .optional()
        .describe('Optional threadId to focus on.'),
    },
  },
  async ({ filePath, threadId }) => {
    const state = await store.getDocumentState(filePath);
    const thread = threadId
      ? state.threads.find((t) => t.threadId === threadId)
      : undefined;
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              filePath: state.filePath,
              format: state.format,
              revision: state.revision,
              content: state.content,
              focusedThread: thread ?? null,
              activeThreadCount: state.threads.filter((t) => t.status !== 'archived').length,
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// 4. Model-visible tool: reply to a sticky note thread
server.registerTool(
  'workplate_reply_thread',
  {
    title: 'Reply to a WorkPlate sticky note',
    description:
      'Post an AI reply inside a specific color-coded sticky note thread in WorkPlate.',
    inputSchema: {
      filePath: z.string().describe('Absolute path to the document.'),
      threadId: z.string().describe('Target sticky note threadId.'),
      reply: z.string().describe('Concise markdown reply shown inside the sticky note.'),
      model: z
        .string()
        .optional()
        .describe('Human-readable name of the AI model generating this reply (e.g. "Gemini 4 Neon").'),
    },
  },
  async ({ filePath, threadId, reply, model }) => {
    const state = await store.appendMessage(
      filePath,
      threadId,
      'assistant',
      reply,
      undefined,
      undefined,
      model
    );
    return {
      content: [
        {
          type: 'text',
          text: `Replied to sticky note ${threadId} on ${state.fileName} (rev ${state.revision}).`,
        },
      ],
    };
  }
);

// 4b. Model-visible tool: reply to document-level global AI chat
server.registerTool(
  'workplate_reply_global',
  {
    title: 'Reply to WorkPlate document-level global AI chat',
    description:
      'Post an AI reply to the overall document chat at the bottom of the WorkPlate workspace.',
    inputSchema: {
      filePath: z.string().describe('Absolute path to the document.'),
      reply: z.string().describe('Concise markdown reply for the whole-document chat.'),
      model: z
        .string()
        .optional()
        .describe('Human-readable name of the AI model generating this reply.'),
    },
  },
  async ({ filePath, reply, model }) => {
    const state = await store.appendGlobalMessage(filePath, 'assistant', reply, model);
    return {
      content: [
        {
          type: 'text',
          text: `Replied in WorkPlate global chat for ${state.fileName} (rev ${state.revision}).`,
        },
      ],
    };
  }
);

// 5. Model-visible tool: propose/apply a color-coded edit tied to a sticky note
server.registerTool(
  'workplate_propose_edit',
  {
    title: 'Apply a color-coded edit for a WorkPlate sticky note',
    description:
      'Replace an exact snippet in the document on behalf of a sticky note thread. The change is applied live and highlighted in the exact same color as the sticky note so the user can Accept or Revert it.',
    inputSchema: {
      filePath: z.string().describe('Absolute path to the document.'),
      threadId: z.string().describe('Sticky note threadId requesting this edit.'),
      targetQuote: z
        .string()
        .describe('Exact existing text in the document to replace.'),
      newText: z.string().describe('Replacement text.'),
      summary: z
        .string()
        .optional()
        .describe('Short description of what changed.'),
      baseRevision: z
        .number()
        .optional()
        .describe('Optional document revision this edit was computed against.'),
    },
  },
  async ({ filePath, threadId, targetQuote, newText, summary, baseRevision }) => {
    const { state, edit } = await store.proposeEdit(
      filePath,
      threadId,
      targetQuote,
      newText,
      summary,
      baseRevision
    );
    return {
      content: [
        {
          type: 'text',
          text:
            edit.status === 'conflict'
              ? `Conflict detected for edit ${edit.editId} on thread ${threadId}: targetQuote not found in latest content (rev ${state.revision}).`
              : `Applied color-coded edit ${edit.editId} for thread ${threadId} on ${state.fileName} (rev ${state.revision}).`,
        },
      ],
    };
  }
);

// 6. Model-visible tool: list threads on a document
server.registerTool(
  'workplate_list_threads',
  {
    title: 'List WorkPlate sticky notes',
    description: 'List active and archived sticky note threads on a document.',
    inputSchema: {
      filePath: z.string().describe('Absolute path to the document.'),
      includeArchived: z.boolean().optional().default(false),
    },
  },
  async ({ filePath, includeArchived }) => {
    const state = await store.getDocumentState(filePath);
    const threads = includeArchived
      ? state.threads
      : state.threads.filter((t) => t.status !== 'archived');
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(threads, null, 2),
        },
      ],
    };
  }
);

// === APP-ONLY TOOLS (called only by WorkPlate UI) ===

server.registerTool(
  'workplate_app_load_state',
  {
    title: 'Load WorkPlate document state',
    description: 'App-only: load full document content and threads.',
    inputSchema: {
      filePath: z.string(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ filePath }) => {
    const state = await store.getDocumentState(filePath);
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: { state },
    };
  }
);

server.registerTool(
  'workplate_app_list_docs',
  {
    title: 'List WorkPlate documents',
    description: 'App-only: list all tracked WorkPlate documents.',
    inputSchema: {},
    _meta: APP_ONLY_META,
  },
  async () => {
    const docs = await store.listDocuments();
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: { docs },
    };
  }
);

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.hg',
  '.svn',
  'dist',
  'build',
  'bin',
  'obj',
  '.next',
  '.cache',
  '__pycache__',
  '.venv',
  'venv',
]);

function scanWorkspaceFiles(
  rootDir: string,
  query: string,
  maxFiles = 120
): Array<{ name: string; relPath: string; filePath: string; format: string; language?: string; mtimeMs: number }> {
  const results: Array<{
    name: string;
    relPath: string;
    filePath: string;
    format: string;
    language?: string;
    mtimeMs: number;
  }> = [];
  const q = query.trim().toLowerCase();

  function walk(dir: string, depth: number) {
    if (depth > 3 || results.length >= maxFiles * 2) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.env') continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          walk(fullPath, depth + 1);
        }
      } else if (entry.isFile()) {
        const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
        if (q && !relPath.toLowerCase().includes(q) && !entry.name.toLowerCase().includes(q)) {
          continue;
        }
        const ext = path.extname(entry.name).toLowerCase();
        // Skip non-image binary assets (allow svg/png/jpg/jpeg/gif/webp/bmp!)
        if (
          ['.ico', '.mp4', '.mp3', '.wav', '.zip', '.exe', '.dll', '.pdb', '.pdf', '.woff', '.woff2', '.ttf'].includes(
            ext
          )
        ) {
          continue;
        }
        try {
          const stat = fs.statSync(fullPath);
          if (stat.size > 8 * 1024 * 1024) continue;
          const { format, language } = detectFormat(fullPath);
          results.push({
            name: entry.name,
            relPath,
            filePath: fullPath,
            format,
            language,
            mtimeMs: stat.mtimeMs,
          });
        } catch {
          // ignore unreadable file
        }
      }
    }
  }

  walk(rootDir, 0);
  results.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return results.slice(0, maxFiles);
}

server.registerTool(
  'workplate_app_browse_files',
  {
    title: 'Browse workspace files',
    description: 'App-only: list editable files in a workspace directory for quick selection.',
    inputSchema: {
      dirPath: z.string().optional(),
      query: z.string().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ dirPath, query }) => {
    const recent = store.getMostRecentFilePath();
    const fallbackDir =
      (recent && fs.existsSync(path.dirname(recent)) ? path.dirname(recent) : undefined) ||
      process.cwd();
    const resolvedDir =
      dirPath && fs.existsSync(dirPath) && fs.statSync(dirPath).isDirectory()
        ? path.resolve(dirPath)
        : path.resolve(fallbackDir);

    const files = scanWorkspaceFiles(resolvedDir, query ?? '');
    return {
      content: [{ type: 'text', text: `found ${files.length} files` }],
      structuredContent: {
        rootDir: resolvedDir,
        parentDir: path.dirname(resolvedDir),
        files,
      },
    };
  }
);

server.registerTool(
  'workplate_app_save_content',
  {
    title: 'Save document content',
    description: 'App-only: persist edited content to disk and relocate anchors.',
    inputSchema: {
      filePath: z.string(),
      content: z.string(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ filePath, content }) => {
    const state = await store.saveContent(filePath, content);
    return {
      content: [{ type: 'text', text: 'saved' }],
      structuredContent: { state },
    };
  }
);

server.registerTool(
  'workplate_app_create_thread',
  {
    title: 'Create sticky note thread',
    description: 'App-only: create a color-coded sticky note anchored to a selection, blank point, or image coordinate.',
    inputSchema: {
      filePath: z.string(),
      startOffset: z.number(),
      endOffset: z.number(),
      initialPrompt: z.string().optional(),
      title: z.string().optional(),
      color: z
        .enum(['amber', 'sky', 'mint', 'coral', 'lavender', 'teal', 'rose', 'indigo'])
        .optional(),
      xPct: z.number().optional(),
      yPct: z.number().optional(),
      wPct: z.number().optional(),
      hPct: z.number().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ filePath, startOffset, endOffset, initialPrompt, title, color, xPct, yPct, wPct, hPct }) => {
    const { state, thread } = await store.createThread(
      filePath,
      startOffset,
      endOffset,
      initialPrompt,
      color,
      title,
      xPct !== undefined && yPct !== undefined ? { xPct, yPct, wPct, hPct } : undefined
    );
    return {
      content: [{ type: 'text', text: 'created' }],
      structuredContent: { state, thread },
    };
  }
);

server.registerTool(
  'workplate_app_append_message',
  {
    title: 'Append message to sticky note',
    description: 'App-only: append a user message to a sticky note thread.',
    inputSchema: {
      filePath: z.string(),
      threadId: z.string(),
      content: z.string(),
      conversationId: z.string().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ filePath, threadId, content, conversationId }) => {
    const state = await store.appendMessage(
      filePath,
      threadId,
      'user',
      content,
      'thinking',
      conversationId
    );
    return {
      content: [{ type: 'text', text: 'appended' }],
      structuredContent: { state },
    };
  }
);

server.registerTool(
  'workplate_app_update_thread',
  {
    title: 'Update sticky note thread state',
    description: 'App-only: collapse, archive, restore, or recolor a sticky note.',
    inputSchema: {
      filePath: z.string(),
      threadId: z.string(),
      status: z
        .enum(['active', 'thinking', 'modified', 'minimized', 'archived'])
        .optional(),
      color: z
        .enum(['amber', 'sky', 'mint', 'coral', 'lavender', 'teal', 'rose', 'indigo'])
        .optional(),
      conversationId: z.string().optional(),
      model: z.string().optional(),
      title: z.string().optional(),
      hiddenInRail: z.boolean().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ filePath, threadId, status, color, conversationId, model, title, hiddenInRail }) => {
    const state = await store.updateThread(filePath, threadId, {
      status,
      color,
      conversationId,
      model,
      title,
      hiddenInRail,
    });
    return {
      content: [{ type: 'text', text: 'updated' }],
      structuredContent: { state },
    };
  }
);

server.registerTool(
  'workplate_app_append_global_message',
  {
    title: 'Append message to document-level global AI chat',
    description: 'App-only: append a user message to the whole-document AI chat.',
    inputSchema: {
      filePath: z.string(),
      content: z.string(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ filePath, content }) => {
    const state = await store.appendGlobalMessage(filePath, 'user', content);
    return {
      content: [{ type: 'text', text: 'appended' }],
      structuredContent: { state },
    };
  }
);

server.registerTool(
  'workplate_app_save_drawings',
  {
    title: 'Save document drawing annotations',
    description: 'App-only: persist freehand/shape drawing strokes on the document.',
    inputSchema: {
      filePath: z.string(),
      drawings: z.array(
        z.object({
          id: z.string(),
          tool: z.enum(['pen', 'highlighter', 'rect', 'arrow']),
          color: z.enum(['amber', 'sky', 'mint', 'coral', 'lavender', 'teal', 'rose', 'indigo']),
          threadId: z.string().optional(),
          points: z.array(z.object({ x: z.number(), y: z.number() })),
          width: z.number(),
          createdAt: z.string(),
        })
      ),
    },
    _meta: APP_ONLY_META,
  },
  async ({ filePath, drawings }) => {
    const state = await store.saveDrawings(filePath, drawings);
    return {
      content: [{ type: 'text', text: 'saved' }],
      structuredContent: { state },
    };
  }
);

server.registerTool(
  'workplate_app_resolve_edit',
  {
    title: 'Resolve AI edit',
    description: 'App-only: accept or revert an AI edit patch.',
    inputSchema: {
      filePath: z.string(),
      threadId: z.string(),
      editId: z.string(),
      action: z.enum(['accept', 'revert']),
    },
    _meta: APP_ONLY_META,
  },
  async ({ filePath, threadId, editId, action }) => {
    const state = await store.resolveEdit(filePath, threadId, editId, action);
    return {
      content: [{ type: 'text', text: action }],
      structuredContent: { state },
    };
  }
);

server.registerTool(
  'workplate_app_poll_updates',
  {
    title: 'Poll document updates',
    description: 'App-only: check if document revision changed due to background AI edits/replies.',
    inputSchema: {
      filePath: z.string(),
      sinceRevision: z.number(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ filePath, sinceRevision }) => {
    const state = await store.getDocumentState(filePath);
    if (state.revision === sinceRevision) {
      return {
        content: [{ type: 'text', text: 'unchanged' }],
        structuredContent: { changed: false, revision: state.revision },
      };
    }
    return {
      content: [{ type: 'text', text: 'changed' }],
      structuredContent: { changed: true, state },
    };
  }
);

server.registerTool(
  'workplate_app_convert_doc',
  {
    title: 'Convert legacy .doc to editable format',
    description: 'App-only: save a legacy .doc preview as a .docx or .md working copy.',
    inputSchema: {
      filePath: z.string(),
      targetExt: z.enum(['.docx', '.md']),
    },
    _meta: APP_ONLY_META,
  },
  async ({ filePath, targetExt }) => {
    const state = await store.convertLegacyDoc(filePath, targetExt);
    return {
      content: [{ type: 'text', text: 'converted' }],
      structuredContent: { state },
    };
  }
);

server.registerTool(
  'workplate_app_server_caps',
  {
    title: 'Check server-side Antigravity ConversationService availability',
    description: 'App-only: check whether the MCP server can dispatch prompts via ConversationService.',
    inputSchema: {},
    _meta: APP_ONLY_META,
  },
  async () => {
    const hasConversationApi = Boolean(
      process.env.ANTIGRAVITY_LS_ADDRESS && process.env.ANTIGRAVITY_CSRF_TOKEN
    );
    return {
      content: [{ type: 'text', text: hasConversationApi ? 'available' : 'unavailable' }],
      structuredContent: { hasConversationApi },
    };
  }
);

server.registerTool(
  'workplate_app_dispatch_prompt',
  {
    title: 'Dispatch sticky note prompt via ConversationService',
    description:
      'App-only: start a background Antigravity conversation for a sticky note when running in global full-page view.',
    inputSchema: {
      filePath: z.string(),
      threadId: z.string(),
      title: z.string(),
      prompt: z.string(),
      model: z.enum(['flash', 'pro', 'flash_lite']).optional(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ filePath, threadId, title, prompt, model }) => {
    const lsAddress = process.env.ANTIGRAVITY_LS_ADDRESS;
    const csrfToken = process.env.ANTIGRAVITY_CSRF_TOKEN;
    if (!lsAddress || !csrfToken) {
      return {
        content: [{ type: 'text', text: 'ConversationService env vars unavailable' }],
        structuredContent: {
          ok: false,
          error: 'Antigravity ConversationService environment variables are not present in this MCP server process.',
        },
      };
    }

    try {
      const body: Record<string, unknown> = {
        title,
        model: model ?? 'flash',
        tags: ['workplate'],
        prompt: [{ text: prompt }],
      };
      if (process.env.ANTIGRAVITY_PROJECT_ID) {
        body.projectId = process.env.ANTIGRAVITY_PROJECT_ID;
      }
      const resp = await fetch(
        `http://${lsAddress}/product.v1.ConversationService/CreateConversation`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Connect-Protocol-Version': '1',
            'x-antigravity-csrf-token': csrfToken,
          },
          body: JSON.stringify(body),
        }
      );
      if (!resp.ok) {
        const errText = await resp.text();
        return {
          content: [{ type: 'text', text: `HTTP ${resp.status}: ${errText}` }],
          structuredContent: { ok: false, error: `HTTP ${resp.status}: ${errText}` },
        };
      }
      const data = (await resp.json()) as { conversation?: { id?: string } };
      const conversationId = data.conversation?.id;
      if (conversationId) {
        await store.updateThread(filePath, threadId, { conversationId });
      }
      return {
        content: [{ type: 'text', text: 'dispatched' }],
        structuredContent: { ok: true, conversationId: conversationId ?? null },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        content: [{ type: 'text', text: msg }],
        structuredContent: { ok: false, error: msg },
      };
    }
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('WorkPlate MCP server fatal error:', err);
  process.exit(1);
});
