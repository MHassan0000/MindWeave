import { useId, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  FileText,
  Search,
  X,
} from "lucide-react";
import { HomePractice } from "./HomePractice";
import { starter } from "./data";

const notes = starter().notes;
const questions = [
  {
    q: "How should I organize my courses?",
    a: "Give each course its own workspace. Within a course, tag notes by topic or lecture and connect ideas that build on each other. Switch to list view when you want to read through them in order.",
  },
  {
    q: "Can I pick up on another device?",
    a: "Yes. Sign in to the same account to open your private library. Saved notes, connections and map positions travel together, so a map arranged on your laptop is ready to revisit on your phone.",
  },
  {
    q: "Can I take my notes with me?",
    a: "Choose Export in a workspace to download a JSON copy with its notes, tags, links and positions. You can import that file from the workspace library and preview it before confirming.",
  },
];
export function HomeStudyTools({
  onStart,
  signedIn,
}: {
  onStart: () => void;
  signedIn: boolean;
}) {
  const [query, setQuery] = useState(""),
    [expanded, setExpanded] = useState<string | null>(null);
  const searchId = useId();
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = notes.filter((note) => {
    const text = [note.title, note.content, ...note.tags]
      .join(" ")
      .toLowerCase();
    return terms.every((term) =>
      term.startsWith("#")
        ? note.tags.some((tag) => tag.toLowerCase() === term.slice(1))
        : text.includes(term),
    );
  });
  return (
    <>
      <section
        className="homeWrap studyTools"
        id="study-tools"
        tabIndex={-1}
        aria-labelledby="study-title"
      >
        <div className="studyIntro">
          <h2 id="study-title">
            Find the note you
            <br />
            <em>almost remember.</em>
          </h2>
          <p>
            A phrase from a lecture. A tag from last week. Try searching the
            starter notebook to see which ideas come back.
          </p>
        </div>
        <div className="finder">
          <div className="finderHeading">
            <BookOpen />
            JavaScript notebook
          </div>
          <div className="finderField">
            <label htmlFor={searchId}>
              <Search />
              <span className="srLabel">Search the sample notebook</span>
            </label>
            <input
              type="search"
              id={searchId}
              placeholder="Search a title, phrase or tag"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setExpanded(null);
              }}
            />
            {query && (
              <button
                aria-label="Clear notebook search"
                onClick={() => {
                  setQuery("");
                  setExpanded(null);
                  document.getElementById(searchId)?.focus();
                }}
              >
                <X />
              </button>
            )}
          </div>
          <div className="finderQuick">
            <span>Try</span>
            {["#events", "#async", "#api"].map((tag) => (
              <button
                aria-pressed={query === tag}
                key={tag}
                onClick={() => {
                  setQuery(query === tag ? "" : tag);
                  setExpanded(null);
                }}
              >
                {tag}
              </button>
            ))}
          </div>
          <div className="finderResults" aria-label="Matching notes">
            {matches.map((note) => (
              <div className="finderResult" key={note.id}>
                <button
                  aria-expanded={expanded === note.id}
                  onClick={() =>
                    setExpanded(expanded === note.id ? null : note.id)
                  }
                >
                  <FileText />
                  <span>{note.title}</span>
                  <ChevronDown />
                </button>
                {expanded === note.id && <p>{note.content.split("\n")[0]}</p>}
              </div>
            ))}
            {!matches.length && (
              <p className="finderEmpty">
                No notes match. Try another phrase or clear the search.
              </p>
            )}
          </div>
          <div className="finderCount" role="status">
            {matches.length} {matches.length === 1 ? "note" : "notes"}
            {query.trim() ? " found" : " in this notebook"}
          </div>
        </div>
      </section>
      <HomePractice />
      <section className="homeGuide">
        <div className="homeWrap guideGrid">
          <div>
            <h2>Before you start</h2>
            <button className="guideAction" onClick={onStart}>
              {signedIn ? "Open your library" : "Create an account"}
              <ArrowUpRight />
            </button>
          </div>
          <div className="guideQuestions">
            {questions.map(({ q, a }) => (
              <details key={q}>
                <summary>
                  {q}
                  <ChevronDown />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
