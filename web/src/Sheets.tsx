import { useEffect, useRef, useState } from "react";
import { Copy, Link2 } from "lucide-react";
import { Dialog } from "./Dialogs";
import { api, type MapData, type Note } from "./data";

type Sheet = {
  name: string;
  notes: Pick<Note, "id" | "title" | "content" | "tags">[];
  connections: MapData["connections"];
};
type Edition = { token: string; expiresAt: string; revision: number };
function SheetContents({ sheet }: { sheet: Sheet }) {
  const titles = new Map(sheet.notes.map((n) => [n.id, n.title]));
  const links = new Map<string, string[]>();
  for (const edge of sheet.connections) {
    for (const [id, other] of [
      [edge.source, edge.target],
      [edge.target, edge.source],
    ]) {
      const title = titles.get(other);
      if (title) {
        const related = links.get(id) ?? [];
        related.push(title);
        links.set(id, related);
      }
    }
  }
  return (
    <div className="sheetContents">
      <header>
        <h2>{sheet.name}</h2>
        <small>
          {sheet.notes.length} notes · {sheet.connections.length} connections
        </small>
      </header>
      {sheet.notes.map((n) => (
        <article key={n.id}>
          <h3>{n.title}</h3>
          {n.tags.length > 0 && (
            <div className="tags">
              {n.tags.map((t) => (
                <span key={t}>#{t}</span>
              ))}
            </div>
          )}
          <p className="noteText">{n.content || "This note is empty."}</p>
          {links.has(n.id) && (
            <small>
              <Link2 /> {links.get(n.id)!.join(" · ")}
            </small>
          )}
        </article>
      ))}
    </div>
  );
}
export function PublicSheet({ token }: { token: string }) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let request = 0;
    function load() {
      const current = ++request;
      api<Sheet>("/sheets/" + encodeURIComponent(token))
        .then((data) => {
          if (current === request) {
            setSheet(data);
            setError("");
          }
        })
        .catch((e) => {
          if (current === request) {
            setSheet(null);
            setError(e.message);
          }
        });
    }
    load();
    window.addEventListener("pageshow", load);
    window.addEventListener("focus", load);
    return () => {
      request++;
      window.removeEventListener("pageshow", load);
      window.removeEventListener("focus", load);
    };
  }, [token, attempt]);
  return (
    <main className="publicSheet">
      <header className="topbar">
        <a className="brand" href="#/">
          <img src="/mark.svg" alt="" />
          MindWeave
        </a>
      </header>
      <section>
        <h1>Revision sheet</h1>
        {error ? (
          <p role="alert">
            {error}{" "}
            <button onClick={() => retry((n) => n + 1)}>Try again</button>
          </p>
        ) : sheet ? (
          <SheetContents sheet={sheet} />
        ) : (
          <p role="status">Opening revision sheet…</p>
        )}
      </section>
    </main>
  );
}
export function ShareDialog({
  map,
  close,
}: {
  map: MapData;
  close: () => void;
}) {
  const path = "/workspaces/" + map.id + "/study/publication";
  const [edition, setEdition] = useState<Edition | null>(null);
  const [ready, setReady] = useState(false);
  const [days, setDays] = useState(7);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, retry] = useState(0);
  const [copied, setCopied] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let live = true;
    setReady(false);
    setError("");
    api<Edition | null>(path)
      .then((data) => {
        if (live) {
          setEdition(data);
          setReady(true);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [path, attempt]);
  const url = edition ? location.origin + "/#/sheet/" + edition.token : "";
  async function change(revoke: boolean) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setCopied(false);
    try {
      if (revoke) {
        await api(path, "DELETE", { token: edition!.token });
        setEdition(null);
      } else
        setEdition(
          await api<Edition>(path, "PUT", {
            days,
            previous: edition?.token ?? null,
            revision: map.revision,
          }),
        );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog title="Share revision sheet" close={close}>
      <p>
        Anyone with the link can read this edition. Republish to include later
        edits.
      </p>
      <details className="sheetPreview">
        <summary>Preview revision sheet</summary>
        <SheetContents sheet={map} />
      </details>
      {error && (
        <p role="alert" className="error">
          {error}{" "}
          <button onClick={() => retry((n) => n + 1)}>Refresh sharing</button>
        </p>
      )}
      {!ready && !error && <p role="status">Checking shared link…</p>}
      {ready && (
        <div className="shareControls">
          {edition && (
            <>
              <label>
                Shared link
                <input
                  readOnly
                  value={url}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <div className="actions">
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(url);
                      setCopied(true);
                    } catch {
                      setError("Select the shared link and copy it.");
                    }
                  }}
                >
                  <Copy />
                  {copied ? "Copied" : "Copy link"}
                </button>
                <button disabled={busy} onClick={() => change(true)}>
                  Revoke link
                </button>
              </div>
              <small>
                Revision {edition.revision} · Expires{" "}
                {new Date(edition.expiresAt).toLocaleDateString()}
              </small>
            </>
          )}
          <label>
            Link lifetime
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              {[1, 7, 14, 30].map((d) => (
                <option key={d} value={d}>
                  {d} {d === 1 ? "day" : "days"}
                </option>
              ))}
            </select>
          </label>
          <button
            disabled={busy}
            className="primary"
            onClick={() => change(false)}
          >
            {edition ? "Republish sheet" : "Publish sheet"}
          </button>
        </div>
      )}
    </Dialog>
  );
}
