import { useLayoutEffect, useMemo, useRef } from 'react';
import type { GraphBounds, GraphNode } from '../types';

interface Link {
  id: string;
  path: string;
}

interface GraphOverviewProps {
  bounds: GraphBounds;
  zoom: number;
  edges: Link[];
  attachments: Link[];
  narrators: GraphNode[];
  matns: { node: GraphNode; markers: { color: string; isGeneric?: boolean }[] }[];
  selectedSet: ReadonlySet<string>;
  selectedEdgeSet: ReadonlySet<string>;
  focusedNarrators?: ReadonlySet<string>;
}

function linkPaths(links: Link[], selection: ReadonlySet<string>) {
  const normal: string[] = [];
  const selected: string[] = [];
  for (const link of links) {
    (selection.has(link.id) ? selected : normal).push(link.path);
  }
  return { normal: new Path2D(normal.join(' ')), selected: new Path2D(selected.join(' ')) };
}

// Only the buffered window gets a bitmap. The SVG above it still handles
// node selection, double-click focus, dragging and box selection.
export function GraphOverview({
  bounds, zoom, edges, attachments, narrators, matns, selectedSet, selectedEdgeSet, focusedNarrators,
}: GraphOverviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const connections = useMemo(() => linkPaths(edges, selectedEdgeSet), [edges, selectedEdgeSet]);
  const stems = useMemo(() => linkPaths(attachments, selectedSet), [attachments, selectedSet]);
  const width = (bounds.right - bounds.left) * zoom;
  const height = (bounds.bottom - bounds.top) * zoom;
  const ratio = Math.min(2, window.devicePixelRatio || 1);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !width || !height) return;

    const paint = () => {
      const style = getComputedStyle(canvas);
      const color = (name: string) => style.getPropertyValue(name).trim();
      const selected = color('--edge-selected');
      const edge = color('--edge');
      const narrator = color('--narrator-stroke');
      const authority = color('--authority-stroke');
      const generic = color('--matn-marker-generic-fill');
      const left = -bounds.left * zoom * ratio;
      const top = -bounds.top * zoom * ratio;

      context.resetTransform();
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.setTransform(ratio * zoom, 0, 0, ratio * zoom, left, top);
      context.strokeStyle = edge;
      context.lineWidth = 0.6 / zoom;
      context.stroke(stems.normal);
      context.stroke(connections.normal);
      context.lineWidth = 1.5 / zoom;
      context.strokeStyle = selected;
      context.stroke(stems.selected);
      context.stroke(connections.selected);

      context.setTransform(ratio, 0, 0, ratio, left, top);
      for (const node of narrators) {
        const isSelected = selectedSet.has(node.id) || focusedNarrators?.has(node.label);
        const fill = node.isAuthority || node.attributedReports?.length ? authority : narrator;
        context.fillStyle = isSelected ? selected : fill;
        const w = Math.max(1, node.width * zoom);
        const h = Math.max(isSelected ? 2 : 1, node.height * zoom);
        context.fillRect(node.x * zoom - w / 2, node.y * zoom - h / 2, w, h);
      }

      for (const { node, markers } of matns) {
        // Keep adjacent reports distinct even when their columns are only
        // a few pixels apart. Each highlight retains its legend colour.
        const w = Math.max(1, Math.min(16, node.width * zoom));
        const h = Math.max(1, Math.min(12, node.height * zoom / markers.length));
        const x = node.x * zoom - w / 2;
        const y = node.y * zoom - markers.length * h / 2;
        markers.forEach((marker, index) => {
          context.fillStyle = marker.isGeneric ? generic : marker.color;
          context.fillRect(x, y + index * h, w, h);
        });
        if (selectedSet.has(node.id)) {
          context.lineWidth = 1;
          context.strokeRect(x, y, w, markers.length * h);
        }
      }
    };

    paint();
    const theme = new MutationObserver(paint);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => theme.disconnect();
  }, [bounds, connections, focusedNarrators, height, matns, narrators, ratio, selectedSet, stems, width, zoom]);

  return (
    <div className="graph-overview" aria-hidden="true">
      <canvas
        ref={canvasRef}
        width={Math.ceil(width * ratio)}
        height={Math.ceil(height * ratio)}
        style={{ left: bounds.left * zoom, top: bounds.top * zoom, width, height }}
      />
    </div>
  );
}
