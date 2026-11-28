import React, { useMemo } from 'react';
import { FileText, StickyNote } from 'lucide-react';
import type { DocFormat, StickyThread } from '../shared/types.js';
import { PALETTE } from '../shared/palette.js';
import { useI18n } from './i18n.js';

interface DocumentMinimapProps {
  visible: boolean;
  content: string;
  format: DocFormat;
  threads: StickyThread[];
  searchQuery: string;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onJumpToLine: (offset: number) => void;
  onSelectThread: (threadId: string, offset: number) => void;
}

const LINES_PER_PAGE = 26;

export const DocumentMinimap: React.FC<DocumentMinimapProps> = ({
  visible,
  content,
  format,
  threads,
  searchQuery,
  onMouseEnter,
  onMouseLeave,
  onJumpToLine,
  onSelectThread,
}) => {
  const { t } = useI18n();
  const activeThreads = useMemo(
    () => threads.filter((t) => t.status !== 'archived' && !t.anchor.orphaned),
    [threads]
  );

  const lines = useMemo(() => content.split('\n'), [content]);

  // Precompute line start offsets
  const lineOffsets = useMemo(() => {
    const arr: number[] = [];
    let offset = 0;
    for (const line of lines) {
      arr.push(offset);
      offset += line.length + 1;
    }
    return arr;
  }, [lines]);

  const query = searchQuery.trim().toLowerCase();
  const isPaged = format === 'docx' || format === 'doc_readonly';

  const pages = useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(lines.length / LINES_PER_PAGE));
    const list: Array<{
      pageNum: number;
      startLine: number;
      endLine: number;
      startOffset: number;
      previewLines: string[];
      pageThreads: StickyThread[];
    }> = [];
    for (let p = 0; p < totalPages; p++) {
      const startIdx = p * LINES_PER_PAGE;
      const endIdx = Math.min(lines.length, startIdx + LINES_PER_PAGE);
      const startLine = startIdx + 1;
      const endLine = endIdx;
      const pageThreads = activeThreads.filter(
        (t) => t.anchor.startLine >= startLine && t.anchor.startLine <= endLine
      );
      list.push({
        pageNum: p + 1,
        startLine,
        endLine,
        startOffset: lineOffsets[startIdx] ?? 0,
        previewLines: lines.slice(startIdx, Math.min(endIdx, startIdx + 10)),
        pageThreads,
      });
    }
    return list;
  }, [lines, lineOffsets, activeThreads]);

  if (!visible) return null;

  return (
    <div
      className="wp-minimap-popover"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="wp-minimap-head">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <FileText size={12} />
          {isPaged ? t.minimapPagesTitle(pages.length) : t.minimapLinesTitle(lines.length)}
        </span>
        <span className="wp-badge" style={{ padding: '1px 7px', fontSize: 10.5 }}>
          {t.activeNotesBadge(activeThreads.length)}
        </span>
      </div>

      <div className="wp-minimap-body">
        {isPaged ? (
          <div className="wp-minimap-pages">
            {pages.map((pg) => {
              const hasMatch =
                Boolean(query) &&
                pg.pageThreads.some((t) =>
                  (t.title ?? t.anchor.exactQuote).toLowerCase().includes(query)
                );
              return (
                <div
                  key={pg.pageNum}
                  className={`wp-minimap-page-card ${hasMatch ? 'wp-minimap-match' : ''}`}
                  onClick={() => onJumpToLine(pg.startOffset)}
                >
                  <div className="wp-minimap-page-meta">
                    <span>{t.minimapPageLabel(pg.pageNum)}</span>
                    {pg.pageThreads.length > 0 && (
                      <span
                        className="wp-minimap-count"
                        style={{
                          background: PALETTE[pg.pageThreads[0].color].accent,
                        }}
                        title={t.minimapPageNotesTitle(pg.pageThreads.length)}
                      >
                        <StickyNote size={9} /> {pg.pageThreads.length}
                      </span>
                    )}
                  </div>
                  <div className="wp-minimap-page-lines">
                    {pg.previewLines.map((ln, idx) => (
                      <div
                        key={idx}
                        className="wp-minimap-bar"
                        style={{
                          width: `${Math.min(100, Math.max(12, ln.trim().length * 2.2))}%`,
                        }}
                      />
                    ))}
                  </div>
                  {pg.pageThreads.length > 0 && (
                    <div className="wp-minimap-tags">
                      {pg.pageThreads.slice(0, 3).map((t) => {
                        const p = PALETTE[t.color];
                        const label = t.title?.trim() || `L${t.anchor.startLine}`;
                        return (
                          <button
                            key={t.threadId}
                            className="wp-minimap-tag"
                            style={{ background: p.badgeBg, color: p.accent, borderColor: p.anchorBorder }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectThread(t.threadId, t.anchor.startOffset);
                            }}
                          >
                            {label.slice(0, 10)}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="wp-minimap-lines-view">
            {pages.map((chunk) => {
              const hasMatch =
                Boolean(query) &&
                chunk.pageThreads.some((t) =>
                  (t.title ?? t.anchor.exactQuote).toLowerCase().includes(query)
                );
              return (
                <div
                  key={chunk.pageNum}
                  className={`wp-minimap-chunk ${hasMatch ? 'wp-minimap-match' : ''}`}
                  onClick={() => onJumpToLine(chunk.startOffset)}
                >
                  <div className="wp-minimap-chunk-head">
                    <span>
                      L{chunk.startLine}–{chunk.endLine}
                    </span>
                    {chunk.pageThreads.length > 0 && (
                      <span
                        className="wp-minimap-count"
                        style={{
                          background: PALETTE[chunk.pageThreads[0].color].accent,
                        }}
                      >
                        {chunk.pageThreads.length}
                      </span>
                    )}
                  </div>
                  <div className="wp-minimap-page-lines">
                    {chunk.previewLines.slice(0, 6).map((ln, idx) => {
                      const lineNo = chunk.startLine + idx;
                      const lineThread = chunk.pageThreads.find(
                        (t) => t.anchor.startLine === lineNo
                      );
                      return (
                        <div
                          key={idx}
                          className="wp-minimap-bar"
                          style={{
                            width: `${Math.min(100, Math.max(10, ln.trim().length * 1.8))}%`,
                            background: lineThread
                              ? PALETTE[lineThread.color].accent
                              : undefined,
                            opacity: lineThread ? 0.95 : undefined,
                          }}
                        />
                      );
                    })}
                  </div>
                  {chunk.pageThreads.length > 0 && (
                    <div className="wp-minimap-tags">
                      {chunk.pageThreads.map((t) => {
                        const p = PALETTE[t.color];
                        const label = t.title?.trim() || `L${t.anchor.startLine}`;
                        const matched =
                          Boolean(query) && label.toLowerCase().includes(query);
                        return (
                          <button
                            key={t.threadId}
                            className="wp-minimap-tag"
                            style={{
                              background: matched ? p.accent : p.badgeBg,
                              color: matched ? '#fff' : p.accent,
                              borderColor: p.anchorBorder,
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectThread(t.threadId, t.anchor.startOffset);
                            }}
                          >
                            {label.slice(0, 12)}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
