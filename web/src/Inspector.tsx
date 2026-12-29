import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  FilePenLine,
  Focus,
  Link2,
  ArrowUpRight,
  Unlink,
  Trash2,
  X,
  Plus,
} from "lucide-react";
import type { MapData, Note } from "./data";
import { NoteIcon, tone } from "./Graph";
import { Dialog } from "./Dialogs";
import { templates, outline } from "./noteTemplates";
import { useDrawer } from "./useDrawer";
export function Inspector({
  width,
  resize,
  note,
  map,
  close,
  edit,
  review,
  focus,
  focused,
  disabled,
  navigationOpen,
  select,
  link,
  unlink,
  remove,
}: {
  width: number;
  resize: (width: number) => void;
  note: Note;
  map: MapData;
  close: () => void;
  edit: () => void;
  review: () => void;
  focus: () => void;
  focused: boolean;
  disabled: boolean;
  navigationOpen: boolean;
  select: (id: string) => void;
  link: (id: string) => void;
  unlink: (id: string) => void;
  remove: () => void;
}) {
  const drawer = useDrawer<HTMLElement>(
    !navigationOpen,
    "(max-width: 700px)",
    "Note details",
  );
  const related = map.connections
    .filter((e) => e.source === note.id || e.target === note.id)
    .map((e) => (e.source === note.id ? e.target : e.source));
  const panelId = useId();
  const gripOffset = useRef(0);
  const [limit, setLimit] = useState(640);
  useLayoutEffect(() => {
    const parent = drawer.current?.parentElement;
    if (!parent) return;
    const measure = () =>
      setLimit(Math.min(640, Math.floor(parent.clientWidth * 0.42)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [drawer]);
  const minimum = Math.min(280, limit);
  const bounded = (value: number) =>
    Math.max(minimum, Math.min(limit, Math.round(value)));
  const shownWidth = bounded(width);
  useLayoutEffect(() => {
    drawer.current?.querySelector(".inspectBody")?.scrollTo(0, 0);
  }, [drawer, note.id]);
  return (
    <aside
      ref={drawer}
      className="inspector"
      id={panelId}
      style={{ "--inspect-width": shownWidth + "px" } as CSSProperties}
    >
      <div
        className="inspectGrip"
        role="separator"
        tabIndex={0}
        aria-label="Resize note details"
        aria-orientation="vertical"
        aria-controls={panelId}
        aria-valuemin={minimum}
        aria-valuemax={limit}
        aria-valuenow={shownWidth}
        aria-valuetext={shownWidth + " pixels"}
        title="Drag to resize note details"
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary || !drawer.current) return;
          gripOffset.current =
            event.clientX - drawer.current.getBoundingClientRect().left;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (
            !drawer.current ||
            !event.currentTarget.hasPointerCapture(event.pointerId)
          )
            return;
          resize(
            bounded(
              drawer.current.getBoundingClientRect().right -
                event.clientX +
                gripOffset.current,
            ),
          );
        }}
        onKeyDown={(event) => {
          const sizes: Record<string, number> = {
            ArrowLeft: shownWidth + 16,
            ArrowRight: shownWidth - 16,
            Home: minimum,
            End: limit,
          };
          if (!(event.key in sizes)) return;
          event.preventDefault();
          resize(bounded(sizes[event.key]));
        }}
      />
      <header>
        <span>
          <FilePenLine />
          Note details
        </span>
        <button
          className="icon"
          aria-label="Close note details"
          onClick={close}
        >
          <X />
        </button>
      </header>
      <div className="inspectBody">
        <div className={"noteEmblem " + tone(note)}>
          <NoteIcon note={note} />
        </div>
        <h2>{note.title}</h2>
        <div className="tags">
          {note.tags.map((t) => (
            <span key={t}>#{t}</span>
          ))}
        </div>
        <p className="bodyText">{note.content || "This note is empty."}</p>
        <div className="inspectActions">
          <button className="primary" disabled={disabled} onClick={edit}>
            <FilePenLine />
            Edit note
          </button>
          <button onClick={focus} disabled={disabled || focused}>
            <Focus />
            {focused ? "Focused on this note" : "Focus on this note"}
          </button>
          <button disabled={disabled} onClick={review}>
            <Link2 />
            Review this topic
          </button>
        </div>
        <section className="related">
          <h3>
            <Link2 />
            Connections <small>{related.length}</small>
          </h3>
          {related.map((id) => (
            <div key={id}>
              <button onClick={() => select(id)}>
                {map.notes.find((n) => n.id === id)?.title}
                <ArrowUpRight />
              </button>
              <button
                aria-label="Remove connection"
                disabled={disabled}
                className="icon"
                onClick={() => unlink(id)}
              >
                <Unlink />
              </button>
            </div>
          ))}
          <label className="linkPicker">
            <Plus />
            <select
              aria-label="Connect another note"
              disabled={disabled}
              value=""
              onChange={(e) => link(e.target.value)}
            >
              <option value="">Connect a note</option>
              {map.notes
                .filter((n) => n.id !== note.id && !related.includes(n.id))
                .map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title}
                  </option>
                ))}
            </select>
          </label>
        </section>
        <button disabled={disabled} className="danger quiet" onClick={remove}>
          <Trash2 />
          Delete note
        </button>
      </div>
    </aside>
  );
}
export function NoteForm({
  note,
  close,
  save,
}: {
  note: Note;
  close: () => void;
  save: (n: Note) => Promise<boolean>;
}) {
  const [title, setTitle] = useState(note.title),
    [body, setBody] = useState(note.content),
    [tags, setTags] = useState(note.tags.join(", ")),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState("");
  const bodyLabel = useId();
  const [template, setTemplate] = useState("");
  const dirty =
    title !== note.title ||
    body !== note.content ||
    tags !== note.tags.join(", ");
  const dismiss = () => {
    if (!busy && (!dirty || confirm("Discard unsaved note changes?"))) close();
  };
  return (
    <Dialog title={note.title ? "Edit note" : "New note"} close={dismiss}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim()) {
            setMsg("Give your note a title.");
            return;
          }
          setBusy(true);
          const ok = await save({
            ...note,
            title: title.trim(),
            content: body,
            tags: [
              ...new Set(
                tags
                  .split(",")
                  .map((s) => s.trim().replace(/^#+/, ""))
                  .filter(Boolean),
              ),
            ],
            updatedAt: new Date().toISOString(),
          });
          if (ok) close();
          else
            setMsg(
              "Save failed. Your draft is still here. Copy it before closing or retry.",
            );
          setBusy(false);
        }}
      >
        <label>
          Title
          <input
            autoFocus
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        {!note.title && (
          <label>
            Note template
            <select
              value={template}
              disabled={busy}
              onChange={(e) => {
                const next = e.target.value;
                if (
                  body.trim() &&
                  body !== outline(template) &&
                  !confirm(
                    "Replace the text in this note with the selected outline?",
                  )
                )
                  return;
                setTemplate(next);
                setBody(outline(next));
              }}
            >
              <option value="">Blank note</option>
              {templates.map((t) => (
                <option key={t.name}>{t.name}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          <span id={bodyLabel}>Note</span>
          <textarea
            aria-labelledby={bodyLabel}
            rows={7}
            maxLength={10000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <label>
          Tags
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="Separate tags with commas"
          />
        </label>
        {msg && (
          <p role="alert" className="error">
            {msg}
          </p>
        )}
        <div className="actions">
          <button type="button" onClick={dismiss}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Save note"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
