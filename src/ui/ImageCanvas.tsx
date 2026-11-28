import React, { useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import type { StickyThread } from '../shared/types.js';
import { PALETTE } from '../shared/palette.js';
import { useI18n } from './i18n.js';

export interface ImagePinContextMenu {
  clientX: number;
  clientY: number;
  xPct: number;
  yPct: number;
  wPct?: number;
  hPct?: number;
}

interface ImageCanvasProps {
  imageDataUrl?: string;
  fileName: string;
  threads: StickyThread[];
  focusedThreadId: string | null;
  hoveredThreadId: string | null;
  drawMode: boolean;
  onClickThreadPin: (threadId: string) => void;
  onCreateRegionPin: (coords: { xPct: number; yPct: number; wPct?: number; hPct?: number }) => void;
  onImageContextMenu: (info: ImagePinContextMenu) => void;
  onScrollChange?: (scrollLeft: number, scrollTop: number) => void;
}

export const ImageCanvas: React.FC<ImageCanvasProps> = ({
  imageDataUrl,
  fileName,
  threads,
  focusedThreadId,
  hoveredThreadId,
  drawMode,
  onClickThreadPin,
  onCreateRegionPin,
  onImageContextMenu,
  onScrollChange,
}) => {
  const { t } = useI18n();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [dragBox, setDragBox] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);

  const activeThreads = threads.filter((t) => t.status !== 'archived');
  const activeHover = hoveredThreadId ?? focusedThreadId;

  const getPct = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { xPct: 50, yPct: 50 };
    const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return { xPct, yPct };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (drawMode || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-thread-id]')) return;
    const { xPct, yPct } = getPct(e.clientX, e.clientY);
    setDragBox({ startX: xPct, startY: yPct, curX: xPct, curY: yPct });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragBox) return;
    const { xPct, yPct } = getPct(e.clientX, e.clientY);
    setDragBox((prev) => (prev ? { ...prev, curX: xPct, curY: yPct } : null));
  };

  const handleMouseUp = () => {
    if (!dragBox) return;
    const x = Math.min(dragBox.startX, dragBox.curX);
    const y = Math.min(dragBox.startY, dragBox.curY);
    const w = Math.abs(dragBox.curX - dragBox.startX);
    const h = Math.abs(dragBox.curY - dragBox.startY);
    setDragBox(null);
    // Only create region box on intentional drag (> 2.5% in width or height)
    if (w >= 2.5 || h >= 2.5) {
      onCreateRegionPin({ xPct: x, yPct: y, wPct: w, hPct: h });
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const { xPct, yPct } = getPct(e.clientX, e.clientY);
    onImageContextMenu({
      clientX: e.clientX,
      clientY: e.clientY,
      xPct,
      yPct,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div className="wp-selection-bar">
        <span className="wp-selection-preview">
          {t.imageHintPre}<b>{t.imageHintDrag}</b>{t.imageHintOr}<b>{t.imageHintRightClick}</b>{t.imageHintPost}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            className="wp-btn"
            style={{ padding: '3px 8px' }}
            onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))))}
            title={t.zoomOut}
          >
            <ZoomOut size={12} />
          </button>
          <span className="wp-badge">{Math.round(zoom * 100)}%</span>
          <button
            className="wp-btn"
            style={{ padding: '3px 8px' }}
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
            title={t.zoomIn}
          >
            <ZoomIn size={12} />
          </button>
          <button
            className="wp-btn"
            style={{ padding: '3px 8px' }}
            onClick={() => setZoom(1)}
            title={t.zoomReset}
          >
            <RotateCcw size={12} />
          </button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="wp-image-scroller"
        onScroll={(e) => {
          const el = e.currentTarget;
          onScrollChange?.(el.scrollLeft, el.scrollTop);
        }}
      >
        {imageDataUrl ? (
          <div
            ref={stageRef}
            className="wp-image-stage"
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'top center',
            }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={() => setDragBox(null)}
            onContextMenu={handleContextMenu}
          >
            <img
              src={imageDataUrl}
              alt={fileName}
              draggable={false}
              className="wp-image-el"
            />

            {/* Live drag selection box preview */}
            {dragBox && (
              <div
                className="wp-image-drag-box"
                style={{
                  left: `${Math.min(dragBox.startX, dragBox.curX)}%`,
                  top: `${Math.min(dragBox.startY, dragBox.curY)}%`,
                  width: `${Math.abs(dragBox.curX - dragBox.startX)}%`,
                  height: `${Math.abs(dragBox.curY - dragBox.startY)}%`,
                }}
              />
            )}

            {/* Color-coded image pins & region boxes */}
            {activeThreads.map((th, idx) => {
              const p = PALETTE[th.color];
              const isFocused = activeHover === th.threadId;
              const isDim = Boolean(activeHover && !isFocused);
              const xPct = th.anchor.xPct ?? 12 + ((idx * 13) % 70);
              const yPct = th.anchor.yPct ?? 12 + ((idx * 17) % 70);
              const hasBox = Boolean(th.anchor.wPct && th.anchor.hPct);
              const label = th.title?.trim() || t.imagePinDefault(idx + 1);

              return (
                <React.Fragment key={th.threadId}>
                  {hasBox && (
                    <div
                      data-thread-id={th.threadId}
                      className="wp-image-region-box"
                      style={{
                        left: `${xPct}%`,
                        top: `${yPct}%`,
                        width: `${th.anchor.wPct}%`,
                        height: `${th.anchor.hPct}%`,
                        background: p.anchorBg,
                        borderColor: p.accent,
                        opacity: isDim ? 0.3 : 1,
                        boxShadow: isFocused ? `0 0 0 2px ${p.accent}` : undefined,
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onClickThreadPin(th.threadId);
                      }}
                      title={t.jumpToPinTooltip(label)}
                    />
                  )}
                  <button
                    data-thread-id={th.threadId}
                    className="wp-image-pin"
                    style={{
                      left: `${xPct}%`,
                      top: `${yPct}%`,
                      background: p.accent,
                      opacity: isDim ? 0.38 : 1,
                      boxShadow: isFocused
                        ? `0 0 0 3px #ffffff, 0 0 0 5px ${p.accent}`
                        : '0 2px 8px rgba(0,0,0,0.28)',
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onClickThreadPin(th.threadId);
                    }}
                    title={t.jumpToPinTooltip(label)}
                  >
                    <span className="wp-image-pin-dot" />
                    <span>{label}</span>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        ) : (
          <div className="wp-empty-rail">{t.loadingImage}</div>
        )}
      </div>
    </div>
  );
};
