import React, { createContext, useContext } from 'react';
import type { ThreadColorKey } from '../shared/types.js';

export type Locale = 'zh' | 'en';

export interface Messages {
  palette: Record<ThreadColorKey, string>;
  libraryTitle: string;
  backToLibraryTitle: string;
  autoSaveTitle: string;
  saving: string;
  saveError: string;
  savedRev: (rev: number) => string;
  menuFile: string;
  menuInsertNote: string;
  menuMinimap: string;
  menuDraw: string;
  menuArchive: (n: number) => string;
  modelCurrent: string;
  modelDisconnected: string;
  modelFollowTooltip: string;
  modelTierTooltip: string;
  switchToLight: string;
  switchToDark: string;
  switchLangTooltip: string;
  langSwitchLabel: string;
  viewArchiveTooltip: (n: number) => string;
  nativeViewTooltip: string;
  nativeView: string;
  switchFileTooltip: string;
  switchFile: string;

  searchNotesPlaceholder: string;
  clearSearch: string;
  drawToggleTooltip: string;
  drawExit: string;
  drawEnter: string;
  minimapPinTooltip: string;
  minimap: string;
  focusModeTooltip: string;
  focusModeOn: string;
  focusModeOff: string;
  showClosedTooltip: string;
  showClosed: (n: number) => string;

  saveAsDocx: string;
  saveAsMd: string;

  openLocalTitle: string;
  openPathPlaceholder: string;
  openFile: string;
  recentDocs: (n: number) => string;
  noRecentDocs: string;
  activeNotesBadge: (n: number) => string;
  archivedNotesBadge: (n: number) => string;
  workspaceFilesTitle: (n: number) => string;
  workspaceSearchPlaceholder: string;
  refreshList: string;
  noWorkspaceFiles: string;

  toolPenTitle: string;
  toolPen: string;
  toolHighlighterTitle: string;
  toolHighlighter: string;
  toolRectTitle: string;
  toolRect: string;
  toolArrowTitle: string;
  toolArrow: string;
  linkDrawTooltip: string;
  linkDrawLinked: string;
  linkDrawStandalone: string;
  undoStroke: string;
  clearStrokes: string;

  selectedChars: (count: number, preview: string, truncated: boolean) => string;
  addStickyNote: string;

  resizeRailTitle: string;
  railHeader: (visible: number, total: number, hasHidden: boolean) => string;
  toggleCollapseAllTooltip: string;
  expandAll: string;
  collapseAll: string;
  jumpToNoteTooltip: (label: string, line: number) => string;
  noMatchingNotes: (query: string) => string;
  hiddenNotesLine1Pre: string;
  hiddenNotesLine1Post: string;
  hiddenNotesLine2: string;
  noNotesTitle: string;
  noNotesHintPre: string;
  noNotesHintBold: string;
  noNotesHintPost: string;

  globalChatTitle: string;
  thinking: string;
  globalChatEmpty: string;
  globalChatPlaceholder: (model: string) => string;
  globalChatSendTitle: string;
  globalChatUnavailable: string;
  globalConvTitle: (fileName: string) => string;

  ctxTitlePlaceholder: string;
  ctxPinImage: string;
  ctxPinSelection: string;
  ctxPinBlank: string;
  ctxExitDraw: string;
  ctxEnterDraw: string;

  archiveTitle: (n: number) => string;
  archiveSearchPlaceholder: string;
  archiveEmpty: string;
  messagesCount: (n: number) => string;
  restoreNote: string;
  lastMessage: (preview: string) => string;

  noteDefaultTitle: (line: number) => string;
  clickToExpand: string;
  pendingEditsBadge: (n: number) => string;
  changeColorTitle: string;
  editTitleTooltip: string;
  threadModelTooltip: (model: string) => string;
  statusModified: string;
  minimizeTooltip: string;
  archiveTooltip: string;
  closeFromRailTooltip: string;
  jumpToAnchorTooltip: string;
  anchorOrphaned: string;
  blankSpaceNote: (line: number) => string;
  noteEmptyHint: string;
  editConflict: string;
  editProposed: string;
  acceptEdit: string;
  revertEdit: string;
  noteInputPlaceholder: (model: string) => string;
  sendToAiTooltip: string;
  globalViewReadonlyHint: string;

  minimapPagesTitle: (n: number) => string;
  minimapLinesTitle: (n: number) => string;
  minimapPageLabel: (n: number) => string;
  minimapPageNotesTitle: (n: number) => string;

  imageHintPre: string;
  imageHintDrag: string;
  imageHintOr: string;
  imageHintRightClick: string;
  imageHintPost: string;
  zoomOut: string;
  zoomIn: string;
  zoomReset: string;
  imagePinDefault: (idx: number) => string;
  jumpToPinTooltip: (label: string) => string;
  loadingImage: string;

  editorInlineTagTitle: (label: string) => string;
  editorDeletedTitle: (text: string) => string;
  editorGutterTitle: (count: number) => string;
}

export const MESSAGES: Record<Locale, Messages> = {
  zh: {
    palette: {
      amber: '琥珀金',
      sky: '谷歌蓝',
      mint: '翡翠绿',
      coral: '珊瑚红',
      lavender: '紫水晶',
      teal: '青松绿',
      rose: '蔷薇粉',
      indigo: '星际靛',
    },
    libraryTitle: 'WorkPlate 文档库',
    backToLibraryTitle: '返回 WorkPlate 文档库',
    autoSaveTitle: '文档实时自动保存状态',
    saving: '正在保存…',
    saveError: '保存失败',
    savedRev: (rev) => `已保存 · rev ${rev}`,
    menuFile: '文件',
    menuInsertNote: '插入便利贴',
    menuMinimap: '缩略图',
    menuDraw: '画图标记',
    menuArchive: (n) => `归档 (${n})`,
    modelCurrent: '当前对话模型',
    modelDisconnected: '未连接模型',
    modelFollowTooltip: '便利贴并行会话与整体问答自动跟随你在 Antigravity 对话框中当前选择的模型',
    modelTierTooltip: '选择全局视图下使用的后台模型档位',
    switchToLight: '切换为白天浅色界面',
    switchToDark: '切换为黑夜深色界面',
    switchLangTooltip: 'Switch to English',
    langSwitchLabel: 'EN',
    viewArchiveTooltip: (n) => `查看归档便利贴 (${n})`,
    nativeViewTooltip: '在 Antigravity 原生文件视图标签页中打开当前文件',
    nativeView: '原生视图',
    switchFileTooltip: '打开或切换工作区文件',
    switchFile: '切换文件',

    searchNotesPlaceholder: '搜索便利贴标题关键词…',
    clearSearch: '清空搜索',
    drawToggleTooltip: '开启/关闭主视图画笔标记模式',
    drawExit: '退出画笔',
    drawEnter: '画笔标记',
    minimapPinTooltip: '固定显示文档缩略图（平时鼠标悬浮左侧行号即可自动呼出）',
    minimap: '缩略图',
    focusModeTooltip: '聚焦模式：仅展开当前选中的便利贴，其余自动收起',
    focusModeOn: '聚焦中',
    focusModeOff: '聚焦模式',
    showClosedTooltip: '将已从右侧工作台关闭的便利贴全部重新显示在右侧',
    showClosed: (n) => `显示已关闭 (${n})`,

    saveAsDocx: '另存为 .docx',
    saveAsMd: '另存为 .md',

    openLocalTitle: '打开本地文件到 WorkPlate',
    openPathPlaceholder: '输入绝对路径（支持 .md / .docx / .doc / 代码文件），例如 /path/to/your/document.md',
    openFile: '打开文件',
    recentDocs: (n) => `最近协作的文档 (${n})`,
    noRecentDocs: '还没有记录的文档。你可以直接从下方工作区文件列表点选，或在上方输入文件路径。',
    activeNotesBadge: (n) => `${n} 便利贴`,
    archivedNotesBadge: (n) => `${n} 归档`,
    workspaceFilesTitle: (n) => `工作区文件快速选择 (${n})`,
    workspaceSearchPlaceholder: '搜索工作区文件名（.md / .docx / 代码）…',
    refreshList: '刷新列表',
    noWorkspaceFiles: '当前目录下未找到匹配的可编辑文件。',

    toolPenTitle: '自由画笔',
    toolPen: '画笔',
    toolHighlighterTitle: '半透明荧光笔',
    toolHighlighter: '荧光笔',
    toolRectTitle: '矩形框选标记',
    toolRect: '框选',
    toolArrowTitle: '箭头指向标记',
    toolArrow: '箭头',
    linkDrawTooltip: '开启后，画出的标记会关联到当前选中的便利贴；点击该画图标记可直接跳转到右侧便利贴',
    linkDrawLinked: '已关联当前贴',
    linkDrawStandalone: '独立标记',
    undoStroke: '撤销上一笔',
    clearStrokes: '清空全部画图标记',

    selectedChars: (count, preview, truncated) =>
      `已划选 ${count} 字符：“${preview}${truncated ? '…' : ''}”`,
    addStickyNote: '贴彩色便利贴',

    resizeRailTitle: '拖拽调整右侧便利贴栏宽度',
    railHeader: (visible, total, hasHidden) =>
      `工作台便利贴 (${visible}${hasHidden ? ` / 共 ${total}` : ''})`,
    toggleCollapseAllTooltip: '一键全部折叠或全部展开',
    expandAll: '全展',
    collapseAll: '全折',
    jumpToNoteTooltip: (label, line) => `跳转到便利贴：${label} (L${line})`,
    noMatchingNotes: (query) => `未找到标题包含「${query}」的便利贴。`,
    hiddenNotesLine1Pre: '当前有 ',
    hiddenNotesLine1Post: ' 张便利贴已从工作台关闭。',
    hiddenNotesLine2: '点击左侧文档中的彩色小标题标记即可重新打开！',
    noNotesTitle: '暂无便利贴',
    noNotesHintPre: '在左侧文档中划选文字，或直接',
    noNotesHintBold: '右键任意空白处',
    noNotesHintPost: '新建彩色便利贴；也可直接在最下方对整篇文档提问。',

    globalChatTitle: '整体文档 AI 对话',
    thinking: '思考中',
    globalChatEmpty: '默认结合整篇文档内容进行总结、评审或全局问答。',
    globalChatPlaceholder: (model) => `对整篇文档向 ${model} 提问… (Enter 发送)`,
    globalChatSendTitle: '针对整篇文档向 AI 提问',
    globalChatUnavailable: '请在对话侧边栏打开 WorkPlate 以启用整体文档 AI 问答。',
    globalConvTitle: (fileName) => `WorkPlate 整体问答: ${fileName}`,

    ctxTitlePlaceholder: '可选：输入小标题标记…',
    ctxPinImage: '在此图片位置贴便利贴',
    ctxPinSelection: '为选中内容贴便利贴',
    ctxPinBlank: '在此空白处贴便利贴',
    ctxExitDraw: '退出画笔标记模式',
    ctxEnterDraw: '开启画笔标记模式',

    archiveTitle: (n) => `归档便利贴 (${n})`,
    archiveSearchPlaceholder: '搜索归档对话或锚点文本…',
    archiveEmpty: '暂无归档便利贴',
    messagesCount: (n) => `${n} 条消息`,
    restoreNote: '恢复展示',
    lastMessage: (preview) => `最后一条：${preview}`,

    noteDefaultTitle: (line) => `批注 L${line}`,
    clickToExpand: '点击展开便利贴',
    pendingEditsBadge: (n) => `${n} 修改`,
    changeColorTitle: '点击切换便利贴颜色',
    editTitleTooltip: '点击编辑小标题标记（会同步显示在文档内）',
    threadModelTooltip: (model) => `当前便利贴对话模型：${model}`,
    statusModified: '已修改',
    minimizeTooltip: '折叠便利贴（保留正文高亮）',
    archiveTooltip: '归档便利贴（隐藏正文高亮，可从归档恢复）',
    closeFromRailTooltip: '从右侧工作台关闭（不归档，点击文档内标记可重新打开）',
    jumpToAnchorTooltip: '点击跳转到正文锚点',
    anchorOrphaned: '原文锚点已变更',
    blankSpaceNote: (line) => `空白处批注（第 ${line} 行）`,
    noteEmptyHint: '在下方输入问题或修改要求，AI 将并行回复并在正文中用同色标记修改。',
    editConflict: '⚠ 修改冲突（正文已变化）',
    editProposed: '✦ AI 已提交同色修改',
    acceptEdit: '接受',
    revertEdit: '回滚',
    noteInputPlaceholder: (model) => `向 ${model} 提问或要求修改… (Enter 发送)`,
    sendToAiTooltip: '发送给 AI 并行处理',
    globalViewReadonlyHint: '当前为全局文档库视图，请在对话侧边栏的 WorkPlate 中打开以触发 AI 实时并行对话。',

    minimapPagesTitle: (n) => `页面缩略图 (${n} 页)`,
    minimapLinesTitle: (n) => `文档缩略图 (${n} 行)`,
    minimapPageLabel: (n) => `第 ${n} 页`,
    minimapPageNotesTitle: (n) => `该页有 ${n} 张便利贴`,

    imageHintPre: '图片画布：',
    imageHintDrag: '左键拖拽框选区域',
    imageHintOr: ' 或 ',
    imageHintRightClick: '右键任意位置',
    imageHintPost: ' 贴彩色便利贴（支持 SVG / PNG / JPG）',
    zoomOut: '缩小',
    zoomIn: '放大',
    zoomReset: '重置缩放',
    imagePinDefault: (idx) => `图注 #${idx}`,
    jumpToPinTooltip: (label) => `点击跳转到右侧便利贴：${label}`,
    loadingImage: '正在加载图片…',

    editorInlineTagTitle: (label) => `点击跳转到右侧便利贴：${label}`,
    editorDeletedTitle: (text) => `原内容：${text}`,
    editorGutterTitle: (count) => `此行有 ${count} 张便利贴，点击打开`,
  },

  en: {
    palette: {
      amber: 'Amber Gold',
      sky: 'Google Blue',
      mint: 'Emerald Green',
      coral: 'Coral Red',
      lavender: 'Amethyst',
      teal: 'Teal',
      rose: 'Rose Pink',
      indigo: 'Indigo',
    },
    libraryTitle: 'WorkPlate Library',
    backToLibraryTitle: 'Back to WorkPlate Library',
    autoSaveTitle: 'Live auto-save status',
    saving: 'Saving…',
    saveError: 'Save failed',
    savedRev: (rev) => `Saved · rev ${rev}`,
    menuFile: 'File',
    menuInsertNote: 'New Note',
    menuMinimap: 'Minimap',
    menuDraw: 'Annotate',
    menuArchive: (n) => `Archive (${n})`,
    modelCurrent: 'Active Chat Model',
    modelDisconnected: 'No Model',
    modelFollowTooltip: 'Sticky notes and whole-document Q&A automatically follow the active model selected in your Antigravity chat',
    modelTierTooltip: 'Select the background model tier for global view',
    switchToLight: 'Switch to Light Mode',
    switchToDark: 'Switch to Dark Mode',
    switchLangTooltip: '切换为中文',
    langSwitchLabel: '中文',
    viewArchiveTooltip: (n) => `View archived sticky notes (${n})`,
    nativeViewTooltip: 'Open current file in Antigravity native file view',
    nativeView: 'Native View',
    switchFileTooltip: 'Open or switch workspace file',
    switchFile: 'Switch File',

    searchNotesPlaceholder: 'Filter notes by title or quote…',
    clearSearch: 'Clear search',
    drawToggleTooltip: 'Toggle freehand drawing annotation mode',
    drawExit: 'Exit Draw',
    drawEnter: 'Draw',
    minimapPinTooltip: 'Pin document minimap (hover left line numbers to peek anytime)',
    minimap: 'Minimap',
    focusModeTooltip: 'Focus mode: keep only the active sticky note expanded',
    focusModeOn: 'Focused',
    focusModeOff: 'Focus Mode',
    showClosedTooltip: 'Restore all sticky notes hidden from the right rail',
    showClosed: (n) => `Show Hidden (${n})`,

    saveAsDocx: 'Save as .docx',
    saveAsMd: 'Save as .md',

    openLocalTitle: 'Open Local File in WorkPlate',
    openPathPlaceholder: 'Enter an absolute path (.md, .docx, .doc, code, or image), e.g. /path/to/your/document.md',
    openFile: 'Open File',
    recentDocs: (n) => `Recent Documents (${n})`,
    noRecentDocs: 'No recent documents yet. Pick a file from the workspace below or enter a file path above.',
    activeNotesBadge: (n) => `${n} ${n === 1 ? 'note' : 'notes'}`,
    archivedNotesBadge: (n) => `${n} archived`,
    workspaceFilesTitle: (n) => `Workspace Files (${n})`,
    workspaceSearchPlaceholder: 'Search workspace files (.md, .docx, code)…',
    refreshList: 'Refresh',
    noWorkspaceFiles: 'No matching editable files found in this directory.',

    toolPenTitle: 'Freehand pen',
    toolPen: 'Pen',
    toolHighlighterTitle: 'Translucent highlighter',
    toolHighlighter: 'Highlighter',
    toolRectTitle: 'Rectangle box',
    toolRect: 'Box',
    toolArrowTitle: 'Arrow pointer',
    toolArrow: 'Arrow',
    linkDrawTooltip: 'Link new strokes to the focused sticky note — click a linked stroke to jump to its note',
    linkDrawLinked: 'Linked to Note',
    linkDrawStandalone: 'Standalone',
    undoStroke: 'Undo last stroke',
    clearStrokes: 'Clear all drawings',

    selectedChars: (count, preview, truncated) =>
      `${count} ${count === 1 ? 'char' : 'chars'} selected: "${preview}${truncated ? '…' : ''}"`,
    addStickyNote: 'Add Sticky Note',

    resizeRailTitle: 'Drag to resize sticky notes panel',
    railHeader: (visible, total, hasHidden) =>
      `Sticky Notes (${visible}${hasHidden ? ` / ${total} total` : ''})`,
    toggleCollapseAllTooltip: 'Expand or collapse all sticky notes',
    expandAll: 'Expand All',
    collapseAll: 'Collapse All',
    jumpToNoteTooltip: (label, line) => `Jump to sticky note: ${label} (L${line})`,
    noMatchingNotes: (query) => `No sticky notes matching "${query}".`,
    hiddenNotesLine1Pre: '',
    hiddenNotesLine1Post: ' sticky note(s) hidden from the rail.',
    hiddenNotesLine2: 'Click any color-coded inline tag in the document to reopen!',
    noNotesTitle: 'No Sticky Notes Yet',
    noNotesHintPre: 'Select text in the document or ',
    noNotesHintBold: 'right-click anywhere',
    noNotesHintPost: ' to pin a color-coded sticky note, or ask about the whole document below.',

    globalChatTitle: 'Whole-Document AI Chat',
    thinking: 'Thinking',
    globalChatEmpty: 'Ask for summaries, reviews, or questions across the entire document.',
    globalChatPlaceholder: (model) => `Ask ${model} about the entire document… (Enter to send)`,
    globalChatSendTitle: 'Ask AI about the entire document',
    globalChatUnavailable: 'Open WorkPlate in the chat side pane to enable whole-document AI chat.',
    globalConvTitle: (fileName) => `WorkPlate Document Q&A: ${fileName}`,

    ctxTitlePlaceholder: 'Optional: short note label…',
    ctxPinImage: 'Add Sticky Note at Pin',
    ctxPinSelection: 'Add Sticky Note to Selection',
    ctxPinBlank: 'Add Sticky Note Here',
    ctxExitDraw: 'Exit Drawing Mode',
    ctxEnterDraw: 'Enter Drawing Mode',

    archiveTitle: (n) => `Archived Sticky Notes (${n})`,
    archiveSearchPlaceholder: 'Search archived threads or quotes…',
    archiveEmpty: 'No archived sticky notes',
    messagesCount: (n) => `${n} ${n === 1 ? 'message' : 'messages'}`,
    restoreNote: 'Restore',
    lastMessage: (preview) => `Latest: ${preview}`,

    noteDefaultTitle: (line) => `Note L${line}`,
    clickToExpand: 'Click to expand sticky note',
    pendingEditsBadge: (n) => `${n} ${n === 1 ? 'edit' : 'edits'}`,
    changeColorTitle: 'Click to change sticky note color',
    editTitleTooltip: 'Click to edit label (synced inline in document)',
    threadModelTooltip: (model) => `Active model for this note: ${model}`,
    statusModified: 'Modified',
    minimizeTooltip: 'Collapse note (keeps inline highlight)',
    archiveTooltip: 'Archive note (hides inline highlight; restorable)',
    closeFromRailTooltip: 'Hide from rail (click inline tag in document to reopen)',
    jumpToAnchorTooltip: 'Click to jump to anchor in document',
    anchorOrphaned: 'Original anchor changed',
    blankSpaceNote: (line) => `Blank-space note (Line ${line})`,
    noteEmptyHint: 'Ask a question or request an edit below — AI will reply in parallel and mark changes in the same color.',
    editConflict: '⚠ Edit conflict (document changed)',
    editProposed: '✦ AI proposed color-matched edit',
    acceptEdit: 'Accept',
    revertEdit: 'Revert',
    noteInputPlaceholder: (model) => `Ask ${model} or request an edit… (Enter to send)`,
    sendToAiTooltip: 'Send to AI in parallel',
    globalViewReadonlyHint: 'You are in Global Library view. Open WorkPlate in the chat side pane to enable live parallel AI threads.',

    minimapPagesTitle: (n) => `Page Minimap (${n} ${n === 1 ? 'page' : 'pages'})`,
    minimapLinesTitle: (n) => `Document Minimap (${n} ${n === 1 ? 'line' : 'lines'})`,
    minimapPageLabel: (n) => `Page ${n}`,
    minimapPageNotesTitle: (n) => `${n} sticky ${n === 1 ? 'note' : 'notes'} on this page`,

    imageHintPre: 'Image Canvas: ',
    imageHintDrag: 'drag to select a region',
    imageHintOr: ' or ',
    imageHintRightClick: 'right-click anywhere',
    imageHintPost: ' to pin a sticky note (SVG / PNG / JPG)',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    zoomReset: 'Reset zoom',
    imagePinDefault: (idx) => `Pin #${idx}`,
    jumpToPinTooltip: (label) => `Click to jump to sticky note: ${label}`,
    loadingImage: 'Loading image…',

    editorInlineTagTitle: (label) => `Click to jump to sticky note: ${label}`,
    editorDeletedTitle: (text) => `Original: ${text}`,
    editorGutterTitle: (count) =>
      `${count} sticky ${count === 1 ? 'note' : 'notes'} on this line — click to open`,
  },
};

const STORAGE_KEY = 'workplate:locale';

export function detectInitialLocale(): Locale {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    // ignore sandbox storage restrictions
  }
  const nav = (navigator.language || '').toLowerCase();
  return nav.startsWith('zh') ? 'zh' : 'en';
}

export function persistLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // ignore sandbox storage restrictions
  }
}

interface LocaleContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  t: Messages;
}

export const LocaleContext = createContext<LocaleContextValue>({
  locale: 'zh',
  setLocale: () => {},
  toggleLocale: () => {},
  t: MESSAGES.zh,
});

export function useI18n(): LocaleContextValue {
  return useContext(LocaleContext);
}
