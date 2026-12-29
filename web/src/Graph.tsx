import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  ReactFlow,
  ConnectionMode,
  Background,
  Handle,
  Position,
  Panel,
  useNodesState,
  useReactFlow,
  useStore,
  useNodesInitialized,
  ReactFlowProvider,
  type Node,
  type NodeProps,
  type Viewport,
} from "@xyflow/react";
import {
  FileText,
  Braces,
  Maximize,
  Minus,
  Plus,
  Link2,
  Database,
  Workflow,
  MousePointer2,
} from "lucide-react";
import "@xyflow/react/dist/style.css";
import { mapCoordinateLimit } from "../../shared/map.js";
import type { MapData, Note } from "./data";
export function tone(n: Note) {
  const tag = n.tags[0]?.toLowerCase();
  return (
    (
      {
        javascript: "sage",
        dom: "sand",
        events: "sand",
        async: "lilac",
        api: "sky",
        browser: "sky",
      } as Record<string, string>
    )[tag] || "sage"
  );
}
export function NoteIcon({ note }: { note: Note }) {
  const Icon =
    (
      {
        sage: Braces,
        sand: MousePointer2,
        lilac: Workflow,
        sky: Database,
      } as const
    )[tone(note) as "sage"] || FileText;
  return <Icon />;
}
type CardNode = Node<{ note: Note; count: number; active: boolean }, "idea">;
const Card = memo(function Card({ data }: NodeProps<CardNode>) {
  const { note, count, active } = data;
  return (
    <article className={"graphCard " + tone(note) + (active ? " active" : "")}>
      {Object.values(Position).map((side) => (
        <Handle key={side} type="source" id={side} position={side} />
      ))}
      <div className="cardMeta">
        <span className="cardTag">
          <NoteIcon note={note} />
          {note.tags[0] || "Note"}
        </span>
        <span className="edgeCount" aria-label={count + " connections"}>
          <Link2 />
          {count}
        </span>
      </div>
      <h3>{note.title}</h3>
      <p>{note.content.slice(0, 240) || "Empty note"}</p>
    </article>
  );
});
const types = { idea: Card };
const fitOptions = { padding: 0.13, maxZoom: 1.05 };
const coordinate = (value: number) =>
  Math.max(-mapCoordinateLimit, Math.min(mapCoordinateLimit, value));
type Props = {
  map: MapData;
  active: string | null;
  focusNode: string | null;
  onFocused: () => void;
  visible: Set<string>;
  select: (id: string) => void;
  move: (positions: Map<string, { x: number; y: number }>) => void;
  disabled: boolean;
  initialViewport: Viewport | null;
  onViewportChange: (viewport: Viewport) => void;
};
function Canvas({
  map,
  active,
  focusNode,
  onFocused,
  visible,
  select,
  move,
  disabled,
  initialViewport,
  onViewportChange,
}: Props) {
  const viewportOnMount = useRef(initialViewport).current;
  const previousActive = useRef(active);
  const counts = useMemo(() => {
    const totals = new Map<string, number>();
    for (const { source, target } of map.connections) {
      totals.set(source, (totals.get(source) ?? 0) + 1);
      totals.set(target, (totals.get(target) ?? 0) + 1);
    }
    return totals;
  }, [map.connections]);
  const model = useMemo<CardNode[]>(
    () =>
      map.notes.map((n) => ({
        id: n.id,
        type: "idea" as const,
        selected: active === n.id,
        position: { x: n.x, y: n.y },
        ariaLabel: n.title,
        data: {
          note: n,
          count: counts.get(n.id) ?? 0,
          active: active === n.id,
        },
        style: { opacity: visible.has(n.id) ? 1 : 0.25 },
      })),
    [map.notes, counts, visible, active],
  );
  const [nodes, setNodes, onNodesChange] = useNodesState<CardNode>(model);
  useLayoutEffect(() => {
    const activeChanged = previousActive.current !== active;
    previousActive.current = active;
    setNodes((current) => {
      const byId = new Map(current.map((node) => [node.id, node]));
      return model.map((node) => {
        const live = byId.get(node.id);
        if (!live) return node;
        if (
          live.data.note === node.data.note &&
          live.data.count === node.data.count &&
          live.data.active === node.data.active &&
          live.style?.opacity === node.style?.opacity &&
          (live.dragging ||
            (live.position.x === node.position.x &&
              live.position.y === node.position.y)) &&
          (!activeChanged || live.selected === node.selected)
        )
          return live;
        return {
          ...live,
          ...node,
          position: live.dragging ? live.position : node.position,
          selected: activeChanged ? node.selected : live.selected,
        };
      });
    });
  }, [active, model, setNodes]);
  const edges = useMemo(() => {
    // Lines follow the notes while dragging. Recalculate their endpoints on drop.
    const positions = new Map(map.notes.map((note) => [note.id, note]));
    return map.connections.map((e) => {
      const from = positions.get(e.source),
        to = positions.get(e.target);
      const dx = (to?.x ?? 0) - (from?.x ?? 0),
        dy = (to?.y ?? 0) - (from?.y ?? 0);
      const horizontal = Math.abs(dx) > Math.abs(dy) * 1.35;
      const [sourceHandle, targetHandle] = horizontal
        ? dx >= 0
          ? [Position.Right, Position.Left]
          : [Position.Left, Position.Right]
        : dy >= 0
          ? [Position.Bottom, Position.Top]
          : [Position.Top, Position.Bottom];
      return {
        id: JSON.stringify([e.source, e.target]),
        source: e.source,
        target: e.target,
        sourceHandle,
        targetHandle,
        type: "bezier",
        style: { stroke: "var(--wire)", strokeWidth: 2 },
      };
    });
  }, [map.connections, map.notes]);
  const flow = useReactFlow();
  const measured = useNodesInitialized();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  useLayoutEffect(() => {
    if (!active || !measured || focusNode || !width || !height) return;
    const bounds = flow.getNodesBounds([active]);
    if (!bounds.width || !bounds.height) return;
    const viewport = flow.getViewport();
    const margin = 12;
    const zoom = Math.max(
      0.15,
      Math.min(
        viewport.zoom,
        (width - 2 * margin) / bounds.width,
        (height - 2 * margin) / bounds.height,
      ),
    );
    // Preserve the user's framing on each axis that already fits.
    const contain = (
      offset: number,
      start: number,
      size: number,
      extent: number,
    ) =>
      Math.max(
        margin - start * zoom,
        Math.min(offset, extent - margin - (start + size) * zoom),
      );
    const x = contain(viewport.x, bounds.x, bounds.width, width);
    const y = contain(viewport.y, bounds.y, bounds.height, height);
    if (x !== viewport.x || y !== viewport.y || zoom !== viewport.zoom)
      void flow.setViewport({ x, y, zoom });
  }, [active, measured, width, height, focusNode, flow]);
  useEffect(() => {
    if (!focusNode || !measured) return;
    const frame = requestAnimationFrame(() => {
      void flow.fitView({
        nodes: [{ id: focusNode }],
        padding: 0.5,
        maxZoom: 1,
      });
      onFocused();
    });
    return () => cancelAnimationFrame(frame);
  }, [focusNode, measured, flow, onFocused]);
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={types}
      onNodesChange={(changes) => {
        const positions = new Map<string, { x: number; y: number }>();
        const applied = changes.map((change) => {
          if (change.type !== "position" || !change.position) return change;
          const position = {
            x: coordinate(change.position.x),
            y: coordinate(change.position.y),
          };
          if (change.dragging === false && !disabled)
            positions.set(change.id, position);
          return { ...change, position };
        });
        onNodesChange(applied);
        if (positions.size) move(positions);
      }}
      defaultViewport={viewportOnMount ?? undefined}
      onViewportChange={onViewportChange}
      fitView={!viewportOnMount}
      fitViewOptions={fitOptions}
      minZoom={0.15}
      maxZoom={2}
      nodesDraggable={!disabled}
      nodesConnectable={false}
      connectionMode={ConnectionMode.Loose}
      deleteKeyCode={null}
      disableKeyboardA11y={false}
      onNodeClick={(_, n) => select(n.id)}
      onNodeDoubleClick={(_, n) => select(n.id)}
    >
      <Background gap={22} size={1} color="var(--dot)" />
      <Panel position="bottom-left">
        <div className="zoom">
          <button aria-label="Zoom out" onClick={() => flow.zoomOut()}>
            <Minus />
          </button>
          <button aria-label="Fit map" onClick={() => flow.fitView(fitOptions)}>
            <Maximize />
          </button>
          <button aria-label="Zoom in" onClick={() => flow.zoomIn()}>
            <Plus />
          </button>
        </div>
      </Panel>
    </ReactFlow>
  );
}
export default function Graph(props: Props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
