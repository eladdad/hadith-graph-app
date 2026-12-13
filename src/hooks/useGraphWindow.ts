import { type RefObject, useLayoutEffect, useState } from 'react';
import type { GraphBounds } from '../types';

const BUFFER_PX = 200;
const LARGE_GRAPH_NODES = 400;

interface GraphWindow extends GraphBounds {
  scale: number;
}

// Before the first measurement, avoid mounting a whole newly imported graph.
const EMPTY_WINDOW: GraphWindow = { left: 0, top: 0, right: 0, bottom: 0, scale: 1 };

export function useGraphWindow(
  scrollRef: RefObject<HTMLDivElement | null>,
  zoom: number,
  nodeCount: number,
): GraphBounds | undefined {
  const enabled = nodeCount >= LARGE_GRAPH_NODES && typeof ResizeObserver !== 'undefined';
  const [area, setArea] = useState<GraphWindow>(EMPTY_WINDOW);

  // Run after useGraphViewport applies the scroll offset for pointer-anchored
  // zooms, focus changes and Fit graph. All bounds are in graph coordinates.
  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (!enabled || !scroll) return;

    const update = () => {
      const { scrollLeft, scrollTop, clientWidth, clientHeight } = scroll;
      if (!clientWidth || !clientHeight) return;
      const left = scrollLeft / zoom;
      const top = scrollTop / zoom;
      const right = (scrollLeft + clientWidth) / zoom;
      const bottom = (scrollTop + clientHeight) / zoom;
      const buffer = BUFFER_PX / zoom;
      setArea((previous) => {
        // Native scrolling can move within the buffer without a React render.
        // Refresh early and shrink the window as the user zooms in.
        const margin = buffer / 3;
        if (zoom <= previous.scale * 1.5
          && left - margin >= previous.left && top - margin >= previous.top
          && right + margin <= previous.right && bottom + margin <= previous.bottom) {
          return previous;
        }
        return { left: left - buffer, top: top - buffer, right: right + buffer, bottom: bottom + buffer, scale: zoom };
      });
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(scroll);
    scroll.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      scroll.removeEventListener('scroll', update);
    };
  }, [enabled, scrollRef, zoom]);

  if (!enabled) return undefined;
  // Avoid allocating an oversized canvas on a jump between zoom levels.
  return zoom > area.scale * 1.5 ? EMPTY_WINDOW : area;
}
