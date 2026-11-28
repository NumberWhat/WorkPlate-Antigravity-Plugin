import type { EditPatch, StickyThread, TextAnchor } from '../shared/types.js';

export function offsetToLine(content: string, offset: number): number {
  const clamped = Math.max(0, Math.min(offset, content.length));
  let line = 1;
  for (let i = 0; i < clamped; i++) {
    if (content.charCodeAt(i) === 10) line++;
  }
  return line;
}

export function buildAnchor(content: string, startOffset: number, endOffset: number): TextAnchor {
  const start = Math.max(0, Math.min(startOffset, content.length));
  const end = Math.max(start, Math.min(endOffset, content.length));
  return {
    startOffset: start,
    endOffset: end,
    startLine: offsetToLine(content, start),
    endLine: offsetToLine(content, end),
    exactQuote: content.slice(start, end),
    prefix: content.slice(Math.max(0, start - 32), start),
    suffix: content.slice(end, Math.min(content.length, end + 32)),
    orphaned: false,
  };
}

export function relocateAnchor(content: string, anchor: TextAnchor): TextAnchor {
  const { startOffset, endOffset, exactQuote, prefix, suffix } = anchor;

  if (!exactQuote) {
    const clamped = Math.max(0, Math.min(startOffset, content.length));
    return {
      ...anchor,
      startOffset: clamped,
      endOffset: clamped,
      startLine: offsetToLine(content, clamped),
      endLine: offsetToLine(content, clamped),
      orphaned: false,
    };
  }

  // 1. Exact offset still matches
  if (
    startOffset >= 0 &&
    endOffset <= content.length &&
    content.slice(startOffset, endOffset) === exactQuote
  ) {
    return {
      ...anchor,
      startLine: offsetToLine(content, startOffset),
      endLine: offsetToLine(content, endOffset),
      orphaned: false,
    };
  }

  // 2. Context fingerprint match (prefix + exactQuote + suffix)
  const fullNeedle = `${prefix}${exactQuote}${suffix}`;
  if (prefix || suffix) {
    const ctxIdx = content.indexOf(fullNeedle);
    if (ctxIdx !== -1) {
      const newStart = ctxIdx + prefix.length;
      const newEnd = newStart + exactQuote.length;
      return {
        ...anchor,
        startOffset: newStart,
        endOffset: newEnd,
        startLine: offsetToLine(content, newStart),
        endLine: offsetToLine(content, newEnd),
        orphaned: false,
      };
    }
  }

  // 3. Nearest occurrence of exactQuote to original startOffset
  let bestIdx = -1;
  let bestDist = Infinity;
  let searchFrom = 0;
  while (searchFrom <= content.length) {
    const idx = content.indexOf(exactQuote, searchFrom);
    if (idx === -1) break;
    const dist = Math.abs(idx - startOffset);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = idx;
    }
    searchFrom = idx + 1;
  }

  if (bestIdx !== -1) {
    const newEnd = bestIdx + exactQuote.length;
    return {
      ...anchor,
      startOffset: bestIdx,
      endOffset: newEnd,
      startLine: offsetToLine(content, bestIdx),
      endLine: offsetToLine(content, newEnd),
      prefix: content.slice(Math.max(0, bestIdx - 32), bestIdx),
      suffix: content.slice(newEnd, Math.min(content.length, newEnd + 32)),
      orphaned: false,
    };
  }

  // 4. Orphaned — quote no longer exists in document
  return {
    ...anchor,
    orphaned: true,
  };
}

export function relocateAllThreads(content: string, threads: StickyThread[]): StickyThread[] {
  return threads.map((t) => {
    const newAnchor = relocateAnchor(content, t.anchor);
    const newEdits = t.edits.map((e) => {
      if (e.status !== 'pending') return e;
      if (
        e.range.startOffset >= 0 &&
        e.range.endOffset <= content.length &&
        content.slice(e.range.startOffset, e.range.endOffset) === e.newText
      ) {
        return e;
      }
      // Try to relocate pending edit range
      const idx = findNearest(content, e.newText, e.range.startOffset);
      if (idx !== -1) {
        return {
          ...e,
          range: { startOffset: idx, endOffset: idx + e.newText.length },
        };
      }
      return e;
    });
    return {
      ...t,
      anchor: newAnchor,
      edits: newEdits,
    };
  });
}

export function findNearest(content: string, needle: string, hintOffset: number): number {
  if (!needle) return -1;
  let bestIdx = -1;
  let bestDist = Infinity;
  let pos = 0;
  while (pos <= content.length) {
    const idx = content.indexOf(needle, pos);
    if (idx === -1) break;
    const dist = Math.abs(idx - hintOffset);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = idx;
    }
    pos = idx + 1;
  }
  return bestIdx;
}

export function applyPatchToContent(
  content: string,
  targetQuote: string,
  newText: string,
  hintOffset: number
): { ok: true; updatedContent: string; range: { startOffset: number; endOffset: number } } | { ok: false } {
  const idx = findNearest(content, targetQuote, hintOffset);
  if (idx === -1) {
    return { ok: false };
  }
  const before = content.slice(0, idx);
  const after = content.slice(idx + targetQuote.length);
  const updatedContent = `${before}${newText}${after}`;
  return {
    ok: true,
    updatedContent,
    range: {
      startOffset: idx,
      endOffset: idx + newText.length,
    },
  };
}

export function revertPatchInContent(
  content: string,
  patch: EditPatch
): { ok: true; updatedContent: string } | { ok: false } {
  const { startOffset, endOffset } = patch.range;
  if (
    startOffset >= 0 &&
    endOffset <= content.length &&
    content.slice(startOffset, endOffset) === patch.newText
  ) {
    return {
      ok: true,
      updatedContent: `${content.slice(0, startOffset)}${patch.originalText}${content.slice(endOffset)}`,
    };
  }
  const idx = findNearest(content, patch.newText, startOffset);
  if (idx === -1) return { ok: false };
  return {
    ok: true,
    updatedContent: `${content.slice(0, idx)}${patch.originalText}${content.slice(idx + patch.newText.length)}`,
  };
}
