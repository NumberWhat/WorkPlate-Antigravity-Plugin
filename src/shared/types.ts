export type DocFormat = 'markdown' | 'code' | 'docx' | 'doc_readonly' | 'image';

export type ThreadColorKey =
  | 'amber'
  | 'sky'
  | 'mint'
  | 'coral'
  | 'lavender'
  | 'teal'
  | 'rose'
  | 'indigo';

export type ThreadStatus =
  | 'active'
  | 'thinking'
  | 'modified'
  | 'minimized'
  | 'archived';

export type EditStatus = 'pending' | 'accepted' | 'reverted' | 'conflict';

export interface TextAnchor {
  startOffset: number;
  endOffset: number;
  startLine: number;
  endLine: number;
  exactQuote: string;
  prefix: string;
  suffix: string;
  orphaned?: boolean;
  // Optional percentage coordinates (0-100) for image pins / region boxes
  xPct?: number;
  yPct?: number;
  wPct?: number;
  hPct?: number;
}

export interface ThreadMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  model?: string;
  createdAt: string;
}

export interface EditPatch {
  editId: string;
  threadId: string;
  baseRevision: number;
  originalText: string;
  newText: string;
  range: {
    startOffset: number;
    endOffset: number;
  };
  status: EditStatus;
  summary?: string;
  createdAt: string;
}

export type DrawTool = 'pen' | 'highlighter' | 'rect' | 'arrow';

export interface DrawingStroke {
  id: string;
  tool: DrawTool;
  color: ThreadColorKey;
  threadId?: string;
  points: Array<{ x: number; y: number }>;
  width: number;
  createdAt: string;
}

export interface StickyThread {
  threadId: string;
  title?: string;
  color: ThreadColorKey;
  status: ThreadStatus;
  hiddenInRail?: boolean;
  anchor: TextAnchor;
  conversationId?: string;
  model?: string;
  messages: ThreadMessage[];
  edits: EditPatch[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkPlateDocumentMeta {
  docId: string;
  filePath: string;
  fileName: string;
  format: DocFormat;
  language?: string;
  revision: number;
  updatedAt: string;
  threads: StickyThread[];
  drawings?: DrawingStroke[];
  globalMessages?: ThreadMessage[];
  globalThinking?: boolean;
}

export interface WorkPlateDocumentState extends WorkPlateDocumentMeta {
  content: string;
  imageDataUrl?: string;
  notice?: string;
}

export interface DocumentSummary {
  docId: string;
  filePath: string;
  fileName: string;
  format: DocFormat;
  language?: string;
  activeThreadCount: number;
  archivedThreadCount: number;
  pendingEditCount: number;
  updatedAt: string;
}
