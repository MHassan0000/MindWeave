import { useEffect, useState } from "react";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import { api } from "./data";
import { prettyStudyDate, studentZone } from "./reviewDates";

type Reminder = {
  workspace: string;
  name: string;
  topic: string;
  title: string;
  due: string;
};
type Page = { today: string; results: Reminder[]; next: number | null };

export function LibraryReviews() {
  const [page, setPage] = useState<Page | null>(null);
  const [offset, setOffset] = useState(0);
  const [version, refresh] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    const update = () => {
      if (!document.hidden) refresh((n) => n + 1);
    };
    document.addEventListener("visibilitychange", update);
    const midnight = new Date();
    midnight.setHours(24, 0, 1, 0);
    const timer = setTimeout(update, midnight.getTime() - Date.now());
    return () => {
      document.removeEventListener("visibilitychange", update);
      clearTimeout(timer);
    };
  }, [version]);
  useEffect(() => {
    let live = true;
    setError("");
    api<Page>(
      "/workspaces/reviews?" +
        new URLSearchParams({ zone: studentZone(), offset: String(offset) }),
    )
      .then((result) => {
        if (!live) return;
        if (offset && !result.results.length) setOffset(0);
        else setPage(result);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [offset, version]);
  if (!error && !page?.results.length) return null;
  return (
    <section className="libraryReviews" aria-label="Review schedule">
      <h2>
        <CalendarDays />
        Review schedule
      </h2>
      {error && (
        <p role="alert">
          {error}{" "}
          <button onClick={() => refresh((n) => n + 1)}>Retry schedule</button>
        </p>
      )}
      {page?.results.map((item) => (
        <a
          key={item.workspace + "/" + item.topic}
          href={
            "#/workspace/" +
            item.workspace +
            "?" +
            new URLSearchParams({ note: item.topic, review: "1" })
          }
        >
          <span>
            <strong>{item.title}</strong>
            <small>{item.name}</small>
          </span>
          <time
            dateTime={item.due}
            className={item.due <= page.today ? "dueNow" : ""}
          >
            {item.due < page.today
              ? "Overdue · "
              : item.due === page.today
                ? "Due today · "
                : ""}
            {prettyStudyDate(item.due)}
          </time>
          <ArrowUpRight aria-hidden="true" />
        </a>
      ))}
      {(offset > 0 || page?.next != null) && (
        <div className="actions">
          <button
            disabled={!offset}
            onClick={() => setOffset(Math.max(0, offset - 20))}
          >
            Previous reviews
          </button>
          <button
            disabled={page?.next == null}
            onClick={() => setOffset(page?.next ?? 0)}
          >
            More reviews
          </button>
        </div>
      )}
    </section>
  );
}
