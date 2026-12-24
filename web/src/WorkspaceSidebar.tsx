import { useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  FolderOpen,
  Hash,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  X,
} from "lucide-react";
import { NoteIcon, tone } from "./Graph";
import type { Note, User } from "./data";
import { useDrawer } from "./useDrawer";

const preference = "mindweave.sidebar.compact.v1";
const drawerWidth = "(max-width: 900px)";
type Props = {
  notes: Note[];
  tags: string[];
  visible: Set<string>;
  selected: string | null;
  user: User;
  query: string;
  search: (query: string) => void;
  tag: string;
  setTag: (tag: string) => void;
  open: boolean;
  show: (open: boolean) => void;
  editing: boolean;
  blocked: boolean;
  busy: boolean;
  select: (id: string) => void;
  add: () => void;
  library: () => void;
  logout: () => void;
};
export function WorkspaceSidebar({
  notes,
  tags,
  visible,
  selected,
  user,
  query,
  search,
  tag,
  setTag,
  open,
  show,
  editing,
  blocked,
  busy,
  select,
  add,
  library,
  logout,
}: Props) {
  const [compact, setCompact] = useState(() => {
    try {
      return localStorage.getItem(preference) === "1";
    } catch {
      return false;
    }
  });
  const searchBox = useRef<HTMLInputElement>(null);
  const drawer = useDrawer<HTMLElement>(
    open,
    drawerWidth,
    "Workspace navigation",
  );
  function resize(next: boolean) {
    setCompact(next);
    try {
      localStorage.setItem(preference, next ? "1" : "0");
    } catch {
      // Use the sidebar setting for this tab if saving fails.
    }
  }
  function findNote() {
    if (matchMedia(drawerWidth).matches) show(true);
    else resize(false);
    requestAnimationFrame(() => searchBox.current?.focus());
  }
  useEffect(() => {
    const media = matchMedia(drawerWidth);
    const change = () => {
      if (!media.matches) show(false);
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, [show]);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        editing ||
        event.key !== "/" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        (selected && matchMedia("(max-width: 700px)").matches) ||
        (event.target as Element).closest(
          "input,textarea,select,[contenteditable=true]",
        )
      )
        return;
      event.preventDefault();
      findNote();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  return (
    <aside
      ref={drawer}
      id="workspace-sidebar"
      aria-label="Workspace navigation"
      className={"rail" + (compact ? " compact" : "") + (open ? " open" : "")}
    >
      <div className="railBrand">
        <a
          className="brand"
          href="#/"
          aria-label="MindWeave home"
          title="MindWeave home"
        >
          <img src="/mark.svg" alt="" />
          <span>MindWeave</span>
        </a>
        <button
          className="icon railToggle"
          aria-expanded={!compact}
          aria-controls="notebook-index"
          aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
          title={compact ? undefined : "Collapse sidebar"}
          onClick={() => resize(!compact)}
        >
          {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
        </button>
        <button
          className="icon drawerClose"
          aria-label="Close navigation"
          onClick={() => show(false)}
        >
          <X />
        </button>
      </div>
      <div className="railActions">
        <button
          className="library"
          title={compact ? undefined : "Workspace library"}
          aria-label="Workspace library"
          disabled={busy}
          onClick={library}
        >
          <FolderOpen />
          <span>Workspace library</span>
          <ChevronRight className="trailing" />
        </button>
        <label className="search">
          <Search />
          <input
            aria-label="Search notes"
            ref={searchBox}
            placeholder="Search notes"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <kbd>/</kbd>
        </label>
        <button
          className="compactAction icon"
          aria-label="Find a note"
          onClick={findNote}
        >
          <Search />
        </button>
        <button
          className="compactAction icon"
          aria-label="Create note"
          disabled={blocked}
          onClick={add}
        >
          <Plus />
        </button>
      </div>
      <div id="notebook-index" className="notebookIndex">
        <div className="railHeading">
          <span>Notes</span>
          <small>{notes.length}</small>
          <button
            className="icon"
            disabled={blocked}
            aria-label="Create note"
            title="Create note"
            onClick={add}
          >
            <Plus />
          </button>
        </div>
        <nav className="noteIndex" aria-label="Workspace notes">
          {notes
            .filter((n) => visible.has(n.id))
            .map((n) => (
              <button
                key={n.id}
                onClick={() => select(n.id)}
                aria-current={selected === n.id ? "true" : undefined}
                title={n.title}
              >
                <span className={"indexIcon " + tone(n)}>
                  <NoteIcon note={n} />
                </span>
                <span className="indexTitle">{n.title}</span>
              </button>
            ))}
          {!visible.size && (
            <p className="muted">
              {notes.length ? "No matching notes" : "No notes yet"}
            </p>
          )}
        </nav>
        {!!tags.length && (
          <details className="tagSection" open>
            <summary>
              Tags <small>{tags.length}</small>
              <ChevronRight />
            </summary>
            <div className="filters">
              {tags.map((t) => (
                <button
                  key={t}
                  aria-pressed={tag === t}
                  title={t}
                  onClick={() => setTag(tag === t ? "" : t)}
                >
                  <Hash />
                  <span>{t}</span>
                </button>
              ))}
            </div>
          </details>
        )}
      </div>
      <footer className="railFoot">
        <span className="profileMark" title={user.name}>
          {Array.from(user.name.trim() || user.email)[0]?.toUpperCase()}
        </span>
        <div className="profileText">
          <strong>{user.name}</strong>
          <small title={user.email}>{user.email}</small>
        </div>
        <button
          className="icon"
          aria-label="Sign out"
          title={compact ? undefined : "Sign out"}
          onClick={logout}
          disabled={busy}
        >
          <LogOut />
        </button>
      </footer>
    </aside>
  );
}
