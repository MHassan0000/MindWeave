import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api } from "./data";

type Match = {
  workspace: string;
  name: string;
  note: string;
  title: string;
  excerpt: string;
  tags: string[];
};
type Page = { results: Match[]; next: number | null };
export function LibrarySearch({ initialQuery }: { initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    setPage(null);
    setError("");
    const term = query.trim();
    if (!term) return;
    const timer = setTimeout(() => {
      api<Page>(
        "/workspaces/search?" +
          new URLSearchParams({ q: term, offset: String(offset) }),
      )
        .then((data) => {
          if (live) setPage(data);
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, offset, attempt]);
  return (
    <section className="librarySearch" aria-label="Library search">
      <label className="search">
        <Search />
        <input
          type="search"
          aria-label="Search all course notes"
          maxLength={120}
          placeholder="Search all course notes"
          value={query}
          onChange={(e) => {
            const q = e.target.value;
            history.replaceState(
              null,
              "",
              "#/library" + (q ? "?" + new URLSearchParams({ q }) : ""),
            );
            setQuery(q);
            setOffset(0);
            setPage(null);
          }}
        />
      </label>
      {query.trim() && (
        <div className="searchMatches">
          {error ? (
            <p role="alert">
              {error}{" "}
              <button onClick={() => retry((n) => n + 1)}>Retry search</button>
            </p>
          ) : !page ? (
            <p role="status">Searching…</p>
          ) : (
            <>
              {!page.results.length && (
                <p role="status">No notes match “{query.trim()}”.</p>
              )}
              {page.results.map((item) => (
                <a
                  key={JSON.stringify([item.workspace, item.note])}
                  href={
                    "#/workspace/" +
                    item.workspace +
                    "?" +
                    new URLSearchParams({ note: item.note })
                  }
                >
                  <small>{item.name}</small>
                  <strong>{item.title}</strong>
                  <span>{item.excerpt}</span>
                  {!!item.tags.length && (
                    <small>{item.tags.map((t) => "#" + t).join(" · ")}</small>
                  )}
                </a>
              ))}
              {(offset > 0 || page.next !== null) && (
                <div className="actions">
                  <button
                    disabled={!offset}
                    onClick={() => setOffset(Math.max(0, offset - 20))}
                  >
                    Previous results
                  </button>
                  <button
                    disabled={page.next === null}
                    onClick={() => setOffset(page.next!)}
                  >
                    Next results
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
