import React, { useState } from 'react';
import {
  Archive,
  Check,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Send,
  Sparkles,
  AlertTriangle,
  X,
} from 'lucide-react';
import type { StickyThread, ThreadColorKey } from '../shared/types.js';
import { PALETTE, PALETTE_ORDER } from '../shared/palette.js';

interface StickyNoteCardProps {
  thread: StickyThread;
  isFocused: boolean;
  canSendMessage: boolean;
  activeModelLabel: string;
  cardRef?: (el: HTMLDivElement | null) => void;
  inputRef?: (el: HTMLTextAreaElement | null) => void;
  onFocus: () => void;
  onHover: (hovering: boolean) => void;
  onJumpToAnchor: () => void;
  onSendMessage: (text: string) => Promise<void>;
  onMinimize: () => void;
  onRestoreMinimized: () => void;
  onCloseFromRail: () => void;
  onArchive: () => void;
  onChangeColor: (color: ThreadColorKey) => void;
  onChangeTitle: (title: string) => void;
  onResolveEdit: (editId: string, action: 'accept' | 'revert') => void;
}

export const StickyNoteCard: React.FC<StickyNoteCardProps> = ({
  thread,
  isFocused,
  canSendMessage,
  activeModelLabel,
  cardRef,
  inputRef,
  onFocus,
  onHover,
  onJumpToAnchor,
  onSendMessage,
  onMinimize,
  onRestoreMinimized,
  onCloseFromRail,
  onArchive,
  onChangeColor,
  onChangeTitle,
  onResolveEdit,
}) => {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [showColors, setShowColors] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(thread.title ?? '');

  const palette = PALETTE[thread.color];
  const displayTitle =
    thread.title?.trim() ||
    (thread.anchor.exactQuote.trim()
      ? thread.anchor.exactQuote.trim().slice(0, 14)
      : `批注 L${thread.anchor.startLine}`);
  const pendingEdits = thread.edits.filter(
    (e) => e.status === 'pending' || e.status === 'conflict'
  );

  const commitTitle = () => {
    setEditingTitle(false);
    const cleaned = titleDraft.trim();
    if (cleaned !== (thread.title ?? '')) {
      onChangeTitle(cleaned);
    }
  };

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setDraft('');
    setSending(true);
    try {
      await onSendMessage(text);
    } finally {
      setSending(false);
    }
  };

  if (thread.status === 'minimized') {
    return (
      <div
        ref={cardRef}
        className="wp-note-pill"
        style={{
          borderColor: isFocused ? palette.accent : undefined,
        }}
        onClick={onRestoreMinimized}
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        title="点击展开便利贴"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span className="wp-color-dot" style={{ background: palette.accent }} />
          <span
            style={{
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              fontWeight: 600,
            }}
          >
            {displayTitle}
          </span>
          <span style={{ color: 'var(--wp-text-tertiary)', fontSize: 11 }}>
            L{thread.anchor.startLine}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {thread.status === 'minimized' && pendingEdits.length > 0 && (
            <span
              className="wp-badge"
              style={{ background: palette.badgeBg, color: palette.badgeText }}
            >
              {pendingEdits.length} 修改
            </span>
          )}
          <Maximize2 size={13} />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      className={`wp-note-card ${isFocused ? 'wp-note-focused' : ''}`}
      style={{
        borderColor: isFocused ? palette.accent : undefined,
        boxShadow: isFocused ? `0 0 0 1px ${palette.accent}, var(--md-elev-2)` : undefined,
      }}
      onClick={onFocus}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
    >
      <div
        className="wp-note-head"
        style={{
          background: `linear-gradient(180deg, ${palette.anchorBg} 0%, transparent 100%)`,
        }}
      >
        <div className="wp-note-title">
          <span
            className="wp-color-dot"
            style={{ background: palette.accent }}
            title="点击切换便利贴颜色"
            onClick={(e) => {
              e.stopPropagation();
              setShowColors((v) => !v);
            }}
          />
          {editingTitle ? (
            <input
              className="wp-title-input"
              autoFocus
              value={titleDraft}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTitle();
                if (e.key === 'Escape') setEditingTitle(false);
              }}
            />
          ) : (
            <span
              style={{
                cursor: 'text',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: 118,
              }}
              title="点击编辑小标题标记（会同步显示在文档内）"
              onClick={(e) => {
                e.stopPropagation();
                setTitleDraft(thread.title ?? displayTitle);
                setEditingTitle(true);
              }}
            >
              {displayTitle}
            </span>
          )}
          <span style={{ color: 'var(--wp-text-tertiary)', fontWeight: 500, fontSize: 11 }}>
            L{thread.anchor.startLine}
          </span>
          <span
            className="wp-badge"
            title={`当前便利贴对话模型：${thread.model || activeModelLabel}`}
            style={{ fontWeight: 500 }}
          >
            <Sparkles size={10} />
            {thread.model || activeModelLabel}
          </span>
          {thread.status === 'thinking' && (
            <span
              className="wp-badge"
              style={{ background: palette.badgeBg, color: palette.badgeText }}
            >
              <Loader2 size={11} className="wp-spin" />
              思考中
            </span>
          )}
          {thread.status === 'modified' && (
            <span
              className="wp-badge"
              style={{ background: palette.badgeBg, color: palette.badgeText }}
            >
              已修改
            </span>
          )}
        </div>

        <div className="wp-note-actions">
          <button
            className="wp-btn wp-btn-ghost"
            title="折叠便利贴（保留正文高亮）"
            onClick={(e) => {
              e.stopPropagation();
              onMinimize();
            }}
          >
            <Minimize2 size={13} />
          </button>
          <button
            className="wp-btn wp-btn-ghost"
            title="归档便利贴（隐藏正文高亮，可从归档恢复）"
            onClick={(e) => {
              e.stopPropagation();
              onArchive();
            }}
          >
            <Archive size={13} />
          </button>
          <button
            className="wp-btn wp-btn-ghost"
            title="从右侧工作台关闭（不归档，点击文档内标记可重新打开）"
            onClick={(e) => {
              e.stopPropagation();
              onCloseFromRail();
            }}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {showColors && (
        <div
          style={{
            display: 'flex',
            gap: 6,
            padding: '6px 10px',
            borderBottom: '1px solid var(--wp-border-secondary)',
          }}
        >
          {PALETTE_ORDER.map((c) => (
            <span
              key={c}
              className="wp-color-dot"
              style={{
                width: 14,
                height: 14,
                background: PALETTE[c].accent,
                outline: c === thread.color ? '2px solid var(--wp-text)' : 'none',
                outlineOffset: 1,
              }}
              title={PALETTE[c].label}
              onClick={(e) => {
                e.stopPropagation();
                onChangeColor(c);
                setShowColors(false);
              }}
            />
          ))}
        </div>
      )}

      <div
        className="wp-note-quote"
        style={{
          background: palette.anchorBg,
          borderLeft: `3px solid ${palette.accent}`,
        }}
        onClick={(e) => {
          e.stopPropagation();
          onJumpToAnchor();
        }}
        title="点击跳转到正文锚点"
      >
        {thread.anchor.orphaned && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 2, fontWeight: 600 }}>
            <AlertTriangle size={11} /> 原文锚点已变更
          </div>
        )}
        {thread.anchor.exactQuote.trim() ? (
          <>
            “{thread.anchor.exactQuote.slice(0, 140)}
            {thread.anchor.exactQuote.length > 140 ? '…' : ''}”
          </>
        ) : (
          <span style={{ fontStyle: 'italic' }}>
            空白处批注（第 {thread.anchor.startLine} 行）
          </span>
        )}
      </div>

      <div className="wp-note-messages">
        {thread.messages.length === 0 && (
          <div style={{ color: 'var(--wp-text-tertiary)', fontSize: 11.5, padding: '2px 0' }}>
            在下方输入问题或修改要求，AI 将并行回复并在正文中用同色标记修改。
          </div>
        )}
        {thread.messages.map((m) => (
          <div
            key={m.id}
            className={`wp-msg ${m.role === 'user' ? 'wp-msg-user' : 'wp-msg-assistant'}`}
          >
            {m.role === 'assistant' && m.model && (
              <div
                style={{
                  fontSize: 10.5,
                  color: 'var(--wp-text-tertiary)',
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
        ))}
      </div>

      {pendingEdits.map((edit) => (
        <div
          key={edit.editId}
          className="wp-edit-box"
          style={{
            background: palette.anchorBg,
            borderColor: palette.anchorBorder,
          }}
        >
          <div style={{ fontWeight: 600, color: palette.badgeText }}>
            {edit.status === 'conflict' ? '⚠ 修改冲突（正文已变化）' : '✦ AI 已提交同色修改'}
          </div>
          {edit.summary && <div style={{ marginTop: 2 }}>{edit.summary}</div>}
          <div className="wp-edit-box-actions">
            {edit.status === 'pending' && (
              <>
                <button
                  className="wp-btn"
                  style={{ padding: '3px 8px', fontSize: 11.5 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onResolveEdit(edit.editId, 'accept');
                  }}
                >
                  <Check size={12} /> 接受
                </button>
                <button
                  className="wp-btn"
                  style={{ padding: '3px 8px', fontSize: 11.5 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onResolveEdit(edit.editId, 'revert');
                  }}
                >
                  <RotateCcw size={12} /> 回滚
                </button>
              </>
            )}
          </div>
        </div>
      ))}

      {canSendMessage ? (
        <div className="wp-note-input-row">
          <textarea
            ref={inputRef}
            className="wp-note-textarea"
            rows={1}
            placeholder={`向 ${thread.model || activeModelLabel} 提问或要求修改… (Enter 发送)`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
          />
          <button
            className="wp-btn wp-btn-primary"
            style={{ width: 34, height: 34, padding: 0, flexShrink: 0 }}
            disabled={!draft.trim() || sending}
            onClick={() => void handleSend()}
            title="发送给 AI 并行处理"
          >
            <Send size={14} />
          </button>
        </div>
      ) : (
        <div
          style={{
            padding: '7px 10px',
            fontSize: 11.5,
            color: 'var(--wp-text-secondary)',
            borderTop: '1px solid var(--wp-border-secondary)',
            background: 'var(--wp-bg-secondary)',
          }}
        >
          当前为全局文档库视图，请在对话侧边栏的 WorkPlate 中打开以触发 AI 实时并行对话。
        </div>
      )}
    </div>
  );
};
