import React, { useRef, useState } from 'react';
import type { DrawingStroke, DrawTool, ThreadColorKey } from '../shared/types.js';
import { PALETTE } from '../shared/palette.js';

interface DrawingLayerProps {
  drawMode: boolean;
  tool: DrawTool;
  color: ThreadColorKey;
  linkedThreadId: string | null;
  drawings: DrawingStroke[];
  scrollLeft: number;
  scrollTop: number;
  hoveredThreadId: string | null;
  onChangeDrawings: (next: DrawingStroke[]) => void;
  onClickThreadStroke: (threadId: string) => void;
}

function pointsToSvgPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y} L ${points[0].x + 0.5} ${points[0].y + 0.5}`;
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
}

function renderStrokeElement(
  stroke: DrawingStroke,
  isDim: boolean,
  drawMode: boolean,
  onClickThreadStroke: (threadId: string) => void
) {
  const palette = PALETTE[stroke.color] ?? PALETTE.amber;
  const opacity = stroke.tool === 'highlighter' ? (isDim ? 0.14 : 0.34) : isDim ? 0.25 : 0.92;
  const clickable = !drawMode && Boolean(stroke.threadId);
  const commonProps = {
    style: {
      pointerEvents: clickable ? ('stroke' as const) : ('none' as const),
      cursor: clickable ? 'pointer' : undefined,
      transition: 'opacity 0.15s',
    },
    onClick: clickable && stroke.threadId
      ? (e: React.MouseEvent) => {
          e.stopPropagation();
          onClickThreadStroke(stroke.threadId!);
        }
      : undefined,
  };

  if (stroke.tool === 'rect' && stroke.points.length >= 2) {
    const start = stroke.points[0];
    const end = stroke.points[stroke.points.length - 1];
    const x = Math.min(start.x, end.x);
    const y = Math.min(start.y, end.y);
    const w = Math.abs(end.x - start.x);
    const h = Math.abs(end.y - start.y);
    return (
      <rect
        key={stroke.id}
        x={x}
        y={y}
        width={w}
        height={h}
        rx={4}
        fill={palette.anchorBg}
        stroke={palette.accent}
        strokeWidth={stroke.width}
        opacity={opacity}
        {...commonProps}
      />
    );
  }

  if (stroke.tool === 'arrow' && stroke.points.length >= 2) {
    const start = stroke.points[0];
    const end = stroke.points[stroke.points.length - 1];
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const headLen = 11;
    const x1 = end.x - headLen * Math.cos(angle - Math.PI / 6);
    const y1 = end.y - headLen * Math.sin(angle - Math.PI / 6);
    const x2 = end.x - headLen * Math.cos(angle + Math.PI / 6);
    const y2 = end.y - headLen * Math.sin(angle + Math.PI / 6);
    return (
      <g key={stroke.id} opacity={opacity} {...commonProps}>
        <line
          x1={start.x}
          y1={start.y}
          x2={end.x}
          y2={end.y}
          stroke={palette.accent}
          strokeWidth={stroke.width}
          strokeLinecap="round"
        />
        <path
          d={`M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`}
          fill="none"
          stroke={palette.accent}
          strokeWidth={stroke.width}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    );
  }

  return (
    <path
      key={stroke.id}
      d={pointsToSvgPath(stroke.points)}
      fill="none"
      stroke={palette.accent}
      strokeWidth={stroke.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={opacity}
      {...commonProps}
    />
  );
}

export const DrawingLayer: React.FC<DrawingLayerProps> = ({
  drawMode,
  tool,
  color,
  linkedThreadId,
  drawings,
  scrollLeft,
  scrollTop,
  hoveredThreadId,
  onChangeDrawings,
  onClickThreadStroke,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeStroke, setActiveStroke] = useState<DrawingStroke | null>(null);

  const toDocPoint = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    const x = (rect ? e.clientX - rect.left : e.clientX) + scrollLeft;
    const y = (rect ? e.clientY - rect.top : e.clientY) + scrollTop;
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawMode || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toDocPoint(e);
    const stroke: DrawingStroke = {
      id: `dr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      tool,
      color,
      threadId: linkedThreadId ?? undefined,
      points: [pt],
      width: tool === 'highlighter' ? 14 : 2.5,
      createdAt: new Date().toISOString(),
    };
    setActiveStroke(stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activeStroke) return;
    const pt = toDocPoint(e);
    setActiveStroke((prev) => {
      if (!prev) return null;
      if (prev.tool === 'rect' || prev.tool === 'arrow') {
        return { ...prev, points: [prev.points[0], pt] };
      }
      return { ...prev, points: [...prev.points, pt] };
    });
  };

  const finishStroke = () => {
    if (!activeStroke) return;
    const committed = activeStroke;
    setActiveStroke(null);
    if (committed.points.length >= 2) {
      onChangeDrawings([...drawings, committed]);
    }
  };

  const allStrokes = activeStroke ? [...drawings, activeStroke] : drawings;

  return (
    <svg
      ref={svgRef}
      className="wp-draw-overlay"
      style={{
        pointerEvents: drawMode ? 'auto' : 'none',
        cursor: drawMode ? 'crosshair' : 'default',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
    >
      <g transform={`translate(${-scrollLeft}, ${-scrollTop})`}>
        {allStrokes.map((stroke) => {
          const isDim = Boolean(
            hoveredThreadId && stroke.threadId && stroke.threadId !== hoveredThreadId
          );
          return renderStrokeElement(stroke, isDim, drawMode, onClickThreadStroke);
        })}
      </g>
    </svg>
  );
};
