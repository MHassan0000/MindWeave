import {
  lazy,
  Suspense,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, LogOut } from "lucide-react";
import { Home } from "./Home";
import { Auth, Library } from "./Dialogs";
import { PublicSheet } from "./Sheets";
import { ThemeButton } from "./ThemeButton";
import { api, type MapData, type User } from "./data";
import "@fontsource/newsreader/latin-500.css";
import "@fontsource/newsreader/latin-500-italic.css";
import "./style.css";
import "./home.css";

const Workspace = lazy(() =>
  import("./Workspace").then((module) => ({ default: module.Workspace })),
);
type Theme = "dark" | "light";
const themeKey = "mindweave.theme.v1";
function readTheme(): Theme {
  try {
    return localStorage.getItem(themeKey) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}
function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "light" ? "#f3f6ef" : "#0c110e");
}
const initialTheme = readTheme();
applyTheme(initialTheme);

const navigate = (path: string) => {
  location.hash = "/" + path;
  window.scrollTo(0, 0);
};
const subscribe = (fn: () => void) => {
  window.addEventListener("hashchange", fn);
  return () => window.removeEventListener("hashchange", fn);
};
function App() {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  const [theme, setTheme] = useState(initialTheme);
  const [path, query = ""] = hash.slice(1).split("?");
  const [route = "", id = ""] = path.replace(/^\//, "").split("/");
  const params = new URLSearchParams(query);
  const publicSheet = route === "sheet";
  const [user, setUser] = useState<User | null>(null),
    [ready, setReady] = useState(false);
  const [workspace, setWorkspace] = useState<MapData | null>(null),
    [problem, setProblem] = useState(""),
    [attempt, retry] = useState(0);
  useEffect(() => {
    if (publicSheet) return;
    let valid = true;
    api<User>("/auth/me")
      .then((u) => {
        if (valid) setUser(u);
      })
      .catch((e) => {
        if (!valid) return;
        if (e.status === 401) {
          setUser(null);
          setWorkspace(null);
        } else
          setProblem("Your account could not be reached. Please try again.");
      })
      .finally(() => {
        if (valid) setReady(true);
      });
    return () => {
      valid = false;
    };
  }, [attempt, publicSheet]);
  useEffect(() => {
    if (route === "library" && workspace) {
      setWorkspace(null);
      return;
    }
    if (route !== "workspace" || !id || !user || workspace?.id === id) return;
    let valid = true;
    setProblem("");
    api<MapData>("/workspaces/" + encodeURIComponent(id))
      .then((m) => {
        if (valid) setWorkspace(m);
      })
      .catch((e) => {
        if (!valid) return;
        if (e.status === 401) {
          setUser(null);
          setWorkspace(null);
        } else setProblem(e.message);
      });
    return () => {
      valid = false;
    };
  }, [route, id, user, attempt, workspace?.id]);
  async function logout() {
    await api("/auth/logout", "POST", {});
    setWorkspace(null);
    setUser(null);
    setProblem("");
    navigate("");
  }
  function library() {
    setProblem("");
    setWorkspace(null);
    navigate("library");
  }
  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    applyTheme(next);
    setTheme(next);
    try {
      localStorage.setItem(themeKey, next);
    } catch {
      // The current tab can still switch themes when storage is unavailable.
    }
  }
  const privatePage = route === "workspace" || route === "library";
  const authPage = ["login", "register", "verify", "reset"].includes(route);
  let body;
  if (route === "sheet") {
    body = <PublicSheet key={id} token={id} />;
  } else if (privatePage && ready && user) {
    if (route === "workspace" && workspace?.id === id) {
      body = (
        <Workspace
          key={id}
          selected={params.get("note")}
          reviewRequested={params.get("review") === "1"}
          select={(note) =>
            navigate(
              "workspace/" +
                id +
                (note ? "?" + new URLSearchParams({ note }) : ""),
            )
          }
          map={workspace}
          setMap={setWorkspace}
          user={user}
          library={library}
          signOut={logout}
          theme={theme}
          toggleTheme={toggleTheme}
        />
      );
    } else
      body = (
        <div className="libraryShell">
          <header className="topbar">
            <a className="brand" href="#/">
              <img src="/mark.svg" alt="" />
              MindWeave
            </a>
            <div className="topRight">
              <ThemeButton theme={theme} toggle={toggleTheme} />
              <button
                onClick={() => logout().catch((e) => setProblem(e.message))}
              >
                <LogOut />
                Sign out
              </button>
            </div>
          </header>
          {route === "library" ? (
            <Library
              initialQuery={params.get("q") ?? ""}
              user={user}
              open={(m) => {
                setWorkspace(m);
                navigate("workspace/" + m.id);
              }}
            />
          ) : (
            <div className="routeFeedback">
              {problem ? (
                <button onClick={library}>
                  <ArrowLeft />
                  Return to library
                </button>
              ) : (
                <p role="status">Opening workspace…</p>
              )}
            </div>
          )}
        </div>
      );
  } else if (privatePage && !ready) {
    body = (
      <div className="routeFeedback" role="status">
        Opening workspace…
      </div>
    );
  } else
    body = (
      <Home
        signedIn={!!user}
        theme={theme}
        onToggleTheme={toggleTheme}
        onStart={() => (user ? library() : navigate("register"))}
        onLogin={() => navigate("login")}
      />
    );
  return (
    <>
      <Suspense
        fallback={
          <p className="routeFeedback" role="status">
            Opening workspace…
          </p>
        }
      >
        {body}
      </Suspense>
      {problem && (
        <div role="alert" className="serviceMessage">
          {problem}
          <button
            onClick={() => {
              setProblem("");
              retry((n) => n + 1);
            }}
          >
            Retry
          </button>
          <button onClick={() => setProblem("")}>Dismiss</button>
        </div>
      )}
      {(authPage || (privatePage && ready && !user)) && (
        <Auth
          key={hash}
          initial={authPage ? route : "login"}
          token={id}
          close={() => navigate("")}
          login={(u) => {
            setWorkspace(null);
            setUser(u);
            setProblem("");
            if (route !== "workspace") library();
          }}
        />
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
