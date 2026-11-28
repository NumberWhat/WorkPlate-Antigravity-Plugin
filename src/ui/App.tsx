import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  App as McpApp,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import {
  Archive,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Cloud,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Highlighter,
  Languages,
  Link2,
  Loader2,
  Map as MapIcon,
  Moon,
  PenTool,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Square,
  StickyNote,
  Sun,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { z } from 'zod';
import type {
  DocumentSummary,
  DrawingStroke,
  DrawTool,
  StickyThread,
  ThreadColorKey,
  WorkPlateDocumentState,
} from '../shared/types.js';
import { PALETTE, PALETTE_ORDER } from '../shared/palette.js';
import {
  WorkPlateEditor,
  type EditorContextMenuInfo,
  type SelectionInfo,
} from './editor.js';
import { DocumentMinimap } from './DocumentMinimap.js';
import { DrawingLayer } from './DrawingLayer.js';
import { ImageCanvas, type ImagePinContextMenu } from './ImageCanvas.js';
import { StickyNoteCard } from './StickyNoteCard.js';
import {
  LocaleContext,
  MESSAGES,
  detectInitialLocale,
  persistLocale,
  type Locale,
} from './i18n.js';

interface WorkspaceFileItem {
  name: string;
  relPath: string;
  filePath: string;
  format: string;
  language?: string;
  mtimeMs: number;
}

function toFileUri(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  if (/^[a-zA-Z]:\//.test(normalized)) {
    return `file:///${encodeURI(normalized)}`;
  }
  return `file://${encodeURI(normalized)}`;
}

function buildParallelPrompt(
  doc: WorkPlateDocumentState,
  thread: StickyThread,
  userText: string,
  locale: Locale
): string {
  const recentHistory = thread.messages
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'AI'}: ${m.content}`)
    .join('\n');

  if (doc.format === 'image') {
    const coordDesc =
      thread.anchor.wPct && thread.anchor.hPct
        ? `regionBox: x=${Math.round(thread.anchor.xPct ?? 0)}%, y=${Math.round(thread.anchor.yPct ?? 0)}%, width=${Math.round(thread.anchor.wPct)}%, height=${Math.round(thread.anchor.hPct)}%`
        : `pinPoint: x=${Math.round(thread.anchor.xPct ?? 0)}%, y=${Math.round(thread.anchor.yPct ?? 0)}%`;
    const instruction =
      locale === 'en'
        ? `Please inspect the image with read_file("${doc.filePath}") (focusing on the coordinates/region above), then call workplate_reply_thread(filePath="${doc.filePath}", threadId="${thread.threadId}", reply, model="<your model name>") to post your reply inside the sticky note. If it is an .svg and the user requests edits, you may also call workplate_propose_edit.`
        : `请使用 read_file("${doc.filePath}") 查看该图片（重点关注上述坐标位置/选区），然后调用 workplate_reply_thread(filePath="${doc.filePath}", threadId="${thread.threadId}", reply, model="<你的模型名称>") 将回复写入便利贴内。如果是 .svg 且用户要求修改代码，也可调用 workplate_propose_edit 定向修改。`;
    return [
      `[WorkPlate Thread]`,
      `filePath: ${doc.filePath}`,
      `format: image (${doc.language ?? 'image'})`,
      `threadId: ${thread.threadId}`,
      `title: ${thread.title ?? ''}`,
      `color: ${thread.color}`,
      coordDesc,
      recentHistory ? `recentThreadHistory:\n${recentHistory}` : '',
      `userInstruction: ${userText}`,
      ``,
      instruction,
    ]
      .filter(Boolean)
      .join('\n');
  }

  const instructions =
    locale === 'en'
      ? [
          `Please handle this sticky-note instruction using the workplate skill:`,
          `- If the user requests a document edit, call workplate_propose_edit(filePath, threadId="${thread.threadId}", targetQuote, newText, summary) for a targeted change, then call workplate_reply_thread(filePath, threadId="${thread.threadId}", reply, model="<your model name>") with a brief summary.`,
          `- If the user only asks a question, call workplate_reply_thread(filePath, threadId="${thread.threadId}", reply, model="<your model name>") directly.`,
        ]
      : [
          `请使用 workplate 技能处理此便利贴指令：`,
          `- 若用户要求修改文档，请调用 workplate_propose_edit(filePath, threadId="${thread.threadId}", targetQuote, newText, summary) 定向修改，再调用 workplate_reply_thread(filePath, threadId="${thread.threadId}", reply, model="<你的模型名称>") 简短回复。`,
          `- 若用户仅提问，请直接调用 workplate_reply_thread(filePath, threadId="${thread.threadId}", reply, model="<你的模型名称>") 回复到便利贴内。`,
        ];

  return [
    `[WorkPlate Thread]`,
    `filePath: ${doc.filePath}`,
    `format: ${doc.format}${doc.language ? ` (${doc.language})` : ''}`,
    `revision: ${doc.revision}`,
    `threadId: ${thread.threadId}`,
    `color: ${thread.color}`,
    `anchorLines: L${thread.anchor.startLine}-L${thread.anchor.endLine}`,
    `anchorQuote:`,
    '```',
    thread.anchor.exactQuote,
    '```',
    recentHistory ? `recentThreadHistory:\n${recentHistory}` : '',
    `userInstruction: ${userText}`,
    ``,
    ...instructions,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildGlobalPrompt(
  doc: WorkPlateDocumentState,
  userText: string,
  locale: Locale
): string {
  const recent = (doc.globalMessages ?? [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'AI'}: ${m.content}`)
    .join('\n');

  const readHint =
    doc.format === 'image'
      ? locale === 'en'
        ? `- First call read_file("${doc.filePath}") to inspect the full image before answering.`
        : `- 请先调用 read_file("${doc.filePath}") 查看完整图片内容，再结合图片整体进行回答。`
      : locale === 'en'
        ? `- Call workplate_get_document(filePath="${doc.filePath}") if you need the full document content.`
        : `- 如需读取完整内容，请调用 workplate_get_document(filePath="${doc.filePath}")。`;

  const footer =
    locale === 'en'
      ? [
          `Please answer the user's question from a whole-document perspective using the workplate skill:`,
          readHint,
          `- Call workplate_reply_global(filePath="${doc.filePath}", reply, model="<your model name>") to post your reply in the global AI chat panel.`,
        ]
      : [
          `请使用 workplate 技能从整体视角回答用户问题：`,
          readHint,
          `- 请调用 workplate_reply_global(filePath="${doc.filePath}", reply, model="<你的模型名称>") 将回复写入右侧工作台底部的整体 AI 对话框。`,
        ];

  return [
    `[WorkPlate Global]`,
    `filePath: ${doc.filePath}`,
    `format: ${doc.format}${doc.language ? ` (${doc.language})` : ''}`,
    `revision: ${doc.revision}`,
    recent ? `recentGlobalHistory:\n${recent}` : '',
    `userInstruction: ${userText}`,
    ``,
    ...footer,
  ]
    .filter(Boolean)
    .join('\n');
}

export const App: React.FC = () => {
  const appRef = useRef<McpApp | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const inFlightPollRef = useRef(false);

  const [locale, setLocaleState] = useState<Locale>(() => detectInitialLocale());
  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    persistLocale(next);
  }, []);
  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: Locale = prev === 'zh' ? 'en' : 'zh';
      persistLocale(next);
      return next;
    });
  }, []);
  const t = MESSAGES[locale];

  const [connected, setConnected] = useState(false);
  const [hostCanSendMessage, setHostCanSendMessage] = useState(false);
  const [serverCanDispatch, setServerCanDispatch] = useState(false);
  const [dispatchModel, setDispatchModel] = useState<'flash' | 'pro' | 'flash_lite'>('flash');
  const canSendMessage = hostCanSendMessage || serverCanDispatch;

  const activeModelLabel = hostCanSendMessage
    ? t.modelCurrent
    : serverCanDispatch
      ? dispatchModel === 'pro'
        ? 'Pro'
        : dispatchModel === 'flash_lite'
          ? 'Flash Lite'
          : 'Flash'
      : t.modelDisconnected;
  const [viewMode, setViewMode] = useState<'document' | 'library'>('library');
  const [doc, setDoc] = useState<WorkPlateDocumentState | null>(null);
  const [docs, setDocs] = useState<DocumentSummary[]>([]);
  const [workspaceDir, setWorkspaceDir] = useState('');
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFileItem[]>([]);
  const [fileFilter, setFileFilter] = useState('');
  const [openPathInput, setOpenPathInput] = useState('');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');

  const [selection, setSelection] = useState<SelectionInfo | null>(null);
  const [focusedThreadId, setFocusedThreadId] = useState<string | null>(null);
  const [hoveredThreadId, setHoveredThreadId] = useState<string | null>(null);
  const [scrollToOffset, setScrollToOffset] = useState<number | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveQuery, setArchiveQuery] = useState('');

  // Drawing mode & canvas scroll sync
  const [drawMode, setDrawMode] = useState(false);
  const [drawTool, setDrawTool] = useState<DrawTool>('pen');
  const [drawColor, setDrawColor] = useState<ThreadColorKey>('amber');
  const [linkDrawToFocused, setLinkDrawToFocused] = useState(true);
  const [editorScroll, setEditorScroll] = useState({ left: 0, top: 0 });

  // Right-click context menu (supports both text editor and image canvas!)
  const [ctxMenu, setCtxMenu] = useState<EditorContextMenuInfo | null>(null);
  const [imgCtxMenu, setImgCtxMenu] = useState<ImagePinContextMenu | null>(null);
  const [ctxTitle, setCtxTitle] = useState('');

  // Rail ergonomics: resizable width + focus/accordion mode + title search
  const [railWidth, setRailWidth] = useState(356);
  const [resizingRail, setResizingRail] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [noteSearch, setNoteSearch] = useState('');

  // Day/Night theme toggle
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() =>
    window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  );
  const userOverrodeThemeRef = useRef(false);

  // Document minimap hover & pin state
  const [minimapHover, setMinimapHover] = useState(false);
  const [minimapPinned, setMinimapPinned] = useState(false);
  const minimapHideTimerRef = useRef<number | null>(null);

  // Bottom whole-document global AI chat
  const [globalChatOpen, setGlobalChatOpen] = useState(false);
  const [globalDraft, setGlobalDraft] = useState('');
  const [globalSending, setGlobalSending] = useState(false);

  // Refs for scrolling & focusing right-side sticky notes when clicked from document
  const noteCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const noteInputRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  const applyTheme = useCallback((next: 'light' | 'dark') => {
    setThemeMode(next);
    document.documentElement.setAttribute('data-theme', next);
    applyDocumentTheme(next);
  }, []);

  const handleGutterHover = useCallback((hovering: boolean) => {
    if (minimapHideTimerRef.current !== null) {
      window.clearTimeout(minimapHideTimerRef.current);
      minimapHideTimerRef.current = null;
    }
    if (hovering) {
      setMinimapHover(true);
    } else {
      minimapHideTimerRef.current = window.setTimeout(() => {
        setMinimapHover(false);
      }, 220);
    }
  }, []);

  useEffect(() => {
    if (!resizingRail) return;
    const onMove = (e: MouseEvent) => {
      const next = Math.max(240, Math.min(window.innerWidth * 0.65, window.innerWidth - e.clientX));
      setRailWidth(Math.round(next));
    };
    const onUp = () => setResizingRail(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizingRail]);

  const callTool = useCallback(async (name: string, args: Record<string, unknown>) => {
    const client = appRef.current;
    if (!client) throw new Error('MCP App not connected');
    const result = await client.callServerTool({ name, arguments: args });
    return (result.structuredContent ?? {}) as Record<string, unknown>;
  }, []);

  const loadDocument = useCallback(
    async (filePath: string, focusTid?: string | null) => {
      const res = await callTool('workplate_app_load_state', { filePath });
      if (res.state) {
        setDoc(res.state as WorkPlateDocumentState);
        setViewMode('document');
        if (focusTid) setFocusedThreadId(focusTid);
      }
    },
    [callTool]
  );

  const browseWorkspace = useCallback(
    async (dirPath?: string, query?: string) => {
      try {
        const res = await callTool('workplate_app_browse_files', {
          ...(dirPath ? { dirPath } : {}),
          ...(query ? { query } : {}),
        });
        if (typeof res.rootDir === 'string') setWorkspaceDir(res.rootDir);
        if (Array.isArray(res.files)) {
          setWorkspaceFiles(res.files as WorkspaceFileItem[]);
        }
      } catch {
        // ignore browse error
      }
    },
    [callTool]
  );

  const loadLibrary = useCallback(async () => {
    const res = await callTool('workplate_app_list_docs', {});
    if (Array.isArray(res.docs)) {
      setDocs(res.docs as DocumentSummary[]);
    }
    setViewMode('library');
    void browseWorkspace(workspaceDir || undefined, fileFilter || undefined);
  }, [callTool, browseWorkspace, workspaceDir, fileFilter]);

  const handleOpenInNativeFileView = async () => {
    if (!doc || !appRef.current) return;
    try {
      await appRef.current.request(
        {
          method: 'com.google.antigravity/toggle-aux-pane',
          params: {
            tabType: 'fileView',
            uri: toFileUri(doc.filePath),
          },
        },
        z.object({ isError: z.boolean().optional() }).passthrough()
      );
    } catch {
      // Host may not support toggle-aux-pane on this surface
    }
  };

  // Connect MCP App SDK
  useEffect(() => {
    const client = new McpApp({ name: 'WorkPlate', version: '0.1.0' }, {});
    appRef.current = client;

    client.onhostcontextchanged = (ctx) => {
      if (ctx.theme && !userOverrodeThemeRef.current) {
        const t = ctx.theme === 'dark' ? 'dark' : 'light';
        setThemeMode(t);
        document.documentElement.setAttribute('data-theme', t);
        applyDocumentTheme(ctx.theme);
      }
      if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    };

    client.ontoolresult = (result) => {
      const sc = (result.structuredContent ?? {}) as Record<string, unknown>;
      if (sc.mode === 'document') {
        if (sc.state) {
          setDoc(sc.state as WorkPlateDocumentState);
          setViewMode('document');
          if (typeof sc.focusThreadId === 'string') {
            setFocusedThreadId(sc.focusThreadId);
          }
        } else if (typeof sc.filePath === 'string') {
          void loadDocument(
            sc.filePath,
            typeof sc.focusThreadId === 'string' ? sc.focusThreadId : null
          );
        }
      } else if (sc.mode === 'library') {
        if (Array.isArray(sc.docs)) {
          setDocs(sc.docs as DocumentSummary[]);
        }
        setViewMode('library');
        void browseWorkspace();
      }
    };

    void client.connect().then(async () => {
      setConnected(true);
      const ctx = client.getHostContext();
      if (ctx?.theme && !userOverrodeThemeRef.current) {
        const t = ctx.theme === 'dark' ? 'dark' : 'light';
        setThemeMode(t);
        document.documentElement.setAttribute('data-theme', t);
        applyDocumentTheme(ctx.theme);
      }
      if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
      const caps = client.getHostCapabilities() as Record<string, unknown> | undefined;
      const hasHostMsg = Boolean(caps && 'message' in caps && caps.message);
      setHostCanSendMessage(hasHostMsg);
      if (!hasHostMsg) {
        try {
          const res = await client.callServerTool({
            name: 'workplate_app_server_caps',
            arguments: {},
          });
          const sc = (res.structuredContent ?? {}) as Record<string, unknown>;
          setServerCanDispatch(Boolean(sc.hasConversationApi));
        } catch {
          setServerCanDispatch(false);
        }
      }
    });
  }, [loadDocument]);

  // Poll for background parallel AI replies & edits
  useEffect(() => {
    if (!connected || viewMode !== 'document' || !doc) return;
    const hasThinking =
      doc.threads.some((t) => t.status === 'thinking') || Boolean(doc.globalThinking);
    const intervalMs = hasThinking ? 2200 : 6000;

    const timer = window.setInterval(async () => {
      if (inFlightPollRef.current || saveTimerRef.current !== null) return;
      inFlightPollRef.current = true;
      try {
        const res = await callTool('workplate_app_poll_updates', {
          filePath: doc.filePath,
          sinceRevision: doc.revision,
        });
        if (res.changed && res.state) {
          setDoc(res.state as WorkPlateDocumentState);
        }
      } catch {
        // ignore transient poll errors
      } finally {
        inFlightPollRef.current = false;
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [connected, viewMode, doc?.filePath, doc?.revision, doc?.threads, callTool]);

  const handleEditorChange = useCallback(
    (newContent: string) => {
      if (!doc) return;
      setDoc((prev) => (prev ? { ...prev, content: newContent } : prev));
      setSaveStatus('saving');

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      const targetPath = doc.filePath;
      saveTimerRef.current = window.setTimeout(async () => {
        saveTimerRef.current = null;
        try {
          const res = await callTool('workplate_app_save_content', {
            filePath: targetPath,
            content: newContent,
          });
          if (res.state) {
            setDoc(res.state as WorkPlateDocumentState);
          }
          setSaveStatus('saved');
        } catch {
          setSaveStatus('error');
        }
      }, 350);
    },
    [doc, callTool]
  );

  const handleCreateStickyNote = async (
    range?: { from: number; to: number },
    customTitle?: string,
    imageCoords?: { xPct: number; yPct: number; wPct?: number; hPct?: number }
  ) => {
    const target =
      range ?? (selection ? { from: selection.from, to: selection.to } : imageCoords ? { from: 0, to: 0 } : null);
    if (!doc || !target) return;
    const res = await callTool('workplate_app_create_thread', {
      filePath: doc.filePath,
      startOffset: target.from,
      endOffset: target.to,
      ...(customTitle ? { title: customTitle } : {}),
      ...(imageCoords ?? {}),
    });
    if (res.state) {
      const next = res.state as WorkPlateDocumentState;
      setDoc((prev) => ({ ...next, imageDataUrl: next.imageDataUrl ?? prev?.imageDataUrl }));
    }
    if (res.thread) {
      const created = res.thread as StickyThread;
      setFocusedThreadId(created.threadId);
      setDrawColor(created.color);
      window.setTimeout(() => {
        noteCardRefs.current[created.threadId]?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        });
        noteInputRefs.current[created.threadId]?.focus();
      }, 60);
    }
    setSelection(null);
    setCtxMenu(null);
    setImgCtxMenu(null);
  };

  const handleJumpToThreadChat = useCallback(
    async (threadId: string) => {
      if (!doc) return;
      const target = doc.threads.find((t) => t.threadId === threadId);
      if (!target) return;
      if (target.status === 'minimized' || target.hiddenInRail) {
        const res = await callTool('workplate_app_update_thread', {
          filePath: doc.filePath,
          threadId,
          status: target.status === 'minimized' ? 'active' : target.status,
          hiddenInRail: false,
        });
        if (res.state) setDoc(res.state as WorkPlateDocumentState);
      }
      setFocusedThreadId(threadId);
      setDrawColor(target.color);
      window.setTimeout(() => {
        noteCardRefs.current[threadId]?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        });
        noteInputRefs.current[threadId]?.focus();
      }, 60);
    },
    [doc, callTool]
  );

  const handleSendGlobalMessage = async () => {
    const text = globalDraft.trim();
    if (!doc || !appRef.current || !text || globalSending) return;
    setGlobalDraft('');
    setGlobalChatOpen(true);
    setGlobalSending(true);
    try {
      const res = await callTool('workplate_app_append_global_message', {
        filePath: doc.filePath,
        content: text,
      });
      const latestDoc = (res.state as WorkPlateDocumentState) ?? doc;
      setDoc(latestDoc);

      const prompt = buildGlobalPrompt(latestDoc, text, locale);
      if (hostCanSendMessage) {
        try {
          await (appRef.current.sendMessage as (
            params: Record<string, unknown>
          ) => Promise<Record<string, unknown>>)({
            role: 'user',
            content: [{ type: 'text', text: prompt }],
            _meta: { 'com.google.antigravity/message': { target: 'new' } },
          });
        } catch {
          await appRef.current.sendMessage({
            role: 'user',
            content: [{ type: 'text', text: prompt }],
          });
        }
      } else if (serverCanDispatch) {
        await callTool('workplate_app_dispatch_prompt', {
          filePath: latestDoc.filePath,
          threadId: 'global',
          title: t.globalConvTitle(latestDoc.fileName),
          prompt,
          model: dispatchModel,
        });
      }
    } finally {
      setGlobalSending(false);
    }
  };

  const handleSaveDrawings = useCallback(
    async (nextDrawings: DrawingStroke[]) => {
      if (!doc) return;
      setDoc((prev) => (prev ? { ...prev, drawings: nextDrawings } : prev));
      try {
        const res = await callTool('workplate_app_save_drawings', {
          filePath: doc.filePath,
          drawings: nextDrawings,
        });
        if (res.state) setDoc(res.state as WorkPlateDocumentState);
      } catch {
        // ignore transient error
      }
    },
    [doc, callTool]
  );

  const handleSendThreadMessage = async (thread: StickyThread, text: string) => {
    if (!doc || !appRef.current) return;
    // 1. Persist user message & set thinking status
    const res = await callTool('workplate_app_append_message', {
      filePath: doc.filePath,
      threadId: thread.threadId,
      content: text,
    });
    const latestDoc = (res.state as WorkPlateDocumentState) ?? doc;
    setDoc(latestDoc);

    // 2. Dispatch parallel background conversation inside Antigravity
    const prompt = buildParallelPrompt(latestDoc, thread, text, locale);
    if (hostCanSendMessage) {
      try {
        const sendRes = await (appRef.current.sendMessage as (
          params: Record<string, unknown>
        ) => Promise<Record<string, unknown>>)({
          role: 'user',
          content: [{ type: 'text', text: prompt }],
          _meta: {
            'com.google.antigravity/message': {
              target: 'new',
            },
          },
        });
        const meta = sendRes?._meta as Record<string, Record<string, string>> | undefined;
        const convId = meta?.['com.google.antigravity/message']?.conversationId;
        if (convId) {
          await callTool('workplate_app_update_thread', {
            filePath: latestDoc.filePath,
            threadId: thread.threadId,
            conversationId: convId,
          });
        }
      } catch {
        // Fallback: send to current conversation if target:new is unavailable
        await appRef.current.sendMessage({
          role: 'user',
          content: [{ type: 'text', text: prompt }],
        });
      }
    } else if (serverCanDispatch) {
      const dispatchRes = await callTool('workplate_app_dispatch_prompt', {
        filePath: latestDoc.filePath,
        threadId: thread.threadId,
        title: `WorkPlate: ${latestDoc.fileName} (L${thread.anchor.startLine})`,
        prompt,
        model: dispatchModel,
      });
      await callTool('workplate_app_update_thread', {
        filePath: latestDoc.filePath,
        threadId: thread.threadId,
        model: activeModelLabel,
        status: dispatchRes.ok ? 'thinking' : 'active',
      });
    }
  };

  const handleUpdateThread = async (
    threadId: string,
    patch: {
      status?: StickyThread['status'];
      color?: ThreadColorKey;
      title?: string;
      hiddenInRail?: boolean;
    }
  ) => {
    if (!doc) return;
    const res = await callTool('workplate_app_update_thread', {
      filePath: doc.filePath,
      threadId,
      ...patch,
    });
    if (res.state) {
      const next = res.state as WorkPlateDocumentState;
      setDoc((prev) => ({ ...next, imageDataUrl: next.imageDataUrl ?? prev?.imageDataUrl }));
    }
  };

  const handleResolveEdit = async (
    threadId: string,
    editId: string,
    action: 'accept' | 'revert'
  ) => {
    if (!doc) return;
    const res = await callTool('workplate_app_resolve_edit', {
      filePath: doc.filePath,
      threadId,
      editId,
      action,
    });
    if (res.state) setDoc(res.state as WorkPlateDocumentState);
  };

  const handleConvertLegacyDoc = async (targetExt: '.docx' | '.md') => {
    if (!doc) return;
    const res = await callTool('workplate_app_convert_doc', {
      filePath: doc.filePath,
      targetExt,
    });
    if (res.state) setDoc(res.state as WorkPlateDocumentState);
  };

  const activeThreads = (doc?.threads ?? []).filter((t) => t.status !== 'archived');
  const closedRailThreads = activeThreads.filter((t) => Boolean(t.hiddenInRail));
  const noteSearchTerm = noteSearch.trim().toLowerCase();
  const visibleRailThreads = activeThreads.filter((t) => {
    if (t.hiddenInRail) return false;
    if (!noteSearchTerm) return true;
    const title = (t.title ?? '').toLowerCase();
    const quote = t.anchor.exactQuote.toLowerCase();
    return title.includes(noteSearchTerm) || quote.includes(noteSearchTerm);
  });
  const archivedThreads = (doc?.threads ?? []).filter((t) => t.status === 'archived');
  const filteredArchived = archivedThreads.filter((t) => {
    if (!archiveQuery.trim()) return true;
    const q = archiveQuery.toLowerCase();
    return (
      t.anchor.exactQuote.toLowerCase().includes(q) ||
      t.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  });

  return (
    <LocaleContext.Provider value={{ locale, setLocale, toggleLocale, t }}>
    <div
      className="wp-shell"
      onClick={() => {
        if (ctxMenu) setCtxMenu(null);
        if (imgCtxMenu) setImgCtxMenu(null);
      }}
    >
      {/* Google Docs Material 3 Two-Tier Header + Pill Toolbar */}
      <header className="wp-gdocs-top">
        <div className="wp-gdocs-row1">
          <div className="wp-gdocs-identity">
            <button
              className="wp-gdocs-logo"
              onClick={() => void loadLibrary()}
              title={t.backToLibraryTitle}
            >
              <FileText size={18} />
            </button>

            <div className="wp-gdocs-title-stack">
              <div className="wp-gdocs-title-line">
                <span
                  className="wp-gdocs-title"
                  title={doc ? doc.filePath : t.libraryTitle}
                >
                  {viewMode === 'document' && doc ? doc.fileName : t.libraryTitle}
                </span>
                {viewMode === 'document' && doc && (
                  <>
                    <span className="wp-badge">
                      {doc.format === 'code' ? doc.language ?? 'code' : doc.format}
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 11.5,
                        color: 'var(--md-on-surface-muted)',
                      }}
                      title={t.autoSaveTitle}
                    >
                      <Cloud size={14} />
                      <span>
                        {saveStatus === 'saving'
                          ? t.saving
                          : saveStatus === 'error'
                            ? t.saveError
                            : t.savedRev(doc.revision)}
                      </span>
                    </span>
                  </>
                )}
              </div>

              {viewMode === 'document' && doc && (
                <div className="wp-gdocs-menus">
                  <button className="wp-gdocs-menu-btn" onClick={() => void loadLibrary()}>
                    {t.menuFile}
                  </button>
                  <button
                    className="wp-gdocs-menu-btn"
                    onClick={() =>
                      void handleCreateStickyNote(
                        selection
                          ? { from: selection.from, to: selection.to }
                          : { from: 0, to: 0 }
                      )
                    }
                  >
                    {t.menuInsertNote}
                  </button>
                  <button
                    className="wp-gdocs-menu-btn"
                    onClick={() => setMinimapPinned((v) => !v)}
                  >
                    {t.menuMinimap}
                  </button>
                  <button
                    className="wp-gdocs-menu-btn"
                    onClick={() => setDrawMode((v) => !v)}
                  >
                    {t.menuDraw}
                  </button>
                  <button
                    className="wp-gdocs-menu-btn"
                    onClick={() => setArchiveOpen(true)}
                  >
                    {t.menuArchive(archivedThreads.length)}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="wp-header-actions">
            {hostCanSendMessage ? (
              <span
                className="wp-badge"
                title={t.modelFollowTooltip}
              >
                <Sparkles size={11} />
                <span>{t.modelCurrent}</span>
              </span>
            ) : serverCanDispatch ? (
              <label
                className="wp-badge"
                style={{ gap: 4, padding: '2px 8px' }}
                title={t.modelTierTooltip}
              >
                <Sparkles size={11} />
                <select
                  value={dispatchModel}
                  onChange={(e) =>
                    setDispatchModel(e.target.value as 'flash' | 'pro' | 'flash_lite')
                  }
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'inherit',
                    fontSize: 11,
                    fontWeight: 600,
                    outline: 'none',
                    cursor: 'pointer',
                  }}
                >
                  <option value="flash">Flash</option>
                  <option value="pro">Pro</option>
                  <option value="flash_lite">Flash Lite</option>
                </select>
              </label>
            ) : null}

            <button
              className="wp-btn wp-btn-ghost"
              style={{ padding: '4px 8px', gap: 4, fontSize: 11.5, fontWeight: 600 }}
              onClick={toggleLocale}
              title={t.switchLangTooltip}
            >
              <Languages size={14} />
              <span>{t.langSwitchLabel}</span>
            </button>

            <button
              className="wp-btn wp-btn-ghost"
              onClick={() => {
                userOverrodeThemeRef.current = true;
                applyTheme(themeMode === 'dark' ? 'light' : 'dark');
              }}
              title={themeMode === 'dark' ? t.switchToLight : t.switchToDark}
            >
              {themeMode === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            {viewMode === 'document' && doc && (
              <button
                className="wp-btn wp-btn-ghost"
                onClick={() => setArchiveOpen(true)}
                title={t.viewArchiveTooltip(archivedThreads.length)}
              >
                <Archive size={15} />
              </button>
            )}

            {viewMode === 'document' && doc && hostCanSendMessage && (
              <button
                className="wp-btn"
                onClick={() => void handleOpenInNativeFileView()}
                title={t.nativeViewTooltip}
              >
                <ExternalLink size={13} />
                <span>{t.nativeView}</span>
              </button>
            )}

            <button
              className="wp-btn wp-btn-primary"
              onClick={() => void loadLibrary()}
              title={t.switchFileTooltip}
            >
              <FolderOpen size={13} />
              <span>{t.switchFile}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Google Docs Signature Rounded Pill Toolbar */}
        {viewMode === 'document' && doc && (
          <div className="wp-gdocs-pillbar">
            <div className="wp-pill-search">
              <Search size={12} style={{ color: 'var(--md-on-surface-muted)', flexShrink: 0 }} />
              <input
                placeholder={t.searchNotesPlaceholder}
                value={noteSearch}
                onChange={(e) => setNoteSearch(e.target.value)}
              />
              {noteSearch && (
                <button
                  className="wp-btn wp-btn-ghost"
                  style={{ width: 18, height: 18, padding: 0 }}
                  onClick={() => setNoteSearch('')}
                  title={t.clearSearch}
                >
                  <X size={11} />
                </button>
              )}
            </div>

            <div className="wp-pill-divider" />

            <button
              className={`wp-btn ${drawMode ? 'wp-btn-primary' : ''}`}
              style={{ padding: '4px 10px' }}
              onClick={() => setDrawMode((v) => !v)}
              title={t.drawToggleTooltip}
            >
              <PenTool size={12} />
              <span>{drawMode ? t.drawExit : t.drawEnter}</span>
            </button>

            <button
              className={`wp-btn ${minimapPinned ? 'wp-btn-primary' : ''}`}
              style={{ padding: '4px 10px' }}
              onClick={() => setMinimapPinned((v) => !v)}
              title={t.minimapPinTooltip}
            >
              <MapIcon size={12} />
              <span>{t.minimap}</span>
            </button>

            <button
              className={`wp-btn ${focusMode ? 'wp-btn-primary' : ''}`}
              style={{ padding: '4px 10px' }}
              onClick={() => setFocusMode((v) => !v)}
              title={t.focusModeTooltip}
            >
              <span>{focusMode ? t.focusModeOn : t.focusModeOff}</span>
            </button>

            {closedRailThreads.length > 0 && (
              <>
                <div className="wp-pill-divider" />
                <button
                  className="wp-btn"
                  style={{ padding: '4px 10px' }}
                  onClick={() => {
                    for (const th of closedRailThreads) {
                      void handleUpdateThread(th.threadId, { hiddenInRail: false });
                    }
                  }}
                  title={t.showClosedTooltip}
                >
                  <Eye size={12} />
                  <span>{t.showClosed(closedRailThreads.length)}</span>
                </button>
              </>
            )}
          </div>
        )}
      </header>

      {/* Legacy .doc notice banner */}
      {viewMode === 'document' && doc?.notice && (
        <div className="wp-notice">
          <span>{doc.notice}</span>
          {doc.format === 'doc_readonly' && (
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <button className="wp-btn" onClick={() => void handleConvertLegacyDoc('.docx')}>
                {t.saveAsDocx}
              </button>
              <button className="wp-btn" onClick={() => void handleConvertLegacyDoc('.md')}>
                {t.saveAsMd}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Content */}
      {viewMode === 'library' || !doc ? (
        <div className="wp-library">
          <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>{t.openLocalTitle}</h3>
          <div className="wp-open-path-row">
            <input
              className="wp-input"
              placeholder={t.openPathPlaceholder}
              value={openPathInput}
              onChange={(e) => setOpenPathInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && openPathInput.trim()) {
                  void loadDocument(openPathInput.trim());
                }
              }}
            />
            <button
              className="wp-btn wp-btn-primary"
              disabled={!openPathInput.trim()}
              onClick={() => void loadDocument(openPathInput.trim())}
            >
              {t.openFile}
            </button>
          </div>

          <h4 style={{ margin: '18px 0 10px', fontSize: 13, color: 'var(--wp-text-secondary)' }}>
            {t.recentDocs(docs.length)}
          </h4>
          {docs.length === 0 ? (
            <div className="wp-empty-rail">
              {t.noRecentDocs}
            </div>
          ) : (
            docs.map((item) => (
              <div
                key={item.docId}
                className="wp-doc-card"
                onClick={() => void loadDocument(item.filePath)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <FileText size={16} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>{item.fileName}</div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--wp-text-secondary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.filePath}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <span className="wp-badge">{t.activeNotesBadge(item.activeThreadCount)}</span>
                  {item.archivedThreadCount > 0 && (
                    <span className="wp-badge">{t.archivedNotesBadge(item.archivedThreadCount)}</span>
                  )}
                </div>
              </div>
            ))
          )}

          {/* Workspace Quick File Picker */}
          <div style={{ marginTop: 22 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 8,
              }}
            >
              <h4 style={{ margin: 0, fontSize: 13, color: 'var(--wp-text-secondary)' }}>
                {t.workspaceFilesTitle(workspaceFiles.length)}
              </h4>
              {workspaceDir && (
                <span
                  style={{
                    fontSize: 11.5,
                    color: 'var(--wp-text-tertiary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: 360,
                  }}
                  title={workspaceDir}
                >
                  {workspaceDir}
                </span>
              )}
            </div>
            <div className="wp-open-path-row" style={{ marginBottom: 10 }}>
              <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                <Search
                  size={13}
                  style={{
                    position: 'absolute',
                    left: 9,
                    color: 'var(--wp-text-tertiary)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  className="wp-input"
                  style={{ paddingLeft: 28, width: '100%' }}
                  placeholder={t.workspaceSearchPlaceholder}
                  value={fileFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFileFilter(val);
                    void browseWorkspace(workspaceDir || undefined, val);
                  }}
                />
              </div>
              <button
                className="wp-btn"
                onClick={() => void browseWorkspace(workspaceDir || undefined, fileFilter)}
              >
                {t.refreshList}
              </button>
            </div>
            {workspaceFiles.length === 0 ? (
              <div className="wp-empty-rail">{t.noWorkspaceFiles}</div>
            ) : (
              workspaceFiles.map((f) => (
                <div
                  key={f.filePath}
                  className="wp-doc-card"
                  style={{ padding: '8px 12px', marginBottom: 6 }}
                  onClick={() => void loadDocument(f.filePath)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <FileText size={14} />
                    <span
                      style={{
                        fontWeight: 500,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {f.relPath}
                    </span>
                  </div>
                  <span className="wp-badge">
                    {f.format === 'code' ? f.language ?? 'code' : f.format}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="wp-workspace">
          {/* Document Editor Pane */}
          <div className="wp-editor-pane">
            {drawMode && (
              <div className="wp-draw-toolbar">
                <div className="wp-draw-group">
                  <button
                    className={`wp-btn ${drawTool === 'pen' ? 'wp-btn-primary' : ''}`}
                    style={{ padding: '3px 8px' }}
                    onClick={() => setDrawTool('pen')}
                    title={t.toolPenTitle}
                  >
                    <PenTool size={12} /> {t.toolPen}
                  </button>
                  <button
                    className={`wp-btn ${drawTool === 'highlighter' ? 'wp-btn-primary' : ''}`}
                    style={{ padding: '3px 8px' }}
                    onClick={() => setDrawTool('highlighter')}
                    title={t.toolHighlighterTitle}
                  >
                    <Highlighter size={12} /> {t.toolHighlighter}
                  </button>
                  <button
                    className={`wp-btn ${drawTool === 'rect' ? 'wp-btn-primary' : ''}`}
                    style={{ padding: '3px 8px' }}
                    onClick={() => setDrawTool('rect')}
                    title={t.toolRectTitle}
                  >
                    <Square size={12} /> {t.toolRect}
                  </button>
                  <button
                    className={`wp-btn ${drawTool === 'arrow' ? 'wp-btn-primary' : ''}`}
                    style={{ padding: '3px 8px' }}
                    onClick={() => setDrawTool('arrow')}
                    title={t.toolArrowTitle}
                  >
                    <ArrowUpRight size={12} /> {t.toolArrow}
                  </button>
                </div>

                <div className="wp-draw-group">
                  {PALETTE_ORDER.map((c) => (
                    <span
                      key={c}
                      className="wp-color-dot"
                      style={{
                        width: 14,
                        height: 14,
                        background: PALETTE[c].accent,
                        outline: c === drawColor ? '2px solid var(--wp-text)' : 'none',
                        outlineOffset: 1,
                      }}
                      title={t.palette[c]}
                      onClick={() => setDrawColor(c)}
                    />
                  ))}
                </div>

                <div className="wp-draw-group">
                  <button
                    className={`wp-btn ${linkDrawToFocused && focusedThreadId ? 'wp-btn-primary' : ''}`}
                    style={{ padding: '3px 8px' }}
                    onClick={() => setLinkDrawToFocused((v) => !v)}
                    title={t.linkDrawTooltip}
                  >
                    <Link2 size={12} />
                    <span>{linkDrawToFocused && focusedThreadId ? t.linkDrawLinked : t.linkDrawStandalone}</span>
                  </button>
                  <button
                    className="wp-btn"
                    style={{ padding: '3px 7px' }}
                    disabled={!(doc.drawings && doc.drawings.length > 0)}
                    onClick={() => {
                      const list = doc.drawings ?? [];
                      if (list.length > 0) void handleSaveDrawings(list.slice(0, -1));
                    }}
                    title={t.undoStroke}
                  >
                    <Undo2 size={12} />
                  </button>
                  <button
                    className="wp-btn"
                    style={{ padding: '3px 7px' }}
                    disabled={!(doc.drawings && doc.drawings.length > 0)}
                    onClick={() => void handleSaveDrawings([])}
                    title={t.clearStrokes}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            )}

            {selection && !drawMode && (
              <div className="wp-selection-bar">
                <span className="wp-selection-preview">
                  {t.selectedChars(
                    selection.text.length,
                    selection.text.slice(0, 60),
                    selection.text.length > 60
                  )}
                </span>
                <button
                  className="wp-btn wp-btn-primary"
                  onClick={() => void handleCreateStickyNote()}
                >
                  <Plus size={13} />
                  <span>{t.addStickyNote}</span>
                </button>
              </div>
            )}

            <div className="wp-editor-stage">
              {doc.format === 'image' ? (
                <ImageCanvas
                  imageDataUrl={doc.imageDataUrl}
                  fileName={doc.fileName}
                  threads={doc.threads}
                  focusedThreadId={focusedThreadId}
                  hoveredThreadId={hoveredThreadId}
                  drawMode={drawMode}
                  onClickThreadPin={(tid) => void handleJumpToThreadChat(tid)}
                  onCreateRegionPin={(coords) =>
                    void handleCreateStickyNote({ from: 0, to: 0 }, undefined, coords)
                  }
                  onImageContextMenu={(info) => {
                    setCtxMenu(null);
                    setImgCtxMenu(info);
                  }}
                  onScrollChange={(left, top) => setEditorScroll({ left, top })}
                />
              ) : (
                <>
                  <WorkPlateEditor
                    content={doc.content}
                    revision={doc.revision}
                    format={doc.format}
                    language={doc.language}
                    readOnly={doc.format === 'doc_readonly'}
                    locale={locale}
                    threads={doc.threads}
                    focusedThreadId={focusedThreadId}
                    hoveredThreadId={hoveredThreadId}
                    scrollToOffset={scrollToOffset}
                    onChange={handleEditorChange}
                    onSelectionChange={setSelection}
                    onClickThreadMark={(tid) => void handleJumpToThreadChat(tid)}
                    onEditorContextMenu={(info) => {
                      setImgCtxMenu(null);
                      setCtxMenu(info);
                    }}
                    onScrollChange={(left, top) => setEditorScroll({ left, top })}
                    onGutterHover={handleGutterHover}
                  />

                  <DocumentMinimap
                    visible={minimapHover || minimapPinned}
                    content={doc.content}
                    format={doc.format}
                    threads={doc.threads}
                    searchQuery={noteSearch}
                    onMouseEnter={() => handleGutterHover(true)}
                    onMouseLeave={() => handleGutterHover(false)}
                    onJumpToLine={(offset) => setScrollToOffset(offset)}
                    onSelectThread={(tid, offset) => {
                      setScrollToOffset(offset);
                      void handleJumpToThreadChat(tid);
                    }}
                  />
                </>
              )}

              <DrawingLayer
                drawMode={drawMode}
                tool={drawTool}
                color={drawColor}
                linkedThreadId={linkDrawToFocused ? focusedThreadId : null}
                drawings={doc.drawings ?? []}
                scrollLeft={editorScroll.left}
                scrollTop={editorScroll.top}
                hoveredThreadId={hoveredThreadId}
                onChangeDrawings={(next) => void handleSaveDrawings(next)}
                onClickThreadStroke={(tid) => void handleJumpToThreadChat(tid)}
              />
            </div>
          </div>

          {/* Draggable divider between editor and sticky rail */}
          <div
            className={`wp-resizer ${resizingRail ? 'wp-resizer-active' : ''}`}
            onMouseDown={(e) => {
              e.preventDefault();
              setResizingRail(true);
            }}
            title={t.resizeRailTitle}
          />

          {/* Right Sticky Notes Rail */}
          <aside className="wp-rail" style={{ width: railWidth }}>
            <div className="wp-rail-header">
              <span>
                {t.railHeader(
                  visibleRailThreads.length,
                  activeThreads.length,
                  closedRailThreads.length > 0
                )}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {visibleRailThreads.length >= 2 && (
                  <button
                    className="wp-btn"
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    onClick={() => {
                      setFocusMode(false);
                      const allMin = visibleRailThreads.every((th) => th.status === 'minimized');
                      for (const th of visibleRailThreads) {
                        void handleUpdateThread(th.threadId, {
                          status: allMin ? 'active' : 'minimized',
                        });
                      }
                    }}
                    title={t.toggleCollapseAllTooltip}
                  >
                    {visibleRailThreads.every((th) => th.status === 'minimized')
                      ? t.expandAll
                      : t.collapseAll}
                  </button>
                )}
              </div>
            </div>

            {visibleRailThreads.length >= 3 && (
              <div className="wp-rail-chips">
                {visibleRailThreads.map((th) => {
                  const p = PALETTE[th.color];
                  const active = focusedThreadId === th.threadId;
                  const label =
                    th.title?.trim() ||
                    (th.anchor.exactQuote.trim()
                      ? th.anchor.exactQuote.trim().slice(0, 10)
                      : `L${th.anchor.startLine}`);
                  return (
                    <button
                      key={th.threadId}
                      className="wp-rail-chip"
                      style={{
                        borderColor: active ? p.accent : undefined,
                        background: active ? p.anchorBg : undefined,
                      }}
                      onClick={() => {
                        setScrollToOffset(th.anchor.startOffset);
                        void handleJumpToThreadChat(th.threadId);
                      }}
                      title={t.jumpToNoteTooltip(label, th.anchor.startLine)}
                    >
                      <span
                        className="wp-color-dot"
                        style={{ width: 7, height: 7, background: p.accent }}
                      />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="wp-rail-scroll">
              {visibleRailThreads.length === 0 ? (
                <div className="wp-empty-rail">
                  {noteSearchTerm ? (
                    <>{t.noMatchingNotes(noteSearch)}</>
                  ) : closedRailThreads.length > 0 ? (
                    <>
                      {t.hiddenNotesLine1Pre}<b>{closedRailThreads.length}</b>{t.hiddenNotesLine1Post}
                      <br />
                      {t.hiddenNotesLine2}
                    </>
                  ) : (
                    <>
                      <div style={{ fontWeight: 600, marginBottom: 4 }}>{t.noNotesTitle}</div>
                      {t.noNotesHintPre}<b>{t.noNotesHintBold}</b>{t.noNotesHintPost}
                    </>
                  )}
                </div>
              ) : (
                visibleRailThreads.map((thread) => {
                  const effectiveThread: StickyThread =
                    focusMode && focusedThreadId && thread.threadId !== focusedThreadId
                      ? { ...thread, status: 'minimized' }
                      : thread;
                  return (
                    <StickyNoteCard
                      key={thread.threadId}
                      thread={effectiveThread}
                      isFocused={focusedThreadId === thread.threadId}
                      canSendMessage={canSendMessage}
                      activeModelLabel={activeModelLabel}
                      cardRef={(el) => {
                        noteCardRefs.current[thread.threadId] = el;
                      }}
                      inputRef={(el) => {
                        noteInputRefs.current[thread.threadId] = el;
                      }}
                      onFocus={() => {
                        setFocusedThreadId(thread.threadId);
                        setDrawColor(thread.color);
                      }}
                      onHover={(h) => setHoveredThreadId(h ? thread.threadId : null)}
                      onJumpToAnchor={() => {
                        setFocusedThreadId(thread.threadId);
                        setScrollToOffset(thread.anchor.startOffset);
                      }}
                      onSendMessage={(text) => handleSendThreadMessage(thread, text)}
                      onMinimize={() =>
                        void handleUpdateThread(thread.threadId, { status: 'minimized' })
                      }
                      onRestoreMinimized={() => {
                        setFocusedThreadId(thread.threadId);
                        setDrawColor(thread.color);
                        if (thread.status === 'minimized') {
                          void handleUpdateThread(thread.threadId, { status: 'active' });
                        }
                      }}
                      onCloseFromRail={() =>
                        void handleUpdateThread(thread.threadId, { hiddenInRail: true })
                      }
                      onArchive={() =>
                        void handleUpdateThread(thread.threadId, { status: 'archived' })
                      }
                      onChangeColor={(color) =>
                        void handleUpdateThread(thread.threadId, { color })
                      }
                      onChangeTitle={(title) =>
                        void handleUpdateThread(thread.threadId, { title })
                      }
                      onResolveEdit={(editId, action) =>
                        void handleResolveEdit(thread.threadId, editId, action)
                      }
                    />
                  );
                })
              )}
            </div>

            {/* Bottom Whole-Document Global AI Chat Panel */}
            <div className="wp-global-chat">
              <div
                className="wp-global-chat-head"
                onClick={() => setGlobalChatOpen((v) => !v)}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={13} color="var(--md-primary)" />
                  <span>{t.globalChatTitle}</span>
                  {(doc.globalMessages?.length ?? 0) > 0 && (
                    <span className="wp-badge" style={{ padding: '1px 6px', fontSize: 10 }}>
                      {doc.globalMessages?.length}
                    </span>
                  )}
                  {doc.globalThinking && (
                    <span className="wp-badge" style={{ padding: '1px 6px', fontSize: 10 }}>
                      <Loader2 size={10} className="wp-spin" /> {t.thinking}
                    </span>
                  )}
                </span>
                {globalChatOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              </div>

              {globalChatOpen && (
                <div className="wp-global-chat-messages">
                  {(doc.globalMessages ?? []).length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--md-on-surface-muted)', padding: '4px 0' }}>
                      {t.globalChatEmpty}
                    </div>
                  ) : (
                    (doc.globalMessages ?? []).map((m) => (
                      <div
                        key={m.id}
                        className={`wp-msg ${m.role === 'user' ? 'wp-msg-user' : 'wp-msg-assistant'}`}
                      >
                        {m.role === 'assistant' && m.model && (
                          <div
                            style={{
                              fontSize: 10.5,
                              color: 'var(--md-on-surface-muted)',
                              marginBottom: 2,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <Sparkles size={10} />
                            <span>{m.model}</span>
                          </div>
                        )}
                        {m.content}
                      </div>
                    ))
                  )}
                </div>
              )}

              {canSendMessage ? (
                <div className="wp-note-input-row">
                  <textarea
                    className="wp-note-textarea"
                    rows={1}
                    placeholder={t.globalChatPlaceholder(activeModelLabel)}
                    value={globalDraft}
                    onFocus={() => setGlobalChatOpen(true)}
                    onChange={(e) => setGlobalDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendGlobalMessage();
                      }
                    }}
                  />
                  <button
                    className="wp-btn wp-btn-primary"
                    style={{ width: 34, height: 34, padding: 0, flexShrink: 0 }}
                    disabled={!globalDraft.trim() || globalSending}
                    onClick={() => void handleSendGlobalMessage()}
                    title={t.globalChatSendTitle}
                  >
                    <Send size={14} />
                  </button>
                </div>
              ) : (
                <div style={{ padding: '6px 12px 10px', fontSize: 11.5, color: 'var(--md-on-surface-muted)' }}>
                  {t.globalChatUnavailable}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Right-click context menu (text editor or image canvas) */}
      {(ctxMenu || imgCtxMenu) && doc && (
        <div
          className="wp-ctx-menu"
          style={{
            left: Math.min((ctxMenu ?? imgCtxMenu)!.clientX, window.innerWidth - 230),
            top: Math.min((ctxMenu ?? imgCtxMenu)!.clientY, window.innerHeight - 150),
            width: 224,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ padding: '4px 6px' }}>
            <input
              className="wp-input"
              style={{ width: '100%', padding: '5px 10px', fontSize: 12 }}
              placeholder={t.ctxTitlePlaceholder}
              value={ctxTitle}
              onChange={(e) => setCtxTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const titleVal = ctxTitle.trim() || undefined;
                  setCtxTitle('');
                  if (imgCtxMenu) {
                    void handleCreateStickyNote({ from: 0, to: 0 }, titleVal, {
                      xPct: imgCtxMenu.xPct,
                      yPct: imgCtxMenu.yPct,
                    });
                  } else if (ctxMenu) {
                    void handleCreateStickyNote({ from: ctxMenu.from, to: ctxMenu.to }, titleVal);
                  }
                }
                if (e.key === 'Escape') {
                  setCtxMenu(null);
                  setImgCtxMenu(null);
                  setCtxTitle('');
                }
              }}
            />
          </div>
          <button
            className="wp-ctx-item"
            onClick={() => {
              const titleVal = ctxTitle.trim() || undefined;
              setCtxTitle('');
              if (imgCtxMenu) {
                void handleCreateStickyNote({ from: 0, to: 0 }, titleVal, {
                  xPct: imgCtxMenu.xPct,
                  yPct: imgCtxMenu.yPct,
                });
              } else if (ctxMenu) {
                void handleCreateStickyNote({ from: ctxMenu.from, to: ctxMenu.to }, titleVal);
              }
            }}
          >
            <StickyNote size={14} color="#f9ab00" />
            <span>
              {imgCtxMenu
                ? t.ctxPinImage
                : ctxMenu?.selectedText
                  ? t.ctxPinSelection
                  : t.ctxPinBlank}
            </span>
          </button>
          <button
            className="wp-ctx-item"
            onClick={() => {
              setDrawMode((v) => !v);
              setCtxMenu(null);
              setImgCtxMenu(null);
              setCtxTitle('');
            }}
          >
            <PenTool size={14} />
            <span>{drawMode ? t.ctxExitDraw : t.ctxEnterDraw}</span>
          </button>
        </div>
      )}

      {/* Archive Drawer */}
      {archiveOpen && doc && (
        <div className="wp-drawer-backdrop" onClick={() => setArchiveOpen(false)}>
          <div className="wp-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="wp-drawer-head">
              <span>{t.archiveTitle(archivedThreads.length)}</span>
              <button
                className="wp-btn wp-btn-ghost"
                onClick={() => setArchiveOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <div style={{ padding: '10px 12px 0' }}>
              <input
                className="wp-input"
                style={{ width: '100%' }}
                placeholder={t.archiveSearchPlaceholder}
                value={archiveQuery}
                onChange={(e) => setArchiveQuery(e.target.value)}
              />
            </div>
            <div className="wp-drawer-body">
              {filteredArchived.length === 0 ? (
                <div className="wp-empty-rail">{t.archiveEmpty}</div>
              ) : (
                filteredArchived.map((th) => {
                  const p = PALETTE[th.color];
                  return (
                    <div
                      key={th.threadId}
                      className="wp-note-card"
                      style={{ borderTopColor: p.accent }}
                    >
                      <div className="wp-note-head">
                        <div className="wp-note-title">
                          <span className="wp-color-dot" style={{ background: p.accent }} />
                          <span>L{th.anchor.startLine}</span>
                          <span className="wp-badge">{t.messagesCount(th.messages.length)}</span>
                        </div>
                        <button
                          className="wp-btn"
                          style={{ padding: '3px 8px', fontSize: 11.5 }}
                          onClick={() => {
                            void handleUpdateThread(th.threadId, { status: 'active' });
                            setFocusedThreadId(th.threadId);
                            setScrollToOffset(th.anchor.startOffset);
                            setArchiveOpen(false);
                          }}
                        >
                          <RotateCcw size={12} /> {t.restoreNote}
                        </button>
                      </div>
                      <div
                        className="wp-note-quote"
                        style={{ background: p.anchorBg, borderLeft: `3px solid ${p.accent}` }}
                      >
                        “{th.anchor.exactQuote.slice(0, 120)}”
                      </div>
                      {th.messages.length > 0 && (
                        <div
                          style={{
                            padding: '0 10px 8px',
                            fontSize: 11.5,
                            color: 'var(--wp-text-secondary)',
                          }}
                        >
                          {t.lastMessage(th.messages[th.messages.length - 1].content.slice(0, 100))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
    </LocaleContext.Provider>
  );
};
