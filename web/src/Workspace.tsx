import { useEffect, useMemo, useRef, useState } from "react";
import type { Viewport } from "@xyflow/react";

import {
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Download,
  FileText,
  FolderOpen,
  Hash,
  LayoutList,
  Link2,
  LogOut,
  Network,
  Pencil,
  Plus,
  Search,
  X,
  Cloud,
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
import { useDrawer } from "./useDrawer";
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
  selected,
  select,
}: {
  map: MapData;
  setMap: (map: MapData) => void;
  user: User;
  library: () => void;
  signOut: () => Promise<void>;
  selected: string | null;
  select: (id: string | null) => void;
}) {
  const [panel, setPanel] = useState("");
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
    searchBox = useRef<HTMLInputElement>(null),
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
  const railRef = useDrawer<HTMLElement>(
    rail,
    "(max-width: 900px)",
    "Workspace navigation",
  );
  function closePanel() {
    setPanel("");
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (panel || editing) return;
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
      if (
        e.key === "/" &&
        !(selected && innerWidth <= 700) &&
        !(e.target as Element).closest("input,textarea,select")
      ) {
        e.preventDefault();
        if (innerWidth <= 900) showRail(true);
        setTimeout(() => searchBox.current?.focus(), 0);
      }
      if (e.key === "Escape") {
        showRail(false);
        select(null);
        backFocus.current?.focus();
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
    backFocus.current = document.activeElement as HTMLElement;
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
        map.notes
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
    [query, tag, map.notes],
  );
  const tags = [
    ...new Set(map.notes.flatMap((n) => n.tags.map((t) => t.toLowerCase()))),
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
      <header className="topbar">
        <a className="brand" href="#/">
          <img src="/mark.svg" alt="" />
          MindWeave
        </a>
        <div className="crumb">
          <span>/</span>
          <BookOpen />
          Workspace
        </div>
        <div className="topRight">
          <button onClick={logout} disabled={busy}>
            <LogOut />
            Sign out
          </button>
        </div>
      </header>
      <div className="layout">
        {rail && (
          <button
            className="scrim"
            aria-label="Close navigation"
            onClick={() => showRail(false)}
          />
        )}
        <aside ref={railRef} className={"rail " + (rail ? "open" : "")}>
          {rail && (
            <button className="closeNav" onClick={() => showRail(false)}>
              <X />
              Close navigation
            </button>
          )}
          <button className="library" onClick={library} disabled={busy}>
            <FolderOpen />
            Workspace library
            <ChevronRight />
          </button>
          <div className="railSection">
            <div className="railHeading">
              Notes <span>{map.notes.length}</span>
              <button
                className="icon"
                aria-label="Create note"
                disabled={blocked}
                onClick={add}
              >
                <Plus />
              </button>
            </div>
            <div className="search">
              <Search />
              <input
                aria-label="Search notes"
                ref={searchBox}
                placeholder="Search notes"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <kbd>/</kbd>
            </div>
            <nav aria-label="Workspace notes">
              {map.notes
                .filter((n) => visible.has(n.id))
                .map((n) => (
                  <button
                    key={n.id}
                    className={selected === n.id ? "chosen" : ""}
                    onClick={() => selectNote(n.id)}
                  >
                    <FileText />
                    {n.title}
                  </button>
                ))}
              {!visible.size && <p className="muted">No matching notes</p>}
            </nav>
          </div>
          <div className="railSection">
            <div className="railHeading">Tags</div>
            <div className="filters">
              {tags.map((t) => (
                <button
                  key={t}
                  aria-pressed={tag === t}
                  onClick={() => setTag(tag === t ? "" : t)}
                >
                  <Hash />
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="railFoot">
            <Cloud />
            <div>
              Private library<small>{user.email}</small>
            </div>
          </div>
        </aside>
        <main>
          <div className="workspaceHead">
            <div className="titleblock">
              <button
                className="mobileMenu icon"
                onClick={() => showRail(true)}
                aria-label="Open navigation"
              >
                <PanelLeft />
              </button>
              <div>
                <h1>{map.name}</h1>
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
              <button
                className="icon"
                aria-label="Rename workspace"
                disabled={blocked}
                onClick={() => {
                  setRename(map.name);
                  setPanel("rename");
                }}
              >
                <Pencil />
              </button>
              <button aria-label="Export" onClick={() => download(map)}>
                <Download />
                <span>Export</span>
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
                  map={map}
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
                  initialViewport={viewport.current}
                  onViewportChange={(next) => {
                    viewport.current = next;
                  }}
                />
              ) : (
                <div className="noteList">
                  {map.notes
                    .filter((n) => visible.has(n.id))
                    .map((n) => (
                      <button key={n.id} onClick={() => selectNote(n.id)}>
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
                note={note}
                map={map}
                close={() => {
                  select(null);
                  backFocus.current?.focus();
                }}
                edit={() => edit(note)}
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
      {panel === "review" && (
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
