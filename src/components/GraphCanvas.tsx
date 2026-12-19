import { PointerEvent as ReactPointerEvent, RefObject, useMemo } from 'react';
import {
  AUTHORITY_REPORT_GAP,
  getAuthorityReportMetrics,
  MATN_NODE_HEADER_HEIGHT,
  MATN_NODE_SIDE_PADDING,
} from '../graph';
import type { SelectionBox } from '../hooks/useBoxSelection';
import type { GraphBounds, GraphNode, RenderableGraph } from '../types';
import { GraphOverview } from './GraphOverview';
import { MatnNodeText, type MatnMeasurementCache } from './MatnNodeText';
import { ReportCountBadge } from './ReportCountBadge';
import { buildVerticalCurve, REPORT_COUNT_BADGE_RADIUS } from '../edgeGeometry';

const OVERVIEW_ZOOM = 0.05;
const MARKER_HIGHLIGHT_ZOOM_THRESHOLD = 0.3;
const COMPACT_MARKER_WIDTH = 16;
const MIN_COMPACT_MARKER_HEIGHT = 12;

interface GraphCanvasProps {
  graph: RenderableGraph;
  isVisible?: boolean;
  renderBounds?: GraphBounds;
  zoom: number;
  svgRef: RefObject<SVGSVGElement | null>;
  narratorFontSize: number;
  matnFontSize: number;
  isBoxSelecting: boolean;
  selectionBox: SelectionBox | null;
  selectedSet: Set<string>;
  selectedEdgeSet: Set<string>;
  selectedReportId?: string | null;
  highlightedReportIds?: ReadonlySet<string>;
  isDragging: boolean;
  isResizing: boolean;
  onCanvasPointerDown: (event: ReactPointerEvent<SVGSVGElement>) => void;
  onNodePointerDown: (event: ReactPointerEvent<SVGGElement>, nodeId: string) => void;
  onResizePointerDown: (event: ReactPointerEvent<SVGRectElement>, node: GraphNode, edge: 'left' | 'right') => void;
  onSelectReport?: (reportId: string) => void;
  onFocusNarrator?: (name: string) => void;
  focusedNarrators?: ReadonlySet<string>;
  selectedStudent?: string | null;
  onSelectStudent?: (name: string) => void;
}

interface MatnHighlightMarker {
  key: string;
  color: string;
  label: string;
  isGeneric?: boolean;
}

const GENERIC_MATN_MARKER: MatnHighlightMarker = {
  key: 'matn',
  color: 'var(--matn-marker-generic-fill)',
  label: 'Matn',
  isGeneric: true,
};

function getMatnHighlightMarkers(node: GraphNode): MatnHighlightMarker[] {
  const markers = new Map<string, MatnHighlightMarker>();

  (node.matnLineSegments ?? []).forEach((line) => {
    line.segments.forEach((segment) => {
      if (!segment.highlightId || !segment.color) {
        return;
      }

      const label = segment.label ?? 'Highlight';
      const markerKey = `${label}:${segment.color}`;
      if (!markers.has(markerKey)) {
        markers.set(markerKey, {
          key: markerKey,
          color: segment.color,
          label,
        });
      }
    });
  });

  return Array.from(markers.values());
}

function getCollapsedMatnMarkers(node: GraphNode): MatnHighlightMarker[] {
  const markers = getMatnHighlightMarkers(node);
  return markers.length > 0 ? markers : [GENERIC_MATN_MARKER];
}

function intersects(area: GraphBounds, bounds: GraphBounds): boolean {
  return bounds.left <= area.right && bounds.right >= area.left
    && bounds.top <= area.bottom && bounds.bottom >= area.top;
}

function nodeInWindow(node: GraphNode, area: GraphBounds): boolean {
  const extra = node.attributedReports?.length
    ? AUTHORITY_REPORT_GAP + getAuthorityReportMetrics(node.attributedReports).width : 0;
  return node.x - node.width / 2 <= area.right && node.x + node.width / 2 + extra >= area.left
    && node.y - node.height / 2 <= area.bottom && node.y + node.height / 2 >= area.top;
}

export function GraphCanvas({
  graph,
  isVisible = true,
  renderBounds,
  zoom,
  svgRef,
  narratorFontSize,
  matnFontSize,
  isBoxSelecting,
  selectionBox,
  selectedSet,
  selectedEdgeSet,
  selectedReportId,
  highlightedReportIds,
  isDragging,
  isResizing,
  onCanvasPointerDown,
  onNodePointerDown,
  onResizePointerDown,
  onSelectReport,
  onFocusNarrator,
  focusedNarrators,
  selectedStudent,
  onSelectStudent,
}: GraphCanvasProps) {
  const showHighlightMarkers = zoom <= MARKER_HIGHLIGHT_ZOOM_THRESHOLD;
  const overview = renderBounds && zoom <= OVERVIEW_ZOOM && !onSelectStudent && typeof Path2D !== 'undefined';
  const measurements = useMemo<MatnMeasurementCache>(() => new WeakMap(), [matnFontSize]);
  const nodes = useMemo(() => renderBounds
    ? graph.nodes.filter((node) => nodeInWindow(node, renderBounds))
    : graph.nodes, [graph.nodes, renderBounds]);
  const edges = useMemo(() => renderBounds
    ? graph.edges.filter((edge) => !edge.bounds || intersects(renderBounds, edge.bounds))
    : graph.edges, [graph.edges, renderBounds]);
  const badges = useMemo(() => edges.filter((edge) => edge.label && edge.reports?.length && (
    !renderBounds || (edge.labelX >= renderBounds.left && edge.labelX <= renderBounds.right
      && edge.labelY >= renderBounds.top && edge.labelY <= renderBounds.bottom)
  )), [edges, renderBounds]);
  const matns = useMemo(() => showHighlightMarkers
    ? nodes.filter((node) => node.type === 'matn').map((node) => ({ node, markers: getCollapsedMatnMarkers(node) }))
    : [], [nodes, showHighlightMarkers]);
  const narrators = useMemo(() => nodes.filter((node) => node.type === 'narrator'), [nodes]);
  const badgeRevision = useMemo(() => ({ graph, zoom }), [graph, zoom]);
  const nodeLabels = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node.label])), [graph.nodes]);
  const matnAttachments = useMemo(() => {
    const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
    return graph.nodes.flatMap((matn) => {
      const anchor = nodes.get(matn.matnAnchorId ?? '');
      if (matn.type !== 'matn' || !anchor) return [];
      const direction = matn.y >= anchor.y ? 1 : -1;
      const curve = buildVerticalCurve(
        { x: anchor.x, y: anchor.y + direction * anchor.height / 2 },
        { x: matn.x, y: matn.y - direction * matn.height / 2 },
        direction,
      );
      return [{ id: matn.id, path: curve.path, bounds: curve.bounds }];
    });
  }, [graph.nodes]);
  const attachments = useMemo(() => renderBounds
    ? matnAttachments.filter((link) => intersects(renderBounds, link.bounds))
    : matnAttachments, [matnAttachments, renderBounds]);

  // A single transparent rectangle per node keeps native SVG hit testing,
  // without laying out thousands of text spans and badges at overview scale.
  const overviewTargets = useMemo(() => overview && nodes.map((node) => (
    <rect
      key={node.id}
      data-node-id={node.id}
      data-node-type={node.type}
      className="node-group"
      x={node.x - node.width / 2}
      y={node.y - node.height / 2}
      width={node.width}
      height={node.height}
      fill="transparent"
    >
      <title>{node.label}</title>
    </rect>
  )), [nodes, overview]);

  // Hidden SVG text has empty bounding boxes. Defer mounting the drawing
  // until the graph is visible, including after edits in the Matns view.
  if (!isVisible) return null;

  return (
    <>
    {overview && (
      <GraphOverview
        bounds={renderBounds}
        zoom={zoom}
        edges={edges}
        attachments={attachments}
        narrators={narrators}
        matns={matns}
        selectedSet={selectedSet}
        selectedEdgeSet={selectedEdgeSet}
        focusedNarrators={focusedNarrators}
      />
    )}
    <svg
      ref={svgRef}
      width={graph.width * zoom}
      height={graph.height * zoom}
      viewBox={`0 0 ${graph.width} ${graph.height}`}
      className={isBoxSelecting ? 'graph-svg selecting' : 'graph-svg'}
      onPointerDown={onCanvasPointerDown}
    >
      <defs>
        <marker
          id="arrow"
          markerWidth="10"
          markerHeight="8"
          refX="9"
          refY="4"
          orient="auto"
          markerUnits="strokeWidth"
        >
          <path d="M 0 0 L 10 4 L 0 8 z" fill="var(--edge)" />
        </marker>
        <marker
          id="arrow-selected"
          markerWidth="10"
          markerHeight="8"
          refX="9"
          refY="4"
          orient="auto"
          markerUnits="strokeWidth"
        >
          <path d="M 0 0 L 10 4 L 0 8 z" fill="var(--edge-selected)" />
        </marker>
      </defs>

      {!overview && attachments.map((attachment) => (
        <path
          key={attachment.id}
          d={attachment.path}
          data-matn-attachment={attachment.id}
          className={selectedSet.has(attachment.id) ? 'matn-attachment selected' : 'matn-attachment'}
        />
      ))}

      {!overview && edges.map((edge) => (
        <g key={edge.id} data-edge-path-id={edge.id}>
          <path
            d={edge.path}
            data-edge-id={edge.id}
            className={selectedEdgeSet.has(edge.id) ? 'graph-edge selected' : 'graph-edge'}
            markerEnd={selectedEdgeSet.has(edge.id) ? 'url(#arrow-selected)' : 'url(#arrow)'}
          />
        </g>
      ))}

      {selectionBox ? (
        <rect
          x={selectionBox.x}
          y={selectionBox.y}
          width={selectionBox.width}
          height={selectionBox.height}
          className="selection-box"
        />
      ) : null}

      {overview ? (
        <g
          onPointerDown={(event) => {
            const id = (event.target as SVGElement).dataset.nodeId;
            if (id) onNodePointerDown(event, id);
          }}
          onDoubleClick={(event) => {
            const { nodeId, nodeType } = (event.target as SVGElement).dataset;
            if (!nodeId || nodeType !== 'narrator') return;
            const label = nodeLabels.get(nodeId);
            if (label) onFocusNarrator?.(label);
          }}
        >
          {overviewTargets}
        </g>
      ) : nodes.map((node) => {
        const selected = selectedSet.has(node.id);
        const isStudent = Boolean(onSelectStudent && node.id.startsWith('focus:student:'));
        const className = [
          'node-group',
          node.isAuthority || node.attributedReports?.length ? 'authority' : '',
          node.type === 'narrator' && focusedNarrators?.has(node.label) ? 'focused-narrator' : '',
          isStudent ? 'student-node' : '',
          selected ? 'selected' : '',
          isDragging && selected ? 'dragging' : '',
          isResizing && selected ? 'resizing' : '',
        ]
          .filter((value) => value.length > 0)
          .join(' ');

        const narratorLineStep = narratorFontSize + 4;
        const narratorLineCount = node.labelLines.length + (node.locationLines?.length ?? 0);
        const labelStartDy = -((narratorLineCount - 1) * narratorLineStep) / 2;
        const matnNodeTextX = node.width / 2 - MATN_NODE_SIDE_PADDING;
        const handleHeight = Math.max(24, node.height - 18);
        const handleY = -handleHeight / 2;
        const authorityReports = getAuthorityReportMetrics(node.attributedReports);

        return (
          <g
            key={node.id}
            transform={`translate(${node.x}, ${node.y})`}
            data-node-id={node.id}
            data-node-type={node.type}
            className={className}
            role={isStudent ? 'button' : undefined}
            tabIndex={isStudent ? 0 : undefined}
            aria-label={isStudent ? `Highlight sources reported by ${node.label}` : undefined}
            aria-pressed={isStudent ? selectedStudent === node.label : undefined}
            onPointerDown={(event) => onNodePointerDown(event, node.id)}
            onKeyDown={(event) => {
              if (isStudent && event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                event.preventDefault();
                event.stopPropagation();
                onSelectStudent?.(node.label);
              }
            }}
            onDoubleClick={(event) => {
              if (node.type === 'narrator' && !(event.target as Element).closest('.report-count-badge')) {
                event.preventDefault();
                event.stopPropagation();
                onFocusNarrator?.(node.label);
              }
            }}
          >
            {node.type === 'narrator' && onFocusNarrator ? <title>{node.label} — double-click to focus on this narrator</title> : null}
            {node.type === 'narrator' ? (
              <rect
                x={-node.width / 2}
                y={-node.height / 2}
                width={node.width}
                height={node.height}
                rx={14}
                className="node-narrator"
              />
            ) : (
              <rect
                x={-node.width / 2}
                y={-node.height / 2}
                width={node.width}
                height={node.height}
                rx={14}
                className="node-matn-hitbox"
              />
            )}

            {node.type === 'matn' ? (
              <>
                {node.report ? (
                  <g className="matn-report-label">
                    <ReportCountBadge
                      reports={[node.report]}
                      x={matnNodeTextX - REPORT_COUNT_BADGE_RADIUS}
                      y={-node.height / 2 + REPORT_COUNT_BADGE_RADIUS + 1}
                      label="Matn wording"
                      selectedReportId={selectedReportId}
                      highlightedReportIds={highlightedReportIds}
                      className={!highlightedReportIds && selected ? 'selected' : undefined}
                      onSelectReport={onSelectReport}
                      revision={badgeRevision}
                    />
                  </g>
                ) : null}
                {selected ? (
                  <>
                    <rect
                      x={-node.width / 2 - 6}
                      y={handleY}
                      width={12}
                      height={handleHeight}
                      className="resize-handle resize-handle-left"
                      onPointerDown={(event) => onResizePointerDown(event, node, 'left')}
                    />
                    <rect
                      x={node.width / 2 - 6}
                      y={handleY}
                      width={12}
                      height={handleHeight}
                      className="resize-handle resize-handle-right"
                      onPointerDown={(event) => onResizePointerDown(event, node, 'right')}
                    />
                  </>
                ) : null}
                {!showHighlightMarkers && (
                  <MatnNodeText node={node} fontSize={matnFontSize} measurements={measurements} />
                )}
              </>
            ) : (
              <text textAnchor="middle" className="node-label" style={{ fontSize: `${narratorFontSize}px` }}>
                {node.labelLines.map((line, index) => (
                  <tspan key={`${node.id}-label-${index}`} x="0" dy={index === 0 ? labelStartDy : narratorLineStep}>
                    {line}
                  </tspan>
                ))}
                {node.locationLines?.map((line, index) => (
                  <tspan key={`${node.id}-location-${index}`} x="0" dy={narratorLineStep} className="node-subtitle">
                    {line}
                  </tspan>
                ))}
              </text>
            )}
            {node.attributedReports?.length ? (
              <g className="authority-report-links">
                <ReportCountBadge
                  reports={node.attributedReports}
                  x={node.width / 2 + AUTHORITY_REPORT_GAP + authorityReports.width / 2}
                  y={0}
                  label={`${node.label} attributions`}
                  selectedReportId={selectedReportId}
                  highlightedReportIds={highlightedReportIds}
                  className={!highlightedReportIds && !selectedReportId && selected ? 'selected' : undefined}
                  onSelectReport={onSelectReport}
                  revision={badgeRevision}
                />
              </g>
            ) : null}
          </g>
        );
      })}
      {/* Keep badges above every path and node so crossings cannot intercept clicks. */}
      {!overview && badges.map((edge) => (
        <g key={`badge:${edge.id}`} data-edge-id={edge.id}>
          <g className={selectedEdgeSet.has(edge.id) ? 'edge-label selected' : 'edge-label'}>
            <ReportCountBadge
              reports={edge.reports!}
              x={edge.labelX}
              y={edge.labelY}
              label={`${nodeLabels.get(edge.source) ?? edge.source} → ${nodeLabels.get(edge.target) ?? edge.target}`}
              selectedReportId={selectedReportId}
              highlightedReportIds={highlightedReportIds}
              className={selectedEdgeSet.has(edge.id) ? 'selected' : undefined}
              onSelectReport={onSelectReport}
              revision={badgeRevision}
            />
          </g>
        </g>
      ))}
    </svg>
    {showHighlightMarkers && !overview ? (
      // No viewBox: one unit in this overlay is one CSS pixel. Zoom only
      // changes the stack's anchor position, never its dimensions or spacing.
      <svg
        className="matn-marker-overlay"
        width={graph.width * zoom}
        height={graph.height * zoom}
        style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}
      >
        {matns.map(({ node, markers }) => {
          const availableHeight = Math.max(1, node.height - MATN_NODE_HEADER_HEIGHT - 16);
          const baseGap = Math.min(10, availableHeight / (markers.length * 2));
          const baseHeight = Math.min(42, (availableHeight - baseGap * (markers.length - 1)) / markers.length);
          const markerWidth = COMPACT_MARKER_WIDTH;
          const markerHeight = Math.max(MIN_COMPACT_MARKER_HEIGHT, baseHeight * MARKER_HIGHLIGHT_ZOOM_THRESHOLD);
          const markerGap = baseGap * MARKER_HIGHLIGHT_ZOOM_THRESHOLD;
          const blockHeight = markers.length * markerHeight + (markers.length - 1) * markerGap;

          return (
            <g
              key={node.id}
              className="matn-highlight-markers"
              data-matn-node-id={node.id}
              transform={`translate(${node.x * zoom}, ${(node.y + MATN_NODE_HEADER_HEIGHT / 2) * zoom})`}
            >
              {markers.map((marker, markerIndex) => (
                <g key={marker.key}>
                  <title>{marker.label}</title>
                  <rect
                    x={-markerWidth / 2}
                    y={-blockHeight / 2 + markerIndex * (markerHeight + markerGap)}
                    width={markerWidth}
                    height={markerHeight}
                    rx={8 * MARKER_HIGHLIGHT_ZOOM_THRESHOLD}
                    className={marker.isGeneric ? 'matn-highlight-marker matn-highlight-marker-generic' : 'matn-highlight-marker'}
                    fill={marker.color}
                  />
                </g>
              ))}
            </g>
          );
        })}
      </svg>
    ) : null}
    </>
  );
}
