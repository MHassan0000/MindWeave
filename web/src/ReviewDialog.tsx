import { useEffect, useRef, useState } from "react";
import { BookOpenCheck, RotateCcw, Check } from "lucide-react";
import { Dialog } from "./Dialogs";
import { api, type MapData, type Note } from "./data";

import { prettyStudyDate, studentZone } from "./reviewDates";

type Progress = {
  due: string | null;
  topic: string;
  step: string;
  total: number;
  remaining: number;
  card: Pick<Note, "id" | "title" | "content" | "tags"> | null;
  related: string[];
};
export function ReviewDialog({
  map,
  topic,
  close,
}: {
  map: MapData;
  topic: string | null;
  close: () => void;
}) {
  const path = "/workspaces/" + map.id + "/study/review";
  const [progress, setProgress] = useState<Progress | null>(null);
  const [choice, choose] = useState(topic ?? map.notes[0]?.id ?? "");
  const [revealed, reveal] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const lock = useRef(false);
  useEffect(() => {
    let live = true;
    setReady(false);
    setError("");
    api<Progress | null>(path)
      .then((p) => {
        if (live) {
          setProgress(p);
          setReady(true);
          reveal(false);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [path, attempt]);
  async function update(answer?: "again" | "got-it") {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const next = await api<Progress>(
        path + (answer ? "/answer" : ""),
        "POST",
        answer
          ? { answer, step: progress!.step, card: progress!.card!.id }
          : { topic: choice, previous: progress?.step ?? null },
      );
      setProgress(next);
      reveal(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function schedule(days: 1 | 7) {
    if (!progress || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      setProgress(
        await api<Progress>(path + "/schedule", "PUT", {
          step: progress.step,
          days,
          zone: studentZone(),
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
    <Dialog title="Study review" close={close}>
      {error && (
        <p role="alert" className="error">
          {error}{" "}
          <button onClick={() => retry((n) => n + 1)}>Refresh review</button>
        </p>
      )}
      {!ready && !error && <p role="status">Loading your review…</p>}
      {ready && (
        <>
          {progress?.card ? (
            <section className="studyCard" aria-live="polite">
              <small>
                {progress.remaining} of {progress.total} remaining
              </small>
              <progress
                aria-label="Review progress"
                value={progress.total - progress.remaining}
                max={progress.total}
              />
              <h3>{progress.card.title}</h3>
              {revealed ? (
                <>
                  <p className="noteText">
                    {progress.card.content || "This note is empty."}
                  </p>
                  {progress.related.length > 0 && (
                    <p>Connected to {progress.related.join(" · ")}</p>
                  )}
                  <div className="actions">
                    <button disabled={busy} onClick={() => update("again")}>
                      <RotateCcw />
                      Again
                    </button>
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => update("got-it")}
                    >
                      <Check />
                      Got it
                    </button>
                  </div>
                </>
              ) : (
                <button className="primary" onClick={() => reveal(true)}>
                  Reveal note
                </button>
              )}
            </section>
          ) : (
            progress && (
              <section className="reviewComplete">
                <p role="status">
                  <BookOpenCheck /> Review complete.
                </p>
                {map.notes.some((n) => n.id === progress.topic) && (
                  <>
                    <h3>
                      Revisit{" "}
                      {map.notes.find((n) => n.id === progress.topic)?.title}
                    </h3>
                    <p aria-live="polite">
                      {progress.due
                        ? "Scheduled for " + prettyStudyDate(progress.due) + "."
                        : "Choose when this topic returns to your library’s review list."}
                    </p>
                    <div className="actions">
                      <button disabled={busy} onClick={() => schedule(1)}>
                        Tomorrow
                      </button>
                      <button disabled={busy} onClick={() => schedule(7)}>
                        Next week
                      </button>
                    </div>
                  </>
                )}
              </section>
            )
          )}
          {map.notes.length ? (
            <form
              className="studyStart"
              onSubmit={(e) => {
                e.preventDefault();
                void update();
              }}
            >
              <label>
                Review topic
                <select value={choice} onChange={(e) => choose(e.target.value)}>
                  {map.notes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className={progress?.card ? "" : "primary"}
                disabled={
                  busy ||
                  !choice ||
                  (!!progress?.card && progress.topic === choice)
                }
              >
                {progress?.card ? "Replace current review" : "Start review"}
              </button>
            </form>
          ) : (
            <p>Add a note to start reviewing.</p>
          )}
        </>
      )}
    </Dialog>
  );
}
