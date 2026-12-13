import { memo, useLayoutEffect, useRef, useState } from 'react';
import { MATN_NODE_HEADER_HEIGHT, MATN_NODE_SIDE_PADDING } from '../graph';
import type { GraphNode } from '../types';

type HighlightBoxes = Map<string, DOMRect>;
export type MatnMeasurementCache = WeakMap<GraphNode, HighlightBoxes>;

interface MatnNodeTextProps {
  node: GraphNode;
  fontSize: number;
  measurements: MatnMeasurementCache;
}

export const MatnNodeText = memo(function MatnNodeText({ node, fontSize, measurements }: MatnNodeTextProps) {
  const group = useRef<SVGGElement>(null);
  const [boxes, setBoxes] = useState(() => measurements.get(node));
  const startY = -node.height / 2 + MATN_NODE_HEADER_HEIGHT + fontSize + 6;

  useLayoutEffect(() => {
    // getBBox returns local SVG units. Panning, zooming and temporarily
    // unmounting a card all preserve the same text layout.
    let measured = measurements.get(node);
    if (!measured) {
      measured = new Map<string, DOMRect>();
      const spans = group.current?.querySelectorAll<SVGTSpanElement>('tspan[data-highlight]') ?? [];
      for (const span of spans) {
        measured.set(span.dataset.highlight!, span.getBBox());
      }
      measurements.set(node, measured);
    }
    setBoxes(measured);
  }, [node, measurements]);

  return (
    <g ref={group}>
      {node.matnLineSegments?.map((line, lineIndex) => (
        <g key={lineIndex}>
          {line.segments.map((segment, index) => {
            const box = boxes?.get(`${lineIndex}-${index}`);
            return box ? (
              <rect
                key={index}
                x={box.x - 3}
                y={box.y - 1}
                width={box.width + 6}
                height={box.height + 4}
                rx={5}
                className="matn-highlight-band"
                fill={segment.color}
              />
            ) : null;
          })}
          <text
            x={node.width / 2 - MATN_NODE_SIDE_PADDING}
            y={startY + lineIndex * (fontSize + 4)}
            textAnchor="end"
            xmlSpace="preserve"
            className="matn-node-text"
            style={{ fontSize: `${fontSize}px` }}
          >
            {line.segments.map((segment, index) => (
              <tspan
                key={index}
                data-highlight={segment.highlightId && segment.color && segment.text ? `${lineIndex}-${index}` : undefined}
                fill={segment.color}
              >
                {segment.text || '\u00a0'}
              </tspan>
            ))}
          </text>
        </g>
      ))}
    </g>
  );
});
