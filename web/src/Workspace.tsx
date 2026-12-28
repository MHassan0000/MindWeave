import { useEffect, useMemo, useRef, useState } from "react";
import type { Viewport } from "@xyflow/react";

import {
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Focus,
  Download,
  FileText,
  LayoutList,
  Link2,
  Network,
  Pencil,
  Plus,
  X,
  PanelLeft,
  Undo2,
  Redo2,
  Share2,
  BookOpenCheck,
} from "lucide-react";
import { ShareDialog } from "./Sheets";
import { ReviewDialog } from "./ReviewDialog";
import Graph, { NoteIcon, tone } from "./Graph";
import { Dialog, ExportDraft } from "./Dialogs";
import { Inspector, NoteForm } from "./Inspector";
import { WorkspaceSidebar } from "./WorkspaceSidebar";
import { ThemeButton } from "./ThemeButton";
import "./workspace.css";
import {
  api,
  download,
  parseMap,
  type MapData,
  type Note,
  type User,
} from "./data";
export function Workspace({
  map: savedMap,
  setMap,
  user,
  library,
  signOut,
  theme,
  toggleTheme,
  selected,
  reviewRequested,
  select,
}: {
  map: MapData;
  setMap: (map: MapData) => void;
  user: User;
  library: () => void;
  signOut: () => Promise<void>;
  theme: "dark" | "light";
  toggleTheme: () => void;
  selected: string | null;
  reviewRequested: boolean;
  select: (id: string | null) => void;
}) {
  const [panel, setPanel] = useState("");
  const [inspectorWidth, setInspectorWidth] = useState(380);
  const [editing, edit] = useState<Note | null>(null),
    [query, search] = useState(""),
    [tag, setTag] = useState(""),
    [view, setView] = useState(innerWidth <= 700 ? "list" : "graph"),
    [rail, showRail] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [failed, setFailed] = useState<{
      draft: MapData;
      canRetry: boolean;
      action: HistoryAction;
      positions?: PositionChange[];
    } | null>(null),
    [layoutDraft, setLayoutDraft] = useState<MapData | null>(null),
    [rename, setRename] = useState("");
  const lock = useRef(false),
    viewport = useRef<Viewport | null>(null),
    navigationTrigger = useRef<HTMLButtonElement>(null),
    backFocus = useRef<HTMLElement | null>(null);
  const map = layoutDraft ?? savedMap;
  const blocked = busy || !!failed;
  type HistoryAction = "edit" | "undo" | "redo";
  type PositionChange = Pick<Note, "id" | "x" | "y">;
  const history = useRef<{ past: MapData[]; future: MapData[] }>({
    past: [],
    future: [],
  });
  const [focusNode, setFocusNode] = useState(selected);
  const [anchor, setAnchor] = useState<string | null>(null);
  const localViewport = useRef<Viewport | null>(null);
  const priorView = useRef(view);
  const focusTopic = map.notes.find((n) => n.id === anchor);
  const displayMap = useMemo(() => {
    if (!focusTopic) return map;
    const ids = new Set([focusTopic.id]);
    for (const { source, target } of map.connections) {
      if (source === focusTopic.id) ids.add(target);
      if (target === focusTopic.id) ids.add(source);
    }
    return {
      ...map,
      notes: map.notes.filter((n) => ids.has(n.id)),
      connections: map.connections.filter(
        (e) => ids.has(e.source) && ids.has(e.target),
      ),
    };
  }, [map, focusTopic]);
  function leaveFocus() {
    setAnchor(null);
    setFocusNode(null);
    setView(priorView.current);
  }
  useEffect(() => {
    if (
      anchor &&
      (!focusTopic ||
        (selected && !displayMap.notes.some((n) => n.id === selected)))
    )
      leaveFocus();
  }, [anchor, focusTopic, selected, displayMap]);
  function focusOn(id: string) {
    if (!anchor) priorView.current = view;
    localViewport.current = null;
    setFocusNode(null);
    setAnchor(id);
    setView("graph");
    if (window.matchMedia("(max-width: 700px)").matches) closeInspector();
  }
  const previousSelection = useRef(selected);
  useEffect(() => {
    if (selected !== previousSelection.current) setFocusNode(selected);
    previousSelection.current = selected;
  }, [selected]);
  function travel(action: "undo" | "redo") {
    const stack =
      action === "undo" ? history.current.past : history.current.future;
    const next = stack.at(-1);
    if (next && !failed && !lock.current) void save(next, action);
  }
  const note = map.notes.find((n) => n.id === selected);
  function closePanel() {
    setPanel("");
    if (reviewRequested) {
      const url = new URL(location.href);
      const [path, query] = url.hash.split("?");
      const params = new URLSearchParams(query);
      params.delete("review");
      url.hash = path + (params.size ? "?" + params : "");
      location.replace(url.href);
    }
  }
  function closeInspector() {
    select(null);
    requestAnimationFrame(() => {
      const previous = backFocus.current;
      const target =
        previous?.isConnected && previous.getClientRects().length
          ? previous
          : navigationTrigger.current;
      target?.focus({ preventScroll: true });
    });
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (panel || reviewRequested || editing) return;
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        !(e.target as Element).closest(
          "input,textarea,select,[contenteditable=true]",
        )
      ) {
        const key = e.key.toLowerCase();
        if (key === "z" || key === "y") {
          e.preventDefault();
          travel(key === "y" || e.shiftKey ? "redo" : "undo");
          return;
        }
      }
      if (e.key === "Escape") {
        if (rail) {
          showRail(false);
          return;
        }
        if (selected) closeInspector();
        else if (anchor) leaveFocus();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    if (!editing && !failed && !busy) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [editing, failed, busy]);
  async function save(
    next: MapData,
    action: HistoryAction = "edit",
    positions?: PositionChange[],
  ) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const path = "/workspaces/" + savedMap.id;
      const revision = savedMap.revision;
      let result: MapData;
      if (positions) {
        const ack = await api<{ revision: number }>(path, "PATCH", {
          revision,
          positions,
        });
        result = { ...next, revision: ack.revision };
      } else {
        result = await api<MapData>(path, "PUT", {
          ...parseMap(JSON.stringify(next)),
          revision,
        });
      }
      const { past, future } = history.current;
      if (action === "undo") past.pop();
      if (action === "redo") future.pop();
      if (action === "edit") future.length = 0;
      const stack = action === "undo" ? future : past;
      stack.push(savedMap);
      if (stack.length > 20) stack.shift();
      setMap(result);
      if (selected && !result.notes.some((n) => n.id === selected))
        select(null);
      setLayoutDraft(null);
      setFailed(null);
      return true;
    } catch (e) {
      const failure = e as Error & { status?: number };
      setError(failure.message);
      setFailed({
        draft: next,
        canRetry: failure.status !== 409,
        action,
        positions,
      });
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function reloadSavedMap() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      setMap(await api<MapData>("/workspaces/" + savedMap.id));
      history.current = { past: [], future: [] };
      setLayoutDraft(null);
      setFailed(null);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function moveNotes(positions: Map<string, { x: number; y: number }>) {
    if (lock.current || failed) return;
    const changed: PositionChange[] = [];
    const notes = map.notes.map((note) => {
      const position = positions.get(note.id);
      if (!position || (note.x === position.x && note.y === position.y))
        return note;
      changed.push({ id: note.id, ...position });
      return { ...note, ...position };
    });
    if (!changed.length) return;
    const next = { ...map, notes };
    setLayoutDraft(next);
    void save(next, "edit", changed);
  }
  function selectNote(id: string) {
    const trigger = document.activeElement as HTMLElement;
    if (!trigger.closest(".inspector")) backFocus.current = trigger;
    select(id);
    showRail(false);
  }
  function add() {
    showRail(false);
    const i = map.notes.length;
    edit({
      id: crypto.randomUUID(),
      title: "",
      content: "",
      tags: [],
      x: 60 + (i % 4) * 250,
      y: 50 + Math.floor(i / 4) * 200,
      createdAt: new Date().toISOString(),
    });
  }
  const visible = useMemo(
    () =>
      new Set(
        displayMap.notes
          .filter(
            (n) =>
              (!tag ||
                n.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) &&
              (n.title + " " + n.content)
                .toLowerCase()
                .includes(query.trim().toLowerCase()),
          )
          .map((n) => n.id),
      ),
    [query, tag, displayMap.notes],
  );
  const tags = [
    ...new Set(
      displayMap.notes.flatMap((n) => n.tags.map((t) => t.toLowerCase())),
    ),
  ];
  async function logout() {
    if (lock.current) return;
    try {
      await signOut();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="app">
      <div className="layout">
        {rail && (
          <button
            className="scrim"
            tabIndex={-1}
            aria-label="Dismiss navigation backdrop"
            onClick={() => showRail(false)}
          />
        )}
        <WorkspaceSidebar
          notes={displayMap.notes}
          tags={tags}
          visible={visible}
          selected={selected}
          user={user}
          query={query}
          search={search}
          tag={tag}
          setTag={setTag}
          open={rail}
          show={showRail}
          editing={!!panel || reviewRequested || !!editing}
          blocked={blocked}
          busy={busy}
          select={selectNote}
          add={add}
          library={library}
          logout={logout}
        />
        <main>
          <header className="editorBar">
            <button
              className="mobileMenu icon"
              ref={navigationTrigger}
              onClick={() => showRail(true)}
              aria-controls="workspace-sidebar"
              aria-expanded={rail}
              aria-label="Open navigation"
            >
              <PanelLeft />
            </button>
            <div className="editorPath">
              <button onClick={library} disabled={busy}>
                Library
              </button>
              <ChevronRight />
              <BookOpen />
              <span>Workspace</span>
            </div>
            <div className="editorUtilities">
              <ThemeButton theme={theme} toggle={toggleTheme} />
              <span className="toolRule" aria-hidden="true" />
              <button
                className="icon"
                aria-label="Rename workspace"
                title="Rename workspace"
                disabled={blocked}
                onClick={() => {
                  setRename(map.name);
                  setPanel("rename");
                }}
              >
                <Pencil />
              </button>
              <button
                className="exportAction"
                title="Export workspace"
                aria-label="Export"
                onClick={() => download(map)}
              >
                <Download />
                <span>Export</span>
              </button>
            </div>
          </header>
          <div className="workspaceHead">
            <div className="titleblock">
              <div>
                <h1 title={map.name}>{map.name}</h1>
                <div className="counts">
                  <span>
                    <FileText />
                    {map.notes.length} notes
                  </span>
                  <span>
                    <Link2 />
                    {map.connections.length} connections
                  </span>
                </div>
              </div>
            </div>
            <button className="primary" onClick={add} disabled={blocked}>
              <Plus />
              New note
            </button>
          </div>
          <div className="toolbar">
            <div className="switch">
              <button
                aria-pressed={view === "graph"}
                onClick={() => setView("graph")}
              >
                <Network />
                Map
              </button>
              <button
                aria-pressed={view === "list"}
                onClick={() => setView("list")}
              >
                <LayoutList />
                List
              </button>
            </div>
            <div className="tools">
              <button
                className="icon"
                aria-label="Undo"
                title="Undo (Ctrl/⌘ Z)"
                disabled={busy || !!failed || !history.current.past.length}
                onClick={() => travel("undo")}
              >
                <Undo2 />
              </button>
              <button
                className="icon"
                aria-label="Redo"
                title="Redo (Ctrl/⌘ Shift Z)"
                disabled={busy || !!failed || !history.current.future.length}
                onClick={() => travel("redo")}
              >
                <Redo2 />
              </button>
              <span className="toolRule" aria-hidden="true" />
              <button
                aria-label="Study review"
                title="Study review"
                disabled={blocked}
                onClick={() => setPanel("review")}
              >
                <BookOpenCheck />
                <span>Review</span>
              </button>
              <button
                aria-label="Share revision sheet"
                title="Share revision sheet"
                disabled={blocked}
                onClick={() => setPanel("share")}
              >
                <Share2 />
                <span>Share</span>
              </button>
            </div>
          </div>
          {error && (
            <div className="banner" role="alert">
              {error}{" "}
              {failed && (
                <>
                  {failed.canRetry && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        void save(failed.draft, failed.action, failed.positions)
                      }
                    >
                      Retry save
                    </button>
                  )}
                  <ExportDraft map={failed.draft} />
                  <button disabled={busy} onClick={reloadSavedMap}>
                    Reload saved map
                  </button>
                </>
              )}
              {!failed && (
                <button
                  aria-label="Dismiss message"
                  className="icon"
                  onClick={() => setError("")}
                >
                  <X />
                </button>
              )}
            </div>
          )}
          {focusTopic && (
            <div className="focusStrip">
              <Focus aria-hidden="true" />
              <strong>{focusTopic.title}</strong>
              <span>
                {displayMap.notes.length - 1} linked{" "}
                {displayMap.notes.length === 2 ? "note" : "notes"}
              </span>
              <button onClick={leaveFocus}>Show full map</button>
            </div>
          )}
          {(query || tag) && (
            <div className="filterStatus">
              {visible.size} matching notes
              <button
                onClick={() => {
                  search("");
                  setTag("");
                }}
              >
                Clear filters
              </button>
            </div>
          )}
          {selected && !note && (
            <div className="banner" role="status">
              This note is no longer in this workspace.{" "}
              <button onClick={() => select(null)}>Dismiss</button>
            </div>
          )}
          <div className="workbody">
            <section className="surface" aria-label="Workspace contents">
              {!map.notes.length ? (
                <div className="empty">
                  <Compass />
                  <h2>Your first idea starts here</h2>
                  <button onClick={add} disabled={blocked} className="primary">
                    <Plus />
                    Create a note
                  </button>
                </div>
              ) : view === "graph" ? (
                <Graph
                  key={focusTopic ? "topic:" + focusTopic.id : "full"}
                  map={displayMap}
                  active={selected}
                  visible={visible}
                  focusNode={focusNode}
                  onFocused={() => setFocusNode(null)}
                  select={(id) => {
                    previousSelection.current = id;
                    setFocusNode(null);
                    selectNote(id);
                  }}
                  disabled={busy || !!failed}
                  move={moveNotes}
                  initialViewport={
                    focusTopic ? localViewport.current : viewport.current
                  }
                  onViewportChange={(next) => {
                    (focusTopic ? localViewport : viewport).current = next;
                  }}
                />
              ) : (
                <div className="noteList">
                  {displayMap.notes
                    .filter((n) => visible.has(n.id))
                    .map((n) => (
                      <button
                        key={n.id}
                        aria-current={selected === n.id ? "true" : undefined}
                        onClick={() => selectNote(n.id)}
                      >
                        <span className={"listIcon " + tone(n)}>
                          <NoteIcon note={n} />
                        </span>
                        <span>
                          <strong>{n.title}</strong>
                          <small>{n.content || "Empty note"}</small>
                        </span>
                        <ChevronRight />
                      </button>
                    ))}
                  {!visible.size && <p>No notes match your filters.</p>}
                </div>
              )}
            </section>
            {note && (
              <Inspector
                width={inspectorWidth}
                resize={setInspectorWidth}
                note={note}
                map={map}
                close={closeInspector}
                navigationOpen={rail}
                edit={() => edit(note)}
                focus={() => focusOn(note.id)}
                focused={anchor === note.id}
                review={() => setPanel("review")}
                disabled={blocked}
                select={selectNote}
                link={(target) =>
                  void save({
                    ...map,
                    connections: [
                      ...map.connections,
                      { source: note.id, target },
                    ],
                  })
                }
                unlink={(target) =>
                  void save({
                    ...map,
                    connections: map.connections.filter(
                      (e) =>
                        !(
                          (e.source === note.id && e.target === target) ||
                          (e.target === note.id && e.source === target)
                        ),
                    ),
                  })
                }
                remove={() => {
                  if (confirm("Delete " + note.title + " and its connections?"))
                    void save({
                      ...map,
                      notes: map.notes.filter((n) => n.id !== note.id),
                      connections: map.connections.filter(
                        (e) => e.source !== note.id && e.target !== note.id,
                      ),
                    });
                }}
              />
            )}
          </div>
          <footer className="status">
            <span role="status">
              <Check />
              {busy
                ? "Saving…"
                : failed
                  ? "Changes need attention"
                  : "Saved to your library"}
            </span>
            <span>
              {view === "graph"
                ? "Drag to arrange · Scroll to zoom"
                : "List view"}
            </span>
          </footer>
        </main>
      </div>
      {panel === "rename" && (
        <Dialog title="Rename workspace" close={closePanel}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await save({ ...map, name: rename })) closePanel();
            }}
          >
            <label>
              Workspace name
              <input
                autoFocus
                required
                maxLength={120}
                value={rename}
                onChange={(e) => setRename(e.target.value)}
              />
            </label>
            <button disabled={busy} className="primary">
              Save name
            </button>
            {error && <p className="error">{error}</p>}
          </form>
        </Dialog>
      )}
      {(panel === "review" || reviewRequested) && (
        <ReviewDialog map={savedMap} topic={selected} close={closePanel} />
      )}
      {panel === "share" && <ShareDialog map={savedMap} close={closePanel} />}
      {editing && (
        <NoteForm
          note={editing}
          close={() => edit(null)}
          save={async (n) => {
            const exists = map.notes.some((i) => i.id === n.id);
            const ok = await save({
              ...map,
              notes: exists
                ? map.notes.map((i) => (i.id === n.id ? n : i))
                : [...map.notes, n],
            });
            if (ok) {
              select(n.id);
              search("");
              setTag("");
            }
            return ok;
          }}
        />
      )}
    </div>
  );
}
