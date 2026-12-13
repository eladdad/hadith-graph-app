import {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { logDragDebug } from '../debug';

const DEFAULT_MIN_ZOOM = 0.005;
const MAX_ZOOM = 2.8;

function getFitZoom(container: HTMLDivElement, graphWidth: number, graphHeight: number): number {
  return Math.min(
    1,
    Math.max(1, container.clientWidth - 48) / Math.max(1, graphWidth),
    Math.max(1, container.clientHeight - 48) / Math.max(1, graphHeight),
  );
}

interface PanState {
  startClientX: number;
  startClientY: number;
  startScrollLeft: number;
  startScrollTop: number;
}

interface ViewportState {
  zoom: number;
  scrollLeft: number;
  scrollTop: number;
}

interface UseGraphViewportParams {
  graphWidth: number;
  graphHeight: number;
}

interface UseGraphViewportResult {
  zoom: number;
  isPanning: boolean;
  svgRef: RefObject<SVGSVGElement | null>;
  graphScrollRef: RefObject<HTMLDivElement | null>;
  clientPointToSvg: (clientX: number, clientY: number) => { x: number; y: number } | null;
  handleGraphPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  handleGraphContextMenu: (event: ReactMouseEvent<HTMLDivElement>) => void;
  fitGraph: () => void;
  centerOnNode: (node: { x: number; y: number }, zoom?: number) => void;
}

export function useGraphViewport({
  graphWidth,
  graphHeight,
}: UseGraphViewportParams): UseGraphViewportResult {
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const graphScrollRef = useRef<HTMLDivElement>(null);
  const panStateRef = useRef<PanState | null>(null);
  const viewportRef = useRef<ViewportState>({ zoom: 1, scrollLeft: 0, scrollTop: 0 });
  const pendingZoomViewportRef = useRef<ViewportState | null>(null);
  const committedZoomRef = useRef(zoom);

  useEffect(() => {
    if (!isPanning) {
      return undefined;
    }

    const handlePointerMove = (event: PointerEvent): void => {
      const panState = panStateRef.current;
      const scrollContainer = graphScrollRef.current;
      if (!panState || !scrollContainer) {
        return;
      }

      const deltaX = event.clientX - panState.startClientX;
      const deltaY = event.clientY - panState.startClientY;

      scrollContainer.scrollLeft = panState.startScrollLeft - deltaX;
      scrollContainer.scrollTop = panState.startScrollTop - deltaY;
      viewportRef.current = {
        zoom: viewportRef.current.zoom,
        scrollLeft: scrollContainer.scrollLeft,
        scrollTop: scrollContainer.scrollTop,
      };
    };

    const finishPan = (): void => {
      panStateRef.current = null;
      setIsPanning(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finishPan);
    window.addEventListener('pointercancel', finishPan);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishPan);
      window.removeEventListener('pointercancel', finishPan);
    };
  }, [isPanning]);

  useLayoutEffect(() => {
    committedZoomRef.current = zoom;
    const scrollContainer = graphScrollRef.current;
    if (!scrollContainer) {
      return;
    }

    const pendingViewport = pendingZoomViewportRef.current;
    if (pendingViewport?.zoom === zoom) {
      scrollContainer.scrollLeft = pendingViewport.scrollLeft;
      scrollContainer.scrollTop = pendingViewport.scrollTop;
      viewportRef.current = {
        zoom,
        scrollLeft: scrollContainer.scrollLeft,
        scrollTop: scrollContainer.scrollTop,
      };
      pendingZoomViewportRef.current = null;
      return;
    }

    viewportRef.current = {
      zoom,
      scrollLeft: scrollContainer.scrollLeft,
      scrollTop: scrollContainer.scrollTop,
    };
  }, [graphHeight, graphWidth, zoom]);

  const applyViewport = useCallback((nextViewport: ViewportState): void => {
    const scrollContainer = graphScrollRef.current;
    if (!scrollContainer) {
      return;
    }

    // A same-zoom move does not trigger React's layout effect, so apply its
    // scroll immediately. A zoom change waits until the SVG dimensions commit.
    if (nextViewport.zoom === committedZoomRef.current) {
      scrollContainer.scrollLeft = nextViewport.scrollLeft;
      scrollContainer.scrollTop = nextViewport.scrollTop;
      viewportRef.current = {
        zoom: nextViewport.zoom,
        scrollLeft: scrollContainer.scrollLeft,
        scrollTop: scrollContainer.scrollTop,
      };
      pendingZoomViewportRef.current = null;
    } else {
      pendingZoomViewportRef.current = nextViewport;
      viewportRef.current = nextViewport;
    }
    setZoom(nextViewport.zoom);
  }, []);

  const fitGraph = useCallback((): void => {
    const scrollContainer = graphScrollRef.current;
    if (!scrollContainer || scrollContainer.clientWidth <= 0 || scrollContainer.clientHeight <= 0) {
      return;
    }

    const nextZoom = getFitZoom(scrollContainer, graphWidth, graphHeight);
    applyViewport({ zoom: nextZoom, scrollLeft: 0, scrollTop: 0 });
  }, [applyViewport, graphHeight, graphWidth]);

  const centerOnNode = useCallback((node: { x: number; y: number }, requestedZoom?: number): void => {
    const scrollContainer = graphScrollRef.current;
    if (!scrollContainer || !Number.isFinite(node.x) || !Number.isFinite(node.y)) {
      return;
    }

    const candidateZoom = requestedZoom ?? viewportRef.current.zoom;
    const minimum = Math.min(DEFAULT_MIN_ZOOM, getFitZoom(scrollContainer, graphWidth, graphHeight));
    const nextZoom = Number.isFinite(candidateZoom)
      ? Math.min(MAX_ZOOM, Math.max(minimum, candidateZoom))
      : viewportRef.current.zoom;
    applyViewport({
      zoom: nextZoom,
      scrollLeft: Math.max(0, node.x * nextZoom - scrollContainer.clientWidth / 2),
      scrollTop: Math.max(0, node.y * nextZoom - scrollContainer.clientHeight / 2),
    });
  }, [applyViewport, graphHeight, graphWidth]);

  const clientPointToSvg = useCallback((clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) {
      logDragDebug('clientPointToSvg:missing-svg', { clientX, clientY });
      return null;
    }

    const ctm = svg.getScreenCTM();
    if (!ctm) {
      logDragDebug('clientPointToSvg:missing-ctm', { clientX, clientY });
      return null;
    }

    const inverseCtm = ctm.inverse();
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const transformed = point.matrixTransform(inverseCtm);
    logDragDebug('clientPointToSvg', {
      clientX,
      clientY,
      ctm: {
        a: ctm.a,
        b: ctm.b,
        c: ctm.c,
        d: ctm.d,
        e: ctm.e,
        f: ctm.f,
      },
      inverseCtm: {
        a: inverseCtm.a,
        b: inverseCtm.b,
        c: inverseCtm.c,
        d: inverseCtm.d,
        e: inverseCtm.e,
        f: inverseCtm.f,
      },
      svgX: transformed.x,
      svgY: transformed.y,
    });
    return { x: transformed.x, y: transformed.y };
  }, []);

  const handleGraphPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 1 && event.button !== 2) {
      return;
    }

    const scrollContainer = graphScrollRef.current;
    if (!scrollContainer) {
      return;
    }

    panStateRef.current = {
      startClientX: event.clientX,
      startClientY: event.clientY,
      startScrollLeft: scrollContainer.scrollLeft,
      startScrollTop: scrollContainer.scrollTop,
    };

    setIsPanning(true);
    event.preventDefault();
    event.stopPropagation();
  }, []);

  const handleGraphWheel = useCallback((event: WheelEvent): void => {
    const scrollContainer = graphScrollRef.current;
    if (!scrollContainer) {
      return;
    }

    const deltaMultiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? scrollContainer.clientHeight
        : 1;
    const deltaY = event.deltaY * deltaMultiplier;

    event.preventDefault();
    event.stopPropagation();

    const rect = scrollContainer.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    const pointerY = event.clientY - rect.top;
    const currentViewport = pendingZoomViewportRef.current ?? viewportRef.current;
    const minimum = Math.min(DEFAULT_MIN_ZOOM, getFitZoom(scrollContainer, graphWidth, graphHeight));
    const nextZoom = Math.min(MAX_ZOOM, Math.max(minimum, currentViewport.zoom * Math.exp(-deltaY * 0.0015)));
    // At full-corpus scale a trackpad step can be well below 0.0001.
    if (nextZoom === currentViewport.zoom) {
      return;
    }

    const graphX = (currentViewport.scrollLeft + pointerX) / currentViewport.zoom;
    const graphY = (currentViewport.scrollTop + pointerY) / currentViewport.zoom;
    applyViewport({
      zoom: nextZoom,
      scrollLeft: graphX * nextZoom - pointerX,
      scrollTop: graphY * nextZoom - pointerY,
    });
  }, [applyViewport, graphHeight, graphWidth]);

  useEffect(() => {
    const scrollContainer = graphScrollRef.current;
    if (!scrollContainer) {
      return undefined;
    }

    scrollContainer.addEventListener('wheel', handleGraphWheel, { passive: false });

    return () => {
      scrollContainer.removeEventListener('wheel', handleGraphWheel);
    };
  }, [handleGraphWheel]);

  const handleGraphContextMenu = useCallback((event: ReactMouseEvent<HTMLDivElement>): void => {
    event.preventDefault();
  }, []);

  return {
    zoom,
    isPanning,
    svgRef,
    graphScrollRef,
    clientPointToSvg,
    handleGraphPointerDown,
    handleGraphContextMenu,
    fitGraph,
    centerOnNode,
  };
}
