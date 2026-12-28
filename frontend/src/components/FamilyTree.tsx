import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent
} from 'react';
import { flushSync } from 'react-dom';
import type { Person } from '../types';
import { secondaryButton, textButton } from '../ui';
import {
  NODE_HEIGHT,
  NODE_WIDTH,
  LEVEL_GAP,
  buildTreeLayout,
  type TreeLayout
} from '../utils/treeLayout';
import PersonNode from './PersonNode';

interface FamilyTreeProps {
  people: Person[];
  matchedIds: Set<string> | null;
  onOpen: (id: string) => void;
}

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 1.5;
const ZOOM_STEP = 0.1;

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

function roundZoom(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function buildConnectorPath(layout: TreeLayout): string {
  const positions = new Map(layout.nodes.map((node) => [node.id, node]));
  const commands: string[] = [];

  for (const link of layout.spouseLinks) {
    const left = positions.get(link.a);
    const right = positions.get(link.b);
    if (!left || !right) continue;
    const [a, b] = left.x <= right.x ? [left, right] : [right, left];
    const y = a.y + NODE_HEIGHT / 2;
    commands.push(`M ${a.x + NODE_WIDTH} ${y} H ${b.x}`);
  }

  for (const group of layout.childGroups) {
    const parents = group.parentIds
      .map((id) => positions.get(id))
      .filter((node): node is NonNullable<typeof node> => Boolean(node));
    const children = group.childIds
      .map((id) => positions.get(id))
      .filter((node): node is NonNullable<typeof node> => Boolean(node));
    if (parents.length === 0 || children.length === 0) continue;

    const unitLeft = Math.min(...parents.map((node) => node.x));
    const unitRight = Math.max(...parents.map((node) => node.x)) + NODE_WIDTH;
    const hubX = (unitLeft + unitRight) / 2;
    const parentY = parents[0].y;
    const startY = parents.length > 1 ? parentY + NODE_HEIGHT / 2 : parentY + NODE_HEIGHT;
    const busY = parentY + NODE_HEIGHT + LEVEL_GAP / 2;
    const childY = children[0].y;
    const childCenters = children.map((node) => node.x + NODE_WIDTH / 2);
    const minX = Math.min(hubX, ...childCenters);
    const maxX = Math.max(hubX, ...childCenters);

    commands.push(`M ${hubX} ${startY} V ${busY}`);
    if (maxX > minX) commands.push(`M ${minX} ${busY} H ${maxX}`);
    for (const centerX of childCenters) {
      commands.push(`M ${centerX} ${busY} V ${childY}`);
    }
  }

  return commands.join(' ');
}

export default function FamilyTree({ people, matchedIds, onOpen }: FamilyTreeProps) {
  const [zoom, setZoomState] = useState(1);
  const zoomRef = useRef(1);
  const [dragging, setDragging] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(
    null
  );
  const suppressClickRef = useRef(false);
  const layout = useMemo(() => buildTreeLayout(people), [people]);
  const connectorPath = useMemo(() => buildConnectorPath(layout), [layout]);
  const peopleById = useMemo(() => new Map(people.map((person) => [person.id, person])), [people]);

  const applyZoom = useCallback((next: number) => {
    const clamped = clampZoom(next);
    zoomRef.current = clamped;
    setZoomState(clamped);
  }, []);

  const setZoomClamped = (next: number) => applyZoom(Math.round(clampZoom(next) * 100) / 100);

  const zoomAtPoint = useCallback(
    (nextZoom: number, clientX: number, clientY: number) => {
      const previous = zoomRef.current;
      const clamped = clampZoom(nextZoom);
      if (Math.abs(clamped - previous) < 0.0005) return;
      const container = scrollRef.current;
      if (!container) {
        applyZoom(clamped);
        return;
      }
      const rect = container.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const contentX = (container.scrollLeft + px) / previous;
      const contentY = (container.scrollTop + py) / previous;
      flushSync(() => applyZoom(clamped));
      container.scrollLeft = contentX * clamped - px;
      container.scrollTop = contentY * clamped - py;
    },
    [applyZoom]
  );

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? container.clientHeight : 1;
      const deltaY = event.deltaY * unit;
      if (deltaY === 0) return;
      const factor = Math.exp(-deltaY * (event.ctrlKey ? 0.003 : 0.002));
      zoomAtPoint(roundZoom(zoomRef.current * factor), event.clientX, event.clientY);
    };
    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, [zoomAtPoint]);

  const computeFitZoom = useCallback(
    (minimum = MIN_ZOOM) => {
      const container = scrollRef.current;
      if (!container || layout.width <= 0 || layout.height <= 0) return 1;
      const availableWidth = container.clientWidth - 16;
      const availableHeight = container.clientHeight - 16;
      if (availableWidth <= 0) return 1;
      const scale = Math.min(1, availableWidth / layout.width, availableHeight > 0 ? availableHeight / layout.height : 1);
      return Math.min(1, Math.max(minimum, Math.floor(scale * 20) / 20));
    },
    [layout]
  );

  const fitToView = (minimum = MIN_ZOOM) => setZoomClamped(computeFitZoom(minimum));

  const layoutKey = `${layout.width}x${layout.height}x${layout.nodes.length}`;
  const fittedKeyRef = useRef('');
  useEffect(() => {
    if (fittedKeyRef.current === layoutKey) return;
    fittedKeyRef.current = layoutKey;
    // Start with a readable zoom for large trees; the Fit button shows the whole tree.
    const nextZoom = computeFitZoom(0.65);
    applyZoom(nextZoom);
    const container = scrollRef.current;
    if (!container) return;
    const root = layout.nodes.find((node) => node.depth === 0) ?? layout.nodes[0];
    const rootCenter = root ? (root.x + NODE_WIDTH / 2) * nextZoom : 0;
    container.scrollLeft = Math.max(0, rootCenter - container.clientWidth / 2);
    container.scrollTop = 0;
  }, [layoutKey, computeFitZoom, layout, applyZoom]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const container = scrollRef.current;
    if (!container) return;
    dragState.current = {
      x: event.clientX,
      y: event.clientY,
      left: container.scrollLeft,
      top: container.scrollTop,
      moved: false
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = dragState.current;
    const container = scrollRef.current;
    if (!state || !container) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    if (!state.moved) {
      if (Math.hypot(dx, dy) < 4) return;
      state.moved = true;
      setDragging(true);
      try {
        container.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is best-effort (for example with synthetic pointer events).
      }
    }
    container.scrollLeft = state.left - dx;
    container.scrollTop = state.top - dy;
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const state = dragState.current;
    if (!state) return;
    dragState.current = null;
    if (!state.moved) return;
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
    setDragging(false);
    const container = scrollRef.current;
    if (container?.hasPointerCapture(event.pointerId)) {
      container.releasePointerCapture(event.pointerId);
    }
  };

  const handleClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    event.stopPropagation();
    event.preventDefault();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex shrink-0 items-center justify-end gap-2 border-b border-gray-200 px-3 py-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={secondaryButton}
            onClick={() => setZoomClamped(zoom - ZOOM_STEP)}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Zoom out"
          >
            −
          </button>
          <span className="w-12 text-center text-xs font-medium text-gray-600 tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            className={secondaryButton}
            onClick={() => setZoomClamped(zoom + ZOOM_STEP)}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Zoom in"
          >
            +
          </button>
          <button type="button" className={textButton} onClick={() => fitToView()}>
            Fit
          </button>
          <button type="button" className={textButton} onClick={() => setZoomClamped(1)} disabled={zoom === 1}>
            Reset
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className={`min-h-0 flex-1 overflow-auto bg-gray-50/60 ${
          dragging ? 'cursor-grabbing select-none' : 'cursor-grab'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={handleClickCapture}
      >
        <div className="flex min-h-full min-w-full items-center justify-center p-2" style={{ width: 'fit-content' }}>
          <div
            className="relative shrink-0"
            style={{ width: layout.width * zoom, height: layout.height * zoom }}
          >
            <div
              className="absolute top-0 left-0"
              style={{
                width: layout.width,
                height: layout.height,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left'
              }}
            >
              <svg
                className="pointer-events-none absolute inset-0"
                width={layout.width}
                height={layout.height}
                aria-hidden="true"
              >
                <path
                  d={connectorPath}
                  fill="none"
                  stroke="#cbd5e1"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>

              {layout.nodes.map((node) => {
                const person = peopleById.get(node.id);
                if (!person) return null;
                const matched = matchedIds?.has(person.id) ?? false;
                return (
                  <PersonNode
                    key={person.id}
                    person={person}
                    x={node.x}
                    y={node.y}
                    highlighted={matched}
                    dimmed={Boolean(matchedIds) && !matched}
                    onOpen={onOpen}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
