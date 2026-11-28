import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  DocumentSummary,
  DrawingStroke,
  EditPatch,
  StickyThread,
  ThreadColorKey,
  ThreadMessage,
  ThreadStatus,
  WorkPlateDocumentMeta,
  WorkPlateDocumentState,
} from '../shared/types.js';
import { pickNextColor } from '../shared/palette.js';
import { detectFormat, readDocumentContent, writeDocumentContent } from './adapters.js';
import {
  applyPatchToContent,
  buildAnchor,
  relocateAllThreads,
  revertPatchInContent,
} from './engine.js';

interface IndexEntry {
  docId: string;
  filePath: string;
  updatedAt: string;
}

export class WorkPlateStore {
  private readonly dataDir: string;
  private readonly docsDir: string;
  private readonly backupsDir: string;
  private readonly indexPath: string;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    this.docsDir = path.join(dataDir, 'docs');
    this.backupsDir = path.join(dataDir, 'backups');
    this.indexPath = path.join(dataDir, 'index.json');
    fs.mkdirSync(this.docsDir, { recursive: true });
    fs.mkdirSync(this.backupsDir, { recursive: true });
  }

  private normalizePath(filePath: string): string {
    return path.resolve(filePath);
  }

  public getDocId(filePath: string): string {
    const norm = this.normalizePath(filePath).toLowerCase();
    return crypto.createHash('sha256').update(norm).digest('hex').slice(0, 16);
  }

  private getMetaPath(docId: string): string {
    return path.join(this.docsDir, `${docId}.json`);
  }

  private readIndex(): IndexEntry[] {
    if (!fs.existsSync(this.indexPath)) return [];
    try {
      return JSON.parse(fs.readFileSync(this.indexPath, 'utf-8')) as IndexEntry[];
    } catch {
      return [];
    }
  }

  private writeIndex(entries: IndexEntry[]): void {
    fs.writeFileSync(this.indexPath, JSON.stringify(entries, null, 2), 'utf-8');
  }

  private touchIndex(docId: string, filePath: string, updatedAt: string): void {
    const entries = this.readIndex().filter((e) => e.docId !== docId);
    entries.unshift({ docId, filePath, updatedAt });
    this.writeIndex(entries.slice(0, 100));
  }

  public getMostRecentFilePath(): string | undefined {
    const entries = this.readIndex();
    for (const e of entries) {
      if (fs.existsSync(e.filePath)) return e.filePath;
    }
    return entries[0]?.filePath;
  }

  private loadMeta(filePath: string): WorkPlateDocumentMeta {
    const normPath = this.normalizePath(filePath);
    const docId = this.getDocId(normPath);
    const metaPath = this.getMetaPath(docId);
    const { format, language } = detectFormat(normPath);

    if (fs.existsSync(metaPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as WorkPlateDocumentMeta;
        return {
          ...parsed,
          filePath: normPath,
          fileName: path.basename(normPath),
          format,
          language,
        };
      } catch {
        // Fallback to fresh meta if corrupted
      }
    }

    const now = new Date().toISOString();
    const fresh: WorkPlateDocumentMeta = {
      docId,
      filePath: normPath,
      fileName: path.basename(normPath),
      format,
      language,
      revision: 1,
      updatedAt: now,
      threads: [],
    };
    this.saveMeta(fresh);
    return fresh;
  }

  private saveMeta(meta: WorkPlateDocumentMeta): void {
    const metaPath = this.getMetaPath(meta.docId);
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf-8');
    this.touchIndex(meta.docId, meta.filePath, meta.updatedAt);
  }

  public async getDocumentState(filePath: string): Promise<WorkPlateDocumentState> {
    const normPath = this.normalizePath(filePath);
    const meta = this.loadMeta(normPath);
    const { content, imageDataUrl, format, language, notice } = await readDocumentContent(normPath);
    const relocatedThreads =
      format === 'image' ? meta.threads : relocateAllThreads(content, meta.threads);
    const updatedMeta: WorkPlateDocumentMeta = {
      ...meta,
      format,
      language,
      threads: relocatedThreads,
    };
    this.saveMeta(updatedMeta);
    return {
      ...updatedMeta,
      content,
      imageDataUrl,
      notice,
    };
  }

  public async listDocuments(): Promise<DocumentSummary[]> {
    const entries = this.readIndex();
    const results: DocumentSummary[] = [];
    for (const entry of entries) {
      const metaPath = this.getMetaPath(entry.docId);
      if (!fs.existsSync(metaPath)) continue;
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as WorkPlateDocumentMeta;
        const activeThreadCount = meta.threads.filter((t) => t.status !== 'archived').length;
        const archivedThreadCount = meta.threads.filter((t) => t.status === 'archived').length;
        const pendingEditCount = meta.threads.reduce(
          (sum, t) => sum + t.edits.filter((e) => e.status === 'pending').length,
          0
        );
        results.push({
          docId: meta.docId,
          filePath: meta.filePath,
          fileName: meta.fileName,
          format: meta.format,
          language: meta.language,
          activeThreadCount,
          archivedThreadCount,
          pendingEditCount,
          updatedAt: meta.updatedAt,
        });
      } catch {
        // skip corrupted
      }
    }
    return results;
  }

  public async saveContent(filePath: string, content: string): Promise<WorkPlateDocumentState> {
    const normPath = this.normalizePath(filePath);
    await writeDocumentContent(normPath, content, this.backupsDir);
    const meta = this.loadMeta(normPath);
    const relocatedThreads = relocateAllThreads(content, meta.threads);
    const updated: WorkPlateDocumentMeta = {
      ...meta,
      revision: meta.revision + 1,
      updatedAt: new Date().toISOString(),
      threads: relocatedThreads,
    };
    this.saveMeta(updated);
    return { ...updated, content };
  }

  public async createThread(
    filePath: string,
    startOffset: number,
    endOffset: number,
    initialPrompt?: string,
    preferredColor?: ThreadColorKey,
    title?: string,
    imageCoords?: { xPct?: number; yPct?: number; wPct?: number; hPct?: number }
  ): Promise<{ state: WorkPlateDocumentState; thread: StickyThread }> {
    const state = await this.getDocumentState(filePath);
    const usedColors = state.threads
      .filter((t) => t.status !== 'archived')
      .map((t) => t.color);
    const color = preferredColor ?? pickNextColor(usedColors);
    const baseAnchor = buildAnchor(state.content, startOffset, endOffset);
    const anchor =
      state.format === 'image' && imageCoords
        ? {
            ...baseAnchor,
            exactQuote:
              imageCoords.wPct && imageCoords.hPct
                ? `图片选区 (${Math.round(imageCoords.xPct ?? 0)}%, ${Math.round(imageCoords.yPct ?? 0)}%, ${Math.round(imageCoords.wPct)}%×${Math.round(imageCoords.hPct)}%)`
                : `图片标记点 (${Math.round(imageCoords.xPct ?? 0)}%, ${Math.round(imageCoords.yPct ?? 0)}%)`,
            xPct: imageCoords.xPct,
            yPct: imageCoords.yPct,
            wPct: imageCoords.wPct,
            hPct: imageCoords.hPct,
            orphaned: false,
          }
        : baseAnchor;
    const now = new Date().toISOString();
    const threadId = `th_${crypto.randomBytes(4).toString('hex')}`;

    const messages: ThreadMessage[] = [];
    if (initialPrompt && initialPrompt.trim()) {
      messages.push({
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        role: 'user',
        content: initialPrompt.trim(),
        createdAt: now,
      });
    }

    const defaultTitle =
      title?.trim() ||
      (state.format === 'image'
        ? `图注 #${state.threads.filter((t) => t.status !== 'archived').length + 1}`
        : anchor.exactQuote.trim()
          ? anchor.exactQuote.trim().replace(/\s+/g, ' ').slice(0, 14)
          : `批注 L${anchor.startLine}`);

    const thread: StickyThread = {
      threadId,
      title: defaultTitle,
      color,
      status: initialPrompt?.trim() ? 'thinking' : 'active',
      anchor,
      messages,
      edits: [],
      createdAt: now,
      updatedAt: now,
    };

    const meta: WorkPlateDocumentMeta = {
      docId: state.docId,
      filePath: state.filePath,
      fileName: state.fileName,
      format: state.format,
      language: state.language,
      revision: state.revision + 1,
      updatedAt: now,
      threads: [...state.threads, thread],
      drawings: state.drawings ?? [],
      globalMessages: state.globalMessages ?? [],
      globalThinking: state.globalThinking ?? false,
    };
    this.saveMeta(meta);
    return {
      state: { ...meta, content: state.content, imageDataUrl: state.imageDataUrl, notice: state.notice },
      thread,
    };
  }

  public async appendMessage(
    filePath: string,
    threadId: string,
    role: 'user' | 'assistant' | 'system',
    content: string,
    nextStatus?: ThreadStatus,
    conversationId?: string,
    model?: string
  ): Promise<WorkPlateDocumentState> {
    const state = await this.getDocumentState(filePath);
    const now = new Date().toISOString();
    let found = false;

    const threads = state.threads.map((t) => {
      if (t.threadId !== threadId) return t;
      found = true;
      const msg: ThreadMessage = {
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        role,
        content,
        model: model ?? (role === 'assistant' ? t.model : undefined),
        createdAt: now,
      };
      const hasPendingEdits = t.edits.some((e) => e.status === 'pending');
      const computedStatus: ThreadStatus =
        nextStatus ??
        (role === 'user'
          ? 'thinking'
          : hasPendingEdits
            ? 'modified'
            : 'active');
      return {
        ...t,
        status: computedStatus,
        conversationId: conversationId ?? t.conversationId,
        model: model ?? t.model,
        messages: [...t.messages, msg],
        updatedAt: now,
      };
    });

    if (!found) {
      throw new Error(`Thread ${threadId} not found in ${filePath}`);
    }

    const meta: WorkPlateDocumentMeta = {
      docId: state.docId,
      filePath: state.filePath,
      fileName: state.fileName,
      format: state.format,
      language: state.language,
      revision: state.revision + 1,
      updatedAt: now,
      threads,
      drawings: state.drawings ?? [],
      globalMessages: state.globalMessages ?? [],
      globalThinking: state.globalThinking ?? false,
    };
    this.saveMeta(meta);
    return {
      ...meta,
      content: state.content,
      imageDataUrl: state.imageDataUrl,
      notice: state.notice,
    };
  }

  public async updateThread(
    filePath: string,
    threadId: string,
    patch: {
      status?: ThreadStatus;
      color?: ThreadColorKey;
      conversationId?: string;
      model?: string;
      title?: string;
      hiddenInRail?: boolean;
    }
  ): Promise<WorkPlateDocumentState> {
    const state = await this.getDocumentState(filePath);
    const now = new Date().toISOString();
    const threads = state.threads.map((t) => {
      if (t.threadId !== threadId) return t;
      return {
        ...t,
        status: patch.status ?? t.status,
        color: patch.color ?? t.color,
        conversationId: patch.conversationId ?? t.conversationId,
        model: patch.model ?? t.model,
        title: patch.title !== undefined ? patch.title : t.title,
        hiddenInRail: patch.hiddenInRail !== undefined ? patch.hiddenInRail : t.hiddenInRail,
        updatedAt: now,
      };
    });
    const meta: WorkPlateDocumentMeta = {
      docId: state.docId,
      filePath: state.filePath,
      fileName: state.fileName,
      format: state.format,
      language: state.language,
      revision: state.revision + 1,
      updatedAt: now,
      threads,
      drawings: state.drawings ?? [],
      globalMessages: state.globalMessages ?? [],
      globalThinking: state.globalThinking ?? false,
    };
    this.saveMeta(meta);
    return {
      ...meta,
      content: state.content,
      imageDataUrl: state.imageDataUrl,
      notice: state.notice,
    };
  }

  public async appendGlobalMessage(
    filePath: string,
    role: 'user' | 'assistant' | 'system',
    content: string,
    model?: string
  ): Promise<WorkPlateDocumentState> {
    const state = await this.getDocumentState(filePath);
    const now = new Date().toISOString();
    const msg: ThreadMessage = {
      id: `gmsg_${crypto.randomBytes(4).toString('hex')}`,
      role,
      content,
      model,
      createdAt: now,
    };
    const meta: WorkPlateDocumentMeta = {
      docId: state.docId,
      filePath: state.filePath,
      fileName: state.fileName,
      format: state.format,
      language: state.language,
      revision: state.revision + 1,
      updatedAt: now,
      threads: state.threads,
      drawings: state.drawings ?? [],
      globalMessages: [...(state.globalMessages ?? []), msg],
      globalThinking: role === 'user',
    };
    this.saveMeta(meta);
    return {
      ...meta,
      content: state.content,
      imageDataUrl: state.imageDataUrl,
      notice: state.notice,
    };
  }

  public async saveDrawings(
    filePath: string,
    drawings: DrawingStroke[]
  ): Promise<WorkPlateDocumentState> {
    const state = await this.getDocumentState(filePath);
    const now = new Date().toISOString();
    const meta: WorkPlateDocumentMeta = {
      docId: state.docId,
      filePath: state.filePath,
      fileName: state.fileName,
      format: state.format,
      language: state.language,
      revision: state.revision + 1,
      updatedAt: now,
      threads: state.threads,
      drawings,
      globalMessages: state.globalMessages ?? [],
      globalThinking: state.globalThinking ?? false,
    };
    this.saveMeta(meta);
    return {
      ...meta,
      content: state.content,
      imageDataUrl: state.imageDataUrl,
      notice: state.notice,
    };
  }

  public async proposeEdit(
    filePath: string,
    threadId: string,
    targetQuote: string,
    newText: string,
    summary?: string,
    baseRevision?: number
  ): Promise<{ state: WorkPlateDocumentState; edit: EditPatch }> {
    const state = await this.getDocumentState(filePath);
    const thread = state.threads.find((t) => t.threadId === threadId);
    if (!thread) {
      throw new Error(`Thread ${threadId} not found in ${filePath}`);
    }

    const now = new Date().toISOString();
    const editId = `ed_${crypto.randomBytes(4).toString('hex')}`;
    const applied = applyPatchToContent(
      state.content,
      targetQuote,
      newText,
      thread.anchor.startOffset
    );

    let nextContent = state.content;
    let edit: EditPatch;

    if (applied.ok) {
      nextContent = applied.updatedContent;
      await writeDocumentContent(state.filePath, nextContent, this.backupsDir);
      edit = {
        editId,
        threadId,
        baseRevision: baseRevision ?? state.revision,
        originalText: targetQuote,
        newText,
        range: applied.range,
        status: 'pending',
        summary,
        createdAt: now,
      };
    } else {
      edit = {
        editId,
        threadId,
        baseRevision: baseRevision ?? state.revision,
        originalText: targetQuote,
        newText,
        range: {
          startOffset: thread.anchor.startOffset,
          endOffset: thread.anchor.endOffset,
        },
        status: 'conflict',
        summary: summary ?? '目标原文已被修改，请手动确认是否覆盖。',
        createdAt: now,
      };
    }

    let threads = state.threads.map((t) => {
      if (t.threadId !== threadId) return t;
      return {
        ...t,
        status: 'modified' as ThreadStatus,
        edits: [...t.edits, edit],
        updatedAt: now,
      };
    });

    if (applied.ok) {
      threads = relocateAllThreads(nextContent, threads);
      // Update anchor to cover the newly written text if the edit replaced the anchor itself
      threads = threads.map((t) => {
        if (t.threadId !== threadId) return t;
        if (t.anchor.orphaned && edit.status === 'pending') {
          return {
            ...t,
            anchor: buildAnchor(nextContent, edit.range.startOffset, edit.range.endOffset),
          };
        }
        return t;
      });
    }

    const meta: WorkPlateDocumentMeta = {
      docId: state.docId,
      filePath: state.filePath,
      fileName: state.fileName,
      format: state.format,
      language: state.language,
      revision: state.revision + 1,
      updatedAt: now,
      threads,
      drawings: state.drawings ?? [],
      globalMessages: state.globalMessages ?? [],
      globalThinking: state.globalThinking ?? false,
    };
    this.saveMeta(meta);
    return { state: { ...meta, content: nextContent, notice: state.notice }, edit };
  }

  public async resolveEdit(
    filePath: string,
    threadId: string,
    editId: string,
    action: 'accept' | 'revert'
  ): Promise<WorkPlateDocumentState> {
    const state = await this.getDocumentState(filePath);
    const thread = state.threads.find((t) => t.threadId === threadId);
    if (!thread) throw new Error(`Thread ${threadId} not found`);
    const targetEdit = thread.edits.find((e) => e.editId === editId);
    if (!targetEdit) throw new Error(`Edit ${editId} not found`);

    let nextContent = state.content;
    if (action === 'revert' && targetEdit.status === 'pending') {
      const reverted = revertPatchInContent(state.content, targetEdit);
      if (reverted.ok) {
        nextContent = reverted.updatedContent;
        await writeDocumentContent(state.filePath, nextContent, this.backupsDir);
      }
    }

    const now = new Date().toISOString();
    let threads = state.threads.map((t) => {
      if (t.threadId !== threadId) return t;
      const updatedEdits = t.edits.map((e) =>
        e.editId === editId
          ? { ...e, status: (action === 'accept' ? 'accepted' : 'reverted') as EditPatch['status'] }
          : e
      );
      const stillPending = updatedEdits.some((e) => e.status === 'pending' || e.status === 'conflict');
      return {
        ...t,
        status: (stillPending ? 'modified' : 'active') as ThreadStatus,
        edits: updatedEdits,
        updatedAt: now,
      };
    });

    threads = relocateAllThreads(nextContent, threads);
    const meta: WorkPlateDocumentMeta = {
      docId: state.docId,
      filePath: state.filePath,
      fileName: state.fileName,
      format: state.format,
      language: state.language,
      revision: state.revision + 1,
      updatedAt: now,
      threads,
      drawings: state.drawings ?? [],
      globalMessages: state.globalMessages ?? [],
      globalThinking: state.globalThinking ?? false,
    };
    this.saveMeta(meta);
    return { ...meta, content: nextContent, notice: state.notice };
  }

  public async convertLegacyDoc(
    filePath: string,
    targetExt: '.docx' | '.md'
  ): Promise<WorkPlateDocumentState> {
    const state = await this.getDocumentState(filePath);
    const parsed = path.parse(state.filePath);
    const newPath = path.join(parsed.dir, `${parsed.name}.workplate${targetExt}`);
    await writeDocumentContent(newPath, state.content, this.backupsDir);
    return this.getDocumentState(newPath);
  }
}
