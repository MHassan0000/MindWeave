import { useState, type PointerEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Braces,
  Layers,
  GitFork,
  FileText,
  Network,
  MoveDownRight,
  Palette,
  Sun,
  Moon,
  Contrast,
  Music2,
  AudioLines,
  Repeat2,
} from "lucide-react";
import { starter } from "./data";
import { HomeStudyTools } from "./HomeStudyTools";

const demo = starter();
const collections = [
  {
    title: "JavaScript foundations",
    label: "JavaScript",
    icons: [Braces, Layers, GitFork],
    notes: ["fundamentals", "dom", "events"].map((id) =>
      demo.notes.find((n) => n.id === id)!,
    ),
  },
  {
    title: "A notebook on color",
    label: "Color theory",
    icons: [Palette, Sun, Contrast],
    notes: [
      {
        title: "Color perception",
        content:
          "A swatch can look different when its surroundings change. Compare the same middle gray against a white page and a black page.",
      },
      {
        title: "Lightness",
        content:
          "Arrange a set of swatches from dark to light. Squint at the arrangement to see which shapes hold together when fine detail falls away.",
      },
      {
        title: "Contrast",
        content:
          "Place two swatches side by side and look at their shared edge. Changing the lightness of one can make that boundary easier to see.",
      },
    ],
  },
  {
    title: "Listening for rhythm",
    label: "Music theory",
    icons: [Music2, AudioLines, Repeat2],
    notes: [
      {
        title: "Rhythm",
        content:
          "Clap a short phrase, then repeat it. The pattern of sounds and rests gives the phrase its rhythm.",
      },
      {
        title: "Pulse",
        content:
          "Tap a steady beat while clapping the phrase. The pulse keeps going even when the phrase leaves a beat silent.",
      },
      {
        title: "Syncopation",
        content:
          "Move an accent between two taps of the steady pulse. Listen to how the shift changes the feel of the same phrase.",
      },
    ],
  },
];
const wires = [
  { from: 0, to: 1, path: "M28 50 C48 50 48 26 70 26" },
  { from: 0, to: 2, path: "M28 50 C48 50 48 75 70 75" },
  { from: 1, to: 2, path: "M70 26 L70 75" },
];
function tiltArt(event: PointerEvent<HTMLDivElement>) {
  if (
    event.pointerType !== "mouse" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  const art = event.currentTarget,
    rect = art.getBoundingClientRect();
  art.style.setProperty(
    "--tilt-x",
    (0.5 - (event.clientY - rect.top) / rect.height) * 8 + "deg",
  );
  art.style.setProperty(
    "--tilt-y",
    ((event.clientX - rect.left) / rect.width - 0.5) * 12 + "deg",
  );
}
export function Home({
  signedIn,
  theme,
  onToggleTheme,
  onStart,
  onLogin,
}: {
  signedIn: boolean;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onStart: () => void;
  onLogin: () => void;
}) {
  const [subject, setSubject] = useState(0),
    [active, setActive] = useState(0);
  const collection = collections[subject],
    current = collection.notes[active];
  const themeLabel = theme === "dark" ? "Light mode" : "Dark mode";
  function explore(id = "preview") {
    const section = document.getElementById(id);
    section?.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
    section?.focus({ preventScroll: true });
  }
  return (
    <div className="home">
      <header className="homeNav">
        <div className="homeWrap navInner">
          <a className="brand" href="#/">
            <img src="/mark.svg" alt="" />
            MindWeave
          </a>
          <nav aria-label="Main navigation">
            <button
              onClick={() => window.scrollTo({ top: 0, behavior: "instant" })}
            >
              Overview
            </button>
            <button onClick={() => explore()}>Map preview</button>
            <button onClick={() => explore("study-tools")}>Study tools</button>
          </nav>
          <div className="homeNavActions">
            <button
              type="button"
              className="homeThemeToggle"
              aria-label={"Switch to " + themeLabel.toLowerCase()}
              title={"Switch to " + themeLabel.toLowerCase()}
              onClick={onToggleTheme}
            >
              {theme === "dark" ? <Sun /> : <Moon />}
              <span>{themeLabel}</span>
            </button>
            <button className="loginBtn" onClick={signedIn ? onStart : onLogin}>
              {signedIn ? "Open library" : "Sign in"}
              <ArrowUpRight />
            </button>
          </div>
        </div>
      </header>
      <main className="homeMain">
        <section className="hero homeWrap">
          <div className="heroCopy">
            <h1>
              Think in
              <br />
              <em>connections.</em>
            </h1>
            <p>
              Bring your notes into one private workspace. Link related ideas
              and see how the pieces fit together.
            </p>
            <div className="heroActions">
              <button className="primary" onClick={onStart}>
                {signedIn ? "Open your library" : "Create a workspace"}
                <ArrowRight />
              </button>
              <button className="explore" onClick={() => explore()}>
                Explore a map
                <MoveDownRight />
              </button>
            </div>
          </div>
          <div
            className="heroArt"
            onPointerMove={tiltArt}
            onPointerLeave={(e) => {
              e.currentTarget.style.removeProperty("--tilt-x");
              e.currentTarget.style.removeProperty("--tilt-y");
            }}
          >
            <div className="artSurface">
              <img
                src={theme === "light" ? "/weave-light.webp" : "/weave.webp"}
                width="1050"
                height="920"
                fetchPriority="high"
                alt="Copper and silver threads woven into a continuous three-dimensional knot"
              />
            </div>
          </div>
        </section>
        <section className="previewBand" id="preview" tabIndex={-1}>
          <div className="homeWrap">
            <div className="previewHeading">
              <div>
                <h2>Inside a workspace</h2>
                <p>
                  Choose a subject, then follow a connection from one note to
                  the next.
                </p>
              </div>
              <span className="sampleLabel">
                <span />
                Interactive preview
              </span>
            </div>
            <div
              className="subjectPicker"
              role="group"
              aria-label="Sample subject"
            >
              {collections.map((item, i) => (
                <button
                  key={item.label}
                  aria-pressed={subject === i}
                  onClick={() => {
                    setSubject(i);
                    setActive(0);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="demoWindow">
              <header>
                <span>
                  <Network />
                  {collection.title}
                </span>
                <span>Sample map</span>
              </header>
              <div className="demoSplit">
                <div className="demoBoard" aria-label="Sample knowledge map">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                  >
                    {wires.map((wire) => (
                      <path key={wire.path} d={wire.path} />
                    ))}
                    <g key={subject + "-" + active} className="wireTrace">
                      {wires
                        .filter(
                          (wire) => wire.from === active || wire.to === active,
                        )
                        .map((wire) => (
                          <path
                            key={wire.path}
                            d={wire.path}
                            pathLength="1"
                            className={
                              wire.to === active ? "reverse" : undefined
                            }
                          />
                        ))}
                    </g>
                  </svg>
                  {collection.notes.map((note, i) => {
                    const I = collection.icons[i];
                    return (
                      <button
                        key={i}
                        className={"miniNode mini" + i}
                        aria-pressed={i === active}
                        onClick={() => setActive(i)}
                      >
                        <I />
                        {note.title}
                      </button>
                    );
                  })}
                </div>
                <section className="demoNote" aria-live="polite">
                  <div>
                    <FileText />
                    Note details
                  </div>
                  <h3 key={current.title} className="detailArrival">
                    {current.title}
                  </h3>
                  <p>{current.content.split("\n")[0]}</p>
                  <div className="sampleLinks">
                    {collection.notes.map(
                      (n, i) =>
                        i !== active && (
                          <button key={i} onClick={() => setActive(i)}>
                            {n.title}
                            <ArrowUpRight />
                          </button>
                        ),
                    )}
                  </div>
                </section>
              </div>
            </div>
          </div>
        </section>
        <HomeStudyTools signedIn={signedIn} onStart={onStart} />
      </main>
      <footer className="homeWrap homeFoot">
        <a className="brand" href="#/">
          <img src="/mark.svg" alt="" />
          MindWeave
        </a>
        <button onClick={signedIn ? onStart : onLogin}>
          {signedIn ? "Open library" : "Sign in"}
          <ArrowRight />
        </button>
      </footer>
    </div>
  );
}
