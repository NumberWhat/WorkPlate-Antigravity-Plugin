import React, { useEffect, useRef } from 'react';
import { EditorState, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  GutterMarker,
  WidgetType,
  gutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { json } from '@codemirror/lang-json';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import type { DocFormat, StickyThread } from '../shared/types.js';
import { PALETTE } from '../shared/palette.js';
import { MESSAGES, type Locale } from './i18n.js';

interface DecorationInput {
  threads: StickyThread[];
  focusedThreadId: string | null;
  hoveredThreadId: string | null;
  locale: Locale;
}

const setThreadsEffect = StateEffect.define<DecorationInput>();

class AnchorTitleWidget extends WidgetType {
  constructor(
    private readonly threadId: string,
    private readonly label: string,
    private readonly accent: string,
    private readonly bg: string,
    private readonly isFocused: boolean,
    private readonly isDim: boolean,
    private readonly tooltip: string
  ) {
    super();
  }

  eq(other: AnchorTitleWidget): boolean {
    return (
      this.threadId === other.threadId &&
      this.label === other.label &&
      this.accent === other.accent &&
      this.isFocused === other.isFocused &&
      this.isDim === other.isDim &&
      this.tooltip === other.tooltip
    );
  }

  toDOM(): HTMLElement {
    const pill = document.createElement('span');
    pill.className = `wp-inline-tag ${this.isDim ? 'wp-anchor-dim' : ''}`;
    pill.setAttribute('data-thread-id', this.threadId);
    pill.style.backgroundColor = this.bg;
    pill.style.border = `1px solid ${this.accent}`;
    pill.style.color = this.accent;
    if (this.isFocused) {
      pill.style.boxShadow = `0 0 0 1.5px ${this.accent}`;
    }
    pill.title = this.tooltip;

    const dot = document.createElement('span');
    dot.style.width = '6px';
    dot.style.height = '6px';
    dot.style.borderRadius = '999px';
    dot.style.backgroundColor = this.accent;
    dot.style.display = 'inline-block';

    const txt = document.createElement('span');
    txt.textContent = this.label;

    pill.appendChild(dot);
    pill.appendChild(txt);
    return pill;
  }

  ignoreEvent(): boolean {
    return false;
  }
}

class DeletedTextWidget extends WidgetType {
  constructor(
    private readonly text: string,
    private readonly bg: string,
    private readonly border: string,
    private readonly tooltip: string
  ) {
    super();
  }

  eq(other: DeletedTextWidget): boolean {
    return this.text === other.text && this.bg === other.bg && this.tooltip === other.tooltip;
  }

  toDOM(): HTMLElement {
    const span = document.createElement('span');
    span.className = 'wp-edit-del-widget';
    span.style.backgroundColor = this.bg;
    span.style.borderBottom = `1px dashed ${this.border}`;
    span.textContent =
      this.text.length > 80 ? `${this.text.slice(0, 77)}...` : this.text;
    span.title = this.tooltip;
    return span;
  }
}

function buildDecorations(docLength: number, input: DecorationInput): DecorationSet {
  const activeHover = input.hoveredThreadId ?? input.focusedThreadId;
  const msgs = MESSAGES[input.locale];
  const items: Array<{ from: number; to: number; order: number; deco: Decoration }> = [];

  for (const thread of input.threads) {
    // Archived threads hide all highlights, title tags & edit marks in the document
    if (thread.status === 'archived') continue;
    const palette = PALETTE[thread.color];
    const isFocused = activeHover === thread.threadId;
    const isDim = Boolean(activeHover && !isFocused);

    if (!thread.anchor.orphaned) {
      const from = Math.max(0, Math.min(thread.anchor.startOffset, docLength));
      const to = Math.max(from, Math.min(thread.anchor.endOffset, docLength));
      const tagLabel =
        thread.title?.trim() ||
        (thread.anchor.exactQuote.trim()
          ? thread.anchor.exactQuote.trim().slice(0, 12)
          : msgs.noteDefaultTitle(thread.anchor.startLine));

      // 0. Small inline title tag widget right at anchor start (works for BOTH text selections & blank-space notes!)
      items.push({
        from,
        to: from,
        order: 0,
        deco: Decoration.widget({
          widget: new AnchorTitleWidget(
            thread.threadId,
            tagLabel,
            palette.accent,
            palette.badgeBg,
            isFocused,
            isDim,
            msgs.editorInlineTagTitle(tagLabel)
          ),
          side: -1,
        }),
      });

      // 1. Anchor text highlight (when non-empty selection)
      if (to > from) {
        items.push({
          from,
          to,
          order: 1,
          deco: Decoration.mark({
            class: `wp-anchor-mark ${isFocused ? 'wp-anchor-focused' : ''} ${isDim ? 'wp-anchor-dim' : ''}`,
            attributes: {
              style: `background-color: ${palette.anchorBg}; border-bottom: 2px solid ${palette.anchorBorder}; cursor: pointer;`,
              'data-thread-id': thread.threadId,
            },
          }),
        });
      }
    }

    // 2. Pending AI edit highlights (same color as sticky note!)
    for (const edit of thread.edits) {
      if (edit.status !== 'pending') continue;
      const from = Math.max(0, Math.min(edit.range.startOffset, docLength));
      const to = Math.max(from, Math.min(edit.range.endOffset, docLength));

      if (edit.originalText) {
        items.push({
          from,
          to: from,
          order: 2,
          deco: Decoration.widget({
            widget: new DeletedTextWidget(
              edit.originalText,
              palette.diffDelBg,
              palette.accent,
              msgs.editorDeletedTitle(edit.originalText)
            ),
            side: -1,
          }),
        });
      }

      if (to > from) {
        items.push({
          from,
          to,
          order: 3,
          deco: Decoration.mark({
            class: `wp-edit-add ${isDim ? 'wp-anchor-dim' : ''}`,
            attributes: {
              style: `background-color: ${palette.diffAddBg}; border-left: 3px solid ${palette.accent}; cursor: pointer;`,
              'data-edit-id': edit.editId,
              'data-thread-id': thread.threadId,
            },
          }),
        });
      }
    }
  }

  // Sort by `from`, then `to`, then `order` as required by RangeSetBuilder
  items.sort((a, b) => a.from - b.from || a.to - b.to || a.order - b.order);
  const builder = new RangeSetBuilder<Decoration>();
  for (const item of items) {
    builder.add(item.from, item.to, item.deco);
  }
  return builder.finish();
}

class NoteCountGutterMarker extends GutterMarker {
  constructor(
    private readonly count: number,
    private readonly accent: string,
    private readonly firstThreadId: string,
    private readonly tooltip: string
  ) {
    super();
  }

  eq(other: NoteCountGutterMarker): boolean {
    return (
      this.count === other.count &&
      this.accent === other.accent &&
      this.firstThreadId === other.firstThreadId &&
      this.tooltip === other.tooltip
    );
  }

  toDOM(): HTMLElement {
    const badge = document.createElement('span');
    badge.className = 'wp-gutter-count';
    badge.style.backgroundColor = this.accent;
    badge.textContent = String(this.count);
    badge.setAttribute('data-thread-id', this.firstThreadId);
    badge.title = this.tooltip;
    return badge;
  }
}

const workplateThreadsStateField = StateField.define<{ threads: StickyThread[]; locale: Locale }>({
  create() {
    return { threads: [], locale: 'zh' };
  },
  update(prev, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setThreadsEffect)) {
        return { threads: effect.value.threads, locale: effect.value.locale };
      }
    }
    return prev;
  },
});

const noteCountGutter = gutter({
  class: 'wp-note-gutter',
  lineMarker(view, line) {
    const stateVal = view.state.field(workplateThreadsStateField, false);
    if (!stateVal || stateVal.threads.length === 0) return null;
    const lineNo = view.state.doc.lineAt(line.from).number;
    const matching = stateVal.threads.filter(
      (t) =>
        t.status !== 'archived' &&
        !t.anchor.orphaned &&
        t.anchor.startLine === lineNo
    );
    if (matching.length === 0) return null;
    const first = matching[0];
    return new NoteCountGutterMarker(
      matching.length,
      PALETTE[first.color].accent,
      first.threadId,
      MESSAGES[stateVal.locale].editorGutterTitle(matching.length)
    );
  },
  initialSpacer: () => new NoteCountGutterMarker(0, 'transparent', '', ''),
});

const workplateDecorationsField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decos, tr) {
    let next = decos.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setThreadsEffect)) {
        next = buildDecorations(tr.state.doc.length, effect.value);
      }
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

function getLanguageExtension(format: DocFormat, language?: string) {
  if (format === 'markdown') return markdown();
  switch (language) {
    case 'typescript':
      return javascript({ typescript: true });
    case 'tsx':
      return javascript({ typescript: true, jsx: true });
    case 'javascript':
      return javascript();
    case 'jsx':
      return javascript({ jsx: true });
    case 'python':
      return python();
    case 'json':
      return json();
    case 'html':
      return html();
    case 'css':
      return css();
    default:
      return [];
  }
}

export interface SelectionInfo {
  from: number;
  to: number;
  text: string;
}

export interface EditorContextMenuInfo {
  clientX: number;
  clientY: number;
  from: number;
  to: number;
  selectedText: string;
}

interface WorkPlateEditorProps {
  content: string;
  revision: number;
  format: DocFormat;
  language?: string;
  readOnly?: boolean;
  locale: Locale;
  threads: StickyThread[];
  focusedThreadId: string | null;
  hoveredThreadId: string | null;
  scrollToOffset: number | null;
  onChange: (newContent: string) => void;
  onSelectionChange: (sel: SelectionInfo | null) => void;
  onClickThreadMark: (threadId: string) => void;
  onEditorContextMenu: (info: EditorContextMenuInfo) => void;
  onScrollChange?: (scrollLeft: number, scrollTop: number) => void;
  onGutterHover?: (hovering: boolean) => void;
}

export const WorkPlateEditor: React.FC<WorkPlateEditorProps> = ({
  content,
  revision,
  format,
  language,
  readOnly,
  locale,
  threads,
  focusedThreadId,
  hoveredThreadId,
  scrollToOffset,
  onChange,
  onSelectionChange,
  onClickThreadMark,
  onEditorContextMenu,
  onScrollChange,
  onGutterHover,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const localEditRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const onSelectionRef = useRef(onSelectionChange);
  const onClickMarkRef = useRef(onClickThreadMark);
  const onCtxMenuRef = useRef(onEditorContextMenu);
  const onScrollRef = useRef(onScrollChange);
  const onGutterHoverRef = useRef(onGutterHover);

  onChangeRef.current = onChange;
  onSelectionRef.current = onSelectionChange;
  onClickMarkRef.current = onClickThreadMark;
  onCtxMenuRef.current = onEditorContextMenu;
  onScrollRef.current = onScrollChange;
  onGutterHoverRef.current = onGutterHover;

  useEffect(() => {
    if (!hostRef.current) return;

    const state = EditorState.create({
      doc: content,
      extensions: [
        workplateThreadsStateField,
        lineNumbers(),
        noteCountGutter,
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.lineWrapping,
        EditorState.readOnly.of(Boolean(readOnly)),
        getLanguageExtension(format, language),
        workplateDecorationsField,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            localEditRef.current = true;
            onChangeRef.current(update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            const sel = update.state.selection.main;
            if (sel.to > sel.from) {
              onSelectionRef.current({
                from: sel.from,
                to: sel.to,
                text: update.state.doc.sliceString(sel.from, sel.to),
              });
            } else {
              onSelectionRef.current(null);
            }
          }
        }),
        EditorView.domEventHandlers({
          mousedown(event) {
            const target = event.target as HTMLElement | null;
            const marked = target?.closest?.('[data-thread-id]') as HTMLElement | null;
            if (marked && event.button === 0) {
              const tid = marked.getAttribute('data-thread-id');
              if (tid) {
                onClickMarkRef.current(tid);
              }
            }
            return false;
          },
          contextmenu(event, view) {
            event.preventDefault();
            const sel = view.state.selection.main;
            let from = sel.from;
            let to = sel.to;
            let selectedText = '';
            if (to > from) {
              selectedText = view.state.doc.sliceString(from, to);
            } else {
              const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
              const resolved = pos !== null ? pos : view.state.doc.length;
              from = resolved;
              to = resolved;
            }
            onCtxMenuRef.current({
              clientX: event.clientX,
              clientY: event.clientY,
              from,
              to,
              selectedText,
            });
            return true;
          },
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;

    const handleScroll = () => {
      onScrollRef.current?.(view.scrollDOM.scrollLeft, view.scrollDOM.scrollTop);
    };
    view.scrollDOM.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    const gutterDom = view.dom.querySelector('.cm-gutters');
    const onGutterEnter = () => onGutterHoverRef.current?.(true);
    const onGutterLeave = () => onGutterHoverRef.current?.(false);
    gutterDom?.addEventListener('mouseenter', onGutterEnter);
    gutterDom?.addEventListener('mouseleave', onGutterLeave);

    view.dispatch({
      effects: setThreadsEffect.of({
        threads,
        focusedThreadId,
        hoveredThreadId,
        locale,
      }),
    });

    return () => {
      view.scrollDOM.removeEventListener('scroll', handleScroll);
      gutterDom?.removeEventListener('mouseenter', onGutterEnter);
      gutterDom?.removeEventListener('mouseleave', onGutterLeave);
      view.destroy();
      viewRef.current = null;
    };
  }, [format, language, readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== content) {
      if (localEditRef.current) {
        localEditRef.current = false;
        return;
      }
      view.dispatch({
        changes: { from: 0, to: current.length, insert: content },
      });
    } else {
      localEditRef.current = false;
    }
  }, [content, revision]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setThreadsEffect.of({
        threads,
        focusedThreadId,
        hoveredThreadId,
        locale,
      }),
    });
  }, [threads, focusedThreadId, hoveredThreadId, locale]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || scrollToOffset === null) return;
    const pos = Math.max(0, Math.min(scrollToOffset, view.state.doc.length));
    view.dispatch({
      effects: EditorView.scrollIntoView(pos, { y: 'center' }),
    });
  }, [scrollToOffset]);

  return <div ref={hostRef} className="wp-cm-host" />;
};
